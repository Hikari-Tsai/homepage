// 把 data/works.yml 新增的 YouTube 作品加進播放清單。只加不刪，已經在清單裡的會略過。
// 啟用這個功能之前就有的作品記在 data/playlist-baseline.json，一律不處理。
// 用法：node tools/sync-playlist.mjs            只列出會加哪些歌，不會真的加入
//       node tools/sync-playlist.mjs --apply    真的加入
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import yaml from 'js-yaml';
import { loadConfig, getAccessToken, api, listAll } from './lib/youtube.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const fail = (msg) => { console.error(msg); process.exit(1); };

// ---------- 要同步的播放清單：data/playlist.yml，或環境變數 YOUTUBE_PLAYLIST_ID（多個用逗號分開，有設就以它為準） ----------
const fromEnv = (process.env.YOUTUBE_PLAYLIST_ID ?? '').split(',').map(s => s.trim()).filter(Boolean);
const listed = fromEnv.length ? fromEnv : yaml.load(readFileSync(join(root, 'data/playlist.yml'), 'utf8'))?.playlists ?? [];
if (!Array.isArray(listed)) fail('data/playlist.yml 的 playlists 要寫成清單，每行一個，前面加「- 」');
// 每一項可以只寫網址或 ID，也可以寫成 { url, types, shared }
const playlists = listed.map(v => {
	const { url, types, shared = false } = v && typeof v === 'object' ? v : { url: v };
	const id = String(url).match(/[?&]list=([\w-]+)/)?.[1] ?? String(url).trim();
	if (!url || !/^[\w-]+$/.test(id)) fail(`看不懂這個播放清單：${JSON.stringify(v)}`);
	if (types !== undefined && !Array.isArray(types)) fail(`types 要寫成清單，例如 types: [cover]（${url}）`);
	return { id, types, shared };
});
if (!playlists.length) { console.log('data/playlist.yml 還沒有填播放清單，這次不同步。'); process.exit(0); }

const config = loadConfig();
const missing = Object.entries(config).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) fail(`還沒設定好 YouTube 授權（缺少 ${missing.join('、')}），請先執行 node tools/youtube-auth.mjs`);

// ---------- 新增的 YouTube 作品，由舊到新（沒有日期的當作最新） ----------
const works = yaml.load(readFileSync(join(root, 'data/works.yml'), 'utf8')) || [];
const datesPath = join(root, 'data/dates.json');
const dates = existsSync(datesPath) ? JSON.parse(readFileSync(datesPath, 'utf8')) : {};
const ytId = (w) => w.youtube ?? (String(w.link ?? '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const time = (w) => Date.parse(w.date ?? dates[ytId(w)] ?? '') || Infinity;
const baseline = new Set(JSON.parse(readFileSync(join(root, 'data/playlist-baseline.json'), 'utf8')));
const videos = new Map();
for (const w of works.filter(w => !w.hidden && ytId(w) && !baseline.has(ytId(w))).sort((a, b) => (time(a) === time(b) ? 0 : time(a) - time(b))))
	if (!videos.has(ytId(w))) videos.set(ytId(w), w);

const token = await getAccessToken(config).catch(e => fail(e.message));

// 還沒公開的影片（不公開、私人）先不加，以免提前曝光。公開後下次執行就會加入。
const ids = [...videos.keys()];
for (let i = 0; i < ids.length; i += 50) {
	const { items = [] } = await api(token, 'videos', { part: 'status', id: ids.slice(i, i + 50).join(','), maxResults: 50 }).catch(e => fail(`讀不到影片狀態：${e.message}`));
	const open = new Set(items.filter(v => v.status.privacyStatus === 'public').map(v => v.id));
	for (const id of ids.slice(i, i + 50)) if (!open.has(id)) {
		console.log(`略過還沒公開的影片：${videos.get(id).title}`);
		videos.delete(id);
	}
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function insert(playlistId, videoId) {
	for (let attempt = 1; ; attempt++) {
		try {
			return await api(token, 'playlistItems', { part: 'snippet' }, {
				snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } },
			});
		} catch (e) {
			// 明確被拒絕、而且稍後可能成功的才重試。連線中斷時不知道有沒有加進去，不重試，下次執行會重新比對。
			const retry = e.status >= 500 || e.reason === 'SERVICE_UNAVAILABLE' || e.reason === 'rateLimitExceeded';
			if (!retry || attempt === 3) throw e;
			await sleep(1000 * 2 ** attempt);
		}
	}
}

// 比對一個播放清單並補上缺的歌，回傳是否全部成功
async function sync({ id: playlistId, types, shared }) {
	const [playlist] = (await api(token, 'playlists', { part: 'snippet', id: playlistId })).items ?? [];
	if (!playlist) throw new Error('找不到這個播放清單');
	const items = await listAll(token, 'playlistItems', { part: 'contentDetails', playlistId });
	const existing = new Set(items.map(i => i.contentDetails.videoId));
	const wanted = [...videos].filter(([, w]) => (!types || types.includes(w.type)) && !(shared && w.shared_playlist === false));
	const todo = wanted.filter(([id]) => !existing.has(id)).map(([id, w]) => [id, w.title ?? '（無標題）']);
	console.log(`播放清單「${playlist.snippet.title}」（${playlist.snippet.channelTitle}）：符合的新作品有 ${wanted.length} 首，需要加入 ${todo.length} 首`);
	for (const [id, title] of todo) console.log(`  ${title}  https://youtu.be/${id}`);
	if (!apply || !todo.length) return true;

	let added = 0, failed = 0;
	for (const [id, title] of todo) {
		try {
			await insert(playlistId, id);
			added++;
		} catch (e) {
			if (e.reason === 'videoAlreadyInPlaylist') continue;
			failed++;
			console.error(`  加入失敗：${title}  ${e.message}`);
			// 額度用完或授權不對，後面的也不會成功
			if (e.reason === 'quotaExceeded' || e.status === 401) fail('先停在這裡，之後再執行一次就會接著補。');
		}
	}
	console.log(`  已加入 ${added} 首${failed ? `，${failed} 首失敗` : ''}`);
	return !failed;
}

let ok = true;
for (const playlist of playlists) {
	// 一個清單有問題時，其他清單照常處理
	try { ok = await sync(playlist) && ok; } catch (e) { console.error(`播放清單 ${playlist.id}：${e.message}`); ok = false; }
}
if (!apply) console.log('以上只是預覽，沒有加入。確認後加上 --apply 再執行一次。');
process.exit(ok ? 0 : 1);

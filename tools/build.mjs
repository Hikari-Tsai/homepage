// 依 data/works.yml、data/authors.yml 與 src/index.html 模板產生 index.html
// 用法：node tools/build.mjs            產生 index.html（新影片會自動補抓發布日期）
//       node tools/build.mjs --refresh  重新查詢所有 YouTube 影片的日期
//       node tools/build.mjs --check    只檢查資料，不寫檔
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import yaml from 'js-yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (f) => join(root, f);
const checkOnly = process.argv.includes('--check');

// 角色 → 篩選分類（index.html 上方「作品分類」下拉選單用的 class）
const ROLE_FILTER = {
	'Vocal Recording': 'vocal-recording', 'Vocal Recording(Remote)': 'vocal-recording-remote',
	'Vocal Mixing': 'vocal-mixing', 'Vocal Remixing': 'vocal-mixing', 'Full Mixing': 'full-mixing',
	'Arrangement': 'arrange', 'Re-Arrangement': 'arrange', 'Composition': 'compose', 'BGM': 'bgm',
	'SFX': 'sfx', 'Foley': 'foley', 'SynthV Tune': 'synthv-tune', 'MIDI Mockup': 'mockup',
	'Mastering': 'mastering', 'Recording': 'recording', 'Live Recording': 'recording',
	'Producer': 'producer', 'Piano': 'piano',
};
// 卡片圖片角落的工作項目標籤用的縮寫（沒列在這裡的就顯示完整名稱）
const ROLE_SHORT = {
	'Vocal Recording': 'Vocal Rec', 'Vocal Recording(Remote)': 'Remote Rec', 'Vocal Mixing': 'Vocal Mix',
	'Vocal Remixing': 'Vocal Remix', 'Full Mixing': 'Full Mix', 'Rough Mixing': 'Rough Mix',
	'Arrangement': 'Arrange', 'Re-Arrangement': 'Re-Arrange', 'Composition': 'Compose',
	'SynthV Tune': 'SynthV', 'MIDI Mockup': 'Mockup', 'Mastering': 'Master', 'Recording': 'Rec',
	'Live Recording': 'Live Rec',
};
// 作品的 type 欄位 → 圖片右上角類型標籤的文字（只認得這幾種，寫錯會報錯）
const TYPE_LABEL = {
	cover: 'COVER', original: 'ORIGINAL', bgm: 'BGM', rearrange: 'REARRANGE', synthv: 'SynthV',
};
const KNOWN_KEYS = new Set(['title', 'youtube', 'spotify', 'spotify_height', 'disco', 'image', 'image_link',
	'link', 'popup', 'authors', 'roles', 'filters', 'note', 'media_html', 'hidden', 'date', 'type', 'shared_playlist', 'songs']);

const works = yaml.load(readFileSync(p('data/works.yml'), 'utf8')) || [];
const authors = yaml.load(readFileSync(p('data/authors.yml'), 'utf8')) || {};
const datesPath = p('data/dates.json');
const dates = existsSync(datesPath) ? JSON.parse(readFileSync(datesPath, 'utf8')) : {};

// 自動連結：作品說明與 i18n.yml 的文字裡，提到這些名稱時自動加上超連結
const AUTO_LINKS = {
	'強力錄音室': 'https://megaforce.audio/',
};
const autoLink = (s) => {
	let out = String(s);
	for (const [name, url] of Object.entries(AUTO_LINKS)) {
		if (out.includes(`href="${url}"`)) continue; // 已經手動加過連結
		out = out.split(name).join(`<a href="${url}" target="_blank" rel="noopener">${name}</a>`);
	}
	return out;
};

// 統計（作品集標題下方的數字）：合作藝人不算自己，也不算「群星」這類泛稱；
// 同一位藝人有不同寫法時，在 STATS_ALIAS 把別名對到同一個名字
const STATS_EXCLUDE = new Set(['Hikari', 'Hikari Tsai', '小光', '群星']);
const STATS_ALIAS = { '艾因莉思': '艾茵莉思Aynlice', 'RENASCIMENTO文藝復興樂團': '文藝復興' };

const esc = (s) => String(s).replace(/&(?![#\w]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = (s) => String(s).replace(/&(?![#\w]+;)/g, '&amp;').replace(/"/g, '&quot;');

// ---------- 檢查資料 ----------
const problems = [];
works.forEach((w, i) => {
	const where = `第 ${i + 1} 筆（${w.title ?? '無標題'}）`;
	for (const k of Object.keys(w)) if (!KNOWN_KEYS.has(k)) problems.push(`${where}：不認得的欄位「${k}」`);
	if (w.shared_playlist != null && typeof w.shared_playlist !== 'boolean')
		problems.push(`${where}：shared_playlist 只能寫 true 或 false`);
	if (w.songs != null && !(Number.isInteger(w.songs) && w.songs > 0))
		problems.push(`${where}：songs 要寫 1 以上的整數`);
	if (w.songs != null && w.spotify && !w.youtube)
		problems.push(`${where}：Spotify 的曲目數會自動計算，不用寫 songs`);
	if (w.type != null && !(w.type in TYPE_LABEL))
		problems.push(`${where}：type「${w.type}」不認得，可以用 ${Object.keys(TYPE_LABEL).join(' / ')}（或不寫）`);
	if (/^\s*[【\[]/.test(w.title ?? ''))
		problems.push(`${where}：標題開頭不要寫【類型】，請改用 type 欄位（例如 type: cover）`);
	if (w.youtube && !/^[\w-]{11}$/.test(w.youtube)) problems.push(`${where}：youtube 應該是 11 碼影片 ID`);
	for (const r of w.roles ?? []) if (!(r in ROLE_FILTER) && !w.filters && r !== 'Rough Mixing')
		problems.push(`${where}：角色「${r}」沒有對應的篩選分類，請在 tools/build.mjs 的 ROLE_FILTER 加上，或在作品加 filters`);
	if (![w.youtube, w.spotify, w.disco, w.image, w.media_html].some(Boolean)) problems.push(`${where}：沒有 youtube / spotify / disco / image / media_html 其中之一`);
});
if (problems.length) {
	console.error('資料有問題：\n' + problems.join('\n'));
	process.exit(1);
}

// ---------- 補抓發布日期（YouTube 上傳日、Spotify 發行日） ----------
// 快取的 key：YouTube 是影片 ID，Spotify 是 "spotify:album/ID" 或 "spotify:track/ID"
const ytId = (w) => w.youtube ?? (String(w.link ?? '').match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/) || [])[1];
const spotifyKey = (w) => {
	const m = String(w.spotify ?? '').match(/open\.spotify\.com\/(?:embed\/)?((?:album|track)\/[A-Za-z0-9]+)/);
	return m ? `spotify:${m[1]}` : null;
};
const dateKey = (w) => ytId(w) ?? spotifyKey(w);

async function fetchDate(key) {
	const spotify = key.startsWith('spotify:');
	const url = spotify ? `https://open.spotify.com/${key.slice(8)}` : `https://www.youtube.com/watch?v=${key}`;
	const page = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en' } })).text();
	const m = spotify
		? page.match(/music:release_date" content="([^"]+)"/)
		: page.match(/itemprop="(?:datePublished|uploadDate)" content="([^"]+)"/) || page.match(/"(?:publishDate|uploadDate)":"([^"]+)"/);
	return m ? m[1] : null;
}

// YouTube Data API v3：有設定環境變數 YOUTUBE_API_KEY 時使用（GitHub Actions 由 Secret 提供），
// 一次最多查 50 部影片。沒有金鑰時（例如本機）退回讀取影片頁面。
async function fetchVideos(ids, apiKey, part, fields) {
	const found = {};
	for (let i = 0; i < ids.length; i += 50) {
		const params = new URLSearchParams({ part, id: ids.slice(i, i + 50).join(','), fields: `items(id,${fields})`, key: apiKey });
		const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`, { signal: AbortSignal.timeout(15000) });
		const body = await res.json();
		if (!res.ok) throw new Error(`YouTube API 回應 ${res.status}：${body?.error?.message ?? '未知錯誤'}`);
		for (const it of body.items ?? []) found[it.id] = it;
	}
	return found;
}

// --refresh：忽略快取，重新查詢所有 YouTube 影片的日期
const refresh = process.argv.includes('--refresh');
let missing = [...new Set(works.filter(w => !w.hidden && !w.date && dateKey(w) && (!dates[dateKey(w)] || (refresh && ytId(w)))).map(dateKey))];
const apiKey = process.env.YOUTUBE_API_KEY;
const ytMissing = missing.filter(k => !k.startsWith('spotify:'));
if (apiKey && ytMissing.length) {
	try {
		const found = await fetchVideos(ytMissing, apiKey, 'snippet', 'snippet/publishedAt');
		for (const id of ytMissing) {
			if (found[id]) { dates[id] = found[id].snippet.publishedAt; console.log(`抓到發布日期（API）${id} ${dates[id]}`); }
			else console.warn(`YouTube API 查不到 ${id}（影片可能已下架或設為私人），這張卡片先不顯示日期`);
		}
		missing = missing.filter(k => k.startsWith('spotify:'));
	} catch (e) {
		console.warn(`${e.message}，改用讀取影片頁面的方式`);
	}
} else if (ytMissing.length) {
	console.log('沒有設定 YOUTUBE_API_KEY，YouTube 日期改用讀取影片頁面的方式');
}
for (const key of missing) {
	try {
		const d = await fetchDate(key);
		if (d) { dates[key] = d; console.log(`抓到發布日期 ${key} ${d}`); }
		else console.warn(`找不到 ${key} 的發布日期，這張卡片先不顯示日期（也可以在作品加 date: YYYY-MM-DD）`);
	} catch (e) {
		console.warn(`抓取 ${key} 失敗：${e.message}`);
	}
}

// ---------- YouTube 播放次數 ----------
// 有金鑰時（GitHub Actions）每次都查最新的，查詢失敗就沿用 data/views.json 上次的數字；
// 沒有金鑰時（本機）只補查還沒有數字的影片。影片下架、設為私人或隱藏播放次數時不顯示
const viewsPath = p('data/views.json');
const views = existsSync(viewsPath) ? JSON.parse(readFileSync(viewsPath, 'utf8')) : {};
async function fetchViewsFromPage(id) {
	const res = await fetch(`https://www.youtube.com/watch?v=${id}`, {
		headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(15000),
	});
	const m = (await res.text()).match(/"viewCount":"(\d+)"/);
	if (!m) throw new Error('頁面上找不到播放次數');
	return Number(m[1]);
}
async function updateViews() {
	const ids = [...new Set(works.filter(w => !w.hidden).map(ytId).filter(Boolean))];
	if (apiKey) {
		try {
			const found = await fetchVideos(ids, apiKey, 'statistics', 'statistics/viewCount');
			for (const id of ids) {
				const n = found[id]?.statistics?.viewCount;
				if (n != null) views[id] = Number(n);
				else { delete views[id]; console.warn(`YouTube API 沒有 ${id} 的播放次數，這張卡片不顯示`); }
			}
			console.log(`已更新 ${ids.length} 部 YouTube 影片的播放次數`);
		} catch (e) {
			console.warn(`更新播放次數失敗（${e.message}），沿用上次的數字`);
		}
		return;
	}
	const todo = ids.filter(id => views[id] == null);
	for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(async (id) => {
		try { views[id] = await fetchViewsFromPage(id); }
		catch (e) { console.warn(`查不到 ${id} 的播放次數：${e.message}`); }
	}));
}
if (!checkOnly) await updateViews();

// ---------- 自製聲庫：讀 GitHub repo svs-voicebank-release 的 voicebanks/<藝人>/<聲庫>/ ----------
// 有 VOICEBANK.md 的資料夾算一個聲庫，名稱等資料來自同一位藝人的 artist.yaml。
// 每次產生頁面都重新查，查不到就沿用 data/voicebanks.json 上次的清單
const VOICEBANK_REPO = 'Hikari-Tsai/svs-voicebank-release';
const voicebanksPath = p('data/voicebanks.json');
let voicebanks = existsSync(voicebanksPath) ? JSON.parse(readFileSync(voicebanksPath, 'utf8')) : [];
async function fetchVoicebanks() {
	const get = async (url, headers) => {
		const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
		if (!res.ok) throw new Error(`GitHub 回應 ${res.status}`);
		return res;
	};
	// GitHub Actions 會提供 GITHUB_TOKEN（查詢次數上限較高）；repo 是公開的，本機沒有也能查
	const token = process.env.GITHUB_TOKEN;
	const { tree, truncated } = await (await get(`https://api.github.com/repos/${VOICEBANK_REPO}/git/trees/main?recursive=1`,
		{ 'User-Agent': 'homepage-build', ...(token && { Authorization: `Bearer ${token}` }) })).json();
	const ids = tree.map(f => f.path.match(/^voicebanks\/([^/]+\/[^/]+)\/VOICEBANK\.md$/)?.[1]).filter(Boolean);
	if (truncated || !ids.length) throw new Error('資料夾清單不完整');
	const info = {};
	await Promise.all([...new Set(ids.map(id => id.split('/')[0]))].map(async (artist) => {
		info[artist] = yaml.load(await (await get(`https://raw.githubusercontent.com/${VOICEBANK_REPO}/main/voicebanks/${artist}/artist.yaml`)).text());
	}));
	return ids.map((id) => {
		const [artist, bank] = id.split('/');
		const b = info[artist]?.voicebanks?.[bank] ?? {};
		return { id, name: b.name ?? id, language: b.language ?? null, developing: /開發中/.test(b.status_note ?? '') };
	});
}
if (!checkOnly) {
	try { voicebanks = await fetchVoicebanks(); }
	catch (e) { console.warn(`查不到聲庫清單（${e.message}），沿用上次的 ${voicebanks.length} 個`); }
}

// ---------- 歌曲數：Spotify 嵌入專輯或歌單時算全部曲目，重複的歌只算一次；其他作品都算 1 首 ----------
// 曲目清單存在 data/spotify-tracks.json，查過就不再查；只有歌單內容會變，每次都重新查，查不到才用上次的
const tracksPath = p('data/spotify-tracks.json');
const spotifyTracks = existsSync(tracksPath) ? JSON.parse(readFileSync(tracksPath, 'utf8')) : {};
const embedKey = (w) => {
	const m = !w.youtube && String(w.spotify ?? '').match(/open\.spotify\.com\/(?:embed\/)?((?:track|album|playlist)\/[A-Za-z0-9]+)/);
	return m ? m[1] : null;
};
async function fetchTracks(key) {
	const get = async (path) => {
		const res = await fetch(`https://open.spotify.com/${path}`, {
			headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(15000),
		});
		if (!res.ok) throw new Error(`Spotify 回應 ${res.status}`);
		return res.text();
	};
	const single = key.startsWith('track/');
	const [embed, page] = await Promise.all([get(`embed/${key}`), single ? '' : get(key).catch(() => '')]);
	const json = embed.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
	const entity = json && JSON.parse(json[1])?.props?.pageProps?.state?.data?.entity;
	const list = single ? (entity?.uri ? [entity] : []) : entity?.trackList ?? [];
	if (!list.length) throw new Error('頁面上找不到曲目');
	const tracks = Object.fromEntries(list.map(t => [t.uri.split(':').pop(),
		`${t.title} / ${t.subtitle ?? (t.artists ?? []).map(a => a.name).join(', ')}`.replace(/\s+/g, ' ')]));
	// 歌單很長時嵌入頁可能只列出前面的歌，總數以歌單頁面寫的為準，例："Playlist · Hikari Tsai · 61 items"
	const total = Number((page.match(/property="og:description" content="[^"]*· ([\d,]+) (?:songs?|items?)"/)?.[1] ?? '0').replace(/,/g, ''));
	return { unlisted: Math.max(0, total - list.length), tracks };
}
const embedKeys = [...new Set(works.filter(w => !w.hidden).map(embedKey).filter(Boolean))];
await Promise.all(embedKeys.filter(k => k.startsWith('playlist/') || !spotifyTracks[k]).map(async (key) => {
	try {
		spotifyTracks[key] = await fetchTracks(key);
	} catch (e) {
		console.warn(`查不到 Spotify ${key} 的曲目（${e.message}），${spotifyTracks[key] ? '沿用上次的清單' : '先算 1 首'}`);
	}
}));
const authorName = (a) => (a && typeof a === 'object' ? a.name : String(a)).trim();
const artistNames = (w) => (w.authors ?? []).map(authorName).map(n => STATS_ALIAS[n] ?? n);
// 統計數字和彈窗共用的歌曲清單。n 是這一列代表幾首（通常是 1），artists 是這首歌算在哪些藝人名下
// 同一首歌：Spotify 編號相同，或歌名和歌手都相同（單曲版和專輯版的編號會不一樣），只列第一次出現的
function listSongs(list) {
	const songs = [];
	const seen = new Map();
	const add = (id, name, song) => {
		const first = seen.get(id) ?? seen.get(name);
		if (first) for (const a of song.artists) first.artists.add(a);
		else songs.push(song);
		seen.set(id, first ?? song).set(name, first ?? song);
	};
	for (const w of list) {
		const key = embedKey(w);
		const card = cardAsSong(w);
		if (!key) { songs.push(card); continue; }
		const single = key.startsWith('track/');
		const { unlisted, tracks } = spotifyTracks[key] ?? { unlisted: 0, tracks: null };
		if (!tracks) { add(key, key, card); continue; }
		for (const [id, name] of Object.entries(tracks)) {
			const cut = name.lastIndexOf(' / ');
			const by = name.slice(cut + 3);
			// 歌單裡每首歌手不同，所以除了卡片的 authors，也看 Spotify 上寫的歌手
			const names = key.startsWith('playlist/') ? by.split(', ').map(n => STATS_ALIAS[n] ?? n) : [];
			add(id, name, single ? card : { title: name.slice(0, cut), by, url: `https://open.spotify.com/track/${id}`, n: 1, artists: new Set([...card.artists, ...names]) });
		}
		// 歌單太長、嵌入頁沒列完的部分：併成一列，連到整張歌單
		if (unlisted) add(key, key, { ...card, title: `${card.title} (+${unlisted})`, url: `https://open.spotify.com/${key}`, n: unlisted });
	}
	return songs;
}
function cardAsSong(w) {
	const text = (html) => String(html ?? '').replace(/<span\b[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
	const link = [embedKey(w) && `https://open.spotify.com/${embedKey(w)}`, w.link, w.youtube && `https://www.youtube.com/watch?v=${w.youtube}`,
		(String(w.media_html ?? '').match(/href="(https?:[^"]+)"/) || [])[1]].find(u => u && u !== '#');
	const title = text(w.title) || text(w.media_html);
	const n = w.songs ?? 1; // 合輯：works.yml 的 songs 欄位
	return { title: n > 1 ? `${title} (${n})` : title, by: (w.authors ?? []).map(authorName).join('、'), url: link, n, artists: new Set(artistNames(w)) };
}

const taipei = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
function dateOf(w) {
	if (w.date != null) {
		// YAML 會把 2025-11-07 讀成 Date；也接受只寫年份（2020）或年月（"2020-05"）
		const text = w.date instanceof Date ? w.date.toISOString().slice(0, 10) : String(w.date);
		return { iso: text, text };
	}
	const iso = dateKey(w) && dates[dateKey(w)];
	if (!iso) return null;
	return { iso, text: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : taipei.format(new Date(iso)) };
}

// ---------- 產生卡片 ----------
function authorUrl(a) {
	if (typeof a === 'object') return a.url;
	const v = authors[a];
	if (!v) return null;
	return /^https?:\/\//.test(v) ? v : `https://www.youtube.com/@${encodeURIComponent(v).replace(/%2E/gi, '.')}`;
}
function authorHtml(list) {
	return list.map(a => {
		const name = typeof a === 'object' ? a.name : a;
		const url = authorUrl(a);
		return url ? `<a href="${attr(url)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name);
	}).join('、');
}

function mediaHtml(w) {
	if (w.youtube) return [
		`<a data-fancybox href="https://www.youtube.com/embed/${w.youtube}">`,
		`\t<div class="aspect-ratio-box">`,
		`\t\t<img data-src="https://img.youtube.com/vi/${w.youtube}/hqdefault.jpg" width="640" alt="${attr(w.title ?? '')}" loading="lazy">`,
		`\t</div>`,
		`</a>`];
	if (w.spotify) return [`<iframe title="${attr(w.title ?? 'Spotify')}" style="border-radius:12px" data-src="${attr(w.spotify)}" width="100%" height="${w.spotify_height ?? 352}" frameBorder="0" allowfullscreen="" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`];
	if (w.disco) {
		const id = (w.disco.match(/\/e\/t\/(\d+)/) || [])[1];
		const idAttr = id ? `id="disco-track-${id}" name="disco-track-${id}" ` : '';
		return [`<iframe ${idAttr}allowfullscreen frameborder="0" class="disco-embed" title="${attr(w.title ?? 'DISCO')}" data-src="${attr(w.disco)}" width="480" height="235" loading="lazy"></iframe>`];
	}
	if (w.image) return [`<a href="${attr(w.image_link ?? w.link ?? '#')}"><img data-src="${attr(w.image)}" alt="${attr(w.title ?? '')}" loading="lazy"></a>`];
	return w.media_html.trimEnd().split('\n');
}

// 類型標籤的配色：COVER、ORIGINAL 各一色，其他類型共用一色
function typeClass(type) {
	return type === 'COVER' ? 'type-cover' : type === 'ORIGINAL' ? 'type-original' : 'type-other';
}
function roleChips(w, type) {
	// 類型和工作項目同名時（例如 BGM）只留類型標籤
	return (w.roles ?? []).filter(r => (ROLE_SHORT[r] ?? r) !== type).map(r => `<span class="work-chip" title="${attr(r)}">${esc(ROLE_SHORT[r] ?? r)}</span>`).join('');
}

function card(w) {
	const filters = w.filters ?? [...new Set((w.roles ?? []).map(r => ROLE_FILTER[r]).filter(Boolean))];
	const link = w.link ?? (w.youtube ? `https://www.youtube.com/watch?v=${w.youtube}` : '#');
	const popup = w.popup ?? Boolean(w.youtube);
	const d = dateOf(w);
	const L = [];
	L.push(`<div class="entry col-md-4 col-sm-6 col-12${filters.length ? ' ' + filters.join(' ') : ''}">`);
	L.push(`\t<div class="grid-inner">`);
	const type = w.type ? TYPE_LABEL[w.type] : null;
	// YouTube 縮圖和圖片：標籤疊在圖片角落；播放器（Spotify、DISCO 等）會被擋住，改放在下方
	const overlay = Boolean(w.youtube || w.image);
	const chips = roleChips(w, type);
	L.push(`\t\t<div class="entry-image">`);
	for (const l of mediaHtml(w)) L.push(`\t\t\t${l}`);
	if (overlay && type) L.push(`\t\t\t<span class="work-type ${typeClass(type)}">${esc(type)}</span>`);
	if (overlay && chips) L.push(`\t\t\t<div class="work-tags">${chips}</div>`);
	L.push(`\t\t</div>`);
	if (!overlay && (type || chips))
		L.push(`\t\t<div class="work-tags work-tags-inline">${type ? `<span class="work-type ${typeClass(type)}">${esc(type)}</span>` : ''}${chips}</div>`);
	if (w.title) {
		L.push(`\t\t<div class="entry-title">`);
		L.push(`\t\t\t<h2><a ${popup ? 'data-fancybox ' : ''}href="${attr(link)}">${w.title}</a></h2>`);
		L.push(`\t\t</div>`);
	}
	const meta = [];
	if (w.authors?.length) meta.push(`<span class="work-authors"><i class="bi-person-circle"></i>${authorHtml(w.authors)}</span>`);
	if (d) meta.push(`<span class="yt-date"><i class="bi-calendar3"></i><time datetime="${attr(d.iso)}">${esc(d.text)}</time></span>`);
	const plays = views[ytId(w)];
	if (plays != null) meta.push(`<span class="yt-views"><i class="bi-play-circle"></i><span class="visually-hidden" data-i18n="ui.views">${i18n['ui.views'].zh}</span>${plays.toLocaleString('en-US')}</span>`);
	if (meta.length) L.push(`\t\t<p class="work-meta">${meta.join('')}</p>`);
	if (w.title && w.note) {
		L.push(`\t\t<div class="entry-content">`);
		L.push(`\t\t\t<p class="work-note">${autoLink(w.note)}</p>`);
		L.push(`\t\t</div>`);
	}
	L.push(`\t</div>`);
	L.push(`</div>`);
	return L;
}

// ---------- 多語系：data/i18n.yml → 頁面文字（中文）＋ 切換用的翻譯資料 ----------
const i18n = yaml.load(readFileSync(p('data/i18n.yml'), 'utf8')) || {};
for (const v of Object.values(i18n)) if (v && typeof v === 'object') for (const lang of Object.keys(v)) v[lang] = autoLink(v[lang]);
const LANGS = ['zh', 'en', 'ja'];

// 找到 from 之後與開頭標籤配對的結束標籤位置（會處理同名標籤的巢狀）
function findClose(s, tag, from) {
	const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
	re.lastIndex = from;
	let depth = 1, m;
	while ((m = re.exec(s))) {
		if (m[0].endsWith('/>')) continue;
		depth += m[1] ? -1 : 1;
		if (depth === 0) return m.index;
	}
	return -1;
}

function applyI18n(tpl) {
	const used = new Set();
	const errors = [];
	// 1) data-i18n="key"：把元素內容換成 i18n.yml 裡的中文
	let out = '', pos = 0, m;
	const openRe = /<([a-zA-Z][\w-]*)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>/g;
	while ((m = openRe.exec(tpl))) {
		const [open, tag, key] = m;
		used.add(key);
		const zh = i18n[key]?.zh;
		if (zh == null) { errors.push(`data/i18n.yml 缺少「${key}」的 zh`); continue; }
		const innerStart = m.index + open.length;
		const innerEnd = findClose(tpl, tag, innerStart);
		if (innerEnd < 0) { errors.push(`src/index.html 裡「${key}」的 <${tag}> 找不到結束標籤`); continue; }
		out += tpl.slice(pos, innerStart) + zh;
		pos = innerEnd;
		openRe.lastIndex = innerEnd;
	}
	out += tpl.slice(pos);
	// 2) data-i18n-placeholder / data-i18n-aria-label：換屬性值
	out = out.replace(/<[^>]*\sdata-i18n-(?:placeholder|aria-label)="[^"]+"[^>]*>/g, (tagStr) => {
		for (const name of ['placeholder', 'aria-label']) {
			const km = tagStr.match(new RegExp(`\\sdata-i18n-${name}="([^"]+)"`));
			if (!km) continue;
			used.add(km[1]);
			const zh = i18n[km[1]]?.zh;
			if (zh == null) { errors.push(`data/i18n.yml 缺少「${km[1]}」的 zh`); continue; }
			const re = new RegExp(`(\\s${name}=")[^"]*(")`);
			tagStr = re.test(tagStr) ? tagStr.replace(re, `$1${attr(zh)}$2`) : tagStr.replace(/\s*\/?>$/, (end) => ` ${name}="${attr(zh)}"${end}`);
		}
		return tagStr;
	});
	return { out, used, errors };
}

const rawTemplate = readFileSync(p('src/index.html'), 'utf8');
const { out: template, used: i18nUsed, errors: i18nErrors } = applyI18n(rawTemplate);
for (const key of Object.keys(i18n)) {
	if (!i18nUsed.has(key) && !key.startsWith('ui.')) console.warn(`data/i18n.yml 的「${key}」沒有在頁面上使用`);
	for (const lang of LANGS) if (i18n[key]?.[lang] == null) console.warn(`data/i18n.yml 的「${key}」沒有 ${lang}，會顯示中文`);
}
if (i18nErrors.length) {
	console.error('翻譯資料有問題：\n' + i18nErrors.join('\n'));
	process.exit(1);
}
const i18nData = Object.fromEntries(LANGS.map(lang => [lang,
	Object.fromEntries(Object.entries(i18n).filter(([, v]) => v?.[lang] != null).map(([k, v]) => [k, String(v[lang])]))]));
const i18nScript = `<script id="i18n-data" type="application/json">${JSON.stringify(i18nData).replace(/</g, '\\u003c')}</script>`;

const nl = template.includes('\r\n') ? '\r\n' : '\n';
const marker = template.match(/^([ \t]*)<!-- @works[^\n]*?-->\r?$/m);
if (!marker) { console.error('src/index.html 裡找不到 <!-- @works --> 標記'); process.exit(1); }
const indent = marker[1];
// 依日期由新到舊排序；沒有日期的作品放最後，維持 works.yml 裡的順序
const sortKey = (w) => { const d = dateOf(w); return d ? d.text : ''; };
const visible = works.filter(w => !w.hidden)
	.map((w, i) => ({ w, i, k: sortKey(w) }))
	.sort((a, b) => (a.k === b.k ? a.i - b.i : a.k < b.k ? 1 : -1))
	.map(x => x.w);
// 統計：歌曲數 = 顯示中的作品，專輯和歌單算全部曲目，重複的只算一次；合作藝人 = 這些作品 authors 裡不重複的名字
const artists = new Map(); // 名字 → 連結（沒有就是 null），依最近合作的順序
for (const a of visible.flatMap(w => w.authors ?? [])) {
	const name = STATS_ALIAS[authorName(a)] ?? authorName(a);
	if (name && !STATS_EXCLUDE.has(name) && !artists.get(name)) artists.set(name, authorUrl(name) ?? authorUrl(a));
}
const songs = listSongs(visible);
const songsBy = (name) => songs.reduce((sum, s) => sum + (s.artists.has(name) ? s.n : 0), 0);
const linked = (text, url) => (url ? `<a href="${attr(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
let songNo = 1;
const stats = {
	year: taipei.format(new Date()).slice(0, 4), // 頁尾的版權年份
	songs: songs.reduce((sum, s) => sum + s.n, 0),
	artists: artists.size,
	voicebanks: voicebanks.length,
	voicebank_list: voicebanks.map((v) => {
		const t = (key) => `<span data-i18n="${key}">${i18n[key].zh}</span>`;
		const lang = v.language && (i18n[`ui.voicebank_${v.language}`] ? t(`ui.voicebank_${v.language}`) : esc(v.language));
		const detail = [lang, v.developing && t('ui.voicebank_developing')].filter(Boolean).join(' · ');
		return `<li>${linked(v.name, `https://hikari-tsai.github.io/svs-voicebank-release/#${v.id.replace('/', '-')}`)}${detail ? `<div>${detail}</div>` : ''}</li>`;
	}).join(''),
	artist_list: [...artists].map(([name, url]) => `<li>${linked(name, url)} <small>(${songsBy(name)})</small></li>`).join(''),
	song_list: songs.map((s) => {
		const li = `<li value="${songNo}">${linked(s.title, s.url)}${s.by ? `<span>${esc(s.by)}</span>` : ''}</li>`;
		songNo += s.n;
		return li;
	}).join(''),
};
const body = visible.flatMap(card).map(l => indent + l).join(nl);

if (checkOnly) {
	console.log(`資料正確：${visible.length} 張卡片（另有 ${works.length - visible.length} 張隱藏），歌曲 ${stats.songs} 首，合作藝人 ${stats.artists} 位`);
	process.exit(0);
}

const i18nMarker = template.match(/^([ \t]*)<!-- @i18n[^\n]*?-->\r?$/m);
if (!i18nMarker) { console.error('src/index.html 裡找不到 <!-- @i18n --> 標記'); process.exit(1); }
const banner = `<!-- 此檔由 tools/build.mjs 自動產生，請勿直接修改。作品請改 data/works.yml，文字與翻譯請改 data/i18n.yml，其他內容請改 src/index.html。 -->`;
const html = template
	.replace(marker[0], body)
	.replace(i18nMarker[0], i18nMarker[1] + i18nScript)
	.replace(/@@stats\.(\w+)@@/g, (m, k) => (k in stats ? String(stats[k]) : m))
	.replace(/^(<!DOCTYPE html>\r?\n)/i, `$1${banner}${nl}`);
writeFileSync(p('index.html'), html);
writeFileSync(datesPath, JSON.stringify(Object.fromEntries(Object.entries(dates).sort()), null, 1) + '\n');
writeFileSync(viewsPath, JSON.stringify(Object.fromEntries(Object.entries(views).sort()), null, 1) + '\n');
writeFileSync(voicebanksPath, JSON.stringify(voicebanks, null, 1) + '\n');
writeFileSync(tracksPath, JSON.stringify(Object.fromEntries(Object.entries(spotifyTracks).sort()), null, 1) + '\n');
console.log(`已產生 index.html：${visible.length} 張卡片（另有 ${works.length - visible.length} 張隱藏），歌曲 ${stats.songs} 首，合作藝人 ${stats.artists} 位，聲庫 ${stats.voicebanks} 個`);

// 登入 YouTube，讓 sync-playlist.mjs 可以修改播放清單（只需要做一次，授權失效時再做一次）
// 用法：node tools/youtube-auth.mjs ~/Downloads/client_secret_xxx.json            只給這台電腦用
//       node tools/youtube-auth.mjs ~/Downloads/client_secret_xxx.json --github   同時存進 GitHub，給 Actions 用
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { CONFIG_PATH, loadConfig, requestToken, listAll } from './lib/youtube.mjs';

const REPO = 'Hikari-Tsai/homepage';
const fail = (msg) => { console.error(msg); process.exit(1); };
const jsonPath = process.argv.slice(2).find(a => !a.startsWith('--'));
let { clientId, clientSecret } = loadConfig();
if (jsonPath) {
	const { installed } = JSON.parse(readFileSync(jsonPath, 'utf8'));
	if (!installed) fail('這個檔案不是「電腦版應用程式」的 OAuth 用戶端，請在 Google Cloud 重新建立，類型選「電腦版應用程式」。');
	({ client_id: clientId, client_secret: clientSecret } = installed);
}
if (!clientId || !clientSecret) fail('請附上從 Google Cloud 下載的 JSON：node tools/youtube-auth.mjs ~/Downloads/client_secret_xxx.json');

// ---------- 在瀏覽器登入，Google 會把結果送回這台電腦的暫時網址 ----------
const state = randomBytes(16).toString('hex');
const verifier = randomBytes(48).toString('base64url');
const server = createServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const redirect = `http://127.0.0.1:${server.address().port}`;
const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
	client_id: clientId, redirect_uri: redirect, response_type: 'code', state,
	scope: 'https://www.googleapis.com/auth/youtube',
	access_type: 'offline', prompt: 'consent',
	code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
});
console.log(`請在瀏覽器登入並同意授權。如果沒有自動打開，請自己開這個網址：\n${authUrl}\n`);
if (process.platform === 'darwin') spawn('open', [authUrl], { stdio: 'ignore' }).on('error', () => {});

const code = await new Promise((resolve, reject) => {
	const timer = setTimeout(() => reject(new Error('等了 5 分鐘沒有完成登入')), 300000);
	server.on('request', (req, res) => {
		const q = new URL(req.url, redirect).searchParams;
		if (q.get('state') !== state) { res.writeHead(404).end(); return; }
		res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
		res.end(q.get('code') ? '登入完成，可以關掉這個分頁，回到終端機。' : '沒有完成授權，請回到終端機。');
		clearTimeout(timer);
		q.get('code') ? resolve(q.get('code')) : reject(new Error(`沒有完成授權：${q.get('error')}`));
	});
}).catch(e => fail(e.message));
server.close();

const tokens = await requestToken({
	client_id: clientId, client_secret: clientSecret, code, code_verifier: verifier,
	grant_type: 'authorization_code', redirect_uri: redirect,
}).catch(e => fail(e.message));
if (!tokens.refresh_token) fail('Google 沒有給長期授權，請再執行一次。');

// ---------- 存檔 ----------
mkdirSync(dirname(CONFIG_PATH), { recursive: true, mode: 0o700 });
writeFileSync(CONFIG_PATH, JSON.stringify({ clientId, clientSecret, refreshToken: tokens.refresh_token }, null, 1) + '\n', { mode: 0o600 });
chmodSync(CONFIG_PATH, 0o600);
console.log(`已存到 ${CONFIG_PATH}（只有你的帳號能讀取）`);

if (process.argv.includes('--github')) {
	// 金鑰從標準輸入傳給 gh，不會出現在指令或畫面上
	const gh = (args, input) => {
		if (spawnSync('gh', [...args, '--repo', REPO], { input, stdio: ['pipe', 'ignore', 'inherit'] }).status !== 0) fail(`存到 GitHub 失敗：gh ${args.join(' ')}`);
	};
	gh(['secret', 'set', 'YOUTUBE_CLIENT_ID'], clientId);
	gh(['secret', 'set', 'YOUTUBE_CLIENT_SECRET'], clientSecret);
	gh(['secret', 'set', 'YOUTUBE_REFRESH_TOKEN'], tokens.refresh_token);
	console.log(`已存進 GitHub（${REPO}）`);
}

// ---------- 列出播放清單，方便貼到 data/playlist.yml ----------
const lists = await listAll(tokens.access_token, 'playlists', { part: 'snippet,status', mine: 'true' }).catch(e => fail(e.message));
if (!lists.length) fail('登入的頻道沒有播放清單。如果選錯頻道，請再執行一次並選對頻道。');
console.log(`\n頻道「${lists[0].snippet.channelTitle}」的播放清單，把要同步的網址貼到 data/playlist.yml：`);
for (const l of lists) console.log(`  - https://www.youtube.com/playlist?list=${l.id}  # ${l.snippet.title}（${{ public: '公開', unlisted: '不公開', private: '私人' }[l.status.privacyStatus] ?? l.status.privacyStatus}）`);

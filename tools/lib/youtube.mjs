// YouTube 登入（OAuth）與 API 呼叫，給 sync-playlist.mjs 與 youtube-auth.mjs 共用
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// 本機的授權存在專案資料夾外面，避免不小心 commit
export const CONFIG_PATH = join(homedir(), '.config', 'hikari-homepage', 'youtube.json');
const API = 'https://www.googleapis.com/youtube/v3/';

// GitHub Actions 用環境變數（Secrets），本機用 youtube-auth.mjs 存下來的檔案
export function loadConfig() {
	const file = existsSync(CONFIG_PATH) ? JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) : {};
	const e = process.env;
	return {
		clientId: e.YOUTUBE_CLIENT_ID || file.clientId,
		clientSecret: e.YOUTUBE_CLIENT_SECRET || file.clientSecret,
		refreshToken: e.YOUTUBE_REFRESH_TOKEN || file.refreshToken,
	};
}

export async function requestToken(params) {
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(30000),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const err = new Error(`Google 登入失敗：${data.error ?? res.status} ${data.error_description ?? ''}`.trim());
		err.reason = data.error;
		throw err;
	}
	return data;
}

export async function getAccessToken({ clientId, clientSecret, refreshToken }) {
	try {
		return (await requestToken({
			client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token',
		})).access_token;
	} catch (e) {
		if (e.reason === 'invalid_grant')
			e.message = 'YouTube 授權已失效，請重新執行 node tools/youtube-auth.mjs（如果每 7 天就失效一次，表示 Google Cloud 的 OAuth 發布狀態還是「測試」）';
		throw e;
	}
}

export async function api(token, path, params, body) {
	const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, {
		method: body ? 'POST' : 'GET',
		headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
		body: body && JSON.stringify(body),
		signal: AbortSignal.timeout(30000),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const err = new Error(data.error?.message ?? `HTTP ${res.status}`);
		err.status = res.status;
		err.reason = data.error?.errors?.[0]?.reason;
		throw err;
	}
	return data;
}

export async function listAll(token, path, params) {
	const items = [];
	let pageToken;
	do {
		const page = await api(token, path, { ...params, maxResults: 50, ...(pageToken && { pageToken }) });
		items.push(...(page.items ?? []));
		pageToken = page.nextPageToken;
	} while (pageToken);
	return items;
}

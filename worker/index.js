/**
 * Decap CMS  ->  GitHub OAuth proxy, as a Cloudflare Worker.
 * ---------------------------------------------------------------------------
 * WHY: Decap's "Login with GitHub" needs a tiny server-side step (GitHub will not
 * give a token to a purely static page without exposing the client secret).
 * This file is a clean, minimal Worker for that step.
 *
 * ROUTES (Decap expects exactly these two):
 *   GET /auth      -> sends the editor to GitHub's authorize page
 *   GET /callback  -> GitHub returns here with ?code=...; we swap it for a token and
 *                     hand it to the Decap window with window.postMessage
 *
 * CONFIG (Cloudflare dashboard -> Worker -> Settings -> Variables and Secrets):
 *   GITHUB_CLIENT_ID      (text)    from the GitHub OAuth App
 *   GITHUB_CLIENT_SECRET  (SECRET)  from the GitHub OAuth App  - never put it in the repo
 *   ALLOWED_ORIGINS       (text)    comma-separated sites allowed to receive the token, e.g.
 *                                   https://believeinthem.org,https://www.believeinthem.org
 *   OAUTH_SCOPE           (text, optional)  default "repo,user". Use "public_repo,user" for a public repo
 *                                   if you want the narrowest permission.
 */

const GITHUB_AUTHORIZE = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN = 'https://github.com/login/oauth/access_token';

const allowedOrigins = (env) =>
	String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const getCookie = (request, name) => {
	const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
	return m ? m[1] : null;
};

// HTML page that talks to the Decap window that opened this popup.
function popupResponse(status, payload, env, extraHeaders = {}) {
	const message = `authorization:github:${status}:${JSON.stringify(payload)}`;
	const safeMessage = JSON.stringify(message).replace(/</g, '\\u003c');
	const origins = JSON.stringify(allowedOrigins(env)).replace(/</g, '\\u003c');
	const html = `<!doctype html><meta charset="utf-8"><title>Signing in…</title>
<p style="font-family:system-ui;padding:24px">Signing you in… you can close this window if it does not close by itself.</p>
<script>
(function () {
  var allowed = ${origins};
  var message = ${safeMessage};
  function receive(e) {
    // Only hand the token to a window whose origin we trust.
    if (allowed.indexOf(e.origin) === -1) { document.body.insertAdjacentText('beforeend', 'Origin not allowed: ' + e.origin); return; }
    window.opener.postMessage(message, e.origin);
    window.removeEventListener('message', receive, false);
  }
  window.addEventListener('message', receive, false);
  // Step 1 of Decap's handshake: tell the opener we are ready; it replies, then we send the token.
  window.opener.postMessage('authorizing:github', '*');
})();
</script>`;
	return new Response(html, {
		status: 200,
		headers: {
			'Content-Type': 'text/html;charset=UTF-8',
			'Set-Cookie': 'oauth_state=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax',
			...extraHeaders
		}
	});
}

async function handleAuth(url, env) {
	if (!env.GITHUB_CLIENT_ID) return new Response('GITHUB_CLIENT_ID is not set on this Worker.', { status: 500 });
	const state = crypto.randomUUID();
	const authorize = new URL(GITHUB_AUTHORIZE);
	authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
	authorize.searchParams.set('redirect_uri', `${url.origin}/callback`);
	authorize.searchParams.set('scope', env.OAUTH_SCOPE || 'repo,user');
	authorize.searchParams.set('state', state);
	return new Response(null, {
		status: 302,
		headers: {
			Location: authorize.toString(),
			'Set-Cookie': `oauth_state=${state}; Max-Age=600; Path=/; Secure; HttpOnly; SameSite=Lax`
		}
	});
}

async function handleCallback(url, request, env) {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	if (!code || !state || state !== getCookie(request, 'oauth_state')) {
		return popupResponse('error', { message: 'Login session expired or invalid. Close this window and try again.' }, env);
	}
	try {
		const res = await fetch(GITHUB_TOKEN, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'decap-oauth-proxy' },
			body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code })
		});
		const data = await res.json();
		if (!data.access_token) {
			return popupResponse('error', { message: data.error_description || data.error || 'GitHub did not return a token.' }, env);
		}
		return popupResponse('success', { token: data.access_token, provider: 'github' }, env);
	} catch (err) {
		return popupResponse('error', { message: 'Could not reach GitHub. Try again.' }, env);
	}
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
		if (url.pathname === '/auth') return handleAuth(url, env);
		if (url.pathname === '/callback') return handleCallback(url, request, env);
		return new Response('Decap CMS GitHub OAuth proxy is running.', { status: 200 });
	}
};

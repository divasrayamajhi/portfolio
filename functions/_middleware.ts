import {
  HONEYPOT_PATHS,
  MALICIOUS_UA_PATTERNS,
  logEdgeSecurityEvent,
  readEdgeSecuritySettings,
  type CfPagesContext,
} from './_lib/cfSecurity.ts';

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

export async function onRequest(context: CfPagesContext): Promise<Response> {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const lowerPath = url.pathname.toLowerCase();
  const ua = (request.headers.get('user-agent') || '').trim();

  let settings = await readEdgeSecuritySettings(env).catch(() => ({
    blockBadBots: true,
    blockEmptyUserAgentOnApi: true,
    enableHoneypotRoutes: true,
    maxLoginAttempts: 5,
    lockoutMinutes: 15,
  }));

  // Honeypot scanner trap routes
  if (settings.enableHoneypotRoutes && HONEYPOT_PATHS.has(lowerPath)) {
    await logEdgeSecurityEvent(env, 'honeypot_trap', request, `Scanner probed ${lowerPath}`);
    return new Response('Forbidden', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  // Known malicious bot / vulnerability scanner UA shield
  if (settings.blockBadBots && ua.length > 0) {
    for (const pattern of MALICIOUS_UA_PATTERNS) {
      if (pattern.test(ua)) {
        await logEdgeSecurityEvent(
          env,
          'bot_blocked',
          request,
          `Blocked crawler/scanner UA: ${ua.slice(0, 60)}`
        );
        return new Response('Automated crawling is not permitted.', {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    }
  }

  // Block missing/malformed UA on API write methods
  if (
    settings.blockEmptyUserAgentOnApi &&
    url.pathname.startsWith('/api/') &&
    request.method !== 'GET' &&
    ua.length < 4
  ) {
    await logEdgeSecurityEvent(
      env,
      'bot_blocked',
      request,
      'Blocked empty or malformed User-Agent on API write'
    );
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('X-DNS-Prefetch-Control', 'off');

  if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    if (url.pathname.startsWith('/api/admin')) {
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
  }

  return new Response(NULL_BODY_STATUSES.has(response.status) ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

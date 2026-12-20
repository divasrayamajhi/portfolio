import { DEFAULT_PORTFOLIO } from '../../src/data/defaultPortfolio.ts';
import type { PortfolioData } from '../../src/types/portfolio.ts';
import {
  buildVCardString,
  sanitizePortfolioData,
} from '../../src/utils/portfolioSanitizer.ts';
import {
  checkEdgeLoginLockout,
  clearEdgeLoginFailures,
  createEdgeChallenge,
  createEdgeSessionToken,
  extractBearerToken,
  getClientIp,
  getEdgeSecurityEvents,
  getEnvAdminCredentials,
  hashPasswordPbkdf2,
  isSafeFilename,
  jsonResponse,
  listEdgeUploadedMedia,
  logEdgeSecurityEvent,
  readEdgeSecuritySettings,
  readStoredEdgeAdminAuth,
  recordEdgeLoginFailure,
  revokeEdgeSessionToken,
  timingSafeStringEqual,
  verifyEdgeChallenge,
  verifyEdgeSessionToken,
  verifyPasswordPbkdf2,
  writeEdgeSecuritySettings,
  writeStoredEdgeAdminAuth,
  type CfEnv,
  type CfPagesContext,
} from '../_lib/cfSecurity.ts';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'application/pdf': '.pdf',
  'application/json': '.json',
  'text/json': '.json',
};

function resolveEdgeUploadExt(file: File): string | null {
  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_MIME_TO_EXT[baseMime]) {
    return ALLOWED_MIME_TO_EXT[baseMime];
  }
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.json')) {
    return '.json';
  }
  if (lowerName.endsWith('.ico')) {
    return '.ico';
  }
  return null;
}

const MAX_KV_UPLOAD_BYTES = 20 * 1024 * 1024; // 20MB (Cloudflare KV value cap is 25MB)

async function readEdgePortfolio(env: CfEnv): Promise<PortfolioData> {
  if (!env.PORTFOLIO_KV) {
    return sanitizePortfolioData(DEFAULT_PORTFOLIO);
  }
  try {
    const raw = await env.PORTFOLIO_KV.get('portfolio:data', 'json');
    if (!raw) {
      return sanitizePortfolioData(DEFAULT_PORTFOLIO);
    }
    return sanitizePortfolioData(raw);
  } catch {
    return sanitizePortfolioData(DEFAULT_PORTFOLIO);
  }
}

async function parseJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

async function requireEdgeAuth(
  context: CfPagesContext
): Promise<{ username: string; sid: string } | Response> {
  const token = extractBearerToken(context.request);
  const session = await verifyEdgeSessionToken(context.env, token);
  if (!session) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }
  return session;
}

export async function onRequest(context: CfPagesContext): Promise<Response> {
  try {
    return await handleApiRequest(context);
  } catch (err) {
    console.error('Edge API error:', err);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}

async function handleApiRequest(context: CfPagesContext): Promise<Response> {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const pathname = new URL(request.url).pathname.replace(/\/+$/, '');

  // ---------- PUBLIC ROUTES ----------

  if (method === 'GET' && pathname === '/api/portfolio') {
    const data = await readEdgePortfolio(env);
    return jsonResponse(data, 200);
  }

  if (method === 'GET' && pathname === '/api/vcard') {
    const data = await readEdgePortfolio(env);
    const vcf = buildVCardString(data.contact.vcard);
    const safeFile =
      data.contact.vcard.fullName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'contact';
    return new Response(vcf, {
      status: 200,
      headers: {
        'Content-Type': 'text/vcard; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFile}.vcf"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // ---------- ADMIN AUTH ROUTES ----------

  if (method === 'GET' && pathname === '/api/admin/auth/status') {
    const envCreds = getEnvAdminCredentials(env);
    const stored = await readStoredEdgeAdminAuth(env);
    const token = extractBearerToken(request);
    const session = await verifyEdgeSessionToken(env, token);

    return jsonResponse({
      needsSetup: !envCreds && !stored,
      envManaged: Boolean(envCreds),
      storageConfigured: Boolean(env.PORTFOLIO_KV),
      platform: 'cloudflare',
      authenticated: Boolean(session),
      username: session?.username || null,
    });
  }

  if (method === 'GET' && pathname === '/api/admin/challenge') {
    const challenge = await createEdgeChallenge(env);
    return jsonResponse(challenge);
  }

  if (method === 'POST' && pathname === '/api/admin/setup') {
    const envCreds = getEnvAdminCredentials(env);
    const existing = await readStoredEdgeAdminAuth(env);
    if (envCreds || existing) {
      return jsonResponse(
        { error: 'Admin credentials are already configured. Please sign in.' },
        409
      );
    }

    if (!env.PORTFOLIO_KV) {
      return jsonResponse(
        {
          error:
            'Cloudflare KV storage (PORTFOLIO_KV) is not bound yet. Either bind a KV namespace named PORTFOLIO_KV or set ADMIN_USERNAME & ADMIN_PASSWORD in Cloudflare Pages Settings → Variables and Secrets.',
        },
        503
      );
    }

    const body = await parseJsonBody(request);
    const botCheck = await verifyEdgeChallenge(env, body.challengeToken, body.website);
    if (!botCheck.ok) {
      await logEdgeSecurityEvent(
        env,
        'bot_blocked',
        request,
        botCheck.reason || 'Failed setup anti-bot check'
      );
      return jsonResponse(
        { error: botCheck.reason || 'Security verification failed' },
        403
      );
    }

    const cleanUsername = typeof body.username === 'string' ? body.username.trim() : '';
    const cleanPassword = typeof body.password === 'string' ? body.password : '';

    if (cleanUsername.length < 3 || cleanUsername.length > 40) {
      return jsonResponse(
        { error: 'Username must be between 3 and 40 characters.' },
        400
      );
    }
    if (cleanPassword.length < 8 || cleanPassword.length > 128) {
      return jsonResponse(
        { error: 'Password must be at least 8 characters long.' },
        400
      );
    }

    const passwordHash = await hashPasswordPbkdf2(cleanPassword);
    await writeStoredEdgeAdminAuth(env, {
      username: cleanUsername,
      passwordHash,
      updatedAt: new Date().toISOString(),
    });

    const token = await createEdgeSessionToken(env, cleanUsername);
    await logEdgeSecurityEvent(
      env,
      'auth_success',
      request,
      `Initial admin account claimed (${cleanUsername})`
    );

    return jsonResponse(
      {
        token,
        username: cleanUsername,
        envManaged: false,
      },
      201
    );
  }

  if (method === 'POST' && pathname === '/api/admin/login') {
    const ip = getClientIp(request);
    const lockout = await checkEdgeLoginLockout(env, ip);
    if (lockout.locked) {
      await logEdgeSecurityEvent(
        env,
        'rate_limited',
        request,
        `Locked out login attempt (${lockout.retryAfterSec}s remaining)`
      );
      return jsonResponse(
        {
          error: `Too many failed attempts. Try again in ${Math.ceil(
            lockout.retryAfterSec / 60
          )} minute(s).`,
        },
        429
      );
    }

    const body = await parseJsonBody(request);
    const botCheck = await verifyEdgeChallenge(env, body.challengeToken, body.website);
    if (!botCheck.ok) {
      await logEdgeSecurityEvent(
        env,
        'bot_blocked',
        request,
        botCheck.reason || 'Failed login anti-bot check'
      );
      return jsonResponse(
        { error: botCheck.reason || 'Security check failed. Please retry.' },
        403
      );
    }

    const cleanUsername = typeof body.username === 'string' ? body.username.trim() : '';
    const cleanPassword = typeof body.password === 'string' ? body.password : '';

    const envCreds = getEnvAdminCredentials(env);
    const stored = await readStoredEdgeAdminAuth(env);

    if (!envCreds && !stored) {
      return jsonResponse(
        {
          error: 'Admin credentials have not been set up yet.',
          needsSetup: true,
        },
        409
      );
    }

    let valid = false;
    let resolvedUsername = cleanUsername;

    if (envCreds) {
      const userOk = await timingSafeStringEqual(cleanUsername, envCreds.username);
      const passOk = await timingSafeStringEqual(cleanPassword, envCreds.password);
      valid = userOk && passOk;
      resolvedUsername = envCreds.username;
    } else if (stored) {
      const userOk = await timingSafeStringEqual(cleanUsername, stored.username);
      const passOk = await verifyPasswordPbkdf2(cleanPassword, stored.passwordHash);
      valid = userOk && passOk;
      resolvedUsername = stored.username;
    }

    if (!valid) {
      const settings = await readEdgeSecuritySettings(env);
      const failState = await recordEdgeLoginFailure(
        env,
        ip,
        settings.maxLoginAttempts,
        settings.lockoutMinutes
      );
      await logEdgeSecurityEvent(
        env,
        'auth_failed',
        request,
        `Invalid admin login attempt for "${cleanUsername.slice(0, 32)}"`
      );
      return jsonResponse(
        {
          error: failState.locked
            ? `Account temporarily locked for ${settings.lockoutMinutes} minutes due to failed attempts.`
            : `Invalid username or password. ${failState.remaining} attempt(s) remaining.`,
        },
        401
      );
    }

    await clearEdgeLoginFailures(env, ip);
    const token = await createEdgeSessionToken(env, resolvedUsername);
    await logEdgeSecurityEvent(
      env,
      'auth_success',
      request,
      `Admin signed in (${resolvedUsername})`
    );

    return jsonResponse({
      token,
      username: resolvedUsername,
      envManaged: Boolean(envCreds),
    });
  }

  if (method === 'POST' && pathname === '/api/admin/logout') {
    const token = extractBearerToken(request);
    await revokeEdgeSessionToken(env, token);
    return jsonResponse({ ok: true });
  }

  // ---------- PROTECTED ADMIN CMS ROUTES ----------

  if (method === 'POST' && pathname === '/api/admin/password') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (getEnvAdminCredentials(env)) {
      return jsonResponse(
        {
          error:
            'Credentials are managed via ADMIN_USERNAME / ADMIN_PASSWORD environment variables in Cloudflare Pages Settings.',
        },
        400
      );
    }
    const stored = await readStoredEdgeAdminAuth(env);
    if (!stored || !env.PORTFOLIO_KV) {
      return jsonResponse({ error: 'No stored admin record found.' }, 400);
    }

    const body = await parseJsonBody(request);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const newUsername = typeof body.newUsername === 'string' ? body.newUsername.trim() : '';

    if (!(await verifyPasswordPbkdf2(currentPassword, stored.passwordHash))) {
      return jsonResponse({ error: 'Current password is incorrect.' }, 401);
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return jsonResponse({ error: 'New password must be at least 8 characters.' }, 400);
    }

    const nextUsername =
      newUsername.length >= 3 ? newUsername.slice(0, 40) : stored.username;
    await writeStoredEdgeAdminAuth(env, {
      username: nextUsername,
      passwordHash: await hashPasswordPbkdf2(newPassword),
      updatedAt: new Date().toISOString(),
    });
    await logEdgeSecurityEvent(
      env,
      'auth_success',
      request,
      `Admin credentials rotated (${nextUsername})`
    );
    return jsonResponse({ ok: true, username: nextUsername });
  }

  if (method === 'PUT' && pathname === '/api/admin/portfolio') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_KV) {
      return jsonResponse(
        {
          error:
            'Bind a Cloudflare KV namespace named PORTFOLIO_KV in Cloudflare Pages → Settings → Bindings to persist CMS edits.',
        },
        503
      );
    }

    const body = await parseJsonBody(request);
    const clean = sanitizePortfolioData(body);
    await env.PORTFOLIO_KV.put('portfolio:data', JSON.stringify(clean));
    return jsonResponse(clean);
  }

  if (method === 'POST' && pathname === '/api/admin/portfolio/reset') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    const clean = sanitizePortfolioData(DEFAULT_PORTFOLIO);
    if (env.PORTFOLIO_KV) {
      await env.PORTFOLIO_KV.put('portfolio:data', JSON.stringify(clean));
    }
    return jsonResponse(clean);
  }

  if (method === 'POST' && pathname === '/api/admin/upload') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_KV) {
      return jsonResponse(
        {
          error:
            'Bind a Cloudflare KV namespace named PORTFOLIO_KV in Cloudflare Pages → Settings → Bindings to upload media.',
        },
        503
      );
    }

    try {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      if (!fileEntry || typeof fileEntry === 'string') {
        return jsonResponse({ error: 'No file uploaded' }, 400);
      }

      const file = fileEntry as File;
      const ext = resolveEdgeUploadExt(file);
      if (!ext) {
        return jsonResponse(
          {
            error:
              'Unsupported file type. Allowed formats: JPG, PNG, WebP, GIF, MP4, WebM, PDF, JSON.',
          },
          400
        );
      }

      if (file.size > MAX_KV_UPLOAD_BYTES) {
        return jsonResponse(
          { error: 'File exceeds the 20MB Cloudflare KV upload limit.' },
          400
        );
      }

      const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      const kind =
        ext === '.mp4' || ext === '.webm'
          ? 'video'
          : ext === '.pdf' || ext === '.json'
            ? 'document'
            : 'image';
      const createdAt = new Date().toISOString();
      const buffer = await file.arrayBuffer();

      if (ext === '.json') {
        try {
          const text = new TextDecoder().decode(buffer);
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return jsonResponse(
              { error: 'Uploaded JSON file must contain a valid Lottie JSON object.' },
              400
            );
          }
        } catch {
          return jsonResponse({ error: 'Uploaded file is not valid JSON.' }, 400);
        }
      }

      const storedContentType =
        ext === '.json'
          ? 'application/json; charset=utf-8'
          : file.type || 'application/octet-stream';

      await env.PORTFOLIO_KV.put(`media:blob:${filename}`, buffer, {
        metadata: {
          contentType: storedContentType,
          size: file.size,
          kind,
          createdAt,
        },
      });

      return jsonResponse(
        {
          filename,
          url: `/uploads/${filename}`,
          size: file.size,
          kind,
          createdAt,
        },
        201
      );
    } catch {
      return jsonResponse({ error: 'Failed to process uploaded file.' }, 400);
    }
  }

  if (method === 'GET' && pathname === '/api/admin/media') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    const files = await listEdgeUploadedMedia(env);
    return jsonResponse({ files });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/media/')) {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    let filename = '';
    try {
      filename = decodeURIComponent(pathname.slice('/api/admin/media/'.length));
    } catch {
      return jsonResponse({ error: 'Invalid filename' }, 400);
    }
    if (!isSafeFilename(filename) || !env.PORTFOLIO_KV) {
      return jsonResponse({ error: 'File not found' }, 404);
    }

    await env.PORTFOLIO_KV.delete(`media:blob:${filename}`);
    return jsonResponse({ ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/security') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    const [settings, recentEvents] = await Promise.all([
      readEdgeSecuritySettings(env),
      getEdgeSecurityEvents(env),
    ]);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const blockedCount24h = recentEvents.filter(
      (ev) => ev.type !== 'auth_success' && new Date(ev.timestamp).getTime() >= cutoff
    ).length;

    return jsonResponse({
      settings,
      envManagedAuth: Boolean(getEnvAdminCredentials(env)),
      activeSessions: 1,
      blockedCount24h,
      recentEvents,
    });
  }

  if (method === 'PUT' && pathname === '/api/admin/security') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    const body = await parseJsonBody(request);
    const settings = await writeEdgeSecuritySettings(env, body);
    const recentEvents = await getEdgeSecurityEvents(env);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const blockedCount24h = recentEvents.filter(
      (ev) => ev.type !== 'auth_success' && new Date(ev.timestamp).getTime() >= cutoff
    ).length;

    return jsonResponse({
      settings,
      envManagedAuth: Boolean(getEnvAdminCredentials(env)),
      activeSessions: 1,
      blockedCount24h,
      recentEvents,
    });
  }

  return jsonResponse({ error: 'API endpoint not found' }, 404);
}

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
  createR2UploadSessionToken,
  extractBearerToken,
  getClientIp,
  getEdgeSecurityEvents,
  getEnvAdminCredentials,
  hashPasswordPbkdf2,
  inferMediaKind,
  isSafeFilename,
  jsonResponse,
  listEdgeUploadedMedia,
  logEdgeSecurityEvent,
  readEdgeSecuritySettings,
  readStoredEdgeAdminAuth,
  recordEdgeLoginFailure,
  resolveServedContentType,
  revokeEdgeSessionToken,
  sanitizeOriginalFilename,
  timingSafeStringEqual,
  toR2MediaKey,
  verifyEdgeChallenge,
  verifyEdgeSessionToken,
  verifyPasswordPbkdf2,
  verifyR2UploadSessionToken,
  writeEdgeSecuritySettings,
  writeStoredEdgeAdminAuth,
  type CfEnv,
  type CfPagesContext,
  type R2UploadedPart,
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

const ALLOWED_EXT_FALLBACK: Record<string, string> = {
  '.jpg': '.jpg',
  '.jpeg': '.jpg',
  '.png': '.png',
  '.webp': '.webp',
  '.gif': '.gif',
  '.ico': '.ico',
  '.mp4': '.mp4',
  '.webm': '.webm',
  '.pdf': '.pdf',
  '.json': '.json',
};

const ALLOWED_TYPES_MESSAGE =
  'Unsupported file type. Allowed formats: JPG, PNG, WebP, GIF, ICO, MP4, WebM, PDF, JSON.';

// Upload limits aligned with Cloudflare Pages Functions (100MB request cap / 128MB memory) and R2 multipart uploads
const MAX_SINGLE_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB direct single-request upload to R2
const MAX_MULTIPART_UPLOAD_BYTES = 250 * 1024 * 1024; // 250MB via authenticated R2 multipart upload
const MAX_MULTIPART_PART_BYTES = 16 * 1024 * 1024; // 16MB per multipart chunk
const DEFAULT_MULTIPART_PART_BYTES = 8 * 1024 * 1024; // 8MB recommended chunk size (>= R2 5MB min part size)
const MAX_JSON_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB cap for validated Lottie JSON files

function resolveEdgeUploadExt(mimeType: string, originalName: string): string | null {
  const baseMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_MIME_TO_EXT[baseMime]) {
    return ALLOWED_MIME_TO_EXT[baseMime];
  }
  const lowerName = (originalName || '').trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';

  // Allow safe extension fallback when browser reports generic or missing MIME types
  if (
    ext &&
    ALLOWED_EXT_FALLBACK[ext] &&
    (!baseMime ||
      baseMime === 'application/octet-stream' ||
      ext === '.json' ||
      ext === '.ico')
  ) {
    return ALLOWED_EXT_FALLBACK[ext];
  }
  return null;
}

function getMissingR2Response(): Response {
  return jsonResponse(
    {
      error:
        'Cloudflare R2 storage (PORTFOLIO_R2) is not bound yet. Bind your R2 bucket "portfolio-media" as PORTFOLIO_R2 in Cloudflare Pages → Settings → Bindings.',
    },
    503
  );
}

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
      mediaStorageConfigured: Boolean(env.PORTFOLIO_R2),
      supportsMultipartUpload: Boolean(env.PORTFOLIO_R2),
      maxSingleUploadBytes: MAX_SINGLE_UPLOAD_BYTES,
      maxUploadBytes: MAX_MULTIPART_UPLOAD_BYTES,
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

  // ---------- R2 MEDIA UPLOAD, MULTIPART, LISTING & DELETION ----------

  if (method === 'POST' && pathname === '/api/admin/upload') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_R2) {
      return getMissingR2Response();
    }

    try {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      if (!fileEntry || typeof fileEntry === 'string') {
        return jsonResponse({ error: 'No file uploaded' }, 400);
      }

      const file = fileEntry as File;
      const ext = resolveEdgeUploadExt(file.type, file.name);
      if (!ext) {
        return jsonResponse({ error: ALLOWED_TYPES_MESSAGE }, 400);
      }

      if (file.size <= 0) {
        return jsonResponse({ error: 'Uploaded file is empty.' }, 400);
      }

      if (ext === '.json' && file.size > MAX_JSON_UPLOAD_BYTES) {
        return jsonResponse(
          { error: 'JSON animation files cannot exceed 10MB.' },
          413
        );
      }

      if (file.size > MAX_SINGLE_UPLOAD_BYTES) {
        return jsonResponse(
          {
            error:
              'File exceeds the 50MB single-request upload limit. Use chunked multipart upload (up to 250MB).',
          },
          413
        );
      }

      const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      const objectKey = toR2MediaKey(filename);
      const originalFilename = sanitizeOriginalFilename(file.name || filename);
      const storedContentType = resolveServedContentType(filename, file.type);
      const kind = inferMediaKind(filename, storedContentType);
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

      await env.PORTFOLIO_R2.put(objectKey, buffer, {
        httpMetadata: {
          contentType: storedContentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          filename,
          originalFilename,
          kind,
          createdAt,
          size: String(file.size),
        },
      });

      return jsonResponse(
        {
          filename,
          originalFilename,
          objectKey,
          contentType: storedContentType,
          url: `/uploads/${filename}`,
          size: file.size,
          kind,
          createdAt,
          storage: 'r2',
        },
        201
      );
    } catch {
      return jsonResponse({ error: 'Failed to process uploaded file.' }, 400);
    }
  }

  // Step 1 of authenticated R2 multipart upload (supports large videos & documents up to 250MB)
  if (method === 'POST' && pathname === '/api/admin/upload/multipart/init') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_R2) {
      return getMissingR2Response();
    }

    const body = await parseJsonBody(request);
    const rawName = typeof body.filename === 'string' ? body.filename : '';
    const rawContentType = typeof body.contentType === 'string' ? body.contentType : '';
    const totalSize = typeof body.size === 'number' ? body.size : NaN;

    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      return jsonResponse({ error: 'Invalid file size for upload.' }, 400);
    }
    if (totalSize > MAX_MULTIPART_UPLOAD_BYTES) {
      return jsonResponse(
        { error: 'File exceeds the 250MB maximum media upload limit.' },
        413
      );
    }

    const ext = resolveEdgeUploadExt(rawContentType, rawName);
    if (!ext) {
      return jsonResponse({ error: ALLOWED_TYPES_MESSAGE }, 400);
    }
    if (ext === '.json') {
      return jsonResponse(
        {
          error:
            'JSON files must be uploaded through the standard upload endpoint (max 10MB) for validation.',
        },
        400
      );
    }

    const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    const objectKey = toR2MediaKey(filename);
    const originalFilename = sanitizeOriginalFilename(rawName || filename);
    const storedContentType = resolveServedContentType(filename, rawContentType);
    const kind = inferMediaKind(filename, storedContentType);
    const createdAt = new Date().toISOString();

    try {
      const multipart = await env.PORTFOLIO_R2.createMultipartUpload(objectKey, {
        httpMetadata: {
          contentType: storedContentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          filename,
          originalFilename,
          kind,
          createdAt,
          size: String(Math.floor(totalSize)),
        },
      });

      const uploadToken = await createR2UploadSessionToken(env, {
        uploadId: multipart.uploadId,
        objectKey,
        filename,
        originalFilename,
        contentType: storedContentType,
        kind,
        size: Math.floor(totalSize),
        createdAt,
        username: auth.username,
      });

      return jsonResponse(
        {
          uploadId: multipart.uploadId,
          uploadToken,
          filename,
          originalFilename,
          objectKey,
          partSize: DEFAULT_MULTIPART_PART_BYTES,
        },
        201
      );
    } catch {
      return jsonResponse({ error: 'Failed to initialize R2 multipart upload.' }, 500);
    }
  }

  // Step 2 of authenticated R2 multipart upload: stream individual chunk into R2
  if (method === 'PUT' && pathname === '/api/admin/upload/multipart/part') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_R2) {
      return getMissingR2Response();
    }

    const reqUrl = new URL(request.url);
    const partNumber = Number(reqUrl.searchParams.get('partNumber'));
    const uploadToken =
      request.headers.get('x-upload-token') ||
      reqUrl.searchParams.get('uploadToken') ||
      undefined;

    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10_000) {
      return jsonResponse({ error: 'Invalid multipart part number.' }, 400);
    }

    const session = await verifyR2UploadSessionToken(env, uploadToken, auth.username);
    if (!session) {
      return jsonResponse(
        { error: 'Invalid or expired upload session token.' },
        403
      );
    }

    try {
      const chunk = await request.arrayBuffer();
      if (chunk.byteLength <= 0) {
        return jsonResponse({ error: 'Empty upload chunk.' }, 400);
      }
      if (chunk.byteLength > MAX_MULTIPART_PART_BYTES) {
        return jsonResponse(
          { error: 'Upload chunk exceeds the 16MB per-part limit.' },
          413
        );
      }

      const multipart = env.PORTFOLIO_R2.resumeMultipartUpload(
        session.objectKey,
        session.uploadId
      );
      const uploadedPart = await multipart.uploadPart(partNumber, chunk);
      return jsonResponse({
        partNumber: uploadedPart.partNumber,
        etag: uploadedPart.etag,
      });
    } catch {
      return jsonResponse({ error: 'Failed to upload file chunk to R2.' }, 500);
    }
  }

  // Step 3 of authenticated R2 multipart upload: finalize R2 object
  if (method === 'POST' && pathname === '/api/admin/upload/multipart/complete') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_R2) {
      return getMissingR2Response();
    }

    const body = await parseJsonBody(request);
    const uploadToken = typeof body.uploadToken === 'string' ? body.uploadToken : undefined;
    const rawParts = Array.isArray(body.parts) ? body.parts : [];

    const session = await verifyR2UploadSessionToken(env, uploadToken, auth.username);
    if (!session) {
      return jsonResponse(
        { error: 'Invalid or expired upload session token.' },
        403
      );
    }

    const cleanParts: R2UploadedPart[] = [];
    for (const item of rawParts) {
      if (
        item &&
        typeof item === 'object' &&
        Number.isInteger((item as { partNumber?: unknown }).partNumber) &&
        ((item as { partNumber: number }).partNumber >= 1) &&
        typeof (item as { etag?: unknown }).etag === 'string' &&
        (item as { etag: string }).etag.trim().length > 0
      ) {
        cleanParts.push({
          partNumber: (item as { partNumber: number }).partNumber,
          etag: (item as { etag: string }).etag.trim(),
        });
      }
    }

    if (cleanParts.length === 0) {
      return jsonResponse({ error: 'No uploaded parts provided to complete.' }, 400);
    }
    cleanParts.sort((a, b) => a.partNumber - b.partNumber);

    try {
      const multipart = env.PORTFOLIO_R2.resumeMultipartUpload(
        session.objectKey,
        session.uploadId
      );
      const completed = await multipart.complete(cleanParts);

      return jsonResponse(
        {
          filename: session.filename,
          originalFilename: session.originalFilename,
          objectKey: session.objectKey,
          contentType: session.contentType,
          url: `/uploads/${session.filename}`,
          size: typeof completed?.size === 'number' ? completed.size : session.size,
          kind: session.kind,
          createdAt: session.createdAt,
          storage: 'r2',
        },
        201
      );
    } catch {
      return jsonResponse({ error: 'Failed to finalize R2 multipart upload.' }, 500);
    }
  }

  // Cleanup aborted multipart uploads so incomplete R2 parts do not linger
  if (method === 'POST' && pathname === '/api/admin/upload/multipart/abort') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    if (!env.PORTFOLIO_R2) {
      return getMissingR2Response();
    }

    const body = await parseJsonBody(request);
    const uploadToken = typeof body.uploadToken === 'string' ? body.uploadToken : undefined;
    const session = await verifyR2UploadSessionToken(env, uploadToken, auth.username);
    if (!session) {
      return jsonResponse(
        { error: 'Invalid or expired upload session token.' },
        403
      );
    }

    try {
      const multipart = env.PORTFOLIO_R2.resumeMultipartUpload(
        session.objectKey,
        session.uploadId
      );
      await multipart.abort();
    } catch {
      // Ignore already-aborted or completed multipart uploads
    }

    return jsonResponse({ ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/media') {
    const auth = await requireEdgeAuth(context);
    if (auth instanceof Response) return auth;

    const reqUrl = new URL(request.url);
    const rawLimit = Number(reqUrl.searchParams.get('limit') || '50');
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const cursor = reqUrl.searchParams.get('cursor') || undefined;

    const listed = await listEdgeUploadedMedia(env, { limit, cursor });
    return jsonResponse({
      files: listed.files,
      hasMore: listed.hasMore,
      nextCursor: listed.nextCursor,
      storage: env.PORTFOLIO_R2 ? 'r2' : 'kv',
    });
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
    if (!isSafeFilename(filename)) {
      return jsonResponse({ error: 'Invalid filename' }, 400);
    }
    if (!env.PORTFOLIO_R2 && !env.PORTFOLIO_KV) {
      return jsonResponse({ error: 'Media storage is not configured' }, 503);
    }

    // Delete gracefully from R2 (new media) and KV (legacy media fallback) without failing on missing objects
    const deletions: Promise<void>[] = [];
    if (env.PORTFOLIO_R2) {
      deletions.push(
        env.PORTFOLIO_R2.delete([toR2MediaKey(filename), filename]).catch(() => {
          // Handle missing R2 objects gracefully
        })
      );
    }
    if (env.PORTFOLIO_KV) {
      deletions.push(
        env.PORTFOLIO_KV.delete(`media:blob:${filename}`).catch(() => {
          // Handle missing legacy KV records gracefully
        })
      );
    }

    await Promise.all(deletions);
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

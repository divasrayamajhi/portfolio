import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildVCardString,
  checkLoginLockout,
  clearLoginFailures,
  createBotChallenge,
  createBotShieldMiddleware,
  createRateLimiter,
  createSecurityHeadersMiddleware,
  createSessionToken,
  extractBearerToken,
  getActiveSessionCount,
  getBlockedCount24h,
  getClientIp,
  getSecurityEvents,
  hashPassword,
  logSecurityEvent,
  recordLoginFailure,
  requireAdminAuth,
  revokeSessionToken,
  timingSafeStringEqual,
  verifyBotChallenge,
  verifyHashedPassword,
  verifySessionToken,
} from './server/security.ts';
import {
  ensureDataDirs,
  listUploadedMedia,
  readPortfolio,
  readSecuritySettings,
  readStoredAdminAuth,
  resetPortfolio,
  resolveSafeUploadPath,
  UPLOADS_DIR,
  writePortfolio,
  writeSecuritySettings,
  writeStoredAdminAuth,
} from './server/store.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = 3000;

ensureDataDirs();

let cachedSecuritySettings = readSecuritySettings();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Global security headers & anti-bot / scanner shield
app.use(createSecurityHeadersMiddleware());
app.use(createBotShieldMiddleware(() => cachedSecuritySettings));

// Parse JSON with sensible payload cap
app.use(express.json({ limit: '2mb' }));

// Dynamic robots.txt protecting /admin, /api, and blocking aggressive crawlers
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
      'Disallow: /uploads/',
      '',
      'User-agent: GPTBot',
      'Disallow: /',
      '',
      'User-agent: CCBot',
      'Disallow: /',
      '',
      'User-agent: Bytespider',
      'Disallow: /',
      '',
      'User-agent: Scrapy',
      'Disallow: /',
      '',
      'User-agent: AhrefsBot',
      'Disallow: /',
      '',
      'User-agent: SemrushBot',
      'Disallow: /',
    ].join('\n')
  );
});

// Rate limiters
const publicApiLimiter = createRateLimiter('public', 120, 60 * 1000);
const adminApiLimiter = createRateLimiter('admin', 80, 60 * 1000);
const authLimiter = createRateLimiter('auth', 20, 60 * 1000);

// Multer configuration for safe image, video, PDF, and Lottie JSON uploads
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

function resolveUploadExt(mimetype: string, originalname: string): string | null {
  const baseMime = (mimetype || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_MIME_TO_EXT[baseMime]) {
    return ALLOWED_MIME_TO_EXT[baseMime];
  }
  const lowerName = (originalname || '').trim().toLowerCase();
  const ext = path.extname(lowerName);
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

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDataDirs();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = resolveUploadExt(file.mimetype, file.originalname) || '.bin';
    const safeName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 250 * 1024 * 1024, // 250MB max (matches R2 media upload cap)
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (resolveUploadExt(file.mimetype, file.originalname)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Unsupported file type. Allowed formats: JPG, PNG, WebP, GIF, ICO, MP4, WebM, PDF, JSON.'
        )
      );
    }
  },
});

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin';
  return { username, password };
}

// ---------- PUBLIC API ROUTES ----------

app.get('/api/portfolio', publicApiLimiter, (_req, res) => {
  const data = readPortfolio();
  res.json(data);
});

app.get('/api/vcard', publicApiLimiter, (_req, res) => {
  const data = readPortfolio();
  const vcf = buildVCardString(data.contact.vcard);
  const safeFile =
    data.contact.vcard.fullName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'contact';
  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFile}.vcf"`);
  res.send(vcf);
});

// Path-confined safe serving of uploaded media
app.get('/uploads/:filename', (req, res) => {
  const resolved = resolveSafeUploadPath(req.params.filename);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (ext === '.pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
  } else if (ext === '.ico') {
    res.setHeader('Content-Type', 'image/x-icon');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'; sandbox"
    );
  } else if (ext === '.json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  } else {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'; media-src 'self'; sandbox"
    );
  }
  res.sendFile(resolved);
});

// ---------- ADMIN AUTH ROUTES ----------

app.get('/api/admin/auth/status', authLimiter, (req, res) => {
  const envCreds = getEnvAdminCredentials();
  const stored = readStoredAdminAuth();
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);

  res.json({
    needsSetup: !envCreds && !stored,
    envManaged: Boolean(envCreds),
    storageConfigured: true,
    mediaStorageConfigured: true,
    supportsMultipartUpload: false,
    platform: 'node',
    authenticated: Boolean(session),
    username: session?.username || null,
  });
});

app.get('/api/admin/challenge', authLimiter, (_req, res) => {
  const challenge = createBotChallenge();
  res.json(challenge);
});

// One-time atomic first-run admin setup when ADMIN_PASSWORD env var is not set
app.post('/api/admin/setup', authLimiter, (req, res) => {
  const envCreds = getEnvAdminCredentials();
  const existing = readStoredAdminAuth();
  if (envCreds || existing) {
    res.status(409).json({
      error: 'Admin credentials are already configured. Please sign in.',
    });
    return;
  }

  const { username, password, challengeToken, website } = req.body || {};
  const botCheck = verifyBotChallenge(challengeToken, website);
  if (!botCheck.ok) {
    logSecurityEvent('bot_blocked', req, botCheck.reason || 'Failed setup anti-bot check');
    res.status(403).json({ error: botCheck.reason || 'Security verification failed' });
    return;
  }

  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (cleanUsername.length < 3 || cleanUsername.length > 40) {
    res.status(400).json({ error: 'Username must be between 3 and 40 characters.' });
    return;
  }
  if (cleanPassword.length < 8 || cleanPassword.length > 128) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const passwordHash = hashPassword(cleanPassword);
  writeStoredAdminAuth({
    username: cleanUsername,
    passwordHash,
    updatedAt: new Date().toISOString(),
  });

  const token = createSessionToken(cleanUsername);
  logSecurityEvent('auth_success', req, `Initial admin account claimed (${cleanUsername})`);

  res.status(201).json({
    token,
    username: cleanUsername,
    envManaged: false,
  });
});

app.post('/api/admin/login', authLimiter, (req, res) => {
  const ip = getClientIp(req);
  const lockout = checkLoginLockout(ip);
  if (lockout.locked) {
    logSecurityEvent('rate_limited', req, `Locked out login attempt (${lockout.retryAfterSec}s remaining)`);
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${Math.ceil(lockout.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }

  const { username, password, challengeToken, website } = req.body || {};
  const botCheck = verifyBotChallenge(challengeToken, website);
  if (!botCheck.ok) {
    logSecurityEvent('bot_blocked', req, botCheck.reason || 'Failed login anti-bot check');
    res.status(403).json({ error: botCheck.reason || 'Security check failed. Please retry.' });
    return;
  }

  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  const envCreds = getEnvAdminCredentials();
  const stored = readStoredAdminAuth();

  if (!envCreds && !stored) {
    res.status(409).json({
      error: 'Admin credentials have not been set up yet.',
      needsSetup: true,
    });
    return;
  }

  let valid = false;
  let resolvedUsername = cleanUsername;

  if (envCreds) {
    const userOk = timingSafeStringEqual(cleanUsername, envCreds.username);
    const passOk = timingSafeStringEqual(cleanPassword, envCreds.password);
    valid = userOk && passOk;
    resolvedUsername = envCreds.username;
  } else if (stored) {
    const userOk = timingSafeStringEqual(cleanUsername, stored.username);
    const passOk = verifyHashedPassword(cleanPassword, stored.passwordHash);
    valid = userOk && passOk;
    resolvedUsername = stored.username;
  }

  if (!valid) {
    const failState = recordLoginFailure(
      ip,
      cachedSecuritySettings.maxLoginAttempts,
      cachedSecuritySettings.lockoutMinutes
    );
    logSecurityEvent('auth_failed', req, `Invalid admin login attempt for "${cleanUsername.slice(0, 32)}"`);
    res.status(401).json({
      error: failState.locked
        ? `Account temporarily locked for ${cachedSecuritySettings.lockoutMinutes} minutes due to failed attempts.`
        : `Invalid username or password. ${failState.remaining} attempt(s) remaining.`,
    });
    return;
  }

  clearLoginFailures(ip);
  const token = createSessionToken(resolvedUsername);
  logSecurityEvent('auth_success', req, `Admin signed in (${resolvedUsername})`);

  res.json({
    token,
    username: resolvedUsername,
    envManaged: Boolean(envCreds),
  });
});

app.post('/api/admin/logout', adminApiLimiter, (req, res) => {
  const token = extractBearerToken(req);
  revokeSessionToken(token);
  res.json({ ok: true });
});

app.post('/api/admin/password', adminApiLimiter, requireAdminAuth, (req, res) => {
  if (getEnvAdminCredentials()) {
    res.status(400).json({
      error:
        'Credentials are managed via ADMIN_USERNAME / ADMIN_PASSWORD environment secrets. Update them in Settings -> Secrets.',
    });
    return;
  }
  const stored = readStoredAdminAuth();
  if (!stored) {
    res.status(400).json({ error: 'No local admin record found.' });
    return;
  }

  const { currentPassword, newUsername, newPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    !verifyHashedPassword(currentPassword, stored.passwordHash)
  ) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextUsername =
    typeof newUsername === 'string' && newUsername.trim().length >= 3
      ? newUsername.trim().slice(0, 40)
      : stored.username;

  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  writeStoredAdminAuth({
    username: nextUsername,
    passwordHash: hashPassword(newPassword),
    updatedAt: new Date().toISOString(),
  });

  logSecurityEvent('auth_success', req, `Admin credentials rotated (${nextUsername})`);
  res.json({ ok: true, username: nextUsername });
});

// ---------- PROTECTED ADMIN CMS ROUTES ----------

app.put('/api/admin/portfolio', adminApiLimiter, requireAdminAuth, (req, res) => {
  try {
    const saved = writePortfolio(req.body);
    res.json(saved);
  } catch {
    res.status(500).json({ error: 'Failed to save portfolio data' });
  }
});

app.post('/api/admin/portfolio/reset', adminApiLimiter, requireAdminAuth, (_req, res) => {
  const restored = resetPortfolio();
  res.json(restored);
});

app.post(
  '/api/admin/upload',
  adminApiLimiter,
  requireAdminAuth,
  (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }
      const ext = path.extname(req.file.filename).toLowerCase();
      if (ext === '.json') {
        try {
          const parsed = JSON.parse(fs.readFileSync(req.file.path, 'utf8'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            fs.unlinkSync(req.file.path);
            res.status(400).json({ error: 'Uploaded JSON file must contain a valid Lottie JSON object.' });
            return;
          }
        } catch {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // ignore cleanup failure
          }
          res.status(400).json({ error: 'Uploaded file is not valid JSON.' });
          return;
        }
      }
      const kind =
        ext === '.mp4' || ext === '.webm'
          ? 'video'
          : ext === '.pdf' || ext === '.json'
            ? 'document'
            : 'image';

      res.status(201).json({
        filename: req.file.filename,
        originalFilename: req.file.originalname,
        contentType: req.file.mimetype || 'application/octet-stream',
        url: `/uploads/${req.file.filename}`,
        size: req.file.size,
        kind,
        createdAt: new Date().toISOString(),
        storage: 'local',
      });
    });
  }
);

app.post(
  '/api/admin/upload/multipart/init',
  adminApiLimiter,
  requireAdminAuth,
  (_req, res) => {
    res.status(501).json({
      error:
        'Multipart upload is used for Cloudflare R2 in production; local server accepts single-request uploads directly.',
    });
  }
);

app.get('/api/admin/media', adminApiLimiter, requireAdminAuth, (req, res) => {
  const all = listUploadedMedia();
  const rawLimit = Number(req.query.limit || '50');
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.floor(rawLimit), 1), 100)
    : 50;
  const rawOffset = Number(req.query.cursor || '0');
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  const slice = all.slice(offset, offset + limit);
  const hasMore = offset + limit < all.length;

  res.json({
    files: slice,
    hasMore,
    nextCursor: hasMore ? String(offset + limit) : null,
    storage: 'local',
  });
});

app.delete('/api/admin/media/:filename', adminApiLimiter, requireAdminAuth, (req, res) => {
  const resolved = resolveSafeUploadPath(req.params.filename);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  try {
    fs.unlinkSync(resolved);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete media file' });
  }
});

app.get('/api/admin/security', adminApiLimiter, requireAdminAuth, (_req, res) => {
  res.json({
    settings: cachedSecuritySettings,
    envManagedAuth: Boolean(getEnvAdminCredentials()),
    activeSessions: getActiveSessionCount(),
    blockedCount24h: getBlockedCount24h(),
    recentEvents: getSecurityEvents(),
  });
});

app.put('/api/admin/security', adminApiLimiter, requireAdminAuth, (req, res) => {
  cachedSecuritySettings = writeSecuritySettings(req.body || {});
  res.json({
    settings: cachedSecuritySettings,
    envManagedAuth: Boolean(getEnvAdminCredentials()),
    activeSessions: getActiveSessionCount(),
    blockedCount24h: getBlockedCount24h(),
    recentEvents: getSecurityEvents(),
  });
});

// Unknown API route JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// JSON error middleware (handles malformed JSON, payload limits, and unexpected route errors)
app.use(
  (
    err: Error & { status?: number; type?: string },
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      typeof err.status === 'number' && err.status >= 400 && err.status < 600
        ? err.status
        : 500;
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      res.status(status).json({
        error:
          err.type === 'entity.too.large'
            ? 'Request payload is too large.'
            : status === 400
              ? 'Invalid request payload.'
              : 'Internal server error',
      });
      return;
    }
    res.status(status).type('text/plain').send('Internal Server Error');
  }
);

// ---------- FRONTEND VITE / STATIC SERVING ----------

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portfolio & Admin CMS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type {
  PortfolioData,
  SecurityEventEntry,
  SecuritySettings,
} from '../src/types/portfolio.ts';
import { DEFAULT_PORTFOLIO } from '../src/data/defaultPortfolio.ts';

// Ephemeral in-memory signing secret if SESSION_SECRET is not provided in env
const SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 24
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const CHALLENGE_TTL_MS = 1000 * 60 * 10; // 10 minutes
const MIN_HUMAN_SUBMIT_MS = 500;

interface RateBucket {
  count: number;
  resetAt: number;
}

interface LoginAttemptState {
  failures: number;
  lockedUntil: number;
}

const activeSessions = new Map<string, { username: string; expiresAt: number }>();
const usedChallengeIds = new Map<string, number>();
const rateBuckets = new Map<string, RateBucket>();
const loginAttempts = new Map<string, LoginAttemptState>();
const honeypotPenalties = new Map<string, number>();
const securityEvents: SecurityEventEntry[] = [];

const MALICIOUS_UA_PATTERNS: RegExp[] = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /zgrab/i,
  /dirbuster/i,
  /gobuster/i,
  /wpscan/i,
  /acunetix/i,
  /nessus/i,
  /nuclei/i,
  /scrapy/i,
  /bytespider/i,
  /ahrefsbot/i,
  /semrushbot/i,
  /mj12bot/i,
  /dotbot/i,
  /petalbot/i,
  /ccbot/i,
  /gptbot/i,
  /anthropic-ai/i,
  /claudebot/i,
  /dataforseobot/i,
  /python-urllib/i,
  /libwww-perl/i,
  /httrack/i,
  /wget/i,
];

const HONEYPOT_PATHS = new Set([
  '/wp-login.php',
  '/wp-admin',
  '/wp-config.php',
  '/xmlrpc.php',
  '/phpmyadmin',
  '/.env',
  '/.git/config',
  '/admin.php',
  '/config.php',
]);

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function maskIp(ip: string): string {
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.*.*`;
    }
  }
  return ip.length > 12 ? `${ip.slice(0, 8)}...` : ip;
}

export function logSecurityEvent(
  type: SecurityEventEntry['type'],
  req: Request,
  detail: string
): void {
  securityEvents.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    type,
    ip: maskIp(getClientIp(req)),
    path: req.path.slice(0, 120),
    detail: detail.slice(0, 200),
  });
  if (securityEvents.length > 100) {
    securityEvents.length = 100;
  }
}

export function getSecurityEvents(): SecurityEventEntry[] {
  return [...securityEvents];
}

export function getActiveSessionCount(): number {
  const now = Date.now();
  for (const [token, info] of activeSessions.entries()) {
    if (info.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
  return activeSessions.size;
}

export function getBlockedCount24h(): number {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return securityEvents.filter(
    (ev) => ev.type !== 'auth_success' && new Date(ev.timestamp).getTime() >= cutoff
  ).length;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyHashedPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createSessionToken(username: string): string {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const issuedAt = Date.now();
  const payload = `${sessionId}.${issuedAt}`;
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payload)
    .digest('hex');
  const token = `${payload}.${sig}`;
  activeSessions.set(token, {
    username,
    expiresAt: issuedAt + SESSION_TTL_MS,
  });
  return token;
}

export function verifySessionToken(
  token: string | undefined
): { username: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [sessionId, issuedAtStr, sig] = parts;
  const payload = `${sessionId}.${issuedAtStr}`;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payload)
    .digest('hex');
  if (!timingSafeStringEqual(sig, expectedSig)) {
    return null;
  }
  const record = activeSessions.get(token);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  return { username: record.username };
}

export function revokeSessionToken(token: string | undefined): void {
  if (token) {
    activeSessions.delete(token);
  }
}

export function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

export function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  (req as Request & { adminUser?: string }).adminUser = session.username;
  next();
}

export function createBotChallenge(): { token: string; issuedAt: number } {
  const id = crypto.randomBytes(12).toString('hex');
  const issuedAt = Date.now();
  const payload = `${id}.${issuedAt}`;
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`challenge:${payload}`)
    .digest('hex');
  return { token: `${payload}.${sig}`, issuedAt };
}

export function verifyBotChallenge(
  token: unknown,
  honeypotValue: unknown
): { ok: boolean; reason?: string } {
  if (typeof honeypotValue === 'string' && honeypotValue.trim().length > 0) {
    return { ok: false, reason: 'Automated form fill detected' };
  }
  if (typeof token !== 'string') {
    return { ok: false, reason: 'Missing security challenge token' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'Invalid security challenge format' };
  }
  const [id, issuedAtStr, sig] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) {
    return { ok: false, reason: 'Malformed challenge timestamp' };
  }
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`challenge:${id}.${issuedAtStr}`)
    .digest('hex');
  if (!timingSafeStringEqual(sig, expectedSig)) {
    return { ok: false, reason: 'Invalid challenge signature' };
  }

  const now = Date.now();
  if (now - issuedAt > CHALLENGE_TTL_MS) {
    return { ok: false, reason: 'Security challenge expired. Please retry.' };
  }
  if (now - issuedAt < MIN_HUMAN_SUBMIT_MS) {
    return { ok: false, reason: 'Submission occurred too rapidly. Please wait a moment and try again.' };
  }

  // Cleanup old used nonces
  for (const [usedId, exp] of usedChallengeIds.entries()) {
    if (exp < now) usedChallengeIds.delete(usedId);
  }
  if (usedChallengeIds.has(id)) {
    return { ok: false, reason: 'Security challenge already used. Please retry.' };
  }
  usedChallengeIds.set(id, now + CHALLENGE_TTL_MS);

  return { ok: true };
}

export function checkLoginLockout(ip: string): { locked: boolean; retryAfterSec: number } {
  const entry = loginAttempts.get(ip);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordLoginFailure(
  ip: string,
  maxAttempts: number,
  lockoutMinutes: number
): { locked: boolean; remaining: number } {
  const current = loginAttempts.get(ip) || { failures: 0, lockedUntil: 0 };
  const now = Date.now();
  const failures = current.lockedUntil > now ? current.failures : current.failures + 1;
  if (failures >= maxAttempts) {
    loginAttempts.set(ip, {
      failures: 0,
      lockedUntil: now + lockoutMinutes * 60 * 1000,
    });
    return { locked: true, remaining: 0 };
  }
  loginAttempts.set(ip, { failures, lockedUntil: 0 });
  return { locked: false, remaining: Math.max(0, maxAttempts - failures) };
}

export function clearLoginFailures(ip: string): void {
  loginAttempts.delete(ip);
}

export function createRateLimiter(
  bucketPrefix: string,
  maxRequests: number,
  windowMs: number
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req);
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > maxRequests) {
      logSecurityEvent('rate_limited', req, `Exceeded ${maxRequests} req / ${Math.round(windowMs / 1000)}s`);
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }

    next();
  };
}

export function createSecurityHeadersMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    if (req.path.startsWith('/admin') || req.path.startsWith('/api/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
      if (req.path.startsWith('/api/admin')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    }

    next();
  };
}

export function createBotShieldMiddleware(getSettings: () => SecuritySettings) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const settings = getSettings();
    const ip = getClientIp(req);
    const now = Date.now();

    // Check active honeypot penalty for this IP
    const penaltyUntil = honeypotPenalties.get(ip);
    if (penaltyUntil && penaltyUntil > now) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Check honeypot trap paths commonly probed by automated vulnerability scanners
    const lowerPath = req.path.toLowerCase();
    if (settings.enableHoneypotRoutes && HONEYPOT_PATHS.has(lowerPath)) {
      honeypotPenalties.set(ip, now + 15 * 60 * 1000);
      logSecurityEvent('honeypot_trap', req, `Scanner probed trap route ${lowerPath}`);
      res.status(403).type('text/plain').send('Forbidden');
      return;
    }

    const ua = String(req.headers['user-agent'] || '').trim();

    if (settings.blockBadBots && ua.length > 0) {
      for (const pattern of MALICIOUS_UA_PATTERNS) {
        if (pattern.test(ua)) {
          logSecurityEvent('bot_blocked', req, `Blocked crawler/scanner UA: ${ua.slice(0, 60)}`);
          res.status(403).type('text/plain').send('Automated crawling is not permitted.');
          return;
        }
      }
    }

    if (
      settings.blockEmptyUserAgentOnApi &&
      req.path.startsWith('/api/') &&
      req.method !== 'GET' &&
      ua.length < 4
    ) {
      logSecurityEvent('bot_blocked', req, 'Blocked empty or malformed User-Agent on API write');
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    next();
  };
}

// Strict sanitization helpers for CMS input
const SAFE_HEX_RE = /^#[0-9a-fA-F]{3,8}$/;

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && SAFE_HEX_RE.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function sanitizeUrl(value: unknown, allowEmpty = true): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return allowEmpty ? '' : '';
  // Allow relative safe paths
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/')
  ) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeText(value: unknown, fallback: string, maxLen = 600): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\u0000/g, '').trim().slice(0, maxLen);
}

export function sanitizeSlug(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

const ALLOWED_FONTS = new Set([
  'Syncopate',
  'Anton',
  'Syne',
  'Oswald',
  'Playfair Display',
  'Plus Jakarta Sans',
  'JetBrains Mono',
]);

const ALLOWED_BG_MODES = new Set(['inherit', 'color', 'image', 'texture', 'gradient']);
const ALLOWED_TEXTURES = new Set([
  'architectural_grid',
  'fine_dots',
  'diagonal_lines',
  'crosshatch',
  'film_grain',
  'custom_upload',
]);
const ALLOWED_REPEATS = new Set(['no-repeat', 'repeat', 'repeat-x', 'repeat-y']);
const ALLOWED_SIZES = new Set(['cover', 'contain', 'auto', 'custom']);
const ALLOWED_POSITIONS = new Set(['center', 'top', 'bottom']);
const ALLOWED_ATTACHMENTS = new Set(['scroll', 'fixed']);
const ALLOWED_CURSOR_STYLES = new Set([
  'ring_dot',
  'solid_circle',
  'hollow_ring',
  'crosshair',
  'spotlight',
  'invert_blend',
  'magnetic_trail',
  'diamond',
]);
const ALLOWED_HOVER_EFFECTS = new Set(['pop_color', 'lift_tilt', 'magnetic_stretch', 'none']);
const ALLOWED_WAVE_LEVELS = new Set(['subtle', 'medium', 'vivid']);
const ALLOWED_TEXT_MODES = new Set(['text', 'image_fill', 'image_replace']);

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeFont(
  val: unknown,
  fallback: PortfolioData['theme']['displayFont']
): PortfolioData['theme']['displayFont'] {
  return typeof val === 'string' && ALLOWED_FONTS.has(val)
    ? (val as PortfolioData['theme']['displayFont'])
    : fallback;
}

function sanitizeBackground(
  raw: unknown,
  fallback: PortfolioData['theme']['siteBackground']
): PortfolioData['theme']['siteBackground'] {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const b = raw as Partial<PortfolioData['theme']['siteBackground']>;
  return {
    mode:
      typeof b.mode === 'string' && ALLOWED_BG_MODES.has(b.mode)
        ? (b.mode as PortfolioData['theme']['siteBackground']['mode'])
        : fallback.mode,
    color: sanitizeHexColor(b.color, fallback.color),
    gradientTo: sanitizeHexColor(b.gradientTo, fallback.gradientTo || '#11101A'),
    gradientAngle: clampNum(b.gradientAngle, fallback.gradientAngle ?? 180, 0, 360),
    imageUrl: sanitizeUrl(b.imageUrl),
    texturePreset:
      typeof b.texturePreset === 'string' && ALLOWED_TEXTURES.has(b.texturePreset)
        ? (b.texturePreset as PortfolioData['theme']['siteBackground']['texturePreset'])
        : fallback.texturePreset,
    repeat:
      typeof b.repeat === 'string' && ALLOWED_REPEATS.has(b.repeat)
        ? (b.repeat as PortfolioData['theme']['siteBackground']['repeat'])
        : fallback.repeat,
    size:
      typeof b.size === 'string' && ALLOWED_SIZES.has(b.size)
        ? (b.size as PortfolioData['theme']['siteBackground']['size'])
        : fallback.size,
    customSizePx: clampNum(b.customSizePx, fallback.customSizePx, 24, 1600),
    position:
      typeof b.position === 'string' && ALLOWED_POSITIONS.has(b.position)
        ? (b.position as PortfolioData['theme']['siteBackground']['position'])
        : fallback.position,
    attachment:
      typeof b.attachment === 'string' && ALLOWED_ATTACHMENTS.has(b.attachment)
        ? (b.attachment as PortfolioData['theme']['siteBackground']['attachment'])
        : fallback.attachment,
    overlayColor: sanitizeHexColor(b.overlayColor, fallback.overlayColor),
    overlayOpacity: clampNum(b.overlayOpacity, fallback.overlayOpacity, 0, 0.95),
  };
}

function sanitizeTextStyle(
  raw: unknown,
  fallback: PortfolioData['entryGate']['nameStyle']
): PortfolioData['entryGate']['nameStyle'] {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const t = raw as Partial<PortfolioData['entryGate']['nameStyle']>;
  return {
    fontFamily: sanitizeFont(t.fontFamily, fallback.fontFamily),
    letterSpacing: clampNum(t.letterSpacing, fallback.letterSpacing, -0.08, 0.6),
    wordSpacing: clampNum(t.wordSpacing, fallback.wordSpacing, -0.1, 1.0),
    lineHeight: clampNum(t.lineHeight, fallback.lineHeight, 0.8, 2.4),
    fontSizeScale: clampNum(t.fontSizeScale, fallback.fontSizeScale, 0.65, 1.6),
    hoverEffect:
      typeof t.hoverEffect === 'string' && ALLOWED_HOVER_EFFECTS.has(t.hoverEffect)
        ? (t.hoverEffect as PortfolioData['entryGate']['nameStyle']['hoverEffect'])
        : fallback.hoverEffect,
    idleWave: typeof t.idleWave === 'boolean' ? t.idleWave : fallback.idleWave,
    waveIntensity:
      typeof t.waveIntensity === 'string' && ALLOWED_WAVE_LEVELS.has(t.waveIntensity)
        ? (t.waveIntensity as PortfolioData['entryGate']['nameStyle']['waveIntensity'])
        : fallback.waveIntensity,
    hoverColor: sanitizeHexColor(t.hoverColor, fallback.hoverColor),
    textMode:
      typeof t.textMode === 'string' && ALLOWED_TEXT_MODES.has(t.textMode)
        ? (t.textMode as PortfolioData['entryGate']['nameStyle']['textMode'])
        : fallback.textMode,
    imageUrl: sanitizeUrl(t.imageUrl),
  };
}

export function sanitizePortfolioData(input: unknown): PortfolioData {
  if (!input || typeof input !== 'object') {
    return structuredClone(DEFAULT_PORTFOLIO);
  }
  const raw = input as Partial<PortfolioData>;
  const def = DEFAULT_PORTFOLIO;

  const rawCursor = raw.theme?.cursor;
  const cursor = {
    enabled: typeof rawCursor?.enabled === 'boolean' ? rawCursor.enabled : def.theme.cursor.enabled,
    style:
      typeof rawCursor?.style === 'string' && ALLOWED_CURSOR_STYLES.has(rawCursor.style)
        ? (rawCursor.style as PortfolioData['theme']['cursor']['style'])
        : def.theme.cursor.style,
    color: sanitizeHexColor(rawCursor?.color, def.theme.cursor.color),
    size: clampNum(rawCursor?.size, def.theme.cursor.size, 16, 80),
    dotSize: clampNum(rawCursor?.dotSize, def.theme.cursor.dotSize, 3, 18),
    hoverScale: clampNum(rawCursor?.hoverScale, def.theme.cursor.hoverScale, 1, 2.6),
    smoothness: clampNum(rawCursor?.smoothness, def.theme.cursor.smoothness, 0.06, 0.5),
    hideNativeCursor:
      typeof rawCursor?.hideNativeCursor === 'boolean'
        ? rawCursor.hideNativeCursor
        : def.theme.cursor.hideNativeCursor,
  };

  const theme = {
    backgroundColor: sanitizeHexColor(raw.theme?.backgroundColor, def.theme.backgroundColor),
    surfaceColor: sanitizeHexColor(raw.theme?.surfaceColor, def.theme.surfaceColor),
    surfaceHoverColor: sanitizeHexColor(raw.theme?.surfaceHoverColor, def.theme.surfaceHoverColor),
    borderColor: sanitizeHexColor(raw.theme?.borderColor, def.theme.borderColor),
    buttonBgColor: sanitizeHexColor(raw.theme?.buttonBgColor, def.theme.buttonBgColor),
    buttonHoverColor: sanitizeHexColor(raw.theme?.buttonHoverColor, def.theme.buttonHoverColor),
    buttonTextColor: sanitizeHexColor(raw.theme?.buttonTextColor, def.theme.buttonTextColor),
    accentColor: sanitizeHexColor(raw.theme?.accentColor, def.theme.accentColor),
    textPrimaryColor: sanitizeHexColor(raw.theme?.textPrimaryColor, def.theme.textPrimaryColor),
    textSecondaryColor: sanitizeHexColor(raw.theme?.textSecondaryColor, def.theme.textSecondaryColor),
    haloColorStart: sanitizeHexColor(raw.theme?.haloColorStart, def.theme.haloColorStart),
    haloColorMid: sanitizeHexColor(raw.theme?.haloColorMid, def.theme.haloColorMid),
    haloColorEnd: sanitizeHexColor(raw.theme?.haloColorEnd, def.theme.haloColorEnd),
    displayFont: sanitizeFont(raw.theme?.displayFont, def.theme.displayFont),
    bodyFont: sanitizeFont(raw.theme?.bodyFont, def.theme.bodyFont),
    siteBackground: sanitizeBackground(raw.theme?.siteBackground, def.theme.siteBackground),
    cursor,
  };

  const entryGate = {
    enabled: typeof raw.entryGate?.enabled === 'boolean' ? raw.entryGate.enabled : def.entryGate.enabled,
    nameLine1: sanitizeText(raw.entryGate?.nameLine1, def.entryGate.nameLine1, 40),
    nameLine2: sanitizeText(raw.entryGate?.nameLine2, def.entryGate.nameLine2, 40),
    leftRoleText: sanitizeText(raw.entryGate?.leftRoleText, def.entryGate.leftRoleText, 60),
    rightLocationText: sanitizeText(raw.entryGate?.rightLocationText, def.entryGate.rightLocationText, 80),
    enterButtonText: sanitizeText(raw.entryGate?.enterButtonText, def.entryGate.enterButtonText, 30),
    background: sanitizeBackground(raw.entryGate?.background, def.entryGate.background),
    nameStyle: sanitizeTextStyle(raw.entryGate?.nameStyle, def.entryGate.nameStyle),
    sideTextStyle: sanitizeTextStyle(raw.entryGate?.sideTextStyle, def.entryGate.sideTextStyle),
  };

  const hero = {
    kicker: sanitizeText(raw.hero?.kicker, def.hero.kicker, 80),
    nameLine1: sanitizeText(raw.hero?.nameLine1, def.hero.nameLine1, 40),
    nameLine2: sanitizeText(raw.hero?.nameLine2, def.hero.nameLine2, 40),
    bio: sanitizeText(raw.hero?.bio, def.hero.bio, 500),
    resumeButtonText: sanitizeText(raw.hero?.resumeButtonText, def.hero.resumeButtonText, 30),
    resumeUrl: sanitizeUrl(raw.hero?.resumeUrl),
    resumeSummary: sanitizeText(raw.hero?.resumeSummary, def.hero.resumeSummary, 1000),
    connectButtonText: sanitizeText(raw.hero?.connectButtonText, def.hero.connectButtonText, 30),
    visualMode: raw.hero?.visualMode === 'image' ? ('image' as const) : ('halo' as const),
    customVisualUrl: sanitizeUrl(raw.hero?.customVisualUrl),
    background: sanitizeBackground(raw.hero?.background, def.hero.background),
    nameStyle: sanitizeTextStyle(raw.hero?.nameStyle, def.hero.nameStyle),
    bioStyle: sanitizeTextStyle(raw.hero?.bioStyle, def.hero.bioStyle),
  };

  const aboutParagraphs = Array.isArray(raw.about?.paragraphs)
    ? raw.about.paragraphs
        .slice(0, 8)
        .map((p) => sanitizeText(p, '', 800))
        .filter(Boolean)
    : def.about.paragraphs;

  const about = {
    kicker: sanitizeText(raw.about?.kicker, def.about.kicker, 60),
    headingLine1: sanitizeText(raw.about?.headingLine1, def.about.headingLine1, 30),
    headingLine2: sanitizeText(raw.about?.headingLine2, def.about.headingLine2, 30),
    portraitUrl: sanitizeUrl(raw.about?.portraitUrl) || def.about.portraitUrl,
    portraitAlt: sanitizeText(raw.about?.portraitAlt, def.about.portraitAlt, 120),
    paragraphs: aboutParagraphs.length > 0 ? aboutParagraphs : def.about.paragraphs,
    background: sanitizeBackground(raw.about?.background, def.about.background),
    headingStyle: sanitizeTextStyle(raw.about?.headingStyle, def.about.headingStyle),
    bodyStyle: sanitizeTextStyle(raw.about?.bodyStyle, def.about.bodyStyle),
  };

  const capGroups = Array.isArray(raw.capabilities?.groups)
    ? raw.capabilities.groups.slice(0, 12).map((g, i) => ({
        id: sanitizeText(g?.id, `cap-${i + 1}`, 40),
        title: sanitizeText(g?.title, `CAPABILITY ${i + 1}`, 60),
        items: Array.isArray(g?.items)
          ? g.items
              .slice(0, 15)
              .map((item) => sanitizeText(item, '', 100))
              .filter(Boolean)
          : [],
      }))
    : def.capabilities.groups;

  const capabilities = {
    kicker: sanitizeText(raw.capabilities?.kicker, def.capabilities.kicker, 60),
    headingLine1: sanitizeText(raw.capabilities?.headingLine1, def.capabilities.headingLine1, 30),
    headingLine2: sanitizeText(raw.capabilities?.headingLine2, def.capabilities.headingLine2, 30),
    groups: capGroups,
    background: sanitizeBackground(raw.capabilities?.background, def.capabilities.background),
    headingStyle: sanitizeTextStyle(raw.capabilities?.headingStyle, def.capabilities.headingStyle),
  };

  const allowedBlockTypes = new Set([
    'hero_banner',
    'vertical_reels',
    'widescreen_media',
    'two_column_media',
    'narrative_text',
  ]);

  const projects = Array.isArray(raw.selectedWork?.projects)
    ? raw.selectedWork.projects.slice(0, 24).map((p, idx) => {
        const title = sanitizeText(p?.title, `Project ${idx + 1}`, 120);
        const blocks = Array.isArray(p?.blocks)
          ? p.blocks.slice(0, 20).map((b, bIdx) => ({
              id: sanitizeText(b?.id, `blk-${idx}-${bIdx}`, 48),
              type: allowedBlockTypes.has(String(b?.type))
                ? (b.type as PortfolioData['selectedWork']['projects'][number]['blocks'][number]['type'])
                : 'hero_banner',
              heading: sanitizeText(b?.heading, '', 140),
              body: sanitizeText(b?.body, '', 2000),
              items: Array.isArray(b?.items)
                ? b.items.slice(0, 12).map((m, mIdx) => ({
                    id: sanitizeText(m?.id, `media-${idx}-${bIdx}-${mIdx}`, 48),
                    kind: m?.kind === 'video' ? ('video' as const) : ('image' as const),
                    url: sanitizeUrl(m?.url),
                    caption: sanitizeText(m?.caption, '', 200),
                    posterUrl: sanitizeUrl(m?.posterUrl),
                    bgColor: sanitizeHexColor(m?.bgColor, '#111116'),
                  }))
                : [],
            }))
          : [];

        return {
          id: sanitizeText(p?.id, `proj-${idx + 1}`, 48),
          slug: sanitizeSlug(p?.slug, `project-${idx + 1}`),
          title,
          category: sanitizeText(p?.category, 'VISUAL DESIGN', 80),
          shortDescription: sanitizeText(p?.shortDescription, '', 320),
          exploreLabel: sanitizeText(p?.exploreLabel, 'Explore More.', 40),
          client: sanitizeText(p?.client, '', 100),
          year: sanitizeText(p?.year, '2026', 20),
          role: sanitizeText(p?.role, '', 120),
          coverMode: p?.coverMode === 'brand_card' ? ('brand_card' as const) : ('image' as const),
          coverImageUrl: sanitizeUrl(p?.coverImageUrl),
          coverBgColor: sanitizeHexColor(p?.coverBgColor, '#111115'),
          coverTextColor: sanitizeHexColor(p?.coverTextColor, '#FFFFFF'),
          coverWordmark: sanitizeText(p?.coverWordmark, title.toUpperCase(), 60),
          coverSubmark: sanitizeText(p?.coverSubmark, '', 80),
          showNoticeBanner: Boolean(p?.showNoticeBanner),
          noticeTitle: sanitizeText(p?.noticeTitle, 'MEDIA NOTE', 40),
          noticeText: sanitizeText(p?.noticeText, '', 400),
          noticeColor: sanitizeHexColor(p?.noticeColor, '#22C55E'),
          detailHeadline: sanitizeText(p?.detailHeadline, title.toUpperCase(), 140),
          detailIntro: sanitizeText(p?.detailIntro, '', 1000),
          blocks,
        };
      })
    : def.selectedWork.projects;

  const selectedWork = {
    kicker: sanitizeText(raw.selectedWork?.kicker, def.selectedWork.kicker, 60),
    headingLine1: sanitizeText(raw.selectedWork?.headingLine1, def.selectedWork.headingLine1, 30),
    headingLine2: sanitizeText(raw.selectedWork?.headingLine2, def.selectedWork.headingLine2, 30),
    projects,
    background: sanitizeBackground(raw.selectedWork?.background, def.selectedWork.background),
    headingStyle: sanitizeTextStyle(raw.selectedWork?.headingStyle, def.selectedWork.headingStyle),
  };

  const brandItems = Array.isArray(raw.brands?.items)
    ? raw.brands.items.slice(0, 30).map((b, i) => ({
        id: sanitizeText(b?.id, `br-${i + 1}`, 40),
        name: sanitizeText(b?.name, `Brand ${i + 1}`, 80),
        logoUrl: sanitizeUrl(b?.logoUrl),
        displayText: sanitizeText(b?.displayText, b?.name || `BRAND ${i + 1}`, 40),
        accentColor: sanitizeHexColor(b?.accentColor, '#FFFFFF'),
      }))
    : def.brands.items;

  const brands = {
    kicker: sanitizeText(raw.brands?.kicker, def.brands.kicker, 60),
    headingLine1: sanitizeText(raw.brands?.headingLine1, def.brands.headingLine1, 40),
    headingLine2: sanitizeText(raw.brands?.headingLine2, def.brands.headingLine2, 40),
    items: brandItems,
    background: sanitizeBackground(raw.brands?.background, def.brands.background),
    headingStyle: sanitizeTextStyle(raw.brands?.headingStyle, def.brands.headingStyle),
  };

  const testimonialItems = Array.isArray(raw.testimonials?.items)
    ? raw.testimonials.items.slice(0, 16).map((t, i) => ({
        id: sanitizeText(t?.id, `test-${i + 1}`, 40),
        name: sanitizeText(t?.name, 'Client Name', 80),
        company: sanitizeText(t?.company, 'Company', 120),
        quote: sanitizeText(t?.quote, '', 600),
        avatarUrl: sanitizeUrl(t?.avatarUrl),
      }))
    : def.testimonials.items;

  const testimonials = {
    kicker: sanitizeText(raw.testimonials?.kicker, def.testimonials.kicker, 60),
    headingLine1: sanitizeText(raw.testimonials?.headingLine1, def.testimonials.headingLine1, 30),
    headingLine2: sanitizeText(raw.testimonials?.headingLine2, def.testimonials.headingLine2, 30),
    items: testimonialItems,
    background: sanitizeBackground(raw.testimonials?.background, def.testimonials.background),
    headingStyle: sanitizeTextStyle(raw.testimonials?.headingStyle, def.testimonials.headingStyle),
  };

  const contact = {
    kicker: sanitizeText(raw.contact?.kicker, def.contact.kicker, 60),
    headingLine1: sanitizeText(raw.contact?.headingLine1, def.contact.headingLine1, 30),
    headingLine2: sanitizeText(raw.contact?.headingLine2, def.contact.headingLine2, 30),
    subtitle: sanitizeText(raw.contact?.subtitle, def.contact.subtitle, 400),
    whatsappLabel: sanitizeText(raw.contact?.whatsappLabel, def.contact.whatsappLabel, 40),
    whatsappUrl: sanitizeUrl(raw.contact?.whatsappUrl) || def.contact.whatsappUrl,
    vcfLabel: sanitizeText(raw.contact?.vcfLabel, def.contact.vcfLabel, 40),
    vcard: {
      fullName: sanitizeText(raw.contact?.vcard?.fullName, def.contact.vcard.fullName, 100),
      title: sanitizeText(raw.contact?.vcard?.title, def.contact.vcard.title, 100),
      organization: sanitizeText(raw.contact?.vcard?.organization, def.contact.vcard.organization, 120),
      phone: sanitizeText(raw.contact?.vcard?.phone, def.contact.vcard.phone, 40),
      email: sanitizeText(raw.contact?.vcard?.email, def.contact.vcard.email, 120),
      city: sanitizeText(raw.contact?.vcard?.city, def.contact.vcard.city, 80),
      country: sanitizeText(raw.contact?.vcard?.country, def.contact.vcard.country, 80),
      website: sanitizeUrl(raw.contact?.vcard?.website) || def.contact.vcard.website,
    },
    footerNote: sanitizeText(raw.contact?.footerNote, def.contact.footerNote, 180),
    background: sanitizeBackground(raw.contact?.background, def.contact.background),
    headingStyle: sanitizeTextStyle(raw.contact?.headingStyle, def.contact.headingStyle),
  };

  return {
    theme,
    entryGate,
    hero,
    about,
    capabilities,
    selectedWork,
    brands,
    testimonials,
    contact,
    updatedAt: new Date().toISOString(),
  };
}

export function buildVCardString(vcard: PortfolioData['contact']['vcard']): string {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(vcard.fullName)}`,
    `N:${esc(vcard.fullName)};;;;`,
    `TITLE:${esc(vcard.title)}`,
    `ORG:${esc(vcard.organization)}`,
    vcard.phone ? `TEL;TYPE=CELL,VOICE:${esc(vcard.phone)}` : '',
    vcard.email ? `EMAIL;TYPE=INTERNET:${esc(vcard.email)}` : '',
    `ADR;TYPE=WORK:;;${esc(vcard.city)};;;${esc(vcard.country)}`,
    vcard.website ? `URL:${esc(vcard.website)}` : '',
    'END:VCARD',
  ].filter(Boolean);

  return lines.join('\r\n');
}

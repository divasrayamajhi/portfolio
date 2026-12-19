import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type {
  SecurityEventEntry,
  SecuritySettings,
} from '../src/types/portfolio.ts';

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

export {
  buildVCardString,
  sanitizeHexColor,
  sanitizePortfolioData,
  sanitizeSlug,
  sanitizeText,
  sanitizeUrl,
} from '../src/utils/portfolioSanitizer.ts';

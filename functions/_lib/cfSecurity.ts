import type {
  SecurityEventEntry,
  SecuritySettings,
  UploadedMediaRecord,
} from '../../src/types/portfolio.ts';

export interface KVListResult {
  keys: { name: string; metadata?: Record<string, unknown> }[];
  list_complete?: boolean;
  cursor?: string;
}

export interface KVNamespaceLike {
  get(key: string, type?: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown | null>;
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
  getWithMetadata<M = Record<string, unknown>>(
    key: string,
    type: 'arrayBuffer'
  ): Promise<{ value: ArrayBuffer | null; metadata: M | null }>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView,
    options?: { expirationTtl?: number; metadata?: Record<string, unknown> }
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: {
    prefix?: string;
    limit?: number;
    cursor?: string;
  }): Promise<KVListResult>;
}

export interface R2HTTPMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  cacheExpiry?: Date;
}

export type R2Range =
  | { offset: number; length?: number }
  | { offset?: number; length: number }
  | { suffix: number };

export interface R2ObjectLike {
  key: string;
  version?: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  uploaded?: Date;
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
  range?: R2Range;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  body: ReadableStream<Uint8Array>;
  bodyUsed?: boolean;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

export interface R2ObjectsLike {
  objects: R2ObjectLike[];
  truncated: boolean;
  cursor?: string;
  delimitedPrefixes?: string[];
}

export interface R2UploadedPart {
  partNumber: number;
  etag: string;
}

export interface R2MultipartUploadLike {
  key: string;
  uploadId: string;
  uploadPart(
    partNumber: number,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob
  ): Promise<R2UploadedPart>;
  abort(): Promise<void>;
  complete(uploadedParts: R2UploadedPart[]): Promise<R2ObjectLike>;
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata | Headers;
  customMetadata?: Record<string, string>;
}

export interface R2GetOptions {
  range?: R2Range | Headers;
}

export interface R2ListOptions {
  limit?: number;
  prefix?: string;
  cursor?: string;
  delimiter?: string;
  include?: ('httpMetadata' | 'customMetadata')[];
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(key: string, options?: R2GetOptions): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: R2PutOptions
  ): Promise<R2ObjectLike | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: R2ListOptions): Promise<R2ObjectsLike>;
  createMultipartUpload(
    key: string,
    options?: R2PutOptions
  ): Promise<R2MultipartUploadLike>;
  resumeMultipartUpload(key: string, uploadId: string): R2MultipartUploadLike;
}

export interface CfEnv {
  PORTFOLIO_KV?: KVNamespaceLike;
  PORTFOLIO_R2?: R2BucketLike;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
}

export interface CfPagesContext {
  request: Request;
  env: CfEnv;
  params: Record<string, string | string[] | undefined>;
  next: () => Promise<Response>;
}

export interface StoredEdgeAdminAuth {
  username: string;
  passwordHash: string;
  updatedAt: string;
}

export const DEFAULT_EDGE_SECURITY_SETTINGS: SecuritySettings = {
  blockBadBots: true,
  blockEmptyUserAgentOnApi: true,
  enableHoneypotRoutes: true,
  maxLoginAttempts: 5,
  lockoutMinutes: 15,
};

export const MALICIOUS_UA_PATTERNS: RegExp[] = [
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

export const HONEYPOT_PATHS = new Set([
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

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const CHALLENGE_TTL_MS = 1000 * 60 * 10; // 10 minutes
const MIN_HUMAN_SUBMIT_MS = 500;
const PBKDF2_ITERATIONS = 100_000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Ephemeral fallback only when neither env secret nor KV is configured
let ephemeralSecretCache = '';

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function toBase64Url(str: string): string {
  const bytes = encoder.encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string | null {
  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

export async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(digest);
}

export async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(await sha256Bytes(value));
}

export async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < hashA.length; i += 1) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function getSigningSecret(env: CfEnv): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 24) {
    return env.SESSION_SECRET.trim();
  }
  if (env.PORTFOLIO_KV) {
    try {
      const existing = await env.PORTFOLIO_KV.get('sys:session_secret');
      if (existing && existing.length >= 32) {
        return existing;
      }
      const generated = randomHex(32);
      await env.PORTFOLIO_KV.put('sys:session_secret', generated);
      return generated;
    } catch {
      // Fall through to deterministic/ephemeral secret if KV is temporarily unavailable
    }
  }
  if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.trim().length > 0) {
    // Deterministic across stateless Cloudflare isolates when only ADMIN_PASSWORD is set
    return sha256Hex(`divas-cf-session-v1:${env.ADMIN_PASSWORD.trim()}`);
  }
  if (!ephemeralSecretCache) {
    ephemeralSecretCache = randomHex(32);
  }
  return ephemeralSecretCache;
}

export function getEnvAdminCredentials(
  env: CfEnv
): { username: string; password: string } | null {
  const password = (env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = (env.ADMIN_USERNAME || 'admin').trim() || 'admin';
  return { username, password };
}

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(saltBytes)}$${bytesToHex(
    new Uint8Array(derivedBits)
  )}`;
}

export async function verifyPasswordPbkdf2(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) {
    return false;
  }
  const saltBytes = hexToBytes(parts[2]);
  const expectedHex = parts[3];
  if (!saltBytes || !expectedHex) return false;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const derivedHex = bytesToHex(new Uint8Array(derivedBits));
  return timingSafeStringEqual(derivedHex, expectedHex);
}

export async function createEdgeChallenge(
  env: CfEnv
): Promise<{ token: string; issuedAt: number }> {
  const secret = await getSigningSecret(env);
  const id = randomHex(12);
  const issuedAt = Date.now();
  const payload = `${id}.${issuedAt}`;
  const sig = await hmacSha256Hex(secret, `challenge:${payload}`);
  return { token: `${payload}.${sig}`, issuedAt };
}

export async function verifyEdgeChallenge(
  env: CfEnv,
  token: unknown,
  honeypotValue: unknown
): Promise<{ ok: boolean; reason?: string }> {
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

  const secret = await getSigningSecret(env);
  const expectedSig = await hmacSha256Hex(secret, `challenge:${id}.${issuedAtStr}`);
  if (!(await timingSafeStringEqual(sig, expectedSig))) {
    return { ok: false, reason: 'Invalid challenge signature' };
  }

  const now = Date.now();
  if (now - issuedAt > CHALLENGE_TTL_MS) {
    return { ok: false, reason: 'Security challenge expired. Please retry.' };
  }
  if (now - issuedAt < MIN_HUMAN_SUBMIT_MS) {
    return {
      ok: false,
      reason: 'Submission occurred too rapidly. Please wait a moment and try again.',
    };
  }

  if (env.PORTFOLIO_KV) {
    try {
      const usedKey = `used_challenge:${id}`;
      const alreadyUsed = await env.PORTFOLIO_KV.get(usedKey);
      if (alreadyUsed) {
        return { ok: false, reason: 'Security challenge already used. Please retry.' };
      }
      await env.PORTFOLIO_KV.put(usedKey, '1', { expirationTtl: 600 });
    } catch {
      // Allow valid signed challenge if KV nonce tracking fails transiently
    }
  }

  return { ok: true };
}

export async function createEdgeSessionToken(
  env: CfEnv,
  username: string
): Promise<string> {
  const secret = await getSigningSecret(env);
  const now = Date.now();
  const payloadObj = {
    sid: randomHex(16),
    u: username,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payloadObj));
  const sig = await hmacSha256Hex(secret, `session:${payloadB64}`);
  return `${payloadB64}.${sig}`;
}

export async function verifyEdgeSessionToken(
  env: CfEnv,
  token: string | undefined
): Promise<{ username: string; sid: string } | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const secret = await getSigningSecret(env);
  const expectedSig = await hmacSha256Hex(secret, `session:${payloadB64}`);
  if (!(await timingSafeStringEqual(sig, expectedSig))) {
    return null;
  }

  const decoded = fromBase64Url(payloadB64);
  if (!decoded) return null;
  try {
    const parsed = JSON.parse(decoded) as {
      sid?: string;
      u?: string;
      exp?: number;
    };
    if (
      !parsed.sid ||
      !parsed.u ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    if (env.PORTFOLIO_KV) {
      try {
        const revoked = await env.PORTFOLIO_KV.get(`revoked_sid:${parsed.sid}`);
        if (revoked) return null;
      } catch {
        // Ignore transient KV error on revocation lookup
      }
    }
    return { username: parsed.u, sid: parsed.sid };
  } catch {
    return null;
  }
}

export async function revokeEdgeSessionToken(
  env: CfEnv,
  token: string | undefined
): Promise<void> {
  if (!env.PORTFOLIO_KV || !token) return;
  try {
    const session = await verifyEdgeSessionToken(env, token);
    if (session) {
      await env.PORTFOLIO_KV.put(`revoked_sid:${session.sid}`, '1', {
        expirationTtl: 60 * 60 * 9,
      });
    }
  } catch {
    // Non-blocking revocation
  }
}

export function extractBearerToken(request: Request): string | undefined {
  const auth = request.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return undefined;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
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

export async function readEdgeSecuritySettings(
  env: CfEnv
): Promise<SecuritySettings> {
  if (!env.PORTFOLIO_KV) return { ...DEFAULT_EDGE_SECURITY_SETTINGS };
  try {
    const stored = (await env.PORTFOLIO_KV.get(
      'sys:security_settings',
      'json'
    )) as Partial<SecuritySettings> | null;
    if (!stored) return { ...DEFAULT_EDGE_SECURITY_SETTINGS };
    return {
      blockBadBots:
        typeof stored.blockBadBots === 'boolean'
          ? stored.blockBadBots
          : DEFAULT_EDGE_SECURITY_SETTINGS.blockBadBots,
      blockEmptyUserAgentOnApi:
        typeof stored.blockEmptyUserAgentOnApi === 'boolean'
          ? stored.blockEmptyUserAgentOnApi
          : DEFAULT_EDGE_SECURITY_SETTINGS.blockEmptyUserAgentOnApi,
      enableHoneypotRoutes:
        typeof stored.enableHoneypotRoutes === 'boolean'
          ? stored.enableHoneypotRoutes
          : DEFAULT_EDGE_SECURITY_SETTINGS.enableHoneypotRoutes,
      maxLoginAttempts:
        typeof stored.maxLoginAttempts === 'number' &&
        stored.maxLoginAttempts >= 3 &&
        stored.maxLoginAttempts <= 15
          ? Math.floor(stored.maxLoginAttempts)
          : DEFAULT_EDGE_SECURITY_SETTINGS.maxLoginAttempts,
      lockoutMinutes:
        typeof stored.lockoutMinutes === 'number' &&
        stored.lockoutMinutes >= 1 &&
        stored.lockoutMinutes <= 120
          ? Math.floor(stored.lockoutMinutes)
          : DEFAULT_EDGE_SECURITY_SETTINGS.lockoutMinutes,
    };
  } catch {
    return { ...DEFAULT_EDGE_SECURITY_SETTINGS };
  }
}

export async function writeEdgeSecuritySettings(
  env: CfEnv,
  partial: Partial<SecuritySettings>
): Promise<SecuritySettings> {
  const current = await readEdgeSecuritySettings(env);
  const next: SecuritySettings = {
    blockBadBots:
      typeof partial.blockBadBots === 'boolean'
        ? partial.blockBadBots
        : current.blockBadBots,
    blockEmptyUserAgentOnApi:
      typeof partial.blockEmptyUserAgentOnApi === 'boolean'
        ? partial.blockEmptyUserAgentOnApi
        : current.blockEmptyUserAgentOnApi,
    enableHoneypotRoutes:
      typeof partial.enableHoneypotRoutes === 'boolean'
        ? partial.enableHoneypotRoutes
        : current.enableHoneypotRoutes,
    maxLoginAttempts:
      typeof partial.maxLoginAttempts === 'number' &&
      partial.maxLoginAttempts >= 3 &&
      partial.maxLoginAttempts <= 15
        ? Math.floor(partial.maxLoginAttempts)
        : current.maxLoginAttempts,
    lockoutMinutes:
      typeof partial.lockoutMinutes === 'number' &&
      partial.lockoutMinutes >= 1 &&
      partial.lockoutMinutes <= 120
        ? Math.floor(partial.lockoutMinutes)
        : current.lockoutMinutes,
  };
  if (env.PORTFOLIO_KV) {
    await env.PORTFOLIO_KV.put('sys:security_settings', JSON.stringify(next));
  }
  return next;
}

export async function logEdgeSecurityEvent(
  env: CfEnv,
  type: SecurityEventEntry['type'],
  request: Request,
  detail: string
): Promise<void> {
  if (!env.PORTFOLIO_KV) return;
  try {
    const existing =
      ((await env.PORTFOLIO_KV.get(
        'sys:security_events',
        'json'
      )) as SecurityEventEntry[] | null) || [];
    const pathname = new URL(request.url).pathname;
    const entry: SecurityEventEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type,
      ip: maskIp(getClientIp(request)),
      path: pathname.slice(0, 120),
      detail: detail.slice(0, 200),
    };
    const next = [entry, ...existing].slice(0, 80);
    await env.PORTFOLIO_KV.put('sys:security_events', JSON.stringify(next));
  } catch {
    // Non-blocking audit log
  }
}

export async function getEdgeSecurityEvents(
  env: CfEnv
): Promise<SecurityEventEntry[]> {
  if (!env.PORTFOLIO_KV) return [];
  try {
    const existing = (await env.PORTFOLIO_KV.get(
      'sys:security_events',
      'json'
    )) as SecurityEventEntry[] | null;
    return Array.isArray(existing) ? existing : [];
  } catch {
    return [];
  }
}

export async function checkEdgeLoginLockout(
  env: CfEnv,
  ip: string
): Promise<{ locked: boolean; retryAfterSec: number }> {
  if (!env.PORTFOLIO_KV) return { locked: false, retryAfterSec: 0 };
  try {
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    const state = (await env.PORTFOLIO_KV.get(
      `lockout:${ipHash}`,
      'json'
    )) as { failures: number; lockedUntil: number } | null;
    if (!state) return { locked: false, retryAfterSec: 0 };
    const now = Date.now();
    if (state.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
      };
    }
  } catch {
    // Non-blocking lockout read
  }
  return { locked: false, retryAfterSec: 0 };
}

export async function recordEdgeLoginFailure(
  env: CfEnv,
  ip: string,
  maxAttempts: number,
  lockoutMinutes: number
): Promise<{ locked: boolean; remaining: number }> {
  if (!env.PORTFOLIO_KV) {
    return { locked: false, remaining: Math.max(0, maxAttempts - 1) };
  }
  try {
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    const key = `lockout:${ipHash}`;
    const current =
      ((await env.PORTFOLIO_KV.get(key, 'json')) as {
        failures: number;
        lockedUntil: number;
      } | null) || { failures: 0, lockedUntil: 0 };

    const now = Date.now();
    const failures = current.lockedUntil > now ? current.failures : current.failures + 1;
    if (failures >= maxAttempts) {
      await env.PORTFOLIO_KV.put(
        key,
        JSON.stringify({ failures: 0, lockedUntil: now + lockoutMinutes * 60 * 1000 }),
        { expirationTtl: Math.max(60, lockoutMinutes * 60 + 60) }
      );
      return { locked: true, remaining: 0 };
    }

    await env.PORTFOLIO_KV.put(
      key,
      JSON.stringify({ failures, lockedUntil: 0 }),
      { expirationTtl: 1800 }
    );
    return { locked: false, remaining: Math.max(0, maxAttempts - failures) };
  } catch {
    return { locked: false, remaining: Math.max(0, maxAttempts - 1) };
  }
}

export async function clearEdgeLoginFailures(
  env: CfEnv,
  ip: string
): Promise<void> {
  if (!env.PORTFOLIO_KV) return;
  try {
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    await env.PORTFOLIO_KV.delete(`lockout:${ipHash}`);
  } catch {
    // Non-blocking cleanup
  }
}

export async function readStoredEdgeAdminAuth(
  env: CfEnv
): Promise<StoredEdgeAdminAuth | null> {
  if (!env.PORTFOLIO_KV) return null;
  try {
    const parsed = (await env.PORTFOLIO_KV.get(
      'sys:admin_auth',
      'json'
    )) as Partial<StoredEdgeAdminAuth> | null;
    if (
      parsed &&
      typeof parsed.username === 'string' &&
      parsed.username.length > 0 &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.startsWith('pbkdf2$')
    ) {
      return {
        username: parsed.username,
        passwordHash: parsed.passwordHash,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function writeStoredEdgeAdminAuth(
  env: CfEnv,
  record: StoredEdgeAdminAuth
): Promise<void> {
  if (!env.PORTFOLIO_KV) return;
  await env.PORTFOLIO_KV.put('sys:admin_auth', JSON.stringify(record));
}

export const R2_MEDIA_PREFIX = 'media/';

export function toR2MediaKey(filename: string): string {
  return `${R2_MEDIA_PREFIX}${filename}`;
}

export function sanitizeOriginalFilename(name: string): string {
  const base = (name || '').split(/[\\/]/).pop() || '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim();
  return cleaned.slice(0, 160) || 'upload';
}

export function inferMediaKind(
  filename: string,
  contentType?: string
): 'image' | 'video' | 'document' {
  const lower = filename.toLowerCase();
  const ct = (contentType || '').toLowerCase();
  if (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    ct.startsWith('video/')
  ) {
    return 'video';
  }
  if (
    lower.endsWith('.pdf') ||
    lower.endsWith('.json') ||
    ct === 'application/pdf' ||
    ct.includes('json')
  ) {
    return 'document';
  }
  return 'image';
}

export function resolveServedContentType(
  filename: string,
  storedContentType?: string
): string {
  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith('.pdf') || storedContentType === 'application/pdf') {
    return 'application/pdf';
  }
  if (lowerName.endsWith('.json')) {
    return 'application/json; charset=utf-8';
  }
  if (lowerName.endsWith('.ico')) {
    return 'image/x-icon';
  }
  if (storedContentType && storedContentType.trim().length > 0) {
    return storedContentType;
  }
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  if (lowerName.endsWith('.mp4')) return 'video/mp4';
  if (lowerName.endsWith('.webm')) return 'video/webm';
  return 'application/octet-stream';
}

export interface R2UploadSessionPayload {
  uploadId: string;
  objectKey: string;
  filename: string;
  originalFilename: string;
  contentType: string;
  kind: 'image' | 'video' | 'document';
  size: number;
  createdAt: string;
  username: string;
  exp: number;
}

const R2_MULTIPART_TOKEN_TTL_MS = 1000 * 60 * 60; // 1 hour

export async function createR2UploadSessionToken(
  env: CfEnv,
  payload: Omit<R2UploadSessionPayload, 'exp'>
): Promise<string> {
  const secret = await getSigningSecret(env);
  const fullPayload: R2UploadSessionPayload = {
    ...payload,
    exp: Date.now() + R2_MULTIPART_TOKEN_TTL_MS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(fullPayload));
  const sig = await hmacSha256Hex(secret, `r2-mpu:${payloadB64}`);
  return `${payloadB64}.${sig}`;
}

export async function verifyR2UploadSessionToken(
  env: CfEnv,
  token: string | undefined,
  expectedUsername: string
): Promise<R2UploadSessionPayload | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const secret = await getSigningSecret(env);
  const expectedSig = await hmacSha256Hex(secret, `r2-mpu:${payloadB64}`);
  if (!(await timingSafeStringEqual(sig, expectedSig))) {
    return null;
  }
  const decoded = fromBase64Url(payloadB64);
  if (!decoded) return null;
  try {
    const parsed = JSON.parse(decoded) as Partial<R2UploadSessionPayload>;
    if (
      !parsed.uploadId ||
      !parsed.objectKey ||
      !parsed.filename ||
      !isSafeFilename(parsed.filename) ||
      parsed.objectKey !== toR2MediaKey(parsed.filename) ||
      !parsed.username ||
      parsed.username !== expectedUsername ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp ||
      typeof parsed.size !== 'number' ||
      parsed.size <= 0
    ) {
      return null;
    }
    return {
      uploadId: parsed.uploadId,
      objectKey: parsed.objectKey,
      filename: parsed.filename,
      originalFilename: sanitizeOriginalFilename(
        parsed.originalFilename || parsed.filename
      ),
      contentType: parsed.contentType || 'application/octet-stream',
      kind:
        parsed.kind === 'video' || parsed.kind === 'document'
          ? parsed.kind
          : 'image',
      size: parsed.size,
      createdAt: parsed.createdAt || new Date().toISOString(),
      username: parsed.username,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

interface MediaListCursorState {
  phase: 'r2' | 'kv';
  cursor?: string;
}

function encodeMediaCursor(state: MediaListCursorState): string {
  return toBase64Url(JSON.stringify(state));
}

function decodeMediaCursor(raw: string | undefined): MediaListCursorState | null {
  if (!raw) return null;
  const decoded = fromBase64Url(raw);
  if (!decoded) return null;
  try {
    const parsed = JSON.parse(decoded) as Partial<MediaListCursorState>;
    if (parsed.phase === 'r2' || parsed.phase === 'kv') {
      return {
        phase: parsed.phase,
        cursor: typeof parsed.cursor === 'string' ? parsed.cursor : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export interface PaginatedMediaResult {
  files: UploadedMediaRecord[];
  hasMore: boolean;
  nextCursor: string | null;
}

export async function listEdgeUploadedMedia(
  env: CfEnv,
  options: { limit?: number; cursor?: string } = {}
): Promise<PaginatedMediaResult> {
  const limit = Math.min(Math.max(Math.floor(options.limit || 50), 1), 100);
  const decodedCursor = decodeMediaCursor(options.cursor);
  const records: UploadedMediaRecord[] = [];
  const seenFilenames = new Set<string>();

  let nextCursor: string | null = null;
  let shouldListKv = decodedCursor?.phase === 'kv';
  let kvCursor: string | undefined =
    decodedCursor?.phase === 'kv' ? decodedCursor.cursor : undefined;

  // 1. List R2 objects first (metadata only — never loads object bodies)
  if (!shouldListKv && env.PORTFOLIO_R2) {
    try {
      const r2Listed = await env.PORTFOLIO_R2.list({
        prefix: R2_MEDIA_PREFIX,
        limit,
        cursor: decodedCursor?.phase === 'r2' ? decodedCursor.cursor : undefined,
        include: ['httpMetadata', 'customMetadata'],
      });

      for (const obj of r2Listed.objects) {
        if (!obj.key.startsWith(R2_MEDIA_PREFIX)) continue;
        const filename = obj.key.slice(R2_MEDIA_PREFIX.length);
        if (!isSafeFilename(filename)) continue;

        const custom = obj.customMetadata || {};
        const contentType = resolveServedContentType(
          filename,
          obj.httpMetadata?.contentType
        );
        const kind =
          custom.kind === 'video' || custom.kind === 'document' || custom.kind === 'image'
            ? custom.kind
            : inferMediaKind(filename, contentType);
        const createdAt =
          typeof custom.createdAt === 'string' && custom.createdAt
            ? custom.createdAt
            : obj.uploaded instanceof Date
              ? obj.uploaded.toISOString()
              : new Date().toISOString();

        seenFilenames.add(filename);
        records.push({
          filename,
          originalFilename: custom.originalFilename || undefined,
          objectKey: obj.key,
          contentType,
          url: `/uploads/${filename}`,
          size: typeof obj.size === 'number' ? obj.size : 0,
          kind,
          createdAt,
          storage: 'r2',
        });
      }

      if (r2Listed.truncated && r2Listed.cursor) {
        nextCursor = encodeMediaCursor({ phase: 'r2', cursor: r2Listed.cursor });
      } else if (env.PORTFOLIO_KV) {
        // R2 listing finished; include legacy KV records in remaining page budget or next page
        shouldListKv = true;
      }
    } catch {
      // If R2 listing fails transiently, fall back to listing legacy KV media
      if (env.PORTFOLIO_KV) {
        shouldListKv = true;
      }
    }
  } else if (!env.PORTFOLIO_R2 && env.PORTFOLIO_KV) {
    shouldListKv = true;
  }

  // 2. Append legacy KV media records (backward compatibility) without loading values
  if (shouldListKv && env.PORTFOLIO_KV) {
    const remaining = limit - records.length;
    if (remaining <= 0) {
      nextCursor = encodeMediaCursor({ phase: 'kv', cursor: kvCursor });
    } else {
      try {
        const kvListed = await env.PORTFOLIO_KV.list({
          prefix: 'media:blob:',
          limit: remaining,
          cursor: kvCursor,
        });

        for (const key of kvListed.keys) {
          const filename = key.name.slice('media:blob:'.length);
          if (!isSafeFilename(filename) || seenFilenames.has(filename)) continue;
          seenFilenames.add(filename);

          const meta = (key.metadata || {}) as Partial<UploadedMediaRecord> & {
            contentType?: string;
          };
          const contentType = resolveServedContentType(filename, meta.contentType);
          records.push({
            filename,
            originalFilename:
              typeof meta.originalFilename === 'string'
                ? meta.originalFilename
                : undefined,
            contentType,
            url: `/uploads/${filename}`,
            size: typeof meta.size === 'number' ? meta.size : 0,
            kind:
              meta.kind === 'video' || meta.kind === 'document' || meta.kind === 'image'
                ? meta.kind
                : inferMediaKind(filename, contentType),
            createdAt:
              typeof meta.createdAt === 'string'
                ? meta.createdAt
                : new Date().toISOString(),
            storage: 'kv',
          });
        }

        if (kvListed.list_complete === false && kvListed.cursor) {
          nextCursor = encodeMediaCursor({ phase: 'kv', cursor: kvListed.cursor });
        }
      } catch {
        // Keep already collected R2 records if KV list fails transiently
      }
    }
  }

  records.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    files: records,
    hasMore: Boolean(nextCursor),
    nextCursor,
  };
}

export function isSafeFilename(filename: string): boolean {
  return Boolean(filename && /^[a-zA-Z0-9._-]+$/.test(filename) && !filename.includes('..'));
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

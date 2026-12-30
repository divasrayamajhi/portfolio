import fs from 'fs';
import path from 'path';
import type {
  PortfolioData,
  SecuritySettings,
  UploadedMediaRecord,
} from '../src/types/portfolio.ts';
import { DEFAULT_PORTFOLIO } from '../src/data/defaultPortfolio.ts';
import { sanitizePortfolioData } from './security.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const PORTFOLIO_FILE = path.resolve(DATA_DIR, 'portfolio.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const SECURITY_FILE = path.resolve(DATA_DIR, 'security-settings.json');

export interface StoredAdminAuth {
  username: string;
  passwordHash: string;
  updatedAt: string;
}

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  blockBadBots: true,
  blockEmptyUserAgentOnApi: true,
  enableHoneypotRoutes: true,
  maxLoginAttempts: 5,
  lockoutMinutes: 15,
};

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  ensureDataDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function readPortfolio(): PortfolioData {
  ensureDataDirs();
  if (!fs.existsSync(PORTFOLIO_FILE)) {
    const initial = sanitizePortfolioData(DEFAULT_PORTFOLIO);
    atomicWriteJson(PORTFOLIO_FILE, initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(PORTFOLIO_FILE, 'utf8');
    return sanitizePortfolioData(JSON.parse(raw));
  } catch {
    return sanitizePortfolioData(DEFAULT_PORTFOLIO);
  }
}

export function writePortfolio(data: unknown): PortfolioData {
  const clean = sanitizePortfolioData(data);
  atomicWriteJson(PORTFOLIO_FILE, clean);
  return clean;
}

export function resetPortfolio(): PortfolioData {
  const clean = sanitizePortfolioData(DEFAULT_PORTFOLIO);
  atomicWriteJson(PORTFOLIO_FILE, clean);
  return clean;
}

export function readStoredAdminAuth(): StoredAdminAuth | null {
  ensureDataDirs();
  if (!fs.existsSync(ADMIN_AUTH_FILE)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8')) as Partial<StoredAdminAuth>;
    if (
      typeof parsed.username === 'string' &&
      parsed.username.length > 0 &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.startsWith('scrypt$')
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

export function writeStoredAdminAuth(record: StoredAdminAuth): void {
  atomicWriteJson(ADMIN_AUTH_FILE, record);
}

export function readSecuritySettings(): SecuritySettings {
  ensureDataDirs();
  if (!fs.existsSync(SECURITY_FILE)) {
    atomicWriteJson(SECURITY_FILE, DEFAULT_SECURITY_SETTINGS);
    return { ...DEFAULT_SECURITY_SETTINGS };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(SECURITY_FILE, 'utf8')) as Partial<SecuritySettings>;
    return {
      blockBadBots:
        typeof parsed.blockBadBots === 'boolean'
          ? parsed.blockBadBots
          : DEFAULT_SECURITY_SETTINGS.blockBadBots,
      blockEmptyUserAgentOnApi:
        typeof parsed.blockEmptyUserAgentOnApi === 'boolean'
          ? parsed.blockEmptyUserAgentOnApi
          : DEFAULT_SECURITY_SETTINGS.blockEmptyUserAgentOnApi,
      enableHoneypotRoutes:
        typeof parsed.enableHoneypotRoutes === 'boolean'
          ? parsed.enableHoneypotRoutes
          : DEFAULT_SECURITY_SETTINGS.enableHoneypotRoutes,
      maxLoginAttempts:
        typeof parsed.maxLoginAttempts === 'number' &&
        parsed.maxLoginAttempts >= 3 &&
        parsed.maxLoginAttempts <= 15
          ? Math.floor(parsed.maxLoginAttempts)
          : DEFAULT_SECURITY_SETTINGS.maxLoginAttempts,
      lockoutMinutes:
        typeof parsed.lockoutMinutes === 'number' &&
        parsed.lockoutMinutes >= 1 &&
        parsed.lockoutMinutes <= 120
          ? Math.floor(parsed.lockoutMinutes)
          : DEFAULT_SECURITY_SETTINGS.lockoutMinutes,
    };
  } catch {
    return { ...DEFAULT_SECURITY_SETTINGS };
  }
}

export function writeSecuritySettings(partial: Partial<SecuritySettings>): SecuritySettings {
  const current = readSecuritySettings();
  const next: SecuritySettings = {
    blockBadBots:
      typeof partial.blockBadBots === 'boolean' ? partial.blockBadBots : current.blockBadBots,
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
  atomicWriteJson(SECURITY_FILE, next);
  return next;
}

export function resolveSafeUploadPath(filename: string): string | null {
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function listUploadedMedia(): UploadedMediaRecord[] {
  ensureDataDirs();
  const entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true });
  const records: UploadedMediaRecord[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const resolved = resolveSafeUploadPath(entry.name);
    if (!resolved) continue;
    const stat = fs.statSync(resolved);
    const ext = path.extname(entry.name).toLowerCase();
    let kind: UploadedMediaRecord['kind'] = 'image';
    if (ext === '.mp4' || ext === '.webm') kind = 'video';
    else if (ext === '.pdf' || ext === '.json') kind = 'document';

    let contentType = 'application/octet-stream';
    if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.webp') contentType = 'image/webp';
    else if (ext === '.gif') contentType = 'image/gif';
    else if (ext === '.ico') contentType = 'image/x-icon';
    else if (ext === '.mp4') contentType = 'video/mp4';
    else if (ext === '.webm') contentType = 'video/webm';
    else if (ext === '.pdf') contentType = 'application/pdf';
    else if (ext === '.json') contentType = 'application/json; charset=utf-8';

    records.push({
      filename: entry.name,
      contentType,
      url: `/uploads/${entry.name}`,
      size: stat.size,
      kind,
      createdAt: stat.birthtime.toISOString(),
      storage: 'local',
    });
  }
  records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return records;
}

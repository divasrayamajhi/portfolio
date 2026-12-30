import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';

interface AdminAuthGateProps {
  onAuthenticated: (token: string, username: string) => void;
  onReturnPublic: () => void;
}

async function safeParseJson(res: Response): Promise<Record<string, unknown> | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    const parsed = await res.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function AdminAuthGate({
  onAuthenticated,
  onReturnPublic,
}: AdminAuthGateProps) {
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envManaged, setEnvManaged] = useState(false);
  const [storageConfigured, setStorageConfigured] = useState(true);
  const [platform, setPlatform] = useState<'node' | 'cloudflare' | 'static'>('node');
  const [challengeToken, setChallengeToken] = useState('');

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const refreshChallenge = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/challenge');
      const data = await safeParseJson(res);
      if (res.ok && data && typeof data.token === 'string') {
        setChallengeToken(data.token);
      }
    } catch {
      // Handled on submit
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [statusRes, challengeRes] = await Promise.all([
          fetch('/api/admin/auth/status'),
          fetch('/api/admin/challenge'),
        ]);
        if (!active) return;

        const status = await safeParseJson(statusRes);
        const challenge = await safeParseJson(challengeRes);

        if (!status || !challenge) {
          setPlatform('static');
          setError(
            'The authentication API (/api) is not active on this deployment. Make sure you pushed the latest commit (including the /functions folder) to Cloudflare Pages so the serverless API routes deploy automatically.'
          );
          return;
        }

        if (statusRes.ok) {
          setNeedsSetup(Boolean(status.needsSetup));
          setEnvManaged(Boolean(status.envManaged));
          setStorageConfigured(status.storageConfigured !== false);
          setPlatform(status.platform === 'cloudflare' ? 'cloudflare' : 'node');
        }
        if (challengeRes.ok && typeof challenge.token === 'string') {
          setChallengeToken(challenge.token);
        }
      } catch {
        if (active) {
          setError(
            'Unable to reach the authentication server. Verify that your server or Cloudflare Pages Functions are running.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (needsSetup) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          challengeToken,
          website: honeypot,
        }),
      });
      const data = await safeParseJson(res);
      if (!data) {
        setError('Authentication API returned an unexpected response.');
        await refreshChallenge();
        return;
      }
      if (!res.ok) {
        if (data.needsSetup) {
          setNeedsSetup(true);
        }
        setError(
          typeof data.error === 'string' ? data.error : 'Authentication failed.'
        );
        await refreshChallenge();
        return;
      }
      onAuthenticated(String(data.token || ''), String(data.username || username));
    } catch {
      setError('Network error while signing in. Please try again.');
      await refreshChallenge();
    } finally {
      setSubmitting(false);
    }
  };

  const cloudflareNeedsConfig =
    platform === 'cloudflare' && needsSetup && !storageConfigured;

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onReturnPublic}
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white mb-8 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Public Portfolio</span>
        </button>

        <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-7 sm:p-9">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-md bg-violet-600/15 border border-violet-500/30 flex items-center justify-center shrink-0">
              {needsSetup ? (
                <KeyRound className="w-5 h-5 text-violet-400" />
              ) : (
                <Lock className="w-5 h-5 text-violet-400" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                {needsSetup ? 'Claim Admin Access' : 'Admin Panel Sign In'}
              </h1>
              <p className="text-xs text-zinc-400">
                {needsSetup
                  ? 'First-run setup · Set your private admin credentials'
                  : 'Protected CMS · Divas Rayamajhi Portfolio'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
              <span className="text-xs">Verifying security status...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {cloudflareNeedsConfig ? (
                <div className="p-4 rounded-md bg-amber-950/35 border border-amber-500/35 text-xs text-amber-100 leading-relaxed space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <Cloud className="w-4 h-4 shrink-0" />
                    <span>Cloudflare Pages Setup Required</span>
                  </div>
                  <p>
                    Your Cloudflare Pages Edge API is active! To enable Admin sign-in and save edits permanently:
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-zinc-200">
                    <li>
                      In Cloudflare Pages → <strong>Settings → Variables and Secrets</strong>, add{' '}
                      <code className="text-violet-300 font-mono">ADMIN_USERNAME</code> and{' '}
                      <code className="text-violet-300 font-mono">ADMIN_PASSWORD</code> (Secret).
                    </li>
                    <li>
                      In <strong>Settings → Bindings</strong>, bind a KV namespace named{' '}
                      <code className="text-violet-300 font-mono">PORTFOLIO_KV</code> and an R2 bucket named{' '}
                      <code className="text-violet-300 font-mono">PORTFOLIO_R2</code>.
                    </li>
                    <li>Redeploy your project and sign in below.</li>
                  </ol>
                </div>
              ) : needsSetup ? (
                <div className="p-3.5 rounded-md bg-violet-950/35 border border-violet-500/30 text-xs text-zinc-300 leading-relaxed">
                  No admin password is saved yet. Create your login ID and password now (hashed securely on the server), or configure{' '}
                  <code className="text-violet-300 font-mono">ADMIN_PASSWORD</code> in your host environment secrets.
                </div>
              ) : null}

              {platform === 'cloudflare' && envManaged && !storageConfigured && (
                <div className="p-3 rounded-md bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200 leading-relaxed">
                  Sign-in is active via environment secrets. Bind{' '}
                  <code className="font-mono text-amber-100">PORTFOLIO_KV</code> (CMS data) and{' '}
                  <code className="font-mono text-amber-100">PORTFOLIO_R2</code> (media uploads) in Cloudflare Pages.
                </div>
              )}

              {/* Invisible anti-bot honeypot field */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website_field">Website</label>
                <input
                  id="website_field"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-medium text-zinc-300 mb-1.5"
                >
                  Login ID / Username
                </label>
                <input
                  id="admin-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
                  placeholder="admin"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-zinc-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
                    placeholder="Enter password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && !cloudflareNeedsConfig && (
                <div>
                  <label
                    htmlFor="admin-confirm"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="admin-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
                    placeholder="Re-enter password"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-md bg-red-950/40 border border-red-500/40 text-xs text-red-200 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !challengeToken || cloudflareNeedsConfig}
                className="w-full py-2.5 px-4 rounded-md bg-[#7B61FF] hover:bg-[#694DF2] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {needsSetup ? 'Save Credentials & Enter CMS' : 'Sign In to Admin Panel'}
                </span>
              </button>

              <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Bot challenge & lockout active
                </span>
                <span>
                  {platform === 'cloudflare'
                    ? envManaged
                      ? 'Cloudflare Secrets'
                      : 'Cloudflare Edge KV'
                    : envManaged
                      ? 'Env Secret Managed'
                      : 'Scrypt Protected'}
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

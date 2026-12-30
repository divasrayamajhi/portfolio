import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe,
  Layers,
  Loader2,
  LogOut,
  Mail,
  MessageSquareQuote,
  MousePointer2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import type {
  BrandItem,
  CapabilityGroup,
  FontFamilyOption,
  PortfolioData,
  SecurityOverviewResponse,
  SecuritySettings,
  TestimonialItem,
  UploadedMediaRecord,
  WorkProject,
} from '../../types/portfolio.ts';
import { getSafeHref } from '../../utils/themeStyle.ts';
import { BackgroundControls } from './BackgroundControls.tsx';
import { CursorControls } from './CursorControls.tsx';
import { MediaUploadField } from './MediaUploadField.tsx';
import { ProjectEditor } from './ProjectEditor.tsx';
import { TextStyleControls } from './TextStyleControls.tsx';

type AdminTab =
  | 'site'
  | 'theme'
  | 'cursor'
  | 'entry'
  | 'hero'
  | 'about'
  | 'capabilities'
  | 'work'
  | 'brands'
  | 'testimonials'
  | 'contact'
  | 'media'
  | 'security';

interface AdminDashboardProps {
  portfolio: PortfolioData;
  authToken: string;
  username: string;
  onPortfolioUpdated: (next: PortfolioData) => void;
  onPreviewPublic: () => void;
  onLogout: () => void;
}

const COLOR_PRESETS: { name: string; patch: Partial<PortfolioData['theme']> }[] = [
  {
    name: 'Signature Violet Dark',
    patch: {
      backgroundColor: '#070709',
      surfaceColor: '#0E0E12',
      borderColor: '#2A2A32',
      buttonBgColor: '#7B61FF',
      buttonHoverColor: '#694DF2',
      buttonTextColor: '#FFFFFF',
      accentColor: '#8B74FF',
      textPrimaryColor: '#FFFFFF',
      textSecondaryColor: '#9A9AA6',
    },
  },
  {
    name: 'Studio Cobalt Noir',
    patch: {
      backgroundColor: '#06080D',
      surfaceColor: '#0D111A',
      borderColor: '#222A3A',
      buttonBgColor: '#2563EB',
      buttonHoverColor: '#1D4ED8',
      buttonTextColor: '#FFFFFF',
      accentColor: '#60A5FA',
      textPrimaryColor: '#F8FAFC',
      textSecondaryColor: '#94A3B8',
    },
  },
  {
    name: 'Editorial Vermilion',
    patch: {
      backgroundColor: '#090808',
      surfaceColor: '#131111',
      borderColor: '#2D2727',
      buttonBgColor: '#E11D48',
      buttonHoverColor: '#BE123C',
      buttonTextColor: '#FFFFFF',
      accentColor: '#FB7185',
      textPrimaryColor: '#FFFFFF',
      textSecondaryColor: '#A1A1AA',
    },
  },
  {
    name: 'Warm Amber Monochrome',
    patch: {
      backgroundColor: '#080807',
      surfaceColor: '#12110F',
      borderColor: '#2E2B24',
      buttonBgColor: '#F59E0B',
      buttonHoverColor: '#D97706',
      buttonTextColor: '#09090B',
      accentColor: '#FBBF24',
      textPrimaryColor: '#FAFAF9',
      textSecondaryColor: '#A8A29E',
    },
  },
];

function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-zinc-300">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-9 h-9 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-violet-500"
        />
      </div>
    </div>
  );
}

export function AdminDashboard({
  portfolio,
  authToken,
  username,
  onPortfolioUpdated,
  onPreviewPublic,
  onLogout,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('theme');
  const [draft, setDraft] = useState<PortfolioData>(portfolio);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  // Media library state
  const [mediaFiles, setMediaFiles] = useState<UploadedMediaRecord[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaLoadingMore, setMediaLoadingMore] = useState(false);
  const [mediaHasMore, setMediaHasMore] = useState(false);
  const [mediaNextCursor, setMediaNextCursor] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState('');
  const [deletingMedia, setDeletingMedia] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState('');

  // Security panel state
  const [securityOverview, setSecurityOverview] = useState<SecurityOverviewResponse | null>(null);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newUsername: username,
    newPassword: '',
  });
  const [pwStatus, setPwStatus] = useState('');

  useEffect(() => {
    setDraft(portfolio);
  }, [portfolio]);

  const mutateDraft = (updater: (prev: PortfolioData) => PortfolioData) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setStatusMessage('');
    setErrorMessage('');
  };

  const fetchMediaLibrary = useCallback(
    async (cursor?: string) => {
      const isLoadMore = Boolean(cursor);
      if (isLoadMore) {
        setMediaLoadingMore(true);
      } else {
        setMediaLoading(true);
      }
      setMediaError('');
      try {
        const params = new URLSearchParams({ limit: '48' });
        if (cursor) params.set('cursor', cursor);
        const res = await fetch(`/api/admin/media?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          let errMsg = `Failed to load media library (${res.status}).`;
          try {
            const errData = await res.json();
            if (typeof errData?.error === 'string') errMsg = errData.error;
          } catch {
            // keep default error message
          }
          setMediaError(errMsg);
          return;
        }
        const data = await res.json();
        const incoming: UploadedMediaRecord[] = Array.isArray(data.files) ? data.files : [];
        if (isLoadMore) {
          setMediaFiles((prev) => {
            const seen = new Set(prev.map((item) => item.filename));
            const merged = [...prev];
            for (const item of incoming) {
              if (!seen.has(item.filename)) {
                seen.add(item.filename);
                merged.push(item);
              }
            }
            return merged;
          });
        } else {
          setMediaFiles(incoming);
        }
        setMediaHasMore(Boolean(data.hasMore && data.nextCursor));
        setMediaNextCursor(typeof data.nextCursor === 'string' ? data.nextCursor : null);
      } catch {
        setMediaError('Network error while loading media library.');
      } finally {
        if (isLoadMore) {
          setMediaLoadingMore(false);
        } else {
          setMediaLoading(false);
        }
      }
    },
    [authToken]
  );

  const fetchSecurity = useCallback(async () => {
    setSecurityLoading(true);
    try {
      const res = await fetch('/api/admin/security', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSecurityOverview(data);
      }
    } finally {
      setSecurityLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (activeTab === 'media') fetchMediaLibrary();
    if (activeTab === 'security') fetchSecurity();
  }, [activeTab, fetchMediaLibrary, fetchSecurity]);

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetch('/api/admin/portfolio', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save changes');
      }
      setDraft(data);
      onPortfolioUpdated(data);
      setDirty(false);
      setStatusMessage('All changes published to public site.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/admin/portfolio/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reset failed');
      setDraft(data);
      onPortfolioUpdated(data);
      setDirty(false);
      setEditingProjectId(null);
      setStatusMessage('Restored default portfolio layout and theme.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSecuritySettings = async (patch: Partial<SecuritySettings>) => {
    try {
      const res = await fetch('/api/admin/security', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setSecurityOverview(await res.json());
        setStatusMessage('Security policy updated.');
      }
    } catch {
      setErrorMessage('Unable to update security policy.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus('');
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(pwForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwStatus(`Error: ${data.error || 'Could not update credentials'}`);
        return;
      }
      setPwStatus('Admin credentials updated successfully.');
      setPwForm((p) => ({ ...p, currentPassword: '', newPassword: '' }));
    } catch {
      setPwStatus('Error: Network failure updating credentials.');
    }
  };

  const handleDeleteMedia = async (filename: string) => {
    setDeletingMedia(filename);
    setMediaError('');
    try {
      const res = await fetch(`/api/admin/media/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setMediaFiles((prev) => prev.filter((f) => f.filename !== filename));
      } else {
        let errMsg = 'Failed to delete media file.';
        try {
          const data = await res.json();
          if (typeof data?.error === 'string') errMsg = data.error;
        } catch {
          // keep default message
        }
        setMediaError(errMsg);
      }
    } catch {
      setMediaError('Network error while deleting media file.');
    } finally {
      setDeletingMedia(null);
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(''), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof Palette }[] = [
    { id: 'site', label: 'Site Title & Favicon', icon: Globe },
    { id: 'theme', label: 'Theme & Background', icon: Palette },
    { id: 'cursor', label: 'Cursor Pointer', icon: MousePointer2 },
    { id: 'entry', label: 'Entry Gate', icon: Sparkles },
    { id: 'hero', label: 'Hero & Resume', icon: Layers },
    { id: 'about', label: 'About (Who I Am)', icon: User },
    { id: 'capabilities', label: 'Capabilities', icon: Briefcase },
    { id: 'work', label: 'Selected Work', icon: FolderOpen },
    { id: 'brands', label: 'Brands', icon: Building2 },
    { id: 'testimonials', label: 'Kind Words', icon: MessageSquareQuote },
    { id: 'contact', label: 'Contact & VCF', icon: Mail },
    { id: 'media', label: 'Media Library', icon: FolderOpen },
    { id: 'security', label: 'Security & Bots', icon: Shield },
  ];

  const editingProject = editingProjectId
    ? draft.selectedWork.projects.find((p) => p.id === editingProjectId) || null
    : null;

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      {/* Admin Top Header */}
      <header className="sticky top-0 z-30 h-16 border-b border-zinc-800 bg-[#0B0B0F]/95 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-wordmark text-xs sm:text-sm font-bold uppercase tracking-[0.12em] text-white whitespace-nowrap">
            DIVAS CMS
          </span>
          <span className="hidden sm:inline text-xs text-zinc-500">·</span>
          <span className="hidden sm:inline text-xs text-zinc-400 truncate">
            Signed in as {username}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dirty && (
            <span className="hidden md:inline text-xs text-amber-400 font-medium mr-1">
              Unsaved changes
            </span>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-md bg-[#7B61FF] hover:bg-[#694DF2] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : 'Save & Publish'}</span>
          </button>

          <button
            type="button"
            onClick={onPreviewPublic}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-md border border-zinc-700 hover:border-zinc-500 text-xs font-medium text-zinc-200 cursor-pointer whitespace-nowrap transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">View Public Site</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md border border-zinc-800 hover:border-red-500/40 hover:text-red-300 text-xs font-medium text-zinc-400 cursor-pointer whitespace-nowrap transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1520px] w-full mx-auto">
        {/* Sidebar Navigation */}
        <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-800 bg-[#0A0A0E] p-3 sm:p-4">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'work') setEditingProjectId(null);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-violet-600/20 text-violet-200 border border-violet-500/35'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block mt-8 pt-6 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-zinc-800 text-xs text-zinc-400 hover:text-white hover:border-zinc-700 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Factory Defaults</span>
            </button>
          </div>
        </aside>

        {/* Active CMS Editor Pane */}
        <main className="flex-1 min-w-0 p-4 sm:p-8 lg:p-10 space-y-6">
          {(statusMessage || errorMessage) && (
            <div
              className={`px-4 py-3 rounded-md border text-xs font-medium flex items-center justify-between gap-3 ${
                errorMessage
                  ? 'bg-red-950/40 border-red-500/40 text-red-200'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              }`}
            >
              <span>{errorMessage || statusMessage}</span>
              <button
                type="button"
                onClick={() => {
                  setStatusMessage('');
                  setErrorMessage('');
                }}
                className="text-xs opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 0: SITE IDENTITY, TITLE, FAVICON & SEO */}
          {activeTab === 'site' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Website Title, Favicon & Metadata</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Customize how your portfolio appears in browser tabs, bookmarks, mobile home screens, search engines, and link previews.
                </p>
              </div>

              {/* Live Browser Tab Preview */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-3">
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  Browser Tab Preview
                </p>
                <div className="rounded-md bg-zinc-950 border border-zinc-800 pt-2.5 px-3 pb-0 overflow-hidden">
                  <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-t-md bg-[#17171E] border-t border-x border-zinc-800 max-w-full sm:max-w-xs">
                    {draft.siteMeta.faviconUrl ? (
                      <img
                        src={getSafeHref(draft.siteMeta.faviconUrl)}
                        alt="Favicon preview"
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-xs object-contain shrink-0"
                      />
                    ) : (
                      <Globe className="w-4 h-4 text-violet-400 shrink-0" />
                    )}
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      {draft.siteMeta.siteTitle || 'Untitled Website'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Website Title & SEO Details */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <h3 className="text-sm font-semibold text-white">1. Title, Description & Author</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Website Title (Browser Tab &amp; Search Title)
                    </label>
                    <input
                      type="text"
                      value={draft.siteMeta.siteTitle}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          siteMeta: { ...p.siteMeta, siteTitle: e.target.value },
                        }))
                      }
                      placeholder="Divas Rayamajhi — Visual Designer"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Author Name
                    </label>
                    <input
                      type="text"
                      value={draft.siteMeta.author}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          siteMeta: { ...p.siteMeta, author: e.target.value },
                        }))
                      }
                      placeholder="Divas Rayamajhi"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Meta Description (SEO &amp; Link Preview Subtitle)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.siteMeta.metaDescription}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        siteMeta: { ...p.siteMeta, metaDescription: e.target.value },
                      }))
                    }
                    placeholder="Short summary of your portfolio for Google search and social shares..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Meta Keywords (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={draft.siteMeta.metaKeywords}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          siteMeta: { ...p.siteMeta, metaKeywords: e.target.value },
                        }))
                      }
                      placeholder="Visual Designer, Motion Design, Brand Identity"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Canonical Website URL (optional)
                    </label>
                    <input
                      type="url"
                      value={draft.siteMeta.canonicalUrl}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          siteMeta: { ...p.siteMeta, canonicalUrl: e.target.value },
                        }))
                      }
                      placeholder="https://divasrayamajhi.com"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              </div>

              {/* Icons, Social Share Image & Theme Color */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <h3 className="text-sm font-semibold text-white">
                  2. Favicon, Mobile Icon, Social Preview &amp; Browser Color
                </h3>

                <MediaUploadField
                  label="Website Favicon (Browser Tab Icon)"
                  value={draft.siteMeta.faviconUrl}
                  onChange={(url) =>
                    mutateDraft((p) => ({
                      ...p,
                      siteMeta: { ...p.siteMeta, faviconUrl: url },
                    }))
                  }
                  authToken={authToken}
                  accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/webp,image/jpeg,image/gif,.ico"
                  hint="Recommended square 32×32 or 64×64 PNG or ICO"
                />

                <MediaUploadField
                  label="Apple Touch Icon (iOS / Mobile Bookmark Icon — optional)"
                  value={draft.siteMeta.appleTouchIconUrl}
                  onChange={(url) =>
                    mutateDraft((p) => ({
                      ...p,
                      siteMeta: { ...p.siteMeta, appleTouchIconUrl: url },
                    }))
                  }
                  authToken={authToken}
                  accept="image/png,image/webp,image/jpeg"
                  hint="Recommended 180×180 PNG (falls back to Favicon if empty)"
                />

                <MediaUploadField
                  label="Social Share / Open Graph Image (WhatsApp, LinkedIn, X)"
                  value={draft.siteMeta.ogImageUrl}
                  onChange={(url) =>
                    mutateDraft((p) => ({
                      ...p,
                      siteMeta: { ...p.siteMeta, ogImageUrl: url },
                    }))
                  }
                  authToken={authToken}
                  accept="image/jpeg,image/png,image/webp"
                  hint="Recommended 1200×630 JPG or PNG"
                />

                <div className="max-w-xs pt-2">
                  <ColorControl
                    label="Mobile Browser Theme Color"
                    value={draft.siteMeta.themeColor}
                    onChange={(v) =>
                      mutateDraft((p) => ({
                        ...p,
                        siteMeta: { ...p.siteMeta, themeColor: v },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: THEME & GLOBAL PUBLIC WEBSITE BACKGROUND */}
          {activeTab === 'theme' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Theme, Colors & Site Background</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Configure global public website background (solid, gradient, texture with repeat/no-repeat, or uploaded image) plus buttons, cards, and accent colors.
                </p>
              </div>

              {/* Entire Public Website Background Editor */}
              <BackgroundControls
                title="Entire Public Website Background"
                description="Default background across the whole public portfolio (supports textures with repeat/no-repeat, custom images, and overlays)"
                value={draft.theme.siteBackground}
                onChange={(nextBg) =>
                  mutateDraft((p) => ({
                    ...p,
                    theme: {
                      ...p.theme,
                      backgroundColor: nextBg.color || p.theme.backgroundColor,
                      siteBackground: nextBg,
                    },
                  }))
                }
                authToken={authToken}
                allowInherit={false}
                defaultOpen
              />

              {/* Quick Theme Presets */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-3">
                <p className="text-xs font-semibold text-zinc-300">Quick Palette Presets</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        mutateDraft((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            ...preset.patch,
                            siteBackground: {
                              ...prev.theme.siteBackground,
                              color: preset.patch.backgroundColor || prev.theme.siteBackground.color,
                            },
                          },
                        }))
                      }
                      className="flex items-center gap-3 p-3 rounded-md border border-zinc-800 hover:border-zinc-600 bg-zinc-950 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex -space-x-1 shrink-0">
                        <span
                          className="w-5 h-5 rounded-full border border-zinc-700"
                          style={{ backgroundColor: preset.patch.backgroundColor }}
                        />
                        <span
                          className="w-5 h-5 rounded-full border border-zinc-700"
                          style={{ backgroundColor: preset.patch.buttonBgColor }}
                        />
                      </div>
                      <span className="text-xs font-medium text-zinc-200 truncate">
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Individual Color Controls */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                <ColorControl
                  label="Base Canvas Color"
                  value={draft.theme.backgroundColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({
                      ...p,
                      theme: {
                        ...p.theme,
                        backgroundColor: v,
                        siteBackground: { ...p.theme.siteBackground, color: v },
                      },
                    }))
                  }
                />
                <ColorControl
                  label="Card / Surface Background"
                  value={draft.theme.surfaceColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, surfaceColor: v } }))
                  }
                />
                <ColorControl
                  label="Hairline Border Color"
                  value={draft.theme.borderColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, borderColor: v } }))
                  }
                />
                <ColorControl
                  label="Primary Button Background"
                  value={draft.theme.buttonBgColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, buttonBgColor: v } }))
                  }
                />
                <ColorControl
                  label="Primary Button Hover"
                  value={draft.theme.buttonHoverColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, buttonHoverColor: v } }))
                  }
                />
                <ColorControl
                  label="Primary Button Text"
                  value={draft.theme.buttonTextColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, buttonTextColor: v } }))
                  }
                />
                <ColorControl
                  label="Kicker & Accent Color"
                  value={draft.theme.accentColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, accentColor: v } }))
                  }
                />
                <ColorControl
                  label="Primary Headline Text"
                  value={draft.theme.textPrimaryColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, textPrimaryColor: v } }))
                  }
                />
                <ColorControl
                  label="Body / Muted Text"
                  value={draft.theme.textSecondaryColor}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, textSecondaryColor: v } }))
                  }
                />
                <ColorControl
                  label="Hero Halo Ring (Warm Start)"
                  value={draft.theme.haloColorStart}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, haloColorStart: v } }))
                  }
                />
                <ColorControl
                  label="Hero Halo Ring (Mid Violet)"
                  value={draft.theme.haloColorMid}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, haloColorMid: v } }))
                  }
                />
                <ColorControl
                  label="Hero Halo Ring (Cool End)"
                  value={draft.theme.haloColorEnd}
                  onChange={(v) =>
                    mutateDraft((p) => ({ ...p, theme: { ...p.theme, haloColorEnd: v } }))
                  }
                />
              </div>

              {/* Global Default Font Pairing */}
              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-2">
                    Default Body Font
                  </label>
                  <select
                    value={draft.theme.bodyFont}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        theme: {
                          ...p.theme,
                          bodyFont: e.target.value as FontFamilyOption,
                        },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2.5 text-sm text-white"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans (Clean Modern Sans)</option>
                    <option value="Syne">Syne (Avant-Garde Sans)</option>
                    <option value="Playfair Display">Playfair Display (Editorial Serif)</option>
                    <option value="JetBrains Mono">JetBrains Mono (Technical Mono)</option>
                  </select>
                </div>

                <div
                  className="p-5 rounded-md border flex flex-wrap items-center justify-between gap-4"
                  style={{
                    backgroundColor: draft.theme.backgroundColor,
                    borderColor: draft.theme.borderColor,
                  }}
                >
                  <div>
                    <p
                      className="font-mono-kicker text-[10px] uppercase"
                      style={{ color: draft.theme.accentColor }}
                    >
                      LIVE PREVIEW
                    </p>
                    <p
                      className="text-lg font-bold mt-1"
                      style={{ color: draft.theme.textPrimaryColor }}
                    >
                      Button & Surface Contrast
                    </p>
                  </div>
                  <span
                    className="px-5 py-2.5 rounded-sm text-xs font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: draft.theme.buttonBgColor,
                      color: draft.theme.buttonTextColor,
                    }}
                  >
                    Sample CTA
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CUSTOM CURSOR STUDIO */}
          {activeTab === 'cursor' && (
            <CursorControls
              value={draft.theme.cursor}
              onChange={(nextCursor) =>
                mutateDraft((p) => ({
                  ...p,
                  theme: { ...p.theme, cursor: nextCursor },
                }))
              }
            />
          )}

          {/* TAB 3: ENTRY GATE */}
          {activeTab === 'entry' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Entry Gate (Locked Parallax Intro)</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Only this section is visible until the visitor clicks Enter — then the rest of the website reveals and glides in smoothly.
                </p>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.entryGate.enabled}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        entryGate: { ...p.entryGate, enabled: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-violet-600"
                  />
                  <span className="text-sm font-medium text-white">
                    Require Clicking “Enter” Before Showing the Rest of the Website
                  </span>
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Center Name — Line 1
                    </label>
                    <input
                      type="text"
                      value={draft.entryGate.nameLine1}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          entryGate: { ...p.entryGate, nameLine1: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Center Name — Line 2
                    </label>
                    <input
                      type="text"
                      value={draft.entryGate.nameLine2}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          entryGate: { ...p.entryGate, nameLine2: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Left Side Text
                    </label>
                    <input
                      type="text"
                      value={draft.entryGate.leftRoleText}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          entryGate: { ...p.entryGate, leftRoleText: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Right Side Text
                    </label>
                    <input
                      type="text"
                      value={draft.entryGate.rightLocationText}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          entryGate: { ...p.entryGate, rightLocationText: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Enter Button Text
                    </label>
                    <input
                      type="text"
                      value={draft.entryGate.enterButtonText}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          entryGate: { ...p.entryGate, enterButtonText: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              <TextStyleControls
                title="Entry Name Typography, Bouncy Hover, 5s Idle Wave & Image-as-Text"
                sampleText={`${draft.entryGate.nameLine1} ${draft.entryGate.nameLine2}`}
                sampleLines={[draft.entryGate.nameLine1, draft.entryGate.nameLine2]}
                value={draft.entryGate.nameStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    entryGate: { ...p.entryGate, nameStyle: next },
                  }))
                }
                authToken={authToken}
                allowInteractive
                defaultOpen
              />

              <TextStyleControls
                title="Left & Right Side Labels Typography & Spacing"
                sampleText={draft.entryGate.leftRoleText}
                value={draft.entryGate.sideTextStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    entryGate: { ...p.entryGate, sideTextStyle: next },
                  }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Entry Gate Section Background"
                value={draft.entryGate.background}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    entryGate: { ...p.entryGate, background: next },
                  }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 4: HERO & RESUME */}
          {activeTab === 'hero' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Hero Section & Resume</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  The main opening hero section revealed immediately after clicking Enter.
                </p>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Top Kicker</label>
                    <input
                      type="text"
                      value={draft.hero.kicker}
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, hero: { ...p.hero, kicker: e.target.value } }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Name Line 1</label>
                    <input
                      type="text"
                      value={draft.hero.nameLine1}
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, hero: { ...p.hero, nameLine1: e.target.value } }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Name Line 2</label>
                    <input
                      type="text"
                      value={draft.hero.nameLine2}
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, hero: { ...p.hero, nameLine2: e.target.value } }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Hero Bio Statement</label>
                  <textarea
                    rows={3}
                    value={draft.hero.bio}
                    onChange={(e) =>
                      mutateDraft((p) => ({ ...p, hero: { ...p.hero, bio: e.target.value } }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Primary Button Label
                    </label>
                    <input
                      type="text"
                      value={draft.hero.resumeButtonText}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          hero: { ...p.hero, resumeButtonText: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Secondary Button Label
                    </label>
                    <input
                      type="text"
                      value={draft.hero.connectButtonText}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          hero: { ...p.hero, connectButtonText: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <MediaUploadField
                  label="Resume File (PDF or Link)"
                  value={draft.hero.resumeUrl}
                  onChange={(url) =>
                    mutateDraft((p) => ({ ...p, hero: { ...p.hero, resumeUrl: url } }))
                  }
                  authToken={authToken}
                  accept="application/pdf,image/jpeg,image/png"
                  previewKind="document"
                  hint="PDF opens in a new tab when clicking View Resume"
                />

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Resume Modal Summary Text (shown if no PDF uploaded)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.hero.resumeSummary}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        hero: { ...p.hero, resumeSummary: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="pt-4 border-t border-zinc-800 space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-zinc-300">Right Hero Visual:</span>
                    <div className="inline-flex p-0.5 rounded bg-zinc-950 border border-zinc-800">
                      {(['halo', 'image'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            mutateDraft((p) => ({ ...p, hero: { ...p.hero, visualMode: mode } }))
                          }
                          className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                            draft.hero.visualMode === mode
                              ? 'bg-violet-600 text-white'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {mode === 'halo' ? 'Luminous Halo Ring' : 'Uploaded Image / JSON'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draft.hero.visualMode === 'image' && (
                    <MediaUploadField
                      label="Custom Hero Visual (Image or Lottie JSON)"
                      value={draft.hero.customVisualUrl}
                      onChange={(url) =>
                        mutateDraft((p) => ({
                          ...p,
                          hero: { ...p.hero, customVisualUrl: url },
                        }))
                      }
                      authToken={authToken}
                      accept="image/jpeg,image/png,image/webp,image/gif,application/json,.json"
                      hint="Supports JPG, PNG, WebP, GIF, or Lottie .json animation"
                    />
                  )}
                </div>
              </div>

              <TextStyleControls
                title="Hero Name Font, Spacing & Image-as-Text"
                sampleText={`${draft.hero.nameLine1} ${draft.hero.nameLine2}`}
                sampleLines={[draft.hero.nameLine1, draft.hero.nameLine2]}
                value={draft.hero.nameStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, hero: { ...p.hero, nameStyle: next } }))
                }
                authToken={authToken}
              />

              <TextStyleControls
                title="Hero Bio Font & Spacing Style"
                sampleText="Visual stories crafted to be remembered"
                value={draft.hero.bioStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, hero: { ...p.hero, bioStyle: next } }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Hero Section Background"
                value={draft.hero.background}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, hero: { ...p.hero, background: next } }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 5: ABOUT */}
          {activeTab === 'about' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">About Section (Who I Am)</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Upload your portrait photo, edit bio copy, and customize this section’s typography and background.
                </p>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kicker</label>
                    <input
                      type="text"
                      value={draft.about.kicker}
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, about: { ...p.about, kicker: e.target.value } }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 1</label>
                    <input
                      type="text"
                      value={draft.about.headingLine1}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          about: { ...p.about, headingLine1: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 2</label>
                    <input
                      type="text"
                      value={draft.about.headingLine2}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          about: { ...p.about, headingLine2: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <MediaUploadField
                  label="Portrait Photo"
                  value={draft.about.portraitUrl}
                  onChange={(url) =>
                    mutateDraft((p) => ({ ...p, about: { ...p.about, portraitUrl: url } }))
                  }
                  authToken={authToken}
                  hint="Rendered in crisp high-contrast monochrome"
                />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">Bio Paragraphs</label>
                    <button
                      type="button"
                      onClick={() =>
                        mutateDraft((p) => ({
                          ...p,
                          about: { ...p.about, paragraphs: [...p.about.paragraphs, ''] },
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Paragraph
                    </button>
                  </div>

                  {draft.about.paragraphs.map((para, idx) => (
                    <div key={idx} className="flex gap-2">
                      <textarea
                        rows={3}
                        value={para}
                        onChange={(e) => {
                          const next = [...draft.about.paragraphs];
                          next[idx] = e.target.value;
                          mutateDraft((p) => ({
                            ...p,
                            about: { ...p.about, paragraphs: next },
                          }));
                        }}
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                      />
                      {draft.about.paragraphs.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((p) => ({
                              ...p,
                              about: {
                                ...p.about,
                                paragraphs: p.about.paragraphs.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          aria-label="Remove paragraph"
                          className="p-2 h-fit rounded border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <TextStyleControls
                title="About Heading Font, Spacing & Hover/Wave Style"
                sampleText={`${draft.about.headingLine1} ${draft.about.headingLine2}`}
                value={draft.about.headingStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, about: { ...p.about, headingStyle: next } }))
                }
                authToken={authToken}
              />

              <TextStyleControls
                title="About Body Copy Font & Spacing"
                sampleText="Based at Kiff Advertising Co. in Bharatpur"
                value={draft.about.bodyStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, about: { ...p.about, bodyStyle: next } }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="About Section Background"
                value={draft.about.background}
                onChange={(next) =>
                  mutateDraft((p) => ({ ...p, about: { ...p.about, background: next } }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 6: CAPABILITIES */}
          {activeTab === 'capabilities' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Capabilities (What I Do)</h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Manage skill categories, heading style, and independent section background.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newGroup: CapabilityGroup = {
                      id: `cap-${Date.now()}`,
                      title: 'NEW DISCIPLINE',
                      items: ['Skill Item'],
                    };
                    mutateDraft((p) => ({
                      ...p,
                      capabilities: {
                        ...p.capabilities,
                        groups: [...p.capabilities.groups, newGroup],
                      },
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Capability Card
                </button>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kicker</label>
                  <input
                    type="text"
                    value={draft.capabilities.kicker}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        capabilities: { ...p.capabilities, kicker: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 1</label>
                  <input
                    type="text"
                    value={draft.capabilities.headingLine1}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        capabilities: { ...p.capabilities, headingLine1: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 2</label>
                  <input
                    type="text"
                    value={draft.capabilities.headingLine2}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        capabilities: { ...p.capabilities, headingLine2: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {draft.capabilities.groups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={group.title}
                        onChange={(e) =>
                          mutateDraft((p) => ({
                            ...p,
                            capabilities: {
                              ...p.capabilities,
                              groups: p.capabilities.groups.map((g) =>
                                g.id === group.id ? { ...g, title: e.target.value } : g
                              ),
                            },
                          }))
                        }
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs font-mono uppercase text-violet-300"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          mutateDraft((p) => ({
                            ...p,
                            capabilities: {
                              ...p.capabilities,
                              groups: p.capabilities.groups.filter((g) => g.id !== group.id),
                            },
                          }))
                        }
                        aria-label="Delete capability card"
                        className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        Bullet items (one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={group.items.join('\n')}
                        onChange={(e) => {
                          const lines = e.target.value.split('\n');
                          mutateDraft((p) => ({
                            ...p,
                            capabilities: {
                              ...p.capabilities,
                              groups: p.capabilities.groups.map((g) =>
                                g.id === group.id ? { ...g, items: lines } : g
                              ),
                            },
                          }));
                        }}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-zinc-200 leading-relaxed"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <TextStyleControls
                title="Capabilities Heading Style"
                sampleText={`${draft.capabilities.headingLine1} ${draft.capabilities.headingLine2}`}
                value={draft.capabilities.headingStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    capabilities: { ...p.capabilities, headingStyle: next },
                  }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Capabilities Section Background"
                value={draft.capabilities.background}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    capabilities: { ...p.capabilities, background: next },
                  }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 7: SELECTED WORK */}
          {activeTab === 'work' &&
            (editingProject ? (
              <ProjectEditor
                project={editingProject}
                authToken={authToken}
                onBack={() => setEditingProjectId(null)}
                onChange={(updated) =>
                  mutateDraft((p) => ({
                    ...p,
                    selectedWork: {
                      ...p.selectedWork,
                      projects: p.selectedWork.projects.map((proj) =>
                        proj.id === updated.id ? updated : proj
                      ),
                    },
                  }))
                }
              />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-white">Selected Work & Project Showcases</h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      Click “Edit Project Content” on any card to upload images, reels, videos, and narrative blocks inside that work.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const id = `proj-${Date.now()}`;
                      const newProj: WorkProject = {
                        id,
                        slug: `new-project-${Date.now().toString().slice(-4)}`,
                        title: 'New Selected Work',
                        category: 'MOTION · BRANDING',
                        shortDescription: 'Concise summary of the brief, creative craft, and outcome.',
                        exploreLabel: 'Explore More.',
                        client: 'Client Name',
                        year: '2026',
                        role: 'Visual Designer',
                        coverMode: 'brand_card',
                        coverImageUrl: '',
                        coverBgColor: '#181820',
                        coverTextColor: '#FFFFFF',
                        coverWordmark: 'NEW WORK',
                        coverSubmark: 'CASE STUDY',
                        showNoticeBanner: false,
                        noticeTitle: 'MEDIA NOTE',
                        noticeText: '',
                        noticeColor: '#22C55E',
                        detailHeadline: 'NEW SELECTED WORK',
                        detailIntro: 'Detailed introduction for this project showcase.',
                        blocks: [
                          {
                            id: `blk-${Date.now()}`,
                            type: 'hero_banner',
                            heading: 'Featured Visual',
                            body: '',
                            items: [
                              {
                                id: `item-${Date.now()}`,
                                kind: 'image',
                                url: '',
                                caption: '',
                              },
                            ],
                          },
                        ],
                      };
                      mutateDraft((p) => ({
                        ...p,
                        selectedWork: {
                          ...p.selectedWork,
                          projects: [...p.selectedWork.projects, newProj],
                        },
                      }));
                      setEditingProjectId(id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Project
                  </button>
                </div>

                <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kicker</label>
                    <input
                      type="text"
                      value={draft.selectedWork.kicker}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          selectedWork: { ...p.selectedWork, kicker: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 1</label>
                    <input
                      type="text"
                      value={draft.selectedWork.headingLine1}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          selectedWork: { ...p.selectedWork, headingLine1: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 2</label>
                    <input
                      type="text"
                      value={draft.selectedWork.headingLine2}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          selectedWork: { ...p.selectedWork, headingLine2: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {draft.selectedWork.projects.map((proj, idx) => (
                    <div
                      key={proj.id}
                      className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        {proj.coverMode === 'image' && proj.coverImageUrl ? (
                          <img
                            src={getSafeHref(proj.coverImageUrl)}
                            alt={proj.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded object-cover border border-zinc-800 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-16 h-16 rounded border border-zinc-800 flex items-center justify-center text-[10px] font-bold text-center px-1 shrink-0"
                            style={{
                              backgroundColor: proj.coverBgColor,
                              color: proj.coverTextColor,
                            }}
                          >
                            {proj.coverWordmark.slice(0, 10)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-violet-400 uppercase">
                            {proj.category} · {proj.blocks.length} content block(s)
                          </p>
                          <h3 className="text-sm font-bold text-white truncate">{proj.title}</h3>
                          <p className="text-xs text-zinc-400 truncate max-w-md">
                            {proj.shortDescription}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...draft.selectedWork.projects];
                            const [moved] = next.splice(idx, 1);
                            next.splice(idx - 1, 0, moved);
                            mutateDraft((p) => ({
                              ...p,
                              selectedWork: { ...p.selectedWork, projects: next },
                            }));
                          }}
                          aria-label="Move project up"
                          className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.selectedWork.projects.length - 1}
                          onClick={() => {
                            const next = [...draft.selectedWork.projects];
                            const [moved] = next.splice(idx, 1);
                            next.splice(idx + 1, 0, moved);
                            mutateDraft((p) => ({
                              ...p,
                              selectedWork: { ...p.selectedWork, projects: next },
                            }));
                          }}
                          aria-label="Move project down"
                          className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingProjectId(proj.id)}
                          className="px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          Edit Project Content
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((p) => ({
                              ...p,
                              selectedWork: {
                                ...p.selectedWork,
                                projects: p.selectedWork.projects.filter((item) => item.id !== proj.id),
                              },
                            }))
                          }
                          aria-label="Delete project"
                          className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <TextStyleControls
                  title="Selected Work Heading Style"
                  sampleText={`${draft.selectedWork.headingLine1} ${draft.selectedWork.headingLine2}`}
                  value={draft.selectedWork.headingStyle}
                  onChange={(next) =>
                    mutateDraft((p) => ({
                      ...p,
                      selectedWork: { ...p.selectedWork, headingStyle: next },
                    }))
                  }
                  authToken={authToken}
                />

                <BackgroundControls
                  title="Selected Work Section Background"
                  value={draft.selectedWork.background}
                  onChange={(next) =>
                    mutateDraft((p) => ({
                      ...p,
                      selectedWork: { ...p.selectedWork, background: next },
                    }))
                  }
                  authToken={authToken}
                />
              </div>
            ))}

          {/* TAB 8: BRANDS */}
          {activeTab === 'brands' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Brands I’ve Worked With</h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Upload transparent PNG/WebP brand logos or configure clean typographic marks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextItem: BrandItem = {
                      id: `br-${Date.now()}`,
                      name: 'New Brand',
                      logoUrl: '',
                      displayText: 'NEW BRAND',
                      accentColor: '#FFFFFF',
                    };
                    mutateDraft((p) => ({
                      ...p,
                      brands: { ...p.brands, items: [...p.brands.items, nextItem] },
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Brand
                </button>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kicker</label>
                  <input
                    type="text"
                    value={draft.brands.kicker}
                    onChange={(e) =>
                      mutateDraft((p) => ({ ...p, brands: { ...p.brands, kicker: e.target.value } }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 1</label>
                  <input
                    type="text"
                    value={draft.brands.headingLine1}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        brands: { ...p.brands, headingLine1: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 2</label>
                  <input
                    type="text"
                    value={draft.brands.headingLine2}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        brands: { ...p.brands, headingLine2: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {draft.brands.items.map((brand) => (
                  <div
                    key={brand.id}
                    className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={brand.name}
                        onChange={(e) =>
                          mutateDraft((p) => ({
                            ...p,
                            brands: {
                              ...p.brands,
                              items: p.brands.items.map((b) =>
                                b.id === brand.id ? { ...b, name: e.target.value } : b
                              ),
                            },
                          }))
                        }
                        placeholder="Brand Name"
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          mutateDraft((p) => ({
                            ...p,
                            brands: {
                              ...p.brands,
                              items: p.brands.items.filter((b) => b.id !== brand.id),
                            },
                          }))
                        }
                        aria-label="Remove brand"
                        className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Fallback Text Mark
                        </label>
                        <input
                          type="text"
                          value={brand.displayText}
                          onChange={(e) =>
                            mutateDraft((p) => ({
                              ...p,
                              brands: {
                                ...p.brands,
                                items: p.brands.items.map((b) =>
                                  b.id === brand.id ? { ...b, displayText: e.target.value } : b
                                ),
                              },
                            }))
                          }
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <ColorControl
                        label="Text Mark Color"
                        value={brand.accentColor}
                        onChange={(v) =>
                          mutateDraft((p) => ({
                            ...p,
                            brands: {
                              ...p.brands,
                              items: p.brands.items.map((b) =>
                                b.id === brand.id ? { ...b, accentColor: v } : b
                              ),
                            },
                          }))
                        }
                      />
                    </div>

                    <MediaUploadField
                      label="Logo Image (optional — overrides text mark)"
                      value={brand.logoUrl}
                      onChange={(url) =>
                        mutateDraft((p) => ({
                          ...p,
                          brands: {
                            ...p.brands,
                            items: p.brands.items.map((b) =>
                              b.id === brand.id ? { ...b, logoUrl: url } : b
                            ),
                          },
                        }))
                      }
                      authToken={authToken}
                    />
                  </div>
                ))}
              </div>

              <TextStyleControls
                title="Brands Heading Style"
                sampleText={`${draft.brands.headingLine1} ${draft.brands.headingLine2}`}
                value={draft.brands.headingStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    brands: { ...p.brands, headingStyle: next },
                  }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Brands Section Background"
                value={draft.brands.background}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    brands: { ...p.brands, background: next },
                  }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 9: KIND WORDS (TESTIMONIALS) */}
          {activeTab === 'testimonials' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Kind Words (Testimonials)</h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Add, edit, or upload avatars for client and collaborator quotes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextItem: TestimonialItem = {
                      id: `test-${Date.now()}`,
                      name: 'Client Name',
                      company: 'Role, Company',
                      quote: 'Share a concrete outcome or compliment about working together.',
                      avatarUrl: '',
                    };
                    mutateDraft((p) => ({
                      ...p,
                      testimonials: {
                        ...p.testimonials,
                        items: [...p.testimonials.items, nextItem],
                      },
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Testimonial
                </button>
              </div>

              <div className="space-y-4">
                {draft.testimonials.items.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                        <input
                          type="text"
                          value={t.name}
                          onChange={(e) =>
                            mutateDraft((p) => ({
                              ...p,
                              testimonials: {
                                ...p.testimonials,
                                items: p.testimonials.items.map((item) =>
                                  item.id === t.id ? { ...item, name: e.target.value } : item
                                ),
                              },
                            }))
                          }
                          placeholder="Person Name"
                          className="bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                        />
                        <input
                          type="text"
                          value={t.company}
                          onChange={(e) =>
                            mutateDraft((p) => ({
                              ...p,
                              testimonials: {
                                ...p.testimonials,
                                items: p.testimonials.items.map((item) =>
                                  item.id === t.id ? { ...item, company: e.target.value } : item
                                ),
                              },
                            }))
                          }
                          placeholder="Role / Company"
                          className="bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          mutateDraft((p) => ({
                            ...p,
                            testimonials: {
                              ...p.testimonials,
                              items: p.testimonials.items.filter((item) => item.id !== t.id),
                            },
                          }))
                        }
                        aria-label="Delete testimonial"
                        className="p-2 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      value={t.quote}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          testimonials: {
                            ...p.testimonials,
                            items: p.testimonials.items.map((item) =>
                              item.id === t.id ? { ...item, quote: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />

                    <MediaUploadField
                      label="Avatar Photo (optional)"
                      value={t.avatarUrl}
                      onChange={(url) =>
                        mutateDraft((p) => ({
                          ...p,
                          testimonials: {
                            ...p.testimonials,
                            items: p.testimonials.items.map((item) =>
                              item.id === t.id ? { ...item, avatarUrl: url } : item
                            ),
                          },
                        }))
                      }
                      authToken={authToken}
                    />
                  </div>
                ))}
              </div>

              <TextStyleControls
                title="Kind Words Heading Style"
                sampleText={`${draft.testimonials.headingLine1} ${draft.testimonials.headingLine2}`}
                value={draft.testimonials.headingStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    testimonials: { ...p.testimonials, headingStyle: next },
                  }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Kind Words Section Background"
                value={draft.testimonials.background}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    testimonials: { ...p.testimonials, background: next },
                  }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 10: CONTACT & VCF */}
          {activeTab === 'contact' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Contact (Say Hello) & VCF Card</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Configure your WhatsApp link, call-to-action copy, footer, downloadable vCard, and section styling.
                </p>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kicker</label>
                    <input
                      type="text"
                      value={draft.contact.kicker}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, kicker: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 1</label>
                    <input
                      type="text"
                      value={draft.contact.headingLine1}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, headingLine1: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Heading Line 2</label>
                    <input
                      type="text"
                      value={draft.contact.headingLine2}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, headingLine2: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Subtitle</label>
                  <textarea
                    rows={2}
                    value={draft.contact.subtitle}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        contact: { ...p.contact, subtitle: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      WhatsApp Button Label
                    </label>
                    <input
                      type="text"
                      value={draft.contact.whatsappLabel}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, whatsappLabel: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      WhatsApp URL (https://wa.me/...)
                    </label>
                    <input
                      type="url"
                      value={draft.contact.whatsappUrl}
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          contact: { ...p.contact, whatsappUrl: e.target.value },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-zinc-800 space-y-4">
                  <h3 className="text-sm font-semibold text-white">Downloadable vCard (.vcf) Details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        ['fullName', 'Full Name'],
                        ['title', 'Title / Role'],
                        ['organization', 'Studio / Organization'],
                        ['phone', 'Phone Number'],
                        ['email', 'Email Address'],
                        ['city', 'City / Region'],
                        ['country', 'Country'],
                        ['website', 'Website URL'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                          {label}
                        </label>
                        <input
                          type="text"
                          value={draft.contact.vcard[field]}
                          onChange={(e) =>
                            mutateDraft((p) => ({
                              ...p,
                              contact: {
                                ...p.contact,
                                vcard: { ...p.contact.vcard, [field]: e.target.value },
                              },
                            }))
                          }
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Footer Note</label>
                  <input
                    type="text"
                    value={draft.contact.footerNote}
                    onChange={(e) =>
                      mutateDraft((p) => ({
                        ...p,
                        contact: { ...p.contact, footerNote: e.target.value },
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <TextStyleControls
                title="Say Hello Heading Style"
                sampleText={`${draft.contact.headingLine1} ${draft.contact.headingLine2}`}
                value={draft.contact.headingStyle}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    contact: { ...p.contact, headingStyle: next },
                  }))
                }
                authToken={authToken}
              />

              <BackgroundControls
                title="Contact Section Background"
                value={draft.contact.background}
                onChange={(next) =>
                  mutateDraft((p) => ({
                    ...p,
                    contact: { ...p.contact, background: next },
                  }))
                }
                authToken={authToken}
              />
            </div>
          )}

          {/* TAB 11: MEDIA LIBRARY */}
          {activeTab === 'media' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Uploaded Media Library</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Upload images, background textures, showcase videos, or PDF resumes directly to Cloudflare R2 and copy their URLs anywhere. Legacy KV media remains accessible automatically.
                </p>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5">
                <MediaUploadField
                  label="Quick Upload New File"
                  value=""
                  onChange={() => fetchMediaLibrary()}
                  authToken={authToken}
                  accept="image/jpeg,image/png,image/webp,image/gif,image/x-icon,.ico,video/mp4,video/webm,application/pdf,application/json,.json"
                  hint="Max 250MB · JPG, PNG, WebP, GIF, ICO, MP4, WebM, PDF, JSON"
                />
              </div>

              {mediaError && (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-red-950/40 border border-red-500/40 text-xs text-red-200"
                >
                  {mediaError}
                </div>
              )}

              {mediaLoading ? (
                <div className="py-12 flex justify-center text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : mediaFiles.length === 0 ? (
                <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-10 text-center text-sm text-zinc-400">
                  No custom files uploaded yet. Upload your first photo, texture, reel video, or resume PDF above.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {mediaFiles.map((file) => {
                      const formattedSize =
                        file.size >= 1024 * 1024
                          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
                          : `${(file.size / 1024).toFixed(1)} KB`;
                      const storageLabel =
                        file.storage === 'r2'
                          ? 'R2'
                          : file.storage === 'kv'
                            ? 'KV Legacy'
                            : file.storage === 'local'
                              ? 'Local'
                              : '';

                      return (
                        <div
                          key={file.filename}
                          className="rounded-lg border border-zinc-800 bg-[#0E0E12] overflow-hidden flex flex-col"
                        >
                          <div className="h-40 bg-zinc-950 flex items-center justify-center overflow-hidden">
                            {file.kind === 'video' ? (
                              <video
                                src={file.url}
                                controls
                                muted
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            ) : file.kind === 'document' ? (
                              <span className="text-xs font-mono text-violet-300 uppercase">
                                {file.filename.toLowerCase().endsWith('.json')
                                  ? 'JSON Animation'
                                  : 'PDF Document'}
                              </span>
                            ) : (
                              <img
                                src={file.url}
                                alt={file.originalFilename || file.filename}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="p-3.5 space-y-2">
                            <div className="min-w-0">
                              <p
                                className="text-xs font-medium text-zinc-200 truncate"
                                title={file.originalFilename || file.filename}
                              >
                                {file.originalFilename || file.filename}
                              </p>
                              {file.originalFilename && file.originalFilename !== file.filename && (
                                <p
                                  className="text-[10px] font-mono text-zinc-500 truncate mt-0.5"
                                  title={file.filename}
                                >
                                  {file.filename}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                              <span>{formattedSize}</span>
                              <span>
                                {file.kind.toUpperCase()}
                                {storageLabel ? ` · ${storageLabel}` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleCopyUrl(file.url)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
                              >
                                {copiedUrl === file.url ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    Copy URL
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={deletingMedia === file.filename}
                                onClick={() => handleDeleteMedia(file.filename)}
                                aria-label="Delete uploaded file"
                                className="p-1.5 rounded border border-zinc-800 text-zinc-400 hover:text-red-400 disabled:opacity-50 cursor-pointer"
                              >
                                {deletingMedia === file.filename ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {mediaHasMore && mediaNextCursor && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        disabled={mediaLoadingMore}
                        onClick={() => fetchMediaLibrary(mediaNextCursor)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-xs font-medium text-zinc-200 cursor-pointer transition-colors"
                      >
                        {mediaLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{mediaLoadingMore ? 'Loading more...' : 'Load More Media'}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 12: SECURITY & BOT SHIELD */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Security, Bot & Crawler Protection</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Server-side protection for both your public website and admin panel against malicious bots, crawlers, and brute-force logins.
                </p>
              </div>

              {securityLoading || !securityOverview ? (
                <div className="py-12 flex justify-center text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5">
                      <p className="text-xs text-zinc-400">Blocked / Flagged (24h)</p>
                      <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                        {securityOverview.blockedCount24h}
                      </p>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5">
                      <p className="text-xs text-zinc-400">Active Admin Sessions</p>
                      <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                        {securityOverview.activeSessions}
                      </p>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-5">
                      <p className="text-xs text-zinc-400">robots.txt & No-Index</p>
                      <p className="text-sm font-semibold text-emerald-400 mt-2">
                        Admin & API Crawling Blocked
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-white">Active Firewall Rules</h3>
                    {(
                      [
                        [
                          'blockBadBots',
                          'Block Known Malicious Scrapers & Vulnerability Scanners',
                          'Rejects sqlmap, nikto, nmap, Scrapy, GPTBot, CCBot, Bytespider, and aggressive crawlers.',
                        ],
                        [
                          'blockEmptyUserAgentOnApi',
                          'Block Empty / Automated User-Agents on API Writes',
                          'Requires valid browser signatures on POST/PUT/DELETE requests.',
                        ],
                        [
                          'enableHoneypotRoutes',
                          'Enable Scanner Honeypot Trap Routes',
                          'Temporarily bans IPs probing /wp-login.php, /.env, /phpmyadmin, or /xmlrpc.php.',
                        ],
                      ] as const
                    ).map(([key, title, desc]) => (
                      <label
                        key={key}
                        className="flex items-start justify-between gap-4 p-3.5 rounded-md bg-zinc-950 border border-zinc-800 cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-semibold text-white">{title}</p>
                          <p className="text-[11px] text-zinc-400 mt-0.5">{desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={securityOverview.settings[key]}
                          onChange={(e) =>
                            handleUpdateSecuritySettings({ [key]: e.target.checked })
                          }
                          className="w-4 h-4 mt-0.5 accent-violet-600 shrink-0"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-white">Admin Credentials</h3>
                    {securityOverview.envManagedAuth ? (
                      <p className="text-xs text-zinc-400">
                        Admin credentials are locked to environment secrets (
                        <code className="text-violet-300 font-mono">ADMIN_USERNAME</code> /{' '}
                        <code className="text-violet-300 font-mono">ADMIN_PASSWORD</code>). Update them in Settings → Secrets.
                      </p>
                    ) : (
                      <form onSubmit={handlePasswordChange} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Current Password
                          </label>
                          <input
                            type="password"
                            required
                            value={pwForm.currentPassword}
                            onChange={(e) =>
                              setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
                            }
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Username
                          </label>
                          <input
                            type="text"
                            required
                            value={pwForm.newUsername}
                            onChange={(e) =>
                              setPwForm((p) => ({ ...p, newUsername: e.target.value }))
                            }
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                            New Password (min 8 chars)
                          </label>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={pwForm.newPassword}
                            onChange={(e) =>
                              setPwForm((p) => ({ ...p, newPassword: e.target.value }))
                            }
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div className="md:col-span-3 flex items-center justify-between gap-4">
                          <span className="text-xs text-zinc-400">{pwStatus}</span>
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            Update Admin Login
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#0E0E12] p-6 space-y-3">
                    <h3 className="text-sm font-semibold text-white">Recent Server Security Activity</h3>
                    {securityOverview.recentEvents.length === 0 ? (
                      <p className="text-xs text-zinc-500">No security events recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-zinc-400 border-b border-zinc-800">
                            <tr>
                              <th className="py-2 pr-4 font-medium">Time</th>
                              <th className="py-2 pr-4 font-medium">Event</th>
                              <th className="py-2 pr-4 font-medium">Client</th>
                              <th className="py-2 font-medium">Detail</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/70">
                            {securityOverview.recentEvents.slice(0, 20).map((ev) => (
                              <tr key={ev.id}>
                                <td className="py-2.5 pr-4 text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                                  {new Date(ev.timestamp).toLocaleTimeString()}
                                </td>
                                <td className="py-2.5 pr-4 font-medium whitespace-nowrap">
                                  <span
                                    className={
                                      ev.type === 'auth_success'
                                        ? 'text-emerald-400'
                                        : 'text-amber-400'
                                    }
                                  >
                                    {ev.type.replace(/_/g, ' ')}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-4 font-mono text-zinc-400 whitespace-nowrap">
                                  {ev.ip}
                                </td>
                                <td className="py-2.5 text-zinc-300">{ev.detail}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

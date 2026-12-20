import { useRef, useState } from 'react';
import { FileJson, FileText, Film, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { getSafeHref } from '../../utils/themeStyle.ts';

interface MediaUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string, detectedKind?: 'image' | 'video' | 'document') => void;
  authToken: string;
  accept?: string;
  hint?: string;
  previewKind?: 'image' | 'video' | 'document';
}

export function MediaUploadField({
  label,
  value,
  onChange,
  authToken,
  accept = 'image/jpeg,image/png,image/webp,image/gif',
  hint,
  previewKind = 'image',
}: MediaUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
        body: formData,
      });
      let data: { url?: string; kind?: 'image' | 'video' | 'document'; error?: string } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || `Upload failed (${res.status})`);
      }
      onChange(data.url, data.kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const normalizedPath = value.split(/[?#]/)[0].toLowerCase();
  const isJson = normalizedPath.endsWith('.json');
  const isVideo =
    previewKind === 'video' ||
    normalizedPath.endsWith('.mp4') ||
    normalizedPath.endsWith('.webm');
  const isPdf = !isJson && (previewKind === 'document' || normalizedPath.endsWith('.pdf'));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-zinc-300">{label}</label>
        {hint && <span className="text-[11px] text-zinc-500">{hint}</span>}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Upload a file or paste https:// URL"
          className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
        />

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? 'Uploading...' : 'Upload'}</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear media URL"
              className="p-2 rounded-md border border-zinc-800 text-zinc-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {value && (
        <div className="mt-2 p-2 rounded-md border border-zinc-800 bg-zinc-950 flex items-center gap-3">
          {isJson ? (
            <div className="w-12 h-12 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <FileJson className="w-5 h-5 text-violet-400" />
            </div>
          ) : isPdf ? (
            <div className="w-12 h-12 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-violet-400" />
            </div>
          ) : isVideo ? (
            <div className="w-20 h-12 rounded overflow-hidden bg-black border border-zinc-800 shrink-0 flex items-center justify-center">
              <video
                src={getSafeHref(value)}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <img
              src={getSafeHref(value)}
              alt="Preview"
              referrerPolicy="no-referrer"
              className="w-16 h-12 rounded object-cover border border-zinc-800 shrink-0 bg-zinc-900"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              {isJson ? (
                <FileJson className="w-3 h-3" />
              ) : isPdf ? (
                <FileText className="w-3 h-3" />
              ) : isVideo ? (
                <Film className="w-3 h-3" />
              ) : (
                <ImageIcon className="w-3 h-3" />
              )}
              <span className="truncate">{value}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

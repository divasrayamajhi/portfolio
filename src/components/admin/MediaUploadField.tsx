import { useRef, useState } from 'react';
import {
  FileJson,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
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

interface UploadResult {
  url: string;
  kind?: 'image' | 'video' | 'document';
}

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250MB max (via Cloudflare R2 multipart)
const MAX_JSON_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB max for Lottie JSON files
const MULTIPART_THRESHOLD_BYTES = 10 * 1024 * 1024; // Use chunked R2 multipart above 10MB
const DEFAULT_PART_SIZE_BYTES = 8 * 1024 * 1024; // 8MB chunks

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function parseJsonSafe(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function uploadSingleWithProgress(
  file: File,
  authToken: string,
  onProgress: (loaded: number, total: number) => void
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded, event.total);
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file. Please check your connection and try again.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.onload = () => {
      const data = parseJsonSafe(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && typeof data?.url === 'string') {
        onProgress(file.size, file.size);
        resolve({
          url: data.url,
          kind:
            data.kind === 'video' || data.kind === 'document' || data.kind === 'image'
              ? data.kind
              : undefined,
        });
        return;
      }

      const serverError = typeof data?.error === 'string' ? data.error : '';
      if (xhr.status === 401) {
        reject(new Error(serverError || 'Your admin session expired. Please sign in again.'));
        return;
      }
      if (xhr.status === 413) {
        reject(new Error(serverError || 'File is too large for a single upload request.'));
        return;
      }
      reject(new Error(serverError || `Upload failed (HTTP ${xhr.status}).`));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

function uploadMultipartChunk(
  partNumber: number,
  chunk: Blob,
  authToken: string,
  uploadToken: string,
  onChunkProgress: (loadedBytes: number) => void
): Promise<{ partNumber: number; etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'PUT',
      `/api/admin/upload/multipart/part?partNumber=${encodeURIComponent(String(partNumber))}`,
      true
    );
    xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    xhr.setRequestHeader('X-Upload-Token', uploadToken);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onChunkProgress(event.loaded);
      }
    };

    xhr.onerror = () => {
      reject(new Error(`Network error uploading part ${partNumber}.`));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.onload = () => {
      const data = parseJsonSafe(xhr.responseText);
      if (
        xhr.status >= 200 &&
        xhr.status < 300 &&
        typeof data?.etag === 'string' &&
        typeof data?.partNumber === 'number'
      ) {
        onChunkProgress(chunk.size);
        resolve({ partNumber: data.partNumber, etag: data.etag });
        return;
      }
      const serverError = typeof data?.error === 'string' ? data.error : '';
      reject(
        new Error(
          serverError || `Failed to upload file part ${partNumber} (HTTP ${xhr.status}).`
        )
      );
    };

    xhr.send(chunk);
  });
}

async function uploadMultipartToR2(
  file: File,
  authToken: string,
  onProgress: (loaded: number, total: number, phase?: string) => void
): Promise<{ unsupported: true } | { unsupported: false; result: UploadResult }> {
  const initRes = await fetch('/api/admin/upload/multipart/init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });

  if (initRes.status === 501) {
    // Local dev server handles large files directly via single-request upload
    return { unsupported: true };
  }

  let initData: Record<string, unknown> | null = null;
  try {
    initData = (await initRes.json()) as Record<string, unknown>;
  } catch {
    initData = null;
  }

  if (!initRes.ok || typeof initData?.uploadToken !== 'string') {
    throw new Error(
      (typeof initData?.error === 'string' && initData.error) ||
        `Unable to start upload (HTTP ${initRes.status}).`
    );
  }

  const uploadToken = initData.uploadToken;
  const partSize =
    typeof initData.partSize === 'number' && initData.partSize >= 5 * 1024 * 1024
      ? initData.partSize
      : DEFAULT_PART_SIZE_BYTES;
  const totalParts = Math.ceil(file.size / partSize);
  const uploadedParts: { partNumber: number; etag: string }[] = [];

  try {
    let completedBytes = 0;

    for (let index = 0; index < totalParts; index += 1) {
      const partNumber = index + 1;
      const start = index * partSize;
      const end = Math.min(start + partSize, file.size);
      const chunk = file.slice(start, end);

      const part = await uploadMultipartChunk(
        partNumber,
        chunk,
        authToken,
        uploadToken,
        (chunkLoaded) => {
          onProgress(
            Math.min(file.size, completedBytes + chunkLoaded),
            file.size,
            `Part ${partNumber} of ${totalParts}`
          );
        }
      );

      completedBytes += chunk.size;
      uploadedParts.push(part);
    }

    onProgress(file.size, file.size, 'Finalizing...');

    const completeRes = await fetch('/api/admin/upload/multipart/complete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        uploadToken,
        parts: uploadedParts,
      }),
    });

    let completeData: Record<string, unknown> | null = null;
    try {
      completeData = (await completeRes.json()) as Record<string, unknown>;
    } catch {
      completeData = null;
    }

    if (!completeRes.ok || typeof completeData?.url !== 'string') {
      throw new Error(
        (typeof completeData?.error === 'string' && completeData.error) ||
          `Failed to finalize upload (HTTP ${completeRes.status}).`
      );
    }

    return {
      unsupported: false,
      result: {
        url: completeData.url,
        kind:
          completeData.kind === 'video' ||
          completeData.kind === 'document' ||
          completeData.kind === 'image'
            ? completeData.kind
            : undefined,
      },
    };
  } catch (err) {
    // Best-effort abort so incomplete parts are cleaned up in R2
    fetch('/api/admin/upload/multipart/abort', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ uploadToken }),
    }).catch(() => {
      // Ignore cleanup error
    });
    throw err;
  }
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
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadDetail, setUploadDetail] = useState('');
  const [error, setError] = useState('');

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError('');

    const isJsonFile = file.name.toLowerCase().endsWith('.json');
    if (file.size <= 0) {
      setError('Selected file is empty.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (isJsonFile && file.size > MAX_JSON_UPLOAD_BYTES) {
      setError('JSON animation files cannot exceed 10 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(
        `File (${formatBytes(file.size)}) exceeds the 250 MB maximum upload limit.`
      );
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    setUploadPercent(0);
    setUploadDetail(`Preparing ${file.name} (${formatBytes(file.size)})...`);

    const updateProgress = (loaded: number, total: number, phase?: string) => {
      const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      setUploadPercent(pct);
      const sizeSummary = `${formatBytes(loaded)} / ${formatBytes(total)}`;
      setUploadDetail(phase ? `${phase} · ${sizeSummary}` : sizeSummary);
    };

    try {
      let result: UploadResult | null = null;

      if (!isJsonFile && file.size > MULTIPART_THRESHOLD_BYTES) {
        const multipartOutcome = await uploadMultipartToR2(
          file,
          authToken,
          updateProgress
        );
        if (!multipartOutcome.unsupported) {
          result = multipartOutcome.result;
        }
      }

      if (!result) {
        result = await uploadSingleWithProgress(file, authToken, (loaded, total) =>
          updateProgress(loaded, total)
        );
      }

      onChange(result.url, result.kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      setUploadPercent(0);
      setUploadDetail('');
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
            <span>{uploading ? `${uploadPercent}%` : 'Upload'}</span>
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

      {uploading && (
        <div className="space-y-1.5 pt-0.5">
          <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-violet-500 transition-[width] duration-150"
              style={{ width: `${Math.max(4, uploadPercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
            <span className="truncate">{uploadDetail || 'Uploading...'}</span>
            <span className="shrink-0 font-mono text-violet-300">{uploadPercent}%</span>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-400 leading-relaxed">
          {error}
        </p>
      )}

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

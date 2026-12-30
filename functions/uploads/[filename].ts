import {
  isSafeFilename,
  resolveServedContentType,
  toR2MediaKey,
  type CfPagesContext,
  type R2ObjectBodyLike,
  type R2ObjectLike,
  type R2Range,
} from '../_lib/cfSecurity.ts';

function buildMediaHeaders(
  filename: string,
  contentType: string,
  cacheControl?: string,
  httpEtag?: string
): Headers {
  const lowerName = filename.toLowerCase();
  const isPdf = lowerName.endsWith('.pdf') || contentType === 'application/pdf';
  const isJson = lowerName.endsWith('.json');

  const headers = new Headers({
    'Content-Type': contentType,
    'Cache-Control': cacheControl || 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  });

  if (httpEtag) {
    headers.set('ETag', httpEtag);
  }

  if (isPdf) {
    headers.set('Content-Disposition', 'inline');
  } else {
    headers.set(
      'Content-Security-Policy',
      isJson
        ? "default-src 'none'; sandbox"
        : "default-src 'none'; img-src 'self'; media-src 'self'; sandbox"
    );
  }

  return headers;
}

function resolveRangeBounds(
  range: R2Range,
  totalSize: number
): { start: number; end: number; length: number } | null {
  if (totalSize <= 0) return null;
  if ('suffix' in range && typeof range.suffix === 'number') {
    const len = Math.min(Math.max(0, range.suffix), totalSize);
    if (len <= 0) return null;
    const start = totalSize - len;
    return { start, end: totalSize - 1, length: len };
  }
  const offset = 'offset' in range && typeof range.offset === 'number' ? range.offset : 0;
  if (offset < 0 || offset >= totalSize) return null;
  const maxAvailable = totalSize - offset;
  const length =
    'length' in range && typeof range.length === 'number'
      ? Math.min(Math.max(0, range.length), maxAvailable)
      : maxAvailable;
  if (length <= 0) return null;
  return { start: offset, end: offset + length - 1, length };
}

async function handleMediaDelivery(
  context: CfPagesContext,
  isHead: boolean
): Promise<Response> {
  const rawName = context.params.filename;
  const filename = Array.isArray(rawName) ? rawName[0] : rawName || '';

  if (!isSafeFilename(filename)) {
    return new Response(JSON.stringify({ error: 'Invalid filename' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const { PORTFOLIO_R2, PORTFOLIO_KV } = context.env;
  if (!PORTFOLIO_R2 && !PORTFOLIO_KV) {
    return new Response(JSON.stringify({ error: 'Media storage is not configured' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const hasRangeHeader = Boolean(context.request.headers.get('range'));
  const ifNoneMatch = context.request.headers.get('if-none-match');

  // 1. Primary lookup: Cloudflare R2 bucket (PORTFOLIO_R2)
  if (PORTFOLIO_R2) {
    try {
      const primaryKey = toR2MediaKey(filename);
      let r2Obj: R2ObjectLike | R2ObjectBodyLike | null = null;

      if (isHead) {
        r2Obj = (await PORTFOLIO_R2.head(primaryKey)) || (await PORTFOLIO_R2.head(filename));
      } else {
        const getOpts = hasRangeHeader ? { range: context.request.headers } : undefined;
        r2Obj =
          (await PORTFOLIO_R2.get(primaryKey, getOpts)) ||
          (await PORTFOLIO_R2.get(filename, getOpts));
      }

      if (r2Obj) {
        const contentType = resolveServedContentType(
          filename,
          r2Obj.httpMetadata?.contentType
        );
        const headers = buildMediaHeaders(
          filename,
          contentType,
          r2Obj.httpMetadata?.cacheControl,
          r2Obj.httpEtag
        );

        if (ifNoneMatch && r2Obj.httpEtag && ifNoneMatch === r2Obj.httpEtag && !hasRangeHeader) {
          return new Response(null, { status: 304, headers });
        }

        if (isHead) {
          headers.set('Content-Length', String(r2Obj.size));
          return new Response(null, { status: 200, headers });
        }

        const r2BodyObj = r2Obj as R2ObjectBodyLike;
        if (hasRangeHeader && r2BodyObj.range) {
          const bounds = resolveRangeBounds(r2BodyObj.range, r2BodyObj.size);
          if (bounds) {
            headers.set(
              'Content-Range',
              `bytes ${bounds.start}-${bounds.end}/${r2BodyObj.size}`
            );
            headers.set('Content-Length', String(bounds.length));
            return new Response(r2BodyObj.body, {
              status: 206,
              headers,
            });
          }
        }

        headers.set('Content-Length', String(r2BodyObj.size));
        return new Response(r2BodyObj.body, {
          status: 200,
          headers,
        });
      }
    } catch {
      // If R2 read fails transiently, fall through to legacy KV lookup if available
      if (!PORTFOLIO_KV) {
        return new Response(JSON.stringify({ error: 'Unable to retrieve media file' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
    }
  }

  // 2. Backward-compatible fallback: legacy media stored in Cloudflare KV (media:blob:<filename>)
  if (PORTFOLIO_KV) {
    let result: { value: ArrayBuffer | null; metadata: { contentType?: string } | null };
    try {
      result = await PORTFOLIO_KV.getWithMetadata<{
        contentType?: string;
      }>(`media:blob:${filename}`, 'arrayBuffer');
    } catch {
      return new Response(JSON.stringify({ error: 'Unable to retrieve media file' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    if (result.value) {
      const contentType = resolveServedContentType(filename, result.metadata?.contentType);
      const headers = buildMediaHeaders(filename, contentType);
      headers.set('Content-Length', String(result.value.byteLength));
      return new Response(isHead ? null : result.value, {
        status: 200,
        headers,
      });
    }
  }

  return new Response(JSON.stringify({ error: 'Media file not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function onRequestGet(context: CfPagesContext): Promise<Response> {
  return handleMediaDelivery(context, false);
}

export async function onRequestHead(context: CfPagesContext): Promise<Response> {
  return handleMediaDelivery(context, true);
}

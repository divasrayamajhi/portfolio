import { isSafeFilename, type CfPagesContext } from '../_lib/cfSecurity.ts';

export async function onRequestGet(context: CfPagesContext): Promise<Response> {
  const rawName = context.params.filename;
  const filename = Array.isArray(rawName) ? rawName[0] : rawName || '';

  if (!isSafeFilename(filename)) {
    return new Response(JSON.stringify({ error: 'Invalid filename' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  if (!context.env.PORTFOLIO_KV) {
    return new Response(JSON.stringify({ error: 'Media storage is not configured' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let result: { value: ArrayBuffer | null; metadata: { contentType?: string } | null };
  try {
    result = await context.env.PORTFOLIO_KV.getWithMetadata<{
      contentType?: string;
    }>(`media:blob:${filename}`, 'arrayBuffer');
  } catch {
    return new Response(JSON.stringify({ error: 'Unable to retrieve media file' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  if (!result.value) {
    return new Response(JSON.stringify({ error: 'Media file not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const lowerName = filename.toLowerCase();
  const isPdf = lowerName.endsWith('.pdf') || result.metadata?.contentType === 'application/pdf';
  const isJson = lowerName.endsWith('.json');
  const isIco = lowerName.endsWith('.ico');
  const contentType = isPdf
    ? 'application/pdf'
    : isJson
      ? 'application/json; charset=utf-8'
      : isIco
        ? 'image/x-icon'
        : result.metadata?.contentType || 'application/octet-stream';

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  if (isPdf) {
    headers['Content-Disposition'] = 'inline';
  } else {
    headers['Content-Security-Policy'] = isJson
      ? "default-src 'none'; sandbox"
      : "default-src 'none'; img-src 'self'; media-src 'self'; sandbox";
  }

  return new Response(result.value, {
    status: 200,
    headers,
  });
}

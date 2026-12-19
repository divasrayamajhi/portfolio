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

  const result = await context.env.PORTFOLIO_KV.getWithMetadata<{
    contentType?: string;
  }>(`media:blob:${filename}`, 'arrayBuffer');

  if (!result.value) {
    return new Response(JSON.stringify({ error: 'Media file not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const contentType = result.metadata?.contentType || 'application/octet-stream';

  return new Response(result.value, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; img-src 'self'; media-src 'self'; sandbox",
    },
  });
}

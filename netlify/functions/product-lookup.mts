import type { Config } from '@netlify/functions';
import { identifyProduct } from '../lib/productPage';

export const config: Config = {
  rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowSize: 60, windowLimit: 10 },
};

export default async function lookup(req: Request) {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, { status: 403 });
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return new Response(null, { status: 415 });
  if (Number(req.headers.get('content-length')) > 4096) return new Response(null, { status: 413 });
  let product = null;
  try {
    const raw = await req.text();
    if (raw.length <= 4096) product = await identifyProduct(JSON.parse(raw).url);
  } catch { /* Unreachable, blocked or malformed pages fall back to manual entry. */ }
  return Response.json({ product }, { headers: { 'Cache-Control': 'no-store' } });
}

import type { Config, Context } from '@netlify/functions';
import {
  findRequest,
  issueText,
  repo,
  requestCategories,
  validateRequest,
  type DeviceRequest,
} from '../../src/requests/requestData';

export const config: Config = {
  rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowSize: 60, windowLimit: 10 },
};

function reply(status: number, data: object) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function fileRequest(data: DeviceRequest, token: string, preview: boolean) {
  const issue = issueText(data);
  if (preview) issue.title = '[Preview test] ' + issue.title;
  const github = async (path: string, body?: object) => {
    const res = await fetch('https://api.github.com/repos/' + repo + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'magnus-visualizer',
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error('GitHub request failed');
    return res.json();
  };

  const existing = await findRequest(issue.title, github);
  if (existing) return reply(200, { number: existing, duplicate: true });
  const labels = ['device-request', 'pending-review', requestCategories[data.category].label];
  const created = await github('/issues', { ...issue, labels });
  return reply(201, { number: created.number, duplicate: false });
}

export default async function handler(req: Request, context: Context) {
  const preview = context.deploy.context === 'deploy-preview';
  const prefix = preview ? 'DEVICE_REQUEST_PREVIEW_' : 'DEVICE_REQUEST_';
  const siteKey = Netlify.env.get(prefix + 'TURNSTILE_SITE_KEY');
  const secret = Netlify.env.get(prefix + 'TURNSTILE_SECRET');
  const token = Netlify.env.get(prefix + 'GITHUB_TOKEN');
  const enabled = (context.deploy.context === 'production' || preview) && siteKey && secret && token;
  if (req.method === 'GET') return reply(200, { siteKey: enabled ? siteKey : null });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });
  if (!enabled) return reply(503, { error: 'Direct requests are unavailable.' });
  const origin = new URL(req.url);
  if (req.headers.get('origin') !== origin.origin) return reply(403, { error: 'Invalid origin.' });
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return reply(415, { error: 'Expected JSON.' });
  if (Number(req.headers.get('content-length')) > 8192) return reply(413, { error: 'Request too large.' });
  const raw = await req.text();
  if (raw.length > 8192) return reply(413, { error: 'Request too large.' });
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'Invalid request.' });
  }
  const data = validateRequest(input);
  if (typeof data === 'string') return reply(400, { error: data });
  const challenge = input.challenge;
  const failed = () => reply(403, { error: 'Verification failed. Please try again.' });
  if (typeof challenge !== 'string' || !challenge || challenge.length > 2048) return failed();
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(6000),
      body: new URLSearchParams({ secret, response: challenge, remoteip: context.ip }),
    });
    if (!response.ok) return failed();
    const result = await response.json();
    if (result.success !== true || result.hostname !== origin.hostname || result.action !== 'device_request')
      return failed();
    return await fileRequest(data, token, preview);
  } catch {
    return reply(502, { error: 'Could not confirm the GitHub request. Please try again.' });
  }
}

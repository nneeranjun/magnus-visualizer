import type { Context } from '@netlify/functions';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import handler, { config } from '../netlify/functions/device-request.mjs';
import { acceptsRequests, issueText, repo, requestCategories, validateRequest } from '../src/requests/requestData';
import { categories } from '../src/studio';

const origin = 'https://magnus-visualizer.netlify.app';
const url = origin + '/.netlify/functions/device-request';
const device = {
  category: 'speakers',
  manufacturer: 'Audioengine',
  model: 'A2+ Wireless',
  url: 'https://audioengine.com/product/a2',
} as const;
const env: Record<string, string> = {
  DEVICE_REQUEST_TURNSTILE_SECRET: 'private',
  DEVICE_REQUEST_TURNSTILE_SITE_KEY: 'public',
  DEVICE_REQUEST_GITHUB_TOKEN: 'test-token',
};
const ctx = { deploy: { context: 'production' }, ip: '192.0.2.7' } as Context;
const calls = vi.fn<typeof fetch>();
const verified = { success: true, hostname: new URL(origin).hostname, action: 'device_request' };
function post(values: object = {}, source = origin) {
  return handler(
    new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: source },
      body: JSON.stringify({ ...device, challenge: 'verified', ...values }),
    }),
    ctx,
  );
}
beforeEach(() => {
  vi.stubGlobal('Netlify', { env: { get: (key: string) => env[key] } });
  vi.stubGlobal('fetch', calls.mockReset());
});
afterEach(() => vi.unstubAllGlobals());

it('limits requests to existing product pickers', () => {
  expect(Object.keys(requestCategories).sort()).toEqual([
    'audioInterface',
    'boom',
    'ergo',
    'hub',
    'keyboardMouse',
    'laptop',
    'mat',
    'pc',
    'speakers',
  ]);
  for (const category of Object.keys(requestCategories)) {
    expect(Object.hasOwn(categories, category)).toBe(true);
    expect(validateRequest({ ...device, category })).toMatchObject({ category });
  }
});
it.each(['deskTimer', 'chair', 'peripherals', 'riser', 'toString', '__proto__', 'constructor', ''])(
  'rejects category %s before external calls',
  async (category) => {
    expect(acceptsRequests(category)).toBe(false);
    expect((await post({ category })).status).toBe(400);
    expect(calls).not.toHaveBeenCalled();
  },
);
it.each([
  { model: '@someone' },
  { model: 'ABC\ncloses #2' },
  { manufacturer: ' ' },
  { model: 'x'.repeat(101) },
  { url: 'javascript:alert(1)' },
  { url: 'https://example.org@localhost' },
  { url: 'https://127.0.0.1/' },
  { url: 'https://example.com/?token=abc' },
  { url: 'https://example.org/<>bad' },
])('rejects unsafe fields %j', async (values) => {
  expect((await post(values)).status).toBe(400);
  expect(calls).not.toHaveBeenCalled();
});
it('advertises only the public key and disables writes in unconfigured previews or without secrets', async () => {
  expect(await (await handler(new Request(url), ctx)).json()).toEqual({ siteKey: 'public' });
  expect(
    await (
      await handler(new Request(url), { ...ctx, deploy: { ...ctx.deploy, context: 'deploy-preview' } })
    ).json(),
  ).toEqual({ siteKey: null });
  vi.stubGlobal('Netlify', { env: { get: () => undefined } });
  expect((await post()).status).toBe(503);
  expect(calls).not.toHaveBeenCalled();
});
it('requires same origin and a valid challenge for this host and action', async () => {
  expect(config.rateLimit).toMatchObject({ aggregateBy: 'ip', action: 'rate_limit' });
  expect((await post({}, 'https://example.org')).status).toBe(403);
  expect((await post({ challenge: '' })).status).toBe(403);
  for (const invalid of [{ success: false }, { hostname: 'other.com' }, { action: 'other' }]) {
    calls.mockResolvedValueOnce(Response.json({ ...verified, ...invalid }));
    expect((await post()).status).toBe(403);
  }
  expect(calls).toHaveBeenCalledTimes(3);
});
it('uses only trusted labels and repo and never fetches a submitted URL', async () => {
  calls
    .mockResolvedValueOnce(Response.json(verified))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ number: 54 }));
  const response = await post({
    manufacturer: '  Audioengine ',
    url: device.url + '?utm_source=ad#reviews',
    labels: ['approved-for-modeling'],
    repo: 'other',
    body: 'extra',
  });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ number: 54, duplicate: false });
  expect(calls.mock.calls[0][0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  expect(calls.mock.calls[0][1]?.headers).toBeUndefined();
  const [target, options] = calls.mock.calls[2];
  expect(target).toBe('https://api.github.com/repos/' + repo + '/issues');
  expect(options?.headers).toMatchObject({ Authorization: 'Bearer test-token' });
  expect(JSON.parse(String(options?.body))).toEqual({
    ...issueText(device),
    labels: ['device-request', 'pending-review', 'speakers'],
  });
});
it('finds a matching closed request on a later page and skips pull requests', async () => {
  const title = issueText(device).title;
  calls
    .mockResolvedValueOnce(Response.json(verified))
    .mockResolvedValueOnce(Response.json(Array(100).fill({ title, number: 2, pull_request: {} })))
    .mockResolvedValueOnce(
      Response.json([{ title: title.toLowerCase().replace('a2+', 'a 2+'), number: 47, state: 'closed' }]),
    );
  const response = await post();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ number: 47, duplicate: true });
  expect(calls.mock.calls[2][0]).toContain('page=2');
  expect(calls).toHaveBeenCalledTimes(3);
});
it('fails closed on a GitHub error without exposing credentials', async () => {
  calls
    .mockResolvedValueOnce(Response.json(verified))
    .mockResolvedValueOnce(new Response('test-token', { status: 403 }));
  const response = await post();
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain('test-token');
  expect(calls).toHaveBeenCalledTimes(2);
});

it('isolates preview credentials and marks test issues separately from production requests', async () => {
  const preview = { ...ctx, deploy: { ...ctx.deploy, context: 'deploy-preview' } };
  const vars: Record<string, string> = {
    ...env,
    DEVICE_REQUEST_PREVIEW_TURNSTILE_SITE_KEY: 'preview-key',
    DEVICE_REQUEST_PREVIEW_TURNSTILE_SECRET: 'preview-secret',
    DEVICE_REQUEST_PREVIEW_GITHUB_TOKEN: 'preview-token',
  };
  vi.stubGlobal('Netlify', { env: { get: (key: string) => vars[key] } });
  expect(await (await handler(new Request(url), preview)).json()).toEqual({ siteKey: 'preview-key' });
  expect(await (await handler(new Request(url), ctx)).json()).toEqual({ siteKey: 'public' });
  calls.mockResolvedValueOnce(Response.json(verified))
    .mockResolvedValueOnce(Response.json([{ number: 1, title: issueText(device).title }]))
    .mockResolvedValueOnce(Response.json({ number: 2 }));
  const reply = await handler(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ ...device, challenge: 'verified' }),
  }), preview);
  expect(reply.status).toBe(201);
  expect((calls.mock.calls[0][1]?.body as URLSearchParams).get('secret')).toBe('preview-secret');
  expect(calls.mock.calls[2][1]?.headers).toMatchObject({ Authorization: 'Bearer preview-token' });
  expect(JSON.parse(String(calls.mock.calls[2][1]?.body)).title).toBe('[Preview test] ' + issueText(device).title);
});

it('uses the canonical Amazon variant in public issues and discards search and tracking data', () => {
  const data = validateRequest({ ...device, url: 'https://www.amazon.com/slug/dp/B0CP6J59XB/ref=sr?keywords=private&dib=tracking&th=1' });
  expect(data).toMatchObject({ url: 'https://www.amazon.com/dp/B0CP6J59XB' });
  expect(typeof validateRequest({ ...device, url: 'https://amazon.com/dp/B0CP6J59XB?token=private' })).toBe('string');
});

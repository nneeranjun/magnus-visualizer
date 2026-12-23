import { expect, it, vi } from 'vitest';
import lookup from '../netlify/functions/product-lookup.mjs';
import { identifyProduct, publicAddress } from '../netlify/lib/productPage';
import { productMetadata } from '../netlify/lib/productMetadata';

const url = new URL('https://www.caldigit.com/thunderbolt-5-dock-ts5-plus/');
const product = { manufacturer: 'CalDigit', model: 'TS5 Plus' };
const script = (data: unknown) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
const node = { '@type': 'Product', brand: { name: 'CalDigit' }, name: 'CalDigit TS5 Plus' };

it('prefers product schema over marketing copy and handles graphs, arrays and brand repetitions', () => {
  for (const data of [node, [node], { '@graph': [node] }]) {
    expect(productMetadata('<title>Home</title>' + script(data), url)).toEqual(product);
  }
  expect(productMetadata(script({ ...node, model: 'TS5' }), url)?.model).toBe('TS5');
  expect(productMetadata(script([node, node]), url)).toBeNull();
});
it('uses product meta tags or domain-matched title components and ignores support pages', () => {
  expect(productMetadata('<meta property="product:brand" content="CalDigit"><meta content="TS5 Plus" property="og:title">', url)).toEqual(product);
  expect(productMetadata('<title>Thunderbolt 5 Dock | TS5 Plus | CalDigit &#8211; CalDigit</title>', url)).toEqual(product);
  expect(productMetadata('<title>Firmware Update Procedures – CalDigit</title>', url)).toBeNull();
  expect(productMetadata('<title>Sign in</title>', url)).toBeNull();
  expect(productMetadata(script({ ...node, name: '@spam' }), url)).toBeNull();
});
it('only connects to globally routable IPv4 addresses', () => {
  for (const ip of ['0.0.0.0','127.0.0.1','10.0.0.1','172.17.1.2','192.168.0.2','169.254.169.254','100.64.0.1','::1','::ffff:127.0.0.1','224.0.0.1']) {
    expect(publicAddress(ip)).toBe(false);
  }
  expect(publicAddress('1.1.1.1')).toBe(true);
});
it('rechecks redirects, limits hops and handles relative product links', async () => {
  for (const redirect of ['https://127.0.0.1', 'https://example.local', 'http://example.org', 'https://user@example.org']) {
    const read = vi.fn(async () => ({ redirect }));
    expect(await identifyProduct(url.href, read)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  }
  const loop = vi.fn(async () => ({ redirect: '/' }));
  expect(await identifyProduct(url.href, loop)).toBeNull();
  expect(loop).toHaveBeenCalledTimes(3);
  expect(await identifyProduct(url.href, async page => page.pathname === '/dock'
    ? { html: script(node) } : { redirect: '/dock' })).toEqual(product);
});
it('restricts lookups to same-origin JSON submissions and falls back on invalid URLs', async () => {
  const endpoint = 'https://example.net/.netlify/functions/product-lookup';
  const post = (origin: string) => lookup(new Request(endpoint, { method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' }, body: '{"url":"file:///foo"}' }));
  expect((await lookup(new Request(endpoint))).status).toBe(405);
  expect((await post('https://example.com')).status).toBe(403);
  expect(await (await post('https://example.net')).json()).toEqual({ product: null });
});

it('strips Amazon search context before lookup and handles known listings offline', async () => {
  const read = vi.fn(async () => ({ html: '' }));
  const link = 'https://www.amazon.com/ASUS-ROG-Gasket-Mount-Hot-Swappable-PBT/dp/B0CP6J59XB/ref=sr_1_1_sspa?keywords=other&dib=' + 'x'.repeat(800);
  expect(await identifyProduct(link, read)).toEqual({ manufacturer: 'ASUS', model: 'ROG Azoth' });
  expect(read).not.toHaveBeenCalled();
});

it('extracts other Amazon titles and store names without relying on URL slugs or search terms', async () => {
  const read = vi.fn(async (_page: URL) => ({
    html: '<a id="bylineInfo">Visit the Example Store</a><span id="productTitle">Example Alpha 75 Wireless Mechanical Keyboard - Black</span>',
  }));
  expect(await identifyProduct('https://amazon.co.uk/gp/product/B000000001?keywords=unrelated', read))
    .toEqual({ manufacturer: 'Example', model: 'Alpha 75' });
  expect(read.mock.calls[0][0].href).toBe('https://www.amazon.co.uk/dp/B000000001');
  const item = new URL('https://www.amazon.com/dp/B000000001');
  expect(productMetadata('<title>Amazon.com: ASUS ROG Azoth Wireless Mechanical Gaming Keyboard - Black</title>', item))
    .toEqual({ manufacturer: 'ASUS', model: 'ROG Azoth' });
  expect(productMetadata('<title>Amazon.com: Robot Check</title>', item)).toBeNull();
  expect(await identifyProduct('https://amazon.com.example.org/dp/B0CP6J59XB', async () => ({ html: '' }))).toBeNull();
});

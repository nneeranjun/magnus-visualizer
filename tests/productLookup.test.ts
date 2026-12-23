import { listingTitle, pathSuggestion, sharedListing } from '../src/requests/listingTitle';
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

it('strips Amazon search context before lookup and does not infer a product from an ASIN', async () => {
  const read = vi.fn(async () => ({ html: '' }));
  const link = 'https://www.amazon.com/ASUS-ROG-Gasket-Mount-Hot-Swappable-PBT/dp/B0CP6J59XB/ref=sr_1_1_sspa?keywords=other&dib=' + 'x'.repeat(800);
  expect(await identifyProduct(link, read)).toBeNull();
  expect(read).toHaveBeenCalledWith(new URL('https://www.amazon.com/dp/B0CP6J59XB'), expect.any(AbortSignal));
  expect(await identifyProduct(link, async () => ({ html: script(node) }))).toEqual(product);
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

it('accepts a shared product title without sending clipboard content to the retailer', () => {
  const link = 'https://www.amazon.com/dp/B000000001';
  expect(sharedListing('ASUS ROG Azoth Wireless Mechanical Gaming Keyboard - Black\n' + link))
    .toEqual({ url: link, suggestion: { manufacturer: 'ASUS', model: 'ROG Azoth', source: 'title' } });
  expect(sharedListing('https://www.amazon.com/Example-X42-Wireless-Mouse/dp/B000000001?keywords=wrong'))
    .toEqual({ url: link, suggestion: { manufacturer: 'Example', model: 'X42', source: 'path' } });
  expect(sharedListing(link + ' ' + link)).toBeNull();
  expect(listingTitle('Logitech MX Master 3S - Wireless Performance Mouse')).toEqual({ manufacturer: 'Logitech', model: 'MX Master 3S' });
  expect(listingTitle('Shure SM7B Vocal Microphone')).toEqual({ manufacturer: 'Shure', model: 'SM7B' });
  expect(listingTitle('Elgato Stream Deck MK.2 - Studio Controller')).toEqual({ manufacturer: 'Elgato', model: 'Stream Deck MK.2' });
  expect(listingTitle('Wireless Keyboard 123')).toBeNull();
});

it('suggests names only from descriptive paths and never from query parameters', async () => {
  const page = 'https://store.example/product/example-x42-hero-wireless-mouse/123';
  expect(await identifyProduct(page, async () => { throw Error('Unavailable'); }))
    .toEqual({ manufacturer: 'Example', model: 'X42 Hero', source: 'path' });
  expect(pathSuggestion(new URL('https://store.example/products/keyboard?q=example-x42'))).toBeNull();
  expect(pathSuggestion(new URL('https://www.amazon.com/dp/B000000001'))).toBeNull();
});

it('uses the page-specific product in a multi-product graph and reads retailer headings', () => {
  expect(productMetadata(script([node, { ...node, url: url.href }]), url)).toEqual(product);
  expect(productMetadata('<h1>Example X42 Wireless Mouse</h1>', new URL('https://store.example/product/123')))
    .toEqual({ manufacturer: 'Example', model: 'X42' });
});

import { amazonHint } from '../src/requests/amazon';
import { expect, it } from 'vitest';
import { hasDeviceLead, parseDevice } from '../src/devices';
import { defaultSetup, parseSetup, type Setup } from '../src/setup';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { devicePositions, footprint, moveTableDevice } from '../src/tabletop';
import { tabletopCableRoutes } from '../src/tabletopCableRoutes';
import { productURL } from '../src/requests/requestData';

const asset = {
  id: 'a'.repeat(32),
  kind: 'hub',
  name: 'Example dock',
  width: 110,
  depth: 55,
  height: 16,
} as const;
const desk: Setup = { ...defaultSetup, hub: { model: 'element', asset } };

it('preserves an immutable local device through reload, drag and sharing without leaking its listing', () => {
  const next = moveTableDevice(desk, 'hub', [260, 100]);
  expect(next).toBeDefined();
  const moved = parseSetup({
    ...desk,
    hub: { ...desk.hub, ...next, asset: { ...asset, url: 'https://shop.example/private' } },
  });
  expect(moved.hub?.asset).toEqual(asset);
  expect(sharedSetup(shareHash(moved))).toEqual(moved);
  expect(devicePositions(moved).hub?.position).toEqual(next?.position);
  expect(footprint(moved, 'hub')).toEqual({ left: 55, right: 55, front: 27.5, back: 27.5, height: 16 });
  expect(hasDeviceLead(moved)).toBe(false);
  expect(tabletopCableRoutes(moved)).toEqual([]);
});

it('rejects arbitrary paths, invalid dimensions and mismatched families', () => {
  for (const change of [
    { id: '../../private' },
    { kind: 'audioInterface' },
    { width: NaN },
    { depth: 0 },
    { height: 1201 },
  ]) {
    expect(() => parseDevice('hub', { model: 'element', asset: { ...asset, ...change } })).toThrow();
  }
  expect(() =>
    parseDevice('laptop', { model: 'macbook14', asset: { ...asset, kind: 'laptop', height: 26 } }),
  ).toThrow();
  const laptop: Setup = {
    ...defaultSetup,
    laptop: { model: 'macbook14', asset: { ...asset, kind: 'laptop', width: 320, depth: 220 } },
  };
  expect(footprint(laptop, 'laptop')).toMatchObject({ height: 232, front: 160, back: 160 });
});

it('accepts public store URLs without brand fields and excludes tracking parameters from the cache key', () => {
  expect(productURL('https://store.example/item?a=1&utm_campaign=foo')?.href).toBe(
    'https://store.example/item?a=1',
  );
  expect(productURL('https://www.amazon.com/name/dp/B0CP6J59XB/ref=abc?tag=abc')?.href).toBe(
    'https://www.amazon.com/dp/B0CP6J59XB',
  );
  for (const value of ['', 'Just a model name', 'http://localhost', 'https://127.0.0.1/', 'file:///etc/hosts'])
    expect(productURL(value)).toBeUndefined();
});

it('extracts only the Amazon product path, ignores tracking and never guesses a model', () => {
  expect(
    amazonHint(
      'https://www.amazon.com/Pyle-Interface-24-Bit-Phantom-Monitoring/dp/B0HT29W8ZP/ref=sr_1_1_sspa?keywords=wrong+model',
    ),
  ).toEqual({
    domain: 'amazon.com',
    asin: 'B0HT29W8ZP',
    title: 'Pyle Interface 24 Bit Phantom Monitoring',
  });
  expect(amazonHint('https://amazon.co.uk/gp/product/b012345678?keywords=keyboard')).toEqual({
    domain: 'amazon.co.uk',
    asin: 'B012345678',
    title: undefined,
  });
  expect(amazonHint('https://amazon.com.example.org/dp/B012345678')).toBeUndefined();
  expect(amazonHint('https://www.amazon.com/%3Cscript%3E/dp/B012345678')?.title).toBeUndefined();
});

import { amazonListing } from './amazon';
import type { AccessoryId } from '../studio';

// Only panels with existing product families can accept models. Keep this module browser and server safe.
export const requestCategories = {
  speakers: { name: 'Speakers', item: 'speaker', label: 'speakers' },
  boom: { name: 'Microphones', item: 'microphone', label: 'microphones' },
  pc: { name: 'PC cases', item: 'PC case', label: 'pc-cases' },
  ergo: { name: 'Webcams', item: 'webcam', label: 'webcams' },
  keyboardMouse: { name: 'Keyboard & mouse', item: 'keyboard or mouse', label: 'keyboard-mouse' },
  laptop: { name: 'Laptops', item: 'laptop', label: 'laptops' },
  hub: { name: 'Thunderbolt hubs & docks', item: 'hub or dock', label: 'thunderbolt-hubs' },
  audioInterface: { name: 'Audio interfaces', item: 'audio interface', label: 'audio-interfaces' },
  mat: { name: 'MAGPAD designs', item: 'MAGPAD design', label: 'magpad-designs' },
} as const satisfies Partial<Record<AccessoryId, { name: string; item: string; label: string }>>;

export type Category = keyof typeof requestCategories;
export function acceptsRequests(value: unknown): value is Category {
  return typeof value === 'string' && Object.hasOwn(requestCategories, value);
}

export const repo = 'nneeranjun/magnus-visualizer';
export const issueBase = 'https://github.com/' + repo + '/issues';
export type DeviceRequest = { category: Category; manufacturer: string; model: string; url: string };

export function productName(value: unknown, max: number) {
  if (typeof value !== 'string') return;
  const text = value.normalize('NFKC').trim().replace(/ +/g, ' ');
  if (
    text.length <= max &&
    /^[\p{L}\p{M}\p{N} .,’'&()+/™®:_-]+$/u.test(text) &&
    /[\p{L}\p{N}]/u.test(text) &&
    !text.includes('://')
  )
    return text;
}

export function validateRequest(input: unknown): DeviceRequest | string {
  if (!input || typeof input !== 'object') return 'Invalid request.';
  const { category, manufacturer, model, url } = input as Record<string, unknown>;
  if (!acceptsRequests(category)) return 'Choose an existing product category.';
  const brand = productName(manufacturer, 60);
  const product = productName(model, 100);
  if (!brand || !product) return 'Enter a manufacturer and model using plain text.';
  const link = productURL(url);
  if (!link) return 'Enter a public HTTPS product link without sign-in details.';
  return { category, manufacturer: brand, model: product, url: link.href };
}

export function productURL(url: unknown): URL | undefined {
  if (typeof url !== 'string' || url.length > 8192 || /[\s<>`\\]/u.test(url)) return;
  try {
    const link = new URL(url);
    if (
      link.protocol !== 'https:' ||
      link.username ||
      link.password ||
      link.port ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(link.hostname) ||
      /\.(local|internal|localhost)$/.test(link.hostname)
    )
      return;
    link.hash = '';
    for (const key of [...link.searchParams.keys()]) {
      if (/token|secret|password|signature|api.key/i.test(key)) return;
      if (/^(utm_|gclid|fbclid)/i.test(key)) link.searchParams.delete(key);
    }
    const listing = amazonListing(link);
    if (listing) return listing.url;
    if (link.href.length > 600) return;
    return link;
  } catch {
    return;
  }
}

export function issueText(data: DeviceRequest) {
  const { name } = requestCategories[data.category];
  return {
    title: '[Device request] ' + name + ' · ' + data.manufacturer + ' ' + data.model,
    body: [
      'Submitted through MAGNUS Studio for manual review.',
      '**Category** ' + name,
      '**Manufacturer** `' + data.manufacturer + '`',
      '**Model** `' + data.model + '`',
      '**Product page** <' + data.url + '>',
    ].join('\n\n'),
  };
}

export function issueKey(title: string) {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._-]+/g, '');
}

// Read issues directly so a recently opened request need not be indexed by search yet.
export async function findRequest(title: string, list: (path: string) => Promise<unknown>) {
  const key = issueKey(title);
  for (let page = 1; page <= 10; page++) {
    const items = await list('/issues?state=all&per_page=100&page=' + page);
    if (!Array.isArray(items)) throw new Error('Invalid issue list');
    const match = items.find((item) => !item.pull_request && issueKey(item.title) === key);
    if (match && Number.isSafeInteger(match.number)) return match.number as number;
    if (items.length < 100) return;
  }
  throw new Error('Incomplete issue list');
}

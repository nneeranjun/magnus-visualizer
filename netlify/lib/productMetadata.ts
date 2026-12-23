import { amazonTitle } from './amazonMetadata';
import { amazonListing } from '../../src/requests/amazon';
import { Parser } from 'htmlparser2';
import { productName } from '../../src/requests/requestData';

type Fields = Record<string, unknown>;

function text(value: unknown): string {
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim();
  if (Array.isArray(value)) value = value[0];
  return value && typeof value === 'object' && typeof (value as Fields).name === 'string'
    ? String((value as Fields).name).trim() : '';
}

// Only use top-level products and graph entries, never recommendations nested in lists.
function productNodes(data: unknown): Fields[] {
  const nodes = Array.isArray(data) ? data : [data];
  return nodes.flatMap(node => Array.isArray(node?.['@graph']) ? node['@graph'] : [node])
    .filter(node => [node?.['@type']].flat().some(type =>
      typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?Product(?:Group)?$/.test(type)));
}

export function productMetadata(html: string, page: URL) {
  const meta = new Map<string, string>();
  const products: Fields[] = [];
  let title = '', json = '', reading = '';
  let listingTitle = '', byline = '';
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (attrs.id === 'productTitle' || attrs.id === 'bylineInfo') reading = attrs.id;
      if (tag === 'meta') {
        const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
        if (attrs.content && !meta.has(key)) meta.set(key, attrs.content.trim());
      }
      if (tag === 'title' && !title) reading = 'title';
      if (tag === 'script' && attrs.type?.toLowerCase() === 'application/ld+json') {
        reading = 'script';
        json = '';
      }
    },
    ontext(chunk) {
      if (reading === 'productTitle') listingTitle += chunk;
      if (reading === 'bylineInfo') byline += chunk;
      if (reading === 'title') title += chunk;
      if (reading === 'script') json += chunk;
    },
    onclosetag(tag) {
      if ((reading === 'productTitle' && tag === 'span') || (reading === 'bylineInfo' && tag === 'a'))
        reading = '';
      if (tag !== reading) return;
      reading = '';
      if (tag === 'script') {
        try {
          for (const product of productNodes(JSON.parse(json))) products.push(product);
        } catch { /* Another metadata block may still be usable. */ }
      }
    },
  });
  parser.end(html);
  if (products.length > 1) return null;
  const product = products[0];
  const heading = text(meta.get('og:title') || meta.get('twitter:title') || title);
  if (!product && /\b(?:captcha|access denied|not found|firmware update|just a moment|sign in|404)\b/i.test(heading))
    return null;
  if (amazonListing(page)) {
    const brand = text(product?.brand) || text(product?.manufacturer) || meta.get('product:brand') || text(byline);
    const name = text(product?.model) || text(product?.name) || text(listingTitle) || heading;
    return amazonTitle(name, brand);
  }
  const parts = heading.split(/\s+[|–—-]\s+/).filter(Boolean);
  // A site name is only a brand hint when it matches the site's domain.
  const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const domains = page.hostname.split('.').slice(0, -1);
  const site = [meta.get('og:site_name'), ...parts].find(
    part => part && compact(part).length >= 3 && domains.includes(compact(part)),
  );
  const manufacturer = productName(text(product?.brand) || text(product?.manufacturer)
    || meta.get('product:brand') || meta.get('brand') || site, 60);
  if (!manufacturer) return null;
  const candidates = parts.filter(part => compact(part) !== compact(manufacturer));
  let model = text(product?.model) || text(product?.name) || meta.get('product:model')
    || candidates.at(-1) || '';
  if (model.toLowerCase().startsWith(manufacturer.toLowerCase() + ' '))
    model = model.slice(manufacturer.length).trim();
  const clean = productName(model, 100);
  return clean && compact(clean) !== compact(manufacturer) ? { manufacturer, model: clean } : null;
}

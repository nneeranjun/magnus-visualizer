import { listingTitle } from '../../src/requests/listingTitle';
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
  let itemTitle = '', byline = '', h1 = '';
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'h1' && !h1) reading = 'h1';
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
      if (reading === 'productTitle') itemTitle += chunk;
      if (reading === 'bylineInfo') byline += chunk;
      if (reading === 'h1') h1 += chunk;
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
  const matches = products.filter(p => typeof p.url === 'string' && p.url.split(/[?#]/)[0] === page.origin + page.pathname);
  if (products.length > 1 && matches.length !== 1) return null;
  const product = matches[0] || products[0];
  const heading = text(meta.get('og:title') || meta.get('twitter:title') || title);
  if (!product && /\b(?:captcha|access denied|not found|firmware update|just a moment|sign in|404)\b/i.test(heading))
    return null;
  if (amazonListing(page)) {
    const brand = text(product?.brand) || text(product?.manufacturer) || meta.get('product:brand') || text(byline);
    const name = text(product?.model) || text(product?.name) || text(itemTitle) || heading;
    return listingTitle(name, brand);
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
  if (!manufacturer || (!product && !meta.get('product:brand') && !meta.get('brand') && !amazonListing(page) &&
    /^(?:bestbuy|newegg|microcenter|adorama|sweetwater|bhphotovideo|walmart|target|ebay|amazon)$/i.test(compact(manufacturer)))) {
    if (!product && !/\/(?:products?|p|store|dp|item)\//i.test(page.pathname) && meta.get('og:type') !== 'product') return null;
    return listingTitle(text(product?.name) || text(h1) || heading);
  }
  const candidates = parts.filter(part => compact(part) !== compact(manufacturer));
  let model = text(product?.model) || text(product?.name) || meta.get('product:model')
    || candidates.at(-1) || '';
  if (model.toLowerCase().startsWith(manufacturer.toLowerCase() + ' '))
    model = model.slice(manufacturer.length).trim();
  const clean = productName(model, 100) || listingTitle(model, manufacturer)?.model;
  return clean && compact(clean) !== compact(manufacturer) ? { manufacturer, model: clean } : null;
}

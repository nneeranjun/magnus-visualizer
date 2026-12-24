// Keep the marketplace and exact variant. Search text and the optional slug
// are user-controlled and cannot reliably identify the product.
const marketplace = /^(?:www\.|smile\.|m\.)?(amazon\.(?:com|ca|com\.mx|com\.br|co\.uk|de|fr|es|it|nl|com\.be|ie|pl|se|co\.jp|in|com\.au|sg|ae|sa|eg|com\.tr|co\.za))$/;

export function amazonListing(url: URL) {
  const domain = marketplace.exec(url.hostname)?.[1];
  if (!domain) return;
  const match = /^\/(?:[^/]+\/)?(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i.exec(url.pathname);
  if (!match) return;
  const asin = match[1].toUpperCase();
  return { domain, asin, url: new URL('https://www.' + domain + '/dp/' + asin) };
}

// Keep the display hint separate from identity. Never use query or referral text.
export function amazonHint(input: unknown) {
  if (typeof input !== 'string' || input.length > 8192) return;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
    const listing = amazonListing(url);
    if (!listing) return;
    const slug = /^\/([^/]+)\/(?:dp|gp\/product|gp\/aw\/d)\//i.exec(url.pathname)?.[1];
    const text = slug
      ? decodeURIComponent(slug)
          .replace(/[-_+]+/g, ' ')
          .trim()
      : '';
    const title = /^[\p{L}\p{N} .,&()]{2,140}$/u.test(text) ? text : undefined;
    return { asin: listing.asin, domain: listing.domain, title };
  } catch {
    return;
  }
}

import { productName, productURL } from './requestData';

export type Suggestion = { manufacturer: string; model: string };

// Only infer a missing brand when there's a model-like token or a branded
// acronym. Every suggestion must still be confirmed by the visitor.
export function listingTitle(title: string, byline = ''): Suggestion | null {
  const heading = title.slice(0, 500).replace(/\s+/g, ' ').trim()
    .replace(/^Amazon\.[a-z.]+\s*:\s*/i, '').replace(/[®™]/g, '');
  if (/\b(?:robot check|sign in|access denied|not found|captcha|just a moment|404)\b/i.test(heading)) return null;
  const store = byline.trim().replace(/^Visit the (.+) Store$/i, '$1').replace(/^Brand:\s*/i, '');
  const first = heading.split(' ')[0];
  const manufacturer = productName(store || first, 60);
  if (!manufacturer || /^(?:amazon|buy|shop|new|for|the|wireless|gaming|mechanical|usb|bluetooth|compatible|replacement|best|official|universal|portable|black|white|keyboard|mouse|headphones)(?:\.|$)/i.test(manufacturer))
    return null;
  const rest = heading.toLowerCase().startsWith(manufacturer.toLowerCase() + ' ')
    ? heading.slice(manufacturer.length).trim().replace(/^[-–—]\s*/, '') : heading;
  const name = rest.split(/\s+[–—|:-]\s+|, /)[0]
    .replace(/\s+(?:(?:wireless|wired|mechanical|gaming|bluetooth|usb|optical|rgb|vocal|professional|monitor|performance|dynamic|custom|magnetic|hd|swappable)\s+)*(?:keyboard|mouse|webcam|microphone|speakers?|headphones|headset|dock|audio interface)\b.*$/i, '')
    .trim();
  const model = productName(name, 100);
  if (!model || model.toLowerCase() === manufacturer.toLowerCase()) return null;
  if (!store && (!/^[A-Z][\w.-]+$/.test(first)
    || !(/\b(?=\w*\d)(?=\w*[a-z])\w+/i.test(model) || /\b[A-Z]{2,}\b/.test(model) || /\b[A-Z]{2,}\d*\b/.test(first)))) return null;
  return { manufacturer, model };
}

// Product paths sometimes contain a human-readable title even when the store
// doesn't return HTML. Require a distinct alphanumeric model, never a search term.
export function pathSuggestion(url: URL): Suggestion | null {
  const segments = url.pathname.split('/').filter(Boolean);
  const index = segments.findIndex(s => /^(?:products?|dp|p)$/.test(s));
  if (index < 0) return null;
  const slug = ['dp', 'p'].includes(segments[index]) ? segments[index - 1]
    : segments.slice(index + 1).find(s => s.includes('-'));
  if (!slug || !/^[a-z][a-z0-9]+-/i.test(slug)) return null;
  const words = slug.split('-');
  const modelIndex = words.findIndex((word, i) => i > 0 && i < 4 && /[a-z]/i.test(word) && /\d/.test(word));
  if (modelIndex < 1 || words.slice(1, modelIndex).some(word => word.length > 3)) return null;
  const pretty = words.map(word => /\d/.test(word) || word.length <= 2
    ? word.toUpperCase() : word[0]?.toUpperCase() + word.slice(1));
  return listingTitle(pretty.join(' '));
}

// Accept the plain text produced by share sheets. Never parse clipboard HTML
// or include the surrounding text in the lookup request.
export function sharedListing(raw: string) {
  const links = raw.match(/https?:\/\/\S+/gi);
  if (links?.length !== 1) return null;
  const url = productURL(links[0]);
  if (!url) return null;
  const title = listingTitle(raw.replace(links[0], '').trim());
  const path = pathSuggestion(new URL(links[0]));
  return {
    url: url.href,
    suggestion: title ? { ...title, source: 'title' as const } : path ? { ...path, source: 'path' as const } : null,
  };
}

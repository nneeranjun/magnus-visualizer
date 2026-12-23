import { resolve4 } from 'node:dns';
import { get } from 'node:https';
import ipaddr from 'ipaddr.js';
import { productURL } from '../../src/requests/requestData';
import { pathSuggestion } from '../../src/requests/listingTitle';
import { productMetadata } from './productMetadata';

export function publicAddress(address: string) {
  return ipaddr.IPv4.isValid(address) && ipaddr.IPv4.parse(address).range() === 'unicast';
}

type Page = { html: string } | { redirect: string };

function readPage(url: URL, signal: AbortSignal): Promise<Page> {
  return new Promise((resolve, reject) => {
    const request = get(url, {
      signal, agent: false, family: 4,
      headers: { Accept: 'text/html', 'Accept-Encoding': 'identity', 'User-Agent': 'MAGNUS-Studio-ProductLookup/1.0' },
      // Resolve inside the socket lookup. TLS still verifies the original hostname,
      // but the connection uses the checked address without a second resolution.
      lookup(host, _, done) {
        resolve4(host, (err, addresses) => {
          if (err || !addresses?.length || !addresses.every(publicAddress))
            return done(new Error('No public address'), '', 4);
          done(null, addresses[0], 4);
        });
      },
    }, async response => {
      try {
        if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0) && response.headers.location) {
          resolve({ redirect: response.headers.location });
          return;
        }
        if (response.statusCode !== 200 || !/^text\/html(?:;|$)/i.test(response.headers['content-type'] ?? ''))
          throw Error('Unavailable product page');
        let remaining = 1024 * 1024;
        const chunks: Buffer[] = [];
        for await (const chunk of response) {
          chunks.push(chunk.subarray(0, remaining));
          remaining -= chunk.length;
          if (remaining <= 0) break;
        }
        resolve({ html: Buffer.concat(chunks).toString('utf8') });
      } catch (error) {
        reject(error);
      } finally {
        response.destroy();
      }
    });
    request.on('error', reject);
  });
}

export async function identifyProduct(input: unknown, read = readPage) {
  const signal = AbortSignal.timeout(5500);
  const original = productURL(input);
  if (!original) return null;
  let url: URL | undefined = original;
  try {
    for (let hop = 0; url && hop <= 2; hop++) {
      const page = await read(url, signal);
      if ('html' in page) {
        const product = productMetadata(page.html, url);
        if (product) return product;
        break;
      }
      url = productURL(new URL(page.redirect, url).href);
      if (!url) return null;
    }
  } catch {
    // A blocked store can still have a useful product path.
  }
  const suggestion = pathSuggestion(original);
  return suggestion && { ...suggestion, source: 'path' };
}

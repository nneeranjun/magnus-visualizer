import { resolve4 } from 'node:dns';
import { get } from 'node:https';
import ipaddr from 'ipaddr.js';
import { productURL } from '../../src/requests/requestData';
import { knownListing } from './amazonMetadata';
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
  let url = productURL(input);
  for (let hop = 0; url && hop <= 2; hop++) {
    const known = knownListing(url);
    if (known) return known;
    const page = await read(url, signal);
    if ('html' in page) return productMetadata(page.html, url);
    url = productURL(new URL(page.redirect, url).href);
  }
  return null;
}

import { amazonListing } from '../../src/requests/amazon';
import { productName } from '../../src/requests/requestData';

// Verified marketplace IDs for listings that refuse server-side page requests.
// https://www.aztekcomputers.com/m701rogazoth-nxsw-ca-pbt-gkb-m701-rog-azoth-nxsw-ca-pbt-90mp031a-bkaa01-asus/p
const verified = new Map([
  ['amazon.com/B0CP6J59XB', { manufacturer: 'ASUS', model: 'ROG Azoth' }],
]);

export function knownListing(url: URL) {
  const item = amazonListing(url);
  return item && verified.get(item.domain + '/' + item.asin);
}

export function amazonTitle(title: string, byline: string) {
  const heading = title.replace(/^Amazon\.[a-z.]+\s*:\s*/i, '').split(/\s+[–—|:-]\s+|, /)[0].trim();
  const store = byline.replace(/^Visit the (.+) Store$/i, '$1').replace(/^Brand:\s*/i, '');
  // Without a store byline, only infer a leading brand from an unambiguous
  // uppercase brand token. Never infer a model from search keywords.
  const manufacturer = productName(store || heading.match(/^([A-Z][A-Z0-9]{1,14})\s/)?.[1], 60);
  if (!manufacturer || /^amazon(?:\.|$)/i.test(manufacturer)) return null;
  const rest = heading.toLowerCase().startsWith(manufacturer.toLowerCase() + ' ')
    ? heading.slice(manufacturer.length).trim() : heading;
  const model = productName(rest.replace(/\s+(?:(?:wireless|wired|mechanical|gaming|bluetooth|usb|rgb)\s+)*(?:keyboard|mouse|webcam|microphone|speakers?|headset|dock)\b.*$/i, ''), 100);
  return model && model.toLowerCase() !== manufacturer.toLowerCase() ? { manufacturer, model } : null;
}

// A temporary, visible browser for the user's own verification. Never click,
// solve a challenge, import account state, or send cookies to the importer.
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

function listing(asin) {
  const title = document.querySelector('#productTitle')?.textContent.trim();
  const current = document.querySelector('input#ASIN, #addToCart input[name="ASIN"]')?.value;
  if (!title || current !== asin) return;
  const facts = [
    ...document.querySelectorAll(
      '#feature-bullets, #productOverview_feature_div, #productDetails_techSpec_section_1, ' +
        '#productDetails_detailBullets_sections1, #detailBullets_feature_div, #productDescription, ' +
        '#productFactsDesktopExpander, #productDetails_techSpec_section_2, #prodDetails, #productDetails_db_sections, #productFactsDesktop, #productDetails_feature_div',
    ),
  ]
    .map((el) => el.innerText)
    .filter(Boolean);
  const images = new Set();
  for (const img of document.querySelectorAll(
    '#landingImage, #imgTagWrapperId img, #altImages li.imageThumbnail img',
  )) {
    const url = img.getAttribute('data-old-hires') || img.currentSrc || img.src;
    if (
      /^https:\/\/(?:m\.media-amazon\.com|images(?:-[a-z0-9]+)?\.ssl-images-amazon\.com)\/images\/I\//i.test(url)
    )
      images.add(url.replace(/\._[^/]+_\.(jpg|png|webp)$/i, '.$1'));
  }
  return { title, facts, images: [...images].slice(0, 12) };
}

async function readProduct(url, dir) {
  const target = new URL(url);
  const asin = target.pathname.split('/').pop();
  const browser = await chromium.launch({ headless: false });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline && !page.isClosed()) {
      const current = new URL(page.url());
      if (current.origin === target.origin) {
        await page.waitForLoadState('domcontentloaded');
        const result = await page.evaluate(listing, asin).catch(() => null);
        if (result?.images.length && result.facts.length && new URL(page.url()).origin === target.origin) {
          writeFileSync(join(dir, 'listing.json'), JSON.stringify(result));
          return;
        }
      }
      await page.waitForTimeout(750);
    }
    throw Error('Verification did not finish');
  } finally {
    await browser.close();
  }
}
module.exports = { listing };
if (require.main === module)
  readProduct(process.argv[2], process.argv[3]).catch(() => {
    process.exitCode = 1;
  });

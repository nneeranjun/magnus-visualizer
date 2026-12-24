const { chromium } = require('playwright');
const { buildSync } = require('esbuild');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
(async () => {
  const dir = process.argv[2];
  const input = readFileSync(path.join(dir, 'recipe.json'));
  if (input.length > 256 * 1024) throw Error('Recipe exceeds 256 KiB');
  const spec = JSON.parse(input.toString('utf8'));
  const script = buildSync({
    entryPoints: [path.join(__dirname, 'scene.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'lab',
    write: false,
  }).outputFiles[0].text;
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.route('**/*', (route) => route.abort());
    await page.addScriptTag({ content: script });
    const { images, glb, metrics } = await page.evaluate((recipe) => lab.inspect(recipe), spec);
    for (const [name, data] of Object.entries(images))
      writeFileSync(path.join(dir, name + '.png'), Buffer.from(data, 'base64'));
    writeFileSync(path.join(dir, 'case.glb'), Buffer.from(glb, 'base64'));
    writeFileSync(path.join(dir, 'metrics.json'), JSON.stringify(metrics));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

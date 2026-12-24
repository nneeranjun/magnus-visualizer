// Benchmark report only. The catalog never enters the generation process.
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const [input, output] = process.argv.slice(2);
const samples = {};
for (const id of Object.keys(require('./benchmark.json'))) {
  const read = (name) => fs.readFileSync(path.join(input, id, name));
  const report = JSON.parse(read('report.json'));
  samples[id] = {
    issues: report.issues,
    views: report.facts.images.length,
    initial: report.initial.front,
    front: report.refined.front,
    facts: report.facts.mm,
    metrics: JSON.parse(read('final/metrics.json')),
    glb: read('final/case.glb').toString('base64'),
  };
}
const js = buildSync({
  entryPoints: [path.join(__dirname, 'compare.tsx')],
  bundle: true,
  write: false,
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text;
const html = fs.readFileSync(path.join(__dirname, 'compare.html'), 'utf8');
fs.writeFileSync(
  output,
  html.replace(
    '<!--APP-->',
    () =>
      '<script>const samples=' +
      JSON.stringify(samples).replaceAll('<', '\\u003c') +
      ';' +
      js.replaceAll('</script', '<\\/script') +
      '</script>',
  ),
);

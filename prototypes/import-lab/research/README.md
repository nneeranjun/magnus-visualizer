# Importer research and comparisons

[Windows handover](../../../HANDOVER.md) · [Chassis prototype](../../case-lab/README.md) · [Experiment commands](../README.md)

## What the trials established

- Chassis studies started with Fractal North, O11 Dynamic EVO, H5 Flow and 4000D Airflow. A single exterior template missed interior components and model-specific surfaces. Chassis layouts, measured lattice spacing and reviewable mesh profiles improved control. [Original targets](../benchmark.json)
- The five-case comparison used H9 Flow, Y70, Torrent, NR200P and 5000D. Local Qwen vision and assisted cloud readings shared a constrained schema. Prior results were visible during the cloud reading, and three cases needed help collecting sources. Treat it as qualitative. [Inputs and observations](early-studies.json)
- Version 2 uses constrained drawings with a shared material and geometry vocabulary. Family-specific parts are optional. The [five chassis drawings](../drawings/Guide.md) and [five device examples](../devices/README.md) cover the hybrid approach. These were reviewed individually. The URL studies then tested an Arturia interface and Elgato keypad, followed by ten unfamiliar devices.
- The [first ten-device run](tenlab.json) records initial failures, retries, physical dimensions and selected drawings. The [curved surface](curve10.json) and [recessed detail](depth10.json) rounds each recorded two visual passes out of ten. Surface fidelity varied. Better vents did not guarantee better rear connectors.
- [Component revisions](parts10.json) recorded one visual pass. With [identical starting drawings](fixed10.json), whole-drawing revision was preferred in nine comparisons and component edits in one. None of the ten component runs cleared the full review. Evidence favors keeping component edits experimental.
- [Reusable parts](reuse10.json) won six of ten comparisons but the sum of independent scores fell from 172 to 167. [Written experience](experience10.json) also won six of ten, while the totals stayed at 169 and each arm had two passes. Scores sum five criteria per product. Pairwise preferences and single-render scores answer different questions. These are small stochastic, model-reviewed trials. No improvement is established. Keep approval manual and exclude the source product when testing reuse.
- Use published measurements for scale. Treat port positions, undersides, finishes and concealed details as estimates. The local Thomann Scarlett Solo result was 143 × 96 × 45.4 mm. The earlier Focusrite source gave 143 × 96 × 46.5 mm. Review that conflict before relying on tight clearances. The Satechi body was 114.44 × 54.12 × 15.96 mm. One first attempt exceeded the envelope by 0.163 mm and was rejected. The corrected model fit.

## Experience trial

These are saved renders. Product names link to the original source pages for photographic comparison. Scores are out of 25. A preference is not a fit certification.

| Product | Without lessons | With lessons | Preferred |
|---|---|---|---|
| [TP-Link TL-SG105](https://www.tp-link.com/us/business-networking/soho-switch-unmanaged/tl-sg105/) | ![Baseline](previews/0-off.png) 18 | ![With lesson](previews/0-on.png) 19 | on |
| [Focusrite Scarlett Solo 4th Generation](https://us.focusrite.com/products/scarlett-solo) | ![Baseline](previews/1-off.png) 16 | ![With lesson](previews/1-on.png) 15 | on |
| [8BitDo Ultimate 2C Wireless Controller — Transparent Black Edition](https://www.8bitdo.com/ultimate-2c-wireless-controller/) | ![Baseline](previews/2-off.png) 16 | ![With lesson](previews/2-on.png) 15 | on |
| [Satechi USB-C Multiport Adapter 8K with Ethernet V3 — Midnight](https://satechi.com/products/usb-c-multiport-adapter-8k-with-ethernet-v3) | ![Baseline](previews/3-off.png) 15 | ![With lesson](previews/3-on.png) 16 | on |
| [Fractal Design Terra Graphite](https://www.fractal-design.com/products/cases/terra-series/terra/terra-graphite/) | ![Baseline](previews/4-off.png) 16 | ![With lesson](previews/4-on.png) 18 | on |
| [Novation Launchpad Mini (standard black)](https://novationmusic.com/products/launchpad-mini) | ![Baseline](previews/5-off.png) 20 | ![With lesson](previews/5-on.png) 21 | off |
| [Genelec 8010A Studio Monitor (Black)](https://www.genelec.com/8010a) | ![Baseline](previews/6-off.png) 13 | ![With lesson](previews/6-on.png) 13 | off |
| [GL.iNet Beryl AX (GL-MT3000)](https://www.gl-inet.com/products/gl-mt3000/) | ![Baseline](previews/7-off.png) 16 | ![With lesson](previews/7-on.png) 13 | off |
| [QNAP TS-233](https://www.qnap.com/en/product/ts-233/specs/hardware) | ![Baseline](previews/8-off.png) 18 | ![With lesson](previews/8-on.png) 18 | on |
| [Loupedeck Live (standard black)](https://loupedeck.com/products/loupedeck-live/) | ![Baseline](previews/9-off.png) 21 | ![With lesson](previews/9-on.png) 21 | off |

## Reproduce a drawing

Each study's JSON has a matching file ending in `-drawings.json` with the selected recipes in row order. The paired studies alternate on, off for each product. With the dependencies installed, use PowerShell from the repository root. Change the index to choose a different drawing. Historical drawings may depend on the renderer revision used during that study.

```powershell
$out = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $out | Out-Null
node -e "const a=require('./prototypes/import-lab/research/experience10-drawings.json'); require('fs').writeFileSync(process.argv[1], JSON.stringify(a[0]))" "$out/recipe.json"
node prototypes/import-lab/render.cjs $out
```

## Retailer lookup findings

An Amazon link exposes marketplace and ASIN, sometimes a shortened product description. Search keywords, ad parameters and slug text cannot establish the variant. The Pyle link identified B0HT29W8ZP but Amazon returned a verification page, and multiple Pyle interfaces share those words. The local importer displays the hint immediately and only checks the listing on request. There is no product-specific mapping, credentialed browsing or paid lookup.

Provider estimates below assume one lookup per item and exclude modeling costs. Pricing changes. Verify terms before integrating. No service was purchased or enabled.

| Service | Quoted cost per lookup | Conditions |
|---|---:|---|
| [Bright Data](https://brightdata.com/products/web-scraper/amazon/products) | $0.0015 | 5,000 free monthly records advertised, no rollover |
| [DataForSEO](https://dataforseo.com/pricing/merchant/amazon-api) | $0.0015 standard, $0.003 priority, $0.005 live | [$50 minimum prepaid, no expiry](https://dataforseo.com/help-center/minimum-payment) |
| [Rainforest](https://trajectdata.com/ecommerce/rainforest-api/) | $0.046 at full Hobbyist use | $23 monthly equivalent billed annually for 500 credits, $0.06 extra per credit |

For hosted imports, isolate research and rendering, rate-limit and bound cost, validate geometry and sources, and store immutable assets separately from personal library references. Run the work outside the public request handler. Keep learning proposals separate from approved components and keep generated devices outside the reviewed catalog.

# MAGNUS Studio · Local importer handover

Branch `codex/importer-handover` is a standalone working copy of MAGNUS Studio with the importer prototype. It starts from `a31f762` on `codex/model-device-standards`. No merge or production deployment is needed.

## Run on a Windows PC

1. [Download the branch ZIP](https://github.com/nneeranjun/magnus-visualizer/archive/refs/heads/codex/importer-handover.zip). Extract it to a short writable path such as `C:\Projects\Magnus`. Open the folder containing `package.json`. If you plan to commit changes, use the Git option below instead.
2. Install [Node.js 24 with npm](https://nodejs.org/en/download) and [Python 3.12](https://www.python.org/downloads/windows/) with the Python launcher. For AI generation, install the [Codex CLI](https://developers.openai.com/codex/cli/) and run `codex login` in a new terminal. Verify with `codex login status`. A browser login alone does not configure the command line.
3. Double-click **Start-Importer.cmd**. The first run installs the two Node dependency sets, an isolated Python environment and Playwright Chromium. Allow several minutes. The browser should open [MAGNUS Studio](http://127.0.0.1:5188/). Keep the terminal open. Stop the server with Ctrl+C.
4. Choose **Peripherals → My devices**. Paste [the Scarlett Solo listing](https://www.thomannmusic.com/focusrite_scarlett_solo_4th_gen.htm), choose **Find device**, check the product, variant and dimensions, then **Generate 3D model**. Rotate the preview, compare with the reference and select **Add to desk**. The previous trial returned 143 × 96 × 45.4 mm in width, depth and height. Listings can change.
5. Try [the Satechi hub](https://satechi.com/products/usb-c-multiport-adapter-8k-with-ethernet-v3) or paste [an Amazon link](https://www.amazon.com/Pyle-Interface-24-Bit-Phantom-Monitoring/dp/B0HT29W8ZP). The Amazon hint appears locally while typing, even without a Codex login. It uses the path and product ID only. **Check listing** tries the public page. If the store withholds photos or dimensions, choose another link. No paid data provider, verification window, title or photo upload is required.

### Git option

From PowerShell in the parent directory, with Git installed and the prerequisites above available, run

```powershell
git clone --single-branch --branch codex/importer-handover https://github.com/nneeranjun/magnus-visualizer.git magnus-importer
cd magnus-importer
.\Start-Importer.cmd
```

### Check rendering without using AI

After the launcher has installed dependencies, open PowerShell in the extracted project. The following writes a sample GLB, views and size measurements to a fresh temporary folder. No AI call or retailer access is involved.

```powershell
$out = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $out | Out-Null
Copy-Item prototypes/import-lab/devices/element.json "$out/recipe.json"
node prototypes/import-lab/render.cjs $out
Get-Content "$out/metrics.json"
Start-Process "$out/studio.png"
```

The sample should measure **114 × 18 × 70 mm** in renderer order X, Y, Z. The interface displays width, depth and height instead.

### What transfers

The branch includes source code, tests, product recipes, [comparisons and research](prototypes/import-lab/research/README.md). It excludes personal setups, downloaded source photos, generated build folders, credentials and raw AI sessions. The gallery is immediately readable on GitHub.

Local import files live under `%USERPROFILE%\.magnus-studio\imports` on Windows and `~/.magnus-studio/imports` on macOS. To reuse existing local assets, privately copy the matching ID folders with the servers stopped. Keep filenames and IDs intact. Paste the same listing URL on the PC to re-add a cached model to My devices. To move an arrangement, copy the local setup link with the same host and port and open it on the PC after copying the assets. Cloning leaves the existing workspace intact until you explicitly save. The browser library index itself is local to that browser and origin. Never upload the cache to GitHub.

### Limits and troubleshooting

- The web importer supports hubs and docks, audio interfaces, and closed laptops in the existing stand. Each family has one slot. Other studied products are research examples. Cable positions are unverified.
- Keep the server on loopback. Only use public product links. Page excerpts and selected images go to the configured AI service and consume model quota. The benchmark used `gpt-6-astra` with CLI `0.180.0-alpha.5.1` on macOS. Access and flags can differ on the PC. For another available vision model, set `$env:MAGNUS_MODEL = 'YOUR_MODEL_ID'` in PowerShell before running `.\Start-Importer.cmd`. Check `codex exec --help` if an option is rejected. Keep tool restrictions enabled.
- If setup stopped, read the terminal error. Check `node -v`, `npm.cmd -v`, `py -3.12 --version` and `codex --version`. If dependencies changed, remove only the marker `.venv\import-ready` to repeat setup. If port 5188 is busy, close the earlier preview and retry. Use the importer launcher instead of ordinary `npm run dev`.
- Validation on the source Mac included desktop and narrow browser checks, the app and Python suites, production build and sample GLB export. Native Windows launch and a fresh Windows AI login still need verification.
- For development checks run `npm run test:models`, `npm test -- --maxWorkers=3`, `npm run build`, `.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"` and `git diff --check`.

## Where to continue

Read [the development guide](AGENTS.md), [local import notes](prototypes/import-lab/LOCAL_IMPORT.md) and [experiment instructions](prototypes/import-lab/README.md). The dialog is in `src/imports/Importer.tsx`. The loopback job service is `import.vite.ts`. Evidence extraction lives in `prototypes/import-lab/local_import.py`, inference in `url_import.py` and constrained rendering in `geometry/` and `render.cjs`. The UI calls the initial drawing pipeline. Experience retrieval, component revisions and paired evaluations remain separate experiments.

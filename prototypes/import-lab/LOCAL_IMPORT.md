# Try a product link in MAGNUS Studio

This local preview accepts one public HTTPS product link. Retailer and brand pages both work when they expose product measurements and images in the page HTML. A page behind a login, a bot challenge or a client-side product viewer may need a different listing.

Use Node 22.12+, Python 3.12 and a signed-in Codex CLI with access to the model configured in `url_import.py`. From the repository root, install the dependencies once in your development environment.

```sh
npm ci
npm ci --prefix prototypes/import-lab
python3 -m pip install -r prototypes/import-lab/requirements.txt
prototypes/import-lab/node_modules/.bin/playwright install chromium
npm run dev:import -- --port 5188 --strictPort
```

Open [the local preview](http://127.0.0.1:5188/) and choose **Peripherals → My devices**. Paste a product link, check the listing photo and the dimensions, then choose **Generate 3D model**. You can close the dialog while it works. Reopen the status button to compare the generated object with the source and add it to the desk. Each tabletop family has one slot. Adding a second model in that family replaces the first one. Undo restores it.

- The trial supports hubs and docks, audio interfaces and closed laptops in the existing vertical stand. Cables and port locations are unverified, so imported objects have no simulated leads.
- The page text and product images are sent to the configured model using your local sign-in. Lookup and generation use model quota. Only use public links. Keep the preview on loopback.
- Measurements come from the listing. The importer checks the quoted numbers, converts units and checks the generated GLB against those dimensions. Variant choice, axis assignment and geometry still need visual review. Use another listing if the details are wrong.
- Files including original links, photos, prompts and model output stay in `~/.magnus-studio/imports`. The browser keeps the library index and setup references. Removing a card keeps its files for earlier setups. Regenerating creates a separate ID. A shared setup needs access to the same local server for full detail. An unavailable model displays as a translucent box.
- **Flag issue locally** marks the model folder with `reported.txt` for review. It creates no GitHub issue and does not train or promote a model.
- The ordinary development command and production build have no generation endpoint. Netlify credentials are unnecessary.

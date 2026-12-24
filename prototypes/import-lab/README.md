# Local case import benchmark

Run from the repository root with Node 22+, Python 3.12 and a local llama.cpp server. Tested with llama.cpp b13665, Qwen3-VL 4B Q4_K_M and its matching image projector. The model endpoint must support the llama.cpp media marker and JSON schema. Inputs are trusted product names and official URLs, provided in benchmark.json. This tool does not search for the manufacturer's URL or process retailer links.

```sh
npm ci
npm ci --prefix prototypes/import-lab
prototypes/import-lab/node_modules/.bin/playwright install chromium
python3 -m venv /tmp/magnus-import-env
source /tmp/magnus-import-env/bin/activate
pip install -r prototypes/import-lab/requirements.txt
llama-server -m "$MODEL" --mmproj "$PROJECTOR" --host 127.0.0.1 --port 11563 -c 8192 -np 1
```

Set MODEL and PROJECTOR to local GGUF paths. In another terminal, from the same directory, run the following commands. Use a fresh output directory for each run.

```sh
source /tmp/magnus-import-env/bin/activate
python3 prototypes/import-lab/pipeline.py /tmp/import-output
node prototypes/import-lab/report.cjs /tmp/import-output /tmp/Compare.html
python3 -m unittest discover -s tests -p test_case_import.py
```

The optional --input argument accepts a JSON mapping of lowercase IDs to lists containing the name and one or more URLs. The offline comparison viewer is only for the four benchmark IDs. The --cached flag reuses trusted local evidence and initial model output and repeats the visual review. Keep downloaded references private. The report embeds GLBs and catalog components only.

The importer extracts labelled dimensions, gathers up to six product images or four PDF pages, requests constrained classifications and reconciles them against specification text. The frozen renderer produces draft views and reloads each GLB. The second visual pass can suggest feet and front-band changes. Repeated pixel measurements take precedence for wood counts and lattice spacing. The pipeline measures the final GLB against the input envelope. Only report.cjs and compare.tsx load the existing catalog models, after generation.

This experimental profile assumes a black glass-sided tower or panoramic ATX build. Inferred offsets and sample hardware are approximate, including body-only measurements unless documented. Legacy published fields may contain estimates. Treat only the three external measurements as checked against the source text. Review source variants, vents, feet, branding, supported hardware and collisions before use. Some pages lack views or include other colors. The model can return contradictory answers and its own verdict is unreliable.

This is a trusted local CLI. Do not expose the fetcher, PDF parser or model server to public input. For hosted use, put collection and rendering in isolated jobs with restricted egress, enforce resource limits, validate output, and cache a reviewed GLB by source and renderer version. Review software and model licenses before distributing a hosted version.

## Declarative drawings

The standalone renderer also accepts [version 2 drawings](drawings/Guide.md). The five photo-assisted examples are inputs for the same generic geometry interpreter. This path does not require a running model server. The original version 1 importer and its comparisons remain available.

## Hybrid device examples

The [device guide](devices/README.md) explains the shared component library and five family modules. The prototypes use the same drawing compiler and export path as the chassis examples.

## URL-only device experiment

Use the Python and Chromium dependencies above and a signed-in Codex CLI with
GPT-6 Astra access. This path runs independently of llama.cpp. Run from the
repository root with a fresh output directory outside the repository.

```sh
python3 prototypes/import-lab/url_import.py /tmp/my-device-run \
  https://www.arturia.com/products/audio/minifuse/minifuse-1 \
  https://www.elgato.com/us/en/p/stream-deck-mk2-black
```

This local experiment sends public page excerpts, gallery paths, selected
images and review renders to the model. Each device uses up to ten inference
calls. Only pass public manufacturer links without private query strings.
See `PAGES` in `url_import.py` for the reviewed manufacturer hosts. Redirects and image hosts are
checked separately. Only the supplied page is researched. Sources must expose
readable metric specifications and gallery images without executing page scripts.

Each numbered directory records the page evidence, inferred identity, size,
axis assumptions, photo links and model responses. The importer defaults to
black for unspecified colors and omits detachable stands. The number check
verifies the quoted dimensions against page text. Axis interpretation,
variant matching, control positions and hidden surfaces remain estimates.
Unknown categories use shared components. The pipeline tries up to three
drawings until one passes geometric validation. It scores five views of the
reloaded GLB against the photos, then allows up to two visual corrections.
By default the importer revises the complete drawing and compares each valid
revision against the best previous candidate. The experimental scoped patch
path is still available to Python callers via `generate(..., component_edits=True)`.
Both modes retain the last valid selection on failure.

See `result.json` for the selected path, review history and `visual_status`.
A visual pass requires at least 20/25, no category below 3/5, physical
plausibility at least 4/5, and no blocking issue. These are heuristic judgments.
Treat `needs_review` as a draft. A successful GLB validates outer bounds against
the interpreted measurements within 0.05 mm, without verifying installed fit.
No product is registered in the app. Keep downloaded assets and logs private.

### Curved geometry

The v2 drawing syntax also accepts two material-bearing shapes. Both support
the normal transforms, repeats, material validation and triangle limit.

- `loft` uses 2–32 arrays of `[z, centerX, centerY, width, height, radius]`
  in millimetres. Use increasing local Z. Each section has its own XY corner
  fillet. Interpolation blends matching points with a bounded cubic so the
  surface stays within the control bounds. End caps are flat.
- `sweep` takes 2–32 XYZ points and a positive `radius` in mm. A capped round
  section follows a centripetal Catmull-Rom spline. Allow for spline overshoot.
  Extreme bends may self-intersect. Inspect the resulting mesh.

### Optional local component library

Pass `--library /path/to/library` to the URL command for retrieval and one
additional proposal call per eligible product. Without this flag the run is
isolated. The model can nominate up to two existing definitions from the
selected valid drawing. The importer saves their exact geometry, dependencies,
materials, source, review status, visible features, a reuse lesson and a pitfall in `pending/`. It skips
definitions with built-in module dependencies. Identical geometry is deduplicated.
To ask for proposals from a finished run, use the first command below once.

```sh
cd prototypes/import-lab
python3 component_library.py /path/to/library propose /path/to/run/0
# Inspect the proposal, source images, scope and rendered details before approval.
python3 component_library.py /path/to/library approve COMPONENT_ID
```

Review the component independently even if the overall device passed. Check for
missing detail, bad scaling and embedded branding. Only approved entries are
eligible. During photo selection the importer records visible features in
`features.json`. It matches common synonyms across categories, orders examples
by feature priority, prefers the same category on ties and supplies at most
three distinct matches. Older entries without feature tags can fall back to
category. Exact source or product-name matches are excluded. Check alternate
URLs and variant names independently for benchmark isolation. The importer
records supplied IDs in `library-input.json` and validates each drawing afresh.
Retrieval does not prove the model used an example. Proposals use feedback
from the selected model and never enter the approved pool automatically.
Treat these examples as estimated geometry. Keep the library local and trusted.

### Sculpted bodies and recessed faces

These are generic prototype operations. They do not change production device families.

- `blend` fuses up to twelve overlapping ellipsoids. Each row contains a centre
  and three **radii** in local millimetres. A smooth union is sampled on a
  56³ grid and the extracted mesh is scaled to the combined outer bounds.
  Use `smooth` in millimetres to control the transition. Thin features belong
  in separate geometry. Keep radii larger than one grid cell. At most eight
  distinct blends may be constructed in a drawing.
- `pockets` on a loft carves up to 32 blind recesses into its flat ends.
  Each row gives local X and Y, opening width and height, corner radius,
  signed depth and inward taper per side. Positive depth cuts from +Z, negative
  from −Z. Zero taper gives straight walls. Give opposite pockets enough
  material between their floors. Keep openings within all affected sections.
  The wall and floor are real surfaces with vertex shading. Place connector
  details above the floor and avoid overlapping solids that would fill the void.

Example parts for a drawing with a defined `body` material:

```json
[
  {"blend":[[-10,0,0,18,10,12],[10,0,0,18,10,12]],"smooth":5,"mat":"body"},
  {"loft":[[-6,0,0,40,24,3],[6,0,0,40,24,3]],"pockets":[[-9,0,10,10,5,4,2],[9,0,12,8,1,-3,0]],"mat":"body","at":[0,0,20]}
]
```

Image-derived cavity depths, transitions and radii are estimates. Matching the
exterior dimensions does not validate connector clearance or physical fit.

### Experience and evaluation history

The optional experience library stores short written lessons independently of
geometry. It does not train the underlying model. Keep the library on trusted
local storage. In the commands below, RUN is a completed URL import directory
with metadata, extracted features and a reviewed result.

```sh
cd prototypes/import-lab
python3 experience.py MEMORY propose RUN
python3 evaluate_experience.py MEMORY NEW_OUTPUT URL_1 URL_2 URL_3
python3 experience.py MEMORY summary
python3 experience.py MEMORY approve LESSON_ID
python3 url_import.py NEW_OUTPUT_2 URL --experience MEMORY
```

Proposals cite an exact excerpt of a past visual review and its source product.
A matching quote establishes provenance only. Check the advice against the
photos before approving it. The standard importer uses only approved lessons,
logs the selected result and review history under `runs/`, then proposes up to
two lessons for `pending/`. Omitting the flag disables both reading and writing.
The optional component library is a separate flag.

The explicit evaluator tests one pending lesson per product against an
independent baseline. It researches each URL once, reuses the same references,
disables geometry examples and alternates anonymous candidate order. It skips
products without a match. It excludes a lesson's own source using normalized
page URLs and product names. Check aliases and variants when curating tests.
Both runs can make two full revisions. Generated drawings are stochastic.
Pair judgments favor A on ties. Generation scores and pair preferences are
different measures and may disagree.

The evaluator commits comparisons after the batch so outcomes cannot affect
later candidates. The local history uses content hashes to deduplicate identical
records. Each normalized product URL counts once per lesson by net preference.
The experimental default requires three distinct products and at least two
thirds wins for eligibility. Approval remains manual. Two thirds losses over
at least three products suppress the lesson during retrieval. These thresholds
are screening heuristics, not statistical confidence or verification of fit.

# Chassis import experiment

Run `npm run dev` and open `/prototypes/case-lab/`. Drag to rotate both cases in the same light, choose a fixed view, or toggle the existing Premium PC Mount fixture. The main app and saved setups are unchanged.

Open `/prototypes/case-lab/?case=evo` for the [Lian Li O11 Dynamic EVO](https://lian-li.com/product/o11-dynamic-evo/) comparison. The default fixture is the Fractal North.

## Corsair 4000D Airflow comparison

Open `/prototypes/case-lab/?case=4000d-airflow` and select Front. The left catalog model uses diagonal pairs. The right GLB uses a lattice inferred from [Corsair’s front image](https://assets.corsair.com/image/upload/f_auto%2Cq_auto/v1665114902/akamai/pdp/4000-series/4000d-airflow/images/corsair_4000d_web_ortho_3_front_black_airflow_v2-min-p-2000.png). The estimated 12 mm pitch and 1.9 mm metal ribs are documented in `corsair.ts`. The two vertical expansion slots and sail emblem are omitted.

For either grille, `pitch` is cell spacing in mm and `rotation` is a counterclockwise quarter turn in degrees (0, 90, 180 or 270). Use `triangle` for one triangle, `paired` for opposing right triangles or `lattice` for equilateral triangles meeting at six-way junctions. Single and paired triangles accept `alternate` values of `rows`, `columns` or `checkerboard`. Paired and lattice patterns accept `web` for rib thickness in mm. Optional `margin` values x and y reserve a solid perimeter in mm. Bordered patterns use one baked texture capped at 1024 pixels per axis.

## H5 Flow comparison

Open `/prototypes/case-lab/?case=h5-flow` for the standard black [NZXT H5 Flow (2024)](https://support.nzxt.com/hc/en-us/articles/40225168535451-H5-Flow-2024-Specs). The generated sample uses the supplied one front and one rear fan. The catalog sample has three front fans. Both use 225 × 465 × 430 mm including feet. The body depth, feet, 4 mm glass thickness, borders, 74 mm lower section and perforation spacing are estimates. The front lettering uses procedural plain text. The grille texture represents holes visually and does not model airflow or cutouts.

Tower recipes can set each optional `exterior` field independently. Supply `front` and zero slats for a mesh face. Set `base.height` to shorten the glass and `base.vent` to add lower ventilation. Both grilles accept round, triangular or slot patterns with a pitch in mm and a hex color. Set separate vertical and horizontal glass borders with `border`, rectangular supports with `feet`, and up to 16 uppercase letters or spaces with `badge`. See `h5.ts` for the measurements.

## Choosing an architecture

The recipe selects a layout explicitly. There is no model name matching. Version 1 retains the North field set, including unused finish and slat dimensions. Set slats, shroud height and front fan count to zero for all three alternatives.

- `tower` (default) uses a slatted or mesh intake, ATX tray and lower PSU shroud.
- `panoramic` uses two panes, a second PSU chamber, low front I/O and ten 120 mm fan positions. The EVO trial uses normal orientation, black O11DEX, 285 × 459 × 465 mm, 4 mm glass, eight slots and stock I/O. The 360 mm cooler and fans are a sample build. The 22 mm foot height, 11 mm rear projection, divider, fan offsets, trim, cabling and port positions are estimates. Compare the exported model with the catalog using the same camera. Neither is a physical fit guarantee.
- `compact-itx` places a 170 mm square board above a horizontal graphics card and a front SFX power supply.
- `open-frame` requires zero glass thickness and uses exposed rails with an ATX tray and bottom PSU.

The last two are generic test fixtures with simplified details. See `tests/evoTrial.test.ts` for inputs. No specific retail case has been verified for those layouts.

## North measurement and rendering experiment

A language model read Fractal's [North product sheet](https://assets.fractal-design.com/files/uxzbxy2o/production/23a01a08f4b1cecd7b3efda20f85d8dcee09d891.pdf) and supplied the data in `north.json`. It also wrote the procedural renderer specifically for this type of tower. The renderer takes no catalog geometry as input. This is a local feasibility test, with no live inference service, URL ingestion, user uploads or cloud storage. Do not accept untrusted recipes without stronger schema and geometry validation.

The left side renders the current catalog component. The right side generates a populated case locally, exports it as binary glTF and displays the reloaded file. The viewer checks mesh count, triangle count and bounds on reload. The mount is excluded from both measurements and the downloaded GLB. The right side uses an illustrative ATX build with four memory modules, a top 240 mm liquid cooler, a triple-fan graphics card, an extra rear fan, PSU and power leads. Dimensions and routing for this sample hardware are estimates. It is not supplied with the retail chassis. The layout follows the tray, shroud, lid and rear wall, rejecting unsupported clearances.

The viewer starts in Glass view. Studio glass uses the catalog shader with the view direction corrected for the rotating models. GLB glass shows the actual exported panel on the right, with standard transparent material. Panel off hides both panes for inspection. RGB toggles emissive accents on the right and regenerates the download. It does not simulate light bounce. The download always includes its panel. The two models have different internal hardware, so this compares visual detail and placement rather than particular parts.

## Measurement notes

- Page 6 gives 215 × 469 × 447 mm in width, height, depth order including protrusions. The chassis alone is 215 × 450 × 433.5 mm. The 19 mm height difference is allocated to feet and the 13.5 mm depth difference to rear screws. These allocations are estimates. Glass thickness is 3 mm. The stated 7.7 kg is the empty case weight.
- Page 5 gives the included front fans, slots and front ports. Page 1 shows ten slats on the shared North fascia. Slat dimensions, grain, finish, glass tint, rim, vent pitch, foot locations and internal offsets are estimated. Rear ports are illustrative. No imported manufacturer artwork.
- The catalog and generated bounds agree at 0.001 mm display precision. This is a check against supplied dimensions, not a manufacturing tolerance or independent physical measurement. Pane depth is 341 mm in the catalog and 351.5 mm in the recipe. The mount check only verifies that the modeled base pads reach the chassis floor and clear the feet. Actual loaded weight, wiring, top contact, cable exits and real-world fit remain unverified.
- Before generalizing, freeze the renderer and evaluate a different chassis from an independently generated recipe. Compare to dimensioned drawings and photographs. The prototype batches static boxes by material inside each component before export.

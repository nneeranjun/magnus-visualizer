# Model verification

Run `npm run test:models` for fast feedback on peripherals, cables, export, speakers, webcams and PC mounts. Use the closest tests for other families, then run the full checks in `AGENTS.md`. The production build checks the TypeScript coverage of the catalog fixtures.

## Measure the implementation

- Derive expected installed dimensions independently from the source and assembly. Keep explicit targets in the tests. Avoid recomputing the expected size with the function under test.
- Use `tests/helpers/modelScene.ts` with the actual scene component. It mounts React Three Fiber without WebGL, updates world transforms and measures vertices in millimetres. It stubs label painting. Register additional Three.js primitives only when needed. It cannot verify appearance.
- `tests/tabletopScale.test.tsx` exercises registered models on a desk with a mat and, where supported, a shifted riser. Magnetic models must meet the underside even with the mat installed. Check the base plane, each extent, placement origin, exported bounds, hover name, drag section, socket and share round trip. The 0.05 mm default is a numerical tolerance for model agreement. It says nothing about physical manufacturing precision.
- Check published subassemblies separately when the whole installation differs. For a supported device compare the base to the usable surface and the complete envelope to neighboring hardware. Test an intentionally obstructed placement as well as a legal one.
- `meshCost(modelSnapshot(group))` measures exported meshes and triangles. Existing family budgets are rounded from current models. Compare each variant with its existing family budget. If an increase is justified, record the measured difference and check a narrow viewport before updating its budget. GPU draw calls require separate profiling.
- For wired accessories test the socket center, exit direction and rounded path through the slot. Follow `tests/tabletopCables.test.ts` for the lid gap and tray boundaries. Test the device and its parent at both travel limits.

## Review in a real renderer

Use the same saved setup, camera, finish and viewport for each before/after pair. For a new model, start from the same desk with that device absent. Include enough desk context to judge scale, a close view of the identifying details and a rear or underside view for connectors or mounts. Inspect desktop and narrow WebGL 2 views. Check for floating feet, clipping, fighting surfaces, mirrored text and unreadable dark finishes.

Try the smallest applicable desk with multiple devices. Check model switching, removal of a supporting parent, blocked placement, camera preservation and undo. For persisted changes also reload, share and clone. Cover the relevant minimum and maximum positions, finishes, tray and riser. For motion, capture the complete gesture and its result.

When a PR is requested, follow `.github/pull_request_template.md` and the evidence rules in `AGENTS.md`. Include the exact product and source pages, dimensions and their scope, any missing measurements, reproducible steps, captures and check results. Distinguish model agreement, visual inspection and physically verified fit.

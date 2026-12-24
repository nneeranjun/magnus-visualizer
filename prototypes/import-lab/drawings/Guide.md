# Chassis drawings, version 2

The five JSON files are GPT-6 assisted examples based on manufacturer photographs, with a manual review and revision pass. Each source URL identifies the target product. The drawings are independent of the production catalog. These examples model stock chassis rather than populated sample builds. They do not represent a blind API benchmark. The old classifier still emits version 1.

To render a drawing from the repository root after installing the import lab dependencies, use a fresh output directory. The renderer writes five PNGs, a GLB and metrics after reloading the GLB.

```sh
output=$(mktemp -d)
cp prototypes/import-lab/drawings/y70.json "$output/recipe.json"
node prototypes/import-lab/render.cjs "$output"
```

## Instructions for a vision model

Return one JSON object matching the Drawing type in ../geometry/index.ts. Use the exact verified name, manufacturer HTTPS source and published width, height and depth in mm. The source is metadata only. Work from the same product revision and finish. Match the silhouette and visible openings first. Infer panel offsets from the photos. Omit optional parts and keep all geometry within the envelope. Present uncertainties separately. Inspect the five rendered views against the original photos and return a corrected drawing for another validation pass.

- World origin is the bottom centre. X goes right, Y up, Z toward the front. The left wall lies at negative X. Use millimetres throughout.
- Define materials by identifier with [hex color, roughness, metalness, opacity]. Use lowercase identifiers starting with a letter and up to 32 characters including digits and underscores.
- Supply definitions as a map of identifiers to arrays of parts. Supply parts as a nonempty array. Each part has exactly one operation. Use group for child arrays or use for a definition name. Give every primitive a mat identifier.
- box takes [width,height,depth]. cylinder takes [radius,length] along local Z. Both are centred. profile is an ordered, simple XY polygon of 3 to 64 points, extruded symmetrically by depth. Optional cutouts are up to 16 nonoverlapping internal rectangles given as [centreX,centreY,width,height].
- grid is a thin open sheet in XY. Choose pattern round, lattice or slot. Supply [width,height,columns,rows,openingRatio] with a ratio from 0.1 to 0.97.
- All parts accept at [x,y,z] and rot [x,y,z] in XYZ Euler degrees. Both default to zero. Optional repeat [count,dx,dy,dz,rx,ry,rz] adds translation and rotation increments in the parent frame per copy starting at zero. Repeat a group containing an offset part for a radial array.
- Keep JSON under 256 KiB, with at most 32 materials, 64 referenced definitions, 12 nested levels, 256 copies per repeat, 4096 expanded nodes and 380000 triangles. No network resources, expressions, code or arbitrary shaders.

The renderer checks bounds and budgets. Reviewers must still inspect self-intersections, cutout placement, wall thickness, clearances and internal support. Only the external envelope is checked against the supplied measurements. Fan positions, trim, mesh, mounting points, badges and finishes are approximations. No brand artwork or photos are packaged. These models have not been validated for the MAGNUS PC mount.

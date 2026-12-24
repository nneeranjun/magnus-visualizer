import * as T from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

type Lobe = [number, number, number, number, number, number];
export type Blend = { blend: Lobe[]; smooth: number };

// Sample a smooth union in a padded, uniform world-space grid. Negative
// values outside the body give marching cubes outward-facing normals.
export function blendedBody({ blend, smooth }: Blend) {
  if (
    !Array.isArray(blend) ||
    !blend.length ||
    blend.length > 12 ||
    !Number.isFinite(smooth) ||
    smooth < 0.05 ||
    smooth > 80
  )
    throw Error('Invalid blend count or smoothing');
  const bounds = new T.Box3();
  for (const row of blend) {
    if (
      !Array.isArray(row) ||
      row.length !== 6 ||
      row.some((n, i) => !Number.isFinite(n) || Math.abs(n) > 1200 || (i >= 3 && n < 0.5))
    )
      throw Error('Blend requires [x,y,z,rx,ry,rz] with positive radii');
    const [x, y, z, a, b, c] = row;
    bounds.expandByPoint(new T.Vector3(x - a, y - b, z - c));
    bounds.expandByPoint(new T.Vector3(x + a, y + b, z + c));
  }
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  const resolution = 56,
    step = (longest + 2 * smooth) / (resolution - 6);
  if (blend.some((row) => Math.min(...row.slice(3)) < step))
    throw Error('Blend lobes too thin for sampling; use a loft');
  const material = new T.MeshBasicMaterial();
  const grid = new MarchingCubes(resolution, material, false, false, 60000);
  grid.isolation = 0;
  let index = 0;
  for (let k = 0; k < resolution; k++) {
    const z = center.z + (k - resolution / 2) * step;
    for (let j = 0; j < resolution; j++) {
      const y = center.y + (j - resolution / 2) * step;
      for (let i = 0; i < resolution; i++) {
        const x = center.x + (i - resolution / 2) * step;
        let field = -Infinity;
        for (const [cx, cy, cz, a, b, c] of blend) {
          const d =
            (1 - Math.sqrt(((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 + ((z - cz) / c) ** 2)) *
            Math.min(a, b, c);
          const h = Math.max(0, smooth - Math.abs(field - d));
          field = Math.max(field, d) + (h * h) / (4 * smooth);
        }
        grid.field[index++] = field;
      }
    }
  }
  grid.update();
  material.dispose();
  grid.geometry.dispose();
  if (!grid.count || grid.count > 180000) throw Error('Blend mesh budget exceeded');
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(grid.positionArray.slice(0, grid.count * 3), 3),
  );
  geometry.setAttribute(
    'normal',
    new T.BufferAttribute(grid.normalArray.slice(0, grid.count * 3), 3),
  );
  geometry.normalizeNormals();
  // Sampling and blending can move extrema. Fit to the exact lobe envelope.
  geometry.computeBoundingBox();
  const measured = geometry.boundingBox!.getSize(new T.Vector3());
  const origin = geometry.boundingBox!.getCenter(new T.Vector3());
  geometry.translate(-origin.x, -origin.y, -origin.z);
  geometry.scale(size.x / measured.x, size.y / measured.y, size.z / measured.z);
  return geometry.translate(center.x, center.y, center.z);
}

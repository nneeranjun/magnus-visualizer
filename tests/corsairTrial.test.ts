import { Box3, DataTexture, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { it, expect } from 'vitest';
import type { Grille } from '../prototypes/case-lab/architecture';
import { grilleHole } from '../prototypes/case-lab/exterior';
import { corsair4000D } from '../prototypes/case-lab/corsair';
import { buildCase } from '../prototypes/case-lab/generate';
import { batchPanels } from '../prototypes/case-lab/batch';

const lattice: Grille = { pattern: 'lattice', pitch: 12, web: 1.9, color: '#444444' };
it('separates six openings with six ribs around a lattice junction', () => {
  const step = 6 * Math.sqrt(3);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    expect(grilleHole(lattice, step + 4 * Math.cos(angle), 12 + 4 * Math.sin(angle))).toBe(i % 2 === 0);
  }
  expect(grilleHole(lattice, step - 1.2, 6)).toBe(true);
  expect(grilleHole({ ...lattice, web: 3 }, step - 1.2, 6)).toBe(false);
  expect(grilleHole(lattice, 2, 1)).toBe(true);
  expect(grilleHole(lattice, 2, 1, 1)).toBe(false);
});
it('rotates and alternates cells on each axis', () => {
  const pair: Grille = { ...lattice, pattern: 'paired' };
  expect(grilleHole(pair, 3, 3)).toBe(true);
  expect(grilleHole({ ...pair, rotation: 90 }, 3, 3)).toBe(false);
  for (const alternate of ['columns', 'rows', 'checkerboard'] as const) {
    const spec = { ...pair, alternate };
    expect(grilleHole(spec, 15, 3)).toBe(alternate === 'rows');
    expect(grilleHole(spec, 3, 15)).toBe(alternate === 'columns');
    expect(grilleHole(spec, 15, 15)).toBe(alternate === 'checkerboard');
  }
});
it('keeps the 4000D dimensions and a solid margin around the exported pattern', () => {
  const root = batchPanels(buildCase(JSON.parse(JSON.stringify(corsair4000D))));
  const size = new Box3().setFromObject(root, true).getSize(new Vector3());
  expect(size.multiplyScalar(1000).toArray().map(Math.round)).toEqual([230, 466, 453]);
  const mesh = root.getObjectByName('Front grille');
  if (!(
    mesh instanceof Mesh &&
    mesh.material instanceof MeshStandardMaterial &&
    mesh.material.map instanceof DataTexture
  ))
    throw Error('Missing grille');
  const { data, width, height } = mesh.material.map.image;
  if (!data) throw Error('Missing grille pixels');
  const row = Math.floor(height / 2);
  const first = Array.from({ length: width }, (_, i) => data[(row * width + i) * 4]).findIndex(
    (n) => n === 35,
  );
  expect((first * 194) / width).toBeGreaterThan(24);
  expect((first * 194) / width).toBeLessThan(30);
});
it('rejects unsupported grids and margins before allocating the grille texture', () => {
  for (const patch of [
    { pitch: 0 },
    { rotation: 45 },
    { alternate: 'rows' },
    { web: 8 },
    { margin: { x: 100, y: 0 } },
  ]) {
    const front = { ...lattice, ...patch } as Grille;
    expect(() => buildCase({ ...corsair4000D, exterior: { front } })).toThrow(/grille/);
  }
});

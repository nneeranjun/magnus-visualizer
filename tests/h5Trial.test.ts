import { Box3, Mesh, DataTexture, MeshStandardMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { batchPanels } from '../prototypes/case-lab/batch';
import { buildCase } from '../prototypes/case-lab/generate';
import { h5Flow } from '../prototypes/case-lab/h5';
import { sidePanel } from '../prototypes/case-lab/exterior';
import type { TowerExterior } from '../prototypes/case-lab/architecture';

it('reconstructs the H5 Flow envelope with a mesh-only intake and stock fan count', () => {
  const root = buildCase(JSON.parse(JSON.stringify(h5Flow)));
  root.updateMatrixWorld(true);
  const bounds = (name: string) => new Box3().setFromObject(root.getObjectByName(name)!, true);
  const size = (box: Box3) =>
    box
      .getSize(new Vector3())
      .multiplyScalar(1000)
      .toArray()
      .map((n) => +n.toFixed(3));
  expect(size(bounds('Foot'))).toEqual([40, 20, 54]);
  expect(size(bounds('Tempered glass'))).toEqual([4, 371, 416]);
  expect(bounds('Tempered glass').min.y).toBeCloseTo(0.094, 6);
  expect(bounds('Lower side panel').max.y).toBeCloseTo(0.094, 6);
  expect(sidePanel(h5Flow)).toMatchObject({ vertical: 7, horizontal: 9, center: 279.5 });
  expect(bounds('Manufacturer label').min.z).toBeGreaterThan(bounds('Front grille').max.z);
  for (const [name, count] of Object.entries({
    'Fan ring': 1,
    'Rear exhaust fan': 1,
    'Walnut slat': 0,
    Foot: 4,
    'PCI slot': 7,
    'USB A': 1,
    'USB C': 1,
    Audio: 1,
  }))
    expect(root.children.filter((o) => o.name === name)).toHaveLength(count);
  const box = new Box3().setFromObject(batchPanels(root), true);
  expect(box.min.y).toBeCloseTo(0, 6);
  expect(size(box)).toEqual([225, 465, 430]);
  for (const name of ['Front grille', 'PSU intake']) {
    const mesh = root.getObjectByName(name) as Mesh;
    if (!(mesh.material instanceof MeshStandardMaterial) || !(mesh.material.map instanceof DataTexture))
      throw Error('Missing grille texture');
    expect(mesh.material.map.image.data).toContain(35);
    expect(mesh.material.map.image.data).toContain(255);
  }
});

it('keeps mesh, foot shape, lettering and lower vent independent of model name', () => {
  const model = buildCase({
    ...h5Flow,
    name: 'Example',
    exterior: { front: { pattern: 'triangle', pitch: 10, color: '#222222' } },
  });
  expect(model.getObjectByName('Front grille')).toBeDefined();
  expect(model.getObjectByName('Brass collar')).toBeDefined();
  expect(model.getObjectByName('Manufacturer label')).toBeUndefined();
  expect(model.getObjectByName('PSU intake')).toBeUndefined();
});

it('rejects invalid perforation pitches, text, overlapping supports and oversized panels', () => {
  const invalid: TowerExterior[] = [
    { front: { pattern: 'slot', pitch: 0, color: '#112233' } },
    { base: { height: 100 } },
    { badge: { text: '<html>', height: 10, bottom: 10 } },
    { feet: { width: 45, depth: 56, insetX: 20, insetZ: 36 } },
    { border: { vertical: 9, horizontal: 190 } },
  ];
  for (const fields of invalid)
    expect(() => buildCase({ ...h5Flow, exterior: { ...h5Flow.exterior, ...fields } })).toThrow();
});

import { Box3, Mesh, Vector3, type Group } from 'three';
import { expect, it } from 'vitest';
import { evoTrial } from '../prototypes/case-lab/evo-trial';
import { buildCase } from '../prototypes/case-lab/generate';
import { batchPanels } from '../prototypes/case-lab/batch';
import type { Recipe } from '../prototypes/case-lab/architecture';
import north from '../prototypes/case-lab/north.json';

function bounds(root: Group, name: string) {
  return new Box3().setFromObject(root.getObjectByName(name)!, true);
}
function envelope(input: Recipe, expected: number[]) {
  const model = buildCase(JSON.parse(JSON.stringify(input)));
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(batchPanels(model.clone()), true);
  expect(box.min.y).toBeCloseTo(0, 6);
  expect(
    box
      .getSize(new Vector3())
      .multiplyScalar(1000)
      .toArray()
      .map((n) => Number(n.toFixed(3))),
  ).toEqual(expected);
  return model;
}

it('builds the published EVO envelope and glass without tower workarounds', () => {
  for (const rgb of [true, false]) {
    const root = buildCase(evoTrial, rgb);
    root.updateMatrixWorld(true);
    for (const [name, count] of Object.entries({
      'PCI slot': 8,
      'Walnut slat': 0,
      'PSU shroud': 0,
      'USB A': 2,
      'USB C': 1,
      Audio: 1,
    })) {
      expect(root.children.filter((o) => o.name === name)).toHaveLength(count);
    }
    expect(bounds(root, 'Tempered glass').getSize(new Vector3()).x).toBeCloseTo(0.004, 6);
    expect(bounds(root, 'Front glass').getSize(new Vector3()).z).toBeCloseTo(0.004, 6);
    expect(bounds(root, 'USB A').max.y).toBeLessThan(bounds(root, 'Floor').min.y);
  }
  expect(envelope(evoTrial, [285, 459, 465]).children.filter((o) => o.userData.panel)).toHaveLength(2);
});
it('keeps the PSU behind the tray and clears all eight slots and both intake banks', () => {
  const model = buildCase(evoTrial);
  model.updateMatrixWorld(true);
  const part = (name: string) => bounds(model, name);
  expect(part('Power supply').min.x).toBeGreaterThan(part('Motherboard tray').max.x);
  expect(part('Power supply').max.x).toBeLessThan(part('Steel side').min.x);
  for (const slot of model.children.filter((o) => o.name === 'PCI slot')) {
    expect(part('PSU opening').intersectsBox(new Box3().setFromObject(slot, true))).toBe(false);
  }
  for (const name of ['Side intake', 'Bottom intake']) {
    expect(model.getObjectByName(name)!.children).toHaveLength(3);
    for (const other of ['Graphics card', 'Power supply', 'ATX motherboard', 'Liquid cooler']) {
      // A single cooler box includes the empty space between the pump and radiator.
      const bank = part(name);
      model.getObjectByName(other)!.traverse((mesh) => {
        if (mesh instanceof Mesh)
          expect(bank.intersectsBox(new Box3().setFromObject(mesh, true)), name + ' vs ' + other).toBe(false);
      });
    }
  }
  expect(part('Graphics card').max.y).toBeLessThan(part('Liquid cooler').min.y);
  expect(part('Bottom intake').min.y).toBeGreaterThan(part('Floor').max.y);
  expect(part('Power leads').min.x).toBeGreaterThan(part('Tempered glass').max.x);
});

it('builds distinct open-frame and compact assemblies without scaling the board', () => {
  const open = envelope(
    { ...evoTrial, architecture: 'open-frame', published: { ...north.published, frontFans: 0, glass: 0 } },
    [215, 469, 447],
  );
  expect(open.getObjectByName('ATX motherboard')).toBeDefined();
  expect(open.getObjectByName('Tempered glass')).toBeUndefined();
  const mini = envelope(
    {
      ...evoTrial,
      architecture: 'compact-itx',
      published: {
        ...evoTrial.published,
        width: 180,
        height: 270,
        depth: 350,
        bodyHeight: 250,
        bodyDepth: 340,
        slots: 2,
      },
    },
    [180, 270, 350],
  );
  expect(bounds(mini, 'Mini-ITX motherboard').getSize(new Vector3()).y).toBeCloseTo(0.17);
  expect(bounds(mini, 'Power supply').intersectsBox(bounds(mini, 'Graphics card'))).toBe(false);
});
it('rejects unknown architectures, incompatible tower inputs and inadequate clearance', () => {
  expect(() => buildCase({ ...evoTrial, architecture: 'other' } as unknown as Recipe)).toThrow();
  expect(() => buildCase({ ...evoTrial, architecture: 'tower' })).toThrow();
  expect(() => buildCase({ ...evoTrial, published: { ...evoTrial.published, width: 215 } })).toThrow();
});

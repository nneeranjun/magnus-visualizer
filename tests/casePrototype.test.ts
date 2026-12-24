import { deskIds } from '../src/catalog';
import { defaultPcMount, pcMountGeometry, pcCases } from '../src/pcMount';
import { batchPanels } from '../prototypes/case-lab/batch';
import { Box3, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { buildCase } from '../prototypes/case-lab/generate';
import recipe from '../prototypes/case-lab/north.json';

it('reconstructs the North TG published envelope from a serialized recipe', () => {
  const model = buildCase(JSON.parse(JSON.stringify(recipe)));
  const bounds = new Box3().setFromObject(model, true);
  const size = bounds.getSize(new Vector3()).multiplyScalar(1000);
  expect(size.toArray().map((x) => Number(x.toFixed(3)))).toEqual([215, 469, 447]);
  expect(bounds.min.y).toBeCloseTo(0, 6);
  for (const [part, count] of Object.entries({
    'PCI slot': 7,
    'Fan ring': 2,
    'USB A': 2,
    'USB C': 1,
    Audio: 2,
    Foot: 4,
    'Walnut slat': 10,
  }))
    expect(model.children.filter((o) => o.name === part)).toHaveLength(count);
});
it('rejects unsupported versions and excessive repeat counts before allocating geometry', () => {
  expect(() => buildCase({ ...recipe, version: 2 })).toThrow();
  expect(() => buildCase({ ...recipe, estimated: { ...recipe.estimated, slats: 100000 } })).toThrow();
});

it('puts the North chassis on both support pads without touching its feet', () => {
  const model = buildCase(recipe);
  model.updateMatrixWorld(true);
  const floor = new Box3().setFromObject(model.getObjectByName('Floor')!, true);
  for (const leg of ['left', 'right'] as const) {
    const { tower, parts } = pcMountGeometry(deskIds[0], {
      ...defaultPcMount,
      leg,
      model: 'north',
      ...pcCases.north.dimensions,
    });
    const pads = parts.filter((p) => p.name === 'Base pad');
    expect(pads).toHaveLength(2);
    for (const p of pads) {
      const pad = new Box3().setFromCenterAndSize(
        new Vector3(...p.at)
          .sub(new Vector3(...tower.at))
          .add(new Vector3(0, tower.size[1] / 2, 0))
          .multiplyScalar(0.001),
        new Vector3(...p.size).multiplyScalar(0.001),
      );
      expect(pad.max.y).toBeCloseTo(floor.min.y, 6);
      expect(pad.min.x).toBeGreaterThan(floor.min.x);
      expect(pad.max.x).toBeLessThan(floor.max.x);
      for (const foot of model.children.filter((o) => o.name === 'Foot'))
        expect(pad.intersectsBox(new Box3().setFromObject(foot, true))).toBe(false);
    }
  }
});

it('keeps illustrative hardware inside the North and below its roof', () => {
  const model = buildCase(recipe);
  model.updateMatrixWorld(true);
  const bounds = (name: string) => new Box3().setFromObject(model.getObjectByName(name)!, true);
  for (const name of [
    'ATX motherboard',
    'Graphics card',
    'Liquid cooler',
    'Rear exhaust fan',
    'DDR memory',
    'Power supply',
    'Power leads',
  ]) {
    const part = bounds(name);
    expect(part.min.x).toBeGreaterThan(bounds('Tempered glass').max.x);
    expect(part.max.x).toBeLessThan(bounds('Steel side').min.x);
    expect(part.min.y).toBeGreaterThan(bounds('Floor').max.y);
    expect(part.max.y).toBeLessThan(bounds('Roof').min.y);
    expect(part.min.z).toBeGreaterThanOrEqual(bounds('Rear').max.z - 1e-8);
    expect(part.max.z).toBeLessThan(bounds('Fan ring').min.z);
  }
  expect(bounds('Graphics card').min.y).toBeGreaterThan(bounds('Shroud lid').max.y);
  expect(bounds('Graphics card').max.y).toBeLessThan(bounds('Liquid cooler').min.y);
  expect(bounds('Graphics card').max.y).toBeLessThan(bounds('Rear exhaust fan').min.y);
});

it('keeps geometry and glass when RGB is switched off and panels are batched', () => {
  const metrics = [true, false].map((rgb) => {
    const model = buildCase(recipe, rgb);
    const bounds = new Box3().setFromObject(model, true);
    batchPanels(model);
    const after = new Box3().setFromObject(model, true);
    expect(bounds.min.distanceTo(after.min)).toBeLessThan(1e-7);
    expect(bounds.max.distanceTo(after.max)).toBeLessThan(1e-7);
    const glass = model.getObjectByName('Tempered glass') as Mesh;
    expect(glass.userData.panel).toBe(true);
    expect(glass.material).toMatchObject({ transparent: true, opacity: 0.2 });
    let lit = 0,
      meshes = 0,
      triangles = 0;
    model.traverse((m) => {
      if (m instanceof Mesh) {
        if (m.material.emissive.getHex()) lit++;
        meshes++;
        triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
      }
    });
    expect(lit > 0).toBe(rgb);
    expect(meshes).toBeLessThan(300);
    return { meshes, triangles };
  });
  expect(metrics[0]).toEqual(metrics[1]);
});

it('rejects a case too short for the full-size internal assembly', () => {
  expect(() =>
    buildCase({ ...recipe, published: { ...recipe.published, bodyHeight: 370, height: 389 } }),
  ).toThrow(/space/);
});

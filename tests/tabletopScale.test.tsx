import { Vector3, type Object3D } from 'three';
import { expect, test } from 'vitest';
import { getDesk } from '../src/catalog';
import { registry, supportsRiser } from '../src/devices';
import { deskLaptops, verticalStand } from '../src/devices/laptops';
import type { DeviceSpec, DimensionsMm } from '../src/devices/spec';
import { magpadPreview } from '../src/magpad';
import { riserSpec } from '../src/riser';
import { defaultSetup, parseSetup, type Setup } from '../src/setup';
import { modelSnapshot } from '../src/sharing/exportModel';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { productNames } from '../src/studio';
import { deviceKinds, devicePositions, footprint, tabletop, type DeviceKind } from '../src/tabletop';
import { tabletopCableRoutes } from '../src/tabletopCableRoutes';
import TabletopScene from '../src/TabletopScene';
import { boundsMm, expectDimensions, expectMm, meshCost, withModelScene } from './helpers/modelScene';

// Independent installed dimensions. A new catalog entry must get a measured target,
// including feet, front controls, stand and any change in orientation.
const installed = {
  audioInterface: {
    scarlett: { width: 180, depth: 117, height: 47.5 },
    m2: { width: 190.5, depth: 124.66, height: 46.45 },
  },
  hub: {
    element: { width: 114, depth: 70, height: 18 },
    owc: { width: 178, depth: 78, height: 22 },
    ts4: { width: 42, depth: 113.4, height: 141 },
  },
  laptop: {
    macbook14: { width: 93, depth: 312.6, height: 233.2 },
    macbook16: { width: 93, depth: 355.7, height: 260.1 },
  },
} satisfies { [K in DeviceKind]: Record<keyof (typeof tabletop)[K], DimensionsMm> };

// Rounded up from the largest existing export per family. Review intentional
// increases alongside the corresponding visual detail and mobile preview.
const budgets = {
  laptop: { meshes: 20, triangles: 10000 },
  hub: { meshes: 110, triangles: 48000 },
  audioInterface: { meshes: 100, triangles: 27000 },
} satisfies Record<DeviceKind, { meshes: number; triangles: number }>;

function checkSpec(spec: DeviceSpec) {
  expect(new URL(spec.source).protocol).toBe('https:');
  expect(spec.name.trim()).not.toBe('');
  expect(spec.note.trim()).not.toBe('');
  for (const length of [spec.width, spec.depth, spec.height]) {
    expect(Number.isFinite(length) && length > 0).toBe(true);
  }
}

function checkParts(group: Object3D, setup: Setup) {
  if (setup.audioInterface?.model === 'm2') {
    // The M2's source gives the enclosure only.
    const parts = group.getObjectsByProperty('isMesh', true).map(boundsMm);
    const volume = (box: (typeof parts)[number]) => {
      const { x, y, z } = box.getSize(new Vector3());
      return x * y * z;
    };
    const chassis = parts.reduce((a, b) => (volume(a) > volume(b) ? a : b));
    expectDimensions(chassis, { width: 190.5, depth: 107.95, height: 44.45 });
  }
  if (setup.laptop) {
    const spec = deskLaptops[setup.laptop.model];
    expectDimensions(boundsMm(group.getObjectByName('closed-desk-laptop')!), {
      width: spec.height,
      depth: spec.width,
      height: spec.depth,
    });
    checkSpec(verticalStand);
    const stand = boundsMm(group.getObjectByName('bookarc-flex-stand')!).getSize(new Vector3());
    expectMm(stand.x, verticalStand.depth, 'stand width');
    expectMm(stand.z, verticalStand.width, 'stand depth');
    expectMm(stand.y, verticalStand.height, 'stand arch', 0.5);
  }
}

function checkCable(group: Object3D, setup: Setup, kind: DeviceKind) {
  const routes = tabletopCableRoutes(setup);
  const sockets = group.getObjectsByProperty('isGroup', true).filter((o) => o.userData.cableSocket);
  if (!registry[kind].rearLead) {
    expect(routes).toHaveLength(0);
    return;
  }
  expect(routes).toHaveLength(1);
  expect(sockets).toHaveLength(1);
  const { port } = routes[0];
  const center = sockets[0].getWorldPosition(new Vector3()).multiplyScalar(1000);
  expectMm(center.x, port.x, 'socket X');
  expectMm(center.y, port.y, 'socket Y');
  expectMm(boundsMm(sockets[0]).min.z, port.z, 'rear socket face');
}

for (const kind of deviceKinds) {
  for (const [model, expected] of Object.entries(installed[kind])) {
    const surfaces = supportsRiser(kind) ? ['desk', 'riser'] : ['desk'];
    test.each(surfaces)('%s placement and scale of ' + model, async (surface) => {
      const raised = surface === 'riser';
      const setup = parseSetup({
        ...defaultSetup,
        ...(raised ? { riser: { id: riserSpec.id, x: 75 } } : { magpad: { design: 'black' } }),
        [kind]: { model, position: [40, 0], ...(raised && { surface }) },
      });
      const specs: Record<string, DeviceSpec> = tabletop[kind];
      checkSpec(specs[model]);
      expect(sharedSetup(shareHash(setup))).toEqual(setup);
      const placement = devicePositions(setup)[kind]!;
      expect(placement.surface).toBe(surface);
      const f = footprint(setup, kind)!;
      await withModelScene(<TabletopScene setup={setup} />, (scene) => {
        const group = scene.getObjectsByProperty('isGroup', true).find((o) => o.userData.dragSection === kind)!;
        expect(group).toBeDefined();
        expect(productNames[group.name]).toBe(kind);
        const box = boundsMm(group);
        const [x, z] = placement.position;
        expectDimensions(box, expected);
        if (registry[kind].mount.type === 'front-magnet')
          expectMm(box.max.y, -getDesk(setup.deskId).thickness, 'magnetic contact');
        else expectMm(box.min.y, raised ? riserSpec.platformTop : magpadPreview.thickness, 'base');
        expectMm(x - box.min.x, f.left, 'left');
        expectMm(box.max.x - x, f.right, 'right');
        expectMm(z - box.min.z, f.back, 'back');
        expectMm(box.max.z - z, f.front, 'front');
        expectMm(box.max.y - placement.y, f.height, 'clearance');
        checkCable(group, setup, kind);
        checkParts(group, setup);
        const exported = modelSnapshot(group);
        expectDimensions(boundsMm(exported), expected);
        const cost = meshCost(exported);
        expect(cost.meshes).toBeLessThanOrEqual(budgets[kind].meshes);
        expect(cost.triangles).toBeLessThanOrEqual(budgets[kind].triangles);
      });
    });
  }
}

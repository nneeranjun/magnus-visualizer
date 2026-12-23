import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { deskIds, getDesk } from '../src/catalog';
import {
  clearRiserPositions,
  deviceKinds,
  isDeviceKind,
  parseDevice,
  registry,
  type DeviceKind,
} from '../src/devices';
import { defineDevice, type DeviceMount } from '../src/devices/definition';
import { deskGeometry, preview } from '../src/geometry';
import { defaultHanger, hangerPlacement } from '../src/hanger';
import { peripheralPatch, PeripheralDetails, peripheralLabels } from '../src/panels/PeripheralDetails';
import { defaultPcMount, pcMountGeometry } from '../src/pcMount';
import { frontMagnetPosition } from '../src/surfacePlacement';
import { hasCables } from '../src/powerStrip';
import { riserSpec } from '../src/riser';
import { defaultSetup, parseSetup, SCHEMA_VERSION } from '../src/setup';
import { modelSnapshot } from '../src/sharing/exportModel';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { categories, productNames } from '../src/studio';
import { canInstallDevice, devicePositions, moveTableDevice } from '../src/tabletop';
import { tabletopCableRoutes } from '../src/tabletopCableRoutes';
import TabletopScene from '../src/TabletopScene';
import { boundsMm, expectDimensions, expectMm, withModelScene } from './helpers/modelScene';

// Add two unrelated families at the catalog and renderer boundaries only. No test product ships.
vi.mock('../src/devices/registry', async (original) => {
  const { registry } = await original<typeof import('../src/devices/registry')>();
  const { defineDevice } = await import('../src/devices/definition');
  const { Box } = await import('lucide-react');
  const example = {
    name: 'Test product',
    source: 'https://example.invalid/test',
    sourceKind: 'manufacturer',
    scope: 'overall',
    width: 60,
    depth: 40,
    height: 30,
    note: 'Synthetic test dimensions.',
  } as const;
  const common = { icon: Box, since: 25, defaultModel: 'small', side: 'left', edgeInset: 50 } as const;
  return {
    registry: {
      ...registry,
      keypad: defineDevice({
        ...common,
        label: 'Macro keypad',
        groupName: 'test-keypad',
        mount: { type: 'surface', riser: false, rearInset: 10 },
        models: { small: example, oversized: { ...example, width: 5000 } },
        rearLead: () => ({ type: 'usb', name: 'test-lead', port: { x: 0, y: 10, z: -20 } }),
      }),
      hook: defineDevice({
        ...common,
        label: 'Magnetic hook',
        groupName: 'test-hook',
        mount: { type: 'front-magnet' },
        finishes: ['black', 'white'],
        models: { small: example },
      }),
    },
  };
});

vi.mock('../src/devices/models', async (original) => {
  const { deviceModels } = await original<typeof import('../src/devices/models')>();
  function TestModel({ finish }: { finish: string }) {
    return (
      <mesh name={'test-' + finish} position-y={15}>
        <boxGeometry args={[60, 30, 40]} />
        <meshBasicMaterial />
      </mesh>
    );
  }
  return { deviceModels: { ...deviceModels, hook: TestModel, keypad: TestModel } };
});

// The fixtures are deliberately outside the production DeviceKind union.
const keypad = 'keypad' as DeviceKind;
const hook = 'hook' as DeviceKind;
const riser = { id: riserSpec.id, x: 0 };

test('registered families have distinct picking names, valid defaults and readable setup versions', () => {
  const names = deviceKinds.map((kind) => registry[kind].groupName);
  expect(new Set(names).size).toBe(deviceKinds.length);
  for (const kind of deviceKinds) {
    expect(registry[kind].since).toBeLessThanOrEqual(SCHEMA_VERSION);
    expect(isDeviceKind(kind)).toBe(true);
    expect(categories[kind]).toBe('peripherals');
    expect(productNames[registry[kind].groupName]).toBe(kind);
    expect(parseSetup({ ...defaultSetup, ...peripheralPatch(kind, true) })[kind]?.model).toBe(registry[kind].defaultModel);
    expect(
      parseSetup({ ...defaultSetup, version: registry[kind].since - 1, ...peripheralPatch(kind, true) })[kind],
    ).toBeUndefined();
  }
});

test.each(['floor', 'wall', 'room', 'free'])('rejects %s as a registration or a saved surface', (type) => {
  expect(() => defineDevice({ ...registry.hub, mount: { type } as DeviceMount })).toThrow(/attachment/);
  expect(() =>
    parseSetup({ ...defaultSetup, hub: { model: 'element', surface: type, position: [0, 0] } }),
  ).toThrow();
});

test('requires real installed extents, a valid model and a supported socket', () => {
  const family = registry.hub;
  expect(() =>
    defineDevice({ ...family, models: { ...family.models, element: { ...family.models.element, width: NaN } } }),
  ).toThrow(/dimensions/);
  expect(() =>
    defineDevice({ ...family, footprint: () => ({ left: 0, right: 30, back: 20, front: 20, height: 20 }) }),
  ).toThrow(/dimensions/);
  expect(() =>
    defineDevice({ ...family, rearLead: () => ({ name: 'invalid', type: 'usb', port: { x: 0, y: 0, z: 90 } }) }),
  ).toThrow(/socket/);
  expect(() => family.resolve('toString')).toThrow();
  expect(() => parseDevice('hub', { model: 'constructor' })).toThrow();
  expect(() => parseDevice('hub', { model: 'element', position: [0, 0, 0] })).toThrow();
  expect(() => parseDevice('hub', { model: 'element', finish: 'white' })).toThrow();
  expect(isDeviceKind('constructor')).toBe(false);
  expect(parseSetup({ ...defaultSetup, floorLamp: { model: 'new' } })).not.toHaveProperty('floorLamp');
});

test('new desktop-only device gets a menu, blocked options, a constrained drag and a tray lead', async () => {
  const setup = parseSetup({ ...defaultSetup, riser, ...peripheralPatch(keypad, true) });
  expect(peripheralLabels[keypad]).toBe('Macro keypad');
  const html = renderToStaticMarkup(<PeripheralDetails id={keypad} setup={setup} change={() => {}} />);
  expect(html).toContain('Macro keypad model');
  expect(html).toContain('disabled=""');
  expect(html).not.toContain('onto the riser');
  expect(canInstallDevice(setup, keypad, 'oversized')).toBe(false);
  expect(moveTableDevice(setup, keypad, [15, 120], [0, -125])).toEqual({ position: [15, 120] });
  expect(() => parseDevice(keypad, { model: 'small', surface: 'riser', position: [0, 0] })).toThrow();
  const placed = devicePositions(setup)[keypad]!;
  const [x, z] = placed.position;
  expect(hasCables({ ...setup, monitors: { ...setup.monitors, screens: [] } })).toBe(true);
  const [lead] = tabletopCableRoutes(setup);
  expect(lead.name).toBe('test-lead');
  expect(lead.port.toArray()).toEqual([x, placed.y + 10, z - 20]);
  expect(sharedSetup(shareHash(setup))).toEqual(setup);
  await withModelScene(<TabletopScene setup={setup} />, (scene) => {
    const group = scene.getObjectByName('test-keypad')!;
    expect(group.userData.dragSection).toBe(keypad);
    expectDimensions(boundsMm(modelSnapshot(group)), { width: 60, depth: 40, height: 30 });
  });
});

test.each(deskIds)('magnet stays on the underside of %s and avoids occupied parts of the edge', (deskId) => {
  const setup = parseSetup({
    ...defaultSetup,
    deskId,
    riser,
    magpad: {},
    hanger: defaultHanger,
    ...peripheralPatch(hook, true),
  });
  const { front } = deskGeometry(deskId, 0);
  const { width, thickness } = getDesk(deskId);
  expect(devicePositions(setup)[hook]?.y).toBe(-thickness - 30);
  expect(moveTableDevice(setup, hook, [0, -500], [0, -125])).toEqual({ position: [0, front] });
  expect(() => parseDevice(hook, { model: 'small', position: [0, 0], surface: 'riser' })).toThrow();
  const left = moveTableDevice(setup, hook, [-10000, 9999])!.position;
  const right = moveTableDevice(setup, hook, [10000, -9999])!.position;
  expect(left[0] - 30).toBeGreaterThan(-width / 2 + preview.sideRailInset + preview.sideRailWidth);
  expect(right[0] + 30).toBeLessThan(
    width / 2 - preview.controlPanel.centerInset - preview.controlPanel.width / 2,
  );
  const [x] = hangerPlacement(deskId, defaultHanger).anchor;
  const moved = moveTableDevice(setup, hook, [x, front])!.position;
  expect(Math.abs(moved[0] - x)).toBeGreaterThan(60);
  expect(moved[1]).toBe(front);
  expect(tabletopCableRoutes(setup)).toHaveLength(0);
});

test('an attached model follows the desk finish unless overridden and remains attached in the export', async () => {
  for (const finish of [undefined, 'white']) {
    const setup = parseSetup({
      ...defaultSetup,
      finish: 'black',
      hook: { model: 'small', position: [0, -999], finish },
    });
    expect(sharedSetup(shareHash(setup))).toEqual(setup);
    expect(clearRiserPositions(setup)).toEqual({});
    await withModelScene(<TabletopScene setup={setup} />, (scene) => {
      const group = scene.getObjectByName('test-hook')!;
      expect(group.getObjectByName('test-' + (finish ?? 'black'))).toBeDefined();
      const box = boundsMm(modelSnapshot(group));
      expectMm(box.max.y, -getDesk(setup.deskId).thickness, 'magnetic contact');
      expectMm(box.max.z, deskGeometry(setup.deskId, 0).front + 20, 'edge registration');
    });
  }
  expect(() => parseDevice(hook, { model: 'small', finish: 'green' })).toThrow();
});

test('underside placement checks the crossbar, the PC and previously mounted accessories', () => {
  const setup = { ...defaultSetup, pcMount: { ...defaultPcMount, leg: 'left' as const, depth: 1000 } };
  const { front } = deskGeometry(setup.deskId, 0);
  const { tower } = pcMountGeometry(setup.deskId, setup.pcMount);
  const [x] = tower.at;
  const f = { left: 20, right: 20, back: 35, front: 25, height: 180 };
  expect(frontMagnetPosition(setup, { ...f, back: 400 }, 0, [])).toBeUndefined();
  expect(frontMagnetPosition(setup, { ...f, height: 15 }, x, [])).toEqual([x, front]);
  const [moved] = frontMagnetPosition(setup, f, x, [])!;
  expect(Math.abs(moved - x)).toBeGreaterThanOrEqual(tower.size[0] / 2 + 20);
  const fullEdge = { left: -1000, right: 1000, back: front - 50, front: front + 50 };
  expect(frontMagnetPosition(setup, f, 0, [fullEdge])).toBeUndefined();
});

test('removing a riser resets only devices resting on it', () => {
  const setup = parseSetup({
    ...defaultSetup,
    riser,
    ...peripheralPatch(hook, true),
    hub: { model: 'owc', surface: 'riser', position: [25, 0] },
    audioInterface: { model: 'm2', position: [100, 130] },
  });
  const patch = clearRiserPositions(setup);
  expect(patch).toEqual({ hub: { model: 'owc' } });
  const updated = { ...setup, ...patch, riser: undefined };
  expect(devicePositions(updated).hub?.surface).toBe('desk');
  expect(devicePositions(updated)[hook]).toEqual(devicePositions(setup)[hook]);
  expect(sharedSetup(shareHash(updated))).toEqual(updated);
});

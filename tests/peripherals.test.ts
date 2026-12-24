import { expect, it } from 'vitest';
import {
  components,
  linkInput,
  mouseProduct,
  removePart,
  boundsFor,
  install,
  migratePeripherals,
  moveInstance,
  placements,
  type Instance,
} from '../src/peripherals';
import { defaultSetup, parseSetup } from '../src/setup';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { riserSpec } from '../src/riser';
import { surfaceBounds } from '../src/surfacePlacement';
import { travel, useStore } from '../src/store';
import { tabletopCableRoutes } from '../src/tabletopCableRoutes';

const audio: Instance = { id: 'first', kind: 'audioInterface', model: 'scarlett' };
const single = { ...defaultSetup, instances: install(defaultSetup, audio)! };
const pair = { ...single, instances: install(single, { ...audio, id: 'second' })! };

it('places identical products independently and keeps the survivor in place', () => {
  const [a, b] = pair.instances;
  expect(a.position).not.toEqual(b.position);
  expect(placements({ ...pair, instances: [b] }).get(b.id)?.position).toEqual(b.position);
  const moved = moveInstance(pair, 1, [0, 90])!;
  expect(moved.position).toEqual([0, 90]);
  expect(install(pair, moved)).toEqual([a, moved]);
  expect(sharedSetup(shareHash(pair))).toEqual(pair);
});

it('rotates the footprint and connector on one copy', () => {
  const rotated = { ...pair.instances[1], turns: 1 };
  expect(boundsFor(rotated).left).toBe(boundsFor(audio).back);
  const routes = tabletopCableRoutes({ ...pair, instances: install(pair, rotated)! });
  expect(routes.map((r) => r.key)).toEqual(['first', 'second']);
  expect(routes[0].path[1].z).toBeLessThan(routes[0].port.z);
  expect(routes[1].path[1].x).toBeLessThan(routes[1].port.x);
});

it('converts older slots once and preserves manual positions', () => {
  const old = parseSetup({
    ...defaultSetup,
    version: 25,
    keyboard: 'q1',
    mouse: true,
    audioInterface: { model: 'scarlett', position: [250, 50] },
    hub: { model: 'element' },
  });
  const desk = migratePeripherals(old);
  expect(desk.instances).toHaveLength(3);
  expect(placements(desk).get('audiointerface')?.position).toEqual([250, 50]);
  expect(migratePeripherals(parseSetup(desk))).toEqual(desk);
});

it('rejects ambiguous copies, invalid models and invalid placements', () => {
  for (const instances of [
    [audio, audio],
    [{ ...audio, turns: 4 }],
    [{ ...audio, model: 'bad' }],
    [{ ...audio, position: [NaN, 2] }],
    [{ ...audio, kind: 'other', model: 'local' }],
  ]) {
    expect(() => parseSetup({ ...defaultSetup, instances })).toThrow();
  }
});

it('supports undo and redo without changing saved copies', () => {
  const store = useStore.getState();
  store.load(single);
  store.save('One');
  store.change({ instances: pair.instances });
  travel('past');
  expect(useStore.getState().active.instances).toEqual(single.instances);
  travel('future');
  expect(useStore.getState().active.instances).toEqual(pair.instances);
  expect(useStore.getState().named.at(-1)?.setup.instances).toEqual(single.instances);
});

it('keeps a shelf placement relative to the riser when the riser moves', () => {
  const desk = { ...single, riser: { id: riserSpec.id, x: 0 } };
  const shelf = surfaceBounds(desk, 'riser')!;
  const center = (shelf.front + shelf.back) / 2;
  const item = moveInstance(desk, 0, [0, center], [0, center])!;
  expect(item.surface).toBe('riser');
  const moved = parseSetup({ ...desk, instances: [item], riser: { ...desk.riser, x: 100 } });
  expect(placements(moved).get(item.id)?.position[0]).toBeCloseTo(100);
});

const keyboard: Instance = { kind: 'keyboard', model: 'q1', id: 'keys' };
const mouse: Instance = { ...mouseProduct, id: 'mouse' };

it.each([
  [keyboard, mouse],
  [mouse, keyboard],
])('links either input order and restores the remaining component', (first, second) => {
  const desk = { ...defaultSetup, instances: install(defaultSetup, first)! };
  expect(parseSetup(desk)).toEqual(desk);
  const linked = linkInput(desk, second, first.id);
  const pair = { ...desk, instances: install(desk, linked)! };
  expect(pair.instances).toHaveLength(1);
  const group = pair.instances[0];
  expect(components(group).map((p) => p.kind)).toEqual(['keyboard', 'mouse']);
  expect(sharedSetup(shareHash(pair))).toEqual(pair);
  const remaining = removePart(pair, group, second.kind === 'mouse');
  expect(remaining[0].kind).toBe(first.kind);
  expect(remaining[0].position).toEqual(desk.instances[0].position);
});

it('keeps the mouse at its rotated world position when removing a moved keyboard', () => {
  const item: Instance = { ...keyboard, kind: 'keyboardMouse', turns: 1, position: [0, 150] };
  const desk = { ...defaultSetup, instances: [item] };
  const moved = moveInstance(desk, 0, [100, 150])!;
  const remaining = removePart({ ...desk, instances: [moved] }, moved, false);
  expect(remaining[0].position).toEqual([84, -138.75]);
  expect(remaining[0].turns).toBe(1);
});

it('links the selected unmatched keyboard first and leaves existing pairs alone', () => {
  const desk = { ...defaultSetup, instances: [keyboard, { ...keyboard, id: 'two' }] };
  const first = linkInput(desk, mouse, 'keys');
  expect(first.id).toBe('keys');
  expect(linkInput({ ...desk, instances: [first] }, mouse, 'keys')).toEqual(mouse);
  expect(() => parseSetup({ ...desk, instances: [{ ...mouse, model: 'q1' }] })).toThrow();
});

it('rejects mixed slot and instance data and prevents duplicate IDs', () => {
  expect(() => parseSetup({ ...single, hub: { model: 'element' } })).toThrow();
  expect(() => parseSetup({ ...single, keyboard: 'q1', mouse: true })).toThrow();
  expect(() =>
    parseSetup({ ...single, instances: [audio, { ...audio, kind: 'mouse', model: 'superlight2' }] }),
  ).toThrow();
});

it('keeps a shared clone editable without changing the prior workspace', () => {
  const store = useStore.getState();
  store.load(single);
  store.load(sharedSetup(shareHash(pair))!, 'clone');
  expect(useStore.getState().active.instances).toEqual(pair.instances);
  expect(useStore.getState().retained).toEqual(single);
  store.change({ instances: [] });
  expect(useStore.getState().retained).toEqual(single);
});

import { expect, it } from 'vitest';
import { contacts } from '../src/contact';
import { addMount, orderedMounts, regroupMount, removeMount, reorderMount } from '../src/mounts';
import { defaultPcMount, evo } from '../src/pcMount';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { changeMountSurface, makeLayout, parseMonitorLayout, type MountType } from '../src/monitors';
import { defaultSetup, parseSetup } from '../src/setup';

const pairs: [MountType, MountType][] = [
  ['dual','single'], ['single','dual'], ['superwide','single'], ['single','single'],
  ['dual','dual'], ['stacked','single'], ['quad','single'],
];

for (const [first, second] of pairs) {
  it(`places, swaps and saves ${first} + ${second}`, () => {
    const before = { ...defaultSetup, monitors: makeLayout(first) };
    const monitors = addMount(before, second)!;
    expect(monitors).toBeDefined();
    const model = { ...before, monitors };
    expect(contacts(model)).toEqual([]);
    const [left, right] = orderedMounts(model);
    expect(left.x).toBeLessThan(right.x);
    const swapped = reorderMount(model, left.key, 1)!;
    expect(swapped).toBeDefined();
    expect(swapped.screens).toEqual(monitors.screens);
    const saved = parseSetup(JSON.parse(JSON.stringify({ ...model, monitors: swapped })));
    expect(orderedMounts(saved).map(group => group.key)).toEqual([right.key, left.key]);
    expect(contacts(saved)).toEqual([]);
    const remaining = removeMount(saved, 0);
    expect(remaining.screens).toEqual(makeLayout(second).screens);
    expect(parseMonitorLayout(remaining)).toEqual(remaining);
  });
}

it('preserves custom screen settings when extending a legacy layout', () => {
  const monitors = makeLayout('portrait');
  monitors.screens[0].mass = 5;
  const result = addMount({ ...defaultSetup, monitors }, 'single')!;
  expect(result.screens.slice(0,2)).toEqual(monitors.screens);
  expect(parseMonitorLayout(result)).toEqual(result);
  expect(() => parseMonitorLayout({ ...result, mounts: ['single','single'] })).toThrow();
  expect(() => parseMonitorLayout({ ...result, mounts: ['bad','dual'] })).toThrow();
});

for (const deskId of ['magnus-pro-compact','magnus-pro','magnus-pro-xl','magnus-pro-xxl'] as const) {
  for (const first of ['dual','superwide'] as const) {
    it(`handles a ${first} and single on ${deskId} in either order`, () => {
      const setup = { ...defaultSetup, deskId, monitors: makeLayout(first) };
      const monitors = addMount(setup, 'single')!;
      expect(monitors).toBeDefined();
      const model = { ...setup, monitors };
      const next = reorderMount(model, orderedMounts(model)[0].key, 1);
      expect(next).toBeDefined();
      expect(contacts({ ...model, monitors: next! })).toEqual([]);
    });
  }
}

it('splits a shared mount and pairs it again without losing its neighbors', () => {
  const setup = { ...defaultSetup, monitors: makeLayout('single') };
  const monitors = addMount(setup, 'dual')!;
  const split = regroupMount({ ...setup, monitors }, 1)!;
  expect(split.layout.mounts).toEqual(['single', 'single', 'single']);
  const paired = regroupMount({ ...setup, monitors: split.layout }, split.selected)!;
  expect(paired.layout.mounts).toEqual(['single','dual']);
  expect(contacts({ ...setup, monitors: paired.layout })).toEqual([]);
});

it('preserves the separate clamps when moving mixed arms off the riser', () => {
  const setup = { ...defaultSetup, monitors: makeLayout('single') };
  const layout = addMount(setup, 'single')!;
  const shelf = changeMountSurface(layout, 'riser');
  expect(shelf.mountSurface).toBe('riser');
  expect(changeMountSurface(shelf, undefined).clampPositions).toEqual(layout.clampPositions);
});

it('keeps the reordered mount and its portrait screen together in a shared link', () => {
  const setup = { ...defaultSetup, monitors: makeLayout('dual') };
  setup.monitors.screens[1].pose.roll = 90;
  const mixed = addMount(setup, 'single')!;
  const monitors = reorderMount({ ...setup, monitors: mixed }, 0, 1)!;
  const restored = sharedSetup(shareHash({ ...setup, monitors }))!;
  expect(orderedMounts(restored).map(group => group.indices)).toEqual([[2], [0, 1]]);
  expect(restored.monitors.screens.map(screen => screen.pose.roll)).toEqual([0, 90, 0]);
});

it('finds a clear position beside an on-desk PC and rejects a blocked addition', () => {
  const pcMount = { ...defaultPcMount, placement: 'desktop', model: 'o11d-evo', ...evo.dimensions } as const;
  const setup = { ...defaultSetup, pcMount };
  const monitors = addMount(setup, 'single')!;
  expect(contacts({ ...setup, monitors })).toEqual([]);
  const crowded = { ...setup, monitors };
  expect(addMount(crowded, 'superwide')).toBeUndefined();
});

import { describe, expect, it } from 'vitest';
import { speakerMounts } from '../src/audioAccessories';
import { deskIds } from '../src/catalog';
import { contacts, guardHeight, guardRiser } from '../src/contact';
import { clampDeviceOffset, keyboardFootprint } from '../src/desktopDevices';
import { deskGeometry } from '../src/geometry';
import { makeLayout } from '../src/monitors';
import { pcCableRoutes } from '../src/pcCables';
import { fitDesktopPc } from '../src/pcFit';
import { defaultPcMount, evo, pcGeometry } from '../src/pcMount';
import { riserSpec } from '../src/riser';
import { defaultSetup, parseSetup, type Setup } from '../src/setup';
import { secretlabCart } from '../src/shop/cart';
import { devicePositions, footprint, moveTableDevice } from '../src/tabletop';

const pcMount = { ...defaultPcMount, placement: 'desktop', model: 'o11d-evo', ...evo.dimensions } as const;
const desktop = { ...defaultSetup, pcMount };

describe('Desktop PC', () => {
  it.each(deskIds)('places both sides on the mat with rear cable clearance on %s', deskId => {
    for (const leg of ['left', 'right'] as const) {
      const setup = { ...desktop, deskId, magpad: {}, pcMount: { ...pcMount, leg } };
      const { tower, parts, minimumHeight } = pcGeometry(deskId, setup.pcMount, true);
      const [x, y, z] = tower.at;
      expect(Math.sign(x)).toBe(leg === 'left' ? -1 : 1);
      expect(y - tower.size[1] / 2).toBe(2);
      expect(parts).toEqual([]);
      expect(minimumHeight).toBe(0);
      expect(contacts(setup)).toEqual([]);
      expect(guardHeight(setup, 650).height).toBe(650);
      const { psu } = pcCableRoutes(setup)!;
      expect(psu[0].z).toBe(z - pcMount.depth / 2);
      expect(psu.at(-1)!.z).toBeLessThan(deskGeometry(deskId, 0).split);
      expect(psu.at(-1)!.y).toBeLessThan(0);
    }
  });

  it('keeps saved placement and charges for hardware only when mounted', () => {
    expect(parseSetup(JSON.parse(JSON.stringify(desktop))).pcMount).toEqual(pcMount);
    expect(secretlabCart(desktop).url).not.toContain('40011220385880');
    expect(secretlabCart({ ...desktop, pcMount: defaultPcMount }).url).toContain('40011220385880');
    expect(() => parseSetup({ ...desktop, pcMount: { ...pcMount, placement: 'floor' } })).toThrow();
  });

  it.each(['left', 'right'] as const)('moves dual monitors away from a %s PC', leg => {
    const before = { ...defaultSetup, monitors: makeLayout('dual') };
    const target = { ...before, pcMount: { ...pcMount, leg } };
    expect(contacts(target).length).toBeGreaterThan(0);
    const fitted = fitDesktopPc(before, target)!;
    expect(fitted.monitors.clampPositions).toBeDefined();
    expect(fitted.monitors.screens).toBe(before.monitors.screens);
    expect(contacts(parseSetup(fitted))).toEqual([]);
  });

  it('shifts the shelf and prevents dragging it back through the case', () => {
    const before = { ...defaultSetup, deskId: 'magnus-pro-compact', riser: { id: riserSpec.id, x: 0 } } as const;
    const fitted = fitDesktopPc(before, { ...before, pcMount })!;
    expect(fitted.riser!.x).toBeLessThan(0);
    expect(contacts(fitted)).toEqual([]);
    expect(guardRiser(fitted, before.riser).hit).toBeDefined();
  });

  it('keeps devices, speakers and keyboard clear even after dragging', () => {
    const before: Setup = { ...defaultSetup, speakerStands: true, keyboard: 'q6', deviceOffset: [300, 0],
      laptop: { model: 'macbook14' }, audioInterface: { model: 'm2' }, hub: { model: 'ts4' } };
    const fitted = fitDesktopPc(before, { ...before, pcMount })!;
    expect(contacts(fitted)).toEqual([]);
    expect(speakerMounts(fitted)[1].x).toBeLessThan(speakerMounts(before)[1].x);
    const { at: [x, , z] } = pcGeometry(fitted.deskId, pcMount).tower;
    const edge = x - pcMount.width / 2;
    const keys = clampDeviceOffset(fitted.deskId, 'q6', fitted.deviceOffset, fitted);
    expect(keys[0] + keyboardFootprint('q6').right).toBeLessThan(edge);
    const placements = devicePositions(fitted);
    for (const kind of ['hub', 'audioInterface', 'laptop'] as const) {
      expect(placements[kind]).toBeDefined();
      const moved = moveTableDevice(fitted, kind, [x, z])!;
      expect(moved.position[0] + footprint(fitted, kind)!.right).toBeLessThan(edge);
    }
  });

  it('moves a conflicting side boom to the opposite edge', () => {
    const before = { ...defaultSetup, boomArm: 'right' } as const;
    const fitted = fitDesktopPc(before, { ...before, pcMount })!;
    expect(fitted.boomArm).toBe('left');
    expect(contacts(fitted)).toEqual([]);
  });

  it('can switch sides with a dual arm on the Compact', () => {
    const before = { ...defaultSetup, deskId: 'magnus-pro-compact', monitors: makeLayout('dual') } as const;
    const right = fitDesktopPc(before, { ...before, pcMount })!;
    const left = fitDesktopPc(right, { ...right, pcMount: { ...pcMount, leg: 'left' } })!;
    expect(contacts(parseSetup(left))).toEqual([]);
  });

  it('rejects overhang without changing the current layout', () => {
    const target = { ...desktop, pcMount: { ...defaultPcMount, placement: 'desktop', depth: 600 } } as const;
    expect(fitDesktopPc(defaultSetup, target)).toBeUndefined();
    expect(() => parseSetup(target)).toThrow(/too deep/);
  });
});

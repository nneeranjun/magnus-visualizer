import { describe, expect, it } from 'vitest';
import { speakerMounts } from '../src/audioAccessories';
import { deskIds, getDesk } from '../src/catalog';
import { contacts, guardHeight, guardRiser } from '../src/contact';
import { clampDeviceOffset, keyboardFootprint, type DeviceOffset } from '../src/desktopDevices';
import { deskGeometry } from '../src/geometry';
import { makeLayout } from '../src/monitors';
import { pcCableRoutes } from '../src/pcCables';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { desktopPcMotion, fitDesktopPc } from '../src/pcFit';
import { defaultPcMount, evo, mountSizeProblem, pcGeometry, setPcPlacement } from '../src/pcMount';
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

  it.each(deskIds)('bounds a dragged and rotated tower on %s', deskId => {
    const setup = { ...desktop, deskId };
    const { front, split } = deskGeometry(deskId, 0);
    const moved = desktopPcMotion(setup).move(pcMount, [-2000, -2000])!;
    const { tower } = pcGeometry(deskId, moved.pcMount);
    expect(tower.at[0] - tower.size[0] / 2).toBe(-getDesk(deskId).width / 2);
    expect(tower.at[2] - tower.size[2] / 2).toBeCloseTo(split);
    const turned = desktopPcMotion({ ...setup, ...moved }).rotate()!;
    const back = desktopPcMotion({ ...setup, ...turned }).move(turned.pcMount, [2000, 2000])!;
    const rotated = pcGeometry(deskId, back.pcMount).tower;
    expect(rotated.size).toEqual([pcMount.depth, pcMount.height, pcMount.width]);
    expect(rotated.at[0] + rotated.size[0] / 2).toBe(getDesk(deskId).width / 2);
    expect(rotated.at[2] + rotated.size[2] / 2).toBe(front);
  });

  it.each(deskIds)('aligns at the tray seam without extending over the cover on %s', deskId => {
    const setup = { ...desktop, deskId };
    const { split } = deskGeometry(deskId, 0);
    const rear = split + pcMount.depth / 2;
    const right = (getDesk(deskId).width - pcMount.width) / 2;
    const motion = desktopPcMotion(setup);
    const near: DeviceOffset = [right - 6, rear + 4];
    const aligned = motion.preview(pcMount, near);
    expect(aligned.feedback).toEqual({ valid: true, target: [right, rear] });
    expect(motion.preview(pcMount, near, false).feedback.target).toEqual(near);
    expect(motion.preview(pcMount, [right - 12, rear + 11]).feedback.target).toEqual([right - 12, rear + 11]);
    const saved = sharedSetup(shareHash({ ...setup, ...aligned.update }))!;
    expect(saved.pcMount?.position).toEqual([right, rear]);
    expect(pcCableRoutes(saved)!.psu[0].z).toBeCloseTo(split);
    expect(pcCableRoutes(saved)!.psu[1].z).toBeGreaterThan(split - 19);
    expect(contacts(saved)).toEqual([]);
  });

  it('keeps a custom rotation through sharing and connects the rotated ports', () => {
    const target = { ...desktop, deskId: 'magnus-pro-xl' as const, monitors: makeLayout('single') };
    const pc = desktopPcMotion(target).move(pcMount, [605, 82])!;
    const turned = desktopPcMotion({ ...target, ...pc }).rotate()!;
    expect(turned).toBeDefined();
    const setup = sharedSetup(shareHash({ ...target, ...turned }))!;
    expect(setup.pcMount?.position).toEqual([605, 82]);
    expect(setup.pcMount?.rotation).toBe(90);
    const cables = pcCableRoutes(setup)!;
    for (const path of [cables.psu, cables.displays[0].gpu]) {
      expect(path[0].x).toBe(605 - pcMount.depth / 2);
      expect(path[1].x).toBeLessThan(path[0].x);
      expect(path.at(-1)!.y).toBeLessThan(0);
    }
    expect(cables.psu[0].z).toBe(82 - evo.psuX);
    expect(desktopPcMotion(setup).rotate()!.pcMount.rotation).toBe(180);
  });

  it.each(['left', 'right'] as const)('cycles four orientations with rear plug clearance on the %s', leg => {
    let setup: Setup = { ...desktop, pcMount: { ...pcMount, leg } };
    const original = pcGeometry(setup.deskId, setup.pcMount!).tower;
    const { split, front } = deskGeometry(setup.deskId, 0);
    const edge = getDesk(setup.deskId).width / 2;
    for (const rotation of [90, 180, 270, undefined]) {
      const turned = desktopPcMotion(setup).rotate()!;
      expect(turned.pcMount.rotation).toBe(rotation);
      setup = sharedSetup(shareHash({ ...setup, ...turned }))!;
      expect(setup.pcMount?.rotation).toBe(rotation);
      const { tower } = pcGeometry(setup.deskId, setup.pcMount!);
      const [x, , z] = tower.at;
      const [width, , depth] = tower.size;
      const [port, lead] = pcCableRoutes(setup)!.psu;
      if (rotation === 90 || rotation === 270) {
        const side = rotation === 90 ? -1 : 1;
        expect(port.x).toBe(x + side * width / 2);
        expect(side * (lead.x - port.x)).toBeGreaterThan(0);
        expect(edge - side * port.x).toBeGreaterThanOrEqual(60);
      } else {
        const side = rotation === 180 ? 1 : -1;
        expect(port.z).toBe(z + side * depth / 2);
        expect(side * (lead.z - port.z)).toBeGreaterThan(0);
        expect(rotation ? front - port.z : port.z - split).toBeGreaterThanOrEqual(60);
      }
    }
    expect(pcGeometry(setup.deskId, setup.pcMount!).tower).toEqual(original);
    expect(parseSetup({ ...desktop, pcMount: { ...pcMount, rotated: true } }).pcMount?.rotation).toBe(90);
  });

  it('holds at a monitor until the opposite side is clear, then crosses in either direction', () => {
    const setup = { ...desktop, monitors: makeLayout('single') };
    const drag = desktopPcMotion(setup);
    const result = drag.move(pcMount, [0, 90])!;
    expect(result.pcMount.position![0]).toBeGreaterThan(0);
    expect(result).not.toHaveProperty('monitors');
    expect(contacts({ ...setup, ...result })).toEqual([]);
    expect(desktopPcMotion({ ...setup, ...result }).rotate()).toBeUndefined();
    const left = drag.move(result.pcMount, [-555, 90])!;
    expect(left.pcMount.position).toEqual([-555, 90]);
    expect(left.pcMount.leg).toBe('left');
    expect(left).not.toHaveProperty('monitors');
    expect(contacts({ ...setup, ...left })).toEqual([]);
    expect(drag.move(left.pcMount, [555, 90])?.pcMount.position).toEqual([555, 90]);
  });

  it('does not push the keyboard or dock out of the way', () => {
    const setup = { ...desktop, keyboard: 'q1', hub: { model: 'ts4', position: [360, 0] } } as Setup;
    const placed = devicePositions(setup);
    const drag = desktopPcMotion(setup);
    const result = drag.move(pcMount, [0, 80])!;
    const across = drag.move(result.pcMount, [-550, 80])!;
    expect(across.pcMount.position).toEqual([-550, 80]);
    expect(devicePositions({ ...setup, ...across })).toEqual(placed);
    expect(result.pcMount.position![0]).toBeGreaterThan(0);
    expect(devicePositions({ ...setup, ...result })).toEqual(placed);
    expect(result.deviceOffset).toEqual(clampDeviceOffset(setup.deskId, 'q1', undefined, setup));
  });

  it('stops on either side of a speaker without sliding it out of the way', () => {
    const before = { ...defaultSetup, speakerStands: true as const };
    const start = fitDesktopPc(before, { ...before, pcMount })!;
    const drag = desktopPcMotion(start);
    expect(drag.move(pcMount, [speakerMounts(start)[1].x, 90])).toBeUndefined();
    const across = drag.move(pcMount, [0, 90])!;
    expect(across.pcMount.position).toEqual([0, 90]);
    expect(speakerMounts({ ...start, ...across })).toEqual(speakerMounts(start));
    const centered: Setup = { ...before, pcMount: { ...pcMount, position: [0, 90] } };
    const left = desktopPcMotion(centered).move(centered.pcMount!, [-640, 90])!;
    expect(left.pcMount.position![0]).toBeGreaterThan(-550);
    expect(speakerMounts({ ...centered, ...left })).toEqual(speakerMounts(centered));
  });

  it('stops at the riser without dragging the shelf along', () => {
    const setup = { ...desktop, deskId: 'magnus-pro-xl' as const, riser: { id: riserSpec.id, x: 0 } };
    const result = desktopPcMotion(setup).move(pcMount, [0, 90]);
    expect(result!.pcMount.position![0]).toBeGreaterThan(400);
    expect(result).not.toHaveProperty('riser');
  });

  it.each([[120, 180, 75], [355, 610, 470]])('accepts a %i × %i × %i mm desktop case outside mount limits', (width, height, depth) => {
    const custom = { ...setPcPlacement(defaultPcMount, 'desktop'), width, height, depth };
    const fitted = fitDesktopPc(defaultSetup, { ...defaultSetup, pcMount: custom })!;
    expect(sharedSetup(shareHash(fitted))?.pcMount).toMatchObject({ width, height, depth });
    expect(mountSizeProblem(custom)).toBeDefined();
    expect(() => parseSetup({ ...fitted, pcMount: setPcPlacement(custom) })).toThrow();
  });

  it('clears desktop-only settings when remounting on the current leg', () => {
    const custom = { ...pcMount, position: [-520, 60] as [number, number], rotation: 90, caseFinish: 'white', leg: 'left' } as const;
    const mounted = parseSetup({ ...desktop, pcMount: setPcPlacement(custom) }).pcMount!;
    expect(mounted).toMatchObject({ leg: 'left', caseFinish: 'white', model: custom.model });
    expect(mounted.position).toBeUndefined();
    expect(mounted.rotation).toBeUndefined();
    expect(mounted.placement).toBeUndefined();
    expect(mountSizeProblem(mounted)).toBeUndefined();
  });

  it('shows blocked targets without committing them and fits across a monitor', () => {
    const start = { ...desktop, monitors: makeLayout('single') };
    const drag = desktopPcMotion(start);
    const blocked = drag.preview(pcMount, [0, 90]);
    expect(blocked.feedback).toEqual({ target: [0, 90], valid: false });
    expect(blocked.update?.pcMount.position?.[0]).toBeGreaterThan(0);
    const fits = drag.preview(blocked.update!.pcMount, [-555, 90]);
    expect(fits.feedback.valid).toBe(true);
    expect(fits.update?.pcMount.position).toEqual([-555, 90]);
    const edge = drag.preview(pcMount, [-999, 400]);
    expect(edge.feedback.valid).toBe(true);
    expect(edge.feedback.target).toEqual(edge.update!.pcMount.position);
    const blockedAtEdge = drag.preview(edge.update!.pcMount, [0, -999]);
    expect(blockedAtEdge.feedback.valid).toBe(false);
    expect(blockedAtEdge.feedback.target[0]).toBe(0);
  });

  it.each(deskIds)('previews the actual drop at all four edges and orientations on %s', deskId => {
    for (const rotation of [undefined, 90, 180, 270] as const) {
      const mount = { ...pcMount, rotation };
      const drag = desktopPcMotion({ ...desktop, deskId, pcMount: mount });
      for (const target of [[9999, 9999], [-9999, 9999], [9999, -9999], [-9999, -9999]] as DeviceOffset[]) {
        const { feedback, update } = drag.preview(mount, target);
        const [x, , z] = pcGeometry(deskId, update?.pcMount ?? mount).tower.at;
        expect(feedback).toEqual({ target: [x, z], valid: true });
        const held = drag.preview(update?.pcMount ?? mount, target);
        expect(held.update).toBeUndefined();
        expect(held.feedback).toEqual(feedback);
      }
    }
  });

  it('rejects invalid dimensions, overhang and rotations that no longer fit', () => {
    const custom = setPcPlacement(defaultPcMount, 'desktop');
    for (const width of [NaN, Infinity, -1, 0, 2000]) {
      expect(() => parseSetup({ ...desktop, pcMount: { ...custom, width } })).toThrow();
    }
    const wide = { ...desktop, pcMount: { ...custom, width: 650 } };
    expect(desktopPcMotion(wide).rotate()).toBeUndefined();
    expect(fitDesktopPc(defaultSetup, { ...desktop, pcMount: { ...custom, width: 2000 } })).toBeUndefined();
  });

  it('rejects invalid or suspended desktop placement fields', () => {
    for (const extra of [{ position: [0, NaN] }, { position: [0] }, { rotated: 90 }, { rotation: 45 }, { placement: undefined, rotation: 180 }, { placement: undefined, rotated: true }]) {
      expect(() => parseSetup({ ...desktop, pcMount: { ...pcMount, ...extra } })).toThrow();
    }
  });

  it('rejects overhang without changing the current layout', () => {
    const target = { ...desktop, pcMount: { ...defaultPcMount, placement: 'desktop', depth: 600 } } as const;
    expect(fitDesktopPc(defaultSetup, target)).toBeUndefined();
    expect(() => parseSetup(target)).toThrow(/too deep/);
  });
});

import { guardSpeakerSlide } from '../src/contact';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { makeLayout } from '../src/monitors';
import { describe, expect, it } from 'vitest';
import { boomMount, boomPoints, boomRearSlots, boomSpec, desktopSpeakerGeometry, desktopSpeakerSpec, nearestRearSlot, speakerMounts, speakerSpec } from '../src/audioAccessories';
import { deskIds, getDesk } from '../src/catalog';
import { deskGeometry, trayGeometry } from '../src/geometry';
import { defaultSetup, parseSetup } from '../src/setup';

describe('Audio accessories', () => {
  it.each(deskIds)('starts at a four-inch gap and limits both stands on %s', deskId => {
    const setup = parseSetup({ ...defaultSetup, deskId, speakerStands: true });
    const pair = speakerMounts(setup);
    expect(pair).toHaveLength(2);
    for (const [index, { x, z }] of pair.entries()) {
      expect(z).toBe(deskGeometry(deskId, 0).split);
      expect(getDesk(deskId).width / 2 - Math.abs(x) - speakerSpec.clampWidth / 2).toBeCloseTo(101.6);
      const goal = x - Math.sign(x) * 23.75;
      const moved = guardSpeakerSlide(setup, index, goal);
      expect(moved.positions?.[index]).toBe(goal);
      expect(moved.positions?.[1 - index]).toBe(pair[1 - index].x);
      const back = guardSpeakerSlide({ ...setup, speakerPositions: moved.positions }, index, x * 2);
      expect(back.positions?.[index]).toBe(x);
    }
    expect(speakerMounts({ ...setup, speakerPositions: [-999, 999] })).toEqual(pair);
  });

  it('keeps manual positions in shared links and opens old previews at the limit', () => {
    const manual = parseSetup({ ...defaultSetup, speakerStands: true, speakerPositions: [-450, 460] });
    expect(sharedSetup(shareHash(manual))?.speakerPositions).toEqual([-450, 460]);
    const preview = parseSetup({ ...manual, speakerEdgePreview: true });
    expect(preview.speakerPositions).toBeUndefined();
    expect(guardSpeakerSlide(preview, 0, -450).positions?.[0]).toBe(-450);
    expect(() => parseSetup({ ...manual, speakerEdgePreview: 'true' })).toThrow();
  });

  it('moves inward when a monitor clamp occupies the default position', () => {
    const monitors = { ...makeLayout('single'), clampPositions: { 0: -622 } };
    const pair = speakerMounts({ ...defaultSetup, deskId: 'magnus-pro', monitors });
    expect(pair).toHaveLength(2);
    expect(pair[0].x).toBeGreaterThan(-600);
  });

  it('fits both MR3 cabinets and the active volume dial within the platform footprint', () => {
    const passive = desktopSpeakerGeometry(false);
    const active = desktopSpeakerGeometry(true);
    expect(passive.size).toEqual([125.5, 220, 176]);
    expect(active.size).toEqual([125.5, 220, 185]);
    for (const { size: [width, , depth], at: [, , z] } of [passive, active]) {
      expect(width).toBeLessThan(speakerSpec.width);
      expect(Math.abs(z) + depth / 2).toBeLessThan(speakerSpec.platformDepth / 2);
    }
    expect(desktopSpeakerSpec.pairWeight).toBeLessThan(speakerSpec.maxLoad);
  });

  it('slides one stand independently and persists its new location', () => {
    const setup = { ...defaultSetup, speakerStands: true as const };
    const original = speakerMounts(setup);
    const goal = original[0].x + 60;
    const result = guardSpeakerSlide(setup, 0, goal);
    expect(result).toEqual({ positions: [goal, original[1].x], hit: undefined });
    const reloaded = parseSetup({ ...setup, speakerPositions: result.positions });
    expect(speakerMounts(reloaded).map(({ x }) => x)).toEqual(result.positions);
  });

  it('stops a stand before it can slide through an occupied monitor position', () => {
    const setup = { ...defaultSetup, speakerStands: true as const, monitors: makeLayout('single') };
    const result = guardSpeakerSlide(setup, 0, -68);
    expect(result.hit).toBeDefined();
    expect(result.positions?.[0]).toBeLessThan(-150);
  });

  it('mirrors the boom mount between the desk sides', () => {
    const { deskId } = defaultSetup;
    const left = boomMount(deskId, 'left');
    const right = boomMount(deskId, 'right');
    expect(left.x).toBe(-getDesk(deskId).width / 2);
    expect(right.x).toBe(-left.x);
    expect(right.yaw).toBe(-left.yaw);
    expect(right.z).toBe(left.z);
  });

  it.each(deskIds)('keeps rear boom clamp clear of speaker clamps and tray hinges on %s', (deskId) => {
    const setup = { ...defaultSetup, deskId, speakerStands: true as const };
    const slots = boomRearSlots(setup);
    const hinge = trayGeometry(deskId).length / 2 - 37;
    expect(nearestRearSlot(slots, 0)).toBe(0);
    expect(boomMount(deskId, 'rear').z).toBe(deskGeometry(deskId, 0).split);
    for (const x of slots) {
      expect(Math.abs(Math.abs(x) - hinge)).toBeGreaterThan(boomSpec.clampWidth / 2 + 20);
      for (const stand of speakerMounts(setup)) {
        expect(Math.abs(x - stand.x)).toBeGreaterThan((boomSpec.clampWidth + speakerSpec.clampWidth) / 2);
      }
    }
  });

  it('moves both boom joints while preserving link lengths', () => {
    const length = (a: number[], b: number[]) => Math.hypot(...a.map((n, i) => n - b[i]));
    const pose = boomPoints({ yaw: 40, lower: 45, upper: -15 });
    expect(length(pose.base, pose.elbow)).toBeCloseTo(427);
    expect(length(pose.elbow, pose.tip)).toBeCloseTo(352);
    expect(pose.tip[0]).toBeGreaterThan(0);
  });

  it('saves rear placement and independent speaker aim with validated limits', () => {
    const setup = { ...defaultSetup, boomArm: 'rear', boomX: -40, boomPose: { yaw: 40, lower: 45, upper: -15 },
      speakerStands: true, speakerAim: [{ yaw: -170, tilt: -10 }, { yaw: 90, tilt: 10 }] };
    expect(parseSetup(setup)).toEqual(setup);
    expect(() => parseSetup({ ...setup, speakerAim: [{ yaw: 0, tilt: 11 }, setup.speakerAim[1]] })).toThrow();
    expect(parseSetup({ ...defaultSetup, version: 17, boomArm: 'right', speakerStands: true }))
      .toEqual({ ...defaultSetup, boomArm: 'right', speakerStands: true });
  });

  it('round-trips both accessories and keeps them optional in older setups', () => {
    const setup = { ...defaultSetup, boomArm: 'right', speakerStands: true };
    expect(parseSetup(JSON.parse(JSON.stringify(setup)))).toEqual(setup);
    expect(parseSetup({ ...defaultSetup, version: 16 })).toEqual(defaultSetup);
  });
});

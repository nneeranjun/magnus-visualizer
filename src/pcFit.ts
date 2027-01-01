import { checkChange } from './contact';
import { clampPosition } from './monitors';
import { boomRearSlots, nearestRearSlot, speakerMounts } from './audioAccessories';
import { clampDeviceOffset, type DeviceOffset } from './desktopDevices';
import { desktopCenter, desktopSizeProblem, type PcMount } from './pcMount';
import { riserPlacement } from './riser';
import type { Setup } from './setup';
import { devicePositions } from './tabletop';

// Remount the group together so screen angles and bezel spacing survive the move.
// Riser-mounted clamps already follow the shelf and must not be shifted twice.
export function fitDesktopPc(before: Setup, target: Setup) {
  const { pcMount, monitors, deskId, riser } = target;
  if (!pcMount?.placement || desktopSizeProblem(deskId, pcMount)) return;
  const direction = pcMount.leg === 'right' ? -1 : 1;
  const shelf = riser && riserPlacement(deskId, riser.x);
  const clamps = monitors.screens.map((_, i) => clampPosition(monitors, i, deskId, riser));
  const boomOptions = target.boomArm === pcMount.leg
    ? [target.boomArm, pcMount.leg === 'right' ? 'left' : 'right'] as const : [target.boomArm];
  const shelfTravel = shelf ? shelf.limit - direction * shelf.x : 0;
  const maxShift = monitors.mountSurface === 'riser' || !clamps.length ? shelfTravel
    : Math.min(...clamps.map(c => c.limit - direction * c.clampX));
  // Include the exact travel limit when the last gap is smaller than a step.
  for (let distance = 0; distance < maxShift + 10; distance += 10) {
    const dx = direction * Math.min(distance, maxShift);
    const next = { ...target };
    if (dx && shelf && riser) {
      next.riser = { ...riser, x: riserPlacement(deskId, shelf.x + dx).x };
    }
    if (dx && clamps.length && monitors.mountSurface !== 'riser') {
      next.monitors = { ...monitors, clampPositions: Object.fromEntries(
        clamps.map(c => [c.key, c.clampX + dx])) };
    }
    for (const boomArm of boomOptions) {
      next.boomArm = boomArm;
      if (checkChange(before, next)) continue;
      const placed = devicePositions(next);
      if (next.hub && !placed.hub || next.audioInterface && !placed.audioInterface || next.laptop && !placed.laptop ||
          next.slideEdge?.tier === 'solo' && !placed.slideEdge) continue;
      return next;
    }
  }
}

// Anchor auto-placed equipment at its visible position during manual PC edits.
// Otherwise the placement solvers could quietly move it out of the tower's path.
function fixedEquipment(s: Setup) {
  const pair = s.speakerStands && speakerMounts(s);
  const placed = devicePositions(s);
  function pin<K extends 'hub' | 'audioInterface' | 'laptop'>(kind: K) {
    const p = placed[kind];
    const device = s[kind];
    return device && p?.surface === 'desk' ? { ...device, position: p.position, surface: undefined } : device;
  }
  const speakerPositions: DeviceOffset | undefined = pair && pair.length === 2 ? [pair[0].x, pair[1].x] : s.speakerPositions;
  return {
    speakerPositions, hub: pin('hub'), audioInterface: pin('audioInterface'), laptop: pin('laptop'),
    deviceOffset: s.keyboard ? clampDeviceOffset(s.deskId, s.keyboard, s.deviceOffset, s) : s.deviceOffset,
    boomX: s.boomArm === 'rear' ? nearestRearSlot(boomRearSlots(s), s.boomX ?? 0) : s.boomX,
  };
}

export function desktopPcMotion(setup: Setup) {
  const fixed = fixedEquipment(setup);
  const start = { ...setup, ...fixed };
  const devices = devicePositions(start);
  const same = (a?: DeviceOffset, b?: DeviceOffset) => a?.[0] === b?.[0] && a?.[1] === b?.[1];

  function fits(pcMount: PcMount) {
    const trial = { ...start, pcMount };
    if (checkChange(start, trial)) return false;
    if (start.keyboard && !same(fixed.deviceOffset, clampDeviceOffset(start.deskId, start.keyboard, fixed.deviceOffset, trial))) return false;
    if (start.speakerStands && speakerMounts(trial).some((m, i) => m.x !== fixed.speakerPositions?.[i])) return false;
    if (start.boomArm === 'rear' && nearestRearSlot(boomRearSlots(trial), start.boomX ?? 0) !== start.boomX) return false;
    const placed = devicePositions(trial);
    return (['hub', 'audioInterface', 'laptop', 'slideEdge'] as const).every(kind =>
      devices[kind]?.surface === placed[kind]?.surface && same(devices[kind]?.position, placed[kind]?.position));
  }

  function preview(mount: PcMount, pointer: DeviceOffset, snap = true) {
    const [x, z] = desktopCenter(start.deskId, mount);
    if (!mount.placement || !pointer.every(Number.isFinite)) {
      return { update: undefined, feedback: { target: [x, z] as DeviceOffset, valid: false } };
    }
    const at = (position: DeviceOffset): PcMount => ({
      ...mount, position, leg: position[0] < 0 ? 'left' : 'right',
    });
    const requested = at(pointer);
    const target = desktopCenter(start.deskId, requested);
    const aligned = snap ? desktopCenter(start.deskId, requested, true) : target;
    // Prefer a flush edge, but keep the unsnapped position if the snap is obstructed.
    for (const point of same(aligned, target) ? [target] : [aligned, target]) {
      const feedback = { target: point, valid: true };
      if (point[0] === x && point[1] === z) return { update: undefined, feedback };
      const destination = at(point);
      if (fits(destination)) return { update: { ...fixed, pcMount: destination }, feedback };
    }
    const [tx, tz] = target;

    // While the pointer is over occupied space, stop at the near boundary.
    const steps = Math.ceil(Math.hypot(tx - x, tz - z) / 8);
    let accepted: PcMount | undefined;
    for (let i = 1; i < steps; i++) {
      const next = at([x + (tx - x) * i / steps, z + (tz - z) * i / steps]);
      if (!fits(next)) break;
      accepted = next;
    }
    return { update: accepted && { ...fixed, pcMount: accepted }, feedback: { target, valid: false } };
  }

  function move(mount: PcMount, target: DeviceOffset) {
    return preview(mount, target).update;
  }

  function rotate() {
    const mount = start.pcMount;
    if (!mount?.placement) return;
    const turns = { 0: 90, 90: 180, 180: 270, 270: undefined } as const;
    const next: PcMount = { ...mount, rotation: turns[mount.rotation ?? 0] };
    if (desktopSizeProblem(start.deskId, next)) return;
    if (mount.position) next.position = desktopCenter(start.deskId, next);
    return fits(next) ? { ...fixed, pcMount: next } : undefined;
  }
  return { move, preview, rotate };
}

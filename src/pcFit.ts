import { checkChange } from './contact';
import { clampPosition } from './monitors';
import { desktopDepthLimit } from './pcMount';
import { riserPlacement } from './riser';
import type { Setup } from './setup';
import { devicePositions } from './tabletop';

// Remount the group together so screen angles and bezel spacing survive the move.
// Riser-mounted clamps already follow the shelf and must not be shifted twice.
export function fitDesktopPc(before: Setup, target: Setup) {
  const { pcMount, monitors, deskId, riser } = target;
  if (!pcMount?.placement || pcMount.depth > desktopDepthLimit(deskId)) return;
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
      if (next.hub && !placed.hub || next.audioInterface && !placed.audioInterface || next.laptop && !placed.laptop) continue;
      return next;
    }
  }
}

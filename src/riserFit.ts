import { alignmentPoses } from './monitorAlignment';
import { screenBounds } from './monitorSnap';
import { checkChange, withPose, contacts, guardCover } from './contact';
import { changeMountSurface, clampPosition, headSwivel, heavyHardware, mountSpecs, screenSize, laptopPose, makeLayout, screenRig, supportsRiserMount, type MonitorLayout } from './monitors';
import { riserPlacement, riserSpec } from './riser';
import type { Riser } from './riser';
import type { Setup } from './setup';

type StartingSetup = Pick<Setup, 'deskId' | 'height' | 'cover' | 'monitors' | 'ethernet' | 'pcMount' | 'hanger' | 'casters'>;
type Placement = Required<Pick<Setup, 'riser' | 'monitors' | 'cover'>>;

function offsets(limit: number, step: number) {
  const values = [0];
  for (let distance = step; distance < limit; distance += step) values.push(-distance, distance);
  if (limit) values.push(-limit, limit);
  return values;
}

// Shift clamps together, nearest first, including both ends of the usable edge.
function shiftedLayouts(layout: MonitorLayout, deskId: Setup['deskId'], step: number, riser?: Riser): MonitorLayout[] {
  const clamps = layout.screens.flatMap((_, index) => {
    const clamp = clampPosition(layout, index, deskId, riser);
    return clamp.key === index ? [clamp] : [];
  });
  if (!clamps.length) return [];
  const min = Math.max(...clamps.map(({ clampX, origin, limit }) => origin - limit - clampX));
  const max = Math.min(...clamps.map(({ clampX, origin, limit }) => origin + limit - clampX));
  const shifts = offsets(Math.max(-min, max), step).filter(x => x >= min && x <= max);
  return [...new Set([...shifts, min, max])].sort((a, b) => Math.abs(a) - Math.abs(b))
    .map((shift) => ({
      ...layout,
      clampPositions: Object.fromEntries(clamps.map(({ key, clampX, origin }) => [key, clampX - origin + shift])),
    }));
}

function shelfLayouts(model: StartingSetup, layout: MonitorLayout, riser: Riser) {
  const candidates = shiftedLayouts(layout, model.deskId, 32, riser);
  // Keep both clamps fixed and move the screens apart only if their edges overlap.
  if (layout.preset === 'dual' && !layout.screens.some(s => s.laptop)) {
    const rigs = layout.screens.map((_, i) => screenRig(layout, i, model.deskId, riser));
    const bounds = layout.screens.map((s, i) => screenBounds(s, s.pose, rigs[i].vesa));
    const gap = bounds[0].x[2] - bounds[1].x[0] + 4;
    if (gap > 0) {
      for (const share of [0.5, 1, 0]) {
        const [left, right] = rigs.map((rig, i) => {
          const [x, y, z] = rig.vesa;
          return alignmentPoses(rig, layout.screens[i].pose, [x + (i - share) * gap, y, z]);
        });
        for (const a of left) for (const b of right) {
          candidates.push(withPose(withPose(layout, 0, a), 1, b));
        }
      }
    }
  }
  return candidates;
}

export function fitOnInstalledRiser(model: StartingSetup & { riser: Riser }, requested: MonitorLayout) {
  const layout = changeMountSurface(requested, 'riser');
  if (layout.mountSurface !== 'riser') return;
  const candidates = shelfLayouts(model, layout, model.riser);
  // Fold a fully extended desktop arm back over the riser on remount.
  if (model.monitors.mountSurface !== 'riser' && layout.preset === 'superwide' && layout.singleMount === 'heavy') {
    const pose = makeLayout('superwide').screens[0].pose;
    const { yaw, tilt, roll } = layout.screens[0].pose;
    candidates.unshift(withPose(layout, 0, { ...pose, yaw, tilt, roll }));
  }
  const findFit = (cover: number) => candidates.find((monitors) => !checkChange(model, { ...model, monitors, cover }));
  const clear = findFit(model.cover);
  if (clear) return { monitors: clear, cover: model.cover };
  if (!model.cover) return;
  const lowered = guardCover(model, 0).cover;
  if (lowered >= model.cover) return;
  const monitors = findFit(lowered);
  if (monitors) return { monitors, cover: guardCover({ ...model, monitors, cover: lowered }, model.cover).cover };
}

// At near-full extension a shallow bend can clear the shelf. Try both sides
// and both elbow solutions, with room below the lower grip and the bezel.
function centeredHeavy(model: StartingSetup & { riser: Riser }, layout: MonitorLayout) {
  const screen = layout.screens[0];
  if (layout.preset !== 'superwide' || layout.singleMount !== 'heavy' ||
      screen.pose.roll || screen.pose.yaw || screen.pose.tilt) return;
  const { x } = riserPlacement(model.deskId, model.riser.x);
  const y = riserSpec.platformTop + Math.max(heavyHardware.tipY, screenSize(screen).height / 2 + screen.offsetY) + 12;
  const reach = mountSpecs.heavy.reach;
  const side = model.riser.x > 0 ? -1 : 1;
  for (const margin of [6, 4, 8, 2, 10, 12]) {
    for (const direction of [side, -side]) {
      const clampX = x + direction * (reach - margin);
      const candidate = { ...layout, clampPositions: { 0: clampX } };
      const rig = screenRig(candidate, 0, model.deskId, model.riser);
      if (rig.clampedPosition) continue;
      for (const depth of [70, 55, 40, 25, 10]) {
        const target: [number, number, number] = [x + screen.offsetX, y, rig.pivot[2] + heavyHardware.wrist + depth];
        for (const pose of alignmentPoses(rig, screen.pose, target)) {
          if (Math.abs(headSwivel(pose)) > 90) continue;
          const monitors = withPose(candidate, 0, pose);
          if (!contacts({ ...model, monitors }).length) return monitors;
        }
      }
    }
  }
}

export function fitBesideRiser(model: StartingSetup & { riser: Riser }, requested: MonitorLayout) {
  const centered = centeredHeavy(model, requested);
  if (centered) return centered;
  // Start directly below the installed clamps, even if the riser is off center.
  const clampPositions = Object.fromEntries(model.monitors.screens.map((_, index) => {
    const { key, clampX } = clampPosition(model.monitors, index, model.deskId, model.riser);
    return [key, clampX];
  }));
  const candidates = shiftedLayouts({ ...requested, clampPositions }, model.deskId, 2);
  const existing = contacts(model);
  return candidates.find(monitors => {
    const trial = { ...model, monitors };
    return existing.length ? !checkChange(model, trial) : !contacts(trial).length;
  });
}

export function fitRiser(model: StartingSetup, finish?: Placement['riser']['finish']) {
  const { monitors, deskId, cover } = model;
  const { limit } = riserPlacement(deskId, 0);
  const place = (x: number, monitors: MonitorLayout, cover: number): Placement =>
    ({ riser: { id: riserSpec.id, finish, x }, monitors, cover });
  const center = place(0, monitors, cover);
  const hit = checkChange(model, { ...model, ...center });
  const canMountOnRiser = supportsRiserMount(monitors);
  if (!hit && !canMountOnRiser) return { placement: center };

  const existingOverlap = contacts(model).length > 0;
  const fits = (placement: Placement) => existingOverlap
    ? !checkChange(model, { ...model, ...placement })
    : contacts({ ...model, ...placement }).length === 0;

  // Start from the preset's poses and clamp spacing, preserving the selected hardware and display properties.
  const startingLayout = makeLayout(monitors.preset, monitors.singleMount, monitors.dualMount);
  const reset = {
    ...startingLayout,
    screens: monitors.screens.map((screen, index) => ({ ...screen, pose: screen.laptop ? laptopPose(startingLayout.screens[index].pose) : startingLayout.screens[index].pose })),
  };
  const shelfPositions = offsets(limit, 32);
  const shelfMount = canMountOnRiser ? changeMountSurface(reset, 'riser') : undefined;
  function fitShelfMount(layout: MonitorLayout, lid: number) {
    for (const x of shelfPositions) {
      const { riser } = place(x, layout, lid);
      for (const monitors of shelfLayouts(model, layout, riser)) {
        const placement = { riser, monitors, cover: lid };
        if (fits(placement)) return placement;
      }
    }
  }

  if (shelfMount) {
    const placement = fitShelfMount(shelfMount, cover);
    if (placement) return { placement, resetMonitors: true };
    if (!hit) return { placement: center };

    // Verify lid travel on both the existing and new mount configurations.
    const lowered = cover ? guardCover(model, 0).cover : cover;
    if (lowered < cover) {
      const closed = fitShelfMount(shelfMount, lowered);
      if (closed) {
        return {
          placement: { ...closed, cover: guardCover({ ...model, ...closed }, cover).cover },
          resetMonitors: true,
        };
      }
    }
  }

  const candidates = shiftedLayouts(reset, deskId, 24);
  for (const x of shelfPositions) {
    for (const candidate of candidates) {
      const placement = place(x, candidate, cover);
      if (fits(placement)) return { placement, resetMonitors: true };
    }
  }

  // A saved custom pose might still fit beside a shifted riser, even if the preset cannot.
  for (const x of offsets(limit, 4).slice(1)) {
    const placement = place(x, monitors, cover);
    if (fits(placement)) return { placement };
  }

  return { hit };
}

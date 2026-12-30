import { getDesk } from './catalog';
import { checkChange } from './contact';
import { fitOnInstalledRiser } from './riserFit';
import { screenBounds } from './monitorSnap';
import { clampKey, makeLayout, screenRig, supportsRiserMount, type MonitorLayout, type MountType } from './monitors';
import type { Setup } from './setup';

type Model = Parameters<typeof checkChange>[0];
type Desk = Pick<Setup, 'deskId' | 'riser' | 'monitors'>;

export function mountGroups({ monitors, deskId, riser }: Desk) {
  const groups = new Map<number, number[]>();
  monitors.screens.forEach((_, i) => {
    const key = clampKey(monitors, i);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  });
  return Array.from(groups, ([key, indices]) => {
    const rig = screenRig(monitors, key, deskId, riser);
    const type: MountType = rig.mount === 'heavy' ? 'superwide' : rig.mount === 'vertical'
      ? indices.length === 4 ? 'quad' : 'stacked' : rig.mount;
    return { key, indices, type, x: rig.clampX - rig.origin, limit: rig.limit };
  });
}

type Group = ReturnType<typeof mountGroups>[number];

export function orderedMounts(model: Desk) {
  return mountGroups(model).sort((a, b) => a.x - b.x);
}

// Screen bounds relative to the clamp, including any user adjustment of the arm.
function footprint(model: Desk, group: Group) {
  const { monitors, deskId, riser } = model;
  const edges = group.indices.map(i => {
    const rig = screenRig(monitors, i, deskId, riser);
    const screen = monitors.screens[i];
    const { x } = screenBounds(screen, screen.pose, rig.vesa);
    return [x[0] - rig.clampX, x[2] - rig.clampX];
  });
  return { ...group, left: Math.min(-110, ...edges.map(e => e[0])), right: Math.max(110, ...edges.map(e => e[1])) };
}

// Relocating an entire mount is a discrete edit. Validate the destination,
// not an interpolation that would pass the displays through each other.
function pack(model: Model, monitors: MonitorLayout, order: Group[], added?: number) {
  const parts = order.map(group => footprint({ ...model, monitors }, group));
  for (const gap of [16, 40, 80, 4]) {
    let end = 0;
    const slots = parts.map(part => {
      const center = end - part.left;
      end = center + part.right + gap;
      return { ...part, center };
    });
    const lo = Math.max(...slots.map(p => -p.limit - p.center));
    const hi = Math.min(...slots.map(p => p.limit - p.center));
    if (lo > hi) continue;
    const balanced = -(end - gap) / 2;
    const fixed = slots.filter(p => p.key !== added);
    const offsets = new Set([balanced, ...fixed.map(p => p.x - p.center), lo, hi]);
    for (const offset of offsets) {
      const dx = Math.min(hi, Math.max(lo, offset));
      const clampPositions = Object.fromEntries(slots.map(p => [p.key, p.center + dx]));
      const candidate = { ...monitors, clampPositions };
      if (!checkChange(model, { ...model, monitors: candidate })) return candidate;
    }
  }
}

export function addMount(model: Setup, type: MountType) {
  const before = model.monitors;
  const fresh = makeLayout(type);
  if (!before.screens.length && !checkChange(model, { ...model, monitors: fresh })) return fresh;
  if (!before.screens.length && model.riser && supportsRiserMount(fresh)) {
    const fit = fitOnInstalledRiser({ ...model, riser: model.riser }, fresh);
    if (fit && fit.cover === model.cover) return fit.monitors;
  }
  const groups = mountGroups(model);
  if (groups.length >= 26) return;
  const key = before.screens.length;
  const monitors: MonitorLayout = key ? {
    ...makeLayout('empty'), mounts: [...groups.map(g => g.type), type],
    screens: [...before.screens, ...fresh.screens], mountSurface: before.mountSurface,
    clampPositions: Object.fromEntries(groups.map(g => [g.key, g.x])),
  } : fresh;
  if (monitors.mountSurface && !supportsRiserMount(monitors)) return;
  const next = mountGroups({ ...model, monitors }).at(-1)!;
  const existing = orderedMounts(model);
  // First try free space without moving any installed hardware.
  const span = footprint({ ...model, monitors }, next);
  const edges = existing.map(g => footprint(model, g));
  const positions = [0, ...edges.flatMap(p => [p.x + p.right + 16 - span.left, p.x + p.left - 16 - span.right])];
  for (const x of positions.sort((a,b) => Math.abs(a) - Math.abs(b))) {
    if (Math.abs(x) > next.limit) continue;
    const halfWidth = getDesk(model.deskId).width / 2;
    if (existing.length && (x + span.left < -halfWidth || x + span.right > halfWidth)) continue;
    const candidate = { ...monitors, clampPositions: { ...monitors.clampPositions, [key]: x } };
    if (!checkChange(model, { ...model, monitors: candidate })) return candidate;
  }
  for (let i = existing.length; i >= 0; i--) {
    const order = existing.slice();
    order.splice(i, 0, next);
    const placed = pack(model, monitors, order, key);
    if (placed) return placed;
  }
}

export function removeMount(model: Model, key: number) {
  const keep = mountGroups(model).filter(group => group.key !== key);
  if (!keep.length) return makeLayout('empty');
  const layout = makeLayout(keep.length === 1 ? keep[0].type : 'empty');
  if (keep.length > 1) layout.mounts = keep.map(g => g.type);
  layout.mountSurface = model.monitors.mountSurface;
  layout.clampPositions = {};
  layout.screens = [];
  for (const group of keep) {
    layout.clampPositions[layout.screens.length] = group.x;
    layout.screens.push(...group.indices.map(i => model.monitors.screens[i]));
  }
  return layout;
}

export function reorderMount(model: Model, key: number, to: number) {
  const order = orderedMounts(model);
  const from = order.findIndex(g => g.key === key);
  if (from < 0 || !order[to] || from === to) return;
  const positions = order.map(g => g.x);
  order.splice(to, 0, ...order.splice(from, 1));
  // Swapping unequal clamps in place can leave a large gap between adjacent displays.
  const unequal = order[from].type !== order[to].type;
  if (unequal) {
    const packed = pack(model, model.monitors, order);
    if (packed) return packed;
  }
  const clampPositions = Object.fromEntries(order.map((g, i) => [g.key, positions[i]]));
  const candidate = { ...model.monitors, clampPositions };
  if (order.every((g,i) => Math.abs(positions[i]) <= g.limit) &&
      !checkChange(model, { ...model, monitors: candidate })) return candidate;
  if (!unequal) return pack(model, model.monitors, order);
}

// Rebuild the affected hardware, retaining each screen's dimensions and orientation.
export function regroupMount(model: Model, key: number) {
  const order = orderedMounts(model);
  const pos = order.findIndex(g => g.key === key);
  const source = order[pos];
  if (!source) return;
  const split = source.type === 'dual';
  if (!split && (source.type !== 'single' || order[pos + 1]?.type !== 'single')) return;
  const groups = order.map(({type, indices}) => ({type, indices}));
  const pair = split ? source.indices : [source.key, order[pos + 1].key];
  if (pair.some(i => model.monitors.screens[i].laptop)) return;
  if (split) groups.splice(pos, 1, ...pair.map(i => ({type: 'single' as const, indices: [i]})));
  else groups.splice(pos, 2, {type: 'dual', indices: pair});
  const monitors = makeLayout(groups.length === 1 ? 'dual' : 'empty');
  if (groups.length > 1) monitors.mounts = groups.map(g => g.type);
  monitors.mountSurface = model.monitors.mountSurface;
  const base = makeLayout('dual', 'single', split ? 'separate' : undefined);
  monitors.screens = groups.flatMap(g => g.indices.map(i => {
    const screen = model.monitors.screens[i];
    const slot = pair.indexOf(i);
    if (slot < 0) return screen;
    const { tilt, yaw, roll } = screen.pose;
    return { ...screen, pose: { ...base.screens[slot].pose, tilt, yaw, roll } };
  }));
  const next = mountGroups({ ...model, monitors });
  const layout = pack(model, monitors, next);
  if (layout) return {layout, selected: next[pos].key};
}

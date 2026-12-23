import type { Footprint } from './devices/spec';
import { DESK_HEIGHT, getDesk } from './catalog';
import { tabletopDisplayBounds } from './contact';
import type { DeviceOffset } from './desktopDevices';
import { deskGeometry, preview } from './geometry';
import { hangerBodies, hangerHeadsetBodies } from './hanger';
import { pcMountGeometry } from './pcMount';
import { magpadPreview } from './magpad';
import { riserGeometry, riserSpec } from './riser';
import type { Setup } from './setup';

export type DeviceSurface = 'desk' | 'riser';
export type Rect = { left: number; right: number; back: number; front: number };
const margin = 8;
export function overlaps(a: Rect, b: Rect) {
  return (
    a.left < b.right + margin - 1e-6 &&
    a.right > b.left - margin + 1e-6 &&
    a.back < b.front + margin - 1e-6 &&
    a.front > b.back - margin + 1e-6
  );
}

type Surface = Pick<Setup, 'deskId'> & Partial<Pick<Setup, 'riser' | 'monitors' | 'magpad'>>;

export function surfaceHeight(s: Surface, surface: DeviceSurface) {
  if (surface === 'riser' && s.riser) return riserGeometry(s.deskId, s.riser.x).top;
  return s.magpad ? magpadPreview.thickness : 0;
}

export function surfaceBounds(s: Surface, surface: DeviceSurface): Rect | undefined {
  if (surface === 'riser') {
    if (!s.riser) return;
    const shape = riserGeometry(s.deskId, s.riser.x);
    const half = riserSpec.width / 2;
    return {
      left: shape.x - half,
      right: shape.x + half,
      back: shape.platform[3][0],
      front: shape.platform[2][0],
    };
  }
  const { split, front } = deskGeometry(s.deskId, 0);
  const half = getDesk(s.deskId).width / 2;
  return { left: -half, right: half, back: split, front };
}

function obstructions(s: Surface, bottom: number, height: number) {
  const top = bottom + height + 1;
  const result: Rect[] = [];
  function add(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    if (y + ry <= bottom || y - ry >= top) return;
    result.push({ left: x - rx, right: x + rx, back: z - rz, front: z + rz });
  }
  if (s.riser) {
    for (const { at, size } of riserGeometry(s.deskId, s.riser.x).collisions)
      add(...at, size[0] / 2, size[1] / 2, size[2] / 2);
  }
  if (s.monitors) {
    for (const { center, bounds } of tabletopDisplayBounds({ ...s, monitors: s.monitors }, top, bottom))
      add(center.x, center.y, center.z, bounds.x, bounds.y, bounds.z);
  }
  return result;
}

// Search obstacle boundaries and desk edges for the closest legal center.
export function nearestPosition(
  s: Surface,
  f: Footprint,
  [x, z]: DeviceOffset,
  occupied: Rect[] = [],
  surface: DeviceSurface = 'desk',
) {
  const bounds = surfaceBounds(s, surface);
  if (!bounds) return;
  const obstacles = [...occupied, ...obstructions(s, surfaceHeight(s, surface), f.height)];
  const support = surface === 'riser' ? (f.support ?? f) : f;
  const minX = bounds.left + margin + support.left,
    maxX = bounds.right - margin - support.right;
  const minZ = bounds.back + margin + support.back,
    maxZ = bounds.front - margin - support.front;
  return nearestClearCenter(f, [x, z], obstacles, { left: minX, right: maxX, back: minZ, front: maxZ });
}

// Restrict magnetic accessories to the exposed strip under the front lip.
// The origin is the bottom of the model directly below the edge, independent of the mat.
export function frontMagnetPosition(
  s: Pick<Setup, 'deskId' | 'hanger' | 'pcMount'>,
  f: Footprint,
  x: number,
  occupied: Rect[],
) {
  const desk = getDesk(s.deskId);
  const { front, split } = deskGeometry(s.deskId, 0);
  const crossbarFront = split + preview.crossbar.offsetFromSplit + preview.crossbar.depth / 2;
  const bottom = -desk.thickness - f.height;
  if (front - f.back < crossbarFront + margin || bottom <= -DESK_HEIGHT.min) return;
  const obstacles = [...occupied];
  function block({ at: [cx, cy, cz], size: [w, h, d] }: { at: number[]; size: number[] }) {
    if (cy + h / 2 <= bottom || cy - h / 2 >= -desk.thickness) return;
    obstacles.push({ left: cx - w / 2, right: cx + w / 2, back: cz - d / 2, front: cz + d / 2 });
  }
  if (s.hanger) {
    hangerBodies(s.deskId, s.hanger).forEach(block);
    hangerHeadsetBodies(s.deskId, s.hanger).forEach(block);
  }
  if (s.pcMount) {
    const { parts, tower } = pcMountGeometry(s.deskId, s.pcMount);
    parts.forEach(block);
    block(tower);
  }
  const half = desk.width / 2;
  const rail = preview.sideRailInset + preview.sideRailWidth;
  const controls = preview.controlPanel.centerInset + preview.controlPanel.width / 2;
  return nearestClearCenter(f, [x, front], obstacles, {
    left: -half + rail + margin + f.left,
    right: half - Math.max(rail, controls) - margin - f.right,
    back: front,
    front,
  });
}

function nearestClearCenter(
  f: Footprint,
  [x, z]: DeviceOffset,
  obstacles: Rect[],
  { left: minX, right: maxX, back: minZ, front: maxZ }: Rect,
) {
  if (minX > maxX || minZ > maxZ || !Number.isFinite(x) || !Number.isFinite(z)) return;
  const xs = [Math.min(maxX, Math.max(minX, x)), minX, maxX];
  const zs = [Math.min(maxZ, Math.max(minZ, z)), minZ, maxZ];
  for (const o of obstacles) {
    xs.push(o.left - margin - f.right, o.right + margin + f.left);
    zs.push(o.back - margin - f.front, o.front + margin + f.back);
  }
  let best: DeviceOffset | undefined;
  let distance = Infinity;
  for (const a of xs)
    for (const b of zs) {
      if (a < minX || a > maxX || b < minZ || b > maxZ) continue;
      const d = Math.hypot(a - x, b - z);
      if (best && d >= distance) continue;
      const rect = { left: a - f.left, right: a + f.right, back: b - f.back, front: b + f.front };
      if (obstacles.some((o) => overlaps(o, rect))) continue;
      if (d === 0) return [a, b] as DeviceOffset;
      best = [a, b];
      distance = d;
    }
  return best;
}

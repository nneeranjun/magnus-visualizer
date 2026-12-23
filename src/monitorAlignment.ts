import { guardMonitors, withPose } from './contact';
import { bezelDepth, screenBounds } from './monitorSnap';
import { monitorIndices, mountSpecs, poses, screenRig } from './monitors';
import type { Setup } from './setup';

export const alignmentOptions = {
  top: { label: 'Top edges', axis: 'y', edge: 2 },
  middle: { label: 'Same height', axis: 'y', edge: 1 },
  bottom: { label: 'Bottom edges', axis: 'y', edge: 0 },
  stack: { label: 'Stack center', axis: 'x', edge: 1 },
} as const;

export type Alignment = keyof typeof alignmentOptions | 'snap';

function boundsFor({ monitors, deskId, riser }: Setup, index: number) {
  const screen = monitors.screens[index];
  return screenBounds(screen, screen.pose, screenRig(monitors, index, deskId, riser).vesa);
}

// Pick the nearest facing edges, preferring a row or column over a diagonal.
export function closestScreen(setup: Setup, index: number, others: number[]) {
  const a = boundsFor(setup, index);
  let closest = others[0], distance = Infinity, offset = Infinity;
  const { monitors, deskId, riser } = setup;
  const depth = (i: number, axis: 'x' | 'y', direction: number) =>
    bezelDepth(monitors.screens[i], screenRig(monitors, i, deskId, riser).vesa, axis, direction);
  for (const i of others) {
    const b = boundsFor(setup, i);
    const dx = Math.max(0, a.x[0] - b.x[2], b.x[0] - a.x[2]);
    const dy = Math.max(0, a.y[0] - b.y[2], b.y[0] - a.y[2]);
    const axis = isStackedPair(setup, index, i) ? 'y' : 'x';
    const direction = a[axis][1] < b[axis][1] ? 1 : -1;
    const score = Math.hypot(dx, dy, depth(index, axis, direction) - depth(i, axis, -direction));
    const cross = axis === 'x' ? 'y' : 'x';
    const shift = Math.abs(a[cross][1] - b[cross][1]);
    if (score < distance - 0.001 || (Math.abs(score - distance) <= 0.001 && shift < offset)) {
      offset = shift;
      closest = i;
      distance = score;
    }
  }
  return closest;
}

export function snapNearest(setup: Setup, index: number) {
  const screens = monitorIndices(setup.monitors);
  const others = screens.filter(i => i !== index);
  if (!screens.includes(index) || !others.length) return;
  const target = closestScreen(setup, index, others);
  return { target, result: alignMonitors(setup, index, target, 'snap', true) };
}

export function isStackedPair(setup: Setup, index: number, other: number) {
  const a = boundsFor(setup, index), b = boundsFor(setup, other);
  return Math.abs(a.y[1] - b.y[1]) > Math.abs(a.x[1] - b.x[1]);
}

export function alignmentPoses(rig: ReturnType<typeof screenRig>, pose: Setup['monitors']['screens'][number]['pose'],
  target: [number, number, number]) {
  const [x, y, z] = target.map((value, index) => value - rig.pivot[index]);
  const spec = mountSpecs[rig.mount];
  const [lower, upper] = spec.links;
  const rise = (y - spec.lowerRise) / upper;
  if (Math.abs(rise) > 1) return [];
  const lift = Math.asin(rise);
  const first = Math.sqrt(lower * lower - spec.lowerRise * spec.lowerRise);
  const second = upper * Math.cos(lift);
  const cosine = (x * x + z * z - first * first - second * second) / (2 * first * second);
  if (Math.abs(cosine) > 1) return [];
  const deg = 180 / Math.PI;
  return [-1, 1].map((side) => {
    const elbow = side * Math.acos(cosine);
    const base = Math.atan2(x, z) - Math.atan2(second * Math.sin(elbow), first + second * Math.cos(elbow));
    return { ...pose, baseYaw: (base * deg + 540) % 360 - 180, elbowYaw: elbow * deg, lift: lift * deg };
  }).filter((candidate) => (['lift', 'elbowYaw'] as const).every((joint) =>
    candidate[joint] >= poses[joint].min && candidate[joint] <= poses[joint].max))
    .sort((a, b) => Math.hypot(a.baseYaw - pose.baseYaw, a.elbowYaw - pose.elbowYaw) -
      Math.hypot(b.baseYaw - pose.baseYaw, b.elbowYaw - pose.elbowYaw));
}

export function alignMonitors(setup: Setup, movingIndex: number, referenceIndex: number, alignment: Alignment, relaxCenter = false) {
  const { monitors, deskId, riser } = setup;
  const moving = monitors.screens[movingIndex];
  const reference = monitors.screens[referenceIndex];
  if (!moving || !reference || movingIndex === referenceIndex || moving.laptop || reference.laptop) return undefined;
  const rig = screenRig(monitors, movingIndex, deskId, riser);
  const a = boundsFor(setup, movingIndex), b = boundsFor(setup, referenceIndex);
  const [x, y, z] = rig.vesa;
  const delta = { x: 0, y: 0 };
  let faceOffset = 0;
  if (alignment === 'snap') {
    // Center on the perpendicular axis and leave the same 4 mm clearance as resizing.
    const axis = isStackedPair(setup, movingIndex, referenceIndex) ? 'y' : 'x';
    const center = axis === 'x' ? 'y' : 'x';
    const direction = a[axis][1] < b[axis][1] ? 1 : -1;
    const referenceRig = screenRig(monitors, referenceIndex, deskId, riser);
    faceOffset = bezelDepth(reference, referenceRig.vesa, axis, -direction) -
      bezelDepth(moving, rig.vesa, axis, direction);
    delta[center] = b[center][1] - a[center][1];
    delta[axis] = a[axis][1] < b[axis][1] ? b[axis][0] - 4 - a[axis][2] : b[axis][2] + 4 - a[axis][0];
  } else {
    const { axis, edge } = alignmentOptions[alignment];
    delta[axis] = b[axis][edge] - a[axis][edge];
  }
  if (Math.max(Math.abs(delta.x), Math.abs(delta.y), Math.abs(faceOffset)) <= (alignment === 'snap' ? 0.01 : 1)) return { monitors };

  let hit: ReturnType<typeof guardMonitors>['hit'];
  // Snap brings the faces together. Edge alignment keeps the original depth
  // unless a small change is needed to stay within reach.
  const depths = alignment === 'snap' ? [faceOffset] : [0, -4, 4, -10, 10, -20, 20, -35, 35];
  const positions = [delta];
  if (relaxCenter && alignment === 'snap') {
    // Keep the seam fixed. Only relax centering along the facing edges.
    const cross = isStackedPair(setup, movingIndex, referenceIndex) ? 'x' : 'y';
    const limit = Math.min(35, (Math.min(a[cross][2] - a[cross][0], b[cross][2] - b[cross][0])) / 4);
    const sign = delta[cross] > 0 ? -1 : 1;
    for (const mm of [2, 5, 10, 20, 35]) {
      if (mm > limit) break;
      for (const side of [sign, -sign]) positions.push({ ...delta, [cross]: delta[cross] + side * mm });
    }
  }
  for (const position of positions) for (const depthChange of depths) {
    if (position !== delta && hit) break;
    for (const pose of alignmentPoses(rig, moving.pose, [x + position.x, y + position.y, z + depthChange])) {
      const checked = guardMonitors(setup, withPose(monitors, movingIndex, pose), true);
      if (!checked.hit) return { monitors: checked.monitors, depthChange };
      hit ??= checked.hit;
    }
  }
  return hit ? { monitors, hit } : undefined;
}

import { getDesk } from './catalog';
import {
  clampDeviceOffset,
  desktopDevicePlacement,
  keyboards,
  mouseSpec,
  mouseAngle,
  mouseZ,
  type DeviceOffset,
} from './desktopDevices';
import { deskGeometry } from './geometry';
import { riserGeometry, riserSpec } from './riser';
import type { Setup } from './setup';

// W × D × H in mm. Published sizes are kept separate from estimated
// working clearance for extended parts and controls.
export const tabletop = {
  charger: {
    belkin: {
      name: 'Belkin BoostCharge Pro 3-in-1',
      width: 133.73,
      depth: 133.73,
      height: 143.64,
      note: 'WIZ017. Arm spacing and pad angles estimated.',
      source:
        'https://www.belkin.com/au/p/3-in-1-wireless-charger-with-official-magsafe-charging-15w/P-WIZ017.html',
    },
    anker: {
      name: 'Anker 3-in-1 Cube',
      width: 58.42,
      depth: 58.42,
      height: 63.25,
      note: 'Y1811 folded. Open hinge angle and watch tray extension estimated.',
      source: 'https://www.anker.com/uk/products/y1811',
    },
  },
  audioInterface: {
    scarlett: {
      name: 'Focusrite Scarlett 2i2 · 4th Gen',
      width: 180,
      depth: 117,
      height: 47.5,
      note: 'Control and connector positions estimated.',
      source:
        'https://userguides.focusrite.com/hc/en-gb/articles/19640392541202-Scarlett-2i2-4th-Gen-Specifications',
    },
    m2: {
      name: 'MOTU M2',
      width: 190.5,
      depth: 108,
      height: 45,
      note: 'Enclosure only. Knob depth and connector positions estimated.',
      source: 'https://paudio.com/product/motu-m2-audio-interface/',
    },
  },
} as const;

export type DeviceKind = keyof typeof tabletop;
export type TableDevice<K extends DeviceKind> = { model: keyof (typeof tabletop)[K]; position?: DeviceOffset };
type Surface = Pick<Setup, DeviceKind | 'deskId' | 'riser' | 'keyboard' | 'deviceOffset'>;

export function parseDevice<K extends DeviceKind>(kind: K, input: unknown): TableDevice<K> | undefined {
  if (input === undefined) return;
  if (
    input &&
    typeof input === 'object' &&
    'model' in input &&
    typeof input.model === 'string' &&
    Object.hasOwn(tabletop[kind], input.model)
  ) {
    const position = 'position' in input ? input.position : undefined;
    if (
      position === undefined ||
      (Array.isArray(position) && position.length === 2 && position.every(Number.isFinite))
    ) {
      return {
        model: input.model as keyof (typeof tabletop)[K],
        ...(position && { position: position as DeviceOffset }),
      };
    }
  }
  throw new Error('Invalid desktop device or placement.');
}

type Rect = { left: number; right: number; back: number; front: number };
const margin = 8;
function keyboardArea(s: Surface): Rect | undefined {
  if (!s.keyboard) return;
  const { width, depth } = keyboards[s.keyboard];
  const { z, mouseX } = desktopDevicePlacement(s.deskId, s.keyboard);
  const [x, dz] = clampDeviceOffset(s.deskId, s.keyboard, s.deviceOffset, s.riser);
  const mx = (mouseSpec.width * Math.cos(mouseAngle) + mouseSpec.depth * Math.sin(mouseAngle)) / 2;
  const mz = (mouseSpec.depth * Math.cos(mouseAngle) + mouseSpec.width * Math.sin(mouseAngle)) / 2;
  return {
    left: x - width / 2,
    right: x + mouseX + mx,
    back: z + dz + Math.min(-depth / 2, mouseZ - mz),
    front: z + dz + Math.max(depth / 2, mouseZ + mz),
  };
}

function footprint(s: Surface, kind: DeviceKind) {
  if (kind === 'charger' && s.charger) {
    const spec = tabletop.charger[s.charger.model];
    const cube = s.charger.model === 'anker';
    return {
      left: spec.width / 2,
      right: spec.width / 2 + (cube ? 39 : 0),
      back: spec.depth / 2 + (cube ? 7 : 0),
      front: spec.depth / 2,
    };
  }
  if (kind === 'audioInterface' && s.audioInterface) {
    const spec = tabletop.audioInterface[s.audioInterface.model];
    return {
      left: spec.width / 2,
      right: spec.width / 2,
      back: spec.depth / 2,
      front: spec.depth / 2 + (s.audioInterface.model === 'm2' ? 14 : 0),
    };
  }
}

function area(s: Surface, kind: DeviceKind, [x, z]: DeviceOffset): Rect {
  const f = footprint(s, kind)!;
  return { left: x - f.left, right: x + f.right, back: z - f.back, front: z + f.front };
}
function overlaps(a: Rect, b: Rect) {
  return (
    a.left < b.right + margin - 1e-6 &&
    a.right > b.left - margin + 1e-6 &&
    a.back < b.front + margin - 1e-6 &&
    a.front > b.back - margin + 1e-6
  );
}

// The nearest legal position lies on an obstacle boundary or desk edge.
// Resolve again after desk, riser, keyboard or model changes without rewriting saved positions.
function place(s: Surface, kind: DeviceKind, requested: DeviceOffset | undefined, obstacles: Rect[]) {
  const f = footprint(s, kind)!;
  const { split, front } = deskGeometry(s.deskId, 0);
  const half = getDesk(s.deskId).width / 2;
  const [x, z] = requested ?? (kind === 'charger' ? [half - 125, front - 210] : [-half + 165, front - 135]);
  const minX = -half + margin + f.left,
    maxX = half - margin - f.right;
  const minZ = split + margin + f.back,
    maxZ = front - margin - f.front;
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
      const rect = area(s, kind, [a, b]);
      if (obstacles.some((o) => overlaps(o, rect))) continue;
      best = [a, b];
      distance = d;
    }
  return best;
}

function obstacles(s: Surface) {
  const keys = keyboardArea(s);
  const result = keys ? [keys] : [];
  if (s.riser) {
    const shelf = riserGeometry(s.deskId, s.riser.x);
    result.push({
      left: shelf.x - riserSpec.width / 2,
      right: shelf.x + riserSpec.width / 2,
      back: shelf.platform[3][0],
      front: shelf.platform[2][0],
    });
  }
  return result;
}
export function devicePositions(s: Surface) {
  const occupied = obstacles(s);
  const charger = s.charger && place(s, 'charger', s.charger.position, occupied);
  if (charger) occupied.push(area(s, 'charger', charger));
  const audioInterface = s.audioInterface && place(s, 'audioInterface', s.audioInterface.position, occupied);
  return { charger, audioInterface };
}

export function moveTableDevice(s: Surface, kind: DeviceKind, target: DeviceOffset) {
  const occupied = obstacles(s);
  const other = kind === 'charger' ? 'audioInterface' : 'charger';
  const fixed = devicePositions(s)[other];
  if (fixed) occupied.push(area(s, other, fixed));
  return place(s, kind, target, occupied);
}

export function keyboardFits(s: Surface, deviceOffset: DeviceOffset) {
  const keys = keyboardArea({ ...s, deviceOffset });
  const positions = devicePositions(s);
  return (
    !keys ||
    (['charger', 'audioInterface'] as const).every((kind) => {
      const point = positions[kind];
      return !point || !overlaps(keys, area(s, kind, point));
    })
  );
}

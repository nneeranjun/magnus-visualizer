import { getDesk } from './catalog';
import { tabletopSpeakerBounds } from './contact';
import { clampDeviceOffset, desktopDevicePlacement, keyboardFootprint, type DeviceOffset } from './desktopDevices';
import { deskGeometry } from './geometry';
import {
  frontMagnetPosition,
  nearestPosition,
  overlaps,
  surfaceHeight,
  surfaceBounds,
  type DeviceSurface,
  type Rect,
} from './surfacePlacement';
import type { Setup } from './setup';
import { deviceKinds, deviceMap, registry, supportsRiser, type DeviceKind } from './devices';
import { standFootprint } from './devices/laptops';
import { centeredFootprint, type Footprint } from './devices/spec';

export { deviceKinds, parseDevice, type DeviceKind, type TableDevice } from './devices';
export const tabletop = deviceMap((kind) => registry[kind].models) as {
  [K in DeviceKind]: (typeof registry)[K]['models'];
};

type Surface = Pick<
  Setup,
  | DeviceKind
  | 'hanger'
  | 'pcMount'
  | 'deskId'
  | 'riser'
  | 'keyboard'
  | 'deviceOffset'
  | 'monitors'
  | 'magpad'
  | 'speakerStands'
  | 'speakerModel'
  | 'speakerAim'
  | 'speakerPositions'
>;

function keyboardArea(s: Surface): Rect | undefined {
  if (!s.keyboard) return;
  const f = keyboardFootprint(s.keyboard);
  const { z } = desktopDevicePlacement(s.deskId, s.keyboard);
  const [x, dz] = clampDeviceOffset(s.deskId, s.keyboard, s.deviceOffset, s);
  return { left: x - f.left, right: x + f.right, back: z + dz - f.back, front: z + dz + f.front };
}

export function footprint(s: Surface, kind: DeviceKind): Footprint | undefined {
  const device = s[kind];
  if (device?.asset) return kind === 'laptop' ? standFootprint(device.asset) : centeredFootprint(device.asset);
  return device && registry[kind].resolve(device.model).footprint;
}

function area(s: Surface, kind: DeviceKind, [x, z]: DeviceOffset): Rect {
  const f = footprint(s, kind)!;
  return { left: x - f.left, right: x + f.right, back: z - f.back, front: z + f.front };
}

export type Placement = { position: DeviceOffset; surface: DeviceSurface; y: number };

function defaultPosition(s: Surface, kind: DeviceKind): DeviceOffset {
  const { split, front } = deskGeometry(s.deskId, 0);
  const half = getDesk(s.deskId).width / 2;
  const f = footprint(s, kind)!;
  const { side, edgeInset, mount } = registry[kind];
  const x = side === 'left' ? -half + f.left + edgeInset : half - f.right - edgeInset;
  return [x, mount.type === 'front-magnet' ? front : split + f.back + mount.rearInset];
}

function place(
  s: Surface,
  kind: DeviceKind,
  target: DeviceOffset,
  surface: DeviceSurface,
  positions: Partial<Record<DeviceKind, Placement>>,
): Placement | undefined {
  if (surface === 'riser' && !supportsRiser(kind)) return;
  const size = footprint(s, kind)!;
  const magnetic = registry[kind].mount.type === 'front-magnet';
  const y = magnetic ? -getDesk(s.deskId).thickness - size.height : surfaceHeight(s, surface);
  const top = y + size.height;
  const occupied = magnetic ? [] : tabletopSpeakerBounds(s, y, top);
  const keys = !magnetic && surface === 'desk' && keyboardArea(s);
  if (keys) occupied.push(keys);
  for (const other of deviceKinds) {
    const placement = positions[other];
    if (other === kind || !placement) continue;
    if (placement.y < top && placement.y + footprint(s, other)!.height > y)
      occupied.push(area(s, other, placement.position));
  }
  const position = magnetic
    ? frontMagnetPosition(s, size, target[0], occupied)
    : nearestPosition(s, size, target, occupied, surface);
  if (position) return { position, surface, y };
}

function shelfCenter(s: Surface): DeviceOffset | undefined {
  const bounds = surfaceBounds(s, 'riser');
  if (bounds) return [(bounds.left + bounds.right) / 2, (bounds.back + bounds.front) / 2];
}

// Shelf offsets are relative to the riser so devices follow it sideways.
export function devicePositions(s: Surface) {
  const positions: Partial<Record<DeviceKind, Placement>> = {};
  for (const kind of deviceKinds) {
    const device = s[kind];
    if (!device) continue;
    if (device.surface === 'riser') {
      const center = shelfCenter(s);
      if (center && device.position) {
        const target: DeviceOffset = [center[0] + device.position[0], center[1] + device.position[1]];
        positions[kind] = place(s, kind, target, 'riser', positions) ?? place(s, kind, target, 'desk', positions);
        continue;
      }
    }
    positions[kind] = place(
      s,
      kind,
      device.surface ? defaultPosition(s, kind) : (device.position ?? defaultPosition(s, kind)),
      'desk',
      positions,
    );
  }
  return positions;
}

// Do not install an item that would disappear or leave a previously fitted device without a home.
export function canInstallDevice(s: Surface, kind: DeviceKind, model: string = registry[kind].defaultModel) {
  if (!Object.hasOwn(registry[kind].models, model)) return false;
  const candidate = { ...s, [kind]: { ...s[kind], model, asset: undefined } };
  const placed = devicePositions(candidate);
  return deviceKinds.every((key) => !candidate[key] || !!placed[key]);
}

export function moveTableDevice(
  s: Surface,
  kind: DeviceKind,
  deskTarget: DeviceOffset,
  riserTarget?: DeviceOffset,
): { position: DeviceOffset; surface?: 'riser' } | undefined {
  if (!s[kind]) return;
  const positions = devicePositions(s);
  const bounds = surfaceBounds(s, 'riser');
  if (supportsRiser(kind) && bounds && riserTarget) {
    const [x, z] = riserTarget;
    if (x >= bounds.left && x <= bounds.right && z >= bounds.back && z <= bounds.front) {
      const shelf = place(s, kind, riserTarget, 'riser', positions);
      const center = shelfCenter(s)!;
      if (shelf) {
        const position: DeviceOffset = [shelf.position[0] - center[0], shelf.position[1] - center[1]];
        return { position, surface: 'riser' };
      }
    }
  }
  const desk = place(s, kind, deskTarget, 'desk', positions);
  if (desk) return { position: desk.position };
}

export function keyboardFits(s: Surface, offset: DeviceOffset) {
  const keys = keyboardArea({ ...s, deviceOffset: offset });
  if (!keys || !s.keyboard) return true;
  const top = surfaceHeight(s, 'desk') + keyboardFootprint(s.keyboard).height;
  const positions = devicePositions(s);
  return deviceKinds.every((kind) => {
    const placement = positions[kind];
    return (
      !placement || placement.y < 0 || placement.y >= top || !overlaps(keys, area(s, kind, placement.position))
    );
  });
}

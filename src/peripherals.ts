import { tabletop, kinds, footprint, devicePositions, type DeviceKind } from './tabletop';
import {
  mouseFootprint,
  mouseCenter,
  mouseSpec,
  mouseZ,
  keyboardFootprint,
  keyboards,
  desktopDevicePlacement,
  clampDeviceOffset,
  type DeviceOffset,
  type KeyboardId,
} from './desktopDevices';
import type { Setup } from './setup';
import { getDesk } from './catalog';
import { deskGeometry } from './geometry';
import { tabletopSpeakerBounds } from './contact';
import { nearestPosition, surfaceBounds, surfaceHeight, type Rect } from './surfacePlacement';

export type Family = DeviceKind | 'keyboard' | 'mouse';
export type Product = { kind: Family; model: string };
// A linked pair keeps its original saved kind and a shared transform.
export type Instance = Omit<Product, 'kind'> & {
  kind: Family | 'keyboardMouse';
  id: string;
  turns?: number;
  position?: DeviceOffset;
  surface?: 'riser';
};
export const limit = 32;
export const labels: Record<Family, string> = {
  audioInterface: 'Audio interfaces',
  hub: 'Hubs & docks',
  keyboard: 'Keyboards',
  mouse: 'Mice',
  laptop: 'Laptops',
};
export function productSpec({ kind, model }: Product) {
  if (kind === 'keyboard') return keyboards[model as KeyboardId];
  if (kind === 'mouse') return mouseSpec;
  if (kind === 'hub') return tabletop.hub[model as keyof typeof tabletop.hub];
  if (kind === 'laptop') return tabletop.laptop[model as keyof typeof tabletop.laptop];
  return tabletop.audioInterface[model as keyof typeof tabletop.audioInterface];
}
export const productName = (p: Product) => productSpec(p).name;
export const productKey = (p: Product) => p.kind + '/' + p.model;
export const mouseProduct: Product = { kind: 'mouse', model: 'superlight2' };
export const isInput = (kind: Instance['kind']) =>
  kind === 'keyboardMouse' || kind === 'keyboard' || kind === 'mouse';

export function components(item: Instance): (Product & { id: string })[] {
  if (item.kind !== 'keyboardMouse') return [{ ...item, kind: item.kind }];
  return [
    { id: item.id, kind: 'keyboard', model: item.model },
    { id: item.id, ...mouseProduct },
  ];
}

// The pair origin is the keyboard center. Preserve the mouse center when
// joining or splitting, even after the pair has been rotated on the desk.
function mouseOffset(item: Instance): DeviceOffset {
  let x = mouseCenter(item.model as KeyboardId),
    z = mouseZ;
  const turns = item.turns ?? 0;
  for (let i = 0; i < turns; i++) [x, z] = [z, -x];
  return [x, z];
}

export function linkInput(s: Setup, added: Instance, selectedId: string): Instance {
  if (added.kind !== 'mouse' && added.kind !== 'keyboard') return added;
  const target = added.kind === 'mouse' ? 'keyboard' : 'mouse';
  const peers = s.instances?.filter((d) => d.kind === target);
  const peer = peers?.find((d) => d.id === selectedId) ?? peers?.at(-1);
  if (!peer) return added;
  const keyboard = peer.kind === 'keyboard' ? peer : added;
  const pair: Instance = { ...peer, kind: 'keyboardMouse', model: keyboard.model };
  const pos = placements(s).get(peer.id)?.position;
  const [dx, dz] = mouseOffset(pair);
  return { ...pair, position: pos && peer.kind === 'mouse' ? [pos[0] - dx, pos[1] - dz] : pos };
}

export function removePart(s: Setup, item: Instance, mouse: boolean) {
  const items = s.instances ?? [];
  if (item.kind !== 'keyboardMouse') return items.filter((d) => d.id !== item.id);
  const [dx, dz] = mouseOffset(item);
  const pos = placements(s).get(item.id)?.position;
  const [keyboard, pointer] = components(item);
  const remaining: Instance = mouse
    ? { ...keyboard, turns: item.turns, position: pos }
    : { ...pointer, turns: item.turns, position: pos && [pos[0] + dx, pos[1] + dz] };
  return items.map((d) => (d.id === item.id ? remaining : d));
}

export function parseInstances(input: unknown): Instance[] {
  if (!Array.isArray(input) || input.length > limit) throw Error('Invalid peripheral list.');
  const ids = new Set<string>();
  return input.map((value) => {
    if (!value || typeof value !== 'object') throw Error('Invalid peripheral.');
    const { id, kind, model, position, surface, turns } = value;
    if (
      typeof model !== 'string' ||
      typeof id !== 'string' ||
      !/^[a-z0-9-]{1,48}$/.test(id) ||
      ids.has(id) ||
      (turns !== undefined && ![0, 1, 2, 3].includes(turns)) ||
      (position !== undefined &&
        (!Array.isArray(position) ||
          position.length !== 2 ||
          !position.every((x: unknown) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 5000))) ||
      (surface !== undefined && (surface !== 'riser' || !position || isInput(kind)))
    )
      throw Error('Invalid peripheral placement.');
    ids.add(id);
    const valid =
      kind === 'keyboardMouse' || kind === 'keyboard'
        ? Object.hasOwn(keyboards, model)
        : kind === 'mouse'
          ? model === mouseProduct.model
          : typeof kind === 'string' &&
            Object.hasOwn(tabletop, kind) &&
            Object.hasOwn(tabletop[kind as DeviceKind], model);
    if (!valid) throw Error('Invalid peripheral model.');
    return {
      kind,
      model,
      id,
      ...(turns !== undefined && { turns }),
      ...(position && { position }),
      ...(surface && { surface }),
    };
  });
}

// Convert the old single slots when entering the editor.
export function migratePeripherals(s: Setup): Setup {
  if (s.instances || (!s.keyboard && !kinds.some((k) => s[k]))) return s;
  const next = { ...s };
  const instances: Instance[] = [];
  if (s.keyboard) {
    const [x, dz] = clampDeviceOffset(s.deskId, s.keyboard, s.deviceOffset, s);
    instances.push({
      id: 'keyboard',
      kind: 'keyboardMouse',
      model: s.keyboard,
      position: [x, desktopDevicePlacement(s.deskId, s.keyboard).z + dz],
    });
    delete next.keyboard;
    delete next.mouse;
    delete next.deviceOffset;
  }
  const previous = devicePositions(s);
  for (const kind of kinds) {
    const device = s[kind];
    if (device)
      instances.push({
        ...device,
        kind,
        id: kind.toLowerCase(),
        position: device.position ?? previous[kind]?.position,
      });
    delete next[kind];
  }
  return { ...next, instances };
}
type Footprint = Rect & { height: number; support?: Rect };
export function boundsFor(d: Instance): Footprint {
  let f: Footprint =
    d.kind === 'mouse'
      ? mouseFootprint()
      : d.kind === 'keyboardMouse' || d.kind === 'keyboard'
        ? keyboardFootprint(d.model as KeyboardId, d.kind === 'keyboardMouse')
        : footprint({ [d.kind]: { model: d.model } }, d.kind)!;
  const rotate = (a: Omit<Footprint, 'height' | 'support'>) => ({
    left: a.back,
    right: a.front,
    back: a.right,
    front: a.left,
  });
  for (let i = 0; i < (d.turns ?? 0); i++)
    f = { ...rotate(f), height: f.height, ...(f.support && { support: rotate(f.support) }) };
  return f;
}
type Location = { position: DeviceOffset; surface: 'desk' | 'riser'; y: number };
export type Placed = Map<string, Location>;
function center(s: Setup) {
  const b = surfaceBounds(s, 'riser');
  return b && { x: (b.left + b.right) / 2, z: (b.back + b.front) / 2 };
}
function fit(
  s: Setup,
  d: Instance,
  placed: Placed,
  target: DeviceOffset,
  surface: Location['surface'],
): Location | undefined {
  const f = boundsFor(d);
  const y = surfaceHeight(s, surface);
  const occupied: Rect[] = tabletopSpeakerBounds(s, y, y + f.height);
  for (const other of s.instances ?? []) {
    const p = placed.get(other.id);
    if (!p || other.id === d.id) continue;
    const size = boundsFor(other);
    if (p.y >= y + f.height || p.y + size.height <= y) continue;
    const [x, z] = p.position;
    occupied.push({ left: x - size.left, right: x + size.right, back: z - size.back, front: z + size.front });
  }
  const position = nearestPosition(s, f, target, occupied, surface);
  if (position) return { position, surface, y };
}
export function placements(s: Setup): Placed {
  const placed: Placed = new Map();
  if (!s.instances?.length) return placed;
  const shelf = center(s);
  const half = getDesk(s.deskId).width / 2;
  const { front, split } = deskGeometry(s.deskId, 0);
  for (const d of s.instances) {
    let result: Location | undefined;
    const f = boundsFor(d);
    const left = d.kind === 'hub';
    const target: DeviceOffset = isInput(d.kind)
      ? [d.kind === 'mouse' ? 290 : 0, front - 130 + (d.kind === 'mouse' ? mouseZ : 0)]
      : [
          left ? -half + f.left + 32 : half - f.right - (d.kind === 'laptop' ? 44 : 32),
          split + f.back + (d.kind === 'laptop' ? 45 : 34),
        ];
    if (d.surface && shelf && d.position)
      result = fit(s, d, placed, [shelf.x + d.position[0], shelf.z + d.position[1]], 'riser');
    result ??= fit(s, d, placed, d.surface ? target : (d.position ?? target), 'desk');
    if (result) placed.set(d.id, result);
  }
  return placed;
}
export function moveInstance(s: Setup, index: number, target: DeviceOffset, shelfTarget?: DeviceOffset) {
  const d = s.instances?.[index];
  if (!d) return;
  const placed = placements(s);
  const b = surfaceBounds(s, 'riser'),
    c = center(s);
  if (
    !isInput(d.kind) &&
    shelfTarget &&
    b &&
    c &&
    shelfTarget[0] >= b.left &&
    shelfTarget[0] <= b.right &&
    shelfTarget[1] >= b.back &&
    shelfTarget[1] <= b.front
  ) {
    const p = fit(s, d, placed, shelfTarget, 'riser');
    if (p)
      return {
        ...d,
        position: [p.position[0] - c.x, p.position[1] - c.z] as DeviceOffset,
        surface: 'riser' as const,
      };
  }
  const p = fit(s, d, placed, target, 'desk');
  if (p) return { ...d, position: p.position, surface: undefined };
}

// Resolve just the edited item against its neighbours, then persist the fitted
// center so removing another copy never makes this one jump into its place.
export function install(s: Setup, item: Instance): Instance[] | undefined {
  const all = s.instances ?? [];
  const previous = placements(s);
  const peers = all.filter((d) => d.id !== item.id);
  if (peers.length >= limit) return;
  const ordered = [...peers, item];
  const next = placements({ ...s, instances: ordered });
  if (next.size !== ordered.length) return;
  for (const d of peers) {
    const a = previous.get(d.id),
      b = next.get(d.id)!;
    if (a && (a.surface !== b.surface || a.position.some((x, i) => Math.abs(x - b.position[i]) > 0.01))) return;
  }
  const p = next.get(item.id)!;
  const shelf = p.surface === 'riser' && center(s);
  const fitted: Instance = {
    ...item,
    position: shelf ? [p.position[0] - shelf.x, p.position[1] - shelf.z] : p.position,
    surface: shelf ? 'riser' : undefined,
  };
  return peers.length === all.length ? [...all, fitted] : all.map((d) => (d.id === item.id ? fitted : d));
}

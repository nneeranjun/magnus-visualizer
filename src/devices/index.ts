import { parseAsset, type Asset } from '../imports/data';
import type { Finish } from '../catalog';
import type { DeviceOffset } from '../desktopDevices';
import { registry } from './registry';

export { registry };
export type DeviceKind = keyof typeof registry;
type ModelIds = { [K in DeviceKind]: keyof (typeof registry)[K]['models'] & string };
export type DeviceModel<K extends DeviceKind> = ModelIds[K];
export type TableDevice<K extends DeviceKind> = {
  model: DeviceModel<K>;
  asset?: Asset;
  position?: DeviceOffset;
  surface?: 'riser';
  finish?: Finish;
};
export type DeviceState = { [K in DeviceKind]?: TableDevice<K> };

export const deviceKinds = Object.keys(registry) as readonly DeviceKind[];
// Menu order is the reverse of placement priority.
export const menuKinds = [...deviceKinds].reverse();

export function isDeviceKind(value: unknown): value is DeviceKind {
  return typeof value === 'string' && Object.hasOwn(registry, value);
}

export function deviceMap<T>(value: (kind: DeviceKind) => T) {
  return Object.fromEntries(deviceKinds.map((kind) => [kind, value(kind)])) as Record<DeviceKind, T>;
}

export function deviceSnapshot(setup: DeviceState): DeviceState {
  return deviceMap((kind) => setup[kind]) as DeviceState;
}

export function supportsRiser(kind: DeviceKind) {
  const { mount } = registry[kind];
  return mount.type === 'surface' && mount.riser;
}

export function hasDeviceLead(setup: DeviceState) {
  return deviceKinds.some((kind) => setup[kind] && !setup[kind].asset && registry[kind].rearLead);
}

function validOffset(value: unknown): value is DeviceOffset {
  return Array.isArray(value) && value.length === 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

export function parseDevice<K extends DeviceKind>(kind: K, input: unknown): TableDevice<K> | undefined {
  if (input === undefined) return;
  if (!isDeviceKind(kind) || !input || typeof input !== 'object') throw new Error('Invalid desktop device.');
  const { model, position, surface, finish, vertical, asset } = input as Record<string, unknown>;
  const family = registry[kind];
  // Earlier laptop links could specify a vertical mode. The stand is now the only mode.
  if (
    typeof model !== 'string' ||
    !Object.hasOwn(family.models, model) ||
    (vertical !== undefined && !(kind === 'laptop' && vertical === true)) ||
    (finish !== undefined && !((finish === 'black' || finish === 'white') && family.finishes?.includes(finish))) ||
    (surface !== undefined && !(supportsRiser(kind) && surface === 'riser' && position !== undefined)) ||
    (position !== undefined && !validOffset(position))
  ) {
    throw new Error('Invalid desktop device or placement.');
  }
  return {
    model: model as DeviceModel<K>,
    ...(asset !== undefined && { asset: parseAsset(asset, kind) }),
    ...(position && { position }),
    ...(surface === 'riser' && { surface }),
    ...(finish && { finish }),
  };
}

export function parseDevices(input: Record<string, unknown>, version: number): DeviceState {
  const result: DeviceState = {};
  for (const kind of deviceKinds) {
    if (version >= registry[kind].since && input[kind] !== undefined)
      Object.assign(result, { [kind]: parseDevice(kind, input[kind]) });
  }
  return result;
}

export function clearRiserPositions(setup: DeviceState): DeviceState {
  const result: DeviceState = {};
  for (const kind of deviceKinds) {
    const device = setup[kind];
    if (device?.surface !== 'riser') continue;
    const { surface, position, ...rest } = device;
    Object.assign(result, { [kind]: rest });
  }
  return result;
}

import type { DeviceKind } from '../devices';
import type { DimensionsMm } from '../devices/spec';

export const localImporter = import.meta.env.DEV && import.meta.env.MODE === 'importer';
export const assetId = /^[a-f0-9]{32}$/;
export type Asset = DimensionsMm & { id: string; name: string; kind: DeviceKind };
export type Job = {
  id: string;
  url: string;
  hint?: { asin: string; domain: string; title?: string };
  state: 'looking' | 'confirm' | 'building' | 'ready' | 'failed';
  progress?: string;
  asset?: Asset;
};
export function parseAsset(value: unknown, family: DeviceKind): Asset {
  const { id, name, kind, width, depth, height } = (value ?? {}) as Asset;
  if (
    typeof id !== 'string' ||
    !assetId.test(id) ||
    kind !== family ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 150 ||
    ![width, depth, height].every((n) => Number.isFinite(n) && n >= 1 && n <= 1200) ||
    (kind === 'laptop' && height > 25.4)
  )
    throw Error('Invalid local device.');
  return { id, name, kind, width, depth, height };
}
export const sizeText = (a: Asset) => [a.width, a.depth, a.height].join(' × ') + ' mm';

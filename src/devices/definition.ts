import type { LucideIcon } from 'lucide-react';
import type { Finish } from '../catalog';
import { centeredFootprint, type DeviceSpec, type Footprint } from './spec';

// All devices have a fixed orientation. Their support determines their degrees of freedom.
// A magnetic attachment registers against the front edge with its top face on the underside.
export type DeviceMount = { type: 'surface'; riser: boolean; rearInset: number } | { type: 'front-magnet' };

export interface RearLead {
  type: 'usb' | 'dc';
  name: string;
  port: { x: number; y: number; z: number };
}

type Models = Record<string, DeviceSpec>;
interface DeviceDefinition<M extends Models> {
  label: string;
  modelLabel?: string;
  icon: LucideIcon;
  groupName: string;
  since: number;
  models: M;
  defaultModel: NoInfer<keyof M & string>;
  mount: DeviceMount;
  side: 'left' | 'right';
  edgeInset: number;
  finishes?: readonly Finish[];
  footprint?: (model: keyof M & string) => Footprint;
  rearLead?: (model: keyof M & string) => RearLead;
}

function validMount(mount: DeviceMount, wired: boolean) {
  switch (mount.type) {
    case 'surface':
      return typeof mount.riser === 'boolean' && Number.isFinite(mount.rearInset) && mount.rearInset >= 0;
    case 'front-magnet':
      return !wired;
    default:
      return false;
  }
}

function positive(n: number) {
  return Number.isFinite(n) && n > 0;
}

const sides = ['left', 'right', 'back', 'front'] as const;

// Check the trusted catalog once, independently of any saved or shared setup.
export function defineDevice<const M extends Models>(definition: DeviceDefinition<M>) {
  const { models, mount, defaultModel, finishes, edgeInset } = definition;
  if (!Object.hasOwn(models, defaultModel) || !Number.isInteger(definition.since) || definition.since < 1)
    throw new Error('Invalid device default or setup version.');
  if (!Number.isFinite(edgeInset) || edgeInset < 0 || !validMount(mount, !!definition.rearLead))
    throw new Error('Unsupported desk attachment or placement.');
  if (
    finishes &&
    (!finishes.length ||
      new Set(finishes).size !== finishes.length ||
      finishes.some((f) => f !== 'black' && f !== 'white'))
  )
    throw new Error('Invalid device finishes.');

  const entries = new Map<string, { spec: DeviceSpec; footprint: Footprint; lead?: RearLead }>();
  for (const model of Object.keys(models)) {
    const spec = models[model];
    const f = definition.footprint?.(model) ?? centeredFootprint(spec);
    if (
      !model ||
      ![spec.width, spec.height, spec.depth, f.height].every(positive) ||
      !sides.every(
        (side) => positive(f[side]) && (!f.support || (positive(f.support[side]) && f.support[side] <= f[side])),
      )
    )
      throw new Error('Invalid device dimensions or support for ' + model);
    const lead = definition.rearLead?.(model);
    if (lead) {
      const { x, y, z } = lead.port;
      if (
        ![x, y, z].every(Number.isFinite) ||
        x < -f.left ||
        x > f.right ||
        y < 0 ||
        y > f.height ||
        z < -f.back - 1e-6 ||
        z >= 0
      )
        throw new Error('Invalid rear socket for ' + model);
    }
    entries.set(model, { spec, footprint: f, lead });
  }

  function resolve(model: string) {
    const entry = entries.get(model);
    if (!entry) throw new Error('Unknown device model.');
    return entry;
  }

  return { ...definition, resolve };
}

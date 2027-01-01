import type { SlideMacId } from './slideMac';

export interface SlideEdge {
  tier: 'magnet' | 'solo';
  side: 'left' | 'right';
  model: SlideMacId;
  loaded: boolean;
  leads?: 1 | 2;
  /** Magnet only, relative position on the available side span. */
  offset?: number;
  /** Solo only, desktop X/Z in millimetres and swivel in degrees. */
  position?: [number, number];
  rotation?: number;
}

export const defaultSlideEdge: SlideEdge = {
  tier: 'magnet', side: 'left', model: 'pro14', loaded: true,
};

// Manufacturer variants from https://dockedbydesign.com/products.json?limit=250.
// MAGNUS-specific Left and Right only. The Solo swivels on an adhesive magnetic
// ring and is the same product on both sides of the desk.
const variants: Record<SlideMacId, { left: number; right: number; solo: number }> = {
  pro14: { left: 59539926352203, right: 59539926417739, solo: 58467068019019 },
  pro16: { left: 59539926614347, right: 59539926679883, solo: 58467068084555 },
  pro13: { left: 59539926745419, right: 59539926810955, solo: 58467067986251 },
  air13: { left: 59539926876491, right: 59539926942027, solo: 58467068150091 },
  air15: { left: 59539927007563, right: 59539927073099, solo: 59033902580043 },
  neo: { left: 59539927138635, right: 59539927204171, solo: 58467068215627 },
};
const models = Object.keys(variants) as SlideMacId[];

// https://dockedbydesign.com/products/slideedge-magnet-pro-macbook describes
// six magnets gripping the side and underside of the frame. Neither listing
// publishes an overall envelope. Charcoal Black uses the brand's PLA swatch.
export function slideProduct({ tier, model, side }: SlideEdge) {
  const magnet = tier === 'magnet';
  const handle = magnet ? 'slideedge-magnet-pro-macbook' : 'slidebase-solo-pro-macbook';
  const variant = variants[model][magnet ? side : 'solo'];
  return {
    name: magnet ? 'SlideEdge Magnet Pro' : 'SlideBase Solo Pro',
    url: `https://dockedbydesign.com/products/${handle}?variant=${variant}`,
    material: 'Matte PLA', color: '#1b1b1b', finish: 'Charcoal Black',
    gbps: 80, watts: 240, models,
  };
}

export function normalizeSlideEdge({ tier, side, model, loaded, leads, offset, position, rotation }: SlideEdge): SlideEdge {
  const dock: SlideEdge = { tier, side, model, loaded };
  if (leads !== undefined) dock.leads = leads;
  if (tier === 'magnet') {
    if (offset !== undefined) dock.offset = offset;
  } else {
    if (position !== undefined) dock.position = [...position];
    if (rotation !== undefined) dock.rotation = rotation;
  }
  return dock;
}

export function parseSlideEdge(value: unknown): SlideEdge | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { tier, side, model, loaded, leads, offset, position, rotation } = value as Partial<SlideEdge>;
  if ((tier !== 'magnet' && tier !== 'solo') || (side !== 'left' && side !== 'right') ||
      !model || !models.includes(model) || typeof loaded !== 'boolean' ||
      (leads !== undefined && leads !== 1 && leads !== 2) ||
      (offset !== undefined && (!Number.isFinite(offset) || Math.abs(offset) > 1)) ||
      (position !== undefined && (!Array.isArray(position) || position.length !== 2 ||
        !Number.isFinite(position[0]) || !Number.isFinite(position[1]))) ||
      (rotation !== undefined && (!Number.isFinite(rotation) || Math.abs(rotation) > 180))) {
    return null;
  }
  return normalizeSlideEdge({ tier, side, model, loaded, leads, offset, position, rotation });
}

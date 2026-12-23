import { centeredFootprint, rearConnector, type DeviceSpec } from './spec';

interface AudioSpec extends DeviceSpec {
  scope: 'overall' | 'enclosure';
  rearProjection: number;
  usb: { x: number; y: number };
  dcX?: number;
}

// Panel offsets estimated from the published case widths and panel artwork.
// https://cdn-data.motu.com/manuals/usb-c-audio/M_Series_User_Guide.pdf#page=7
// https://fael-downloads-prod.focusrite.com/customer/prod/downloads/scarlett_2i2_4th_gen_user_guide-pdf-en.pdf#page=9
export const interfaces = {
  scarlett: {
    sourceKind: 'manufacturer',
    scope: 'overall',
    rearProjection: 2.6, // XLR rim
    usb: { x: -50, y: -11 },
    dcX: -65,
    name: 'Focusrite Scarlett 2i2 · 4th Gen',
    width: 180,
    depth: 117,
    height: 47.5,
    note: 'Control and connector positions estimated.',
    source:
      'https://userguides.focusrite.com/hc/en-gb/articles/19640392541202-Scarlett-2i2-4th-Gen-Specifications',
  },
  m2: {
    sourceKind: 'retailer',
    scope: 'enclosure',
    rearProjection: 3.15, // RCA socket
    usb: { x: -17, y: -11 },
    name: 'MOTU M2',
    width: 190.5,
    depth: 107.95,
    height: 44.45,
    note: 'Enclosure dimensions from a retailer, converted from inches. Modeled depth and height with protrusions are approximately 125 and 46.5 mm.',
    source:
      'https://www.bhphotovideo.com/c/compare/MOTU_M2_vs_MOTU_M6_vs_MOTU_M4_vs_MOTU_MicroBook%2BIIc/BHitems/1514482-REG_1733035-REG_1514483-REG_1192938-REG',
  },
} as const satisfies Record<string, AudioSpec>;
export type InterfaceModel = keyof typeof interfaces;

export const dialProjection = 13.56;
export const usbProjection = 1.6;
const feet = 2;

export function interfaceGeometry(model: InterfaceModel) {
  const spec = interfaces[model];
  const overall = spec.scope === 'overall';
  // The Scarlett includes the rear XLR rim, dial and feet. The M2 enclosure
  // excludes those projections and its rearmost point is the RCA socket.
  const rear = spec.rearProjection;
  const bodyHeight = spec.height - (overall ? feet : 0);
  const bodyDepth = spec.depth - (overall ? dialProjection + rear : 0);
  const centerY = bodyHeight / 2 + feet;
  const centerZ = overall ? (rear - dialProjection) / 2 : 0;
  const footprint = centeredFootprint(spec);
  if (!overall) {
    footprint.front += dialProjection;
    footprint.back += rear;
    footprint.height += feet;
  }
  return {
    feet,
    bodyHeight,
    bodyDepth,
    centerY,
    centerZ,
    footprint,
    lead: rearConnector(centerY, centerZ - bodyDepth / 2, spec.usb, usbProjection),
  };
}

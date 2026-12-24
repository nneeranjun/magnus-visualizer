import type { Recipe } from './architecture';

// CC-H52FB-01, standard black. Dimensions incl. feet, slots, ports and fans:
// https://support.nzxt.com/hc/en-us/articles/40225168535451-H5-Flow-2024-Specs
// https://nzxt.com/products/h5-flow — front and exposed lower mesh.
// Body-only dimensions and pane thickness in the legacy measurement fields are
// estimates. Trim, feet and vent pitch are visual approximations in mm.
export const h5Flow: Recipe = {
  architecture: 'tower',
  version: 1,
  name: 'NZXT H5 Flow (2024)',
  source: 'https://support.nzxt.com/hc/en-us/articles/40225168535451-H5-Flow-2024-Specs',
  published: {
    width: 225,
    height: 465,
    depth: 430,
    bodyHeight: 445,
    bodyDepth: 420,
    glass: 4,
    slots: 7,
    frontFans: 1,
    fanDiameter: 120,
    usbA: 1,
    usbC: 1,
    audio: 1,
  },
  estimated: {
    slats: 0,
    slatWidth: 2,
    slatDepth: 2,
    frontInset: 3,
    sideStrip: 4,
    glassTrim: 8,
    footDiameter: 38,
    footInset: 33,
    shroudHeight: 94,
    powerDiameter: 18,
    fanTop: 245,
    paint: '#303438',
    frame: '#202326',
    accent: '#626569',
    wood: '#242627',
    tint: '#49515b',
    opacity: 0.24,
  },
  exterior: {
    front: { pattern: 'round', pitch: 3.8, color: '#494d50' },
    base: { height: 74, vent: { pattern: 'round', pitch: 4.5, color: '#474b4e' } },
    border: { vertical: 7, horizontal: 9 },
    feet: { width: 40, depth: 54, insetX: 28, insetZ: 36 },
    badge: { text: 'NZXT', height: 10, bottom: 17 },
  },
};

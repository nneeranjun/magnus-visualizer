// O11DEX in normal orientation. The body, feet and mounting offsets are estimates.
// https://lian-li.com/product/o11-dynamic-evo/ — Specifications, I/O and dual chamber.
import type { Recipe } from './architecture';

export const evoTrial: Recipe = {
  architecture: 'panoramic',
  version: 1,
  name: 'Lian Li O11 Dynamic EVO · Black',
  source: 'https://lian-li.com/product/o11-dynamic-evo/',
  published: {
    width: 285,
    height: 459,
    depth: 465,
    glass: 4,
    slots: 8,
    frontFans: 0,
    usbA: 2,
    usbC: 1,
    audio: 1,
    // Required by v1 under "published" but estimated for this trial.
    // 120 mm is the chosen supported fan size, not included hardware.
    bodyHeight: 437,
    bodyDepth: 454,
    fanDiameter: 120,
  },
  estimated: {
    slats: 0,
    slatWidth: 3,
    slatDepth: 4,
    frontInset: 6,
    sideStrip: 5,
    glassTrim: 10,
    footDiameter: 32,
    footInset: 32,
    shroudHeight: 0,
    powerDiameter: 21,
    fanTop: 40,
    paint: '#303435',
    frame: '#212426',
    accent: '#a6e3f5',
    wood: '#242729',
    tint: '#839399',
    opacity: 0.22,
  },
};

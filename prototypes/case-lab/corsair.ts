import type { Recipe } from './architecture';

// Black CC-9011200-WW. Overall W/H/D from Corsair, seven horizontal slots.
// https://www.corsair.com/ww/en/p/pc-cases/CC-9011200-WW/4000d-airflow-tempered-glass-mid-tower-atx-case-black-cc-9011200-ww
// Front orthographic reference (inspection only):
// https://assets.corsair.com/image/upload/f_auto%2Cq_auto/v1665114902/akamai/pdp/4000-series/4000d-airflow/images/corsair_4000d_web_ortho_3_front_black_airflow_v2-min-p-2000.png
// Approx. 198 px of openings over a 314 px case width, 14 columns and
// 33 rows. 230 * 198 / 314 ≈ 145 mm. 14 * 12 * sqrt(3)/2 ≈ 145.5 mm.
// Body-only sizes, glass thickness, trim, feet, spacing and web are estimates.
// Two vertical slots and the sail emblem are not modeled.
export const corsair4000D: Recipe = {
  architecture: 'tower',
  version: 1,
  name: 'Corsair 4000D Airflow (CC-9011200-WW)',
  source:
    'https://www.corsair.com/ww/en/p/pc-cases/CC-9011200-WW/4000d-airflow-tempered-glass-mid-tower-atx-case-black-cc-9011200-ww',
  published: {
    width: 230,
    height: 466,
    depth: 453,
    bodyHeight: 444,
    bodyDepth: 443,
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
    slatDepth: 10,
    frontInset: 18,
    sideStrip: 24,
    glassTrim: 20,
    footDiameter: 38,
    footInset: 33,
    shroudHeight: 98,
    powerDiameter: 18,
    fanTop: 162,
    paint: '#313337',
    frame: '#303335',
    accent: '#55595c',
    wood: '#242627',
    tint: '#434950',
    opacity: 0.31,
  },
  exterior: {
    front: {
      pattern: 'lattice',
      pitch: 12,
      color: '#484c50',
      web: 1.9,
      margin: {
        x: 24.25,
        y: 6,
      },
    },
    border: {
      vertical: 19,
      horizontal: 21,
    },
    feet: {
      width: 40,
      depth: 54,
      insetX: 28,
      insetZ: 36,
    },
  },
};

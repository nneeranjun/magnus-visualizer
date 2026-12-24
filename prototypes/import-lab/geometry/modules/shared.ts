import type { Part } from '..';
export type Builder = (...values: number[]) => Part[];
export function parameters(values: number[], ...limits: [number, number][]) {
  if (
    values.length !== limits.length ||
    values.some((v, i) => !Number.isFinite(v) || v < limits[i][0] || v > limits[i][1])
  )
    throw Error('Invalid component parameters');
}
export function disc(mat: string, r: number, z: number, d: number): Part {
  return { mat, cylinder: [r, d], at: [0, 0, z] };
}
export function ring(mat: string, r: number, w: number, z: number, d: number): Part {
  return {
    mat,
    lathe: [
      [r - w, z],
      [r, z],
      [r, z + d],
      [r - w, z + d],
      [r - w, z],
    ],
  };
}
// A shallow USB-C socket needs a capsule outline independent of extrusion depth.
function capsule(mat: string, radius: number, z: number): Part {
  const profile: [number, number][] = [];
  for (const sign of [1, -1]) {
    for (let i = 0; i <= 10; i++) {
      const theta = Math.PI * (i / 10 - 0.5);
      profile.push([sign * (2.75 + radius * Math.cos(theta)), sign * radius * Math.sin(theta)]);
    }
  }
  return { mat, profile, depth: 0.6, at: [0, 0, z] };
}
function usb(c: boolean): Part[] {
  const w = c ? 9.3 : 13.8,
    h = 6.5;
  return [
    c ? capsule('steel', 1.9, 0.3) : { box: [w, h, 0.6], radius: 0.29, mat: 'steel', at: [0, 0, 0.3] },
    c
      ? capsule('hole', 1.5, 0.38)
      : { box: [w - 0.8, h - 0.8, 0.6], radius: 0.28, mat: 'hole', at: [0, 0, 0.38] },
    { box: [w - 3, c ? 0.65 : 1.45, 0.2], mat: 'graphite', at: [0, c ? 0 : 1.25, 0.63] },
    {
      box: [0.48, 0.34, 0.1],
      mat: 'gold',
      at: [-2.25, c ? -0.31 : 0.35, 0.68],
      repeat: [6, 0.9, 0, 0, 0, 0, 0],
    },
  ];
}
export const shared: Record<string, Builder> = {
  usb_a(...a) {
    parameters(a);
    return usb(false);
  },
  usb_c(...a) {
    parameters(a);
    return usb(true);
  },
  jack(...a) {
    parameters(a, [1, 8]);
    const [r] = a;
    return [
      disc('steel', r + 0.9, 0.25, 0.5),
      disc('dark', r + 0.52, 0.48, 0.32),
      disc('hole', r, 0.65, 0.1),
    ];
  },
  dial(...a) {
    parameters(a, [2, 30], [1, 30]);
    const [r, d] = a;
    return [
      disc('dark', r, 0.4, 0.8),
      disc('graphite', r - 0.2, d / 2, d),
      disc('face', r - 0.6, d - 0.08, 0.16),
      { mat: 'white', box: [0.36, r * 0.35, 0.08], at: [0, r * 0.64, d - 0.04] },
    ];
  },
};

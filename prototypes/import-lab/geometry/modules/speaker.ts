import { disc, ring, parameters, type Builder } from './shared';
export const speaker: Record<string, Builder> = {
  waveguide(...a) {
    parameters(a, [18, 70]);
    const [r] = a;
    return [
      {
        mat: 'cone',
        lathe: [
          [r * 0.26, 1],
          [r * 0.4, 1.2],
          [r * 0.59, 1.9],
          [r * 0.84, 2.8],
          [r * 0.98, 3],
          [r, 1],
        ],
        squareFrom: r * 0.37,
      },
      ring('hole', r * 0.36, r * 0.12, 0.75, 1.55),
      {
        mat: 'dark',
        lathe: [
          [0, 3.8],
          [r * 0.14, 3.4],
          [r * 0.21, 2.8],
          [r * 0.25, 1.6],
        ],
      },
    ];
  },
  driver(...a) {
    parameters(a, [10, 100], [0.1, 0.6]);
    const [r, f] = a;
    return [
      disc('hole', r, 0.35, 0.7),
      ring('dark', r * 0.99, r * 0.07, 0.45, 1.3),
      {
        mat: 'cone',
        lathe: [
          [0, 0.8],
          [r * 0.45, 0.85],
          [r * 0.68, 1.5],
          [r * 0.74, 2],
          [r * 0.78, 3],
          [r * 0.84, 3.35],
          [r * 0.89, 2.86],
          [r * 0.92, 1],
        ],
      },
      {
        mat: 'dark',
        lathe: [
          [0, 3.6],
          [r * f * 0.55, 3.25],
          [r * f * 0.85, 2.5],
          [r * f, 1.05],
        ],
      },
    ];
  },
};

import { disc, ring, parameters, type Builder } from './shared';
export const webcam: Record<string, Builder> = {
  lens(...a) {
    parameters(a, [3, 14]);
    const [r] = a;
    return [
      disc('hole', r, 0.35, 0.7),
      ring('steel', r * 0.95, 0.45, 0.6, 0.25),
      ring('graphite', r * 0.8, 0.4, 0.7, 0.25),
      disc('optic', r * 0.58, 0.84, 0.32),
      disc('hole', r * 0.32, 1, 0.1),
      { mat: 'white', cylinder: [0.34, 0.1], at: [-r * 0.22, r * 0.31, 1.08] },
    ];
  },
};

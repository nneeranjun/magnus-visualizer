import { disc, ring, parameters, type Builder } from './shared';
export const audio: Record<string, Builder> = {
  xlr(...a) {
    parameters(a);
    return [
      disc('dark', 10, 1.3, 2.6),
      disc('graphite', 8, 2.58, 0.1),
      ring('hole', 9, 1, 2.5, 0.1),
      {
        group: [{ mat: 'hole', cylinder: [1.52, 0.15], at: [0, -4.15, 2.7] }],
        repeat: [3, 0, 0, 0, 0, 0, 120],
      },
    ];
  },
  halo(...a) {
    parameters(a, [5, 25]);
    const [r] = a;
    return [
      { component: 'dial', args: [r - 1, 9] },
      ...Array.from({ length: 30 }, (_, i) => ({
        mat: i < 19 ? 'green' : i < 26 ? 'amber' : 'red',
        box: [r * 0.145, 0.8, 0.5] as [number, number, number],
        at: [r * Math.sin((i - 14.5) * 0.15), r * Math.cos((i - 14.5) * 0.15), 0.7] as [
          number,
          number,
          number,
        ],
        rot: [0, 0, (-(i - 14.5) * 0.15 * 180) / Math.PI] as [number, number, number],
      })),
    ];
  },
};

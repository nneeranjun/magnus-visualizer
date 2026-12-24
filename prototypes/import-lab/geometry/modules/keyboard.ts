import { parameters, type Builder } from './shared';
export const keyboard: Record<string, Builder> = {
  keycap(...a) {
    parameters(a, [1, 7], [0, 2]);
    const [units, tone] = a;
    if (!Number.isInteger(tone)) throw Error('Invalid key tone');
    const mat = ['graphite', 'modifier', 'red'][tone],
      w = units * 19.05 - 1.25;
    return [
      { mat: 'hole', box: [12, 2, 12], at: [0, 1, 0] },
      { box: [w, 6.5, 17.8], mat, radius: 1.4, at: [0, 4, 0] },
      { box: [w - 1.9, 5, 15.9], mat, radius: 2.1, at: [0, 7.4, 0] },
    ];
  },
};

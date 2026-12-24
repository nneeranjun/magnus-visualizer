import { parameters, type Builder } from './shared';
export const hub: Record<string, Builder> = {
  bank(...a) {
    parameters(a, [1, 12], [10, 40], [0, 1]);
    const [count, pitch, c] = a;
    if (!Number.isInteger(count) || !Number.isInteger(c) || pitch < (c ? 10 : 14))
      throw Error('Invalid port spacing');
    return [
      {
        component: c ? 'usb_c' : 'usb_a',
        at: [(-pitch * (count - 1)) / 2, 0, 0],
        repeat: [count, pitch, 0, 0, 0, 0, 0],
      },
    ];
  },
};

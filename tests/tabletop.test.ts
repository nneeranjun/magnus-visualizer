import { expect, it } from 'vitest';
import { deskIds, getDesk } from '../src/catalog';
import { deskGeometry } from '../src/geometry';
import { defaultSetup, parseSetup, type Setup } from '../src/setup';
import { shareHash, sharedSetup } from '../src/sharing/links';
import { riserSpec } from '../src/riser';
import { devicePositions, keyboardFits, moveTableDevice, tabletop } from '../src/tabletop';

const pair: Setup = {
  ...defaultSetup,
  keyboard: 'q6',
  mouse: true,
  charger: { model: 'belkin' },
  audioInterface: { model: 'm2' },
};

it.each(deskIds)(
  'keeps both accessories on %s with a full keyboard, riser and occupied starting positions',
  (deskId) => {
    for (const model of ['anker', 'belkin'] as const)
      for (const audio of ['m2', 'scarlett'] as const) {
        for (const x of [-500, 0, 500]) {
          const setup: Setup = {
            ...pair,
            deskId,
            riser: { id: riserSpec.id, x },
            charger: { model, position: [0, 200] },
            audioInterface: { model: audio, position: [0, 200] },
          };
          const { charger, audioInterface } = devicePositions(setup);
          expect(charger).toBeDefined();
          expect(audioInterface).toBeDefined();
          expect(keyboardFits(setup, [0, 0])).toBe(true);
          const stand = tabletop.charger[model],
            box = tabletop.audioInterface[audio];
          const [cx, cz] = charger!,
            [ax, az] = audioInterface!;
          expect(
            Math.abs(cx - ax) >= (stand.width + box.width) / 2 ||
              Math.abs(cz - az) >= (stand.depth + box.depth) / 2,
          ).toBe(true);
          const edge = moveTableDevice(setup, 'charger', [9999, 9999])!;
          expect(edge[0] + stand.width / 2).toBeLessThanOrEqual(getDesk(deskId).width / 2 - 8);
          expect(edge[1] + stand.depth / 2).toBeLessThanOrEqual(deskGeometry(deskId, 0).front - 8);
        }
      }
  },
);

it('keeps the other device still when dragging and blocks keyboard overlap', () => {
  const { charger, audioInterface } = devicePositions(pair);
  const position = moveTableDevice(pair, 'charger', audioInterface!);
  expect(position).not.toEqual(audioInterface);
  expect(devicePositions({ ...pair, charger: { model: 'belkin', position } }).audioInterface).toEqual(
    audioInterface,
  );
  expect(keyboardFits(pair, [charger![0], -80])).toBe(false);
});

it('round-trips both devices without altering older shared links', () => {
  const setup: Setup = {
    ...pair,
    charger: { model: 'anker', position: [123.45, 0] },
    audioInterface: { model: 'scarlett', position: [-340, 50] },
  };
  expect(sharedSetup(shareHash(setup))).toEqual(setup);
  expect(parseSetup({ ...defaultSetup, version: 21 })).toEqual(defaultSetup);
  for (const invalid of [{ model: 'm2' }, { model: '__proto__' }, { model: 'anker', position: [NaN, 0] }, null]) {
    expect(() => parseSetup({ ...setup, charger: invalid })).toThrow(/device/);
  }
});

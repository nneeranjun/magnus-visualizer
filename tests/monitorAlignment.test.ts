import { describe, expect, it } from 'vitest';
import { contacts, withPose } from '../src/contact';
import { alignMonitors, closestScreen } from '../src/monitorAlignment';
import { screenBounds } from '../src/monitorSnap';
import { makeLayout, screenRig } from '../src/monitors';
import { defaultSetup } from '../src/setup';

describe('Explicit monitor alignment', () => {
  it.each(['dual', 'stacked', 'quad', 'triple'] as const)('snaps a %s pair with bezel clearance and no overlap', preset => {
    const monitors = makeLayout(preset);
    const setup = { ...defaultSetup, monitors };
    const other = closestScreen(setup, 0, monitors.screens.slice(1).map((_, i) => i + 1));
    const result = alignMonitors(setup, 0, other, 'snap');
    expect(result).toBeDefined();
    expect(result?.hit).toBeUndefined();
    const next = result!.monitors;
    const [a, b] = [0, other].map(i => screenBounds(next.screens[i], next.screens[i].pose,
      screenRig(next, i, setup.deskId).vesa));
    expect(Math.max(b.x[0] - a.x[2], b.y[0] - a.y[2])).toBeCloseTo(4, 1);
    expect(next.screens.slice(1)).toEqual(monitors.screens.slice(1));
    expect(contacts({ ...setup, monitors: next })).toEqual([]);
    expect(alignMonitors({ ...setup, monitors: next }, 0, other, 'snap')?.monitors).toBe(next);
  });

  it('closes a gap in depth as well as height and width', () => {
    const layout = makeLayout('dual');
    const pose = layout.screens[0].pose;
    const monitors = withPose(layout, 0, { ...pose, lift: pose.lift + 8, baseYaw: pose.baseYaw + 7 });
    const setup = { ...defaultSetup, monitors };
    const next = alignMonitors(setup, 0, 1, 'snap')!.monitors;
    const [a, b] = next.screens.map((screen, i) => screenBounds(screen, screen.pose,
      screenRig(next, i, setup.deskId).vesa));
    expect(a.front).toBeCloseTo(b.front);
    expect(a.y[1]).toBeCloseTo(b.y[1]);
    expect(b.x[0] - a.x[2]).toBeCloseTo(4);
  });


  it('moves only the selected monitor and preserves its spacing, depth, and head angles', () => {
    const layout = makeLayout('dual');
    const initial = layout.screens[1].pose;
    const monitors = withPose(layout, 1, { ...initial, lift: initial.lift + 8, baseYaw: initial.baseYaw + 7 });
    const setup = { ...defaultSetup, monitors };
    expect(contacts(setup)).toEqual([]);
    const before = screenRig(monitors, 1, setup.deskId).vesa;
    const result = alignMonitors(setup, 1, 0, 'top');
    expect(result?.hit).toBeUndefined();
    expect(result?.monitors).toBeDefined();
    const aligned = result!.monitors;
    expect(aligned.screens[0]).toBe(monitors.screens[0]);
    const after = screenRig(aligned, 1, setup.deskId).vesa;
    expect(after[0]).toBeCloseTo(before[0], 0);
    expect(after[2]).toBeCloseTo(before[2], 0);
    const bounds = aligned.screens.map((screen, index) =>
      screenBounds(screen, screen.pose, screenRig(aligned, index, setup.deskId).vesa));
    expect(bounds[1].y[2]).toBeCloseTo(bounds[0].y[2], 0);
    expect(aligned.screens[1].pose).toMatchObject({ yaw: initial.yaw, tilt: initial.tilt, roll: initial.roll });
  });

  it('keeps the layout unchanged when a command would move one monitor into another', () => {
    const setup = { ...defaultSetup, monitors: makeLayout('dual') };
    const result = alignMonitors(setup, 1, 0, 'stack');
    expect(result?.hit || !result).toBeTruthy();
    if (result) expect(result.monitors).toBe(setup.monitors);
  });
});

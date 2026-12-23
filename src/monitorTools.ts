import { alignmentPoses } from './monitorAlignment';
import { guardMonitors, withPose } from './contact';
import { makeLayout, poses, screenRig, screenSize, tiltRange, type Pose } from './monitors';
import type { Setup } from './setup';

export const angles = { aim: 'yaw', tilt: 'tilt', rotate: 'roll' } as const;
export type AngleMode = keyof typeof angles;

export function angleRange(setup: Setup, index: number, mode: AngleMode) {
  return mode === 'tilt'
    ? tiltRange(screenRig(setup.monitors, index, setup.deskId, setup.riser).mount)
    : poses[angles[mode]];
}

export function adjustMonitor(setup: Setup, index: number, mode?: AngleMode, value = 0) {
  const layout = setup.monitors;
  const pose = layout.screens[index].pose;
  let target: Pose;
  if (mode) {
    const { min, max } = angleRange(setup, index, mode);
    target = { ...pose, [angles[mode]]: Math.min(max, Math.max(min, value)) };
  } else {
    target = makeLayout(layout.preset, layout.singleMount, layout.dualMount).screens[index].pose;
  }
  return guardMonitors(setup, withPose(layout, index, target), true);
}

export function rotateMonitor(setup: Setup, index: number) {
  const { monitors, deskId, riser } = setup;
  const { pose } = monitors.screens[index];
  const roll = pose.roll > 0 ? pose.roll - 90 : pose.roll + 90;
  const goal = withPose(monitors, index, { ...pose, roll });
  const direct = guardMonitors(setup, goal, true);
  if (!direct.hit) return direct;

  // A corner can sweep into the desk or a neighbor. Try lifting, pulling
  // forward or moving outward, then bring the turned display back as close
  // as possible. Only commit the endpoint of a fully checked quarter turn.
  const rig = screenRig(monitors, index, deskId, riser);
  const [x, y, z] = rig.vesa;
  const { width, height } = screenSize(monitors.screens[index]);
  const radius = Math.hypot(width, height) / 2;
  const lift = Math.max(0, Math.ceil(radius + 5 - (y - rig.surfaceY)));
  const outward = Math.sign(x - rig.pivot[0]) || 1;
  const spread = Math.ceil(radius - Math.min(width, height) / 2 + 5);
  const pull = Math.max(...monitors.screens.map(s => s.depth)) + 20;
  let best: typeof monitors | undefined;
  let distance = Infinity;
  for (const [rise, forward, sideways] of [
    [lift, 0, 0], [lift, 0, 50], [lift, pull, 0], [lift, 0, spread],
    [lift, pull + 60, 0], [lift, 0, -spread], [lift + 40, pull, 0],
  ]) {
    if (!rise && !forward && !sideways) continue;
    const [away] = alignmentPoses(rig, pose, [x + outward * sideways, y + rise, z + forward]);
    if (!away) continue;
    const raised = withPose(monitors, index, away);
    const turned = withPose(monitors, index, { ...away, roll });
    if (guardMonitors(setup, raised, true).hit) continue;
    if (guardMonitors({ ...setup, monitors: raised }, turned, true).hit) continue;
    const back = guardMonitors({ ...setup, monitors: turned }, goal, true);
    if (!back.hit) return back;
    const [bx, by, bz] = screenRig(back.monitors, index, deskId, riser).vesa;
    const offset = Math.hypot(bx - x, by - y, bz - z);
    if (offset < distance) {
      best = back.monitors;
      distance = offset;
    }
  }
  return best ? { monitors: best, hit: undefined } : { monitors, hit: direct.hit };
}

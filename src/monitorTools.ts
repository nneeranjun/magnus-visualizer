import { guardMonitors, withPose } from './contact';
import { defaultArmLayout, tiltRange, type MountKind, type Pose } from './monitors';
import type { Setup } from './setup';

export function tiltPose(pose: Pose, mount: MountKind, dragY: number) {
  const { min, max } = tiltRange(mount);
  return { ...pose, tilt: Math.max(min, Math.min(max, pose.tilt - dragY * 0.45)) };
}

export function resetMonitor(setup: Setup, index: number) {
  const { monitors } = setup;
  const current = monitors.screens[index].pose;
  // Reset the arm and viewing angles while keeping the chosen orientation.
  const target = { ...defaultArmLayout(monitors).screens[index].pose, roll: current.roll };
  if ((Object.keys(target) as (keyof Pose)[]).every(key => current[key] === target[key])) {
    return { monitors, hit: undefined };
  }
  const result = guardMonitors(setup, withPose(monitors, index, target), true);
  return result.hit ? { monitors, hit: result.hit } : result;
}

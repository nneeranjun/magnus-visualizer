import { snapNearest } from '../src/monitorAlignment';
import { it, expect } from 'vitest';
import { rotateMonitor } from '../src/monitorTools';
import { makeLayout } from '../src/monitors';
import { defaultSetup } from '../src/setup';
import { contacts } from '../src/contact';
import { travel, useStore, useHistory } from '../src/store';

it.each(['single','dual','portrait','triple'] as const)('turns a %s screen 90 degrees and back without shifting its arm', preset => {
  const monitors = makeLayout(preset);
  const setup = { ...defaultSetup, monitors };
  const result = rotateMonitor(setup, 0);
  expect(result.hit).toBeUndefined();
  expect(result.monitors.screens[0].pose).toEqual({ ...monitors.screens[0].pose, roll: 90 });
  expect(result.monitors.screens.slice(1)).toEqual(monitors.screens.slice(1));
  const turned = { ...setup, monitors: result.monitors };
  expect(contacts(turned)).toEqual([]);
  expect(rotateMonitor(turned, 0).monitors).toEqual(monitors);
});

it('makes space for a stacked screen without moving its neighbor', () => {
  const monitors = makeLayout('stacked');
  const result = rotateMonitor({ ...defaultSetup, monitors }, 0);
  expect(result.hit).toBeUndefined();
  expect(result.monitors.screens[0].pose.roll).toBe(90);
  expect(result.monitors.screens[1]).toEqual(monitors.screens[1]);
  expect(contacts({ ...defaultSetup, monitors: result.monitors })).toEqual([]);
});

it('rejects a turn when a superwide screen cannot clear the desktop', () => {
  const monitors = makeLayout('superwide');
  const result = rotateMonitor({ ...defaultSetup, monitors }, 0);
  expect(result.hit).toBeDefined();
  expect(result.monitors).toBe(monitors);
});

it('allows the normal global Undo to restore a quarter turn', () => {
  const setup = { ...defaultSetup, monitors: makeLayout('stacked') };
  useStore.getState().load(setup);
  const before = useHistory.getState().past.length;
  useStore.getState().change({ monitors: rotateMonitor(setup, 0).monitors });
  expect(useStore.getState().active.monitors.screens[0].pose.roll).toBe(90);
  expect(useHistory.getState().past.length).toBe(before + 1);
  travel('past');
  expect(useStore.getState().active.monitors).toEqual(setup.monitors);
});

it('makes room after a portrait screen snaps to its neighbor', () => {
  const setup = { ...defaultSetup, monitors: makeLayout('dual') };
  const portrait = rotateMonitor(setup, 0).monitors;
  const monitors = snapNearest({ ...setup, monitors: portrait }, 0)!.result!.monitors;
  expect(monitors).not.toEqual(portrait);
  const result = rotateMonitor({ ...setup, monitors }, 0);
  expect(result.hit).toBeUndefined();
  expect(result.monitors.screens[0].pose.roll).toBe(0);
  expect(result.monitors.screens[1]).toEqual(monitors.screens[1]);
  expect(contacts({ ...setup, monitors: result.monitors })).toEqual([]);
});

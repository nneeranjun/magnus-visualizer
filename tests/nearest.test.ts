import {it,expect} from 'vitest';
import {makeLayout, screenRig} from '../src/monitors';
import {screenBounds} from '../src/monitorSnap';
import {defaultSetup} from '../src/setup';
import {alignMonitors,snapNearest} from '../src/monitorAlignment';
import {contacts} from '../src/contact';

it('snaps at the lift limit even if exact centering is impossible',()=>{
  const monitors=makeLayout('dual');
  monitors.screens[0].pose.yaw=5;
  monitors.screens[1].pose.lift=70;
  const setup={...defaultSetup,monitors};
  expect(alignMonitors(setup,0,1,'snap')).toBeUndefined();
  const snap=snapNearest(setup,0);
  expect(snap?.target).toBe(1);
  expect(snap?.result?.hit).toBeUndefined();
  const next=snap!.result!.monitors;
  expect(next.screens[1]).toBe(monitors.screens[1]);
  expect(next.screens[0].pose.yaw).toBe(5);
  const [a,b]=next.screens.map((s,i)=>screenBounds(s,s.pose,screenRig(next,i,setup.deskId).vesa));
  expect(b.x[0]-a.x[2]).toBeCloseTo(4);
  expect(Math.abs(a.y[1]-b.y[1])).toBeLessThanOrEqual(35.01);
  const after={...setup,monitors:next};
  expect(contacts(after)).toEqual([]);
  expect(snapNearest(after,0)?.result?.monitors).toEqual(next);
});
it('chooses the adjacent screen, skipping laptop slots',()=>{
  const monitors=makeLayout('triple');
  const setup={...defaultSetup,monitors};
  expect(snapNearest(setup,2)?.target).toBe(1);
  monitors.screens[1].laptop=true;
  expect(snapNearest(setup,2)?.target).toBe(0);
  expect(snapNearest(setup,1)).toBeUndefined();
  monitors.screens[0].laptop=true;
  expect(snapNearest(setup,2)).toBeUndefined();
});
it('prefers the closer edge in depth for otherwise symmetric neighbors',()=>{
  const monitors=makeLayout('triple');
  monitors.screens[0].depth+=30;
  expect(snapNearest({...defaultSetup,monitors},1)?.target).toBe(2);
});

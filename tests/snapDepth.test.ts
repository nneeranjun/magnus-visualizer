import { it, expect } from 'vitest';
import { alignMonitors } from '../src/monitorAlignment';
import { makeLayout, screenRig, screenSize, headOffset, screenFaceDepth } from '../src/monitors';
import { defaultSetup } from '../src/setup';

it.each([[10,0,0],[15,-5,0],[0,0,10],[5,-5,0]])('facing side bezels at %i / %i swivel and %i tilt', (left,right,tilt) => {
  const monitors = makeLayout('dual');
  monitors.screens[0].pose.yaw = left;
  monitors.screens[1].pose.yaw = right;
  monitors.screens[0].pose.tilt = tilt;
  const result = alignMonitors({...defaultSetup,monitors},0,1,'snap');
  expect(result).toBeDefined();
  expect(result?.hit).toBeUndefined();
  const next = result!.monitors;
  const depths = next.screens.map((screen,i) => {
    const rad = Math.PI / 180;
    const yaw = screen.pose.yaw * rad;
    return screenRig(next,i,defaultSetup.deskId).vesa[2] + Math.cos(yaw)*Math.cos(screen.pose.tilt*rad)*(headOffset + screenFaceDepth(screen)) - Math.sin(yaw)*(i ? -1 : 1)*screenSize(screen).width/2;
  });
  expect(next.screens[0].pose).toMatchObject({yaw:left,tilt,roll:0});
  expect(next.screens[1]).toEqual(monitors.screens[1]);
  expect(depths[0]).toBeCloseTo(depths[1],1);
});

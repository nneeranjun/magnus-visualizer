import { placements, boundsFor } from './peripherals';
import { Vector3 } from 'three';
import { deskGeometry, preview, trayGeometry } from './geometry';
import { riserGeometry } from './riser';
import type { Setup } from './setup';
import {
  devicePositions, hubPowerX, interfaceUsbX, scarlettRearRim, tabletop, type DeviceKind, type Placement,
} from './tabletop';

const kinds = ['hub', 'audioInterface'] as const;

function rearPort(setup: Setup, kind: DeviceKind, { position: [x, z], y }: Placement) {
  if (kind === 'hub' && setup.hub) {
    const model = setup.hub.model;
    const { depth, height } = tabletop.hub[model];
    const portHeight = model === 'ts4' ? height / 2 - 44 : (height + 1) / 2 - 1;
    return new Vector3(x - hubPowerX[model], y + portHeight, z - depth / 2);
  }
  if (kind === 'audioInterface' && setup.audioInterface) {
    const model = setup.audioInterface.model;
    const { depth, height } = tabletop.audioInterface[model];
    const motu = model === 'm2';
    const usb = interfaceUsbX[model].at(-1)!;
    return new Vector3(x - usb, y + height / 2 + (motu ? 2 : 1) - 11, z - depth / 2 + (motu ? -1.6 : scarlettRearRim - 1.6));
  }
}

// Simulated DC and USB leads end in the tray so they do not imply either
// a wall outlet connection or a USB connection to an unspecified host.
export function tabletopCableRoutes(setup: Setup) {
  const positions = devicePositions(setup);
  const tray = trayGeometry(setup.deskId);
  const { split } = deskGeometry(setup.deskId, 0);
  const slotZ = split - preview.coverCableGap / 2;
  const riser = setup.riser && riserGeometry(setup.deskId, setup.riser.x);
  const placed = placements(setup);
  const routes = [
    ...kinds.map(kind=>({kind, placement:positions[kind], copy:undefined})),
    ...(setup.instances ?? []).flatMap(copy=>{
      const {kind} = copy;
      return kind==='hub' || kind==='audioInterface' ? [{kind,placement:placed.get(copy.id),copy}] : [];
    }),
  ];
  return routes.flatMap(({kind,placement,copy})=>{
    if (!placement) return [];
    const source = copy ? {...setup,[kind]:copy} : setup;
    const port = rearPort(source,kind,placement);
    if (!port) return [];
    const [cx,cz] = placement.position;
    const angle = (copy?.turns ?? 0)*Math.PI/2;
    const axis = new Vector3(0,1,0);
    const center = new Vector3(cx,placement.y,cz);
    if (angle) port.sub(center).applyAxisAngle(axis,angle).add(center);
    const direction = new Vector3(0,0,-1).applyAxisAngle(axis,angle);
    const {x,y,z} = port;
    const radius = kind === 'hub' ? 2.1 : 1.7;
    const run = [port,port.clone().addScaledVector(direction,10)];
    let routeX=x, routeZ=z;
    if (copy && angle) {
      const f=boundsFor(copy);
      const exit=port.clone().addScaledVector(direction,20);
      routeX = copy.turns===2 ? cx+(cx>0 ? -f.left-20 : f.right+20) : exit.x;
      routeZ = cz-f.back-15;
      run.push(exit);
      if (copy.turns===2) run.push(new Vector3(routeX,y,exit.z));
      run.push(new Vector3(routeX,y,routeZ));
    }
    const limit = tray.length / 2 - 36;
    let entryX = Math.max(-limit, Math.min(limit, routeX));
    if (riser) {
      for (const { column } of riser.clamps) {
        const [center] = column.at;
        const clearance = column.size[0] / 2 + 10;
        if (Math.abs(entryX - center) < clearance) {
          entryX = center + (entryX < center ? -clearance : clearance);
        }
      }
      entryX = Math.max(-limit, Math.min(limit, entryX));
    }

    if (placement.surface === 'riser' && riser) {
      // Wrap the rear edge of the shelf, then return underneath to the lid gap.
      const back = riser.platform[3][0];
      const outside = Math.min(routeZ - 24, back - 19);
      run.push(new Vector3(routeX, riser.top + 12, outside), new Vector3(routeX, riser.underside - 17, outside),
        new Vector3(entryX, riser.underside - 17, split - 38));
    } else {
      // Shift around a riser column before making the low run toward the gap.
      const keepAbove = placement.y + 6;
      const turnZ = Math.max(slotZ, routeZ - 17);
      run.push(new Vector3(entryX, y, turnZ), new Vector3(entryX, keepAbove, Math.max(slotZ, turnZ - 23)));
    }
    const slotTop = new Vector3(entryX, placement.surface === 'riser' ? 18 : placement.y + 6, slotZ);
    const slotBottom = new Vector3(entryX, -41, slotZ);
    run.push(slotTop);
    const laneZ = Math.min(split - 12, tray.back + (kind === 'hub' ? 73 : 91));
    const laneY = tray.floor + (kind === 'hub' ? 14 : 7);
    const tailX = entryX + (entryX < 0 ? 1 : -1) * (kind === 'hub' ? 75 : 98);
    const inside = [
      slotTop, slotBottom,
      new Vector3(entryX, laneY + 14, laneZ), new Vector3(tailX, laneY, laneZ),
    ];
    return [{ kind, key:copy?.id ?? kind, angle, radius, port, path: [...run, ...inside.slice(1)], inside }];
  });
}

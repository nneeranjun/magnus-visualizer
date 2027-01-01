import { Vector3 } from 'three';
import { deskGeometry, preview, trayGeometry } from './geometry';
import { riserGeometry } from './riser';
import type { Setup } from './setup';
import { slideMacs } from './slideMac';
import { slidePlacement, soloFootprint, soloPivot, soloSeat } from './slidePlacement';
import { devicePositions } from './tabletop';

// Estimated USB-C paths in desktop millimetres. Leave both ends loose in
// the tray, since the user supplies the host, charger or display.
export function slideCableRoutes(setup: Setup) {
  const { slideEdge: dock, deskId } = setup;
  if (!dock) return [];
  const tray = trayGeometry(deskId);
  const solo = dock.tier === 'solo' ? devicePositions(setup).slideEdge : undefined;
  if (dock.tier === 'solo' && !solo) return [];
  const edge = slidePlacement(deskId, dock);
  const { width, portX, ports } = slideMacs[dock.model];
  const slot = deskGeometry(deskId, 0).split - preview.coverCableGap / 2;
  const limit = tray.length / 2 - 85;
  const clamps = setup.riser ? riserGeometry(deskId, setup.riser.x).clamps : [];
  return ports.slice(0, dock.leads ?? 2).map((height, i) => {
    const angle = (dock.rotation ?? 0) * Math.PI / 180;
    const along = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const across = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    const direction = solo ? along : new Vector3(0, 0, -1);
    const port = solo
      ? new Vector3(solo.position[0], solo.y + soloSeat + height, solo.position[1])
        .addScaledVector(along, soloPivot + 20.45).addScaledVector(across, portX)
      : new Vector3(edge.center[0] + portX, edge.bottom + height, edge.center[2] - width / 2 - 20.45);
    const exit = port.clone().addScaledVector(direction, 30 + 9 * i);
    const run = [port, exit];
    const inside: Vector3[] = [];
    let entryX: number;
    if (solo) {
      // If the sockets face forwards, go around the base before returning
      // to the slot. Keep parallel leads separated around the corner.
      const low = solo.y + 4 + i * 5;
      const corner = exit.clone().addScaledVector(along, 18);
      if (along.z < 0) corner.x += (along.x < 0 ? -1 : 1) * i * 9 * (1 - Math.abs(along.x));
      corner.y = low + 6;
      run.push(corner);
      if (along.z > 0.001) {
        const back = across.z > 0 ? -1 : 1;
        run.push(corner.clone().addScaledVector(across, back * (76 + 9 * i)));
      }
      const turn = run.at(-1)!;
      // Keep the sideways transfer to the lid gap behind the dock, even
      // when a swivel points the plugs outward beyond the tray ends.
      const behind = Math.max(slot + 15, solo.position[1] - soloFootprint(dock).back - 16);
      if (turn.z > behind + 10) run.push(new Vector3(turn.x, low, behind));
      entryX = turn.x;
      for (const { column } of clamps) {
        const clearance = column.size[0] / 2 + 14 + i * 8;
        if (Math.abs(entryX - column.at[0]) < clearance) {
          entryX = column.at[0] + (entryX < column.at[0] ? -clearance : clearance);
        }
      }
      entryX = Math.min(limit - i * 8, Math.max(-limit + i * 8, entryX));
      if (Math.abs(entryX - turn.x) > 1) {
        run.push(new Vector3(entryX, low, Math.max(slot + 14, Math.min(behind, turn.z - 15))));
      }
      inside.push(new Vector3(entryX, low, slot), new Vector3(entryX, -39, slot));
    } else {
      // Follow the outside of the rail to the back. Rise over the rear
      // tray lip so the run clears the side bracket and the moving lid.
      const outside = tray.back - 19 - i * 8;
      const y = tray.rim + 13 + i * 6;
      entryX = edge.side * (limit - i * 10);
      run.push(new Vector3(port.x, port.y, outside), new Vector3(port.x, y, outside));
      inside.push(new Vector3(entryX, y, outside), new Vector3(entryX, y, tray.back + 19));
    }
    const lane = tray.back + 62 + i * 13;
    const floor = tray.floor + (deskId === 'magnus-pro-xxl' && Math.abs(entryX) < 190 ? 26 : 8);
    const sign = entryX < 0 ? 1 : -1;
    inside.push(new Vector3(entryX, floor + 15, lane), new Vector3(entryX + sign * 39, floor, lane),
      new Vector3(entryX + sign * (94 + i * 18), floor, lane));
    return { port, direction, inside, path: [...run, ...inside], sign };
  });
}

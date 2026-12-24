import { Vector3 } from 'three';
import { deskGeometry, preview, trayGeometry } from './geometry';
import { riserGeometry } from './riser';
import type { Setup } from './setup';
import { devicePositions } from './tabletop';
import { menuKinds, registry } from './devices';

// Simulated DC and USB leads end in the tray so they do not imply either
// a wall outlet connection or a USB connection to an unspecified host.
export function tabletopCableRoutes(setup: Setup) {
  const positions = devicePositions(setup);
  const tray = trayGeometry(setup.deskId);
  const { split } = deskGeometry(setup.deskId, 0);
  const slotZ = split - preview.coverCableGap / 2;
  const riser = setup.riser && riserGeometry(setup.deskId, setup.riser.x);
  return menuKinds.flatMap((kind) => {
    const placement = positions[kind];
    const device = setup[kind];
    const lead = device && !device.asset && registry[kind].resolve(device.model).lead;
    if (!placement || !lead) return [];
    const [cx, cz] = placement.position;
    const port = new Vector3(cx + lead.port.x, placement.y + lead.port.y, cz + lead.port.z);
    const isPower = lead.type === 'dc';
    const { x, y, z } = port;
    const radius = isPower ? 2.1 : 1.7;
    const run: Vector3[] = [port, new Vector3(x, y, z - 10)];
    const limit = tray.length / 2 - 36;
    let entryX = Math.max(-limit, Math.min(limit, x));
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
      const outside = Math.min(z - 24, back - 19);
      run.push(
        new Vector3(x, riser.top + 12, outside),
        new Vector3(x, riser.underside - 17, outside),
        new Vector3(entryX, riser.underside - 17, split - 38),
      );
    } else {
      // Shift around a riser column before making the low run toward the gap.
      const keepAbove = placement.y + 6;
      const turnZ = Math.max(slotZ, z - 17);
      run.push(new Vector3(entryX, y, turnZ), new Vector3(entryX, keepAbove, Math.max(slotZ, turnZ - 23)));
    }
    const slotTop = new Vector3(entryX, placement.surface === 'riser' ? 18 : placement.y + 6, slotZ);
    const slotBottom = new Vector3(entryX, -41, slotZ);
    run.push(slotTop);
    const laneZ = Math.min(split - 12, tray.back + (isPower ? 73 : 91));
    const laneY = tray.floor + (isPower ? 14 : 7);
    const tailX = entryX + (entryX < 0 ? 1 : -1) * (isPower ? 75 : 98);
    const inside = [slotTop, slotBottom, new Vector3(entryX, laneY + 14, laneZ), new Vector3(tailX, laneY, laneZ)];
    return [{ kind, name: lead.name, isPower, radius, port, path: [...run, ...inside.slice(1)], inside }];
  });
}

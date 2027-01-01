import { getDesk, type DeskId } from './catalog';
import { preview, sideFrameGeometry, trayGeometry } from './geometry';
import type { Point } from './setup';
import type { SlideEdge } from './slideEdge';
import { slideMacs } from './slideMac';

// Estimated from the MAGNUS Pro side view in the Magnet Pro gallery.
// The lower return sits 52 mm above the laptop hinge.
export function slidePlacement(id: DeskId, dock: SlideEdge) {
  const frame = sideFrameGeometry(id, trayGeometry(id));
  const { width, depth, thickness } = slideMacs[dock.model];
  const side = dock.side === 'left' ? -1 : 1;
  const gap = 16; // Estimated stand-off from rail to inner laptop surface.
  const bottom = -getDesk(id).thickness - preview.sideRailHeight - 52;
  const inner = frame.outerX + gap;
  // Reserve the rear connector and the full travel of the notebook, even empty.
  const min = frame.mountFront + 21 + width / 2;
  const max = frame.railFront - width / 2;
  const z = min + (max - min) * (1 + (dock.offset ?? 0)) / 2;
  const center: Point = [side * (inner + thickness / 2), bottom + depth / 2, z];
  return { center, min, max, side, bottom, gap, inner };
}

export function slideBodies(id: DeskId, dock: SlideEdge) {
  const { width, depth, thickness } = slideMacs[dock.model];
  const { center, bottom, side, inner, gap } = slidePlacement(id, dock);
  const rear = center[2] - width / 2;
  function part(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const at: Point = [side * (x0 + x1) / 2, bottom + (y0 + y1) / 2, rear + (z0 + z1) / 2];
    const size: Point = [x1 - x0, y1 - y0, z1 - z0];
    return { at, size };
  }
  const outer = inner + thickness + 8;
  return [
    part(inner - gap - 38, inner - gap, 41.5, 52, -14, width * 0.7 - 4),
    part(inner - gap, inner, 52, 81, -14, width * 0.7 - 4),
    part(inner - gap, outer, -6, 52, -15, width * 0.7),
    part(inner - gap, outer, 52, 85, -21, 41),
    ...(dock.loaded ? [part(inner, inner + thickness, 0, depth, 0, width)] : []),
  ];
}

// Photo estimates relative to the magnetic swivel axis. The computer
// overhangs the open end, so its center moves as the base swivels.
export const soloSeat = 19;
export const soloPivot = 87;
export function soloFootprint(dock: SlideEdge) {
  const { width, depth, thickness } = slideMacs[dock.model];
  const angle = (dock.rotation ?? 0) * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const extent = (a: number, b: number) => Math.max(
    108 * Math.abs(a) + 55 * Math.abs(b),
    dock.loaded ? (soloPivot - width / 2) * a + width / 2 * Math.abs(a) + thickness / 2 * Math.abs(b) : 0,
  );
  return { left: extent(-c, -s), right: extent(c, s), back: extent(s, -c), front: extent(-s, c),
    height: dock.loaded ? depth + soloSeat : 104 };
}

// Dimensions in mm. Catalog values follow the published orientation.
export interface DimensionsMm {
  width: number;
  depth: number;
  height: number;
}

export interface DeviceSpec extends DimensionsMm {
  name: string;
  source: `https://${string}`;
  sourceKind: 'manufacturer' | 'retailer';
  scope: 'overall' | 'enclosure' | 'closed';
  note: string;
}

// Positive distances from the placement origin, including protruding hardware.
// The contact patch can be smaller than the occupied volume (e.g. a laptop stand).
interface Extents {
  left: number;
  right: number;
  back: number;
  front: number;
}

export interface Footprint extends Extents {
  height: number;
  support?: Extents;
}

export function centeredFootprint({ width, depth, height }: DimensionsMm): Footprint {
  return { left: width / 2, right: width / 2, back: depth / 2, front: depth / 2, height };
}

// Rear panels face -Z. Rotate panel-local X and positive outward projection
// exactly as the scene's rotation-y={Math.PI} does.
export function rearConnector(panelY: number, panelZ: number, port: { x: number; y: number }, projection: number) {
  return { x: -port.x, y: panelY + port.y, z: panelZ - projection };
}

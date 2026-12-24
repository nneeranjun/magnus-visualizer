import type north from './north.json';

export type Grille = {
  pattern: 'round' | 'triangle' | 'slot' | 'paired' | 'lattice';
  pitch: number;
  color: string;
  rotation?: 0 | 90 | 180 | 270;
  alternate?: 'rows' | 'columns' | 'checkerboard';
  // Width of the metal between neighbouring paired or lattice openings, mm.
  web?: number;
  margin?: { x: number; y: number };
};
export type TowerExterior = {
  front?: Grille;
  base?: { height: number; vent?: Grille };
  border?: { vertical: number; horizontal: number };
  feet?: { width: number; depth: number; insetX: number; insetZ: number };
  badge?: { text: string; height: number; bottom: number };
};

export type Recipe = typeof north & {
  exterior?: TowerExterior;
  // Omitted in original v1 tower recipes.
  architecture?: 'tower' | 'panoramic' | 'compact-itx' | 'open-frame';
};

// Estimated mounting planes for a vertical PSU behind the motherboard.
// Keep the 86 mm PSU, its side cover and the tray independent of body width.
export function chamber(spec: Recipe) {
  const { width, height, bodyHeight, depth, bodyDepth } = spec.published;
  const base = height - bodyHeight;
  const divider = width / 2 - 95;
  return {
    base,
    divider,
    psuX: divider + 46,
    psuY: base + 94,
    fanZ: depth / 2 - 76,
    rear: depth / 2 - bodyDepth,
  };
}

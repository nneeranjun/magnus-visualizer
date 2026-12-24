import * as T from 'three';
import type { Grille, Recipe } from './architecture';

// All offsets are local mm. The preview shader and exported panel share this cut.
export function sidePanel({ published: p, estimated: e, exterior, architecture }: Recipe) {
  const dual = architecture === 'panoramic';
  const rise = exterior?.base?.height ?? 0;
  const depth = p.bodyDepth - (dual ? p.glass : e.sideStrip);
  const height = p.bodyHeight - (dual ? 23 : rise);
  const center = p.height - height / 2 - (dual ? 11 : 0);
  const { vertical, horizontal } = exterior?.border ?? { vertical: e.glassTrim, horizontal: e.glassTrim };
  return { depth, height, center, vertical, horizontal, rise };
}

export function validateExterior(recipe: Recipe) {
  const { exterior: x, published: p, estimated: e } = recipe;
  if (x === undefined) return;
  if (!x || typeof x !== 'object' || (recipe.architecture ?? 'tower') !== 'tower')
    throw Error('Expected a tower exterior');
  const { front, base, feet, badge } = x;
  const { depth, height, vertical, horizontal } = sidePanel(recipe);
  const valid = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
  for (const grille of [front, base?.vent]) {
    if (
      grille !== undefined &&
      (!grille ||
        !['round', 'triangle', 'slot', 'paired', 'lattice'].includes(grille.pattern) ||
        (grille.rotation !== undefined && ![0, 90, 180, 270].includes(grille.rotation)) ||
        (grille.alternate !== undefined &&
          (!['triangle', 'paired'].includes(grille.pattern) ||
            !['rows', 'columns', 'checkerboard'].includes(grille.alternate))) ||
        (grille.web !== undefined &&
          (!['paired', 'lattice'].includes(grille.pattern) || !valid(grille.web, 0.1, grille.pitch * 0.5))) ||
        !valid(grille.pitch, 1, 30) ||
        !/^#[a-f0-9]{6}$/i.test(grille.color))
    )
      throw Error('Unsupported grille');
  }
  if (
    (base !== undefined && (!base || !valid(base.height, 10, e.shroudHeight))) ||
    !valid(vertical, 1, depth / 2 - 1) ||
    !valid(horizontal, 1, height / 2 - 1) ||
    (feet !== undefined &&
      (!feet ||
        !valid(feet.width, 5, p.width / 2) ||
        !valid(feet.depth, 5, p.bodyDepth / 2) ||
        !valid(feet.insetX, feet.width / 2, p.width / 2 - feet.width / 2) ||
        !valid(feet.insetZ, feet.depth / 2, p.bodyDepth / 2 - feet.depth / 2))) ||
    (badge !== undefined &&
      (!badge ||
        typeof badge.text !== 'string' ||
        !/^[A-Z ]{1,16}$/.test(badge.text) ||
        !badge.text.trim() ||
        !valid(badge.height, 3, 24) ||
        !valid(badge.bottom, e.frontInset, p.bodyHeight - badge.height - e.frontInset) ||
        badge.text.length * badge.height > p.width - 2 * e.frontInset))
  )
    throw Error('Unsupported tower exterior');
}

// The lattice consists of equilateral triangles pointing left and right.
// Evaluate distance to the nearest vertical or diagonal rib in local mm.
export function grilleHole(spec: Grille, x: number, y: number, endDistance = Infinity) {
  const { pitch, pattern, rotation = 0, alternate, web = pitch * 0.16 } = spec;
  if (rotation === 90) [x, y] = [y, -x];
  if (rotation === 180) [x, y] = [-x, -y];
  if (rotation === 270) [x, y] = [-y, x];
  const step = pattern === 'lattice' ? (pitch * Math.sqrt(3)) / 2 : pitch;
  const col = Math.floor(x / step),
    row = Math.floor(y / pitch);
  const u = x / step - col - 0.5,
    v = y / pitch - row - 0.5;
  if (pattern === 'round') return u * u + v * v < 0.135;
  if (pattern === 'slot') return Math.abs(u) < 0.27 && Math.abs(v) < 0.44;
  if (pattern === 'lattice') {
    const run = col % 2 === 0 ? 0.5 + u : 0.5 - u;
    // Omit the half openings cut by the top and bottom of a bordered grille.
    if (endDistance < pitch / 2 && Math.abs(v) > run / 2) return false;
    const diagonal = Math.abs(Math.abs(v) - run / 2) * step;
    return Math.min((0.5 - Math.abs(u)) * step, diagonal) > web / 2;
  }
  const parity =
    alternate === 'rows' ? row : alternate === 'columns' ? col : alternate === 'checkerboard' ? row + col : 0;
  const dy = parity % 2 === 0 ? v : -v;
  if (pattern === 'paired') {
    return Math.min(0.5 - Math.abs(u), 0.5 - Math.abs(v), Math.abs(u + dy) / Math.SQRT2) * pitch > web / 2;
  }
  return Math.abs(u) * 2 < dy + 0.48 && dy < 0.4;
}

// Keep the small repeating tile for unbordered screens. For a solid perimeter
// bake a bounded face texture so trimming is preserved in standard glTF.
export function grillePlane(name: string, width: number, height: number, spec: Grille) {
  const { pitch, margin } = spec;
  if (
    margin !== undefined &&
    (!margin ||
      ![margin.x, margin.y].every((n) => Number.isFinite(n) && n >= 0) ||
      margin.x * 2 >= width ||
      margin.y * 2 >= height)
  )
    throw Error('Invalid grille margin');
  const swap = spec.rotation === 90 || spec.rotation === 270;
  const periodX = spec.pattern === 'lattice' ? pitch * Math.sqrt(3) : spec.alternate ? 2 * pitch : pitch;
  const periodY = spec.alternate ? 2 * pitch : pitch;
  const w = margin ? width : swap ? periodY : periodX;
  const h = margin ? height : swap ? periodX : periodY;
  const nx = margin ? Math.min(1024, Math.ceil(w * 3)) : Math.round((32 * w) / pitch);
  const ny = margin ? Math.min(1024, Math.ceil(h * 3)) : Math.round((32 * h) / pitch);
  const pixels = new Uint8Array(nx * ny * 4);
  const mx = margin?.x ?? 0,
    my = margin?.y ?? 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = ((i + 0.5) * w) / nx - mx,
        y = ((j + 0.5) * h) / ny - my;
      const endDistance = !margin
        ? Infinity
        : swap
          ? Math.min(x, w - 2 * mx - x)
          : Math.min(y, h - 2 * my - y);
      const hole =
        x >= 0 && y >= 0 && x < w - 2 * mx && y < h - 2 * my && grilleHole(spec, x, y, endDistance);
      const offset = (j * nx + i) * 4;
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = hole ? 35 : 255;
      pixels[offset + 3] = 255;
    }
  const map = new T.DataTexture(pixels, nx, ny);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  const geometry = new T.PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / w, (uv.getY(i) * height) / h);
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: spec.color, map, roughness: 0.65 }));
  mesh.name = name;
  return mesh;
}

// Plain uppercase lettering from original strokes, no downloaded logo or font.
// Each glyph is five columns of seven vertical pixels, bottom bit at the top.
const alphabet = [
  [126, 9, 9, 9, 126],
  [127, 73, 73, 73, 54],
  [62, 65, 65, 65, 34],
  [127, 65, 65, 34, 28],
  [127, 73, 73, 73, 65],
  [127, 9, 9, 9, 1],
  [62, 65, 73, 73, 58],
  [127, 8, 8, 8, 127],
  [65, 65, 127, 65, 65],
  [32, 64, 65, 63, 1],
  [127, 8, 20, 34, 65],
  [127, 64, 64, 64, 64],
  [127, 2, 4, 2, 127],
  [127, 6, 8, 48, 127],
  [62, 65, 65, 65, 62],
  [127, 9, 9, 9, 6],
  [62, 65, 81, 33, 94],
  [127, 9, 25, 41, 70],
  [38, 73, 73, 73, 50],
  [1, 1, 127, 1, 1],
  [63, 64, 64, 64, 63],
  [31, 32, 64, 32, 31],
  [127, 32, 16, 32, 127],
  [99, 20, 8, 20, 99],
  [3, 4, 120, 4, 3],
  [97, 81, 73, 69, 67],
];
export function lettering(text: string, height: number) {
  const vertices: number[] = [],
    unit = height / 7;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') continue;
    const glyph = alphabet[text.charCodeAt(i) - 65];
    for (let col = 0; col < 5; col++)
      for (let row = 0; row < 7; row++) {
        if (!(glyph[col] & (1 << row))) continue;
        const x = (6 * i + col - (6 * text.length - 1) / 2) * unit,
          y = (6 - row) * unit;
        vertices.push(
          x,
          y,
          0,
          x + unit,
          y,
          0,
          x + unit,
          y + unit,
          0,
          x,
          y,
          0,
          x + unit,
          y + unit,
          0,
          x,
          y + unit,
          0,
        );
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  const badge = new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#c4c8cc' }));
  badge.name = 'Manufacturer label';
  return badge;
}

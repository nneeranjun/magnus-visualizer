import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { expand, validFamily, type Family } from './modules';
import * as T from 'three';
import { curvedGeometry, type Curved } from './curves';
import { blendedBody, type Blend } from './blend';
import { grid } from './grid';

type Vec = [number, number, number];
type Transform = { at?: Vec; rot?: Vec; repeat?: [number, ...Vec, ...Vec] };
type Primitive =
  | Curved
  | Blend
  | { box: Vec; radius?: number }
  | { lathe: [number, number][]; squareFrom?: number }
  | { label: string; size: [number, number] }
  | { cylinder: [number, number] }
  | { profile: [number, number][]; depth: number; cutouts?: [number, number, number, number][] }
  | { grid: [number, number, number, number, number]; pattern: 'slot' | 'round' | 'lattice' };
export type Part = Transform &
  (
    | { component: string; args?: number[] }
    | { group: Part[] }
    | { use: string }
    | (Primitive & { mat: string })
  );
export type Drawing = {
  version: 2;
  family?: Family;
  name: string;
  source: string;
  published: { width: number; height: number; depth: number };
  materials: Record<string, [string, number, number, number]>;
  definitions: Record<string, Part[]>;
  parts: Part[];
};

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error('Invalid drawing: ' + reason);
}
function record(v: unknown): asserts v is Record<string, unknown> {
  check(
    v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype,
    'expected an object',
  );
}
function keys(v: object, allowed: string[]) {
  record(v);
  check(
    Object.keys(v).every((k) => allowed.includes(k)),
    'unexpected property',
  );
}
function range(n: number, min: number, max: number) {
  check(Number.isFinite(n) && n >= min && n <= max, 'number out of range');
  return n;
}
function vector(v: number[], size: number, min = -2000, max = 2000) {
  check(Array.isArray(v) && v.length === size, 'vector length');
  for (const n of v) range(n, min, max);
}
function count(n: number, max: number) {
  check(Number.isInteger(n), 'integer required');
  return range(n, 1, max);
}
function list(items: Part[]) {
  check(Array.isArray(items), 'part list');
  count(items.length, 512);
}
function identifier(s: string) {
  check(typeof s === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(s), 'identifier');
}

// Only the transform is common to every operation. Reject stray fields and
// ambiguous instructions before expanding components or allocating meshes.
const fields = {
  component: ['args'],
  group: [],
  use: [],
  box: ['mat', 'radius'],
  loft: ['mat', 'pockets'],
  blend: ['smooth', 'mat'],
  sweep: ['mat', 'radius'],
  cylinder: ['mat'],
  profile: ['mat', 'depth', 'cutouts'],
  grid: ['mat', 'pattern'],
  lathe: ['mat', 'squareFrom'],
  label: ['mat', 'size'],
};
const operations = Object.keys(fields) as (keyof typeof fields)[];

// Accept JSON data only. Bound work after expanding references and arrays,
// before constructing any heavy geometries.
export function buildDrawing(doc: Drawing) {
  keys(doc, [
    'version',
    'family',
    'name',
    'source',
    'published',
    'materials',
    'definitions',
    'parts',
  ]);
  check(doc.family === undefined || validFamily(doc.family), 'family');
  check(doc.version === 2 && typeof doc.name === 'string' && doc.name.length <= 150, 'header');
  check(
    typeof doc.source === 'string' && doc.source.length <= 512 && /^https:\/\//.test(doc.source),
    'source',
  );
  keys(doc.published, ['width', 'height', 'depth']);
  const { width, height, depth } = doc.published;
  vector([width, height, depth], 3, 1, 1200);
  record(doc.materials);
  record(doc.definitions);
  const palette = new Map<string, T.MeshStandardMaterial>();
  count(Object.keys(doc.materials).length, 32);
  for (const [id, values] of Object.entries(doc.materials)) {
    identifier(id);
    check(Array.isArray(values) && values.length === 4, 'material');
    const [color, roughness, metalness, opacity] = values;
    check(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color), 'color');
    vector([roughness, metalness, opacity], 3, 0, 1);
    check(opacity > 0, 'opacity');
    palette.set(
      id,
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        opacity,
        transparent: opacity < 1,
        depthWrite: opacity === 1,
        side: T.DoubleSide,
      }),
    );
  }
  check(Object.keys(doc.definitions).length <= 64, 'definition limit');
  const used = new Set<string>();
  for (const [id, parts] of Object.entries(doc.definitions)) {
    identifier(id);
    list(parts);
  }
  let blends = 8;
  let labels = 128;
  let remaining = 4096,
    triangles = 380000;
  const root = new T.Group();
  root.scale.setScalar(0.001);
  root.name = doc.name;
  const zero: Vec = [0, 0, 0];
  const cache = new Map<Part, T.BufferGeometry>();
  function visit(nodes: Part[], parent: T.Matrix4, level: number) {
    check(level <= 12, 'nesting or circular reference');
    list(nodes);
    for (const part of nodes) {
      record(part);
      const kind = operations.find((k) => Object.hasOwn(part, k));
      check(kind, 'missing shape');
      keys(part, [kind, 'at', 'rot', 'repeat', ...fields[kind]]);
      const { at = zero, rot = zero, repeat = [1, 0, 0, 0, 0, 0, 0] } = part;
      vector(at, 3);
      vector(rot, 3);
      vector(repeat, 7);
      const n = count(repeat[0], 256);
      const expanded =
        'component' in part
          ? expand(doc.family, part.component, part.args === undefined ? [] : part.args)
          : undefined;
      for (let i = 0; i < n; i++) {
        check(--remaining >= 0, 'expansion budget');
        const [rx, ry, rz] = rot.map((r, j) => T.MathUtils.degToRad(r + i * repeat[4 + j]));
        const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz));
        matrix.setPosition(...(at.map((v, j) => v + i * repeat[1 + j]) as Vec)).premultiply(parent);
        if ('component' in part) {
          visit(expanded!, matrix, level + 1);
          continue;
        }
        if ('group' in part) {
          visit(part.group, matrix, level + 1);
          continue;
        }
        if ('use' in part) {
          identifier(part.use);
          check(Object.hasOwn(doc.definitions, part.use), 'unknown definition');
          used.add(part.use);
          visit(doc.definitions[part.use], matrix, level + 1);
          continue;
        }
        const material = palette.get(part.mat);
        check(material, 'unknown material');
        let geometry = cache.get(part);
        if (!geometry) {
          if ('blend' in part) {
            check(--blends >= 0, 'blend budget');
            geometry = blendedBody(part);
          } else if ('loft' in part || 'sweep' in part) {
            geometry = curvedGeometry(part);
          } else if ('box' in part) {
            vector(part.box, 3, 0.05, 1200);
            if (part.radius === undefined) geometry = new T.BoxGeometry(...part.box);
            else {
              range(part.radius, 0.01, Math.min(...part.box) / 2);
              geometry = new RoundedBoxGeometry(...part.box, 2, part.radius);
            }
          } else if ('lathe' in part) {
            check(
              Array.isArray(part.lathe) && part.lathe.length >= 2 && part.lathe.length <= 32,
              'lathe profile',
            );
            const points = part.lathe.map((p) => {
              vector(p, 2);
              range(p[0], 0, 600);
              return new T.Vector2(...p);
            });
            geometry = new T.LatheGeometry(points, 64).rotateX(Math.PI / 2);
            // Transition from a circular throat to a rounded square mouth.
            if (part.squareFrom !== undefined) {
              const max = Math.max(...points.map((p) => p.x));
              const start = range(part.squareFrom, 0, max - 0.01);
              const pos = geometry.attributes.position;
              for (let index = 0; index < pos.count; index++) {
                const x = pos.getX(index),
                  y = pos.getY(index),
                  r = Math.hypot(x, y);
                if (r <= start) continue;
                const factor =
                  1 + ((r - start) / (max - start)) * (r / Math.pow(x ** 8 + y ** 8, 1 / 8) - 1);
                pos.setXY(index, x * factor, y * factor);
              }
              geometry.computeVertexNormals();
            }
          } else if ('label' in part) {
            vector(part.size, 2, 0.1, 400);
            check(
              typeof part.label === 'string' &&
                /^[ -~]{1,32}$/.test(part.label) &&
                part.label.trim(),
              'label',
            );
            geometry = new T.PlaneGeometry(...part.size);
          } else if ('cylinder' in part) {
            vector(part.cylinder, 2, 0.05, 1200);
            const [radius, length] = part.cylinder;
            geometry = new T.CylinderGeometry(radius, radius, length, 24).rotateX(Math.PI / 2);
          } else if ('profile' in part) {
            check(
              Array.isArray(part.profile) && part.profile.length >= 3 && part.profile.length <= 64,
              'outline',
            );
            range(part.depth, 0.05, 1200);
            const points = part.profile.map((p) => {
              vector(p, 2);
              return new T.Vector2(...p);
            });
            check(Math.abs(T.ShapeUtils.area(points)) > 0.01, 'empty outline');
            const outline = new T.Shape(points);
            if (part.cutouts !== undefined) {
              check(Array.isArray(part.cutouts) && part.cutouts.length <= 16, 'cutout limit');
              for (const hole of part.cutouts) {
                vector(hole, 4);
                const [x, y, w, h] = hole;
                vector([w, h], 2, 0.05, 1200);
                const path = new T.Path();
                path.moveTo(x - w / 2, y - h / 2);
                path.lineTo(x + w / 2, y - h / 2);
                path.lineTo(x + w / 2, y + h / 2);
                path.lineTo(x - w / 2, y + h / 2);
                path.closePath();
                outline.holes.push(path);
              }
            }
            geometry = new T.ExtrudeGeometry(outline, {
              depth: part.depth,
              bevelEnabled: false,
            }).translate(0, 0, -part.depth / 2);
          } else {
            vector(part.grid, 5, 0.01, 1200);
            const [w, h, x, y, ratio] = part.grid;
            check(['round', 'lattice', 'slot'].includes(part.pattern), 'pattern');
            range(ratio, 0.1, 0.97);
            const cost =
              count(x, 256) * count(y, 256) * { round: 16, lattice: 24, slot: 8 }[part.pattern];
            check(cost <= triangles, 'triangle budget');
            geometry = grid(w, h, x, y, ratio, part.pattern);
          }
          cache.set(part, geometry);
        }
        triangles -= (geometry.index?.count ?? geometry.attributes.position.count) / 3;
        check(triangles >= 0, 'triangle budget');
        const surface = geometry.hasAttribute('color') ? material.clone() : material;
        if (surface !== material) surface.vertexColors = true;
        const mesh = new T.Mesh(geometry, surface);
        if ('label' in part) {
          check(--labels >= 0, 'label budget');
          mesh.userData.legend = part.label;
        }
        mesh.applyMatrix4(matrix);
        root.add(mesh);
      }
    }
  }
  visit(doc.parts, new T.Matrix4(), 0);
  check(used.size === Object.keys(doc.definitions).length, 'unused definition');
  const bounds = new T.Box3().setFromObject(root, true);
  const targets = [-width / 2, 0, -depth / 2, width / 2, height, depth / 2];
  check(
    [...bounds.min.toArray(), ...bounds.max.toArray()].every(
      (v, i) => Math.abs(v * 1000 - targets[i]) < 0.05,
    ),
    'envelope or origin. Expected min/max in mm ' +
      targets.join(', ') +
      '; measured ' +
      [...bounds.min.toArray(), ...bounds.max.toArray()]
        .map((v) => (v * 1000).toFixed(3))
        .join(', '),
  );
  return root;
}

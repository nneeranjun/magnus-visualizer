import * as T from 'three';

type Point = [number, number, number];
// Local Z, centre X/Y, full width/height, corner fillet in mm.
type Section = [number, number, number, number, number, number];
export type Curved = { loft: Section[]; pockets?: Pocket[] } | { sweep: Point[]; radius: number };

function validate(rows: number[][], columns: number) {
  if (
    !Array.isArray(rows) ||
    rows.length < 2 ||
    rows.length > 32 ||
    rows.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== columns ||
        row.some((n) => !Number.isFinite(n) || Math.abs(n) > 2000),
    )
  )
    throw Error('Invalid curve control points');
}

// Signed depth selects the end (+Z for positive). The opening narrows by
// inset on each side, ending in a planar floor rather than a through-hole.
type Pocket = [number, number, number, number, number, number, number];
function capWithPockets(
  rings: T.Vector3[][],
  end: number,
  holes: Pocket[],
  points: T.Vector3[],
  indices: number[],
  shade: number[],
) {
  const side = end ? 1 : -1;
  const rim = rings[end],
    z = rim[0].z;
  const xy = (loop: T.Vector3[]) => loop.map((p) => new T.Vector2(p.x, p.y));
  const openings = holes.map(([x, y, w, h, r]) => ring([z, x, y, w, h, r]));
  const start = points.length;
  points.push(...rim, ...openings.flat());
  // Convex loft rings permit a half-plane containment test even on tapered hosts.
  for (const [i, opening] of openings.entries()) {
    const depth = Math.abs(holes[i][5]);
    for (const row of rings) {
      if (Math.abs(row[0].z - z) > depth && row !== rim) continue;
      for (let k = 0; k < row.length; k++) {
        const a = row[k],
          b = row[(k + 1) % row.length];
        if (opening.some((p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0))
          throw Error('Pocket must fit inside loft face and walls');
      }
    }
  }
  const faces = T.ShapeUtils.triangulateShape(xy(rim), openings.map(xy));
  for (const [a, b, c] of faces)
    indices.push(start + a, start + (side > 0 ? b : c), start + (side > 0 ? c : b));
  holes.forEach(([x, y, w, h, r, depth, inset], i) => {
    const lip = openings[i],
      n = lip.length;
    const floor = ring([z - depth, x, y, w - 2 * inset, h - 2 * inset, Math.max(0, r - inset)]);
    let last = points.length;
    points.push(...lip);
    const steps = inset ? 8 : 1;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps,
        next = points.length;
      for (let k = 0; k < n; k++) {
        const v = lip[k].clone().lerp(floor[k], t);
        v.z = z - depth * (t * t * (3 - 2 * t));
        shade[points.length] = 1 - 0.84 * t;
        points.push(v);
        const a = last + k,
          b = last + ((k + 1) % n),
          c = next + k,
          d = next + ((k + 1) % n);
        if (side > 0) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
      last = next;
    }
    const base = points.length;
    points.push(...floor, new T.Vector3(x, y, z - depth));
    for (let k = base; k < points.length; k++) shade[k] = 0.16;
    for (let k = 0; k < n; k++) {
      const a = base + k,
        b = base + ((k + 1) % n);
      indices.push(base + n, side > 0 ? a : b, side > 0 ? b : a);
    }
  });
}

// Stitch counterclockwise loops. Separate cap vertices keep flat ends crisp.
function solid(rings: T.Vector3[][], pockets: Pocket[] = []) {
  const shade: number[] = [];
  const thickness = rings[rings.length - 1][0].z - rings[0][0].z;
  if (!Array.isArray(pockets) || pockets.length > 32) throw Error('Pocket limit');
  for (const [i, p] of pockets.entries()) {
    if (!Array.isArray(p) || p.length !== 7 || p.some((v) => !Number.isFinite(v)))
      throw Error('Invalid pocket');
    const [x, y, w, h, , d, inset] = p;
    if (Math.abs(d) < 0.01 || Math.abs(d) >= thickness || inset < 0 || 2 * inset >= Math.min(w, h))
      throw Error('Pocket depth or inset exceeds host');
    for (const q of pockets.slice(0, i)) {
      if (
        Math.abs(x - q[0]) * 2 <= w + q[2] &&
        Math.abs(y - q[1]) * 2 <= h + q[3] &&
        (d * q[5] > 0 || Math.abs(d - q[5]) >= thickness)
      )
        throw Error('Overlapping pockets');
    }
  }
  const n = rings[0].length;
  const points = rings.flat();
  const indices: number[] = [];
  for (let j = 1; j < rings.length; j++) {
    for (let i = 0; i < n; i++) {
      const a = (j - 1) * n + i,
        b = (j - 1) * n + ((i + 1) % n);
      indices.push(a, b, a + n, b, b + n, a + n);
    }
  }
  for (const j of [0, rings.length - 1]) {
    const holes = pockets.filter((p) => p[5] > 0 === Boolean(j));
    if (holes.length) {
      capWithPockets(rings, j, holes, points, indices, shade);
      continue;
    }
    const start = points.length;
    const center = rings[j].reduce((a, b) => a.add(b), new T.Vector3()).divideScalar(n);
    points.push(...rings[j], center);
    for (let i = 0; i < n; i++) {
      const a = start + i,
        b = start + ((i + 1) % n);
      indices.push(start + n, j ? a : b, j ? b : a);
    }
  }
  const geometry = new T.BufferGeometry().setFromPoints(points);
  if (pockets.length)
    geometry.setAttribute(
      'color',
      new T.Float32BufferAttribute(
        points.flatMap((_, i) => Array(3).fill(shade[i] ?? 1)),
        3,
      ),
    );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function ring([z, x, y, w, h, r]: Section) {
  if (w < 0.05 || h < 0.05 || w > 1200 || h > 1200 || r < 0 || r > Math.min(w, h) / 2)
    throw Error(
      'Loft requires width and height >= 0.05 and radius <= half the smaller XY dimension',
    );
  // Keep the four cardinal points aligned across sections. Allocate samples
  // to each corner itself: rays cast from the centre miss small fillets.
  const a = w / 2,
    b = h / 2;
  return Array.from({ length: 48 }, (_, i) => {
    const quadrant = Math.floor(i / 12);
    const step = i % 12;
    const signX = quadrant === 0 || quadrant === 3 ? 1 : -1;
    const signY = quadrant < 2 ? 1 : -1;
    const k = quadrant % 2 ? 12 - step : step;
    if (!r) {
      return new T.Vector3(
        x + signX * a * Math.min(1, (12 - k) / 6),
        y + signY * b * Math.min(1, k / 6),
        z,
      );
    }
    if (k === 0) return new T.Vector3(x + signX * a, y, z);
    if (k === 12) return new T.Vector3(x, y + signY * b, z);
    // A semicircular end has no straight segment at its extremum.
    const start = b === r ? 0 : 1;
    const end = a === r ? 12 : 11;
    const angle = (((k - start) / (end - start)) * Math.PI) / 2;
    return new T.Vector3(
      x + signX * (a - r + r * Math.cos(angle)),
      y + signY * (b - r + r * Math.sin(angle)),
      z,
    );
  });
}

export function curvedGeometry(part: Curved) {
  if ('sweep' in part) {
    validate(part.sweep, 3);
    const path = part.sweep.map((p) => new T.Vector3(...p));
    const radius = part.radius;
    if (
      !Number.isFinite(radius) ||
      radius < 0.025 ||
      radius > 600 ||
      path.some((v, i) => i > 0 && v.distanceTo(path[i - 1]) < 0.01)
    )
      throw Error('Invalid sweep radius or repeated path points');
    const curve = new T.CatmullRomCurve3(path, false, 'centripetal');
    const steps = 8 * (path.length - 1);
    const frames = curve.computeFrenetFrames(steps, false);
    return solid(
      Array.from({ length: steps + 1 }, (_, j) => {
        const center = curve.getPointAt(j / steps);
        return Array.from({ length: 20 }, (_, i) => {
          const angle = (i * Math.PI) / 10;
          return center
            .clone()
            .addScaledVector(frames.normals[j], radius * Math.cos(angle))
            .addScaledVector(frames.binormals[j], radius * Math.sin(angle));
        });
      }),
    );
  }
  validate(part.loft, 6);
  const sections = part.loft.map(ring);
  for (let i = 1; i < sections.length; i++) {
    if (part.loft[i][0] - part.loft[i - 1][0] < 0.01)
      throw Error('Loft sections must increase in local Z');
  }
  // Monotone cubic Hermite interpolation per coordinate. Share the tangent
  // between neighboring spans instead of flattening every cross-section.
  // The harmonic mean limits each derivative to twice the local slope.
  const slopes = sections.slice(1).map((row, i) =>
    row.map((point, k) =>
      point
        .clone()
        .sub(sections[i][k])
        .divideScalar(point.z - sections[i][k].z),
    ),
  );
  function tangent(a: number, b: number) {
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  const tangents = sections.map((row, i) =>
    row.map((_, k) => {
      const a = slopes[Math.max(0, i - 1)][k],
        b = slopes[Math.min(i, slopes.length - 1)][k];
      return new T.Vector3(tangent(a.x, b.x), tangent(a.y, b.y), 1);
    }),
  );
  const rings = [sections[0]];
  for (let i = 1; i < sections.length; i++) {
    const dz = part.loft[i][0] - part.loft[i - 1][0];
    for (let step = 1; step <= 6; step++) {
      const t = step / 6;
      rings.push(
        sections[i - 1].map((p, k) =>
          p
            .clone()
            .lerp(sections[i][k], t * t * (3 - 2 * t))
            .addScaledVector(tangents[i - 1][k], dz * t * (1 - t) * (1 - t))
            .addScaledVector(tangents[i][k], -dz * t * t * (1 - t)),
        ),
      );
    }
  }
  return solid(rings, part.pockets);
}

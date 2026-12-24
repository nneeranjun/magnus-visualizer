import * as T from 'three';
import { chamber, type Recipe } from './architecture';

// Illustrative PC hardware, not measurements of any specific retail board or card.
// All coordinates are case-local mm. Components stay full size, never scale to fit.
type Point = [number, number, number];
export function internalLayout(spec: Recipe) {
  const p = spec.published,
    e = spec.estimated;
  const dual = spec.architecture === 'panoramic';
  const open = spec.architecture === 'open-frame';
  const rear = p.depth / 2 - p.bodyDepth + 4,
    tray = dual ? chamber(spec).divider : p.width / 2 - 35;
  const floor = p.height - p.bodyHeight + (dual ? 42 : open ? 100 : e.shroudHeight);
  const lid = p.height - 7;
  const inlet = p.depth / 2 - e.slatDepth - 30;
  const board = tray - 8,
    top = dual ? p.height - 60 : floor + 310;
  const gpuY = p.height - (dual ? 245 : 216);
  const gpuLength = Math.min(310, Math.floor(inlet - rear - 16));
  const radiatorZ = rear + (dual ? 215 : 172);
  const pumpZ = rear + 112;
  const pumpY = top - 81;
  const fanX = board - 98;
  if (
    top > lid - 4 ||
    pumpY - 42 < gpuY + 12 ||
    gpuY - 63 < floor ||
    gpuLength < 266 ||
    fanX - 61 <= -p.width / 2 + p.glass + 3 ||
    radiatorZ + 142 > inlet ||
    (!dual && floor - (p.height - p.bodyHeight) < 92) ||
    p.slots < 3 ||
    top - 26 > lid - 52 ||
    top - 142 < gpuY + 8 ||
    p.fanDiameter + 12 > p.width ||
    board - 157 <= -p.width / 2 + p.glass + 2
  )
    throw Error('Insufficient space for the sample ATX build');
  return { rear, tray, board, top, floor, lid, inlet, gpuY, gpuLength, radiatorZ, pumpZ, pumpY, fanX };
}

export function addHardware(root: T.Group, spec: Recipe, rgb: boolean) {
  const {
    board: x,
    top: y,
    rear: z,
    floor,
    lid,
    gpuY: g,
    gpuLength: L,
    radiatorZ: rz,
    pumpZ: pz,
    pumpY: py,
    fanX: fx,
  } = internalLayout(spec);
  const dual = spec.architecture === 'panoramic';
  const { psuX, psuY, base, fanZ } = chamber(spec);
  const graphite = '#262930',
    black = '#11151a',
    chrome = '#aab5c0',
    silver = '#75818b',
    brass = spec.estimated.accent,
    metal = '#454d58';
  const sky = '#79dcff',
    lavender = '#b5a5ff',
    coral = '#ffa18a';
  const materials = new Map<string, T.MeshStandardMaterial>();
  const shapes = new Map<string, T.BufferGeometry>();
  function material(color: string, glow = false) {
    const key = glow ? 'LED ' + color : color;
    if (!materials.has(key)) {
      const m = new T.MeshStandardMaterial({
        color: glow && !rgb ? '#878e94' : color,
        roughness: 0.44,
        metalness: glow ? 0 : 0.24,
      });
      m.name = key;
      if (glow && rgb) m.emissive.set(color).multiplyScalar(0.68);
      materials.set(key, m);
    }
    return materials.get(key)!;
  }
  function mesh(
    group: T.Group,
    key: string,
    create: () => T.BufferGeometry,
    pos: Point,
    c: string,
    glow = false,
  ) {
    if (!shapes.has(key)) shapes.set(key, create());
    const obj = new T.Mesh(shapes.get(key), material(c, glow));
    obj.position.set(...pos);
    group.add(obj);
    return obj;
  }
  function group(name: string) {
    const obj = new T.Group();
    obj.name = name;
    root.add(obj);
    return obj;
  }
  function box(parent: T.Group, pos: Point, size: Point, c: string, led = false) {
    return mesh(parent, 'box' + size, () => new T.BoxGeometry(...size), pos, c, led);
  }
  function disk(parent: T.Group, pos: Point, r: number, length: number, c: string, axis: 'x' | 'y' | 'z') {
    const m = mesh(
      parent,
      'disk' + [r, length],
      () => new T.CylinderGeometry(r, r, length, r < 5 ? 10 : 36),
      pos,
      c,
    );
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
  }
  function ring(
    parent: T.Group,
    pos: Point,
    r: number,
    t: number,
    c: string,
    axis: 'x' | 'y' | 'z',
    led = false,
  ) {
    const m = mesh(parent, 'ring' + [r, t], () => new T.TorusGeometry(r, t, 6, 48), pos, c, led);
    if (axis === 'x') m.rotation.y = Math.PI / 2;
    if (axis === 'y') m.rotation.x = Math.PI / 2;
  }
  function lead(parent: T.Group, points: Point[], radius: number, color: string) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    parent.add(new T.Mesh(new T.TubeGeometry(curve, 32, radius, 8, false), material(color)));
  }
  // Nine swept blades in the local XY plane. The hub covers their roots.
  function fan(parent: T.Group, pos: Point, size: number, angle: number, color: string) {
    const rotor = new T.Group();
    rotor.position.set(...pos);
    rotor.rotation.x = angle;
    parent.add(rotor);
    const r = size / 2;
    ring(rotor, [0, 0, 0], r - 3, 3, metal, 'z');
    disk(rotor, [0, 0, 0], r * 0.26, 12, graphite, 'z');
    disk(rotor, [0, 0, 6.3], r * 0.17, 1, silver, 'z');
    for (let i = 0; i < 4; i++) {
      const angle = ((i + 0.5) * Math.PI) / 2;
      const spoke = box(
        rotor,
        [r * 0.49 * Math.cos(angle), r * 0.49 * Math.sin(angle), -5],
        [r * 0.91, 3, 3],
        graphite,
      );
      spoke.rotation.z = angle;
    }
    for (let i = 0; i < 9; i++) {
      const blade = mesh(
        rotor,
        'blade' + r,
        () => {
          const shape = new T.Shape();
          shape.moveTo(0.2 * r, 0);
          shape.quadraticCurveTo(0.6 * r, -0.28 * r, 0.83 * r, -0.16 * r);
          shape.lineTo(0.82 * r, 0.18 * r);
          shape.quadraticCurveTo(0.55 * r, 0.02 * r, 0.2 * r, 0.11 * r);
          return new T.ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false, curveSegments: 4 });
        },
        [0, 0, -1],
        silver,
      );
      blade.rotation.z = (i * 2 * Math.PI) / 9;
    }
    ring(rotor, [0, 0, 7], r - 5, 1.65, color, 'z', true);
  }
  if (dual) {
    for (const side of [true, false]) {
      const bank = group(side ? 'Side intake' : 'Bottom intake');
      for (const offset of [-120, 0, 120]) {
        const unit = new T.Group();
        bank.add(unit);
        if (side) {
          unit.position.set(x - 5, (spec.published.height + base) / 2 + offset, fanZ);
          unit.rotation.y = -Math.PI / 2;
        } else {
          unit.position.set(fx, base + 25, rz + offset);
          unit.rotation.x = -Math.PI / 2;
        }
        fan(unit, [0, 0, 0], 118, 0, side ? sky : lavender);
        for (const sign of [-1, 1]) {
          box(unit, [sign * 59, 0, 0], [2, 120, 24], graphite);
          box(unit, [0, sign * 59, 0], [116, 2, 24], graphite);
          for (const edge of [-1, 1]) {
            box(unit, [edge * 54, sign * 54, 0], [10, 10, 24], metal);
            disk(unit, [edge * 54, sign * 54, 12], 2.5, 1, black, 'z');
          }
        }
      }
    }
  }
  const mb = group('ATX motherboard');
  box(mb, [x, y - 152.5, z + 123], [2, 305, 244], '#202930');
  for (const Y of [y - 8, y - 150, y - 295])
    for (const Z of [z + 9, z + 165, z + 237]) {
      disk(mb, [x + 4, Y, Z], 3, 6, brass, 'x');
      disk(mb, [x - 2, Y, Z], 3.6, 2, silver, 'x');
    }
  box(mb, [x - 14, y - 77, z + 28], [26, 136, 51], metal);
  box(mb, [x - 28, y - 77, z + 28], [2, 132, 44], graphite);
  for (let i = 0; i < 7; i++)
    box(mb, [x - 30, y - 39 - i * 7, z + 28], [2, 2, 38], silver).rotation.x = -0.46;
  box(mb, [x - 31, y - 114, z + 27], [2, 42, 4], brass);
  box(mb, [x - 10, y - 16, z + 113], [18, 25, 110], graphite);
  for (let i = 0; i < 18; i++) box(mb, [x - 20, y - 16, z + 64 + i * 5.8], [3, 21, 2], steelColor(i));
  function steelColor(i: number) {
    return i % 4 === 0 ? chrome : silver;
  }
  for (const h of [y - 137, y - 255]) {
    box(mb, [x - 5, h, z + 110], [8, 22, 108], metal);
    for (const offset of [-5, 0, 5]) box(mb, [x - 10, h + offset, z + 110], [2, 2, 98], silver);
  }
  for (let j = 0; j < 8; j++) {
    disk(mb, [x - 6, y - 41 - j * 11, z + 60], 4, 10, silver, 'x');
    box(mb, [x - 4, y - 285, z + 35 + j * 12], [6, 8, 9], metal);
  }
  for (const Y of [y - 237, y - 274]) box(mb, [x - 5, Y, z + 83], [8, 8, 107], black);
  const ram = group('DDR memory');
  for (let i = 0; i < 4; i++) {
    const Z = z + 169 + i * 10;
    box(ram, [x - 4, y - 80, Z], [7, 139, 8], black);
    box(ram, [x - 23, y - 80, Z], [34, 128, 6], metal);
    box(ram, [x - 42, y - 80, Z], [5, 120, 5], i < 2 ? sky : lavender, true);
    for (const sign of [-1, 1]) box(ram, [x - 41, y - 80 + sign * 62, Z], [6, 6, 7], chrome);
  }
  const cooler = group('Liquid cooler');
  disk(cooler, [x - 20, py, pz], 36, 38, black, 'x');
  disk(cooler, [x - 40, py, pz], 34, 4, silver, 'x');
  disk(cooler, [x - 43, py, pz], 30, 3, graphite, 'x');
  ring(cooler, [x - 45, py, pz], 28, 2.4, sky, 'x', true);
  for (let i = -1; i <= 1; i++) box(cooler, [x - 45, py, pz + i * 7], [2, 17, 3], chrome).rotation.x = 0.44;
  box(cooler, [fx, lid - 13, rz], [120, 26, dual ? 390 : 270], graphite);
  for (let i = 0; i < 30; i++) box(cooler, [fx - 60.4, lid - 13, rz - 115 + i * 8], [1, 16, 2], silver);
  for (const offset of dual ? [-120, 0, 120] : [-60, 60])
    fan(cooler, [fx, lid - 39, rz + offset], 119, Math.PI / 2, offset < 0 ? sky : lavender);
  for (const sign of [-1, 1]) {
    const Y = py + sign * 10,
      Z = rz + (dual ? 185 : 128) + sign * 4;
    disk(cooler, [x - 29, Y, pz + 36], 7, 14, silver, 'z');
    disk(cooler, [fx + sign * 10, lid - 31, Z], 7, 10, chrome, 'y');
    lead(
      cooler,
      [
        [x - 29, Y, pz + 43],
        [x - 63, Y - 8, pz + 62],
        [fx - 14, Y - 22, 32],
        [fx - 19, Y - 8, Z - 15],
        [fx + sign * 10, lid - 36, Z],
      ],
      5.3,
      graphite,
    );
  }
  const rear = group('Rear exhaust fan');
  fan(rear, [fx, y - 90, z + 13], 118, 0, coral);
  for (const sign of [-1, 1]) {
    box(rear, [fx + sign * 59, y - 90, z + 11], [2, 120, 22], graphite);
    box(rear, [fx, y - 90 + sign * 59, z + 11], [116, 2, 22], graphite);
    for (const corner of [-1, 1]) {
      const pos: Point = [fx + sign * 53, y - 90 + corner * 53, z + 11];
      box(rear, pos, [12, 12, 22], graphite);
      disk(rear, [pos[0], pos[1], z + 23], 3, 2, silver, 'z');
    }
  }
  const gpu = group('Graphics card');
  const center = x - 70,
    end = z + L;
  box(gpu, [center, g - 24, z + L / 2], [138, 52, L], graphite);
  box(gpu, [center, g + 3, z + L / 2], [137, 2, L - 2], metal);
  for (let j = 0; j < 7; j++)
    box(gpu, [center, g + 4.4, end - 26 - j * 6], [80, 0.8, 3], black).rotation.y = 0.22;
  box(gpu, [x - 140, g - 23, z + L / 2], [2, 42, L - 6], black);
  for (let j = 0; j < 46; j++)
    box(gpu, [x - 142, g - 28, z + 12 + (j * (L - 24)) / 45], [2, 19, 2], steelColor(j));
  box(gpu, [x - 143, g - 8, z + L / 2], [2, 4, L - 18], lavender, true);
  for (let j = 0; j < 3; j++) fan(gpu, [center, g - 57, z + ((j + 0.5) * L) / 3], 84, Math.PI / 2, sky);
  for (const sign of [-1, 1]) {
    box(gpu, [center + sign * 56, g + 4.6, z + L / 2], [1.6, 1, L - 15], silver);
    for (const Z of [z + 11, z + L / 2, end - 11])
      disk(gpu, [center + sign * 50, g + 4.8, Z], 2.6, 1.5, black, 'y');
  }
  box(gpu, [center, g + 4.8, z + 90], [62, 1.6, 62], graphite);
  box(gpu, [center, g + 5.7, z + 90], [47, 0.6, 47], black);
  for (let j = 0; j < 6; j++) box(gpu, [center, g + 6.2, z + 73 + j * 6], [36, 0.6, 2], metal);
  const power = group('Power supply');
  if (dual) {
    box(power, [psuX, psuY, z + 75], [86, 150, 150], black);
    for (let i = 0; i < 14; i++) box(power, [psuX + 44, psuY, z + 15 + i * 9], [2, 110, 4], metal);
  } else {
    box(power, [0, floor - 45, z + 76], [150, 86, 150], black);
    for (let i = 0; i < 14; i++) box(power, [-76, floor - 45, z + 15 + i * 9], [2, 61, 4], metal);
  }
  const loom = group('Power leads');
  box(loom, [x - 142, g - 22, end - 78], [8, 16, 29], graphite);
  box(loom, [x - 8, py, z + 233], [14, 53, 16], black);
  for (let j = 0; j < 6; j++) {
    const Z = end - 88 + j * 4,
      Y = py - 17 + j * 7;
    const c = j % 3 === 0 ? brass : metal;
    lead(
      loom,
      [
        [x - 146, g - 22, Z],
        [x - 155, g - 33, Z],
        ...((dual
          ? [
              [x - 154, g - 76, Z + 8],
              [x - 110, base + 66, Z + 8],
              [x + 22, base + 66, Z + 8],
              [psuX, psuY - 14 + j * 5, z + 150],
            ]
          : [
              [x - 154, floor + 52, Z + 8],
              [x - 123, floor + 14, Z + 9],
              [x - 102, floor - 4, Z + 9],
              [x - 102, floor - 39, Z + 9],
              [x - 102 + (j - 2.5) * 5, floor - 45, z + 150],
            ]) as Point[]),
      ],
      1.85,
      c,
    );
    lead(
      loom,
      [
        [x - 15, Y, z + 233],
        [x - 30, Y, z + 249],
        [x - 22, Y, z + 277],
        [x + 12, Y, z + 285],
        ...((dual
          ? [
              [psuX, Y, z + 260],
              [psuX, psuY + 22 + j * 5, z + 150],
            ]
          : []) as Point[]),
      ],
      2.7,
      c,
    );
  }
  box(loom, [x - 155, g - 55, end - 78], [8, 5, 28], black);
  if (!dual) box(loom, [x - 153, floor + 52, end - 70], [8, 5, 28], black);
}

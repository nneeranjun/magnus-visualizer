import { grillePlane, lettering, sidePanel, validateExterior } from './exterior';
import { addHardware, internalLayout } from './interior';
import * as T from 'three';
import type { Recipe } from './architecture';
import { buildAlternative } from './shells';

// A bounded, data-only chassis recipe. No remote assets, shaders or executable fields.

export function buildCase(recipe: Recipe, rgb = true) {
  const p = recipe.published,
    e = recipe.estimated;
  if (recipe.version !== 1 || !p || !e) throw Error('Unknown case recipe');
  const { width: w, height: h, depth: d, bodyHeight: H, bodyDepth: D } = p;
  const foot = h - H,
    front = d / 2,
    rear = front - D,
    mid = (front + rear) / 2,
    y = h - H / 2;
  const { paint, frame, accent, frontInset: r, slats: n, slatWidth: s, slatDepth: t } = e;
  const architecture = recipe.architecture === undefined ? 'tower' : recipe.architecture;
  const tower = architecture === 'tower';
  validateExterior(recipe);
  const { front: grille, base, feet, badge } = recipe.exterior ?? {};
  const counts = [n, p.frontFans, p.slots, p.usbA, p.usbC, p.audio];
  const lengths = [
    w,
    h,
    d,
    D,
    H,
    ...(architecture === 'open-frame' ? [] : [p.glass]),
    p.fanDiameter,
    r,
    s,
    t,
    e.sideStrip,
    e.glassTrim,
    e.footDiameter,
    e.footInset,
    ...(tower ? [e.shroudHeight] : []),
    e.powerDiameter,
    e.fanTop,
  ];
  if (
    counts.some((k) => !Number.isInteger(k) || k < 0 || k > 32) ||
    !['tower', 'panoramic', 'compact-itx', 'open-frame'].includes(architecture) ||
    (tower ? (grille ? n !== 0 : n < 2) : n !== 0 || e.shroudHeight !== 0 || p.frontFans !== 0) ||
    (architecture === 'open-frame' && p.glass !== 0) ||
    lengths.some((k) => !Number.isFinite(k) || k <= 0 || k > 1200) ||
    [paint, frame, accent, e.wood, e.tint].some((c) => typeof c !== 'string' || !/^#[a-f\d]{6}$/i.test(c)) ||
    !(e.opacity > 0 && e.opacity < 1) ||
    foot <= 0 ||
    D >= d ||
    w < (architecture === 'compact-itx' ? 155 : 190) ||
    H < (architecture === 'compact-itx' ? 235 : 350) ||
    D < 300 ||
    w - 2 * r <= n * s ||
    H <= 2 * r ||
    D - e.sideStrip <= 2 * e.glassTrim ||
    p.fanDiameter * p.frontFans + e.fanTop > H
  )
    throw Error('Unsupported dimensions or materials');

  const root = new T.Group();
  root.name = 'Generated tower';
  root.scale.setScalar(0.001);
  const materials = new Map<string, T.MeshStandardMaterial>();
  const shapes = new Map<string, T.BufferGeometry>();
  function material(color: string) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: color === accent ? 0.33 : 0.64,
          metalness: color === accent ? 0.68 : 0.12,
        }),
      );
    return materials.get(color)!;
  }
  function part(
    name: string,
    shape: string,
    make: () => T.BufferGeometry,
    x: number,
    Y: number,
    z: number,
    c: string,
  ) {
    if (!shapes.has(shape)) shapes.set(shape, make());
    const mesh = new T.Mesh(shapes.get(shape), material(c));
    mesh.name = name;
    mesh.position.set(x, Y, z);
    root.add(mesh);
    return mesh;
  }
  const box = (
    name: string,
    x: number,
    Y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    color = paint,
  ) => part(name, 'box' + [a, b, c], () => new T.BoxGeometry(a, b, c), x, Y, z, color);
  const disc = (
    name: string,
    x: number,
    Y: number,
    z: number,
    diameter: number,
    length: number,
    color: string,
    vertical = false,
  ) => {
    const m = part(
      name,
      'disc' + [diameter, length],
      () => new T.CylinderGeometry(diameter / 2, diameter / 2, length, 32),
      x,
      Y,
      z,
      color,
    );
    if (!vertical) m.rotation.x = Math.PI / 2;
    return m;
  };
  if (!tower) {
    buildAlternative(recipe, root, box, disc, rgb);
    return root;
  }
  const dark = '#101114',
    steel = '#535558';
  // Origin at the centre of the footprint on the support surface. Front +Z.
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      if (feet) {
        box(
          'Foot',
          side * (w / 2 - feet.insetX),
          foot / 2,
          mid + end * (D / 2 - feet.insetZ),
          feet.width,
          foot,
          feet.depth,
          frame,
        );
        continue;
      }
      const x = side * (w / 2 - e.footInset),
        z = mid + end * (D / 2 - e.footInset);
      disc('Foot', x, foot / 2, z, e.footDiameter, foot, frame, true);
      disc('Brass collar', x, foot * 0.45, z, e.footDiameter + 1, foot * 0.32, accent, true);
    }
  box('Floor', 0, foot + 2, mid, w - 8, 4, D - 2);
  box('Steel side', w / 2 - 2, y, mid, 4, H, D);
  const build = internalLayout(recipe);
  const route = build.rear + 285;
  for (const [a, b] of [
    [rear + 10, route - 10],
    [route + 10, front - 10],
  ]) {
    box('Motherboard tray', w / 2 - 33, y, (a + b) / 2, 4, H - 6, b - a, frame);
  }
  const { floor, board, gpuLength } = build;
  const port = build.rear + gpuLength - 69,
    coverX = -w / 2 + 9;
  box('PSU shroud', coverX, floor - e.shroudHeight / 2, mid - 26, 2, e.shroudHeight - 2, D - 76, paint);
  for (const [a, b] of [
    [rear + 12, port - 20],
    [port + 20, front - 64],
  ])
    box('Shroud lid', 0, floor - 1, (a + b) / 2, w - 16, 2, b - a, paint);
  const hole = board - 102;
  for (const [a, b] of [
    [coverX - 1, hole - 12],
    [hole + 12, -coverX + 1],
  ])
    box('Cable pass-through', (a + b) / 2, floor - 1, port, b - a, 2, 40, paint);
  for (let i = 0; i < 18; i++)
    box('Shroud vent', coverX - 1.2, floor - 39, rear + 36 + i * 6, 0.6, 42, 3, dark);
  box('Shroud trim', coverX - 1.3, floor - 8, mid - 26, 0.8, 1.5, D - 82, accent);
  addHardware(root, recipe, rgb);
  box('Side strip', -w / 2 + 2, y, front - e.sideStrip / 2, 4, H, e.sideStrip, paint);
  const { depth: glassD, center, height, vertical, horizontal } = sidePanel(recipe);
  const X = -w / 2;
  if (base) {
    const Y = foot + base.height / 2,
      Z = rear + glassD / 2;
    box('Lower side panel', X + 2.2, Y, Z, 3.6, base.height, glassD, paint);
    if (base.vent) {
      const vent = grillePlane('PSU intake', glassD - 6, base.height - 6, base.vent);
      vent.rotation.y = -Math.PI / 2;
      vent.position.set(X, Y, Z);
      root.add(vent);
    }
  }
  const pane = box(
    'Tempered glass',
    X + p.glass / 2,
    center,
    rear + glassD / 2,
    p.glass,
    height,
    glassD,
    e.tint,
  );
  pane.userData.panel = true;
  pane.material = pane.material.clone();
  Object.assign(pane.material, {
    transparent: true,
    opacity: e.opacity,
    depthWrite: false,
    side: T.FrontSide,
    roughness: 0.14,
  });
  for (const sign of [-1, 1]) {
    box(
      'Glass rail',
      X + p.glass + 1,
      center + (sign * (height - horizontal)) / 2,
      rear + glassD / 2,
      2,
      horizontal,
      glassD,
      frame,
    );
    box(
      'Glass edge',
      X + p.glass + 1,
      center,
      rear + glassD / 2 + (sign * (glassD - vertical)) / 2,
      2,
      height - 2 * horizontal,
      vertical,
      frame,
    );
    box('Front stile', (sign * (w - r)) / 2, y, front - t / 2, r, H, t, frame);
    box('Front rail', 0, y + (sign * (H - r)) / 2, front - t / 2, w - 2 * r, r, t, frame);
  }
  if (grille) {
    const face = grillePlane('Front grille', w - 2 * r, H - 2 * r, grille);
    face.position.set(0, y, front - t);
    root.add(face);
  }
  if (badge) {
    const label = lettering(badge.text, badge.height);
    label.position.set(0, foot + badge.bottom, grille ? front - t / 2 : front);
    root.add(label);
  }
  box('Intake mesh', 0, y, front - t - (grille ? 1.5 : 1), w - 8, H - 6, 2, dark);
  for (let i = 0; i < n; i++) {
    const x = ((i - (n - 1) / 2) * (w - 2 * r - s)) / (n - 1);
    const wood = new T.Color(e.wood).multiplyScalar(0.85 + 0.23 * Math.sin(7 * i + 1));
    box('Walnut slat', x, y, front - t / 2 - 0.1, s, H - 2 * r, t - 0.2, '#' + wood.getHexString());
    for (let j = 0; j < 3; j++) {
      const stripe = wood.clone().multiplyScalar(j === 1 ? 1.22 : 0.68);
      box('Grain', x + s * (j - 1) * 0.29, y, front - 0.1, 0.44, H - 2 * r, 0.2, '#' + stripe.getHexString());
    }
  }
  for (let i = 0; i < p.frontFans; i++) {
    const a = p.fanDiameter,
      Y = h - e.fanTop - a * (i + 0.5),
      z = front - t - 18;
    const rim = part('Fan ring', 'rim', () => new T.TorusGeometry(a / 2 - 5, 4, 8, 48), 0, Y, z, steel);
    rim.scale.z = 2.4;
    disc('Rotor', 0, Y, z, 42, 20, frame);
    for (let j = 0; j < 9; j++) {
      const angle = (j * 2 * Math.PI) / 9;
      box(
        'Fan blade',
        Math.cos(angle) * a * 0.29,
        Y + Math.sin(angle) * a * 0.29,
        z,
        a * 0.34,
        18,
        4,
        paint,
      ).rotation.z = angle + 0.36;
    }
  }
  box('Rear', 0, y, rear + 2, w - 10, H - 4, 4);
  box('I/O shield', w / 2 - 68, h - 103, rear, 48, 156, 2, steel);
  for (let i = 0; i < 6; i++)
    for (const a of [0, 1]) box('Port', w / 2 - 78 + a * 20, h - 48 - i * 22, rear - 1, 14, 9, 2, dark);
  for (let i = 0; i < 15; i++) box('Rear exhaust', -30, h - 52 - i * 7, rear - 0.5, 104, 4, 1, frame);
  for (let i = 0; i < p.slots; i++) {
    const sy = h - 206 - i * 20.32;
    box('PCI slot', 6, sy, rear - 1, 134, 17, 2, steel);
    for (let j = 0; j < 9; j++) box('Slot vent', -49 + j * 14, sy, rear - 2, 9, 10, 1, frame);
  }
  box('PSU opening', 0, foot + 48, rear, 152, 86, 2, dark);
  for (const sign of [-1, 1])
    for (const Y of [foot + 12, h - 12])
      disc('Captive screw', sign * (w / 2 - 10), Y, (rear - d / 2) / 2, 9, d - D, steel);
  box('Roof', 0, h - 3, mid, w - 8, 5, D - 6);
  box('Roof mesh', 0, h - 0.55, rear + (D - 65) / 2, w - 24, 1, D - 82, frame);
  for (let j = 0; j < 46; j++)
    box('Roof vent', 0, h - 0.2, rear + 16 + (j * (D - 100)) / 45, w - 32, 0.4, 3, dark);
  const z = front - 36;
  disc('Power button', w / 2 - 34, h - 0.5, z, e.powerDiameter, 1, accent, true);
  let x = -w / 2 + 35;
  for (let j = 0; j < p.audio; j++, x += 15) disc('Audio', x, h - 0.5, z, 7, 1, dark, true);
  for (let j = 0; j < p.usbC; j++, x += 21) box('USB C', x, h - 0.5, z, 10, 1, 4, dark);
  for (let j = 0; j < p.usbA; j++, x += 22) box('USB A', x, h - 0.5, z, 15, 1, 6, dark);
  return root;
}

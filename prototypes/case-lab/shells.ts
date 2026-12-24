import type { Group, Mesh, MeshStandardMaterial, BufferGeometry } from 'three';
import { chamber, type Recipe } from './architecture';
import { addHardware, internalLayout } from './interior';

type Part = Mesh<BufferGeometry, MeshStandardMaterial>;
type Box = (
  label: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color?: string,
) => Part;
type Disc = (
  label: string,
  x: number,
  y: number,
  z: number,
  diameter: number,
  length: number,
  color: string,
  vertical?: boolean,
) => Part;

// Illustrative assemblies in local mm. Reject undersized envelopes rather than
// stretching the motherboard or shrinking the power supply to make it fit.
export function buildAlternative(spec: Recipe, root: Group, box: Box, disc: Disc, rgb: boolean) {
  const { published: p, estimated: e, architecture } = spec;
  const { width: w, height: h, depth: d, bodyHeight: H, bodyDepth: D, glass: g } = p;
  const { base, divider, psuX, psuY, rear } = chamber(spec);
  const { paint, frame, accent } = e;
  const black = '#101316',
    metal = '#555d64';
  const dual = architecture === 'panoramic',
    compact = architecture === 'compact-itx',
    open = architecture === 'open-frame';
  const front = d / 2,
    mid = front - D / 2,
    y = h - H / 2,
    left = -w / 2;
  const ioWidth = p.usbA * 25 + p.usbC * 20 + p.audio * 16 + 28;
  if (
    base < 12 ||
    g > 8 ||
    ioWidth > w - 40 ||
    e.powerDiameter > 24 ||
    (dual && (w < 275 || H < 420 || D < 450 || p.slots > 8 || p.fanDiameter !== 120)) ||
    (compact && (D < 315 || p.slots < 2 || p.slots > 3)) ||
    (open && (D < 352 || H < 435 || p.slots > 7))
  )
    throw Error('Unsupported chassis clearances');
  const atx = compact ? undefined : internalLayout(spec);
  root.name = architecture + ' chassis';
  for (const sign of [-1, 1]) {
    box('Foot', 0, base / 2, mid + sign * (D / 2 - 42), w - 18, base, 44, frame);
    box('Rubber pad', 0, 1, mid + sign * (D / 2 - 42), w - 16, 2, 42, black);
  }
  box('Floor', 0, base + 6, mid, w, 12, D, frame);
  const high = H - 23;
  function glass(name: string, x: number, z: number, width: number, depth: number) {
    const pane = box(name, x, y + 0.5, z, width, high, depth, e.tint);
    pane.userData.panel = true;
    pane.material = pane.material.clone();
    Object.assign(pane.material, {
      transparent: true,
      opacity: e.opacity,
      depthWrite: false,
      roughness: 0.14,
    });
  }
  if (open) {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1])
        box('Upright', side * (w / 2 - 6), y, mid + end * (D / 2 - 7), 12, H, 14, frame);
      box('Roof rail', side * (w / 2 - 6), h - 6, mid, 12, 12, D, frame);
      box('Cross rail', 0, h - 6, mid + side * (D / 2 - 7), w - 24, 12, 14, frame);
    }
    for (const z of [-120, 120]) box('Radiator support', 0, h - 3, atx!.radiatorZ + z, w - 24, 6, 12, metal);
    for (const side of [-1, 1]) box('PSU bracket', side * 78, base + 34, rear + 82, 2, 44, 156, frame);
  } else {
    box('Roof', 0, h - 5.5, mid, w, 10.6, D);
    box('Steel side', w / 2 - 2.2, y, mid, 3.6, high, D - 8);
    glass('Tempered glass', left + g / 2, mid - g / 2, g, D - g);
    for (const end of [-1, 1]) {
      box('Glass edge', left + g + 3, y, mid - g / 2 + (end * (D - g - 6)) / 2, 6, high, 6, frame);
      for (let i = 0; i < 48; i++)
        box(
          'Intake perforation',
          w / 2 - 0.2,
          base + 30 + (i * (H - 60)) / 47,
          mid + (end * D) / 4,
          0.4,
          3,
          D / 3,
          black,
        );
    }
    for (let i = 0; i < 66; i++)
      box(
        'Roof vent',
        dual ? -43 : 0,
        h - 0.2,
        rear + 23 + (i * (D - 46)) / 65,
        dual ? 165 : w - 30,
        0.4,
        3,
        black,
      );
  }
  if (dual) {
    const seam = divider + 7;
    glass('Front glass', (left + seam) / 2, front - g / 2, seam - left, g);
    box('Front fascia', (seam + w / 2) / 2, y, front - 3.5, w / 2 - seam, high, 5, paint);
    box('Light strip', seam + 1.5, y, front - 0.5, 3, high - 3, 1, rgb ? accent : metal);
    box('Power button', w / 2 - 15, h - 48, front - 0.5, e.powerDiameter, e.powerDiameter, 1, frame);
    // Interrupt the tray for the GPU loom below the ATX board and the side intake.
    box('Motherboard tray', divider, (h + base + 89) / 2, rear + 136, 4, H - 111, 264, frame);
    box('Lower tray', divider, base + 31, rear + 136, 4, 38, 264, frame);
    box('Intake rail', divider + 3, y, front - 12, 4, high, 12, frame);
    box('Intake rail', divider + 3, y, rear + 304, 4, high, 8, frame);
  } else if (compact) {
    box('Front mesh', 0, y, front - 3.25, w, high, 5.5, frame);
    for (let i = 0; i < 34; i++)
      box('Mesh vent', 0, base + 25 + (i * (H - 55)) / 33, front - 0.25, w - 26, 2.5, 0.5, black);
    // Conventional horizontal GPU under a 170 mm board, SFX unit forward.
    const x = w / 2 - 16,
      top = h - 16;
    box('Motherboard tray', x + 8, top - 85, rear + 90, 3, 170, 174, frame);
    box('Mini-ITX motherboard', x, top - 85, rear + 90, 2, 170, 170, '#26343a');
    box('CPU heatsink', x - 27, top - 74, rear + 77, 52, 94, 94, metal);
    disc('CPU fan', x - 60, top - 74, rear + 77, 90, 14, black).rotation.y = Math.PI / 2;
    for (const z of [140, 151])
      box('DDR memory', x - 17, top - 79, rear + z, 32, 134, 7, rgb ? accent : metal);
    box('Power supply', x - 34, top - 66, front - 65, 64, 125, 100, black);
    box('Graphics card', x - 61, top - 190, rear + 134, 122, 38, 260, frame);
    for (const z of [70, 195]) disc('GPU rotor', x - 61, top - 210, rear + z, 98, 4, metal, true);
  } else {
    box('Motherboard tray', atx!.tray + 2, y + 46, rear + 135, 4, H - 124, 260, frame);
  }
  const backW = open ? w - 24 : w - 2 * g;
  box('Rear', 0, y, rear + 2, backW, high, 4, frame);
  for (const sign of [-1, 1])
    for (const Y of [base + 20, h - 20])
      disc('Captive screw', sign * (w / 2 - 18), Y, (rear - d / 2) / 2, 8, d - D, metal);
  const slotX = compact ? w / 2 - 78 : atx!.board - 72;
  for (let i = 0; i < p.slots; i++) {
    const Y = (compact ? h - 197 : atx!.gpuY - 10) - i * 20.32;
    box('PCI slot', slotX, Y, rear - 0.5, 124, 16, 1, metal);
    for (let j = -5; j <= 5; j++) box('Slot vent', slotX + 10 * j, Y, rear - 0.8, 7, 10, 0.6, black);
  }
  if (!compact) {
    const { board, top, fanX } = atx!;
    box('I/O shield', board - 18, top - 78, rear - 0.5, 36, 146, 1, metal);
    for (let i = 0; i < 6; i++)
      for (const a of [-1, 1])
        box('Port', board - 18 + a * 8, top - 22 - 21 * i, rear - 0.8, 12, 8, 0.6, black);
    for (let i = -8; i <= 8; i++) box('Rear exhaust', fanX, top - 90 + i * 6, rear - 0.5, 105, 3, 1, black);
    const px = dual ? psuX : 0,
      py = dual ? psuY : base + 55;
    box('PSU opening', px, py, rear - 0.5, dual ? 86 : 150, dual ? 150 : 86, 1, black);
    for (let i = -4; i <= 4; i++) box('PSU vent', px, py + i * 7, rear - 0.8, 68, 2, 0.6, metal);
    if (dual) box('AC inlet', px, py - 54, rear - 1, 28, 20, 2, metal);
    addHardware(root, spec, rgb);
  }
  const ioX = dual ? left + 12 + ioWidth / 2 : 0;
  box('I/O module', ioX, base / 2, front - 9.5, ioWidth, base - 1, 17, paint);
  let x = ioX - ioWidth / 2 + 23;
  for (let i = 0; i < p.usbA; i++, x += 25) box('USB A', x, base / 2, front - 0.5, 14, 6, 1, black);
  for (let i = 0; i < p.usbC; i++, x += 20) box('USB C', x, base / 2, front - 0.5, 10, 4, 1, black);
  for (let i = 0; i < p.audio; i++, x += 16) disc('Audio', x, base / 2, front - 0.5, 6, 1, black);
}

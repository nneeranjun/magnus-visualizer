import { useMemo } from 'react';
import { Path, Shape } from 'three';
import { Disc, Shell } from './DeviceParts';
import { mm } from './geometry';
import type { SlideEdge } from './slideEdge';
import { slideMacs } from './slideMac';

// https://dockedbydesign.com/products/slideedge-magnet-pro-macbook
// DockedByDesign specifies six magnets on two faces and two USB-C ports.
// Rail length and lip profile are scaled from the loaded product photo.
// Hidden details (vent slots, return, magnet layout) are estimates informed
// by the SlideEdge family underside gallery, not published dimensions.
type Props = {
  dock: SlideEdge; width: number; depth: number; thickness: number; color: string; gap: number;
};

const steel = '#92979d';
const liner = '#131419';

// Profiles drawn in millimetres from the rear bottom corner of the MacBook.
// Each is inset by the bevel thickness at the ends of the extrusion.
export function Printed({ shape, length, color, roughness }: {
  shape: Shape; length: number; color: string; roughness: number;
}) {
  const settings = useMemo(() => ({
    depth: length - 1.2, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 3, curveSegments: 8,
  }), [length]);
  return <mesh castShadow receiveShadow position-z={0.6}>
    <extrudeGeometry args={[shape, settings]} />
    <meshStandardMaterial color={color} roughness={roughness} />
  </mesh>;
}

function retainingLip(end: number) {
  const s = new Shape();
  s.moveTo(-14, 85);
  s.lineTo(36, 85);
  s.quadraticCurveTo(41, 85, 41, 80);
  s.lineTo(41, 23);
  s.quadraticCurveTo(41, 16, 48, 16);
  s.lineTo(end - 6, 16);
  s.quadraticCurveTo(end, 16, end, 10);
  s.lineTo(end, -5.5);
  s.lineTo(-7, -5.5);
  s.quadraticCurveTo(-14, -5.5, -14, 1.5);
  s.closePath();
  return s;
}

// Outer rail wall sits at x = face. The horizontal return hooks around
// the beam underside. Leave 1 mm on both surfaces for the magnet faces.
function innerJaw(half: number, gap: number) {
  const s = new Shape();
  const face = -half - gap;
  s.moveTo(-half - 0.5, -5.5);
  s.lineTo(face + 6, -5.5);
  s.quadraticCurveTo(face + 1.5, -5.5, face + 1.5, -1);
  s.lineTo(face + 1.5, 34);
  s.quadraticCurveTo(face + 1.5, 42, face - 8, 42);
  s.lineTo(face - 34, 42);
  s.quadraticCurveTo(face - 37.5, 42, face - 37.5, 45.5);
  s.lineTo(face - 37.5, 50.5);
  s.lineTo(face + 1.5, 50.5);
  s.lineTo(face + 1.5, 79);
  s.quadraticCurveTo(face + 1.5, 80.5, face + 4, 80.5);
  s.lineTo(-half - 0.5, 80.5);
  s.closePath();
  return s;
}

function Magnets({ end }: { end: number }) {
  return <group name="SlideEdge two-axis magnetic grip">
    {[0.13, 0.5, 0.87].map(t => <group key={t} position-z={t * (end + 14) - 14}>
      <Disc axis="x" at={[0.55, 66.5, 0]} r={10} h={1.1} color={steel} metal={0.78} />
      <Disc axis="y" at={[-18, 51.45, 0]} r={10} h={1.1} color={steel} metal={0.78} />
    </group>)}
  </group>;
}

export function ventedFloor(end: number, half: number) {
  const s = new Shape();
  s.moveTo(-8, -half);
  s.lineTo(end, -half);
  s.lineTo(end, half);
  s.lineTo(-8, half);
  s.closePath();
  // Two unequal slots visible in the underside photo.
  for (const [start, stop] of [[0.21, 0.48], [0.64, 0.86]]) {
    const a = start * end, b = stop * end;
    const slot = new Path();
    slot.moveTo(a, -2);
    slot.lineTo(b, -2);
    slot.absarc(b, 1.5, 3.5, -Math.PI / 2, Math.PI / 2, false);
    slot.lineTo(a, 5);
    slot.absarc(a, 1.5, 3.5, Math.PI / 2, 3 * Math.PI / 2, false);
    s.holes.push(slot);
  }
  return s;
}

export function UsbSocket({ x, y }: { x: number; y: number }) {
  return <group position={[x, y, -15]} name="USB-C pass-through">
    <Shell at={[0, 0, -2]} size={[8, 13.5, 5]} color={liner} r={2} />
    <Shell at={[0, 0, -4.5]} size={[3.8, 9.5, 1]} color={steel} r={0.5} metal={0.78} />
    <Shell at={[0, 0, -4.9]} size={[3.1, 8.7, 0.7]} color="#080a0d" r={0.35} />
    <Shell at={[0, 0, -5.25]} size={[0.8, 6.9, 0.4]} color="#41434a" r={0.2} />
    <Shell at={[0, 0, 17.25]} size={[2.6, 8, 5.5]} color={steel} metal={0.74} r={0.35} />
  </group>;
}

export function SlideEdgeHardware({ dock, width, depth, thickness, color, gap }: Props) {
  const { ports, portX } = slideMacs[dock.model];
  const half = thickness / 2;
  const end = (width + 14) * 0.7 - 14;
  const lip = useMemo(() => retainingLip(end), [end]);
  const floor = useMemo(() => ventedFloor(end, half + 1), [end, half]);
  const jaw = useMemo(() => innerJaw(half, gap), [half, gap]);
  const finish = { color, roughness: 0.83 };

  return <group scale={mm(1)} name="SlideEdge Magnet Pro">
    <group position={[0, -depth / 2, -width / 2]}>
      <group position-x={half + 8} rotation-y={-Math.PI / 2}>
        <Printed shape={lip} length={7.5} {...finish} />
      </group>
      <group rotation-y={-Math.PI / 2}>
        <group rotation-x={Math.PI / 2}>
          <Printed shape={floor} length={5.95} {...finish} />
        </group>
      </group>
      <Shell at={[0, 41, -7.5]} size={[thickness + 1.5, 88, 14.5]} color={color} r={2} metal={0} />
      {ports.map(y => <UsbSocket key={y} x={dock.side === 'left' ? -portX : portX} y={y} />)}
      <group position-z={-14}>
        <Printed shape={jaw} length={end + 14} {...finish} />
      </group>
      <group position-x={-half - gap}>
        <Magnets end={end} />
      </group>
    </group>
  </group>;
}

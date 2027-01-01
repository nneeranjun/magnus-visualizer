import { useMemo } from 'react';
import { Path, Shape } from 'three';
import { Disc, Shell } from './DeviceParts';
import { mm } from './geometry';
import { Printed, UsbSocket, ventedFloor } from './SlideEdgeHardware';
import { slideMacs, type SlideMacId } from './slideMac';

// https://dockedbydesign.com/products/slidebase-solo-pro-macbook
// Scale estimates from Solo Front (the plate spans ~69% of the Pro 14)
// and Solo render (tall back, two stops, slotted seat and radiused gussets).
// Coordinates start at the hinge on the USB-C end. The base is offset
// toward that end rather than centered below the computer.
const charcoal = { color: '#1b1b1b', roughness: 0.86 };

function plateProfile(underside = false) {
  const s = new Shape();
  s.moveTo(-11, -54.5);
  s.lineTo(185, -54.5);
  s.quadraticCurveTo(194.5, -54.5, 194.5, -45);
  s.lineTo(194.5, 45);
  s.quadraticCurveTo(194.5, 54.5, 185, 54.5);
  s.lineTo(-11, 54.5);
  s.quadraticCurveTo(-20.5, 54.5, -20.5, 45);
  s.lineTo(-20.5, -45);
  s.quadraticCurveTo(-20.5, -54.5, -11, -54.5);
  s.closePath();
  if (!underside) return s;
  const recess = new Path();
  recess.absarc(87, 0, 36, 0, Math.PI * 2, true);
  s.holes.push(recess);
  return s;
}

function ringProfile() {
  const s = new Shape();
  s.absarc(0, 0, 35.4, 0, Math.PI * 2, false);
  const hole = new Path();
  hole.absarc(0, 0, 27.5, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

function SwivelPlate() {
  const ring = useMemo(ringProfile, []);
  const plate = useMemo(() => plateProfile(), []);
  const underside = useMemo(() => plateProfile(true), []);
  return <group name="Solo swivel plate">
    <group position-y={-6} rotation-x={Math.PI / 2}>
      <Printed shape={plate} length={11} {...charcoal} />
      <group position-z={10.9}>
        <Printed shape={underside} length={1.7} {...charcoal} />
      </group>
    </group>
    <Disc at={[87, -17.72, 0]} r={27.5} h={1.65} color={charcoal.color} metal={0} />
    {/* Recessed steel ring above the adhesive-backed desk magnet. */}
    <group position={[87, -16.9, 0]} rotation-x={Math.PI / 2}>
      <mesh>
        <extrudeGeometry args={[ring, { depth: 1.2, bevelEnabled: false, curveSegments: 40 }]} />
        <meshStandardMaterial color="#696a6e" metalness={0.65} />
      </mesh>
      <mesh position-z={1.2}>
        <extrudeGeometry args={[ring, { depth: 0.9, bevelEnabled: false, curveSegments: 40 }]} />
        <meshStandardMaterial color="#262729" roughness={0.7} />
      </mesh>
    </group>
  </group>;
}

function wall(front: boolean) {
  const s = new Shape();
  s.moveTo(-18, -6);
  s.lineTo(-18, 84.5);
  if (front) {
    s.lineTo(34, 84.5);
    s.quadraticCurveTo(42, 84.5, 42, 76.5);
    s.lineTo(42, 22);
    s.quadraticCurveTo(42, 14, 50, 14);
  }
  const height = front ? 14 : 84.5;
  s.lineTo(183, height);
  s.quadraticCurveTo(191, height, 191, height - 8);
  s.lineTo(191, -6);
  s.closePath();
  return s;
}

function footFillet() {
  const s = new Shape();
  s.moveTo(0, -6);
  s.lineTo(0, -1);
  s.quadraticCurveTo(0, -6, 5, -6);
  s.closePath();
  return s;
}

export function SlideBaseHardware({ model }: { model: SlideMacId }) {
  const { width, depth, thickness, ports, portX } = slideMacs[model];
  const half = thickness / 2;
  const front = useMemo(() => wall(true), []);
  const back = useMemo(() => wall(false), []);
  const fillet = useMemo(footFillet, []);
  const seat = useMemo(() => ventedFloor(191, half + 2.5), [half]);
  return <group name="SlideBase Solo Pro" scale={mm(1)}>
    <group position={[0, -depth / 2, -width / 2]}>
      <group rotation-y={-Math.PI / 2}>
        <SwivelPlate />
        <group position-z={-half - 7}>
          <Printed shape={front} length={6.5} {...charcoal} />
        </group>
        <group position-z={half + 2.5}>
          <Printed shape={back} length={4.5} {...charcoal} />
        </group>
        <group rotation-x={Math.PI / 2}>
          <Printed shape={seat} length={6} {...charcoal} />
        </group>
        <Disc at={[180, 73, half + 1.5]} r={8.5} h={2.4} axis="z" color={charcoal.color} metal={0} />
        <Shell at={[15, 61, half + 1.5]} size={[34, 48, 2.5]} r={1.25} color={charcoal.color} metal={0} />
      </group>
      {[-1, 1].map(side =>
        <group key={side} position={[side * (half + 6.6), 0, -17.8]} scale-x={side}>
          <Printed shape={fillet} length={208.6} {...charcoal} />
        </group>)}
      <Shell at={[0, 39.4, -9.3]} size={[thickness + 8, 90.7, 17.8]} r={1.8} color={charcoal.color} metal={0} />
      {ports.map(y => <UsbSocket key={y} x={portX} y={y} />)}
    </group>
  </group>;
}

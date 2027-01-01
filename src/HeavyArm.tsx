import { useEffect, useMemo } from 'react';
import { CanvasTexture, ExtrudeGeometry, Shape, SRGBColorSpace } from 'three';
import { heavyHardware as h, mountSpecs, plateBack } from './monitors';
import { mm } from './geometry';
import type { Point } from './setup';

// Local coordinates in mm. Profiles follow parts A, B, D and E and stage D of
// https://assets.secretlab.co/assets/secretlab-magnus-monitor-arm-heavy-duty-edition-assembly-guide-en.pdf#page=2
// The chamfers, grip sweep, hardware and finish are visual estimates.
const graphite = '#36383d';
const edge = '#414348';
const inset = '#101115';
const red = '#cd232c';

function Block({ at, size, color = graphite }: { at: Point; size: Point; color?: string }) {
  return <mesh position={at} castShadow receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.48} metalness={0.42} />
  </mesh>;
}

function Fastener({ at, radius = 3.5 }: { at: Point; radius?: number }) {
  return <group position={at} rotation-x={-Math.PI / 2}>
    <mesh><cylinderGeometry args={[radius, radius + 0.6, 1.4, 24]} />
      <meshStandardMaterial color="#626469" metalness={0.72} roughness={0.34} /></mesh>
    <mesh position-y={0.75}><cylinderGeometry args={[radius * 0.56, radius * 0.56, 0.25, 6]} />
      <meshStandardMaterial color={inset} /></mesh>
  </group>;
}

function gripGeometry() {
  const outer = h.railX + h.railWidth / 2 - 1;
  const inner = h.railX - h.railWidth / 2 + 1;
  const top = h.tipY - 1;
  const under = h.tipY - h.gripHeight + 1;
  const shape = new Shape();
  shape.moveTo(-outer, h.socketY);
  shape.lineTo(-outer, h.bendY);
  shape.lineTo(-outer, top - 3);
  shape.quadraticCurveTo(-outer, top, -outer + 3, top);
  shape.lineTo(outer - 3, top);
  shape.quadraticCurveTo(outer, top, outer, top - 3);
  shape.lineTo(outer, h.bendY);
  shape.lineTo(outer, h.socketY);
  shape.lineTo(inner, h.socketY);
  shape.lineTo(inner, h.bendY);
  shape.lineTo(inner, under - 10);
  shape.quadraticCurveTo(inner, under, inner - 10, under);
  shape.lineTo(-inner + 10, under);
  shape.quadraticCurveTo(-inner, under, -inner, under - 10);
  shape.lineTo(-inner, h.bendY);
  shape.lineTo(-inner, h.socketY);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: h.depth - 2, bevelThickness: 1, bevelSize: 1, bevelSegments: 3 });
  // Split the long vertical rails at the bend so the hand clearance is real
  // in the mesh, including when looking along the edge of the display.
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const bend = Math.max(0, (positions.getY(i) - h.bendY) / (h.tipY - h.bendY));
    positions.setZ(i, positions.getZ(i) + 6 - bend * h.setback);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function HeavyHandles() {
  const grip = useMemo(gripGeometry, []);
  useEffect(() => () => grip.dispose(), [grip]);
  return <group name="heavy-duty-removable-handles" scale={mm(1)}>
    {[-1, 1].map(sign => <group key={sign}>
      <Block at={[sign * h.railX, 0, 14]} size={[h.railWidth, 2 * h.socketY, h.depth]} color={edge} />
      <Block at={[sign * 59, 0, 19]} size={[8, 68, 8]} />
      {[-1, 1].map(end => <group key={end}>
        <Fastener at={[sign * h.railX, end * 24, 4.6]} radius={4.1} />
        <Block at={[sign * h.railX, end * h.socketY, 14]} size={[h.railWidth + 0.3, 1.5, h.depth + 0.3]} color={inset} />
      </group>)}
      <group name={sign > 0 ? 'upper-grip' : 'lower-grip'} rotation-z={sign > 0 ? 0 : Math.PI}>
        <mesh geometry={grip} castShadow receiveShadow>
          <meshStandardMaterial color={graphite} metalness={0.38} roughness={0.45} />
        </mesh>
      </group>
    </group>)}
    {[-1, 1].map(side => <group key={side}>
      <Block at={[side * 23, -51, 19]} size={[21, 11, 9]} color={edge} />
      <Block at={[side * 23, -49, 13.8]} size={[15, 3, 1.6]} color={inset} />
      <Block at={[side * 59, 0, 12]} size={[8, 71, 7]} color={graphite} />
    </group>)}
    <Block at={[0, 49, 17]} size={[27, 18, 12]} color={inset} />
    <Block at={[0, 55, 13]} size={[13, 17, 10]} color={edge} />
    {[-1, 1].map(side => <Fastener key={side} at={[side * 29, 47, plateBack - 1]} />)}
  </group>;
}

// Printed markings from the side elevation of part A. Generate the small
// stencil locally so the model has no external image dependencies.
function HousingMarkings({ seam }: { seam: number }) {
  const stencil = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#96989c';
    ctx.beginPath();
    ctx.moveTo(6, 10);
    ctx.lineTo(82, 10);
    ctx.lineTo(44, 85);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(394, 17, 114, 62);
    ctx.font = 'bold 60px sans-serif';
    ctx.fillText('MAGNUS', 96, 69, 279);
    ctx.fillStyle = '#222428';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('HD', 410, 67);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, []);
  useEffect(() => () => stencil.dispose(), [stencil]);
  return <group name="arm-identification">
    {[-1, 1].map(side => <mesh key={side} position={[seam + 20, -18, side * 24.65]}
      rotation-y={side > 0 ? 0 : Math.PI}>
      <planeGeometry args={[49, 9.2]} />
      <meshStandardMaterial map={stencil} transparent depthWrite={false} />
    </mesh>)}
  </group>;
}

export function HeavyHousing({ length, upper, color }: { length: number; upper: boolean; color: string }) {
  // In the profile plane X follows the link and Y points toward its top.
  const profile = useMemo(() => {
    const shape = new Shape();
    const slope = 26 * mountSpecs.heavy.lowerRise / mountSpecs.heavy.lowerRun;
    if (upper) {
      shape.moveTo(-26, 26);
      shape.lineTo(length - 31, 26);
      shape.lineTo(length - 73, -26);
      shape.lineTo(16, -26);
    } else {
      shape.moveTo(slope, 26);
      shape.lineTo(length + slope, 26);
      shape.lineTo(length - slope, -26);
      shape.lineTo(-slope, -26);
    }
    shape.closePath();
    return shape;
  }, [length, upper]);
  const seam = length * (upper ? 0.39 : 0.61);
  return <group name={upper ? 'spring-housing' : 'fixed-housing'} scale={mm(1)}
    rotation={[-Math.PI / 2, 0, Math.PI / 2, 'ZXY']}>
    <mesh position-z={-23.5} castShadow receiveShadow>
      <extrudeGeometry args={[profile, { depth: 47, bevelThickness: 1, bevelSize: 1, bevelSegments: 2 }]} />
      <meshStandardMaterial color={color} metalness={0.38} roughness={0.46} />
    </mesh>
    <Block at={[seam + 22, 27.2, 0]} size={[4, 0.6, 49]} color={red} />
    {[-1, 1].map(side => <group key={side}>
      <group rotation-z={-Math.atan(0.8125)} position={[seam, 0, side * 24.6]}>
        <Block at={[0, 0, 0]} size={[5, 68, 0.4]} color={inset} />
        <Block at={[0, 0, side * 0.25]} size={[2.6, 68, 0.3]} color={red} />
      </group>
      {upper && <group rotation-y={side > 0 ? Math.PI : 0}>
        {[23, length - 69].map(x => <Fastener key={x} at={[-side * x, 16, -25]} radius={3} />)}
      </group>}
    </group>)}
    <Block at={[length / 2 - (upper ? 30 : 16), -28.4, 0]} size={[length - (upper ? 116 : 58), 3.2, 37]} color={inset} />
    {upper && <>
      <HousingMarkings seam={seam} />
      <group name="spring-tension-adjuster" rotation-x={Math.PI / 2}>
        <Fastener at={[-10, 0, -27.6]} radius={6.5} />
      </group>
      <Block at={[length - 46, -3, 0]} size={[73, 32, 36]} color={inset} />
      <Block at={[49, 27.4, 0]} size={[32, 1, 7]} color={inset} />
      <Block at={[49, 28, 0]} size={[2, 0.4, 5]} color="#c8c9c9" />
      {[-1, 1].map(side => <Block key={side} at={[49 + side * 22, 27.4, 0]} size={[1, 1, 5]} color={edge} />)}
      <Block at={[71, 27.4, 0]} size={[5, 1, 1]} color={edge} />
    </>}
  </group>;
}

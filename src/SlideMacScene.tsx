import { useMemo } from 'react';
import { Shape } from 'three';
import { Disc, Mark, Shell } from './DeviceParts';
import { mm } from './geometry';
import { slideMacs, type SlideMacId } from './slideMac';

// Estimated bevels, finishes and detailing from the two views of the closed
// computer at https://dockedbydesign.com/products/slidebase-solo-pro-macbook
// and https://dockedbydesign.com/products/slideedge-magnet-pro-macbook
const aluminum = '#bfc3ca';
const recess = '#14151a';
const edge = '#858991';

// Use a separate plan radius so the corners can be much rounder than the
// thin rolled edges of the aluminium shell.
function Panel({ width, depth, start, end, bevel, color }: {
  width: number; depth: number; start: number; end: number; bevel: number; color: string;
}) {
  const args = useMemo(() => {
    const w = width / 2 - bevel, d = depth / 2 - bevel, r = 10 - bevel;
    const outline = new Shape();
    outline.moveTo(-w + r, -d);
    outline.lineTo(w - r, -d);
    outline.quadraticCurveTo(w, -d, w, -d + r);
    outline.lineTo(w, d - r);
    outline.quadraticCurveTo(w, d, w - r, d);
    outline.lineTo(-w + r, d);
    outline.quadraticCurveTo(-w, d, -w, d - r);
    outline.lineTo(-w, -d + r);
    outline.quadraticCurveTo(-w, -d, -w + r, -d);
    return [outline, {
      depth: end - start - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 4, curveSegments: 10,
    }] as const;
  }, [width, depth, start, end, bevel]);
  return <mesh position-x={start + bevel} rotation-y={Math.PI / 2} castShadow receiveShadow>
    <extrudeGeometry args={[...args]} />
    <meshStandardMaterial color={color} metalness={0.52} roughness={0.35} />
  </mesh>;
}

// Draw the reflective lid inlay as geometry so it also appears in model exports.
function LidInlay({ x }: { x: number }) {
  const shapes = useMemo(() => {
    const fruit = new Shape();
    fruit.moveTo(0, 9);
    fruit.bezierCurveTo(-14, 16, -19, 1, -10, -12);
    fruit.bezierCurveTo(-5, -20, -4, -14, 0, -14.5);
    fruit.bezierCurveTo(5, -14.5, 7, -21, 14, -6);
    fruit.bezierCurveTo(8, -3, 8, 4, 13, 7);
    fruit.bezierCurveTo(8, 14, 3, 9.5, 0, 9);
    const leaf = new Shape();
    leaf.moveTo(-0.6, 11);
    leaf.bezierCurveTo(-0.4, 15.5, 3.3, 19, 7, 19.5);
    leaf.bezierCurveTo(7, 15, 3.3, 11, -0.6, 11);
    return [fruit, leaf];
  }, []);
  return <mesh position-x={x} rotation-y={Math.PI / 2}>
    <shapeGeometry args={[shapes]} />
    <meshStandardMaterial color="#27292f" metalness={0.8} roughness={0.13} />
  </mesh>;
}

function USB({ y }: { y: number }) {
  return <group position-y={y}>
    <Shell at={[0, 0, 0]} size={[3.7, 9.5, 0.45]} r={0.2} color={edge} />
    <Shell at={[0, 0, 0.18]} size={[3, 8.9, 0.42]} color={recess} />
    <Shell at={[0, 0, 0.35]} size={[0.7, 6.4, 0.21]} color="#66676b" />
  </group>;
}

export function SlideMac({ model, side }: { model: SlideMacId; side: 'left' | 'right' }) {
  const { width, depth, thickness, ports, portX, name } = slideMacs[model];
  const pro = model === 'pro14' || model === 'pro16';
  const magsafe = model !== 'neo' && model !== 'pro13';
  const w = width / 2, d = depth / 2, t = thickness / 2;
  const lid = t - (thickness > 14 ? 4.2 : 3.4);
  const bottom = -t + 1.1;
  // Undo the mount's X reflection for the computer. Hinge down, USB pair
  // towards the back. The left mount shows the feet, the right shows the lid.
  return <group name={name} scale={mm(1)}>
    <group scale-x={side === 'left' ? -1 : 1}>
      <Panel width={width} depth={depth} start={bottom} end={lid - 0.55} bevel={2} color={aluminum} />
      <Panel width={width - 1} depth={depth - 1} start={lid - 0.55} end={lid} bevel={0.1} color={recess} />
      <Panel width={width} depth={depth} start={lid} end={t} bevel={1.4} color={aluminum} />
      <LidInlay x={t + 0.02} />
      <Shell at={[lid - 0.1, -d + 0.65, 0]} size={[3, 1.3, width - 64]} color={recess} />
      <Shell at={[lid - 0.85, d - 0.45, 0]} size={[1.7, 0.9, 49]} color={edge} />

      {[-1, 1].map(sign => <group key={sign} scale-y={sign}>
        {[-1, 1].map(end => <group key={end} position={[0, d - 20, (w - 20) * end]}>
          <Disc at={[bottom - 0.2, 0, 0]} axis="x" h={0.4} r={11} color={edge} />
          <Disc at={[bottom - 0.72, 0, 0]} axis="x" h={0.76} r={10.4} color="#28282b" />
        </group>)}
        {[-w + 10, -w * 0.33, w * 0.33, w - 10].map(z =>
          <Disc key={z} at={[bottom - 0.06, d - 9, z]} axis="x" h={0.14} r={1.35} color="#61646a" />)}
      </group>)}
      {pro && <group position-x={bottom - 0.03} rotation={[0, -Math.PI / 2, Math.PI]}>
        <Mark at={[0, 0, 0]} text="MacBook Pro" w={61} h={9} color="#66686c" />
      </group>}

      <group position={[portX, -d, -w + 0.1]} rotation-y={Math.PI}>
        {ports.map(y => <USB key={y} y={y} />)}
        {magsafe && <Shell at={[0, ports[0] - 19, 0]} size={[3.8, 14, 0.6]} color={recess} />}
        {(pro || model === 'neo') && <Disc at={[0, ports[1] + 14, 0]} axis="z" r={1.9} h={0.5} color={recess} />}
      </group>
      <group position={[portX, -d, w - 0.1]}>
        {pro ? <>
          <Shell at={[0, 25, 0]} size={[4.6, 14.7, 0.6]} color={recess} />
          <USB y={43} />
          <Shell at={[0, 67, 0]} size={[2.5, 26, 0.6]} color={recess} />
        </> : model !== 'neo' && <Disc at={[0, 28, 0]} axis="z" r={1.9} h={0.5} color={recess} />}
      </group>
      {pro && [-1, 1].map(sign =>
        <Shell key={sign} at={[bottom + 1.3, 26, sign * (w - 0.25)]}
          size={[2.5, depth - 118, 0.72]} color={recess} />)}
    </group>
  </group>;
}

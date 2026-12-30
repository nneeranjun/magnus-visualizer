import { useEffect, useMemo } from 'react';
import { BoxGeometry, CanvasTexture, SRGBColorSpace } from 'three';
import { getDesk, type DeskId } from './catalog';
import { deskGeometry, mm } from './geometry';
import { magpadPreview } from './magpad';
import { desktopBounds, desktopFootprint, type PcMount } from './pcMount';

interface Props {
  deskId: DeskId;
  mount: PcMount;
  surface: number;
  hasMat: boolean;
  target: [number, number];
  valid: boolean;
}

// Keep the drag cue outside the exported workstation. The badge also conveys
// fit without relying on the difference between red and green.
export function PcPlacementCue({ deskId, mount, surface, hasMat, target: [x, z], valid }: Props) {
  const { width, depth } = desktopFootprint(mount);
  const { height } = mount;
  const color = valid ? '#45efac' : '#ff6273';
  const box = useMemo(() => new BoxGeometry(mm(width), mm(height), mm(depth)), [width, height, depth]);
  const badge = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#101823';
    ctx.beginPath();
    ctx.roundRect(2, 2, 252, 76, 38);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = '600 36px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(valid ? '✓  Fits' : '×  Blocked', 128, 53);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [color, valid]);
  useEffect(() => () => box.dispose(), [box]);
  useEffect(() => () => badge.dispose(), [badge]);
  const y = surface + (hasMat ? magpadPreview.thickness : 0) + height / 2;
  const bounds = desktopBounds(deskId, mount);
  const desk = getDesk(deskId);
  const { split, front } = deskGeometry(deskId, 0);
  return <>
    {valid && <group position-y={mm(y - height / 2 + 2)}>
      {x === bounds.left && <EdgeGuide x={-desk.width / 2} z={(front + split) / 2} length={desk.fixedDepth} vertical />}
      {x === bounds.right && <EdgeGuide x={desk.width / 2} z={(front + split) / 2} length={desk.fixedDepth} vertical />}
      {z === bounds.rear && <EdgeGuide x={0} z={split} length={desk.width} />}
      {z === bounds.front && <EdgeGuide x={0} z={front} length={desk.width} />}
    </group>}
    <group position={[mm(x), mm(y), mm(z)]}>
      <mesh geometry={box} raycast={() => null} renderOrder={20}>
        <meshBasicMaterial color={color} transparent opacity={valid ? 0.19 : 0.32}
          depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <lineSegments raycast={() => null} renderOrder={21}>
        <edgesGeometry args={[box]} />
        <lineBasicMaterial color={color} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </lineSegments>
      <sprite raycast={() => null} renderOrder={22} scale={[0.24, 0.075, 1]}>
        <spriteMaterial map={badge} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  </>;
}

function EdgeGuide({ x, z, length, vertical }: { x: number; z: number; length: number; vertical?: boolean }) {
  return <group position={[mm(x), 0, mm(z)]} rotation-y={vertical ? Math.PI / 2 : 0}>
    {[10, 5].map((weight, layer) => <mesh key={weight} renderOrder={23 + layer} raycast={() => null}>
      <boxGeometry args={[mm(length), mm(weight), mm(weight)]} />
      <meshBasicMaterial color={layer ? '#65d6ff' : '#14345c'} transparent
        depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>)}
    {[-1, 1].map(side => <mesh key={side} position-x={mm(side * length / 2)} renderOrder={25} raycast={() => null}>
      <boxGeometry args={[mm(9), mm(9), mm(42)]} />
      <meshBasicMaterial color="#65d6ff" transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>)}
  </group>;
}

import { Disc, Mark, Shell, silver, pale, graphite } from '../parts/Primitives';
import { Jack } from '../parts/Connectors';
import { Button, Dial } from '../parts/Controls';
import { interfaces, interfaceGeometry, dialProjection, usbProjection, type InterfaceModel } from '../interfaces';

function Meter() {
  return (
    <group position={[17.5, 0, 0.45]}>
      <Shell at={[0, 0, 0]} size={[37, 31, 0.7]} color="#050609" />
      <Mark at={[-9, -13, 0.51]} text="IN" w={12} h={3} />
      <Mark at={[9, -13, 0.51]} text="OUT" w={12} h={3} />
      {[-13, -5, 5, 13].map((x, i) => (
        <group key={x} position-x={x}>
          <Shell at={[0, 2, 0.48]} size={[6.5, 22, 0.2]} color="#293528" />
          <mesh position={[0, -9 + [13, 18, 15, 14][i] / 2, 0.63]}>
            <planeGeometry args={[6.3, [13, 18, 15, 14][i]]} />
            <meshBasicMaterial color="#81e934" toneMapped={false} />
          </mesh>
          <mesh position={[0, -10, 0.65]}>
            <planeGeometry args={[6.3, 1.6]} />
            <meshBasicMaterial color="#21a3db" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
function MotuFront() {
  return (
    <>
      {[-76, -34].map((x, i) => (
        <group key={x}>
          <Jack x={x} y={0} xlr />
          <Dial x={x + 19} y={10} r={5.4} />
          <Mark text={i ? 'IN 2R' : 'IN 1L'} at={[x, 15, 0.6]} w={14} h={3.4} />
          <Mark text="MIC / LINE / GUITAR" at={[x, -15, 0.6]} w={25} h={2.5} />
          <Button x={x + 19} y={-4} text="48V" />
          <Button x={x + 19} y={-13} text="MON" />
          <Shell at={[x + 28, 0, 0.5]} size={[0.3, 34, 0.15]} color={silver} />
        </group>
      ))}
      <Meter />
      <Dial x={55} y={-1} r={13} projection={dialProjection} />
      <Mark at={[55, 16, 0.6]} w={22} h={4} text="MOTU" />
      <Mark at={[55, -17, 0.6]} w={19} h={2.6} text="MONITOR" />
      <Dial x={82} y={10} r={5.5} />
      <Jack x={82} y={-6} />
    </>
  );
}
function ScarlettFront() {
  return (
    <>
      {[-74, -47].map((x, i) => (
        <group key={x}>
          <Jack x={x} y={-8} />
          <Dial x={x} y={10} r={5.9} halo />
          <Mark at={[x - 9, 16, 0.55]} text={String(i + 1)} w={12} h={3.5} />
        </group>
      ))}
      {['Select', '48V', 'Inst', 'Auto', 'Safe', 'Air', 'Direct'].map((label, i) => {
        const x = i === 6 ? 55 : -27 + (i % 3) * 13;
        const y = i >= 3 && i < 6 ? -9 : 7;
        return (
          <group key={label} position={[x, y, 0]}>
            <Disc at={[0, 0, 1]} r={3.2} h={2} axis="z" color={graphite} />
            <Mark at={[0, 6, 0.65]} text={label} w={13} h={2.9} />
          </group>
        );
      })}
      <Dial x={28} y={-1} r={13} projection={dialProjection} halo />
      <Mark at={[28, 16.5, 0.55]} w={22} h={3} text="Output" />
      <Dial x={74} y={10} r={5} />
      <Jack x={74} y={-8} />
      <Mark at={[55, -16.6, 0.55]} text="Scarlett 2i2" w={25} h={3.7} />
    </>
  );
}
function UsbPorts({ model }: { model: InterfaceModel }) {
  const spec = interfaces[model];
  const usbs = 'dcX' in spec ? [spec.dcX, spec.usb.x] : [spec.usb.x];
  return (
    <>
      {usbs.map((x) => (
        <group key={x} position={[x, spec.usb.y, 0]} userData={{ cableSocket: x === spec.usb.x }}>
          <Shell at={[0, 0, 0.7]} size={[10, 4, 1]} color={silver} />
          <Shell at={[0, 0, usbProjection - 0.3]} size={[8.7, 2.7, 0.6]} />
          <Mark at={[0, 5, 0.6]} text={x === spec.usb.x ? 'USB' : '5V DC'} w={12} h={3} />
        </group>
      ))}
    </>
  );
}

function MotuRear() {
  return (
    <>
      <Disc at={[-82, 9, 1]} axis="z" r={8} h={3} color={graphite} />
      <Mark at={[-82, 9, 2.6]} text="I O" w={13} h={4} />
      {[-58, -39].map((x, i) => (
        <group key={x} position={[x, -4, 0]}>
          <Mark at={[0, 12, 0.6]} w={15} h={3} text={i ? 'MIDI OUT' : 'MIDI IN'} />
          <Disc at={[0, 0, 0.7]} r={8} axis="z" h={1.4} color={graphite} />
          {[-2, -1, 0, 1, 2].map((j) => (
            <Disc
              key={j}
              at={[5 * Math.sin((j * Math.PI) / 4), -5 * Math.cos((j * Math.PI) / 4), 1.5]}
              r={0.9}
              h={0.4}
              axis="z"
            />
          ))}
        </group>
      ))}
      {[-7, 7].map((y) => (
        <group key={y}>
          <Jack x={57} y={y} />
          <Disc at={[38, y, 1]} axis="z" r={4.5} h={3} color={silver} />
          <Disc at={[38, y, 2.6]} axis="z" r={3.4} h={0.6} color={y < 0 ? '#b52735' : pale} />
          <Disc at={[38, y, 3]} axis="z" r={1.55} h={0.3} />
        </group>
      ))}
      <Mark at={[-17, 11, 0.6]} text="MOTU M2" w={26} h={4} />
    </>
  );
}

function ScarlettRear() {
  return (
    <>
      {[33, 58].map((x) => (
        <Jack key={x} x={x} y={-1} xlr />
      ))}
      {[-21, -4].map((x) => (
        <Jack key={x} x={x} y={-8} />
      ))}
      <Mark at={[45, 13, 0.6]} text="Inputs" w={24} h={3} />
      <Mark at={[-12, 1, 0.6]} text="Outputs" w={24} h={3} />
      <Shell at={[-65, 2, 0.6]} size={[7, 3, 1]} />
    </>
  );
}

// Key by catalog ID so another model cannot silently inherit the Scarlett panels.
const panels = {
  m2: { Front: MotuFront, Rear: MotuRear, color: '#24262b', logo: { text: 'MOTU', color: '#89898e', w: 48 } },
  scarlett: {
    Front: ScarlettFront,
    Rear: ScarlettRear,
    color: '#c32734',
    logo: { text: 'Focusrite', color: '#f2ced0', w: 72 },
  },
};

export default function AudioInterface({ model }: { model: InterfaceModel }) {
  const { Front, Rear, color, logo } = panels[model];
  const { width: w, height: h } = interfaces[model];
  const { feet, bodyDepth: d, bodyHeight, centerY, centerZ } = interfaceGeometry(model);
  return (
    <group position={[0, centerY, centerZ]}>
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <Disc key={a + ':' + b} at={[a * (w / 2 - 14), feet / 2 - centerY, b * (d / 2 - 13)]} r={6} h={feet} />
        )),
      )}
      <Shell at={[0, 0, 0]} size={[w, bodyHeight, d]} r={4} color={color} metal={0.45} />
      <Mark at={[0, bodyHeight / 2 + 0.01, 0]} flat {...logo} h={13} />
      <group position-z={d / 2}>
        <Shell at={[0, 0, -0.4]} size={[w - 4, h - 6, 1.5]} r={0.7} color="#101115" />
        <Front />
      </group>
      <group rotation-y={Math.PI} position-z={-d / 2}>
        <Shell at={[0, 0, -0.5]} size={[w - 6, h - 8, 1.5]} r={0.7} />
        <UsbPorts model={model} />
        <Rear />
      </group>
    </group>
  );
}

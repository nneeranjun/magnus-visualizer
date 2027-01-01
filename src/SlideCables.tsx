import { useMemo } from 'react';
import { CableTube } from './CableTube';
import { Shell } from './DeviceParts';
import { mm } from './geometry';
import type { Point, Setup } from './setup';
import { slideCableRoutes } from './slideCables';

function UsbLeadEnd({ loose = false }: { loose?: boolean }) {
  return <group scale={mm(1)}>
    {loose && <Shell at={[0, 0, -3]} size={[2.5, 8.2, 6]} color="#a8abb0" metal={0.7} r={1} />}
    <Shell at={[0, 0, 7]} size={[7, 11, 14]} color="#242529" r={1.8} />
    <mesh position-z={16} rotation-x={Math.PI / 2}>
      <cylinderGeometry args={[2.1, 3, 5, 16]} />
      <meshStandardMaterial color="#25262a" />
    </mesh>
  </group>;
}

export function SlideCables({ setup, trayOnly }: { setup: Setup; trayOnly: boolean }) {
  const routes = useMemo(() => slideCableRoutes(setup), [setup]);
  return <group name="laptop-dock-usb-c">
    {routes.map(({ port, direction, path, inside, sign }, index) =>
      <group key={index}>
        <CableTube path={trayOnly ? inside : path} radius={1.95} color="#303238" />
        {!trayOnly && <group position={port.toArray().map(mm) as Point} rotation-y={Math.atan2(direction.x, direction.z)}>
          <UsbLeadEnd />
        </group>}
        <group position={inside.at(-1)!.toArray().map(mm) as Point} rotation-y={-sign * Math.PI / 2}>
          <UsbLeadEnd loose />
        </group>
      </group>)}
  </group>;
}

import { ImportedModel } from './imports/ImportedModel';
import { createElement } from 'react';
import { menuKinds, registry, type DeviceKind, type TableDevice } from './devices';
import { deviceModels } from './devices/models';
import { mm } from './geometry';
import { devicePositions } from './tabletop';
import type { Setup } from './setup';

export default function TabletopScene({ setup }: { setup: Setup }) {
  const positions = devicePositions(setup);
  function placedDevice<K extends DeviceKind>(kind: K) {
    const device = setup[kind] as TableDevice<K> | undefined;
    const placement = positions[kind];
    if (!placement || !device) return null;
    const {
      position: [x, z],
      y,
    } = placement;
    const { groupName, finishes } = registry[kind];
    const finish = device.finish ?? (finishes && !finishes.includes(setup.finish) ? finishes[0] : setup.finish);
    const Model = deviceModels[kind];
    return (
      <group key={kind} name={groupName} position={[x, y, z]} userData={{ dragSection: kind }}>
        {device.asset && kind !== 'laptop'
          ? <ImportedModel asset={device.asset} />
          : createElement(Model, { model: device.model, finish, asset: device.asset })}
      </group>
    );
  }
  return <group scale={mm(1)}>{menuKinds.map(placedDevice)}</group>;
}

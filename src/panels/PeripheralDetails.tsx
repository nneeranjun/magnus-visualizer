import { sizeText } from '../imports/data';
import { keyboardIds, keyboards, mouseSpec } from '../desktopDevices';
import { deviceMap, menuKinds, parseDevice, registry, supportsRiser } from '../devices';
import { verticalStand } from '../devices/laptops';
import type { Setup } from '../setup';
import { canInstallDevice, devicePositions } from '../tabletop';
import { AccessoryFinish } from './AccessoryFinish';

export const peripheralLabels = {
  keyboardMouse: 'Keyboard & mouse',
  ...deviceMap((kind) => registry[kind].label),
};

export type Peripheral = keyof typeof peripheralLabels;

export function peripheralPatch(id: Peripheral, enabled: boolean): Partial<Setup> {
  if (id === 'keyboardMouse') return { keyboard: enabled ? 'q1' : undefined, mouse: enabled ? true : undefined };
  return { [id]: enabled ? { model: registry[id].defaultModel } : undefined };
}

export function PeripheralDetails({
  id,
  setup,
  change,
}: {
  id: Peripheral;
  setup: Setup;
  change: (patch: Partial<Setup>) => void;
}) {
  const label = peripheralLabels[id];
  const family = id === 'keyboardMouse' ? undefined : registry[id];
  const device = id === 'keyboardMouse' ? undefined : setup[id];
  const model = id === 'keyboardMouse' ? setup.keyboard : device?.model;
  const options = family?.models ?? keyboards;
  const available = id === 'keyboardMouse' || !!model || canInstallDevice(setup, id);
  const blocked = id !== 'keyboardMouse' && !!device && !devicePositions(setup)[id];
  const modelLabel = family ? (family.modelLabel ?? label + ' model') : 'Keyboard model';

  function choose(value: string) {
    if (id === 'keyboardMouse') {
      const keyboard = keyboardIds.find((model) => model === value);
      if (keyboard) change({ keyboard, mouse: true });
    } else if (canInstallDevice(setup, id, value)) {
      change({ [id]: parseDevice(id, { ...device, model: value, asset: undefined }) });
    }
  }

  function hint() {
    if (id === 'keyboardMouse') return 'The keyboard and ' + mouseSpec.name + ' move together.';
    if (registry[id].mount.type === 'front-magnet') return 'Drag it along the front edge of the desk.';
    if (setup.riser && supportsRiser(id)) return 'Drag it onto the riser to place it there.';
  }
  const dragHint = hint();
  return (
    <div className="accessory-detail">
      {(!available || blocked) && <p className="secondary">There isn’t enough clear space for this device.</p>}
      {model && (
        <div className="accessory-detail-options">
          <label className="monitor-field stacked-field">
            <span>{modelLabel}</span>
            <select value={device?.asset ? 'imported' : model} onChange={(event) => choose(event.target.value)}>
              {device?.asset && <option value="imported">{device.asset.name}</option>}
              {Object.entries(options).map(([key, item]) => (
                <option
                  key={key}
                  value={key}
                  disabled={id !== 'keyboardMouse' && (!!device?.asset || key !== model) && !canInstallDevice(setup, id, key)}
                >
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {device?.asset && <p className="secondary">{sizeText(device.asset)} · Local import · Estimated geometry</p>}
          {device && !device.asset && family?.finishes && family.finishes.length > 1 && (
            <label className="monitor-field">
              <span>Finish</span>
              <AccessoryFinish
                value={device.finish}
                onChange={(finish) => change({ [id]: { ...device, finish } })}
              />
            </label>
          )}
          {id === 'laptop' && setup.laptop && !setup.laptop.asset && <LaptopStandSpecs laptop={setup.laptop} />}
          {dragHint && <p className="secondary">{dragHint}</p>}
        </div>
      )}
    </div>
  );
}

function LaptopStandSpecs({ laptop }: { laptop: NonNullable<Setup['laptop']> }) {
  const spec = registry.laptop.models[laptop.model];
  return (
    <>
      <p className="secondary">
        Closed laptop {spec.width} × {spec.depth} × {spec.height} mm.{' '}
        <a href={spec.source} target="_blank" rel="noreferrer">
          Apple specifications
        </a>
      </p>
      <p className="secondary">
        {verticalStand.name} · {verticalStand.width} × {verticalStand.depth} × {verticalStand.height} mm.{' '}
        <a href={verticalStand.source} target="_blank" rel="noreferrer">
          Stand specifications
        </a>
      </p>
    </>
  );
}

export function DeviceSources({ setup }: { setup: Setup }) {
  return menuKinds.map((kind) => {
    const device = setup[kind];
    // The stand panel already lists the two separate specifications for this assembly.
    if (!device || device.asset || kind === 'laptop') return null;
    const { spec, lead } = registry[kind].resolve(device.model);
    return (
      <details key={kind}>
        <summary>{spec.name}</summary>
        <p className="secondary">
          {spec.width} × {spec.depth} × {spec.height} mm (W × D × H). {spec.note}{' '}
          {lead && 'Cable routing into the tray is simulated. '}
          <a href={spec.source} target="_blank" rel="noreferrer">
            Specifications
          </a>
        </p>
      </details>
    );
  });
}

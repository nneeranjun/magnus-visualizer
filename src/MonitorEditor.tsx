import { type ReactNode } from 'react';
import type { DeskId } from './catalog';
import { acceptsLaptop } from './laptop';
import { clampKey, changeMountedDevice, changeMountSurface, changeSingleMount, fitsSize, mountSpecs, screenRig, supportsRiserMount,
  type MonitorLayout } from './monitors';
import type { Riser } from './riser';

interface Props {
  layout: MonitorLayout;
  deskId: DeskId;
  riser?: Riser;
  selected: number;
  onSelect: (index: number) => void;
  changeLayout: (layout: MonitorLayout) => boolean;
  mountOptions: ReactNode;
  onInspect: () => void;
  onFineAdjustments: () => void;
}

function SelectField({ label, children, value, onChange }: {
  label: string; children: ReactNode; value: string | number; onChange: (value: string) => void;
}) {
  return <label className="monitor-field">
    <span>{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
  </label>;
}

export default function MonitorEditor({ layout, deskId, riser, selected, onSelect, changeLayout, mountOptions,
  onInspect, onFineAdjustments }: Props) {
  const index = Math.min(selected, layout.screens.length - 1);
  const screen = layout.screens[index];
  if (!screen) return null;
  const rig = screenRig(layout, index, deskId, riser);

  const sizeLimit = (kind: typeof rig.mount) => {
    const { minSize, maxSize } = mountSpecs[kind];
    return (minSize ? minSize + '–' : 'up to ') + maxSize + '″';
  };
  const siblings = layout.screens.map((_, i) => i).filter(i => clampKey(layout, i) === rig.key);
  const other = layout.singleMount === 'single' ? 'heavy' : 'single';

  return <div className="monitor-editor">
    {siblings.length > 1 && <div className="monitor-tabs" role="group" aria-label="Screen to edit">
      {siblings.map((i, k) =>
        <button key={i} type="button" className="button" aria-pressed={i === index}
          onClick={() => onSelect(i)}>
          {layout.screens[i].laptop ? 'Laptop' : 'Screen'} {k + 1}{layout.screens[i].laptop ? '' : ' · ' + layout.screens[i].diagonal + '″'}
        </button>,
      )}
    </div>}
    <div className="monitor-columns" key={index}>
      <div className="mount-options">
        {acceptsLaptop(rig.mount) && <SelectField label="Mounted device" value={screen.laptop ? 'laptop' : 'monitor'}
          onChange={(value) => changeLayout(changeMountedDevice(layout, index, value === 'laptop'))}>
          <option value="monitor">Monitor</option><option value="laptop">Laptop Mount Attachment</option>
        </SelectField>}
        {(rig.mount === 'single' || rig.mount === 'dual') && mountOptions}
        {!screen.laptop && layout.screens.length === 1 && <SelectField label="Mount model" value={layout.singleMount}
          onChange={(value) => { changeLayout(changeSingleMount(layout, value === 'heavy' ? 'heavy' : 'single')); }}>
          <option value="single" disabled={!fitsSize(screen.diagonal, 'single')}>Single Monitor Arm</option>
          <option value="heavy" disabled={layout.mountSurface === 'riser' || !fitsSize(screen.diagonal, 'heavy')}>Heavy Duty Monitor Arm</option>
        </SelectField>}
        {!screen.laptop && layout.screens.length === 1 && !fitsSize(screen.diagonal, other) &&
          <small className="secondary">{mountSpecs[other].name.replace('MAGNUS ', '')} · {sizeLimit(other)}</small>}
        {riser && supportsRiserMount(layout) && <SelectField label="Mounting surface" value={layout.mountSurface ?? 'desk'}
          onChange={(value) => changeLayout(changeMountSurface(layout, value === 'riser' ? 'riser' : undefined))}>
          <option value="desk">Desktop</option><option value="riser">Desk riser</option>
        </SelectField>}
      </div>
      <div className="monitor-tools">
        <button type="button" className="button" onClick={onInspect}>Inspect clamps</button>
        <button type="button" className="button" onClick={onFineAdjustments}>Fine adjustments</button>
      </div>
    </div>
  </div>;
}

import { useNotice } from './useNotice';
import { type ReactNode } from 'react';
import type { DeskId } from './catalog';
import { acceptsLaptop } from './laptop';
import { changeDualMount, offersDualMount, changeMountedDevice, changeMountSurface, changeSingleMount, fitWarnings, monitorProblem, mountSpecs, screenRig, sizes, supportsRiserMount,
  sizeRatios, type MonitorLayout, type ScreenSize } from './monitors';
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
  const [error, setError] = useNotice();
  const index = Math.min(selected, layout.screens.length - 1);
  const screen = layout.screens[index];
  if (!screen) return null;
  const rig = screenRig(layout, index, deskId, riser);
  const mount = mountSpecs[rig.mount];
  const warnings = screen.laptop ? [] : fitWarnings(screen, rig.mount);
  const sizeOutsideRange = !screen.laptop && (screen.diagonal < mount.minSize || screen.diagonal > mount.maxSize);

  function selectSize(diagonal: ScreenSize) {
    const ratio = sizeRatios[diagonal];
    if (diagonal === screen.diagonal && ratio === screen.ratio) return;
    // Legacy custom dimensions would otherwise override the new size selection.
    const next = { ...screen, diagonal, ratio, width: null, height: null };
    const problem = monitorProblem(next);
    setError(problem ?? '');
    if (problem) return false;
    return changeLayout({ ...layout, screens: layout.screens.map((item, i) => i === index ? next : item) });
  }

  return <div className="monitor-editor">
    {offersDualMount(layout.preset) && <div role="group" aria-label="Monitor arms">
      <div className="section-line"><strong>Monitor arms</strong></div>
      <div className="monitor-tabs arm-options">
        {([undefined, 'separate'] as const).map(mode =>
          <button key={mode ?? 'shared'} type="button" className="button" aria-pressed={layout.dualMount === mode}
            onClick={() => { if (layout.dualMount !== mode) changeLayout(changeDualMount(layout, mode)); }}>
            <svg width="56" height="24" viewBox="0 0 56 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="3" y="2" width="23" height="13" rx="2" />
              <rect x="30" y="2" width="23" height="13" rx="2" />
              <path d={mode ? 'M14 15v7m-5 0h10M42 15v7m-5 0h10' : 'M14 15v3h28v-3M28 18v4m-5 0h10'} />
            </svg>
            <strong>{mode ? 'Two single arms' : 'Dual arm'}</strong>
            <span>{mode ? 'Separate clamps' : 'Shared clamp'}</span>
          </button>)}
      </div>
    </div>}
    {layout.screens.length > 1 && <div className="monitor-tabs" role="group" aria-label="Screen to edit">
      {layout.screens.map((item, i) =>
        <button key={i} type="button" className="button" aria-pressed={i === index}
          onClick={() => { onSelect(i); setError(''); }}>
          {item.laptop ? 'Laptop' : 'Screen'} {i + 1}{item.laptop ? '' : ' · ' + item.diagonal + ' in'}
        </button>,
      )}
    </div>}
    <div className="monitor-columns" key={index}>
      {!screen.laptop && <div className="monitor-card">
        <div className="section-line"><strong>Screen size</strong><span>{screen.diagonal}″</span></div>
        <div className="size-grid" role="group" aria-label="Screen size">
          {sizes.map(size => <button className="button" key={size} aria-pressed={size === screen.diagonal}
            onClick={() => selectSize(size)}>{size}″</button>)}
        </div>
        {sizeOutsideRange && <p className="monitor-warnings" role="status">{warnings[0]}</p>}
      </div>}
      {error && <p role="alert" className="movement-status">{error}</p>}
      {acceptsLaptop(rig.mount) && <SelectField label="Mounted device" value={screen.laptop ? 'laptop' : 'monitor'}
        onChange={(value) => changeLayout(changeMountedDevice(layout, index, value === 'laptop'))}>
        <option value="monitor">Monitor</option><option value="laptop">Laptop Mount Attachment</option>
      </SelectField>}
      {mountOptions}
      {!screen.laptop && layout.screens.length === 1 && <SelectField label="Mount model" value={layout.singleMount}
        onChange={(value) => { setError(''); changeLayout(changeSingleMount(layout, value === 'heavy' ? 'heavy' : 'single')); }}>
        <option value="single">Single Monitor Arm</option>
        <option value="heavy" disabled={layout.mountSurface === 'riser'}>Heavy Duty Monitor Arm</option>
      </SelectField>}
      {riser && supportsRiserMount(layout) && <SelectField label="Mounting surface" value={layout.mountSurface ?? 'desk'}
        onChange={(value) => changeLayout(changeMountSurface(layout, value === 'riser' ? 'riser' : undefined))}>
        <option value="desk">Desktop</option><option value="riser">Desk riser</option>
      </SelectField>}
      <div className="monitor-tools">
        <button type="button" className="button" onClick={onInspect}>Inspect clamps</button>
        <button type="button" className="button" onClick={onFineAdjustments}>Fine adjustments</button>
      </div>
    </div>
  </div>;
}

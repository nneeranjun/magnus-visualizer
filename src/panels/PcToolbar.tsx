import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpFromLine, RotateCcw, RotateCw, X } from 'lucide-react';
import { setPcPlacement, type PcMount } from '../pcMount';
import './MonitorToolbar.css';

interface Props {
  mount: PcMount;
  commit: (next: PcMount) => void;
  rotate: () => void;
  dismiss: () => void;
}

export function PcToolbar({ mount, commit, rotate, dismiss }: Props) {
  const desktop = mount.placement === 'desktop';
  return <div className="monitor-toolbar pc-toolbar">
    <div className="tool-strip" role="group" aria-label="PC tower controls">
      {(['left', 'right'] as const).map(leg => {
        const Icon = leg === 'left' ? ArrowLeft : ArrowRight;
        const selected = !mount.position && mount.leg === leg;
        return <button type="button" key={leg} aria-pressed={selected}
          onClick={() => { if (!selected) commit({ ...mount, leg, position: undefined }); }}>
          <Icon/>{leg === 'left' ? 'Left' : 'Right'}{!desktop && ' leg'}
        </button>;
      })}
      {desktop ? <>
        <button type="button" title="Turn the PC 90°" onClick={rotate}><RotateCw/>Rotate</button>
        <button type="button" title="Restore the side preset and original orientation"
          onClick={() => commit({ ...mount, position: undefined, rotation: undefined })}>
          <RotateCcw/>Reset
        </button>
        <button type="button" title="Return to the under-desk PC mount" onClick={() => commit(setPcPlacement(mount))}>
          <ArrowDownToLine/>Mount
        </button>
      </> : <button type="button" onClick={() => commit(setPcPlacement(mount, 'desktop'))}>
        <ArrowUpFromLine/>On desk
      </button>}
    </div>
    <button type="button" className="monitor-dismiss" aria-label="Deselect PC" onClick={dismiss}><X size={16}/></button>
  </div>;
}

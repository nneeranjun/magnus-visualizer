import { Magnet, Move, MoveVertical, Orbit, RotateCcw, RotateCw, X } from 'lucide-react';
import { snapNearest } from '../monitorAlignment';
import type { Contact } from '../contact';
import { adjustMonitor, rotateMonitor } from '../monitorTools';
import type { MonitorLayout } from '../monitors';
import type { Setup } from '../setup';
import type { MonitorDragMode } from '../useSceneDrag';
import './MonitorToolbar.css';

const actions = {
  position: ['Move', Move], aim: ['Swivel', Orbit], tilt: ['Tilt', MoveVertical],
} as const;

interface Props {
  dismiss: () => void;
  setup: Setup;
  index: number;
  screens: number[];
  mode: MonitorDragMode;
  setMode: (mode: MonitorDragMode) => void;
  ready: () => boolean;
  commit: (layout: MonitorLayout) => void;
  report: (hit?: Contact) => void;
  notify: (text: string) => void;
}

export function MonitorToolbar({ dismiss, setup, index, screens, mode, setMode, ready, commit, report, notify }: Props) {
  const layout = setup.monitors;
  function apply(result: ReturnType<typeof adjustMonitor>) {
    report(result.hit);
    if (!result.hit && result.monitors.screens[index].pose !== layout.screens[index].pose) {
      const before = layout.screens[index].pose;
      const after = result.monitors.screens[index].pose;
      if ((Object.keys(after) as (keyof typeof after)[]).some(key => after[key] !== before[key])) commit(result.monitors);
    }
    setMode('position');
  }

  return <div className="monitor-toolbar">
    <div className="monitor-caption">
      <strong>Screen {index+1}<span className="screen-inches"> · {layout.screens[index].diagonal}″</span></strong>
      <button aria-label="Deselect monitor" onClick={dismiss}><X size={16}/></button>
    </div>
    <div className="tool-strip" role="group" aria-label="Monitor controls">
      {(Object.keys(actions) as (keyof typeof actions)[]).map(tool => {
        const [label, Icon] = actions[tool];
        return <button key={tool} aria-pressed={mode === tool}
          onClick={() => {
            setMode(tool);
            report();
            if (tool === 'aim') notify('Drag a screen left or right to swivel.');
            if (tool === 'tilt') notify('Drag a screen up or down to tilt.');
          }}>
          <Icon/>{label}
        </button>;
      })}
      <button title="Rotate 90°" onClick={() => {
        if (ready()) apply(rotateMonitor(setup, index));
      }}><RotateCw/>Rotate</button>
      {screens.length > 1 && <button title="Snap to nearest monitor" onClick={() => {
        if (!ready()) return;
        const snap = snapNearest(setup, index);
        if (!snap) return;
        const { target, result } = snap;
        report(result?.hit);
        setMode('position');
        if (!result) {
          notify('Move the arm or clamp closer to Screen ' + (target + 1) + ' and retry.');
        } else if (!result.hit) {
          if (result.monitors !== layout) commit(result.monitors);
          notify((result.monitors === layout ? 'Already snapped to Screen ' : 'Snapped to Screen ') + (target + 1));
        }
      }}><Magnet/>Snap</button>}
      <button title="Reset selected screen pose" onClick={() => {
        if (ready()) apply(adjustMonitor(setup, index));
      }}><RotateCcw/>Reset</button>
    </div>
  </div>;
}

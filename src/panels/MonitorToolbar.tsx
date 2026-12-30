import { useState } from 'react';
import { Ellipsis, MoveVertical, Orbit, RotateCw } from 'lucide-react';
import type { Contact } from '../contact';
import { resetMonitor } from '../monitorTools';
import { changeMonitorSize, fitsSize, monitorProblem, screenRig, sizes, type ScreenSize, type MonitorLayout } from '../monitors';
import type { Setup } from '../setup';
import type { MonitorDragMode } from '../useSceneDrag';
import './MonitorToolbar.css';

const actions = {
  aim: ['Swivel', Orbit], tilt: ['Tilt', MoveVertical],
} as const;

interface Props {
  sheet: boolean;
  edit: (layout: MonitorLayout) => boolean;
  dismiss: () => void;
  setup: Setup;
  index: number;
  mode: MonitorDragMode;
  setMode: (mode: MonitorDragMode) => void;
  ready: () => boolean;
  commit: (layout: MonitorLayout) => void;
  report: (hit?: Contact) => void;
  notify: (text: string) => void;
}

export function MonitorToolbar({ sheet, edit, dismiss, setup, index, mode, setMode, ready, commit, report, notify }: Props) {
  const layout = setup.monitors;
  const [more, setMore] = useState(false);
  const screen = layout.screens[index];
  const { mount } = screenRig(layout, index, setup.deskId, setup.riser);
  const choices = sizes.filter(size => fitsSize(size, mount));
  const portrait = Math.abs(screen.pose.roll) >= 45;

  function setSize(size: ScreenSize) {
    const next = changeMonitorSize(layout, index, size);
    if (!next) return;
    const problem = monitorProblem(next.screens[index]);
    if (problem) notify(problem);
    else edit(next);
  }

  function orient(roll: number) {
    if (screen.pose.roll !== roll) edit({ ...layout, screens: layout.screens.map((s, i) => i === index
      ? { ...s, pose: { ...s.pose, roll } } : s) });
  }

  function reset() {
    setMore(false);
    if (!ready()) return;
    const result = resetMonitor(setup, index);
    report(result.hit);
    if (result.monitors !== layout) commit(result.monitors);
    setMode('position');
  }

  return <div className={sheet ? 'sheet-tools' : 'monitor-toolbar screen-toolbar'} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setMore(false);
  }} onKeyDown={event => {
    if (more && event.key === 'Escape') { event.stopPropagation(); setMore(false); }
  }}>
    <div className="tool-strip" role="group" aria-label={'Screen ' + (index + 1) + ' controls'}>
      {sheet ? <>
        <div className="size-buttons" role="group" aria-label="Screen size">
          {choices.map(size => <button key={size} aria-pressed={screen.diagonal === size} onClick={() => setSize(size)}>{size}″</button>)}
        </div>
        <div className="screen-switch" role="group" aria-label="Orientation">
          <button aria-pressed={!portrait} onClick={() => orient(0)}>Landscape</button>
          <button aria-pressed={portrait} onClick={() => orient(90)}>Portrait</button>
        </div>
      </> : <>
        <select aria-label="Screen size" value={screen.diagonal} onChange={event => setSize(Number(event.target.value) as ScreenSize)}>
          {!choices.some(size => screen.diagonal === size) && <option disabled value={screen.diagonal}>{screen.diagonal}″</option>}
          {choices.map(size => <option key={size} value={size}>{size}″</option>)}
        </select>
        <button aria-label="Rotate 90 degrees" onClick={() => orient(portrait ? 0 : 90)}><RotateCw/>90°</button>
      </>}
      {(Object.keys(actions) as (keyof typeof actions)[]).map(tool => {
        const [label, Icon] = actions[tool];
        return <button key={tool} aria-pressed={mode === tool}
          onClick={() => {
            setMore(false);
            setMode(mode === tool ? 'position' : tool);
            report();
            if (mode === tool) return;
            if (tool === 'aim') notify('Drag a screen left or right to swivel.');
            if (tool === 'tilt') notify('Drag a screen up or down to tilt.');
          }}>
          <Icon/>{label}
        </button>;
      })}
      {sheet ? <button aria-label="Reset position" onClick={reset}><RotateCw/></button>
        : <button aria-label="More screen options" aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis/></button>}
    </div>
    {more && <div className="screen-menu">
      <button onClick={reset}>Reset position</button>
      <button onClick={dismiss}>Deselect monitor</button>
    </div>}
  </div>;
}

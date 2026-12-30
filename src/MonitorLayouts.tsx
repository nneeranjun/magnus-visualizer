import { Ellipsis, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { addMount, orderedMounts, regroupMount, removeMount, reorderMount } from './mounts';
import { mountTypes, type MonitorLayout, type MountType } from './monitors';
import type { Setup } from './setup';
import { useNotice } from './useNotice';

const labels = { single: 'Single arm', dual: 'Dual arm', superwide: 'Heavy Duty', stacked: 'Vertical · 2', quad: 'Vertical · 4' };
const defaults = { single: '1 × 27″', dual: '2 × 27″', superwide: '1 × 49″', stacked: '2 × 24″', quad: '4 × 24″' };

// Width and height of each display in a schematic row, in SVG units.
const rows = {
  single: [[40, 23]], dual: [[32, 18], [32, 18]],
  stacked: [[28, 15]], quad: [[28, 15], [28, 15]],
  superwide: [[72, 20]],
} as const;

function Diagram({ id }: { id: MountType }) {
  const row = rows[id];
  const stacked = id === 'quad' || id === 'stacked';
  const width = row.reduce<number>((sum, [w]) => sum + w + 3, -3);
  return <svg aria-hidden viewBox="0 0 84 40" width="84" height="40" fill="currentColor">
    {(stacked ? [11, 29] : [20]).map(y => {
      let left = (84 - width) / 2;
      return <g key={y}>{row.map(([w, h]) => {
        const x = left;
        left += w + 3;
        return <rect key={x} x={x} y={y - h / 2} width={w} height={h} rx="2"
          stroke="currentColor" strokeWidth="1.4" fillOpacity=".12" />;
      })}</g>;
    })}
  </svg>;
}

interface Props {
  setup: Setup;
  selected: number;
  desktop:boolean; assembly:boolean; options: boolean;
  select: (index: number, options?: boolean, whole?:boolean) => void;
  apply: (layout: MonitorLayout, index: number) => void;
  preview: (layout?: MonitorLayout) => void;
  tools: ReactNode;
  children: ReactNode;
}

export default function MonitorLayouts({ desktop, assembly, setup, selected, options, select, apply, preview, tools, children }: Props) {
  const [adding, setAdding] = useState(false);
  const groups = orderedMounts(setup);
  const groupsByKey = groups.map(g => g.key).sort((a,b) => a-b);
  const [error, warn] = useNotice();
  const [drop, setDrop] = useState<number>();
  const drag = useRef<{ key: number; pointer: number; target: number; layout?: MonitorLayout }>(null);
  const list = useRef<HTMLDivElement>(null);

  function add(type: MountType) {
    const layout = addMount(setup, type);
    if (!layout) return warn(setup.monitors.mountSurface
      ? 'No space on the riser. Try switching to the desktop first.'
      : 'No clear placement found. Try a smaller screen or move a clamp.');
    setAdding(false);
    warn('');
    apply(layout, setup.monitors.screens.length);
  }

  function finish(save: boolean) {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    preview();
    setDrop(undefined);
    if (save && current.layout) apply(current.layout, current.key);
  }

  return <div className="mount-list" ref={list}>
    {groups.map(({ key, type, indices }, pos) => {
      const expanded = indices.includes(selected);
      const showOptions = expanded && options;
      const pair = type === 'single' && groups[pos + 1]?.type === 'single';
      const convertible = (type === 'dual' || pair) && !indices.some(i => setup.monitors.screens[i].laptop)
        && (!pair || !setup.monitors.screens[groups[pos + 1].key].laptop);
      const name = String.fromCharCode(65 + groupsByKey.indexOf(key)) + ' · ' + labels[type];
      return <div key={key} className="mount-group" data-whole={assembly && expanded || undefined} data-drop={drop === pos || undefined}>
        <div className="mount-head">
          {groups.length > 1 && <button className="mount-grip" title="Drag or use arrow keys to reorder mounts" aria-label={'Move ' + name + ' with arrow keys or drag'}
            onKeyDown={e => {
              if (e.key === 'Escape') return finish(false);
              if (!['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)) return;
              e.preventDefault();
              const target = pos + (['ArrowUp','ArrowLeft'].includes(e.key) ? -1 : 1);
              if (!groups[target]) return;
              const layout = reorderMount(setup, key, target);
              if (layout) apply(layout, key);
              else warn('No clearance for that order.');
            }}
            onPointerDown={e => {
              if (e.button !== 0 || drag.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { key, pointer: e.pointerId, target: pos };
            }}
            onPointerMove={e => {
              const current = drag.current;
              if (!current || current.pointer !== e.pointerId) return;
              const rows = Array.from(list.current!.querySelectorAll('.mount-head'));
              const target = rows.reduce((best, row, i) => {
                const distance = (r: Element) => Math.abs(r.getBoundingClientRect().top + r.clientHeight / 2 - e.clientY);
                return distance(row) < distance(rows[best]) ? i : best;
              }, pos);
              if (current.target === target) return;
              current.target = target;
              current.layout = reorderMount(setup, key, target);
              warn(target !== pos && !current.layout ? 'No clearance for that order.' : '');
              setDrop(current.layout ? target : undefined);
              preview(current.layout);
            }}
            onPointerUp={e => { if (drag.current?.pointer === e.pointerId) finish(true); }}
            onLostPointerCapture={e => { if (drag.current?.pointer === e.pointerId) finish(false); }}
            onPointerCancel={e => { if (drag.current?.pointer === e.pointerId) finish(false); }}><GripVertical size={19}/></button>}
          <button className="mount-toggle" aria-pressed={expanded && !options}
            onClick={() => { setAdding(false); select(key,false,desktop); }}>
            <Diagram id={type}/><span><strong>{name}</strong><small>{indices.map(i => {
              const s = setup.monitors.screens[i];
              return s.laptop ? 'Laptop' : s.diagonal + '″' + (Math.abs(s.pose.roll) === 90 ? ' portrait' : indices.length === 1 && s.pose.roll === 0 ? ' landscape' : '');
            }).join(' + ')}</small></span>
          </button>
          {!desktop && <button className="mount-more" aria-label={'More options for ' + name} aria-expanded={showOptions}
            onClick={() => { setAdding(false); select(expanded ? selected : key, !showOptions); }}>
            <Ellipsis size={19}/>
          </button>}
        </div>
        {!desktop && expanded && !options && !adding && (desktop || indices.length > 1 || tools) && <div className="screen-details">
          {(desktop || indices.length > 1) && <div className={desktop ? 'target-tabs' : 'screen-switch'} role="group" aria-label={name + ' controls'}
            data-count={indices.length} onKeyDown={event => {
              if (!desktop || !['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
              const tabs = Array.from(event.currentTarget.querySelectorAll('button'));
              const current = tabs.indexOf(event.target as HTMLButtonElement);
              if (current < 0) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
                (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
              tabs[next].focus();
              tabs[next].click();
            }}>
            {desktop && <button className="mount-target" aria-pressed={assembly} title="Edit the whole mount"
              onClick={() => select(key, false, true)}>Mount</button>}
            {indices.map((index, i) => <button key={index} aria-pressed={!assembly && index === selected}
              onClick={() => select(index)}>{setup.monitors.screens[index].laptop ? 'Laptop' : 'Screen'} {i + 1}</button>)}
          </div>}
          {tools}
        </div>}
        {showOptions && <div className="mount-body">{children}
          {convertible && <button className="row" onClick={() => {
            const result = regroupMount(setup, key);
            if (result) apply(result.layout, result.selected);
            else warn('No clearance for that mount change.');
          }}>{pair ? 'Pair with next single arm' : 'Split into two single arms'}</button>}
          <button className="row mount-remove" onClick={() => apply(removeMount(setup, key), -1)}><Trash2/> Remove mount</button>
        </div>}
      </div>;
    })}
    {adding || !groups.length ? <>
      <div className="section-line">
        <strong>{groups.length ? 'Add mount' : 'Choose your first mount'}</strong>
        {!!groups.length && <button onClick={() => { setAdding(false); warn(''); }}>Cancel</button>}
      </div>
      <div className="layout-grid">{mountTypes.map(type =>
        <button key={type} onClick={() => add(type)}><Diagram id={type}/>{labels[type]}<small>{defaults[type]}</small></button>)}</div>
    </> : <button className="button button-primary mount-add" onClick={() => {
      setAdding(true);
      requestAnimationFrame(() => list.current?.querySelector('.layout-grid')?.scrollIntoView({ block: 'nearest' }));
    }}><Plus size={17}/> Add mount</button>}
    {error && <p role="alert" className="monitor-warnings">{error}</p>}
  </div>;
}

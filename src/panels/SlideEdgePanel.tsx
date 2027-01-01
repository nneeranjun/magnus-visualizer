import { normalizeSlideEdge, slideProduct, type SlideEdge } from '../slideEdge';
import { slideMacs } from '../slideMac';

export function SlideEdgePanel({ dock, commit, inspect }: {
  dock: SlideEdge; commit: (dock: SlideEdge) => void; inspect: () => void;
}) {
  const update = (patch: Partial<SlideEdge>) => commit(normalizeSlideEdge({ ...dock, ...patch }));
  const product = slideProduct(dock);
  const magnet = dock.tier === 'magnet';
  const mac = slideMacs[dock.model];
  return <div className="accessory-detail-options">
    <label className="monitor-field"><span>Dock</span>
      <select value={dock.tier} onChange={e => update({ tier: e.target.value === 'magnet' ? 'magnet' : 'solo' })}>
        <option value="magnet">SlideEdge Magnet Pro</option>
        <option value="solo">SlideBase Solo Pro</option>
      </select>
    </label>
    <label className="monitor-field"><span>Laptop fit</span>
      <select value={dock.model} onChange={e => update({ model: product.models.find(m => m === e.target.value) ?? dock.model })}>
        {product.models.map(m => <option key={m} value={m}>{slideMacs[m].name}</option>)}
      </select>
    </label>
    <label><input type="checkbox" checked={dock.loaded} onChange={e => update({ loaded: e.target.checked })} /> Show MacBook</label>
    {magnet ? <>
      <label className="monitor-field"><span>Desk side</span>
        <select value={dock.side} onChange={e => update({ side: e.target.value === 'left' ? 'left' : 'right' })}>
          <option value="left">Left</option><option value="right">Right</option>
        </select>
      </label>
      <label className="monitor-field"><span>Rear to front</span>
        <input type="range" min="-1" max="1" step="0.01" value={dock.offset ?? 0}
          onChange={e => update({ offset: e.target.valueAsNumber })} />
      </label>
    </> : <label className="monitor-field"><span>Swivel {dock.rotation ?? 0}°</span>
      <input type="range" min="-180" max="180" value={dock.rotation ?? 0}
        onChange={e => update({ rotation: e.target.valueAsNumber })} />
    </label>}
    <label className="monitor-field"><span>USB-C leads to tray</span>
      <select value={dock.leads ?? 2} onChange={e => update({ leads: e.target.value === '1' ? 1 : 2 })}>
        <option value="1">One cable</option><option value="2">Two cables</option>
      </select>
    </label>
    <button type="button" className="button" onClick={inspect}>Inspect dock</button>
    <div className="secondary">
      <p>{magnet ? 'Drag along the side rail. Six magnets grip the side and underside of the MAGNUS Pro frame.'
        : 'Drag on the desktop to plan placement. The swivel ring needs a smooth, nonporous surface. Avoid attaching it to a desk mat.'}</p>
      <a href={product.url} target="_blank" rel="noreferrer">{product.name} ↗</a>
      <p>{product.finish} · {product.material} · 2 USB-C ports · up to {product.gbps} Gbps and {product.watts} W with a compatible host.
        Dock dimensions are estimated from photos.</p>
      <a href={mac.source} target="_blank" rel="noreferrer">MacBook · {mac.width} × {mac.depth} × {mac.thickness} mm ↗</a>
    </div>
  </div>;
}

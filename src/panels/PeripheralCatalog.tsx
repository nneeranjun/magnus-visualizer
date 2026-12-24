import { lazy, Suspense, useEffect, useState, type RefObject } from 'react';
import { ChevronRight, Copy, Plus, Search, Repeat2, RotateCw, Trash2, X } from 'lucide-react';
import { kinds, tabletop } from '../tabletop';
import { keyboardIds } from '../desktopDevices';
import { useStore } from '../store';
import {
  components,
  linkInput,
  mouseProduct,
  removePart,
  install,
  labels,
  limit,
  placements,
  productKey,
  productName,
  type Family,
  type Instance,
  type Product,
} from '../peripherals';
import './peripheralCatalog.css';

const PreviewRenderer = lazy(() => import('./PreviewRenderer'));
const builtins: Product[] = [
  ...kinds.flatMap((kind) => Object.keys(tabletop[kind]).map((model) => ({ kind, model }))),
  ...keyboardIds.map((model) => ({ kind: 'keyboard' as const, model })),
  mouseProduct,
];
const groups = Object.keys(labels) as Family[];
export function usePeripherals(catalogOpen: boolean) {
  const setup = useStore((s) => s.active);
  const change = useStore((s) => s.change);
  const [id, setId] = useState('');
  const [mouse, setMouse] = useState(false);
  function select(next: string, mousePart = false) {
    setId(next);
    setMouse(mousePart);
  }
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Family[]>([]);
  const groupsOnDesk = setup.instances ?? [];
  const items = groupsOnDesk.flatMap(components);
  const selected = groupsOnDesk.find((d) => d.id === id);
  const part = selected && components(selected)[mouse && selected.kind === 'keyboardMouse' ? 1 : 0];
  const products = builtins;
  useEffect(() => {
    if (!catalogOpen && open.length) setOpen([]);
  }, [catalogOpen, open.length]);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 3500);
    return () => clearTimeout(timer);
  }, [error]);
  function commit(next: Instance, mousePart = mouse) {
    const instances = install(setup, next);
    if (!instances) {
      setError(
        groupsOnDesk.length >= limit && !items.some((d) => d.id === next.id)
          ? `This setup already has the maximum of ${limit} devices.`
          : 'No clear space for that placement. Move a device or try a larger desk.',
      );
      return false;
    }
    setError('');
    change({ instances });
    select(next.id, mousePart);
    return true;
  }
  function add(p: Product) {
    const next = linkInput(setup, { ...p, id: crypto.randomUUID() }, id);
    return commit(next, p.kind === 'mouse');
  }
  function remove() {
    if (selected) change({ instances: removePart(setup, selected, mouse) });
    select('');
  }
  return { items, selected, part, products, open, setOpen, select, add, commit, remove, error, setup };
}
type Editor = ReturnType<typeof usePeripherals>;

const previews = new Map<string, string>();
const listeners = new Set<() => void>();
function savePreview(key: string, url: string) {
  previews.set(key, url);
  listeners.forEach((update) => update());
}
function Thumbnail({ product: p }: { product: Product }) {
  const [failed, setFailed] = useState(false);
  const key = productKey(p);
  const [url, setUrl] = useState(() => previews.get(key));
  useEffect(() => {
    if (url) return;
    const update = () => setUrl(previews.get(key));
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, [key, url]);
  return url && !failed ? (
    <img className="rendered" alt="" src={url} onError={() => setFailed(true)} />
  ) : (
    <span className="preview-placeholder">{failed ? 'Preview unavailable' : p.model.toUpperCase()}</span>
  );
}
function Cards({ editor: e, kind, replace = false }: { editor: Editor; kind: Family; replace?: boolean }) {
  const list = e.products.filter((p) => p.kind === kind);
  return (
    <div className="peripheral-grid">
      {list.map((p) => {
        const key = productKey(p),
          name = productName(p);
        const copies = e.items.filter((d) => productKey(d) === key);
        const index = copies.findIndex((d) => d.id === e.selected?.id && e.part?.kind === kind);
        const cycle = () => e.select(copies[(index + 1) % copies.length].id, kind === 'mouse');
        const choose = () => {
          if (replace && e.selected) {
            const current = e.selected;
            e.commit({ ...current, model: p.model });
          } else if (copies.length) cycle();
          else e.add(p);
        };
        return (
          <div key={key} className={'peripheral-card' + (index >= 0 ? ' selected' : '')}>
            <button className="peripheral-main" onClick={choose} disabled={replace && index >= 0}>
              <Thumbnail product={p} />
              <span>{name}</span>
            </button>
            {!replace && (
              <>
                {!!copies.length && (
                  <button
                    className="peripheral-count"
                    onClick={cycle}
                    aria-label={'Select next ' + name + ' · ' + copies.length + ' on desk'}
                  >
                    {copies.length}
                  </button>
                )}
                <button className="peripheral-add" aria-label={'Add ' + name} onClick={() => e.add(p)}>
                  <Plus size={15} />
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function PeripheralCatalog({ editor: e }: { editor: Editor }) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Family[]>([]);
  const term = query.trim().toLowerCase();
  const products = term
    ? e.products.filter((p) => (labels[p.kind] + ' ' + p.kind + ' ' + productName(p)).toLowerCase().includes(term))
    : e.products;
  return (
    <div className="peripheral-catalog">
      {previews.size < builtins.length && (
        <Suspense fallback={null}>
          <PreviewRenderer products={builtins} previews={previews} save={savePreview} />
        </Suspense>
      )}
      <label className="peripheral-search">
        <Search size={16} />
        <input
          type="search"
          aria-label="Search devices"
          placeholder="Search devices"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCollapsed([]);
          }}
        />
      </label>
      {!products.length && <p className="secondary">No matching devices.</p>}
      {groups.map((kind) => {
        if (term && !products.some((p) => p.kind === kind)) return null;
        const count = e.items.filter((d) => d.kind === kind).length;
        const expanded = term ? !collapsed.includes(kind) : e.open.includes(kind);
        function toggle() {
          if (term) setCollapsed(expanded ? [...collapsed, kind] : collapsed.filter((k) => k !== kind));
          else e.setOpen(expanded ? e.open.filter((k) => k !== kind) : [...e.open, kind]);
        }
        return (
          <section className="peripheral-section" key={kind}>
            <button className="peripheral-toggle" aria-expanded={expanded} onClick={toggle}>
              <ChevronRight size={15} />
              {labels[kind]}
              {!!count && <span>{count}</span>}
            </button>
            {expanded && <Cards editor={{ ...e, products }} kind={kind} />}
          </section>
        );
      })}
    </div>
  );
}

export function DeviceToolbar({
  editor: e,
  anchor,
}: {
  editor: Editor;
  anchor: RefObject<HTMLDivElement | null>;
}) {
  const [replace, setReplace] = useState(false);
  const d = e.part,
    group = e.selected;
  useEffect(() => setReplace(false), [group, d?.kind]);
  if (!d || !group) return null;
  const same = e.items.filter((o) => productKey(o) === productKey(d));
  const position = placements(e.setup).get(d.id);
  const alternatives = e.products.some((p) => p.kind === d.kind && productKey(p) !== productKey(d));
  return (
    <div ref={anchor} className="device-toolbar" role="group" aria-label="Selected device">
      <div className="device-caption">
        <strong>
          {productName(d)}
          {same.length > 1 && ' · ' + (same.findIndex((o) => o.id === d.id) + 1) + ' of ' + same.length}
        </strong>
        <button aria-label="Deselect device" onClick={() => e.select('')}>
          <X size={16} />
        </button>
      </div>
      {group.kind === 'keyboardMouse' && (
        <small className="linked-input">Moves with {d.kind === 'mouse' ? 'keyboard' : 'mouse'}</small>
      )}
      {!position && <small>No clear space on this desk.</small>}
      <div className="device-actions">
        <button onClick={() => e.commit({ ...group, turns: ((group.turns ?? 0) + 1) % 4 })}>
          <RotateCw />
          Rotate
        </button>
        <button onClick={() => e.add(d)}>
          <Copy />
          Duplicate
        </button>
        <button
          disabled={!alternatives}
          title={alternatives ? undefined : 'No other models in this category'}
          aria-expanded={replace}
          onClick={() => setReplace(!replace)}
        >
          <Repeat2 />
          Replace
        </button>
        <button onClick={e.remove}>
          <Trash2 />
          Remove
        </button>
      </div>
      {replace && (
        <div className="device-replacements">
          <Cards kind={d.kind} editor={e} replace />
        </div>
      )}
    </div>
  );
}

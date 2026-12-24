import { useEffect, useRef, useState } from 'react';
import { Box, ChevronRight, LoaderCircle, Plus, X } from 'lucide-react';
import { deviceKinds, registry, type DeviceKind } from '../devices';
import { devicePositions } from '../tabletop';
import { useStore } from '../store';
import { assetId, sizeText, type Job } from './data';
import { Viewer } from './Viewer';
import './importer.css';

const storage = 'magnus-local-devices';
async function api(path: string, data?: object): Promise<Job> {
  const response = await fetch(
    '/__devices/' + path,
    data && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw Error(typeof result === 'string' ? result : 'Local import unavailable. Please try again.');
  return result;
}

function restore(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(storage) || '[]');
    return ids.filter((id: unknown) => typeof id === 'string' && assetId.test(id));
  } catch {
    return [];
  }
}

const labels = { hub: 'Hub or dock', audioInterface: 'Audio interface', laptop: 'Laptop' };
const pending = (j?: Job) => j?.state === 'looking' || j?.state === 'building';

export default function Importer({ onAdd }: { onAdd: (kind: DeviceKind) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [id, select] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [reported, setReported] = useState('');
  const [visible, setVisible] = useState(false);
  const job = jobs.find((j) => j.id === id);
  const asset = job?.asset;
  const active = useStore((s) => s.active);
  const running = jobs.find(pending);
  const saved = jobs.filter((j) => j.state === 'ready');
  const update = (j: Job) => setJobs((old) => [j, ...old.filter((x) => x.id !== j.id)]);

  useEffect(() => {
    let live = true;
    Promise.all(restore().map((key) => api(key).catch(() => undefined))).then((list) => {
      if (!live) return;
      setJobs((old) => [...old, ...list.filter((x): x is Job => !!x && !old.some((j) => j.id === x.id))]);
      const interrupted = list.find((j) => pending(j));
      if (interrupted) select(interrupted.id);
    });
    function open() {
      setVisible(true);
      dialog.current?.showModal();
    }
    window.addEventListener('open-importer', open);
    return () => {
      live = false;
      window.removeEventListener('open-importer', open);
    };
  }, []);
  useEffect(() => {
    if (!running) return;
    let live = true;
    const timer = setInterval(() => {
      api(running.id)
        .then((j) => {
          if (!live) return;
          update(j);
          setError('');
        })
        .catch(() => {
          if (live) setError('Reconnecting to local importer…');
        });
    }, 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [running]);
  function persist(list: Job[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(list.map((j) => j.id)));
    } catch {
      setError('Local storage unavailable. Keep this tab open.');
    }
  }
  function show(key = '') {
    select(key);
    setError('');
  }
  async function submit(path: string, data: object) {
    setWaiting(true);
    try {
      const next = await api(path, data);
      if (path === 'report') {
        setReported(id);
        return;
      }
      setUrl('');
      show(next.id);
      update(next);
      persist([next, ...jobs.filter((j) => j.id !== next.id && j.state === 'ready')]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  function add() {
    if (!asset) return;
    const kind = asset.kind;
    const device = { ...active[kind], model: registry[kind].defaultModel, asset };
    const candidate = { ...active, [kind]: device };
    const placed = devicePositions(candidate);
    if (deviceKinds.some((k) => candidate[k] && !placed[k])) {
      setError('There isn’t enough room. Move another device and try again.');
      return;
    }
    useStore.getState().change({ [kind]: device });
    dialog.current?.close();
    onAdd(kind);
  }
  const notice = running ?? jobs.find((j) => j.state === 'confirm' || j.state === 'verify');
  const current = job ?? running;
  return (
    <>
      {!visible && current && (
        <button
          className="button import-status"
          onClick={() => {
            show(current.id);
            setVisible(true);
            dialog.current?.showModal();
          }}
        >
          {pending(current) ? <LoaderCircle className="spin" size={16} /> : <Box size={16} />}
          {pending(current)
            ? current.progress
            : current.state === 'ready'
              ? 'View imported device'
              : 'Review import'}
        </button>
      )}
      <dialog
        ref={dialog}
        className="dialog importer"
        onClose={() => {
          setVisible(false);
          if (!pending(job)) show();
        }}
      >
        <div className="import-row">
          <h2>{job ? 'Import device' : 'My devices'}</h2>
          <button className="button" aria-label="Close importer" onClick={() => dialog.current?.close()}>
            <X size={17} />
          </button>
        </div>
        {!job && (
          <>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit('lookup', { url: url.trim() });
              }}
            >
              <label htmlFor="device-link">Product link</label>
              <div className="import-row">
                <input
                  id="device-link"
                  required
                  type="url"
                  placeholder="https://…"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
                <button className="button button-primary" disabled={waiting || !!running || !url.trim()}>
                  Find device
                </button>
              </div>
              <p>
                Paste a store or brand link for a hub, dock, audio interface or laptop. Product details and photos
                are sent to AI for modeling.
              </p>
            </form>
            {notice && (
              <button className="button import-row" onClick={() => show(notice.id)}>
                {notice.progress || 'Review device'}
                <ChevronRight size={16} />
              </button>
            )}
            {!!saved.length && (
              <div className="import-grid">
                {saved.map((j) => (
                  <button key={j.id} onClick={() => show(j.id)}>
                    <img src={'/__devices/' + j.id + '/studio.png'} alt="" />
                    {j.asset?.name}
                  </button>
                ))}
              </div>
            )}
            <p>Saved on this computer. Shared setups need this local server to display imported models.</p>
          </>
        )}
        {job && pending(job) && (
          <div className="import-busy" role="status">
            <LoaderCircle size={28} className="spin" />
            <strong>{job.progress}…</strong>
            <p>{asset?.name}</p>
            <p>
              {job.progress === 'Waiting for Amazon verification'
                ? 'Complete the check in the separate Amazon window. Leave it on the product page.'
                : 'You can close this window and keep arranging your desk.'}
            </p>
            <button className="button" onClick={() => dialog.current?.close()}>
              Continue in background
            </button>
          </div>
        )}
        {job?.state === 'verify' && (
          <>
            <div>
              <strong>Check the listing on Amazon</strong>
              <p>
                Amazon didn’t return the product page. Complete any check in the temporary window. It will close
                automatically once the matching product loads. Please don’t sign in.
              </p>
              <p>Amazon · {job.url.split('/').pop()}</p>
            </div>
            <button className="button button-primary" disabled={waiting} onClick={() => submit('verify', { id })}>
              Open Amazon to continue
            </button>
          </>
        )}
        {job?.state === 'failed' && <p role="alert">{job.progress}</p>}
        {job && asset && (job.state === 'confirm' || job.state === 'ready') && (
          <>
            <div className={'import-photos ' + job.state}>
              {job.state === 'ready' && visible && (
                <div>
                  <Viewer key={asset.id} asset={asset} />
                </div>
              )}
              <div>
                <img src={'/__devices/' + id + '/reference.png'} alt="Listing reference" />
                <small>Listing photo</small>
              </div>
            </div>
            <div>
              <strong>{asset.name}</strong>
              <p>
                {labels[asset.kind]} ·{' '}
                <a target="_blank" rel="noreferrer" href={job.url}>
                  {new URL(job.url).hostname}
                </a>
              </p>
            </div>
            <div>
              <strong>{sizeText(asset)}</strong>
              <p>Width × depth × height from listing. Shape and details are estimated.</p>
            </div>
            {job.state === 'confirm' ? (
              <button disabled={waiting} className="button button-primary" onClick={() => submit('build', { id })}>
                Generate 3D model
              </button>
            ) : (
              <>
                <button className="button button-primary" onClick={add}>
                  {active[asset.kind] ? 'Replace on desk' : 'Add to desk'}
                </button>
                <div className="import-row import-actions">
                  <button disabled={waiting} onClick={() => submit('lookup', { url: job.url, fresh: true })}>
                    Regenerate
                  </button>
                  <button disabled={waiting || reported === id} onClick={() => submit('report', { id })}>
                    {reported === id ? 'Flagged locally' : 'Flag issue locally'}
                  </button>
                  <button
                    onClick={() => {
                      const next = jobs.filter((j) => j.id !== id);
                      setJobs(next);
                      persist(next);
                      show();
                    }}
                  >
                    Remove from library
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {job && !pending(job) && (
          <button className="button" onClick={() => show()}>
            {job.state === 'failed' ? 'Try another link' : 'Back to my devices'}
          </button>
        )}
      </dialog>
    </>
  );
}

export function ImportButton({ picker = false }: { picker?: boolean }) {
  return (
    <button className="button import-trigger" onClick={() => window.dispatchEvent(new Event('open-importer'))}>
      {picker ? <Plus size={17} /> : <Box size={17} />} {picker ? 'Import your own' : 'My devices'}
      <ChevronRight size={16} />
    </button>
  );
}

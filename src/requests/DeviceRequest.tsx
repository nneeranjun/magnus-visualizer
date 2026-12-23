import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquarePlus, X } from 'lucide-react';
import {
  findRequest,
  repo,
  issueBase,
  issueText,
  requestCategories,
  validateRequest,
  type Category,
} from './requestData';
import './requests.css';

const endpoint = '/.netlify/functions/device-request';

type Widget = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
let script: Promise<Widget> | undefined;
function loadChallenge() {
  if (script) return script;
  script = new Promise<Widget>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    tag.onload = () => {
      const widget = (window as Window & { turnstile?: Widget }).turnstile;
      if (widget) resolve(widget);
      else reject();
    };
    tag.onerror = () => reject();
    document.head.append(tag);
  }).catch((error) => {
    script = undefined;
    throw error;
  });
  return script;
}

export function RequestDevice({ category }: { category: Category }) {
  const [open, setOpen] = useState(false);
  const item = requestCategories[category].item;
  const title = 'Request ' + (/^[aeiou]/i.test(item) ? 'an ' : 'a ') + item;
  return (
    <>
      <button className="request-device" onClick={() => setOpen(true)}>
        <MessageSquarePlus size={16} />
        {title}
      </button>
      {open &&
        createPortal(
          <RequestDialog category={category} title={title} dismiss={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}

function RequestDialog({ category, title, dismiss }: { category: Category; title: string; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const verification = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'loading' | 'github' | 'direct'>('loading');
  const [challenge, setChallenge] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ number: number; duplicate: boolean }>();
  const [draft, setDraft] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let live = true;
    let remove: (() => void) | undefined;
    async function prepare() {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
      const { siteKey } = await response.json();
      if (!response.ok || typeof siteKey !== 'string' || !siteKey) throw Error();
      if (!live) return;
      const widget = await loadChallenge();
      if (!live || !verification.current) return;
      setMode('direct');
      const id = widget.render(verification.current, {
        sitekey: siteKey,
        action: 'device_request',
        theme: 'dark',
        size: window.innerWidth < 380 ? 'compact' : 'flexible',
        callback: (token: string) => {
          if (live) setChallenge(token);
        },
        'expired-callback': () => setChallenge(''),
        'error-callback': () => {
          if (live) setMode('github');
        },
      });
      remove = () => widget.remove(id);
    }
    prepare().catch(() => {
      if (live) setMode('github');
    });
    return () => {
      live = false;
      remove?.();
    };
  }, [attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || mode === 'loading') return;
    const data = validateRequest({ ...Object.fromEntries(new FormData(event.currentTarget)), category });
    if (typeof data === 'string') {
      setError(data);
      return;
    }
    setError('');
    if (mode === 'github') {
      const issue = issueText(data);
      setBusy(true);
      try {
        const signal = AbortSignal.timeout(6000);
        const existing = await findRequest(issue.title, async (path) => {
          const response = await fetch('https://api.github.com/repos/' + repo + path, {
            signal,
            credentials: 'omit',
          });
          if (!response.ok) throw Error();
          return response.json();
        });
        if (existing) {
          setResult({ number: existing, duplicate: true });
          return;
        }
      } catch {
        setError('Could not check for duplicates. Please check existing issues on GitHub before posting.');
      } finally {
        setBusy(false);
      }
      setDraft(issueBase + '/new?' + new URLSearchParams(issue));
      return;
    }
    if (!challenge) return;
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, challenge }),
        signal: AbortSignal.timeout(55000),
      });
      if (response.status === 429) throw Error('Too many requests. Wait a minute before trying again.');
      const body = await response.json();
      if (!response.ok || !Number.isSafeInteger(body.number) || body.number < 1)
        throw Error(body.error || 'Could not confirm the request. Please try again.');
      setResult(body);
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'Could not confirm the request. Check your connection and try again.',
      );
      setChallenge('');
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="dialog device-request"
      aria-labelledby="request-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={dismiss}
    >
      <div className="dialog-heading">
        <h2 id="request-title">{title}</h2>
        <button aria-label="Close request" disabled={busy} onClick={() => dialog.current?.close()}>
          <X size={18} />
        </button>
      </div>
      {result ? (
        <div role="status">
          <p>{result.duplicate ? 'This device has already been requested.' : 'Request submitted for review.'}</p>
          <a target="_blank" rel="noreferrer" href={issueBase + '/' + result.number}>
            View GitHub issue #{result.number} ↗
          </a>
        </div>
      ) : (
        <form
          onSubmit={submit}
          onInput={() => {
            setDraft('');
            setError('');
          }}
        >
          <p className="secondary">
            Choose a model from this category. Your request will be public on GitHub. Leave out personal
            information.
          </p>
          <label>
            Manufacturer
            <input required name="manufacturer" autoComplete="off" maxLength={60} readOnly={busy} />
          </label>
          <label>
            Model
            <input required name="model" autoComplete="off" maxLength={100} readOnly={busy} />
          </label>
          <label>
            Product page
            <input required type="url" name="url" placeholder="https://" maxLength={600} readOnly={busy} />
          </label>
          <div ref={verification} hidden={mode !== 'direct'} />
          {error && <div role="alert">{error}</div>}
          {mode === 'github' && (
            <small className="secondary">Sign in to GitHub to review and post your request.</small>
          )}
          {draft ? (
            <a className="button button-primary" href={draft} target="_blank" rel="noreferrer">
              Open draft on GitHub ↗
            </a>
          ) : (
            <button
              className="button button-primary"
              disabled={busy || mode === 'loading' || (mode === 'direct' && !challenge)}
            >
              {busy
                ? mode === 'github'
                  ? 'Checking requests…'
                  : 'Submitting…'
                : mode === 'github'
                  ? 'Prepare GitHub request'
                  : mode === 'loading'
                    ? 'Loading…'
                    : 'Submit request'}
            </button>
          )}
        </form>
      )}
    </dialog>
  );
}

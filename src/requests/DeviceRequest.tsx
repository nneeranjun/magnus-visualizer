import { listingTitle, sharedListing, type Suggestion } from './listingTitle';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquarePlus, X } from 'lucide-react';
import {
  findRequest,
  repo,
  issueBase,
  issueText,
  productURL,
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

  const [url, setUrl] = useState('');
  const [details, setDetails] = useState<Suggestion & { source?: 'title' | 'path' }>();
  const [shared, setShared] = useState<(Suggestion & { source: 'title' | 'path' }) | null>(null);
  const [editing, setEditing] = useState(false);
  const link = productURL(url)?.href;

  useEffect(() => {
    if (!link || editing || details) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let suggestion;
      try {
        const response = await fetch('/.netlify/functions/product-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: link }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (response.ok) suggestion = (await response.json()).product;
      } catch { /* Keep requests usable when a site blocks lookups. */ }
      if (controller.signal.aborted) return;
      if (shared && (!suggestion || suggestion.source === 'path')) setDetails(shared);
      else if (suggestion?.manufacturer && suggestion?.model) setDetails(suggestion);
      else setEditing(true);
    }, 550);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [link, editing, url, shared, details]);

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
      const container = verification.current;
      const form = container.closest('form')!;
      const compact = form.clientWidth < 300;
      const id = widget.render(container, {
        sitekey: siteKey,
        action: 'device_request',
        theme: 'dark',
        size: compact ? 'compact' : 'flexible',
        callback: (token: string) => {
          if (live) setChallenge(token);
        },
        'expired-callback': () => setChallenge(''),
        'error-callback': () => {
          if (live) setMode('github');
        },
      });
      // Re-render only when the available space crosses Turnstile's flexible minimum.
      const observer = new ResizeObserver(() => {
        if (live && form.isConnected && (form.clientWidth < 300) !== compact) {
          observer.disconnect();
          setChallenge('');
          setAttempt(n => n + 1);
        }
      });
      observer.observe(form);
      remove = () => {
        observer.disconnect();
        widget.remove(id);
      };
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
    if (!link || (!editing && !details) || busy || mode === 'loading') return;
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
          <p className="secondary">Paste a public product link, with or without its title. Requests are public on GitHub.</p>
          <label>
            Product page
            <input required type="url" name="url" placeholder="https://" maxLength={8192} readOnly={busy}
              autoComplete="off" value={url}
              onPaste={event => {
                const listing = sharedListing(event.clipboardData.getData('text/plain'));
                if (!listing?.suggestion || busy) return;
                event.preventDefault();
                setUrl(listing.url);
                setShared(listing.suggestion);
                setDetails(undefined);
                setEditing(false);
                setDraft('');
                setError('');
              }}
              onChange={event => {
                const raw = event.target.value.trim();
                const next = raw.length > url.length + 1 ? productURL(raw)?.href ?? raw : raw;
                if (next === url) return;
                setUrl(next);
                setShared(null);
                setEditing(false);
                setDetails(undefined);
              }} />
          </label>
          {url && !link && <small>Use a public HTTPS link without sign-in details.</small>}
          {link && !editing && (
            <div className="request-match" role="status">
              {details ? (
                <div>
                  <small>{details.source === 'path' ? 'From the URL · Check the name'
                    : details.source === 'title' ? 'From your pasted title · Check the name'
                    : requestCategories[category].name}</small>
                  <strong>{details.manufacturer} {details.model}</strong>
                  <input type="hidden" name="manufacturer" value={details.manufacturer} />
                  <input type="hidden" name="model" value={details.model} />
                </div>
              ) : <span>Looking up product…</span>}
              <button type="button" disabled={busy} onClick={() => {
                setEditing(true);
                setDraft('');
              }}>{details ? 'Edit' : 'Enter manually'}</button>
            </div>
          )}
          {link && editing && (
            <>
              {!details && <small>Paste the listing title into Manufacturer to fill both fields, or enter them separately.</small>}
              <label>
                Manufacturer
                <input required name="manufacturer" defaultValue={details?.manufacturer}
                  onPaste={event => {
                    const parsed = listingTitle(event.clipboardData.getData('text/plain'));
                    if (!parsed || busy || details) return;
                    event.preventDefault();
                    setDetails({ ...parsed, source: 'title' });
                    setEditing(false);
                    setDraft('');
                    setError('');
                  }}
                  autoComplete="off" maxLength={60} readOnly={busy} />
              </label>
              <label>
                Model
                <input required name="model" defaultValue={details?.model}
                  autoComplete="off" maxLength={100} readOnly={busy} />
              </label>
            </>
          )}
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
              disabled={!link || (!details && !editing) || busy || mode === 'loading' || (mode === 'direct' && !challenge)}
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

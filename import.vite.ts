import { amazonListing } from './src/requests/amazon';
import { defineConfig } from 'vite';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { productURL } from './src/requests/requestData';
import type { Job } from './src/imports/data';

const root = join(homedir(), '.magnus-studio', 'imports');
const jobs = new Map<string, Job>();
const file = (id: string, name: string) => join(root, id, name);
const save = (job: Job) => writeFileSync(file(job.id, 'job.json'), JSON.stringify(job));
const busy = (j: Job) => j.state === 'building' || j.state === 'looking';
const errors: Record<string, string> = {
  'Waiting for Amazon verification':
    'The Amazon window closed or timed out before the matching product loaded. Try again.',
  'Unsupported product': 'This trial supports hubs and docks, audio interfaces and laptops.',
  'Laptop too thick': 'This laptop exceeds the stand’s 25.4 mm thickness limit.',
  'Collecting reference photos': 'No usable product photos. Try a different listing.',
  'Checking product dimensions':
    'Couldn’t verify all three dimensions. Try another listing with product measurements.',
};
function run(job: Job, action: 'lookup' | 'verify' | 'build') {
  job.state = action !== 'build' ? 'looking' : 'building';
  job.progress =
    action === 'verify' ? 'Opening Amazon' : action === 'lookup' ? 'Reading the listing' : 'Building the 3D model';
  save(job);
  execFile(
    'python3',
    ['prototypes/import-lab/local_import.py', action, join(root, job.id)],
    { timeout: action === 'lookup' ? 540000 : 1600000 },
    (error, _, stderr) => {
      try {
        if (error) throw error;
        if (
          action === 'lookup' &&
          readFileSync(file(job.id, 'stage'), 'utf8') === 'Amazon verification required'
        ) {
          job.state = 'verify';
          delete job.progress;
          save(job);
          return;
        }
        if (action !== 'build') {
          job.asset = { ...JSON.parse(readFileSync(file(job.id, 'device.json'), 'utf8')), id: job.id };
          job.state = 'confirm';
        } else job.state = 'ready';
        delete job.progress;
      } catch {
        console.warn('Import failed', job.id, stderr.slice(-400));
        const stage = file(job.id, 'stage');
        job.state = 'failed';
        job.progress =
          action === 'build'
            ? 'The 3D model failed validation. Try again or use a different listing.'
            : (existsSync(stage) && errors[readFileSync(stage, 'utf8')]) ||
              'Couldn’t read this page. Try another public product link.';
      }
      save(job);
    },
  );
}

export default defineConfig({
  server: { host: '127.0.0.1', cors: false },
  plugins: [
    {
      name: 'local-device-import',
      apply: 'serve',
      configureServer(server) {
        mkdirSync(root, { recursive: true, mode: 0o700 });
        for (const id of readdirSync(root).filter((id) => /^[a-f0-9]{32}$/.test(id))) {
          const path = file(id, 'job.json');
          if (!existsSync(path)) continue;
          const job: Job = JSON.parse(readFileSync(path, 'utf8'));
          if (busy(job))
            Object.assign(job, { state: 'failed', progress: 'Import interrupted. Please try again.' });
          jobs.set(id, job);
        }
        server.middlewares.use('/__devices', async (req, res) => {
          const send = (data: unknown, status = 200) => {
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(data));
          };
          const host = req.headers.host;
          if (!/^127\.0\.0\.1:\d+$/.test(host || '') || req.socket.remoteAddress !== '127.0.0.1')
            return send(null, 403);
          const match = /^\/([a-f0-9]{32})(?:\/(reference\.png|studio\.png|case\.glb))?$/.exec(req.url || '');
          const job = match && jobs.get(match[1]);
          if (req.method === 'GET' && job) {
            const name = match![2];
            if (name) {
              if (!existsSync(file(job.id, name))) return send(null, 404);
              res.writeHead(200, {
                'Content-Type': name.endsWith('png') ? 'image/png' : 'model/gltf-binary',
                'Cross-Origin-Resource-Policy': 'same-origin',
              });
              createReadStream(file(job.id, name)).pipe(res);
              return;
            }
            if (job.state === 'looking' && existsSync(file(job.id, 'stage')))
              job.progress = readFileSync(file(job.id, 'stage'), 'utf8');
            return send(job);
          }
          if (
            req.method !== 'POST' ||
            req.headers.origin !== 'http://' + host ||
            req.headers['content-type'] !== 'application/json'
          )
            return send(null, 403);
          try {
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 12000) return send(null, 413);
            }
            const input = JSON.parse(body);
            if (req.url === '/report' && jobs.get(input.id)?.state === 'ready') {
              writeFileSync(file(input.id, 'reported.txt'), new Date().toISOString());
              return send(true);
            }
            const url = productURL(input.url)?.href;
            if (req.url === '/lookup' && url && !input.fresh) {
              const cached = [...jobs.values()].reverse().find((j) => j.url === url && j.state !== 'failed');
              if (cached) return send(cached);
            }
            if ([...jobs.values()].some(busy)) return send('Another import is already in progress.', 409);
            if (req.url === '/verify' && jobs.get(input.id)?.state === 'verify') {
              const current = jobs.get(input.id)!;
              if (amazonListing(new URL(current.url))?.url.href !== current.url) return send(null, 400);
              run(current, 'verify');
              return send(current);
            }
            if (req.url === '/build' && jobs.get(input.id)?.state === 'confirm') {
              const current = jobs.get(input.id)!;
              run(current, 'build');
              return send(current);
            }
            if (req.url !== '/lookup' || !url) return send('Enter a public HTTPS product link.', 400);
            const id = randomBytes(16).toString('hex');
            const current: Job = { id, url, state: 'looking' };
            mkdirSync(join(root, id));
            writeFileSync(file(id, 'url'), url);
            jobs.set(id, current);
            run(current, 'lookup');
            send(current);
          } catch {
            send('Couldn’t start import.', 400);
          }
        });
      },
    },
  ],
});

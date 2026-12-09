// Writes dist/sw.js, the service worker that lets the site work offline.
// Run by `npm run build` after Astro and Pagefind, so it sees every built file.
//
// The whole built site is too big to download on a first visit (37 MB in
// November 2026 with eight courses, and growing with each course), so the
// service worker installs only the "shell": the home page, each course's
// contents page, the other small top-level pages, the data the review page and
// planner use, the icons and every built CSS, JavaScript and font file. Other
// pages are saved as they are visited, and a course page can save all of its
// chapters at once ("Save this course for offline use").
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Pages bigger than this are not in the shell; they are saved when visited. */
export const SHELL_PAGE_LIMIT = 200_000;

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/**
 * Chooses what to install on the first visit, from the built files.
 * `files` are paths relative to dist with "/" separators, and `size(file)` gives a size in bytes.
 */
export function plan(files, size, base) {
  const url = (f) => base + f.replace(/(^|\/)index\.html$/, '$1');
  const shell = [];
  const assets = [];
  for (const f of [...files].sort()) {
    if (f === 'sw.js') continue;
    if (f.startsWith('_astro/')) assets.push(url(f));
    // The home page and pages one level down: course contents, review, planner, trophies…
    else if (/^([^/]+\/)?index\.html$/.test(f) && size(f) <= SHELL_PAGE_LIMIT) shell.push(url(f));
    else if (/^data\/[^/]+\.json$/.test(f) || /^(favicon\.svg|manifest\.webmanifest|icons\/[^/]+\.png)$/.test(f)) shell.push(url(f));
    // The search engine (not its ready-made interfaces, which the search page does not use).
    else if (/^pagefind\/(pagefind(-worker)?\.js|pagefind-entry\.json|[^/]+\.pf_meta|wasm\.[^/]+\.pagefind)$/.test(f)) shell.push(url(f));
  }
  return { shell, assets };
}

/** A version that changes whenever any built file does. */
export function versionOf(files, read) {
  const h = crypto.createHash('sha256');
  for (const f of [...files].sort()) {
    if (f === 'sw.js') continue;
    h.update(f).update('\0').update(read(f)).update('\0');
  }
  return h.digest('hex').slice(0, 12);
}

export function serviceWorker({ version, base, shell, assets }) {
  const logic = fs.readFileSync(path.join(ROOT, 'src/pwa/sw-logic.mjs'), 'utf8').replace(/^export /gm, '');
  const body = fs.readFileSync(path.join(ROOT, 'src/pwa/sw.js'), 'utf8');
  return [
    '// Built by scripts/build-sw.mjs from src/pwa/. Do not edit.',
    `const VERSION = ${JSON.stringify(version)};`,
    `const BASE = ${JSON.stringify(base)};`,
    `const SHELL = ${JSON.stringify(shell)};`,
    `const ASSETS = ${JSON.stringify(assets)};`,
    logic,
    body,
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(process.env.DIST_DIR || 'dist');
  const base = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');
  const files = walk(dist).map((f) => path.relative(dist, f).split(path.sep).join('/'));
  const full = (f) => path.join(dist, f);
  const { shell, assets } = plan(files, (f) => fs.statSync(full(f)).size, base);
  const version = versionOf(files, (f) => fs.readFileSync(full(f)));
  fs.writeFileSync(full('sw.js'), serviceWorker({ version, base, shell, assets }));
  const bytes = (list) => list.reduce((sum, u) => sum + fs.statSync(full(u.slice(base.length).replace(/(^|\/)$/, '$1index.html'))).size, 0);
  const total = files.reduce((sum, f) => sum + fs.statSync(full(f)).size, 0);
  const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
  console.log(
    `sw.js ${version}: installs ${shell.length + assets.length} files (${mb(bytes(shell) + bytes(assets))}) of ${files.length} (${mb(total)}); other pages are saved as they are visited.`,
  );
}

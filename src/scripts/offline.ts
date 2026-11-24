// Offline use: registers the service worker (dist/sw.js, see scripts/build-sw.mjs),
// saves a whole course for offline use, and lists saved pages on the offline page.
import { CACHES } from '../pwa/sw-logic.mjs';
import { $, $$ } from './store';

const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
const supported = 'serviceWorker' in navigator && 'caches' in window;

// Only the built site has a service worker; the dev server would serve stale pages.
if (supported && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      /* offline use is a bonus: the site works without it */
    });
  });
}

const absolute = (u: string) => new URL(u, location.href).href;

async function savedCount(urls: string[]): Promise<number> {
  let n = 0;
  for (const u of urls) if (await caches.match(absolute(u))) n++;
  return n;
}

// ---------- "Save this course for offline use" ----------
for (const box of $$('[data-offline]')) {
  const btn = $<HTMLButtonElement>('button', box)!;
  const status = $('[data-offline-status]', box)!;
  const urls = box.dataset.offline!.split(' ');
  if (!supported || !import.meta.env.PROD) {
    box.hidden = true;
    continue;
  }
  box.hidden = false;
  const show = (n: number) => {
    const all = n === urls.length;
    status.textContent = all ? 'Saved: every chapter works with no connection.' : n ? `${n} of ${urls.length} pages saved for offline use.` : '';
    btn.textContent = all ? 'Update the saved copy' : 'Save this course for offline use';
  };
  savedCount(urls).then(show, () => show(0));
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const cache = await caches.open(CACHES.pages);
    let done = 0;
    let failed = 0;
    for (const u of urls) {
      try {
        const res = await fetch(u, { cache: 'no-cache' });
        if (!res.ok) throw new Error(String(res.status));
        await cache.put(absolute(u), res);
        done++;
      } catch {
        failed++;
      }
      status.textContent = `Saving: ${done + failed} of ${urls.length} pages…`;
    }
    btn.disabled = false;
    if (failed) {
      status.textContent = `${failed} ${failed === 1 ? 'page' : 'pages'} could not be saved. Check your connection and try again.`;
    } else show(await savedCount(urls));
  });
}

// ---------- the offline page: what can be read without a connection ----------
const list = $('#savedPages');
if (list && 'caches' in window) {
  (async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith('zte-shell-') || n === CACHES.pages);
    const pages = new Map<string, string>();
    for (const name of names) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const url = new URL(req.url);
        if (!url.pathname.endsWith('/') || url.pathname === `${base}offline/` || pages.has(url.pathname)) continue;
        const res = await cache.match(req);
        const title = (await res?.text())?.match(/<title>([^<]*)<\/title>/)?.[1] ?? url.pathname;
        pages.set(url.pathname, title.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/ · Zero to Engineer$/, ''));
      }
    }
    const sorted = [...pages].sort((a, b) => a[0].localeCompare(b[0]));
    for (const [path, title] of sorted) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = path;
      a.textContent = title;
      li.append(a);
      list.append(li);
    }
    const count = $('#savedCount');
    if (count) count.textContent = `${sorted.length} ${sorted.length === 1 ? 'page is' : 'pages are'} saved on this device.`;
  })().catch(() => {});
}

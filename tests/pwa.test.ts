import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assetsIn, CACHES, staleCaches, strategyFor } from '../src/pwa/sw-logic.mjs';
import { plan, serviceWorker, SHELL_PAGE_LIMIT, versionOf } from '../scripts/build-sw.mjs';

describe('strategyFor', () => {
  it('serves built assets from the cache first', () => {
    expect(strategyFor('/_astro/app.1a2b.js', '/', false)).toBe('asset');
    expect(strategyFor('/pagefind/fragment/en_abc.pf_fragment', '/', false)).toBe('asset');
  });
  it('fetches pages from the network first', () => {
    expect(strategyFor('/', '/', true)).toBe('page');
    expect(strategyFor('/finance/fi-interest/', '/', false)).toBe('page');
    expect(strategyFor('/certificate/', '/', true)).toBe('page');
  });
  it('treats other files on the site as files', () => {
    expect(strategyFor('/data/site.json', '/', false)).toBe('file');
    expect(strategyFor('/pagefind/pagefind.js', '/', false)).toBe('file');
  });
  it('respects the base path and leaves everything outside it alone', () => {
    expect(strategyFor('/courses/_astro/x.css', '/courses/', false)).toBe('asset');
    expect(strategyFor('/courses/', '/courses/', true)).toBe('page');
    expect(strategyFor('/other/', '/courses/', true)).toBeNull();
  });
});

describe('staleCaches', () => {
  it('deletes older shells and anything unknown of ours, but keeps saved pages and assets', () => {
    const names = [CACHES.shell('old'), CACHES.shell('new'), CACHES.pages, CACHES.assets, 'zte-something-else', 'another-site'];
    expect(staleCaches(names, 'new')).toEqual([CACHES.shell('old'), 'zte-something-else']);
  });
});

describe('assetsIn', () => {
  it('finds the built files a page uses', () => {
    const html = `<link href="/courses/_astro/a.B1.css" rel="stylesheet"><script src="/courses/_astro/b.C2.js"></script>
      <style>@font-face{src:url(/courses/_astro/f.D3.woff2)}</style><a href="/courses/_astro-not">x</a>`;
    expect([...assetsIn(html, '/courses/')].sort()).toEqual(['/courses/_astro/a.B1.css', '/courses/_astro/b.C2.js', '/courses/_astro/f.D3.woff2']);
  });
});

describe('plan', () => {
  const sizes: Record<string, number> = {
    'index.html': 50_000,
    'finance/index.html': 30_000,
    'finance/fi-interest/index.html': 90_000,
    'glossary/index.html': SHELL_PAGE_LIMIT + 1,
    'offline/index.html': 9_000,
    '_astro/app.1a.js': 10,
    '_astro/font.2b.woff2': 10,
    'data/site.json': 400_000,
    'manifest.webmanifest': 10,
    'favicon.svg': 10,
    'icons/icon-192.png': 10,
    'pagefind/pagefind.js': 10,
    'pagefind/pagefind-ui.js': 10,
    'pagefind/wasm.en.pagefind': 10,
    'pagefind/fragment/en_1.pf_fragment': 10,
    'vendor/react-runtime.js': 700_000,
    'sw.js': 10,
  };
  const { shell, assets } = plan(Object.keys(sizes), (f: string) => sizes[f], '/');
  it('installs the small top-level pages, data, icons and search engine', () => {
    expect(shell).toEqual(['/data/site.json', '/favicon.svg', '/finance/', '/icons/icon-192.png', '/', '/manifest.webmanifest', '/offline/', '/pagefind/pagefind.js', '/pagefind/wasm.en.pagefind']);
  });
  it('installs every built asset', () => {
    expect(assets).toEqual(['/_astro/app.1a.js', '/_astro/font.2b.woff2']);
  });
  it('leaves chapters, big pages and the service worker itself to be saved when visited', () => {
    for (const u of ['/finance/fi-interest/', '/glossary/', '/sw.js', '/vendor/react-runtime.js', '/pagefind/pagefind-ui.js']) expect([...shell, ...assets]).not.toContain(u);
  });
  it('uses the base path', () => {
    expect(plan(['index.html', '_astro/a.js'], () => 1, '/courses/')).toEqual({ shell: ['/courses/'], assets: ['/courses/_astro/a.js'] });
  });
});

describe('versionOf', () => {
  const files = { 'index.html': 'a', 'x/index.html': 'b' } as Record<string, string>;
  const v = versionOf(Object.keys(files), (f: string) => files[f]);
  it('changes when any file changes, and not otherwise', () => {
    expect(versionOf(Object.keys(files), (f: string) => files[f])).toBe(v);
    expect(versionOf(Object.keys(files), (f: string) => (f === 'x/index.html' ? 'c' : files[f]))).not.toBe(v);
    expect(versionOf([...Object.keys(files), 'new.js'], (f: string) => files[f] ?? '')).not.toBe(v);
  });
  it('ignores the service worker it is about to write', () => {
    expect(versionOf([...Object.keys(files), 'sw.js'], (f: string) => files[f] ?? 'old worker')).toBe(v);
  });
});

describe('the built service worker', () => {
  const source = serviceWorker({ version: 'abc123', base: '/', shell: ['/', '/offline/'], assets: ['/_astro/a.js'] });
  it('is a classic script that registers its handlers', () => {
    const events: string[] = [];
    const self = { addEventListener: (type: string) => events.push(type), location: { origin: 'http://x' } };
    vm.runInNewContext(source, { self, caches: {}, fetch: () => {}, URL, Set, console });
    expect(events.sort()).toEqual(['activate', 'fetch', 'install']);
    expect(source).not.toMatch(/^\s*(export|import)\s/m);
  });
  it('carries the version and file lists', () => {
    expect(source).toContain('const VERSION = "abc123";');
    expect(source).toContain('const SHELL = ["/","/offline/"];');
  });
});

describe('the app manifest and icons', () => {
  it('has the icons the manifest names', () => {
    const manifest = fs.readFileSync('src/pages/manifest.webmanifest.ts', 'utf8');
    for (const m of manifest.matchAll(/href\('\/(icons\/[^']+)'\)/g)) expect(fs.existsSync(`public/${m[1]}`)).toBe(true);
    expect(fs.existsSync('public/icons/apple-touch-icon.png')).toBe(true);
  });
});

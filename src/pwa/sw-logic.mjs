// The service worker's decisions, as plain functions so they can be tested.
// scripts/build-sw.mjs copies this file into dist/sw.js (without the `export`s)
// and adds the build's version and file list. Course pages import CACHES too.

/** Cache names. Only the shell is per version; the others outlive updates. */
export const CACHES = {
  /** The pages every learner gets on the first visit, for this version of the site */
  shell: (version) => `zte-shell-${version}`,
  /** Pages and files saved as they are visited, or with "Save this course for offline use" */
  pages: 'zte-pages',
  /** Built CSS, JavaScript and fonts. Their names contain a hash, so they never change. */
  assets: 'zte-assets',
};

/**
 * How to answer a request for a path on this site:
 *   "asset"  cache first: the file never changes once built
 *   "page"   network first, falling back to the saved copy, then the offline page
 *   "file"   network first, falling back to the saved copy
 */
export function strategyFor(pathname, base, isNavigation) {
  if (!pathname.startsWith(base)) return null;
  const rest = pathname.slice(base.length);
  if (rest.startsWith('_astro/') || /^pagefind\/(fragment|index)\//.test(rest)) return 'asset';
  if (isNavigation || rest === '' || rest.endsWith('/') || rest.endsWith('.html')) return 'page';
  return 'file';
}

/** Caches left by older versions of the site, to delete when a new version takes over. */
export function staleCaches(names, version) {
  const current = new Set([CACHES.shell(version), CACHES.pages, CACHES.assets]);
  return names.filter((n) => n.startsWith('zte-') && !current.has(n));
}

/** The built assets a page uses (/_astro/…), so assets still needed by saved pages are kept. */
export function assetsIn(html, base) {
  const out = new Set();
  const prefix = `${base}_astro/`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const m of html.matchAll(new RegExp(`${prefix}[^"'\\s)>]+`, 'g'))) out.add(m[0]);
  return out;
}

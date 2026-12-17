// Checks that every link from a built page to another page or file on this
// site points at something that exists. Run after `npm run build`.
// Links to other sites are checked separately by lychee in CI.
// Uses parse5 rather than jsdom: a jsdom window per page needs over 4 GB
// across the whole site, while a plain parse tree is freed as soon as it is read.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';

const DIST = 'dist';
const base = (process.env.SITE_BASE || '/').replace(/\/$/, '');
const pages = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) walk(full);
    else if (f.name.endsWith('.html')) pages.push(full);
  }
})(DIST);

// The ids on a page, and the href or src of its a, link, script and img elements.
const LINKED = { a: 'href', link: 'href', script: 'src', img: 'src' };
function read(file) {
  const ids = new Set();
  const refs = [];
  const stack = [parse(fs.readFileSync(file, 'utf8'))];
  while (stack.length) {
    const node = stack.pop();
    if (node.attrs) {
      for (const a of node.attrs) {
        if (a.name === 'id') ids.add(a.value);
        else if (a.name === LINKED[node.tagName]) refs.push(a.value);
      }
    }
    if (node.content) stack.push(node.content); // <template>
    if (node.childNodes) for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
  }
  return { ids, refs };
}

const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) idCache.set(file, read(file).ids);
  return idCache.get(file);
}

let links = 0;
const broken = [];
for (const page of pages) {
  const { ids, refs } = read(page);
  idCache.set(page, ids);
  for (const raw of refs) {
    if (/^(https?:|mailto:|data:)/.test(raw)) continue;
    links++;
    const [withQuery, hash] = raw.split('#');
    const p = withQuery.split('?')[0]; // a query (?course=…) is read by the page's script
    if (!p) {
      if (hash && !ids.has(hash)) broken.push(`${page}: #${hash} (no such place on the page)`);
      continue;
    }
    if (!p.startsWith('/')) {
      broken.push(`${page}: ${raw} (links inside the site must start with /)`);
      continue;
    }
    if (base && !p.startsWith(base + '/')) {
      broken.push(`${page}: ${raw} (missing the site base "${base}")`);
      continue;
    }
    let target = path.join(DIST, decodeURIComponent(p.slice(base.length)));
    if (p.endsWith('/')) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) broken.push(`${page}: ${raw} (nothing at ${target})`);
    else if (hash && target.endsWith('.html') && !idsOf(target).has(hash)) broken.push(`${page}: ${raw} (the page exists but has no place called "${hash}")`);
  }
}
for (const b of broken) console.error('BROKEN  ' + b);
console.log(`${pages.length} pages, ${links} internal links checked, ${broken.length} broken.`);
process.exit(broken.length ? 1 : 0);

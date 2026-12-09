// Draws the app icons in public/icons/ from public/favicon.svg.
// Run it by hand after changing the favicon: node scripts/make-icons.mjs
// The PNGs are committed, so a build does not depend on sharp (which Astro installs).
//   icon-192.png, icon-512.png  the favicon as it is, rounded corners and all
//   maskable-512.png            full-bleed, the mark inside the middle 60%, so
//                               Android can crop it to a circle or a squircle
//   apple-touch-icon.png        full-bleed at 180 px; iOS rounds the corners itself
import fs from 'node:fs';
import sharp from 'sharp';

const svg = fs.readFileSync('public/favicon.svg', 'utf8');
const fill = svg.match(/<rect[^>]*fill="([^"]+)"/)?.[1] ?? '#2B4EFF';
const mark = svg.match(/<path[^>]*\/>/)?.[0];
if (!mark) throw new Error('public/favicon.svg has no <path> to use as the mark.');

/** The favicon's mark on a square of its colour, scaled to `scale` of the side. */
const fullBleed = (scale) => {
  const offset = (32 - 32 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${fill}"/><g transform="translate(${offset} ${offset}) scale(${scale})">${mark}</g></svg>`;
};

fs.mkdirSync('public/icons', { recursive: true });
const draw = (source, size, file) => sharp(Buffer.from(source), { density: (72 * size) / 32 }).resize(size, size).png().toFile(`public/icons/${file}`);
await draw(svg, 192, 'icon-192.png');
await draw(svg, 512, 'icon-512.png');
await draw(fullBleed(0.6), 512, 'maskable-512.png');
await draw(fullBleed(0.8), 180, 'apple-touch-icon.png');
console.log('Wrote public/icons/: icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png');

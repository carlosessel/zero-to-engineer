// The web app manifest, so the site can be installed as an app on a phone or computer.
// Built as a page so its addresses follow the site's base path.
import { href } from '../lib/load';

export function GET() {
  const manifest = {
    name: 'Zero to Engineer',
    short_name: 'Zero to Eng',
    description: 'Free courses from zero, with worked examples, practice, quizzes and progress kept on your own device.',
    id: href('/'),
    start_url: href('/'),
    scope: href('/'),
    display: 'standalone',
    background_color: '#F4F5F7',
    theme_color: '#1F4FD8',
    lang: 'en-GB',
    icons: [
      { src: href('/icons/icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: href('/icons/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: href('/icons/maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: href('/favicon.svg'), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Review', url: href('/review/') },
      { name: 'Trophies', url: href('/achievements/') },
    ],
  };
  return new Response(JSON.stringify(manifest, null, 2), { headers: { 'Content-Type': 'application/manifest+json' } });
}

// Chapters show real command output, and tools such as Moto (a fake AWS)
// print access key IDs that look real. Secret scanners flag those, so any
// AWS access key ID in the course content must be an obvious example ending
// in EXAMPLE, as in AWS's own documentation (AKIAIOSFODNN7EXAMPLE).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['content', 'docs', 'src'];
const KEY_ID = /\b(?:AKIA|ASIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|APKA|ABIA|ACCA)[A-Z0-9]{16}\b/g;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const full = path.join(dir, f.name);
    return f.isDirectory() ? files(full) : /\.(mdx?|ya?ml|json|ts|astro|txt)$/.test(f.name) ? [full] : [];
  });
}

describe('no real-looking cloud credentials in the content', () => {
  it('uses only example AWS access key IDs', () => {
    const found: string[] = [];
    for (const file of ROOTS.flatMap(files)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const m of line.matchAll(KEY_ID)) {
          if (!m[0].endsWith('EXAMPLE')) found.push(`${file}:${i + 1}: ${m[0].slice(0, 8)}… (use an ID ending in EXAMPLE)`);
        }
      });
    }
    expect(found).toEqual([]);
  });
});

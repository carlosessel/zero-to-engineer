import fs from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { boldWords, buildCheatSheet, commands, formulas, keyPoints, LIMITS, renderPoint, sheetTerms, type GlossaryEntryLike } from '../src/lib/cheatsheet';
import { buildCourses, RESERVED_SLUGS } from '../src/lib/model';
import { termNames } from '../src/lib/glossary-links.mjs';

const ref = (id: string) => ({ href: `/c/${id}/`, number: 7 });
const names = termNames as (e: GlossaryEntryLike) => string[];

const withSummary = `---
title: "T"
---

Intro paragraph with **bold** that is not a point.

- **Not a point**: this list is in the body.

## Simple interest

interest = principal × rate × number of periods

The multiplier was 1.125, so 562.50 ÷ 1.125 = 500.

balance after n periods = principal × (1 + rate)ⁿ

So 2,000 × 1.12 = 2,240 and then 2,240 × 1.12 = 2,508.80

\`\`\`bash
pip install numpy   # once
cd project
probe() {
  curl -s localhost
}
probe "up"
curl -s -X POST localhost:8080/orders \\
  -H "Content-Type: application/json"
git status
\`\`\`

\`\`\`python
x = 1
\`\`\`

## Summary

- **Interest** is the price of money; see <Ref to="fi-numbers" />.
- **Compound interest** grows
  on itself.
- Third point with \`code\` and a [link](/glossary/).

## Go deeper

- **Not this**: it is in another section.
`;

const noSummary = `## Patterns

- **Prompt chaining**: one call feeds the next.
- plain bullet, not a definition
- **Routing**: a cheap call picks the prompt.

## Common mistakes

- **Skipped**: mistakes are not key ideas.
`;

describe('keyPoints', () => {
  it('takes the summary bullets, joining wrapped lines', () => {
    expect(keyPoints(withSummary)).toEqual([
      '**Interest** is the price of money; see <Ref to="fi-numbers" />.',
      '**Compound interest** grows on itself.',
      'Third point with `code` and a [link](/glossary/).',
    ]);
  });
  it('falls back to bullets that define a bold term, outside practice and mistakes', () => {
    expect(keyPoints(noSummary)).toEqual(['**Prompt chaining**: one call feeds the next.', '**Routing**: a cheap call picks the prompt.']);
  });
});

describe('formulas', () => {
  it('finds formulas standing on their own, but not worked sums', () => {
    expect(formulas(withSummary)).toEqual(['interest = principal × rate × number of periods', 'balance after n periods = principal × (1 + rate)ⁿ']);
  });
  it('ignores code', () => {
    expect(formulas('```python\ntotal = price × quantity\n```\n')).toEqual([]);
  });
});

describe('commands', () => {
  it('takes whole shell commands, skipping trivial ones, functions the chapter defines and continued lines', () => {
    expect(commands(withSummary)).toEqual(['pip install numpy   # once', 'git status']);
  });
});

describe('renderPoint', () => {
  it('renders bold, code, chapter references and links within the site', () => {
    expect(renderPoint('**Interest** costs; see <Ref to="fi-numbers" />, `x < y` and [the glossary](/glossary/).', ref)).toBe(
      '<strong>Interest</strong> costs; see <a href="/c/fi-numbers/">chapter 7</a>, <code>x &lt; y</code> and the glossary.',
    );
  });
});

describe('sheetTerms', () => {
  const glossary: GlossaryEntryLike[] = [
    { term: 'Interest', definition: 'The price of money.', courses: ['fi'] },
    { term: 'Compound interest', definition: 'Interest on interest.', courses: ['fi'] },
    { term: 'Token', definition: 'A piece of text.', courses: ['ai'] },
    { term: 'Model', definitions: { ai: 'Learned numbers.', fi: 'A spreadsheet that forecasts.' }, courses: ['ai', 'fi'] },
    { term: 'Annual percentage rate (APR)', definition: 'The yearly cost of a loan.', courses: ['fi'] },
  ];
  it('keeps the course’s terms that key points put in bold, with the course’s own definition', () => {
    const bold = boldWords(['**Interest** and **models**', '**APR** and **Token**']);
    expect(sheetTerms(glossary, 'fi', bold, names)).toEqual([
      { term: 'Annual percentage rate (APR)', definition: 'The yearly cost of a loan.' },
      { term: 'Interest', definition: 'The price of money.' },
      { term: 'Model', definition: 'A spreadsheet that forecasts.' },
    ]);
  });
  it('keeps the most used terms when there are too many', () => {
    const bold = boldWords(['**Interest**', '**Model**', '**Model**']);
    expect(sheetTerms(glossary, 'fi', bold, names, 1).map((t) => t.term)).toEqual(['Model']);
  });
});

describe('buildCheatSheet', () => {
  const chapter = (id: string, number: number, part: string, body: string) => ({ id, number, title: id, part, href: `/fi/${id}/`, summary: `About ${id}.`, body });
  it('groups chapters by part, leaves out the glossary and library, and uses the summary when there are no points', () => {
    const sheet = buildCheatSheet('fi', [chapter('a', 1, 'One', withSummary), chapter('b', 2, 'One', 'Nothing here.'), chapter('fi-glossary', 3, 'Two', withSummary)], [], ref, names);
    expect(sheet.parts.map((p) => [p.name, p.chapters.map((c) => c.id)])).toEqual([['One', ['a', 'b']]]);
    expect(sheet.parts[0].chapters[1].points).toEqual(['About b.']);
    expect(sheet.formulas.map((f) => f.chapter)).toEqual([1, 1]);
    expect(sheet.commands.map((c) => c.text)).toEqual(['pip install numpy   # once', 'git status']);
  });
  it('shares the key points out so a long course still fits a few pages', () => {
    const many = Array.from({ length: 200 }, (_, i) => chapter(`c${i}`, i + 1, 'P', `## Summary\n\n${'- **p** x\n'.repeat(8)}`));
    const sheet = buildCheatSheet('fi', many, [], ref, names);
    const points = sheet.parts.flatMap((p) => p.chapters).map((c) => c.points.length);
    expect(Math.max(...points)).toBe(LIMITS.pointsPerChapter.min);
  });
});

describe('every course', () => {
  const glossary = parse(fs.readFileSync('content/glossary.yaml', 'utf8'));
  for (const file of fs.readdirSync('content/courses').filter((f) => f.endsWith('.yaml'))) {
    const course = parse(fs.readFileSync(`content/courses/${file}`, 'utf8'));
    it(`${course.id} has a cheat sheet with key ideas and terms`, () => {
      let n = 0;
      const sources = course.parts.flatMap((p: { name: string; chapters: string[] }) =>
        p.chapters.map((id) => ({ id, number: ++n, title: id, part: p.name, href: '/', summary: 's', body: fs.readFileSync(`content/chapters/${id}/index.mdx`, 'utf8') })),
      );
      const sheet = buildCheatSheet(course.id, sources, glossary, ref, names);
      const chapters = sheet.parts.flatMap((p) => p.chapters);
      expect(chapters.length).toBeGreaterThan(0);
      for (const c of chapters) for (const p of c.points) expect(p).not.toMatch(/<(?!\/?(strong|em|code|a)\b)[A-Za-z]/);
      expect(chapters.reduce((sum, c) => sum + c.points.length, 0)).toBeLessThanOrEqual(LIMITS.points + chapters.length * LIMITS.pointsPerChapter.min);
      expect(sheet.terms.length).toBeLessThanOrEqual(LIMITS.terms);
    });
  }
});

describe('reserved addresses', () => {
  it('stops a chapter taking the cheat sheet’s address', () => {
    const manifest = { id: 'x', title: 'X', tagline: 't', description: 'd', parts: [{ name: 'P', blurb: '', chapters: ['a'] }] };
    expect(() => buildCourses([manifest], [{ id: 'a', title: 'A', slug: RESERVED_SLUGS[0], prerequisites: [] }])).toThrow(/already uses/);
  });
});

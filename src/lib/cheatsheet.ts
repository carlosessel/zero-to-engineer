// Cheat sheets: a course's key ideas, formulas, commands and terms, drawn from
// the chapters themselves. Pure functions, no Astro imports, so they can be tested.
//
// Nothing here is written by hand for a course. From each chapter's MDX it takes:
//   - key points: the bullets under "## Summary", or, in chapters without one,
//     the bullets that open with a **bold term** (how chapters define things);
//   - formulas: lines of prose standing on their own with "name = expression";
//   - commands: lines from bash/shell code blocks.
// The glossary terms are those the key points put in bold.
import { renderInline, type RefTarget } from './inline';

export interface SheetTerm {
  term: string;
  definition: string;
}

/** A chapter as the cheat sheet builder needs it. */
export interface SheetSource {
  id: string;
  number: number;
  title: string;
  part: string;
  href: string;
  /** The chapter's one-line summary from its front matter */
  summary: string;
  /** The chapter's MDX */
  body: string;
}

export interface SheetChapter {
  id: string;
  number: number;
  title: string;
  href: string;
  /** HTML: the key points, or the chapter's summary when it has none */
  points: string[];
}

export interface CheatSheet {
  parts: { name: string; chapters: SheetChapter[] }[];
  formulas: { text: string; chapter: number; href: string }[];
  commands: { text: string; chapter: number; href: string }[];
  terms: SheetTerm[];
}

export const LIMITS = {
  /** Key points across the whole course, shared out between its chapters */
  points: 120,
  pointsPerChapter: { min: 1, max: 5 },
  formulas: 30,
  commands: 24,
  terms: 60,
  commandLength: 90,
  formulaLength: 110,
};

const SHELL = new Set(['bash', 'sh', 'shell', 'console', 'zsh', 'powershell']);

/** The chapters that are themselves a glossary or a reading list. */
export const isReferenceChapter = (id: string) => /(^|-)(glossary|library)$/.test(id);

interface Line {
  text: string;
  /** The language of the code block the line is in, or null for prose. */
  fence: string | null;
}

function lines(body: string): Line[] {
  const out: Line[] = [];
  let fence: string | null = null;
  let marker = '';
  for (const raw of body.replace(/^---[\s\S]*?\n---\n/, '').split('\n')) {
    const m = raw.match(/^\s*(`{3,}|~{3,})\s*([\w+-]*)/);
    if (m && (fence === null || m[1][0] === marker[0])) {
      if (fence === null) {
        fence = (m[2] || 'plain').toLowerCase();
        marker = m[1];
      } else fence = null;
      continue;
    }
    out.push({ text: raw, fence });
  }
  return out;
}

/** The text of one section (from "## heading" to the next "## "), prose only. */
function section(all: Line[], heading: string): Line[] | undefined {
  const start = all.findIndex((l) => l.fence === null && l.text.trim().toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start < 0) return undefined;
  const rest = all.slice(start + 1);
  const end = rest.findIndex((l) => l.fence === null && /^##? /.test(l.text));
  return end < 0 ? rest : rest.slice(0, end);
}

/** Top-level bullets, with any wrapped continuation lines joined on. */
function bullets(ls: Line[]): string[] {
  const out: string[] = [];
  let current: string | null = null;
  for (const l of ls) {
    if (l.fence !== null) {
      current = null;
      continue;
    }
    const m = l.text.match(/^[-*] +(.*)$/);
    if (m) {
      if (current !== null) out.push(current);
      current = m[1].trim();
    } else if (current !== null && /^ {2,}\S/.test(l.text) && !/^\s*[-*\d]/.test(l.text)) {
      current += ' ' + l.text.trim();
    } else {
      if (current !== null) out.push(current);
      current = null;
    }
  }
  if (current !== null) out.push(current);
  return out;
}

export function keyPoints(body: string): string[] {
  const all = lines(body);
  const summary = section(all, 'Summary');
  if (summary) return bullets(summary);
  // No summary: the bullets that define something ("**Term**: what it is").
  const skip = new Set(['practice', 'go deeper', 'common mistakes']);
  const prose: Line[] = [];
  let skipping = false;
  for (const l of all) {
    if (l.fence === null && /^## /.test(l.text)) skipping = skip.has(l.text.slice(3).trim().toLowerCase());
    if (!skipping) prose.push(l);
  }
  return bullets(prose)
    .filter((b) => /^\*\*[^*]+\*\*/.test(b));
}

export function formulas(body: string): string[] {
  const out: string[] = [];
  for (const l of lines(body)) {
    if (l.fence !== null) continue;
    const t = l.text.trim();
    // Prose standing on its own line, not a list, heading, quote, table or component.
    if (!t || /^[-*#>|<\d{]/.test(t)) continue;
    if (t.length > LIMITS.formulaLength || /[`*✓]/.test(t) || /[.:;,]$/.test(t)) continue;
    // Exactly one "=" (or "≈") with words on the left: a formula, not a worked sum.
    const eq = t.match(/ (=|≈) /g) ?? [];
    if (eq.length !== 1) continue;
    const [left, right] = t.split(/ [=≈] /);
    // Words on the left; on the right, an expression with names in it, not a worked sum.
    if (!/[A-Za-z]{2}/.test(left) || !/[A-Za-z]/.test(right)) continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Shell functions a chapter defines for itself ("probe() {"), which are not real commands. */
function shellFunctions(all: Line[]): Set<string> {
  const out = new Set<string>();
  for (const l of all) {
    const m = l.fence !== null && SHELL.has(l.fence) ? l.text.match(/^\s*([\w-]+)\(\)\s*\{/) : null;
    if (m) out.add(m[1]);
  }
  return out;
}

// Too ordinary to be worth a line on a cheat sheet.
const TRIVIAL = new Set(['cd', 'mkdir', 'ls', 'cat', 'echo', 'sleep', 'rm', 'cp', 'mv', 'touch', 'wait', 'kill', 'exec', 'export', 'source', 'call']);

export function commands(body: string): string[] {
  const all = lines(body);
  const own = shellFunctions(all);
  const out: string[] = [];
  let continued = false;
  for (const l of all) {
    if (l.fence === null || !SHELL.has(l.fence)) {
      continued = false;
      continue;
    }
    const t = l.text.trim().replace(/^\$ /, '');
    const wasContinued = continued;
    continued = /[\\|{(]$|&&$/.test(t);
    if (wasContinued || continued) continue; // part of a longer command
    // A command starts with a program name; skip comments, output and shell syntax.
    const program = t.match(/^([a-z.~/][\w.~/-]*)( |$)/)?.[1];
    if (!program || TRIVIAL.has(program) || own.has(program) || /^(if|then|else|fi|for|do|done|case|esac|while)$/.test(program)) continue;
    if (/[&;]\s*$/.test(t) || t.length > LIMITS.commandLength || out.includes(t)) continue;
    out.push(t);
  }
  return out;
}

/** Inline Markdown from a chapter (bold, code, links, <Ref to="…" />) as HTML. */
export function renderPoint(src: string, ref: (id: string) => RefTarget): string {
  const md = src
    .replace(/<Ref\s+to="([\w-]+)"[^>]*\/>/g, '[[ref:$1]]')
    .replace(/<\/?[A-Za-z][^>]*>/g, '') // other components and HTML: keep their text
    .replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1') // links within the site: just the words
    .replace(/\{["'`](.*?)["'`]\}/g, '$1'); // MDX string expressions such as {"{"}
  return renderInline(md, ref);
}

/** How often each phrase is put in bold (lower case), in order of first use. */
export function boldWords(points: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of points) {
    for (const m of p.matchAll(/\*\*(.+?)\*\*/g)) {
      const w = m[1].replace(/[`*]/g, '').replace(/[.:]$/, '').trim().toLowerCase();
      out.set(w, (out.get(w) ?? 0) + 1);
    }
  }
  return out;
}

export interface GlossaryEntryLike {
  term: string;
  aliases?: string[];
  definition?: string;
  definitions?: Record<string, string>;
  courses: string[];
}

/**
 * The course's glossary terms that its key points put in bold, at most `limit`
 * of them (the most often used first), in alphabetical order.
 */
export function sheetTerms(
  entries: GlossaryEntryLike[],
  courseId: string,
  bold: Map<string, number>,
  names: (e: GlossaryEntryLike) => string[],
  limit = LIMITS.terms,
): SheetTerm[] {
  const order = [...bold.keys()];
  const scored = entries
    .filter((e) => e.courses.includes(courseId))
    .map((e) => {
      const hits = names(e).map((n) => n.toLowerCase()).flatMap((n) => [n, `${n}s`]).filter((n) => bold.has(n));
      const count = hits.reduce((sum, n) => sum + bold.get(n)!, 0);
      const first = Math.min(...hits.map((n) => order.indexOf(n)));
      const definition = e.definitions?.[courseId] ?? e.definition ?? Object.values(e.definitions ?? {})[0] ?? '';
      return { term: e.term, definition, count, first };
    })
    .filter((t) => t.count > 0 && t.definition);
  return scored
    .sort((a, b) => b.count - a.count || a.first - b.first)
    .slice(0, limit)
    .map(({ term, definition }) => ({ term, definition }))
    .sort((a, b) => a.term.localeCompare(b.term, 'en-GB', { sensitivity: 'base' }));
}

/** "git commit -m …" and "git push …" are different; "curl -s a" and "curl -i b" are not. */
function commandKind(cmd: string): string {
  const [program, next] = cmd.split(/\s+/);
  return next && /^[a-z][\w-]*$/.test(next) ? `${program} ${next}` : program;
}

/**
 * Builds a course's cheat sheet. `ref` turns a chapter reference into a link;
 * `names` gives every name a glossary entry is known by.
 */
export function buildCheatSheet(
  courseId: string,
  chapters: SheetSource[],
  glossary: GlossaryEntryLike[],
  ref: (id: string) => RefTarget,
  names: (e: GlossaryEntryLike) => string[],
): CheatSheet {
  const taught = chapters.filter((c) => !isReferenceChapter(c.id));
  const { min, max } = LIMITS.pointsPerChapter;
  const perChapter = Math.max(min, Math.min(max, Math.floor(LIMITS.points / Math.max(1, taught.length))));
  const chosen: string[] = [];
  const parts: CheatSheet['parts'] = [];
  const formulaList: CheatSheet['formulas'] = [];
  const commandList: CheatSheet['commands'] = [];
  const kinds = new Set<string>();
  for (const c of taught) {
    const points = keyPoints(c.body).slice(0, perChapter);
    chosen.push(...points);
    const entry: SheetChapter = {
      id: c.id,
      number: c.number,
      title: c.title,
      href: c.href,
      points: points.length ? points.map((p) => renderPoint(p, ref)) : [renderPoint(c.summary, ref)],
    };
    const last = parts[parts.length - 1];
    if (last?.name === c.part) last.chapters.push(entry);
    else parts.push({ name: c.part, chapters: [entry] });
    for (const f of formulas(c.body)) {
      if (formulaList.length < LIMITS.formulas && !formulaList.some((x) => x.text === f)) formulaList.push({ text: f, chapter: c.number, href: c.href });
    }
    for (const cmd of commands(c.body)) {
      const kind = commandKind(cmd);
      if (commandList.length < LIMITS.commands && !kinds.has(kind)) {
        kinds.add(kind);
        commandList.push({ text: cmd, chapter: c.number, href: c.href });
      }
    }
  }
  return { parts, formulas: formulaList, commands: commandList, terms: sheetTerms(glossary, courseId, boldWords(chosen), names) };
}

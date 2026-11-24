// Certificates: the list on the achievements page, and the certificate page itself.
import * as C from '../lib/certificate';
import type { CourseShape } from '../lib/game';
import { $, $$, state, storage, today } from './store';

const read = <T>(id: string, fallback: T): T => {
  try {
    return JSON.parse(document.getElementById(id)?.textContent || '') as T;
  } catch {
    return fallback;
  }
};
const shape = read<CourseShape[]>('zte-shape', []);
const chaptersOf = (id: string) => shape.find((c) => c.id === id)?.parts.flat() ?? [];

// ---------- the list on the achievements page ----------
function paintList(): void {
  const store = C.loadCert(storage);
  let changed = false;
  for (const item of $$('[data-cert-course]')) {
    const id = item.dataset.certCourse!;
    const c = C.completion(state.progress, chaptersOf(id));
    const r = C.certificateDay(state.progress, id, chaptersOf(id), store, today());
    changed ||= r.changed;
    item.classList.toggle('earned', c.complete);
    const status = $('[data-cert-status]', item);
    if (status) status.textContent = r.day ? `Completed ${C.longDate(r.day)}` : `${c.done} of ${c.total} chapters done`;
    const link = $('[data-cert-link]', item);
    if (link) link.hidden = !c.complete;
  }
  if (changed) C.saveCert(storage, store);
}
if ($('[data-cert-course]')) {
  paintList();
  document.addEventListener('zte:progress', paintList);
}

// ---------- the certificate page ----------
const ready = $('#certReady');
if (ready) {
  const courses = read<{ id: string; title: string; chapters: number; href: string }[]>('zte-courses', []);
  const id = new URLSearchParams(location.search).get('course') ?? '';
  const course = courses.find((c) => c.id === id);
  const store = C.loadCert(storage);
  const missing = $('#certMissing')!;
  const missingText = $('#certMissingText')!;
  const r = course ? C.certificateDay(state.progress, course.id, chaptersOf(course.id), store, today()) : { day: null, changed: false };
  if (!course) {
    missing.hidden = false;
  } else if (!r.day) {
    const c = C.completion(state.progress, chaptersOf(course.id));
    missingText.textContent = `The certificate for ${course.title} appears when every chapter is done. So far: ${c.done} of ${c.total}. `;
    const a = document.createElement('a');
    a.href = course.href;
    a.textContent = 'Carry on with the course';
    missingText.append(a, '.');
    missing.hidden = false;
  } else {
    const day = r.day;
    if (r.changed) C.saveCert(storage, store);
    document.title = `Certificate: ${course.title} · Zero to Engineer`;
    $('#cert')!.dataset.line = course.id;
    $('#certCourse')!.textContent = course.title;
    $('#certChapters')!.textContent = String(course.chapters);
    $('#certDate')!.textContent = C.longDate(day);
    const input = $<HTMLInputElement>('#certName')!;
    const out = $('#certNameOut')!;
    const summary = $('#certSummary')!;
    const show = () => {
      const name = C.cleanName(input.value);
      out.textContent = name || 'Your name';
      out.classList.toggle('empty', !name);
      summary.textContent = `Certificate of completion: ${name || 'your name'} completed all ${course.chapters} chapters of ${course.title} on ${C.longDate(day)}.`;
    };
    input.value = store.name;
    input.addEventListener('input', () => {
      show();
      C.saveCert(storage, { ...C.loadCert(storage), name: input.value });
    });
    show();
    ready.hidden = false;
  }
}

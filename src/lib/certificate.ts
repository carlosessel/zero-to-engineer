// Course-completion certificates: pure logic, no DOM.
//
// A course is complete when every one of its chapters is marked done. The date on
// the certificate is the day the last chapter was finished, which the points
// record keeps ("done:<chapter>" -> day). Chapters finished before points existed
// have no day, so the first day the certificate is seen is remembered instead.
// The learner's name, and those remembered days, are kept in this browser only,
// under their own key, apart from the progress file.
import type { Progress, StorageLike } from './progress';

export const CERT_KEY = 'zte-certificate';
export const NAME_LIMIT = 80;

export interface CertStore {
  /** The name the learner typed for their certificates */
  name: string;
  /** course id -> the day first seen complete, for courses whose finishing day is unknown */
  dates: Record<string, string>;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT);
}

export function loadCert(storage: StorageLike): CertStore {
  const out: CertStore = { name: '', dates: {} };
  try {
    const data = JSON.parse(storage.getItem(CERT_KEY) ?? 'null');
    if (data && typeof data === 'object') {
      if (typeof data.name === 'string') out.name = cleanName(data.name);
      if (data.dates && typeof data.dates === 'object') {
        for (const [k, v] of Object.entries(data.dates)) if (typeof v === 'string' && DAY.test(v)) out.dates[k] = v;
      }
    }
  } catch {
    /* damaged or unavailable: start again */
  }
  return out;
}

export function saveCert(storage: StorageLike, store: CertStore): boolean {
  try {
    storage.setItem(CERT_KEY, JSON.stringify({ name: cleanName(store.name), dates: store.dates }));
    return true;
  } catch {
    return false;
  }
}

export function clearCert(storage: StorageLike): void {
  try {
    storage.removeItem(CERT_KEY);
  } catch {
    /* nothing to clear */
  }
}

/**
 * Whether every chapter is done, and if so the day the last one was finished
 * (null when any of them was finished before days were recorded).
 */
export function completion(p: Progress, chapterIds: string[]): { complete: boolean; done: number; total: number; day: string | null } {
  const done = chapterIds.filter((id) => p.done[id]).length;
  const complete = chapterIds.length > 0 && done === chapterIds.length;
  let day: string | null = null;
  if (complete) {
    for (const id of chapterIds) {
      const d = p.earned[`done:${id}`];
      if (!d || !DAY.test(d)) {
        day = null;
        break;
      }
      if (!day || d > day) day = d;
    }
  }
  return { complete, done, total: chapterIds.length, day };
}

/**
 * The date to print on a course's certificate, or null if the course is not complete.
 * `changed` is true when a day was remembered in the store and it should be saved.
 */
export function certificateDay(p: Progress, courseId: string, chapterIds: string[], store: CertStore, today: string): { day: string | null; changed: boolean } {
  const c = completion(p, chapterIds);
  if (!c.complete) return { day: null, changed: false };
  if (c.day) return { day: c.day, changed: false };
  if (store.dates[courseId]) return { day: store.dates[courseId], changed: false };
  store.dates[courseId] = today;
  return { day: today, changed: true };
}

export function longDate(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

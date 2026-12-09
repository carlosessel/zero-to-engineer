import { describe, expect, it } from 'vitest';
import * as C from '../src/lib/certificate';
import * as P from '../src/lib/progress';

function fakeStorage(initial: Record<string, string> = {}): P.StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
}

function finished(days: Record<string, string>): P.Progress {
  const p = P.empty();
  for (const [id, day] of Object.entries(days)) {
    p.done[id] = true;
    p.earned[`done:${id}`] = day;
  }
  return p;
}

describe('completion', () => {
  it('is not complete until every chapter is done', () => {
    const p = finished({ a: '2026-01-02' });
    expect(C.completion(p, ['a', 'b'])).toEqual({ complete: false, done: 1, total: 2, day: null });
  });
  it('dates a complete course by the day its last chapter was finished', () => {
    const p = finished({ a: '2026-03-04', b: '2026-01-02', c: '2026-02-28' });
    expect(C.completion(p, ['a', 'b', 'c'])).toEqual({ complete: true, done: 3, total: 3, day: '2026-03-04' });
  });
  it('has no day when a chapter was finished before days were recorded', () => {
    const p = finished({ a: '2026-03-04', b: '' });
    expect(C.completion(p, ['a', 'b']).day).toBeNull();
  });
  it('never calls an empty course complete', () => {
    expect(C.completion(P.empty(), []).complete).toBe(false);
  });
});

describe('certificateDay', () => {
  it('uses the finishing day when it is known', () => {
    const store = { name: '', dates: {} };
    expect(C.certificateDay(finished({ a: '2026-05-01' }), 'x', ['a'], store, '2026-11-24')).toEqual({ day: '2026-05-01', changed: false });
    expect(store.dates).toEqual({});
  });
  it('remembers the first day it was seen when the finishing day is unknown, and keeps it', () => {
    const store: C.CertStore = { name: '', dates: {} };
    const p = finished({ a: '' });
    expect(C.certificateDay(p, 'x', ['a'], store, '2026-11-24')).toEqual({ day: '2026-11-24', changed: true });
    expect(C.certificateDay(p, 'x', ['a'], store, '2026-12-25')).toEqual({ day: '2026-11-24', changed: false });
  });
  it('gives no date for an unfinished course', () => {
    expect(C.certificateDay(P.empty(), 'x', ['a'], { name: '', dates: {} }, '2026-11-24')).toEqual({ day: null, changed: false });
  });
});

describe('the stored name', () => {
  it('saves and loads the name and dates under its own key, apart from progress', () => {
    const s = fakeStorage();
    C.saveCert(s, { name: '  Ama   Mensah ', dates: { finance: '2026-11-24' } });
    expect(Object.keys(s.data)).toEqual([C.CERT_KEY]);
    expect(C.loadCert(s)).toEqual({ name: 'Ama Mensah', dates: { finance: '2026-11-24' } });
  });
  it('ignores damaged data', () => {
    expect(C.loadCert(fakeStorage({ [C.CERT_KEY]: '{not json' }))).toEqual({ name: '', dates: {} });
    expect(C.loadCert(fakeStorage({ [C.CERT_KEY]: JSON.stringify({ name: 3, dates: { a: 'soon', b: '2026-01-01' } }) }))).toEqual({ name: '', dates: { b: '2026-01-01' } });
  });
  it('limits the length of a name', () => {
    expect(C.cleanName('x'.repeat(200))).toHaveLength(C.NAME_LIMIT);
  });
  it('is erased by clearCert', () => {
    const s = fakeStorage({ [C.CERT_KEY]: '{}' });
    C.clearCert(s);
    expect(s.data).toEqual({});
  });
  it('survives a browser that refuses to store anything', () => {
    const broken: P.StorageLike = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
      removeItem: () => {
        throw new Error('no');
      },
    };
    expect(C.loadCert(broken)).toEqual({ name: '', dates: {} });
    expect(C.saveCert(broken, { name: 'A', dates: {} })).toBe(false);
    expect(() => C.clearCert(broken)).not.toThrow();
  });
});

describe('longDate', () => {
  it('writes the day out in full', () => {
    expect(C.longDate('2026-11-24')).toBe('24 November 2026');
  });
});

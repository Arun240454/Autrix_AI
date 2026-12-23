import { ISODate, ISODateTime } from './models';

const DAY = 86_400_000;
const istFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const istTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

/** Today's date in India Standard Time as YYYY-MM-DD. */
export function todayIST(now = new Date()): ISODate {
  return istFormatter.format(now);
}

/** Current timestamp in IST, ISO formatted with +05:30 offset. */
export function nowIST(now = new Date()): ISODateTime {
  return `${todayIST(now)}T${istTime.format(now)}:00+05:30`;
}

export function toUtc(date: ISODate): number {
  return Date.parse(date + 'T00:00:00Z');
}
export function addDays(date: ISODate, n: number): ISODate {
  return new Date(toUtc(date) + n * DAY).toISOString().slice(0, 10);
}
export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY);
}
export function dateOf(dt: ISODateTime | ISODate): ISODate {
  return dt.slice(0, 10);
}
export function atIST(date: ISODate, hh: number, mm = 0): ISODateTime {
  return `${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`;
}
export function monthKey(date: ISODate): string {
  return date.slice(0, 7);
}

const DATE_RE = /^(\d{4}-\d{2}-\d{2})(T.*)?$/;

/**
 * Shift every ISO date string inside an object graph by `days`.
 * Used so seed data (generated relative to a fixed anchor) always ends "today".
 */
export function shiftDates<T>(value: T, days: number): T {
  if (days === 0) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const m = DATE_RE.exec(v);
      return m ? addDays(m[1], days) + (m[2] ?? '') : v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) out[k] = walk(val);
      return out;
    }
    return v;
  };
  return walk(value) as T;
}

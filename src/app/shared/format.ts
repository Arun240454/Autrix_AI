import { Pipe, PipeTransform } from '@angular/core';

const enIN = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function trim(n: number, digits: number) {
  return n.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
}

/** ₹12.4L / ₹1.2Cr / ₹15.5k / ₹850 – Indian short format. `full` gives ₹12,40,000. */
export function formatInr(v: number | null | undefined, mode: 'short' | 'full' = 'short'): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (mode === 'full') return `${sign}₹${enIN.format(Math.round(a))}`;
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7, 2)}Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5, 1)}L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3, 1)}k`;
  return `${sign}₹${Math.round(a)}`;
}

/** 8.4K / 12.4L / 1.2Cr for counts; under 10k shown in full with Indian grouping. */
export function formatNum(v: number | null | undefined, mode: 'short' | 'full' = 'short'): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const a = Math.abs(v);
  if (mode === 'full' || a < 10_000) return enIN.format(Math.round(v));
  if (a >= 1e7) return `${trim(v / 1e7, 2)}Cr`;
  if (a >= 1e5) return `${trim(v / 1e5, 1)}L`;
  return `${trim(v / 1e3, 1)}K`;
}

/** Format an ISO date or date-time in IST: dd MMM yyyy, optionally with time. */
export function formatDate(v: string | null | undefined, style: 'date' | 'datetime' | 'short' | 'time' | 'month' = 'date'): string {
  if (!v) return '–';
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  const time = v.length > 10 ? v.slice(11, 16) : '';
  const day = String(d).padStart(2, '0');
  switch (style) {
    case 'short': return `${day} ${MONTHS[m - 1]}`;
    case 'month': return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
    case 'time': return time ? to12h(time) : '';
    case 'datetime': return `${day} ${MONTHS[m - 1]} ${y}${time ? ', ' + to12h(time) + ' IST' : ''}`;
    default: return `${day} ${MONTHS[m - 1]} ${y}`;
  }
}
function to12h(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(v: number | null | undefined, mode: 'short' | 'full' = 'short') { return formatInr(v, mode); }
}
@Pipe({ name: 'num' })
export class NumPipe implements PipeTransform {
  transform(v: number | null | undefined, mode: 'short' | 'full' = 'short') { return formatNum(v, mode); }
}
@Pipe({ name: 'appDate' })
export class AppDatePipe implements PipeTransform {
  transform(v: string | null | undefined, style: 'date' | 'datetime' | 'short' | 'time' | 'month' = 'date') { return formatDate(v, style); }
}

import { inject, signal } from '@angular/core';
import { MarketingApi } from '../core/marketing-api';

/** Page loading flag: true for one simulated network round trip, then false. */
export function pageLoading() {
  const api = inject(MarketingApi);
  const loading = signal(true);
  api.latency().then(() => loading.set(false));
  return loading.asReadonly();
}

/** Download rows as a CSV file (Excel friendly, UTF-8 BOM for ₹ and Hindi). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sum<T>(arr: T[], fn: (x: T) => number): number {
  return arr.reduce((a, x) => a + fn(x), 0);
}

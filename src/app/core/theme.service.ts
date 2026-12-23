import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

const KEY = 'autrix-demo-theme';

export interface ChartTheme { text: string; muted: string; grid: string; surface: string; brand: string; accent: string }

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly dark = signal<boolean>(this.initial());

  readonly chart = computed<ChartTheme>(() =>
    this.dark()
      ? { text: '#e5e7f0', muted: '#a3a8c3', grid: 'rgba(255,255,255,0.08)', surface: '#1b1d2e', brand: '#8b85ff', accent: '#2dd4bf' }
      : { text: '#1f2333', muted: '#5b6178', grid: 'rgba(15,23,42,0.07)', surface: '#ffffff', brand: '#3f37c9', accent: '#0d9488' },
  );

  constructor() {
    effect(() => {
      const dark = this.dark();
      const root = this.doc.documentElement;
      root.classList.toggle('dark', dark);
      root.style.colorScheme = dark ? 'dark' : 'light';
      try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch { /* ignore */ }
    });
  }

  toggle() {
    this.dark.update((d) => !d);
  }

  private initial(): boolean {
    try { return localStorage.getItem(KEY) === 'dark'; } catch { return false; }
  }
}

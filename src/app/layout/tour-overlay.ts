import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { TourService } from '../core/tour.service';

interface Rect { top: number; left: number; width: number; height: number }

/** Spotlight tour: navigates to each step's screen and highlights the [data-tour] target. */
@Component({
  selector: 'app-tour-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  host: { '(window:resize)': 'measure()', '(document:keydown.escape)': 'tour.stop()' },
  template: `
    <div class="tour-blocker" aria-hidden="true"></div>
    @if (rect(); as r) {
      <div class="spot" [style.top.px]="r.top - 8" [style.left.px]="r.left - 8" [style.width.px]="r.width + 16" [style.height.px]="r.height + 16"></div>
    }
    <div class="pop" role="dialog" aria-modal="true" aria-labelledby="tour-title" [style.top.px]="pos().top" [style.left.px]="pos().left">
      <div class="pop__progress">
        @for (s of tour.steps; track $index) { <span [class.on]="$index <= tour.index()"></span> }
      </div>
      <h2 id="tour-title">{{ tour.current().title }}</h2>
      <p>{{ tour.current().text }}</p>
      <div class="pop__actions">
        <button mat-button (click)="tour.stop()">Skip tour</button>
        <span class="spacer"></span>
        <button mat-stroked-button (click)="tour.back()" [disabled]="tour.isFirst()">Back</button>
        <button mat-flat-button (click)="tour.next()" data-testid="tour-next" cdkFocusInitial>{{ tour.isLast() ? 'Finish' : 'Next' }}</button>
      </div>
    </div>
  `,
  styles: `
    .tour-blocker { position: fixed; inset: 0; z-index: 900; }
    .spot { position: fixed; z-index: 901; border-radius: 14px; box-shadow: 0 0 0 9999px rgba(10, 10, 30, 0.62); border: 2px solid #5eead4; transition: all 0.35s ease; pointer-events: none; }
    .pop { position: fixed; z-index: 902; width: 380px; max-width: calc(100vw - 24px); background: var(--surface); color: var(--text); border-radius: 14px; padding: 20px; box-shadow: var(--shadow-lg); transition: top 0.35s, left 0.35s; }
    .pop h2 { font-size: 17px; margin: 10px 0 6px; }
    .pop p { color: var(--muted); }
    .pop__actions { display: flex; gap: 8px; align-items: center; margin-top: 16px; }
    .pop__progress { display: flex; gap: 4px; }
    .pop__progress span { flex: 1; height: 4px; border-radius: 4px; background: var(--surface-2); }
    .pop__progress span.on { background: linear-gradient(90deg, var(--brand), var(--accent)); }
  `,
})
export class TourOverlay {
  protected readonly tour = inject(TourService);
  private readonly router = inject(Router);
  protected readonly rect = signal<Rect | null>(null);
  private el: HTMLElement | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;

  protected readonly pos = computed(() => {
    const r = this.rect();
    const w = Math.min(380, window.innerWidth - 24);
    const h = 230;
    if (!r) return { top: window.innerHeight / 2 - h / 2, left: window.innerWidth / 2 - w / 2 };
    let top = r.top + r.height + 20;
    if (top + h > window.innerHeight) top = Math.max(12, r.top - h - 20);
    if (top < 12) top = Math.min(window.innerHeight - h - 12, r.top + 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    return { top, left };
  });

  constructor() {
    effect(() => {
      const step = this.tour.current();
      this.rect.set(null);
      this.el = null;
      const path = this.router.url.split('?')[0];
      const go = path === step.route ? Promise.resolve(true) : this.router.navigateByUrl(step.route);
      go.then(() => this.find(step.target));
    });
    const onScroll = () => this.measure();
    window.addEventListener('scroll', onScroll, true);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', onScroll, true);
      if (this.poll) clearInterval(this.poll);
    });
  }

  private find(target: string) {
    if (this.poll) clearInterval(this.poll);
    let tries = 0;
    this.poll = setInterval(() => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
      if (el || ++tries > 40) {
        clearInterval(this.poll!);
        if (!el) return;
        this.el = el;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(() => this.measure(), 400);
        this.measure();
      }
    }, 100);
  }

  measure() {
    if (!this.el) return;
    const b = this.el.getBoundingClientRect();
    const maxH = Math.min(b.height, window.innerHeight - 260);
    this.rect.set({ top: b.top, left: b.left, width: b.width, height: Math.max(40, maxH) });
  }
}

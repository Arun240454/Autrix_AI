import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { addDays, dateOf, toUtc } from '../core/dates';
import { ContentItem } from '../core/models';
import { PLATFORMS } from './ui';
import { formatDate } from './format';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Month / week calendar of scheduled and published content with platform markers. */
@Component({
  selector: 'app-content-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="cal-head">
      <button mat-icon-button (click)="shift(-1)" aria-label="Previous"><mat-icon>chevron_left</mat-icon></button>
      <h3>{{ title() }}</h3>
      <button mat-icon-button (click)="shift(1)" aria-label="Next"><mat-icon>chevron_right</mat-icon></button>
      <button mat-button (click)="cursor.set(today())">Today</button>
      <span class="spacer"></span>
      <div class="legend">
        @for (p of platformList; track p.id) { <span class="legend__item"><span class="dot" [style.background]="p.color"></span>{{ p.label }}</span> }
      </div>
      <mat-button-toggle-group [value]="mode()" (change)="mode.set($event.value)" hideSingleSelectionIndicator aria-label="Calendar view">
        <mat-button-toggle value="month">Month</mat-button-toggle>
        <mat-button-toggle value="week">Week</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
    <div class="cal" [class.cal--week]="mode() === 'week'" role="grid" [attr.aria-label]="title()">
      @for (d of dow; track d) { <div class="cal__dow" role="columnheader">{{ d }}</div> }
      @for (c of cells(); track c.date) {
        <div class="cal__cell" role="gridcell" [class.cal__cell--out]="!c.inMonth" [class.cal__cell--today]="c.date === today()" [class.cal__cell--past]="c.date < today()">
          <button class="cal__day" (click)="dayClick.emit(c.date)" [attr.aria-label]="'Schedule a post on ' + c.label" [matTooltip]="c.date >= today() ? 'Schedule a post' : ''">{{ c.day }}</button>
          @for (it of c.items.slice(0, mode() === 'week' ? 12 : 3); track it.id) {
            <button class="cal__item" [style.--pc]="platforms[it.platform].color" (click)="itemClick.emit(it)" [class.cal__item--published]="it.status === 'published'" [attr.aria-label]="platforms[it.platform].label + ': ' + it.title">
              <span class="dot" [style.background]="platforms[it.platform].color"></span>
              @if (mode() === 'week') { <span class="cal__time">{{ time(it) }}</span> }
              <span class="cal__title">{{ it.title }}</span>
            </button>
          }
          @if (mode() === 'month' && c.items.length > 3) { <span class="cal__more">+{{ c.items.length - 3 }} more</span> }
        </div>
      }
    </div>
  `,
  styles: `
    .cal-head { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-bottom: 12px; }
    .cal-head h3 { font-size: 16px; min-width: 170px; text-align: center; }
    .legend { display: flex; gap: 12px; flex-wrap: wrap; margin-right: 12px; }
    .legend__item { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
    .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    .cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--border); border-left: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
    .cal__dow { padding: 8px; font-size: 12px; font-weight: 600; color: var(--muted); border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); background: var(--surface-2); }
    .cal__cell { min-height: 108px; padding: 4px 6px 6px; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .cal--week .cal__cell { min-height: 300px; }
    .cal__cell--out { background: color-mix(in srgb, var(--surface-2) 60%, transparent); }
    .cal__cell--out .cal__day { opacity: 0.45; }
    .cal__cell--today { background: var(--brand-soft); }
    .cal__day { align-self: flex-start; border: 0; background: none; font: inherit; font-size: 12px; font-weight: 600; color: var(--text); width: 26px; height: 26px; border-radius: 50%; cursor: pointer; }
    .cal__day:hover { background: var(--surface-2); }
    .cal__cell--today .cal__day { background: var(--brand); color: #fff; }
    .cal__item { display: flex; align-items: center; gap: 5px; border: 0; border-left: 3px solid var(--pc); background: var(--surface-2); border-radius: 5px; padding: 3px 6px; font: inherit; font-size: 11.5px; color: var(--text); cursor: pointer; text-align: left; min-width: 0; }
    .cal__item:hover { background: var(--border); }
    .cal__item--published { opacity: 0.75; }
    .cal__title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cal__time { color: var(--muted); font-size: 10.5px; flex-shrink: 0; }
    .cal__more { font-size: 11px; color: var(--muted); padding-left: 4px; }
    @media (max-width: 760px) { .legend { display: none; } .cal__cell { min-height: 72px; } .cal__title { display: none; } }
  `,
})
export class ContentCalendar {
  readonly items = input.required<ContentItem[]>();
  readonly today = input.required<string>();
  readonly itemClick = output<ContentItem>();
  readonly dayClick = output<string>();
  readonly mode = signal<'month' | 'week'>('month');
  readonly cursor = signal<string>('');
  protected readonly dow = DOW;
  protected readonly platforms = PLATFORMS;
  protected readonly platformList = Object.entries(PLATFORMS).map(([id, p]) => ({ id, ...p }));

  private readonly anchor = computed(() => this.cursor() || this.today());

  protected readonly title = computed(() => {
    const [y, m] = this.anchor().split('-').map(Number);
    if (this.mode() === 'month') return `${MONTHS[m - 1]} ${y}`;
    const start = this.weekStart(this.anchor());
    return `${formatDate(start, 'short')} – ${formatDate(addDays(start, 6), 'short')} ${y}`;
  });

  protected readonly cells = computed(() => {
    const a = this.anchor();
    const byDate = new Map<string, ContentItem[]>();
    for (const it of this.items()) {
      const at = it.scheduledAt ?? it.publishedAt;
      if (!at) continue;
      const k = dateOf(at);
      byDate.set(k, [...(byDate.get(k) ?? []), it]);
    }
    byDate.forEach((v) => v.sort((x, y) => (x.scheduledAt ?? '').localeCompare(y.scheduledAt ?? '')));
    const month = a.slice(0, 7);
    let start: string;
    let n: number;
    if (this.mode() === 'week') { start = this.weekStart(a); n = 7; }
    else { start = this.weekStart(`${month}-01`); n = 42; }
    return Array.from({ length: n }, (_, i) => {
      const date = addDays(start, i);
      return { date, day: Number(date.slice(8)), inMonth: this.mode() === 'week' || date.startsWith(month), label: formatDate(date), items: byDate.get(date) ?? [] };
    });
  });

  shift(dir: number) {
    const a = this.anchor();
    if (this.mode() === 'week') { this.cursor.set(addDays(a, dir * 7)); return; }
    const [y, m] = a.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + dir, 1));
    this.cursor.set(d.toISOString().slice(0, 10));
  }
  time(it: ContentItem) {
    return formatDate(it.scheduledAt ?? it.publishedAt, 'time');
  }
  private weekStart(date: string) {
    const dow = (new Date(toUtc(date)).getUTCDay() + 6) % 7;
    return addDays(date, -dow);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { addDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { pctChange } from '../../../core/metrics';
import { Keyword } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { NumPipe, formatDate, formatNum } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { downloadCsv, pageLoading, sum } from '../../../shared/util';
import { EmptyState, PageHeader, Skeleton } from '../../../shared/ui';

const PALETTE = ['#4f46e5', '#0d9488', '#f59e0b', '#e11d48', '#0ea5e9', '#a855f7'];

@Component({
  selector: 'app-seo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatSlideToggleModule, MatTooltipModule, PageHeader, KpiCard, Skeleton, EmptyState, AppChart, NumPipe],
  template: `
    <div class="page">
      <app-page-header code="MKT-07" title="Website & SEO" description="How customers find you on Google: impressions, clicks, rankings, top pages and the technical fixes that matter.">
        <span class="badge badge--grey"><mat-icon style="font-size:16px;width:16px;height:16px">sync</mat-icon>Search data · sample, 1-day delay</span>
      </app-page-header>

      @if (loading()) {
        <app-skeleton variant="kpis" [count]="4" /><app-skeleton variant="chart" />
      } @else {
        <div class="grid grid--kpi">
          @for (k of kpis(); track k.label) {
            <app-kpi-card [label]="k.label" [value]="k.value" [delta]="k.delta" [upIsGood]="k.upIsGood" [icon]="k.icon" [color]="k.color" [spark]="k.spark" hint="last 28 days vs previous" />
          }
        </div>

        <section class="card">
          <div class="card__head">
            <h2>Search performance<span class="sub">Organic impressions (bars) and clicks (line)</span></h2>
            <mat-button-toggle-group [value]="range()" (change)="range.set($event.value)" hideSingleSelectionIndicator aria-label="Range">
              <mat-button-toggle [value]="90">90 days</mat-button-toggle><mat-button-toggle [value]="365">12 months</mat-button-toggle><mat-button-toggle [value]="540">18 months</mat-button-toggle>
            </mat-button-toggle-group>
          </div>
          <app-chart type="bar" [labels]="trend().labels" [series]="trend().series" [height]="260" ariaLabel="Organic impressions and clicks over time" />
        </section>

        <div class="grid grid--2-1">
          <section class="card card--flush">
            <div class="toolbar">
              <h2 style="flex:1">Keywords <span class="muted small">· {{ keywords().length }} · tick up to 6 to compare</span></h2>
              <mat-slide-toggle [checked]="trackedOnly()" (change)="trackedOnly.set($event.checked)">Tracked only</mat-slide-toggle>
              <mat-form-field class="dense" style="width:200px"><mat-icon matPrefix>filter_list</mat-icon><input matInput placeholder="Filter keywords" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Filter keywords" /></mat-form-field>
              <button mat-icon-button (click)="export()" aria-label="Export keywords CSV" matTooltip="Export CSV"><mat-icon>download</mat-icon></button>
            </div>
            <div class="table-wrap kw">
              <table class="data">
                <thead><tr><th><span class="sr-only">Compare</span></th><th>Keyword</th><th class="num">Position</th><th class="num">Change</th><th class="num">Volume</th><th class="num">Difficulty</th><th class="num">CTR</th><th>Track</th></tr></thead>
                <tbody>
                  @for (k of keywords(); track k.id) {
                    <tr [class.selected]="selected().includes(k.id)">
                      <td><input type="checkbox" [checked]="selected().includes(k.id)" (change)="toggleSel(k.id)" [attr.aria-label]="'Compare ' + k.keyword" /></td>
                      <td class="cell-title">{{ k.keyword }}</td>
                      <td class="num">#{{ k.position }}</td>
                      <td class="num"><span [class.text-green]="k.change > 0" [class.text-red]="k.change < 0">{{ k.change > 0 ? '▲' : k.change < 0 ? '▼' : '–' }} {{ abs(k.change) }}</span></td>
                      <td class="num">{{ k.volume | num }}</td>
                      <td class="num"><span class="diff" [class.diff--hard]="k.difficulty >= 60" [class.diff--easy]="k.difficulty < 35">{{ k.difficulty }}</span></td>
                      <td class="num">{{ k.ctr }}%</td>
                      <td><button mat-icon-button (click)="api.toggleTrackKeyword(k.id)" [attr.aria-label]="(k.tracked ? 'Stop tracking ' : 'Track ') + k.keyword" [matTooltip]="k.tracked ? 'Tracked' : 'Track keyword'"><mat-icon [class.star]="k.tracked">{{ k.tracked ? 'star' : 'star_border' }}</mat-icon></button></td>
                    </tr>
                  }
                </tbody>
              </table>
              @if (!keywords().length) { <app-empty-state icon="search_off" title="No keywords match" text="Clear the filter or add a keyword to track." /> }
            </div>
            <form class="add" (ngSubmit)="add()">
              <mat-form-field class="dense" style="flex:1"><input matInput name="nk" [(ngModel)]="newKw" placeholder="Track a new keyword, e.g. pump service contract" aria-label="New keyword" /></mat-form-field>
              <button mat-flat-button type="submit" [disabled]="!newKw.trim()"><mat-icon>add</mat-icon>Track keyword</button>
            </form>
          </section>

          <section class="card">
            <div class="card__head"><h2>Ranking over time<span class="sub">Weekly position · lower is better</span></h2></div>
            @if (rankChart().series.length) {
              <app-chart type="line" [labels]="rankChart().labels" [series]="rankChart().series" yFormat="pos" [reverseY]="true" [height]="320" ariaLabel="Weekly ranking position for selected keywords" />
            } @else { <app-empty-state icon="show_chart" title="Pick keywords" text="Tick keywords in the table to compare their rankings." /> }
          </section>
        </div>

        <div class="grid grid--3">
          <section class="card card--flush" style="grid-column: span 2">
            <div class="card__head card__pad" style="margin:0"><h2>Top pages</h2></div>
            <div class="table-wrap">
              <table class="data">
                <thead><tr><th>Page</th><th class="num">Impressions</th><th class="num">Clicks</th><th class="num">CTR</th><th class="num">Avg. pos.</th><th>Meta description</th></tr></thead>
                <tbody>
                  @for (p of pages(); track p.url) {
                    <tr><td class="mono small">{{ p.url }}</td><td class="num">{{ p.impressions | num }}</td><td class="num">{{ p.clicks | num }}</td><td class="num">{{ p.ctr }}%</td><td class="num">{{ p.position }}</td>
                      <td>@if (p.metaDescription || fixedMeta()) { <span class="badge badge--green">OK</span> } @else { <span class="badge badge--red">Missing</span> }</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
          <section class="card">
            <div class="card__head"><h2>Technical health</h2></div>
            <div class="score">
              <svg viewBox="0 0 36 36" class="ring" role="img" [attr.aria-label]="'Health score ' + health().score + ' out of 100'">
                <path class="ring__bg" d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31" />
                <path class="ring__fg" [attr.stroke-dasharray]="health().score + ', 100'" d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31" />
              </svg>
              <div><strong class="score__n">{{ health().score }}</strong><span class="muted">/100</span><div class="small muted">{{ health().issues }} issues found</div></div>
            </div>
            <ul class="checks">
              @for (c of checks(); track c.id) {
                <li>
                  <mat-icon [class]="'st st--' + (c.fixed ? 'pass' : c.status)">{{ c.fixed || c.status === 'pass' ? 'check_circle' : c.status === 'warn' ? 'error' : 'cancel' }}</mat-icon>
                  <div><div>{{ c.label }}</div><div class="small muted">{{ c.fixed ? 'Fix scheduled with web team' : c.detail }}</div></div>
                </li>
              }
            </ul>
          </section>
        </div>

        <section class="card ai-card">
          <div class="card__head"><mat-icon class="ai-icon">auto_awesome</mat-icon><h2>AI suggestions<span class="sub">Ranked by expected traffic gain</span></h2><span class="badge badge--ai">Demo AI</span></div>
          <div class="sugs">
            @for (s of suggestions(); track s.id) {
              <div class="sug">
                <span class="badge" [class.badge--red]="s.impact === 'High'" [class.badge--amber]="s.impact === 'Medium'">{{ s.impact }}</span>
                <div style="flex:1"><strong>{{ s.title }}</strong><div class="small muted">{{ s.detail }}</div></div>
                @if (done()[s.id]) { <span class="badge badge--green">{{ done()[s.id] }}</span> }
                @else { <button mat-stroked-button (click)="act(s.id)">{{ s.button }}</button> }
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .toolbar { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    .kw { max-height: 460px; overflow-y: auto; }
    .star { color: #f59e0b; }
    .diff { display: inline-block; min-width: 28px; text-align: center; border-radius: 6px; padding: 0 6px; background: var(--amber-soft); color: var(--amber); font-weight: 600; font-size: 12px; }
    .diff--hard { background: var(--red-soft); color: var(--red); } .diff--easy { background: var(--green-soft); color: var(--green); }
    .add { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border); align-items: center; }
    .score { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; }
    .ring { width: 84px; height: 84px; }
    .ring__bg { fill: none; stroke: var(--surface-2); stroke-width: 3.5; }
    .ring__fg { fill: none; stroke: var(--accent); stroke-width: 3.5; stroke-linecap: round; transition: stroke-dasharray 0.5s; }
    .score__n { font-size: 30px; }
    .checks { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
    .checks li { display: flex; gap: 10px; font-size: 13px; }
    .st { font-size: 20px; width: 20px; height: 20px; }
    .st--pass { color: var(--green); } .st--warn { color: var(--amber); } .st--fail { color: var(--red); }
    .sugs { display: flex; flex-direction: column; gap: 10px; }
    .sug { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--border); border-radius: 10px; flex-wrap: wrap; }
    @media (max-width: 1180px) { .grid--3 > section { grid-column: auto !important; } }
  `,
})
export class Seo {
  protected readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  protected readonly loading = pageLoading();
  protected readonly range = signal(90);
  protected readonly q = signal('');
  protected readonly trackedOnly = signal(false);
  protected readonly selected = signal<string[]>([]);
  protected readonly done = signal<Record<string, string>>({});
  protected readonly fixedMeta = computed(() => !!this.api.state().seo.techChecks.find((c) => c.id === 'tc4')?.fixed);
  newKw = '';

  private readonly seo = computed(() => this.api.state().seo);
  protected readonly keywords = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.seo().keywords.filter((k) => (!q || k.keyword.toLowerCase().includes(q)) && (!this.trackedOnly() || k.tracked));
  });
  protected readonly pages = computed(() => this.seo().pages);
  protected readonly checks = computed(() => this.seo().techChecks);
  protected readonly health = computed(() => {
    const cs = this.checks();
    const score = Math.round(sum(cs, (c) => (c.fixed || c.status === 'pass' ? 100 : c.status === 'warn' ? 60 : 20)) / cs.length);
    return { score, issues: cs.filter((c) => !c.fixed && c.status !== 'pass').length };
  });

  constructor() {
    this.selected.set(this.api.state().seo.keywords.filter((k) => k.tracked).slice(0, 4).map((k) => k.id));
  }

  protected readonly kpis = computed(() => {
    const d = this.seo().daily;
    const n = d.length;
    const win = (a: number, b: number) => d.slice(a, b);
    const cur = win(n - 28, n);
    const prev = win(n - 56, n - 28);
    const s = (rows: typeof d, i: number) => sum(rows, (r) => r[i]);
    const ctr = (rows: typeof d) => (s(rows, 0) ? (s(rows, 1) / s(rows, 0)) * 100 : 0);
    const pos = (rows: typeof d) => s(rows, 2) / rows.length;
    return [
      { label: 'Impressions', value: formatNum(s(cur, 0)), delta: pctChange(s(cur, 0), s(prev, 0)), upIsGood: true, icon: 'visibility', color: '#4f46e5', spark: cur.map((r) => r[0]) },
      { label: 'Clicks', value: formatNum(s(cur, 1)), delta: pctChange(s(cur, 1), s(prev, 1)), upIsGood: true, icon: 'ads_click', color: '#0d9488', spark: cur.map((r) => r[1]) },
      { label: 'CTR', value: `${ctr(cur).toFixed(2)}%`, delta: pctChange(ctr(cur), ctr(prev)), upIsGood: true, icon: 'percent', color: '#f59e0b', spark: cur.map((r) => (r[0] ? (r[1] / r[0]) * 100 : 0)) },
      { label: 'Average position', value: pos(cur).toFixed(1), delta: pctChange(pos(cur), pos(prev)), upIsGood: false, icon: 'leaderboard', color: '#a855f7', spark: cur.map((r) => -r[2]) },
    ];
  });

  protected readonly trend = computed(() => {
    const d = this.seo().daily;
    const days = Math.min(this.range(), d.length);
    const start = d.length - days;
    const size = days > 120 ? 7 : 1;
    const labels: string[] = [];
    const imp: number[] = [];
    const clk: number[] = [];
    for (let i = start; i < d.length; i += size) {
      const chunk = d.slice(i, i + size);
      labels.push(formatDate(addDays(this.seo().dailyStart, i), days > 120 ? 'month' : 'short'));
      imp.push(sum(chunk, (r) => r[0]));
      clk.push(sum(chunk, (r) => r[1]));
    }
    return { labels, series: [{ label: 'Impressions', data: imp, color: '#a5b4fc', type: 'bar' as const }, { label: 'Clicks', data: clk, color: '#0d9488', type: 'line' as const, axis: 'y1' as const }] };
  });

  protected readonly rankChart = computed(() => {
    const ks = this.seo().keywords.filter((k) => this.selected().includes(k.id));
    const today = this.api.today();
    return {
      labels: Array.from({ length: 12 }, (_, i) => formatDate(addDays(today, -7 * (11 - i)), 'short')),
      series: ks.map((k, i) => ({ label: k.keyword, data: k.history, color: PALETTE[i % PALETTE.length] })),
    };
  });

  protected readonly suggestions = computed(() => {
    const missing = this.pages().filter((p) => !p.metaDescription).length;
    const k0 = this.seo().keywords.find((k) => k.id === 'K1');
    return [
      ...(this.fixedMeta() ? [] : [{ id: 's1', impact: 'High', title: `${missing} pages missing meta descriptions`, detail: 'Pages: /hi/products/pumps, /case-studies/pune-dairy, /service/amc. Adding them typically lifts CTR by 5–10%.', button: 'Generate & fix' }]),
      { id: 's2', impact: 'High', title: `Recover “${k0?.keyword ?? 'industrial pumps manufacturer'}” (now #${k0?.position ?? 9.6})`, detail: 'Vardhan Flowtech overtook us with a fresher page. Refresh the product page with 2026 specs, FAQs and a comparison table.', button: 'Create content task' },
      { id: 's3', impact: 'Medium', title: 'Add hreflang tags to Hindi pages', detail: 'Google may be showing English pages to Hindi searchers. 12 Hindi URLs affected.', button: 'Create dev task' },
      { id: 's4', impact: 'Medium', title: 'Target “pump efficiency calculator” (difficulty 19)', detail: 'No competitor ranks well. A simple calculator page could earn ~480 visits/month.', button: 'Create content brief' },
    ];
  });

  abs(n: number) { return Math.abs(n); }

  toggleSel(id: string) {
    this.selected.update((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 6 ? s : [...s, id]));
  }
  add() {
    const kw = this.newKw.trim();
    if (!kw) return;
    this.api.addKeyword(kw);
    const k = this.api.state().seo.keywords[0];
    this.selected.update((s) => [k.id, ...s].slice(0, 6));
    this.newKw = '';
    this.toast.show(`Now tracking “${kw}” – currently #${k.position}`);
  }
  act(id: string) {
    if (id === 's1') {
      this.api.fixTechCheck('tc4');
      this.toast.show('AI drafted 3 meta descriptions and sent them to the web team');
    } else {
      const title = { s2: 'Refresh “industrial pumps manufacturer” page', s3: 'Add hreflang tags to Hindi pages', s4: 'Brief: pump efficiency calculator page' }[id as 's2' | 's3' | 's4'];
      this.api.createTask({ title, detail: 'Created from SEO AI suggestions', owner: 'u-exec2', due: addDays(this.api.today(), 5), source: 'Website & SEO' });
      if (id === 's3') this.api.fixTechCheck('tc8');
      this.toast.show(`Task created: ${title}`);
    }
    this.done.update((d) => ({ ...d, [id]: id === 's1' ? 'Fixed' : 'Task created' }));
  }
  export() {
    downloadCsv('keywords.csv', ['Keyword', 'Position', 'Change', 'Volume', 'Difficulty', 'CTR %', 'Tracked'], this.keywords().map((k: Keyword) => [k.keyword, k.position, k.change, k.volume, k.difficulty, k.ctr, k.tracked ? 'yes' : 'no']));
    this.toast.show('keywords.csv downloaded');
  }
}

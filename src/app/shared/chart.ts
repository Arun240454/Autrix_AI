import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { ChartConfiguration, ChartDataset, ChartType, TooltipItem } from 'chart.js';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { ThemeService } from '../core/theme.service';
import { formatInr, formatNum } from './format';

export interface Series {
  label: string;
  data: (number | null)[];
  color: string;
  type?: 'line' | 'bar';
  axis?: 'y' | 'y1';
  fill?: boolean;
  dashed?: boolean;
  stack?: string;
}
export type ValueFormat = 'inr' | 'num' | 'pct' | 'x' | 'pos';

const fmt = (f: ValueFormat, v: number) =>
  f === 'inr' ? formatInr(v) : f === 'pct' ? `${v.toFixed(1)}%` : f === 'x' ? `${v.toFixed(1)}×` : f === 'pos' ? `#${v.toFixed(1)}` : formatNum(v);

/**
 * Theme-aware wrapper around ng2-charts. Chart.js is registered here (not at the root)
 * so it only ships in the lazy chunks of screens that draw charts.
 */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseChartDirective],
  providers: [provideCharts(withDefaultRegisterables())],
  template: `
    <div class="chart-box" [style.height.px]="height()" role="img" [attr.aria-label]="ariaLabel()">
      <canvas baseChart [type]="chartType()" [data]="config().data" [options]="config().options" (chartClick)="onClick($event)"></canvas>
    </div>
  `,
  styles: `.chart-box { position: relative; width: 100%; } canvas { max-width: 100%; }`,
})
export class AppChart {
  private readonly theme = inject(ThemeService);

  readonly type = input<'line' | 'bar' | 'doughnut' | 'pie' | 'bubble'>('line');
  readonly labels = input<string[]>([]);
  readonly series = input<Series[]>([]);
  readonly bubbles = input<{ label: string; color: string; data: { x: number; y: number; r: number }[] }[]>([]);
  readonly height = input(260);
  readonly ariaLabel = input('Chart');
  readonly stacked = input(false);
  readonly horizontal = input(false);
  readonly sparkline = input(false);
  readonly legend = input(true);
  readonly yFormat = input<ValueFormat>('num');
  readonly y1Format = input<ValueFormat>('num');
  readonly reverseY = input(false);
  readonly cutout = input('68%');
  /** Slice colours for doughnut / pie charts. */
  readonly colors = input<string[]>([]);
  readonly pointClick = output<number>();

  readonly chartType = computed<ChartType>(() => this.type());

  readonly config = computed<ChartConfiguration>(() => {
    const t = this.theme.chart();
    const type = this.type();
    const round = type === 'doughnut' || type === 'pie';
    const spark = this.sparkline();
    const yFmt = this.yFormat();
    const y1Fmt = this.y1Format();
    const hasY1 = this.series().some((s) => s.axis === 'y1');

    let datasets: ChartDataset[];
    if (type === 'bubble') {
      datasets = this.bubbles().map((b) => ({ label: b.label, data: b.data, backgroundColor: b.color + 'b3', borderColor: b.color, type: 'bubble' }) as ChartDataset);
    } else if (round) {
      const s = this.series()[0];
      datasets = s
        ? [{ label: s.label, data: s.data, backgroundColor: this.colors().length ? this.colors() : [s.color], borderColor: t.surface, borderWidth: 2 } as ChartDataset]
        : [];
    } else {
      datasets = this.series().map((s) => {
        const dsType = s.type ?? (type as 'line' | 'bar');
        return {
          type: dsType,
          label: s.label,
          data: s.data,
          borderColor: s.color,
          backgroundColor: dsType === 'bar' ? s.color + (this.stacked() ? 'e6' : 'cc') : s.fill ? s.color + '22' : s.color,
          fill: !!s.fill,
          tension: 0.35,
          borderWidth: spark ? 1.6 : 2,
          pointRadius: spark ? 0 : dsType === 'line' ? 0 : undefined,
          pointHoverRadius: 4,
          borderDash: s.dashed ? [5, 4] : undefined,
          borderRadius: dsType === 'bar' ? 4 : undefined,
          maxBarThickness: 34,
          yAxisID: s.axis ?? 'y',
          stack: s.stack,
          order: dsType === 'line' ? 0 : 1,
        } as ChartDataset;
      });
    }

    const formatFor = (axis: string) => (axis === 'y1' ? y1Fmt : yFmt);
    const tooltipLabel = (ctx: TooltipItem<ChartType>) => {
      if (round) {
        const total = (ctx.dataset.data as number[]).reduce((a, b) => a + b, 0);
        const v = ctx.parsed as number;
        return ` ${ctx.label}: ${fmt(yFmt, v)} (${total ? ((v / total) * 100).toFixed(0) : 0}%)`;
      }
      if (type === 'bubble') return ` ${ctx.dataset.label}`;
      const axis = (ctx.dataset as { yAxisID?: string }).yAxisID ?? 'y';
      const raw = this.horizontal() ? (ctx.parsed as { x: number }).x : (ctx.parsed as { y: number }).y;
      return ` ${ctx.dataset.label}: ${fmt(formatFor(axis), raw)}`;
    };

    const axisCommon = { grid: { color: t.grid }, border: { display: false }, ticks: { color: t.muted, font: { size: 11 } } };
    const valueAxis = (f: ValueFormat, position: 'left' | 'right' = 'left') => ({
      ...axisCommon,
      position,
      stacked: this.stacked(),
      reverse: this.reverseY(),
      beginAtZero: !this.reverseY(),
      ticks: { ...axisCommon.ticks, maxTicksLimit: 6, callback: (v: string | number) => fmt(f, Number(v)) },
      grid: position === 'right' ? { display: false } : axisCommon.grid,
    });

    const options: ChartConfiguration['options'] = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450 },
      interaction: { mode: round || type === 'bubble' ? 'nearest' : 'index', intersect: round || type === 'bubble' },
      indexAxis: this.horizontal() ? 'y' : 'x',
      plugins: {
        legend: { display: this.legend() && !spark, position: round ? 'right' : 'bottom', labels: { color: t.text, usePointStyle: true, boxWidth: 8, padding: 14, font: { size: 12 } } },
        tooltip: { enabled: !spark, backgroundColor: '#111827', padding: 10, cornerRadius: 8, callbacks: { label: tooltipLabel } },
      },
      ...(round ? { cutout: type === 'doughnut' ? this.cutout() : undefined } : {}),
      scales: round
        ? {}
        : spark
          ? { x: { display: false }, y: { display: false, beginAtZero: false } }
          : type === 'bubble'
            ? { x: { ...axisCommon, title: { display: true, text: 'Search volume', color: t.muted } }, y: { ...axisCommon, title: { display: true, text: 'Difficulty', color: t.muted } } }
            : this.horizontal()
              ? { x: { ...valueAxis(yFmt), position: 'bottom' as const }, y: { ...axisCommon, stacked: this.stacked(), grid: { display: false } } }
              : {
                  x: { ...axisCommon, stacked: this.stacked(), grid: { display: false }, ticks: { ...axisCommon.ticks, maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } },
                  y: valueAxis(yFmt),
                  ...(hasY1 ? { y1: valueAxis(y1Fmt, 'right') } : {}),
                },
    } as ChartConfiguration['options'];

    return { type, data: { labels: this.labels(), datasets }, options } as ChartConfiguration;
  });

  onClick(e: { active?: object[] }) {
    const first = e.active?.[0] as { index?: number } | undefined;
    if (first?.index !== undefined) this.pointClick.emit(first.index);
  }
}

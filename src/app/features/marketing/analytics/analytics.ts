import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { addDays, diffDays, monthKey } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { AttributionModel, CHANNELS, attribute, byChannel, campaignTotals, channelMeta, forEachDay, totalsFor } from '../../../core/metrics';
import { ChannelId } from '../../../core/models';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { ExplainDialog } from '../../../shared/dialogs';
import { InrPipe, NumPipe, formatDate, formatInr, formatNum } from '../../../shared/format';
import { downloadCsv, pageLoading, sum } from '../../../shared/util';
import { ChannelChip, PageHeader, Skeleton } from '../../../shared/ui';

const MODEL_LABEL: Record<AttributionModel, string> = { first: 'First touch', last: 'Last touch', linear: 'Linear' };

@Component({
  selector: 'app-analytics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatSelectModule, MatTooltipModule, PageHeader, Skeleton, AppChart, ChannelChip, InrPipe, NumPipe],
  templateUrl: './analytics.html',
  styles: `
    .range { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .range mat-form-field { width: 150px; }
    .funnel { display: flex; flex-direction: column; gap: 6px; }
    .fstep { display: grid; grid-template-columns: 110px 1fr 140px; gap: 12px; align-items: center; }
    .fbar { height: 34px; border-radius: 8px; background: linear-gradient(90deg, var(--brand), var(--accent)); display: flex; align-items: center; padding: 0 10px; color: #fff; font-weight: 600; font-size: 13px; min-width: 64px; transition: width 0.5s; }
    .fdrop { font-size: 12px; color: var(--muted); }
    .fdrop strong { color: var(--text); }
    .path { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .path .mat-icon { font-size: 14px; width: 14px; height: 14px; color: var(--muted); }
    .total-row td { font-weight: 700; background: var(--surface-2); }
    @media (max-width: 700px) { .fstep { grid-template-columns: 80px 1fr; } .fdrop { grid-column: 2; } }
  `,
})
export class Analytics {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly loading = pageLoading();
  protected readonly modelLabel = MODEL_LABEL;

  protected readonly preset = signal<string>('90');
  protected readonly to = signal(addDays(this.api.today(), -1));
  protected readonly from = signal(addDays(this.api.today(), -90));
  protected readonly model = signal<AttributionModel>('linear');
  protected readonly maxDate = addDays(this.api.today(), -1);
  protected readonly minDate = this.api.state().meta.historyStart;

  setPreset(p: string) {
    this.preset.set(p);
    if (p === 'custom') return;
    const end = addDays(this.api.today(), -1);
    this.to.set(end);
    if (p === 'ytd') {
      const [y, m] = this.api.today().split('-').map(Number);
      this.from.set(`${m >= 4 ? y : y - 1}-04-01`); // Indian financial year starts in April
    } else this.from.set(addDays(end, -(Number(p) - 1)));
  }
  setFrom(v: string) { if (v) { this.from.set(v); this.preset.set('custom'); } }
  setTo(v: string) { if (v) { this.to.set(v); this.preset.set('custom'); } }

  private readonly campaigns = computed(() => this.api.state().campaigns);
  protected readonly totals = computed(() => totalsFor(this.campaigns(), this.from(), this.to()));
  protected readonly days = computed(() => diffDays(this.from(), this.to()) + 1);

  protected readonly attribution = computed(() => {
    const months: string[] = [];
    let d = this.from();
    while (d <= this.to()) { const k = monthKey(d); if (!months.includes(k)) months.push(k); d = addDays(d, 1); }
    const perMonth = months.map((mk) => {
      const last = Object.fromEntries(CHANNELS.map((c) => [c.id, 0])) as Record<ChannelId, number>;
      for (const c of this.campaigns()) forEachDay(c, this.from(), this.to(), (date, row) => { if (date.startsWith(mk)) last[c.channel] += row[4]; });
      return attribute(last, this.api.state().analytics.journeys, this.model());
    });
    const totalByChannel = CHANNELS.map((c) => ({ c, value: sum(perMonth, (m) => m[c.id]) })).sort((a, b) => b.value - a.value);
    const lastTouch = byChannel(this.campaigns(), this.from(), this.to());
    return {
      labels: months.map((m) => formatDate(m + '-01', 'month')),
      series: CHANNELS.map((c) => ({ label: c.label, data: perMonth.map((m) => Math.round(m[c.id])), color: c.color, stack: 'rev' })),
      byChannel: totalByChannel,
      shift: totalByChannel.map((r) => ({ ...r, last: lastTouch[r.c.id].revenue })),
    };
  });

  protected readonly funnel = computed(() => {
    const t = this.totals();
    const r = this.api.state().meta.funnelRatios;
    const qualified = Math.round(t.leads * r.qualified);
    const proposal = Math.round(qualified * r.proposal);
    const won = Math.round(proposal * r.won);
    const steps = [
      { label: 'Impressions', value: t.impressions }, { label: 'Clicks', value: t.clicks }, { label: 'Leads', value: t.leads },
      { label: 'Qualified', value: qualified }, { label: 'Proposal', value: proposal }, { label: 'Won', value: won },
    ];
    return steps.map((s, i) => {
      const prev = i ? steps[i - 1].value : s.value;
      const conv = prev ? (s.value / prev) * 100 : 100;
      // log scale for width so the tiny bottom of the funnel stays visible
      const width = Math.max(8, (Math.log10(Math.max(1, s.value)) / Math.log10(Math.max(10, steps[0].value))) * 100);
      return { ...s, conv, drop: 100 - conv, width, i };
    });
  });

  protected readonly paths = computed(() => {
    const js = this.api.state().analytics.journeys;
    const total = sum(js, (j) => j.weight);
    const won = this.funnel()[5].value;
    const revenue = this.totals().revenue;
    return [...js].sort((a, b) => b.weight - a.weight).map((j) => ({
      path: j.path.map((p) => channelMeta(p)), conversions: Math.round((won * j.weight) / total), share: (j.weight / total) * 100,
      revenue: (revenue * j.weight) / total, touches: j.path.length,
    }));
  });

  protected readonly channelRows = computed(() => {
    const ch = byChannel(this.campaigns(), this.from(), this.to());
    return CHANNELS.map((c) => ({ c, t: ch[c.id], roi: ch[c.id].spend ? ((ch[c.id].revenue - ch[c.id].spend) / ch[c.id].spend) * 100 : 0 })).sort((a, b) => b.t.revenue - a.t.revenue);
  });

  protected readonly campaignRows = computed(() =>
    this.campaigns().map((c) => {
      const t = campaignTotals(c, this.from(), this.to());
      return { c, t, roi: t.spend ? ((t.revenue - t.spend) / t.spend) * 100 : 0 };
    }).filter((r) => r.t.spend > 0).sort((a, b) => b.t.revenue - a.t.revenue));

  protected readonly roasChart = computed(() => {
    const rows = this.channelRows().filter((r) => r.t.spend > 0);
    return { labels: rows.map((r) => r.c.label), series: [{ label: 'ROAS', data: rows.map((r) => +r.t.roas.toFixed(2)), color: '#0d9488' }] };
  });

  // ---------- explain ----------
  explain(kind: 'attribution' | 'funnel' | 'roas' | 'paths') {
    const range = `${formatDate(this.from())} – ${formatDate(this.to())}`;
    let paragraphs: string[];
    let title: string;
    if (kind === 'attribution') {
      const a = this.attribution();
      const top = a.byChannel[0];
      const gainer = [...a.shift].sort((x, y) => (y.value - y.last) - (x.value - x.last))[0];
      title = `Explain: ${MODEL_LABEL[this.model()]} attribution`;
      paragraphs = [
        `This chart splits ${formatInr(this.totals().revenue)} of won revenue (${range}) across channels, month by month, using the ${MODEL_LABEL[this.model()].toLowerCase()} model.`,
        `${top.c.label} gets the most credit: ${formatInr(top.value)} (${((top.value / this.totals().revenue) * 100).toFixed(0)}%).`,
        this.model() === 'last'
          ? 'Last touch gives all credit to the final interaction before the deal — usually Google Search or Email. It under-values channels that start conversations, like LinkedIn and SEO.'
          : `Compared with last touch, ${gainer.c.label} gains ${formatInr(gainer.value - gainer.last)} of credit — it often starts journeys that close through other channels. Cutting it would hurt more than last-touch numbers suggest.`,
        'Total revenue is identical in every model; only the split changes.',
      ];
    } else if (kind === 'funnel') {
      const f = this.funnel();
      const worst = f.slice(1).sort((a, b) => b.drop - a.drop)[0];
      title = 'Explain: marketing funnel';
      paragraphs = [
        `From ${formatNum(f[0].value)} impressions we got ${formatNum(f[2].value)} leads and an estimated ${f[5].value} won deals (${range}).`,
        `The biggest relative drop is ${f[worst.i - 1].label} → ${worst.label} (${worst.drop.toFixed(1)}% lost). That is normal for ad impressions, so the more useful number is lead → qualified: ${f[3].conv.toFixed(0)}%.`,
        `Improving lead → qualified by 5 points (better forms, faster first call) would add about ${Math.round(f[2].value * 0.05 * 0.41 * 0.37)} won deals in a period like this.`,
      ];
    } else if (kind === 'roas') {
      const rows = this.channelRows().filter((r) => r.t.spend > 0);
      const best = [...rows].sort((a, b) => b.t.roas - a.t.roas)[0];
      const worst = [...rows].sort((a, b) => a.t.roas - b.t.roas)[0];
      title = 'Explain: return on ad spend';
      paragraphs = [
        `ROAS is revenue ÷ spend. Across all channels it is ${this.totals().roas.toFixed(1)}× for ${range}: every ₹1 spent returned ${formatInr(this.totals().roas)}.`,
        `${best.c.label} leads at ${best.t.roas.toFixed(1)}× (it is cheap to run, so even modest revenue gives a high ratio). ${worst.c.label} is lowest at ${worst.t.roas.toFixed(1)}×.`,
        'Use ROAS together with volume: a 20× channel that brings in ₹4L matters less than a 6× channel that brings in ₹3Cr.',
      ];
    } else {
      const p = this.paths()[0];
      title = 'Explain: conversion paths';
      paragraphs = [
        `The most common winning journey is ${p.path.map((x) => x.short).join(' → ')}, behind ${p.share.toFixed(0)}% of conversions.`,
        `${(sum(this.paths().filter((x) => x.touches > 1), (x) => x.share)).toFixed(0)}% of deals involve more than one channel — which is why multi-touch attribution matters for budget decisions.`,
      ];
    }
    this.dialog.open(ExplainDialog, { data: { title, paragraphs }, width: '560px' });
  }

  // ---------- exports ----------
  exportAttribution() {
    const a = this.attribution();
    downloadCsv(`attribution-${this.model()}.csv`, ['Channel', `${MODEL_LABEL[this.model()]} revenue (INR)`, 'Last-touch revenue (INR)'], a.shift.map((r) => [r.c.label, Math.round(r.value), Math.round(r.last)]));
    this.toast.show('attribution CSV downloaded');
  }
  exportFunnel() {
    downloadCsv('funnel.csv', ['Stage', 'Count', 'Conversion from previous %', 'Drop-off %'], this.funnel().map((f) => [f.label, f.value, f.conv.toFixed(1), f.drop.toFixed(1)]));
    this.toast.show('funnel.csv downloaded');
  }
  exportPaths() {
    downloadCsv('conversion-paths.csv', ['Journey', 'Conversions', 'Share %', 'Revenue (INR)'], this.paths().map((p) => [p.path.map((x) => x.label).join(' > '), p.conversions, p.share.toFixed(1), Math.round(p.revenue)]));
    this.toast.show('conversion-paths.csv downloaded');
  }
  exportChannels() {
    downloadCsv('revenue-by-channel.csv', ['Channel', 'Spend', 'Revenue', 'ROI %', 'ROAS', 'Leads', 'CPL'], this.channelRows().map((r) => [r.c.label, r.t.spend, r.t.revenue, r.roi.toFixed(0), r.t.roas.toFixed(2), r.t.leads, Math.round(r.t.cpl)]));
    this.toast.show('revenue-by-channel.csv downloaded');
  }
  exportCampaigns() {
    downloadCsv('revenue-by-campaign.csv', ['Campaign', 'Channel', 'Spend', 'Revenue', 'ROI %', 'ROAS', 'Leads'], this.campaignRows().map((r) => [r.c.name, r.c.channel, r.t.spend, r.t.revenue, r.roi.toFixed(0), r.t.roas.toFixed(2), r.t.leads]));
    this.toast.show('revenue-by-campaign.csv downloaded');
  }
  openCampaign(id: string) {
    this.router.navigate(['/marketing/campaigns', id]);
  }
}

import { addDays, diffDays } from './dates';
import { Campaign, ChannelId, DailyTuple, Health, ISODate, Journey, Totals } from './models';

export const CHANNELS: { id: ChannelId; label: string; short: string; color: string; icon: string }[] = [
  { id: 'google', label: 'Google Ads', short: 'Google', color: '#4f46e5', icon: 'search' },
  { id: 'meta', label: 'Meta Ads', short: 'Meta', color: '#0ea5e9', icon: 'thumb_up' },
  { id: 'linkedin', label: 'LinkedIn Ads', short: 'LinkedIn', color: '#0d9488', icon: 'work' },
  { id: 'email', label: 'Email', short: 'Email', color: '#f59e0b', icon: 'mail' },
  { id: 'whatsapp', label: 'WhatsApp', short: 'WhatsApp', color: '#22c55e', icon: 'chat' },
  { id: 'seo', label: 'SEO / Organic', short: 'SEO', color: '#a855f7', icon: 'travel_explore' },
];
export const channelMeta = (id: ChannelId) => CHANNELS.find((c) => c.id === id)!;

export function emptyTotals(): Totals {
  return { spend: 0, impressions: 0, clicks: 0, leads: 0, revenue: 0, ctr: 0, cpc: 0, cpl: 0, roas: 0 };
}

export function finalize(t: Totals): Totals {
  t.ctr = t.impressions ? (t.clicks / t.impressions) * 100 : 0;
  t.cpc = t.clicks ? t.spend / t.clicks : 0;
  t.cpl = t.leads ? t.spend / t.leads : 0;
  t.roas = t.spend ? t.revenue / t.spend : 0;
  return t;
}

function add(t: Totals, d: DailyTuple) {
  t.spend += d[0]; t.impressions += d[1]; t.clicks += d[2]; t.leads += d[3]; t.revenue += d[4];
}

/** Iterate the daily rows of a campaign that fall within [from, to] (inclusive). */
export function forEachDay(c: Campaign, from: ISODate | null, to: ISODate | null, fn: (date: ISODate, row: DailyTuple) => void) {
  const startOffset = from ? Math.max(0, diffDays(c.startDate, from)) : 0;
  const endOffset = to ? Math.min(c.daily.length - 1, diffDays(c.startDate, to)) : c.daily.length - 1;
  for (let i = startOffset; i <= endOffset; i++) fn(addDays(c.startDate, i), c.daily[i]);
}

export function campaignTotals(c: Campaign, from: ISODate | null = null, to: ISODate | null = null): Totals {
  const t = emptyTotals();
  forEachDay(c, from, to, (_d, row) => add(t, row));
  return finalize(t);
}

export function totalsFor(campaigns: Campaign[], from: ISODate | null = null, to: ISODate | null = null): Totals {
  const t = emptyTotals();
  for (const c of campaigns) forEachDay(c, from, to, (_d, row) => add(t, row));
  return finalize(t);
}

export function byChannel(campaigns: Campaign[], from: ISODate | null, to: ISODate | null): Record<ChannelId, Totals> {
  const out = {} as Record<ChannelId, Totals>;
  for (const ch of CHANNELS) out[ch.id] = totalsFor(campaigns.filter((c) => c.channel === ch.id), from, to);
  return out;
}

/** One entry per date in range with summed metrics. */
export function dailySeries(campaigns: Campaign[], from: ISODate, to: ISODate): { date: ISODate; t: Totals }[] {
  const n = diffDays(from, to) + 1;
  const rows = Array.from({ length: n }, (_, i) => ({ date: addDays(from, i), t: emptyTotals() }));
  for (const c of campaigns) forEachDay(c, from, to, (date, row) => add(rows[diffDays(from, date)].t, row));
  rows.forEach((r) => finalize(r.t));
  return rows;
}

/** Group a daily series into buckets of `size` days (e.g. weekly). */
export function bucket(series: { date: ISODate; t: Totals }[], size: number) {
  const out: { date: ISODate; t: Totals }[] = [];
  for (let i = 0; i < series.length; i += size) {
    const t = emptyTotals();
    series.slice(i, i + size).forEach((r) => {
      t.spend += r.t.spend; t.impressions += r.t.impressions; t.clicks += r.t.clicks; t.leads += r.t.leads; t.revenue += r.t.revenue;
    });
    out.push({ date: series[i].date, t: finalize(t) });
  }
  return out;
}

export function pctChange(current: number, previous: number): number {
  if (!previous) return 0;
  return ((current - previous) / previous) * 100;
}

export function flightProgress(c: Campaign, today: ISODate): number {
  const total = diffDays(c.startDate, c.endDate) + 1;
  const elapsed = Math.min(total, Math.max(0, diffDays(c.startDate, today)));
  return total > 0 ? elapsed / total : 0;
}

/** Health: pacing (spend% vs time%) for live campaigns, ROAS for finished ones. */
export function campaignHealth(c: Campaign, today: ISODate): Health {
  const t = campaignTotals(c);
  if (c.status === 'scheduled') return c.approval === 'rejected' ? 'red' : c.approval === 'pending' ? 'amber' : 'green';
  const roas = t.roas;
  if (c.status === 'active') {
    const time = flightProgress(c, today);
    const spendPct = c.budget ? t.spend / c.budget : 0;
    const pacing = time > 0 ? spendPct / time : 0;
    if (pacing > 1.4 || roas < 1) return 'red';
    if (pacing > 1.15 || roas < 2.5) return 'amber';
    return 'green';
  }
  if (roas < 1) return 'red';
  if (roas < 2.5) return 'amber';
  return 'green';
}

export function healthReason(c: Campaign, today: ISODate): string {
  const t = campaignTotals(c);
  const h = campaignHealth(c, today);
  if (c.status === 'scheduled') return c.approval === 'pending' ? 'Waiting for budget approval' : c.approval === 'rejected' ? 'Budget rejected' : 'Ready to launch';
  if (c.status === 'active') {
    const time = flightProgress(c, today) * 100;
    const spend = c.budget ? (t.spend / c.budget) * 100 : 0;
    if (h === 'red' && spend > time) return `${spend.toFixed(0)}% of budget spent with ${time.toFixed(0)}% of flight elapsed`;
    if (h !== 'green' && t.roas < 2.5) return `ROAS ${t.roas.toFixed(1)}× is below the 2.5× target`;
    return `Pacing on track · ROAS ${t.roas.toFixed(1)}×`;
  }
  return `Closed with ROAS ${t.roas.toFixed(1)}×`;
}

export type AttributionModel = 'first' | 'last' | 'linear';

/**
 * Converts last-touch revenue (what campaigns record) into another attribution model
 * using observed journeys. Totals are preserved, so every model reconciles.
 */
export function attribute(lastTouch: Record<ChannelId, number>, journeys: Journey[], model: AttributionModel): Record<ChannelId, number> {
  const out = Object.fromEntries(CHANNELS.map((c) => [c.id, 0])) as Record<ChannelId, number>;
  if (model === 'last') return { ...out, ...lastTouch };
  for (const ch of CHANNELS) {
    const ending = journeys.filter((j) => j.path[j.path.length - 1] === ch.id);
    const weight = ending.reduce((s, j) => s + j.weight, 0);
    const rev = lastTouch[ch.id] ?? 0;
    if (!weight) { out[ch.id] += rev; continue; }
    for (const j of ending) {
      const share = (rev * j.weight) / weight;
      if (model === 'first') out[j.path[0]] += share;
      else j.path.forEach((p) => (out[p] += share / j.path.length));
    }
  }
  return out;
}

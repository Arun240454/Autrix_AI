import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { weeklyStory } from '../../../core/ai-engine';
import { addDays, dateOf } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { CHANNELS, byChannel, campaignHealth, campaignTotals, dailySeries, healthReason, pctChange, totalsFor } from '../../../core/metrics';
import { SessionService } from '../../../core/session.service';
import { AppChart } from '../../../shared/chart';
import { AppDatePipe, InrPipe, NumPipe, formatDate, formatInr, formatNum } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { pageLoading, sum } from '../../../shared/util';
import { ChannelChip, HealthBadge, PageHeader, PlatformChip, Skeleton } from '../../../shared/ui';

@Component({
  selector: 'app-command-centre',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatTooltipModule, RouterLink, PageHeader, KpiCard, AppChart, Skeleton, HealthBadge, ChannelChip, PlatformChip, InrPipe, NumPipe, AppDatePipe],
  templateUrl: './command-centre.html',
  styleUrl: './command-centre.scss',
})
export class CommandCentre {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly loading = pageLoading();
  protected readonly range = signal<30 | 90>(30);
  protected readonly showSources = signal(false);

  private readonly s = this.api.state;
  private readonly to = computed(() => addDays(this.api.today(), -1));
  protected readonly user = computed(() => this.s().users.find((u) => u.id === this.session.userId())!);

  private readonly cur = computed(() => totalsFor(this.s().campaigns, addDays(this.to(), -29), this.to()));
  private readonly prev = computed(() => totalsFor(this.s().campaigns, addDays(this.to(), -59), addDays(this.to(), -30)));
  private readonly spark = computed(() => dailySeries(this.s().campaigns, addDays(this.to(), -29), this.to()));

  protected readonly kpis = computed(() => {
    const c = this.cur();
    const p = this.prev();
    const today = this.api.today();
    const leads = this.s().leads;
    const open = leads.filter((l) => !['won', 'lost'].includes(l.stage));
    const created = (from: number, to: number) => sum(leads.filter((l) => l.createdAt > addDays(today, -from) && l.createdAt <= addDays(today, -to)), (l) => l.value);
    const pub = (from: number, to: number) => this.s().content.filter((x) => x.metrics && x.publishedAt && dateOf(x.publishedAt) > addDays(today, -from) && dateOf(x.publishedAt) <= addDays(today, -to));
    const er = (items: ReturnType<typeof pub>) => {
      const reach = sum(items, (x) => x.metrics!.reach);
      return reach ? (sum(items, (x) => x.metrics!.likes + x.metrics!.comments + x.metrics!.shares) / reach) * 100 : 0;
    };
    const erNow = er(pub(30, 0));
    const erPrev = er(pub(60, 30));
    const sp = this.spark();
    return [
      { label: 'Marketing spend', value: formatInr(c.spend), delta: pctChange(c.spend, p.spend), upIsGood: false, icon: 'payments', color: '#4f46e5', link: '/marketing/campaigns', locked: !this.session.canSeeBudget(), spark: sp.map((d) => d.t.spend) },
      { label: 'Leads', value: formatNum(c.leads), delta: pctChange(c.leads, p.leads), upIsGood: true, icon: 'person_add', color: '#0d9488', link: '/marketing/leads', locked: false, spark: sp.map((d) => d.t.leads) },
      { label: 'Cost per lead', value: formatInr(c.cpl), delta: pctChange(c.cpl, p.cpl), upIsGood: false, icon: 'price_check', color: '#f59e0b', link: '/marketing/analytics', locked: false, spark: sp.map((d) => (d.t.leads ? d.t.spend / d.t.leads : 0)) },
      { label: 'Open pipeline', value: formatInr(sum(open, (l) => l.value)), delta: pctChange(created(30, 0), created(60, 30)), upIsGood: true, icon: 'account_balance_wallet', color: '#a855f7', link: '/marketing/leads', locked: false, hint: 'new pipeline vs prev. 30 days', spark: [] as number[] },
      { label: 'ROAS', value: `${c.roas.toFixed(1)}×`, delta: pctChange(c.roas, p.roas), upIsGood: true, icon: 'trending_up', color: '#22c55e', link: '/marketing/analytics', locked: !this.session.canSeeBudget(), spark: sp.map((d) => d.t.roas) },
      { label: 'Social engagement', value: `${erNow.toFixed(1)}%`, delta: pctChange(erNow, erPrev), upIsGood: true, icon: 'favorite', color: '#e11d48', link: '/marketing/social', locked: false, hint: 'engagement rate vs prev.', spark: [] as number[] },
    ];
  });

  protected readonly perf = computed(() => {
    const days = this.range();
    const series = dailySeries(this.s().campaigns, addDays(this.to(), -(days - 1)), this.to());
    const grouped = days === 90 ? weekly(series) : series;
    return {
      labels: grouped.map((d) => formatDate(d.date, 'short')),
      series: [
        { label: 'Leads', data: grouped.map((d) => d.t.leads), color: '#0d9488', type: 'bar' as const },
        ...(this.session.canSeeBudget() ? [{ label: 'Spend', data: grouped.map((d) => d.t.spend), color: '#4f46e5', type: 'line' as const, axis: 'y1' as const }] : []),
      ],
      totals: totalsFor(this.s().campaigns, addDays(this.to(), -(days - 1)), this.to()),
    };
  });

  protected readonly channels = computed(() => {
    const ch = byChannel(this.s().campaigns, addDays(this.to(), -29), this.to());
    const rows = CHANNELS.map((c) => ({ c, t: ch[c.id] })).sort((a, b) => b.t.leads - a.t.leads);
    const max = Math.max(...rows.map((r) => r.t.leads), 1);
    return rows.map((r) => ({ ...r, pct: (r.t.leads / max) * 100 }));
  });

  protected readonly topCampaigns = computed(() => {
    const today = this.api.today();
    return this.s().campaigns
      .filter((c) => c.daily.length)
      .map((c) => ({ c, t: campaignTotals(c, addDays(this.to(), -29), this.to()), health: campaignHealth(c, today), reason: healthReason(c, today) }))
      .filter((r) => r.t.leads > 0)
      .sort((a, b) => b.t.leads - a.t.leads)
      .slice(0, 5);
  });

  protected readonly calendar = computed(() => {
    const today = this.api.today();
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i);
      return {
        date,
        label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDate(date, 'short'),
        items: this.s().content.filter((c) => c.scheduledAt && dateOf(c.scheduledAt) === date && ['scheduled', 'approved', 'published'].includes(c.status)),
      };
    });
  });

  protected readonly story = computed(() => weeklyStory(this.s()));

  protected readonly briefing = computed(() => {
    const s = this.s();
    const pending = s.approvals.filter((a) => a.status === 'pending');
    const overdue = s.leads.filter((l) => l.nextFollowUp && l.nextFollowUp < this.api.today() && !['won', 'lost'].includes(l.stage));
    const risk = s.campaigns.filter((c) => c.status === 'active' && campaignHealth(c, this.api.today()) === 'red');
    return { pending, overdue, risk, newLeads: s.leads.filter((l) => l.createdAt === this.api.today()).length };
  });

  protected readonly greeting = computed(() => {
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()));
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  open(link: string) {
    this.router.navigateByUrl(link);
  }
}

function weekly(series: ReturnType<typeof dailySeries>) {
  const out: typeof series = [];
  for (let i = 0; i < series.length; i += 7) {
    const chunk = series.slice(i, i + 7);
    const t = { ...chunk[0].t };
    t.spend = sum(chunk, (d) => d.t.spend);
    t.leads = sum(chunk, (d) => d.t.leads);
    out.push({ date: chunk[0].date, t });
  }
  return out;
}

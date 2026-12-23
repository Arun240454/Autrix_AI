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
import { MarketingApi } from '../../../core/marketing-api';
import { Competitor, Opportunity } from '../../../core/models';
import { PresenterService } from '../../../core/presenter.service';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { AppDatePipe, formatDate } from '../../../shared/format';
import { pageLoading } from '../../../shared/util';
import { EmptyState, PageHeader, Skeleton } from '../../../shared/ui';
import { openCampaignWizard } from '../campaigns/campaigns';

@Component({
  selector: 'app-competitors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatSelectModule, MatTooltipModule, PageHeader, Skeleton, EmptyState, AppChart, AppDatePipe],
  templateUrl: './competitors.html',
  styleUrl: './competitors.scss',
})
export class Competitors {
  private readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  protected readonly presenter = inject(PresenterService);
  protected readonly loading = pageLoading();
  protected readonly metric = signal<'posts' | 'ads' | 'priceChanges'>('posts');
  protected readonly vsId = signal<string>('K1');
  newName = '';

  protected readonly data = computed(() => this.api.state().competitors);
  protected readonly list = computed(() => this.data().competitors);
  protected readonly vs = computed(() => this.list().find((c) => c.id === this.vsId()) ?? this.list()[0] ?? null);

  protected readonly pulse = computed(() => {
    const us = this.data().us;
    const all = [{ name: us.name, sov: us.shareOfVoice, color: '#3f37c9', us: true }, ...this.list().map((c) => ({ name: c.name, sov: c.shareOfVoice, color: c.color, us: false }))];
    const total = all.reduce((a, x) => a + x.sov, 0) || 1;
    const rank = [...all].sort((a, b) => b.sov - a.sov).findIndex((x) => x.us) + 1;
    const avgPos = Math.round(this.list().reduce((a, c) => a + c.sentiment.positive, 0) / Math.max(1, this.list().length));
    return { bars: all.map((x) => ({ ...x, pct: (x.sov / total) * 100 })), rank, of: all.length, ourPos: us.sentiment.positive, avgPos, alerts: this.data().events.length };
  });

  protected readonly sentimentChart = computed(() => {
    const us = this.data().us;
    const rows = [{ name: 'Autrix Demo (us)', s: us.sentiment }, ...this.list().map((c) => ({ name: c.name, s: c.sentiment }))];
    return {
      labels: rows.map((r) => r.name),
      series: [
        { label: 'Positive', data: rows.map((r) => r.s.positive), color: '#22c55e', stack: 's' },
        { label: 'Neutral', data: rows.map((r) => r.s.neutral), color: '#94a3b8', stack: 's' },
        { label: 'Negative', data: rows.map((r) => r.s.negative), color: '#ef4444', stack: 's' },
      ],
    };
  });

  protected readonly overlap = computed(() => {
    const c = this.vs();
    if (!c) return null;
    const ours = new Set(this.data().us.keywords);
    const theirs = new Set(c.keywords);
    const shared = [...theirs].filter((k) => ours.has(k));
    const onlyThem = [...theirs].filter((k) => !ours.has(k));
    const onlyUs = [...ours].filter((k) => !theirs.has(k));
    return { c, shared, onlyThem, onlyUs };
  });

  protected readonly activity = computed(() => {
    const months = this.data().activity[0]?.months.map((m) => formatDate(m.month, 'month')) ?? [];
    return {
      labels: months,
      series: this.list().map((c) => ({ label: c.name, color: c.color, data: this.data().activity.find((a) => a.competitorId === c.id)?.months.map((m) => m[this.metric()]) ?? [] })),
    };
  });

  protected readonly events = computed(() => [...this.data().events].sort((a, b) => b.date.localeCompare(a.date)).map((e) => ({ ...e, c: this.list().find((c) => c.id === e.competitorId) })).filter((e) => e.c));

  add() {
    const n = this.newName.trim();
    if (!n) return;
    if (this.list().some((c) => c.name.toLowerCase() === n.toLowerCase())) { this.toast.show(`${n} is already tracked`, { kind: 'warn' }); return; }
    this.api.addCompetitor(n);
    this.newName = '';
    this.toast.show(`Now tracking ${n} – first scan complete`);
  }
  remove(c: Competitor) {
    this.api.removeCompetitor(c.id);
    if (this.vsId() === c.id) this.vsId.set(this.list()[0]?.id ?? '');
    this.toast.show(`Stopped tracking ${c.name}`);
  }
  createCampaign(o: Opportunity) {
    this.api.markOpportunity(o.id);
    openCampaignWizard(this.dialog, this.router, o.campaign);
  }
  competitorName(id: string | null) {
    return this.list().find((c) => c.id === id)?.name ?? 'Market gap';
  }
}

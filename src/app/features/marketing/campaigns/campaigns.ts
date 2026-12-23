import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { addDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { CHANNELS, campaignHealth, campaignTotals, healthReason, totalsFor } from '../../../core/metrics';
import { Campaign, CampaignSeed, CampaignStatus } from '../../../core/models';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { AppDatePipe, InrPipe, NumPipe, formatInr, formatNum } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { downloadCsv, pageLoading, sum } from '../../../shared/util';
import { ChannelChip, EmptyState, HealthBadge, PageHeader, Skeleton } from '../../../shared/ui';
import { CampaignWizard } from './campaign-wizard';

type SortKey = 'name' | 'budget' | 'spend' | 'impressions' | 'clicks' | 'ctr' | 'leads' | 'cpl' | 'roas' | 'startDate';

export function openCampaignWizard(dialog: MatDialog, router: Router, seed: CampaignSeed | null = null) {
  dialog.open(CampaignWizard, { data: seed, maxWidth: '96vw', autoFocus: false }).afterClosed().subscribe((id?: string) => {
    if (id) router.navigate(['/marketing/campaigns', id]);
  });
}

@Component({
  selector: 'app-campaigns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule, PageHeader, KpiCard, Skeleton, EmptyState, HealthBadge, ChannelChip, InrPipe, NumPipe, AppDatePipe],
  template: `
    <div class="page">
      <app-page-header code="MKT-06" title="Campaign Management" description="Plan, launch and control every paid and owned campaign. Budgets above ₹2L need approval before they can spend.">
        <button mat-stroked-button (click)="export()"><mat-icon>download</mat-icon>Export CSV</button>
        <button mat-flat-button (click)="create()" data-tour="campaign-create" data-testid="create-campaign"><mat-icon>add</mat-icon>Create campaign</button>
      </app-page-header>

      @if (loading()) {
        <app-skeleton variant="kpis" [count]="6" />
        <app-skeleton variant="table" [count]="8" />
      } @else {
        <div class="grid grid--kpi">
          <app-kpi-card label="Total budget (live)" [value]="kpi().budget" icon="account_balance" color="#4f46e5" [locked]="!session.canSeeBudget()" [lockReason]="session.noBudgetReason" hint="active + scheduled" />
          <app-kpi-card label="Spend (30 days)" [value]="kpi().spend" icon="payments" color="#6366f1" [locked]="!session.canSeeBudget()" [lockReason]="session.noBudgetReason" hint="all campaigns" />
          <app-kpi-card label="Active campaigns" [value]="kpi().active" icon="play_circle" color="#0d9488" [hint]="kpi().scheduled + ' scheduled · ' + kpi().paused + ' paused'" />
          <app-kpi-card label="Leads (30 days)" [value]="kpi().leads" icon="person_add" color="#22c55e" hint="from campaigns" link="/marketing/leads" />
          <app-kpi-card label="Avg. cost per lead" [value]="kpi().cpl" icon="price_check" color="#f59e0b" hint="last 30 days" />
          <app-kpi-card label="Needs attention" [value]="kpi().risk" icon="warning" color="#ef4444" hint="Red health" />
        </div>

        <section class="card card--flush">
          <div class="toolbar">
            <div class="chips" role="tablist" aria-label="Status filter">
              @for (s of statuses; track s.id) {
                <button class="chip" role="tab" [class.chip--active]="status() === s.id" [attr.aria-selected]="status() === s.id" (click)="status.set(s.id)">{{ s.label }} <span class="muted">{{ count(s.id) }}</span></button>
              }
            </div>
            <span class="spacer"></span>
            <mat-form-field class="dense" style="width:160px">
              <mat-select [ngModel]="channel()" (ngModelChange)="channel.set($event)" aria-label="Channel">
                <mat-option value="all">All channels</mat-option>
                @for (c of channels; track c.id) { <mat-option [value]="c.id">{{ c.label }}</mat-option> }
              </mat-select>
            </mat-form-field>
            <mat-form-field class="dense" style="width:240px">
              <mat-icon matPrefix>search</mat-icon>
              <input matInput placeholder="Search campaigns" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Search campaigns" />
            </mat-form-field>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead>
                <tr>
                  <th class="sortable" (click)="sortBy('name')">Campaign {{ arrow('name') }}</th>
                  <th>Status</th>
                  <th class="sortable" (click)="sortBy('startDate')">Dates {{ arrow('startDate') }}</th>
                  <th class="sortable" (click)="sortBy('budget')">Budget {{ arrow('budget') }}</th>
                  <th class="num sortable" (click)="sortBy('spend')">Spend {{ arrow('spend') }}</th>
                  <th class="num sortable" (click)="sortBy('impressions')">Impr. {{ arrow('impressions') }}</th>
                  <th class="num sortable" (click)="sortBy('clicks')">Clicks {{ arrow('clicks') }}</th>
                  <th class="num sortable" (click)="sortBy('ctr')">CTR {{ arrow('ctr') }}</th>
                  <th class="num sortable" (click)="sortBy('leads')">Leads {{ arrow('leads') }}</th>
                  <th class="num sortable" (click)="sortBy('cpl')">CPL {{ arrow('cpl') }}</th>
                  <th class="num sortable" (click)="sortBy('roas')">ROAS {{ arrow('roas') }}</th>
                  <th>Health</th>
                  <th><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                @for (r of rows(); track r.c.id) {
                  <tr class="clickable" (click)="open(r.c)" [attr.data-testid]="'row-' + r.c.id">
                    <td style="min-width:240px">
                      <div class="cell-title">{{ r.c.name }}</div>
                      <div class="row"><app-channel [channel]="r.c.channel" [short]="true" /><span class="cell-sub">{{ r.c.objective }}</span></div>
                    </td>
                    <td>
                      <span class="status status--{{ r.c.status }}">● {{ r.c.status }}</span>
                      @if (r.c.approval === 'pending') { <div><span class="badge badge--amber">Awaiting approval</span></div> }
                      @if (r.c.approval === 'rejected') { <div><span class="badge badge--red">Budget rejected</span></div> }
                    </td>
                    <td class="cell-sub" style="white-space:nowrap">{{ r.c.startDate | appDate: 'short' }} – {{ r.c.endDate | appDate }}</td>
                    <td style="min-width:130px">
                      @if (session.canSeeBudget()) {
                        <div class="small">{{ r.c.budget | inr }} <span class="muted">· {{ r.used.toFixed(0) }}%</span></div>
                        <div class="progress progress--{{ r.health }}"><span [style.width.%]="r.used > 100 ? 100 : r.used"></span></div>
                      } @else {
                        <span class="muted small" [matTooltip]="session.noBudgetReason"><mat-icon style="font-size:14px;width:14px;height:14px;vertical-align:middle">lock</mat-icon> Restricted</span>
                      }
                    </td>
                    <td class="num">{{ session.canSeeBudget() ? (r.t.spend | inr) : '—' }}</td>
                    <td class="num">{{ r.t.impressions | num }}</td>
                    <td class="num">{{ r.t.clicks | num }}</td>
                    <td class="num">{{ r.t.ctr.toFixed(2) }}%</td>
                    <td class="num">{{ r.t.leads | num }}</td>
                    <td class="num">{{ r.t.leads ? (r.t.cpl | inr) : '—' }}</td>
                    <td class="num">{{ r.t.spend ? r.t.roas.toFixed(1) + '×' : '—' }}</td>
                    <td><app-health [health]="r.health" [reason]="r.reason" /></td>
                    <td (click)="$event.stopPropagation()">
                      <button mat-icon-button [matMenuTriggerFor]="menu" [attr.aria-label]="'Actions for ' + r.c.name"><mat-icon>more_vert</mat-icon></button>
                      <mat-menu #menu="matMenu" xPosition="before">
                        <button mat-menu-item (click)="open(r.c)"><mat-icon>open_in_new</mat-icon>View details</button>
                        @if (r.c.status === 'active') { <button mat-menu-item (click)="setStatus(r.c, 'paused')"><mat-icon>pause</mat-icon>Pause</button> }
                        @if (r.c.status === 'paused') { <button mat-menu-item (click)="setStatus(r.c, 'active')"><mat-icon>play_arrow</mat-icon>Resume</button> }
                        <button mat-menu-item (click)="duplicate(r.c)"><mat-icon>content_copy</mat-icon>Duplicate</button>
                      </mat-menu>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            @if (!rows().length) { <app-empty-state icon="campaign" title="No campaigns match" text="Try a different status, channel or search term." /> }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .toolbar { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    .chips { display: flex; gap: 6px; flex-wrap: wrap; }
    td .status { font-size: 12px; font-weight: 600; }
  `,
})
export class Campaigns {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly loading = pageLoading();
  protected readonly channels = CHANNELS;
  protected readonly statuses: { id: CampaignStatus | 'all'; label: string }[] = [
    { id: 'all', label: 'All' }, { id: 'active', label: 'Active' }, { id: 'paused', label: 'Paused' }, { id: 'scheduled', label: 'Scheduled' }, { id: 'completed', label: 'Completed' },
  ];
  protected readonly status = signal<CampaignStatus | 'all'>('all');
  protected readonly channel = signal('all');
  protected readonly q = signal('');
  protected readonly sort = signal<{ key: SortKey; dir: 1 | -1 }>({ key: 'startDate', dir: -1 });

  private readonly all = computed(() => {
    const today = this.api.today();
    return this.api.state().campaigns.map((c) => {
      const t = campaignTotals(c);
      return { c, t, used: c.budget ? (t.spend / c.budget) * 100 : 0, health: campaignHealth(c, today), reason: healthReason(c, today) };
    });
  });

  protected readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    const { key, dir } = this.sort();
    const order: Record<CampaignStatus, number> = { active: 0, scheduled: 1, paused: 2, completed: 3 };
    return this.all()
      .filter((r) => (this.status() === 'all' || r.c.status === this.status()) && (this.channel() === 'all' || r.c.channel === this.channel()) && (!q || r.c.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (key === 'startDate' && this.status() === 'all') {
          const s = order[a.c.status] - order[b.c.status];
          if (s) return s;
        }
        const va = key === 'name' ? a.c.name : key === 'budget' ? a.c.budget : key === 'startDate' ? a.c.startDate : a.t[key];
        const vb = key === 'name' ? b.c.name : key === 'budget' ? b.c.budget : key === 'startDate' ? b.c.startDate : b.t[key];
        return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
      });
  });

  protected readonly kpi = computed(() => {
    const s = this.api.state();
    const to = addDays(this.api.today(), -1);
    const t30 = totalsFor(s.campaigns, addDays(to, -29), to);
    const live = s.campaigns.filter((c) => c.status === 'active' || c.status === 'scheduled');
    return {
      budget: formatInr(sum(live, (c) => c.budget)),
      spend: formatInr(t30.spend),
      active: String(s.campaigns.filter((c) => c.status === 'active').length),
      scheduled: s.campaigns.filter((c) => c.status === 'scheduled').length,
      paused: s.campaigns.filter((c) => c.status === 'paused').length,
      leads: formatNum(t30.leads),
      cpl: formatInr(t30.cpl),
      risk: String(this.all().filter((r) => r.health === 'red' && r.c.status !== 'completed').length),
    };
  });

  constructor() {
    const qp = inject(ActivatedRoute).snapshot.queryParamMap;
    if (qp.get('create')) setTimeout(() => this.create(), 0);
  }

  count(id: CampaignStatus | 'all') {
    return id === 'all' ? this.all().length : this.all().filter((r) => r.c.status === id).length;
  }
  sortBy(key: SortKey) {
    this.sort.update((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' ? 1 : -1 }));
  }
  arrow(key: SortKey) {
    return this.sort().key === key ? (this.sort().dir === 1 ? '↑' : '↓') : '';
  }
  open(c: Campaign) {
    this.router.navigate(['/marketing/campaigns', c.id]);
  }
  create() {
    openCampaignWizard(this.dialog, this.router);
  }
  setStatus(c: Campaign, status: CampaignStatus) {
    this.api.setCampaignStatus(c.id, status);
    this.toast.show(`${status === 'paused' ? 'Paused' : 'Resumed'}: ${c.name}`);
  }
  duplicate(c: Campaign) {
    const copy = this.api.duplicateCampaign(c.id);
    this.toast.show(`Duplicated as “${copy.name}”${copy.approval === 'pending' ? ' – sent for budget approval' : ''}`, { link: `/marketing/campaigns/${copy.id}` });
  }
  export() {
    const budget = this.session.canSeeBudget();
    downloadCsv('campaigns.csv',
      ['Campaign', 'Channel', 'Status', 'Start', 'End', 'Budget', 'Spend', 'Impressions', 'Clicks', 'CTR %', 'Leads', 'CPL', 'ROAS', 'Health'],
      this.rows().map((r) => [r.c.name, r.c.channel, r.c.status, r.c.startDate, r.c.endDate, budget ? r.c.budget : 'Restricted', budget ? r.t.spend : 'Restricted', r.t.impressions, r.t.clicks, r.t.ctr.toFixed(2), r.t.leads, Math.round(r.t.cpl), r.t.roas.toFixed(2), r.health]));
    this.toast.show('campaigns.csv downloaded');
  }
}

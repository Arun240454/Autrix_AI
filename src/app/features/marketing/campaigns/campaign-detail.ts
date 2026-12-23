import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { addDays, diffDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { campaignHealth, campaignTotals, channelMeta, dailySeries, flightProgress, healthReason } from '../../../core/metrics';
import { Campaign } from '../../../core/models';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { ConfirmDialog } from '../../../shared/dialogs';
import { AppDatePipe, InrPipe, NumPipe, formatDate, formatInr } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { pageLoading } from '../../../shared/util';
import { Avatar, ChannelChip, EmptyState, HealthBadge, Skeleton } from '../../../shared/ui';

@Component({
  selector: 'app-campaign-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatTooltipModule, RouterLink, KpiCard, AppChart, Skeleton, EmptyState, HealthBadge, ChannelChip, Avatar, InrPipe, NumPipe, AppDatePipe],
  template: `
    <div class="page">
      <a routerLink="/marketing/campaigns" class="link back"><mat-icon>arrow_back</mat-icon>All campaigns</a>
      @if (campaign(); as c) {
        <header class="head">
          <div class="stack" style="gap:6px;flex:1;min-width:280px">
            <div class="row row--wrap"><app-channel [channel]="c.channel" /><span class="status status--{{ c.status }}">● {{ c.status }}</span><app-health [health]="health()" [reason]="reason()" /></div>
            <h1>{{ c.name }}</h1>
            <p class="muted">{{ c.objective }} · {{ c.startDate | appDate }} – {{ c.endDate | appDate }} · owner <app-avatar [userId]="c.owner" [size]="20" /> {{ ownerName() }}</p>
          </div>
          <div class="row row--wrap">
            @if (c.status === 'active') { <button mat-stroked-button (click)="setStatus('paused')" data-testid="pause"><mat-icon>pause</mat-icon>Pause</button> }
            @if (c.status === 'paused') { <button mat-stroked-button (click)="setStatus('active')"><mat-icon>play_arrow</mat-icon>Resume</button> }
            <button mat-stroked-button (click)="duplicate()"><mat-icon>content_copy</mat-icon>Duplicate</button>
          </div>
        </header>

        @if (c.approval === 'pending') {
          <div class="banner banner--amber"><mat-icon>hourglass_top</mat-icon><div><strong>Waiting for budget approval</strong> — {{ c.budget | inr: 'full' }} is above the ₹2L limit. The campaign will not spend until it is approved.</div><a mat-flat-button routerLink="/approvals">Open approval inbox</a></div>
        } @else if (c.approval === 'rejected') {
          <div class="banner banner--red"><mat-icon>block</mat-icon><div><strong>Budget rejected.</strong> Edit the plan or reduce the budget below ₹2L and resubmit.</div></div>
        }

        @if (loading()) {
          <app-skeleton variant="kpis" [count]="6" />
          <app-skeleton variant="chart" />
        } @else {
          <div class="grid grid--kpi">
            <app-kpi-card label="Spend" [value]="(t().spend | inr)" icon="payments" color="#4f46e5" [locked]="!session.canSeeBudget()" [lockReason]="session.noBudgetReason" [hint]="session.canSeeBudget() ? 'of ' + (c.budget | inr) + ' budget' : ''" />
            <app-kpi-card label="Leads" [value]="(t().leads | num)" icon="person_add" color="#0d9488" [hint]="linkedLeads().length + ' in CRM pipeline'" />
            <app-kpi-card label="Cost per lead" [value]="t().leads ? (t().cpl | inr) : '—'" icon="price_check" color="#f59e0b" hint="to date" />
            <app-kpi-card label="CTR" [value]="t().ctr.toFixed(2) + '%'" icon="ads_click" color="#0ea5e9" [hint]="(t().clicks | num) + ' clicks'" />
            <app-kpi-card label="ROAS" [value]="t().spend ? t().roas.toFixed(1) + '×' : '—'" icon="trending_up" color="#22c55e" [hint]="(t().revenue | inr) + ' revenue'" [locked]="!session.canSeeBudget()" [lockReason]="session.noBudgetReason" />
            <app-kpi-card label="Impressions" [value]="(t().impressions | num)" icon="visibility" color="#a855f7" hint="to date" />
          </div>

          <div class="grid grid--2-1">
            <section class="card">
              <div class="card__head">
                <h2>Daily performance<span class="sub">{{ session.canSeeBudget() ? 'Spend' : 'Clicks' }} (bars) and leads (line)</span></h2>
                <mat-button-toggle-group [value]="days()" (change)="days.set($event.value)" hideSingleSelectionIndicator aria-label="Range">
                  <mat-button-toggle [value]="30">30 d</mat-button-toggle><mat-button-toggle [value]="90">90 d</mat-button-toggle><mat-button-toggle [value]="0">All</mat-button-toggle>
                </mat-button-toggle-group>
              </div>
              @if (chart().labels.length) {
                <app-chart type="bar" [labels]="chart().labels" [series]="chart().series" [yFormat]="session.canSeeBudget() ? 'inr' : 'num'" [height]="280" [ariaLabel]="session.canSeeBudget() ? 'Daily spend and leads for this campaign' : 'Daily clicks and leads for this campaign'" />
              } @else {
                <app-empty-state icon="schedule" title="No performance yet" [text]="'This campaign starts on ' + startText() + '. Daily results will appear here once it is live.'" />
              }
            </section>

            <div class="stack gap-16">
              <section class="card ai-card">
                <div class="card__head" style="margin-bottom:8px"><mat-icon class="ai-icon">auto_awesome</mat-icon><h2>AI recommendation</h2></div>
                <p>{{ reco().text }}</p>
                @if (reco().action) {
                  <span [matTooltip]="session.canSeeBudget() ? '' : session.noBudgetReason">
                    <button mat-flat-button class="mt-16" (click)="applyReco()" [disabled]="recoApplied() || !session.canSeeBudget()" data-testid="apply-reco">
                      <mat-icon>{{ recoApplied() ? 'check' : 'swap_horiz' }}</mat-icon>{{ recoApplied() ? 'Applied' : reco().action }}
                    </button>
                  </span>
                }
                <div class="mt-8"><span class="badge badge--ai">Demo AI – scripted</span></div>
              </section>
              <section class="card">
                <h2 class="mb-16">Budget pacing</h2>
                @if (session.canSeeBudget()) {
                  <div class="pace"><span>Budget used</span><strong>{{ used().toFixed(0) }}%</strong></div>
                  <div class="progress progress--{{ health() }}"><span [style.width.%]="used() > 100 ? 100 : used()"></span></div>
                  <div class="pace mt-16"><span>Flight elapsed</span><strong>{{ (time() * 100).toFixed(0) }}%</strong></div>
                  <div class="progress"><span [style.width.%]="time() * 100" style="background:var(--muted)"></span></div>
                  <p class="small muted mt-16">{{ reason() }}</p>
                } @else {
                  <p class="muted"><mat-icon style="vertical-align:middle">lock</mat-icon> {{ session.noBudgetReason }}</p>
                }
              </section>
            </div>
          </div>

          <div class="grid grid--2">
            <section class="card">
              <h2 class="mb-16">Campaign set-up</h2>
              <dl class="facts">
                <div><dt>Audience</dt><dd>{{ c.audience }}</dd></div>
                <div><dt>Objective</dt><dd>{{ c.objective }}</dd></div>
                <div><dt>Creatives</dt><dd>{{ c.creatives }} assets @if (c.headline) { · “{{ c.headline }}” }</dd></div>
                <div><dt>Channel</dt><dd>{{ channelLabel() }}</dd></div>
              </dl>
            </section>
            <section class="card card--flush">
              <div class="card__head card__pad" style="margin:0"><h2>Leads in CRM<span class="sub">Open and closed leads sourced from this campaign</span></h2><a mat-button routerLink="/marketing/leads">Lead CRM</a></div>
              <div class="table-wrap">
                <table class="data">
                  <thead><tr><th>Company</th><th>Stage</th><th class="num">Value</th></tr></thead>
                  <tbody>
                    @for (l of linkedLeads(); track l.id) {
                      <tr class="clickable" (click)="openLead(l.id)"><td class="cell-title">{{ l.company }}</td><td class="status">{{ l.stage }}</td><td class="num">{{ l.value | inr }}</td></tr>
                    }
                  </tbody>
                </table>
                @if (!linkedLeads().length) { <app-empty-state icon="person_search" title="No CRM leads yet" text="Leads appear here as soon as this campaign captures them." /> }
              </div>
            </section>
          </div>
        }
      } @else {
        <app-empty-state icon="search_off" title="Campaign not found" text="It may have been removed when the demo was reset."><a mat-flat-button routerLink="/marketing/campaigns">Back to campaigns</a></app-empty-state>
      }
    </div>
  `,
  styles: `
    .back { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; }
    .head { display: flex; gap: 16px; align-items: flex-end; flex-wrap: wrap; }
    .head .status { font-size: 13px; font-weight: 600; }
    .banner { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; flex-wrap: wrap; }
    .banner div { flex: 1; min-width: 240px; }
    .banner--amber { background: var(--amber-soft); } .banner--amber > .mat-icon { color: var(--amber); }
    .banner--red { background: var(--red-soft); } .banner--red > .mat-icon { color: var(--red); }
    .pace { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; margin: 0; }
    .facts dt { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .facts dd { margin: 2px 0 0; }
  `,
})
export class CampaignDetail {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  protected readonly loading = pageLoading();
  readonly id = input.required<string>();
  protected readonly days = signal<number>(30);
  protected readonly recoApplied = signal(false);

  protected readonly campaign = computed(() => this.api.state().campaigns.find((c) => c.id === this.id()) ?? null);
  protected readonly t = computed(() => campaignTotals(this.campaign()!));
  protected readonly health = computed(() => campaignHealth(this.campaign()!, this.api.today()));
  protected readonly reason = computed(() => healthReason(this.campaign()!, this.api.today()));
  protected readonly used = computed(() => (this.campaign()!.budget ? (this.t().spend / this.campaign()!.budget) * 100 : 0));
  protected readonly time = computed(() => flightProgress(this.campaign()!, this.api.today()));
  protected readonly ownerName = computed(() => this.api.state().users.find((u) => u.id === this.campaign()!.owner)?.name ?? '');
  protected readonly channelLabel = computed(() => channelMeta(this.campaign()!.channel).label);
  protected readonly startText = computed(() => formatDate(this.campaign()!.startDate));
  protected readonly linkedLeads = computed(() => this.api.state().leads.filter((l) => l.campaignId === this.id()));

  protected readonly chart = computed(() => {
    const c = this.campaign()!;
    if (!c.daily.length) return { labels: [] as string[], series: [] };
    const last = addDays(c.startDate, c.daily.length - 1);
    const from = this.days() ? addDays(last, -(this.days() - 1)) : c.startDate;
    const start = from < c.startDate ? c.startDate : from;
    const rows = dailySeries([c], start, last);
    return {
      labels: rows.map((r) => formatDate(r.date, 'short')),
      series: [
        this.session.canSeeBudget()
          ? { label: 'Spend', data: rows.map((r) => r.t.spend), color: '#4f46e5', type: 'bar' as const }
          : { label: 'Clicks', data: rows.map((r) => r.t.clicks), color: '#4f46e5', type: 'bar' as const },
        { label: 'Leads', data: rows.map((r) => r.t.leads), color: '#0d9488', type: 'line' as const, axis: 'y1' as const },
      ],
    };
  });

  protected readonly reco = computed((): { text: string; action?: string; from?: string; to?: string; amount?: number } => {
    const c = this.campaign()!;
    const s = this.api.state();
    const best = s.campaigns.find((x) => x.id === 'c01')!;
    const bestT = campaignTotals(best);
    if (c.status === 'scheduled') return { text: `Before launch: the best-performing creative on similar ${channelMeta(c.channel).short} campaigns was the customer-story format (2.1× CTR). Add it to this campaign and start with 60% of budget on weekdays.` };
    if (c.status === 'completed') return { text: `Closed with ${this.t().roas.toFixed(1)}× ROAS and ${formatInr(this.t().cpl)} per lead. Re-use its top creative and audience for the next ${c.objective.toLowerCase()} push; a ${diffDays(c.startDate, c.endDate)}-day flight worked well.` };
    if (this.health() === 'red' && c.id !== best.id) {
      return { text: `This campaign is burning budget fast at ${this.t().roas.toFixed(1)}× ROAS. Move ₹15k from “${c.name}” to “${best.name}”, which converts at ${formatInr(bestT.cpl)} per lead (${bestT.roas.toFixed(1)}× ROAS).`, action: 'Move ₹15k to Google Search', from: c.id, to: best.id, amount: 15000 };
    }
    if (c.id === best.id) {
      const worst = s.campaigns.find((x) => x.id === 'c03')!;
      return worst.status === 'active'
        ? { text: `This is your top performer (${bestT.roas.toFixed(1)}× ROAS, ${formatInr(bestT.cpl)} per lead) and it is losing impression share after 6 PM. Move ₹15k from “${worst.name}” (Red health) here to capture evening searches.`, action: 'Move ₹15k from Meta Year-End', from: worst.id, to: best.id, amount: 15000 }
        : { text: `Top performer at ${bestT.roas.toFixed(1)}× ROAS. Consider raising the daily cap by 10% — impression share is limited by budget on weekday mornings.` };
    }
    return { text: `Performing within target. Test one new headline variant this week and shift 10% of weekend budget to weekdays, when ${channelMeta(c.channel).short} leads convert 30% better.` };
  });

  setStatus(status: 'active' | 'paused') {
    const c = this.campaign()!;
    this.api.setCampaignStatus(c.id, status);
    this.toast.show(`${status === 'paused' ? 'Paused' : 'Resumed'}: ${c.name}`);
  }
  duplicate() {
    const copy = this.api.duplicateCampaign(this.id());
    this.toast.show(`Duplicated as “${copy.name}”`, { link: `/marketing/campaigns/${copy.id}` });
  }
  applyReco() {
    const r = this.reco();
    if (!r.from || !r.to || !r.amount) return;
    const from = this.api.state().campaigns.find((c) => c.id === r.from)!;
    const to = this.api.state().campaigns.find((c) => c.id === r.to)!;
    this.dialog.open(ConfirmDialog, { width: '460px', data: { title: 'Move ₹15,000?', icon: 'swap_horiz', message: `From “${from.name}” (${formatInr(from.budget)}) to “${to.name}” (${formatInr(to.budget)}). Both campaigns update immediately.`, confirm: 'Move budget' } })
      .afterClosed().subscribe((ok) => {
        if (!ok) return;
        this.api.moveBudget(r.from!, r.to!, r.amount!);
        this.recoApplied.set(true);
        this.toast.show(`Moved ₹15,000 to ${to.name}`);
      });
  }
  openLead(id: string) {
    this.router.navigate(['/marketing/leads'], { queryParams: { lead: id } });
  }
}

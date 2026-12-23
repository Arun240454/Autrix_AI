import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MarketingApi } from '../../../core/marketing-api';
import { HotProspect } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { ConfirmDialog } from '../../../shared/dialogs';
import { AppDatePipe, InrPipe, formatInr } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { pageLoading, sum } from '../../../shared/util';
import { Avatar, PageHeader, Skeleton } from '../../../shared/ui';

@Component({
  selector: 'app-partners',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTabsModule, MatTooltipModule, PageHeader, KpiCard, Skeleton, AppChart, Avatar, InrPipe, AppDatePipe],
  template: `
    <div class="page">
      <app-page-header code="MKT-08" title="B2B Partner Marketing" description="Grow through distributors, integrators and consultants: see shared customers, spot hot prospects and ask partners for warm introductions." />

      @if (loading()) {
        <app-skeleton variant="kpis" [count]="4" /><app-skeleton variant="table" [count]="6" />
      } @else {
        <div class="grid grid--kpi">
          <app-kpi-card label="Active partners" [value]="kpi().partners" icon="handshake" color="#4f46e5" [hint]="kpi().onboarding + ' onboarding'" />
          <app-kpi-card label="Mutual customers" [value]="kpi().mutual" icon="groups" color="#0d9488" hint="shared accounts with partners" />
          <app-kpi-card label="Hot prospects" [value]="kpi().hot" icon="local_fire_department" color="#ef4444" hint="flagged by partner signals" />
          <app-kpi-card label="Partner-influenced pipeline" [value]="kpi().pipeline" icon="account_balance_wallet" color="#a855f7" hint="last 12 months" />
        </div>

        <div class="partner-grid">
          @for (p of data().partners; track p.id) {
            <article class="card pcard">
              <div class="row"><span class="plogo" [style.background]="p.color">{{ p.name[0] }}</span><div style="flex:1;min-width:0"><strong>{{ p.name }}</strong><div class="small muted">{{ p.type }} · {{ p.region }}</div></div>
                <span class="badge" [class.badge--green]="p.status === 'Active'" [class.badge--amber]="p.status !== 'Active'">{{ p.status }}</span></div>
              <div class="pstats">
                <div><span class="small muted">Shared accts</span><strong>{{ p.sharedAccounts }}</strong></div>
                <div><span class="small muted">Mutual cust.</span><strong>{{ p.mutualCustomers }}</strong></div>
                <div><span class="small muted">Pipeline</span><strong>{{ p.influencedPipeline | inr }}</strong></div>
              </div>
              <span class="small muted">Partner since {{ p.since | appDate }}</span>
            </article>
          }
        </div>

        <section class="card card--flush">
          <mat-tab-group animationDuration="120ms" mat-stretch-tabs="false">
            <mat-tab [label]="'Hot prospects (' + data().hotProspects.length + ')'">
              <div class="prospects">
                @for (h of prospects(); track h.id) {
                  <article class="prospect">
                    <div class="heat" [style.--h]="h.score"><span>{{ h.score }}</span></div>
                    <div style="flex:1;min-width:220px">
                      <strong>{{ h.company }}</strong> <span class="small muted">· {{ h.industry }} · {{ h.size }}</span>
                      <div class="small"><mat-icon class="why">lightbulb</mat-icon>{{ h.reason }}</div>
                      <div class="small muted">via <strong>{{ partnerName(h.partnerId) }}</strong></div>
                    </div>
                    @if (h.introRequested) {
                      <span class="badge badge--green"><mat-icon style="font-size:16px;width:16px;height:16px">check</mat-icon>Intro requested · task created</span>
                    } @else {
                      <button mat-flat-button (click)="intro(h)" [attr.data-testid]="'intro-' + h.id"><mat-icon>waving_hand</mat-icon>Request warm intro</button>
                    }
                  </article>
                }
              </div>
            </mat-tab>
            <mat-tab [label]="'Mutual customers (' + data().mutualCustomers.length + ')'">
              <div class="table-wrap">
                <table class="data">
                  <thead><tr><th>Customer</th><th>Partners</th><th>Industry</th><th>Size</th><th>We supply</th><th>Partner supplies</th><th class="num">Upsell score</th></tr></thead>
                  <tbody>
                    @for (m of data().mutualCustomers; track m.id) {
                      <tr><td class="cell-title">{{ m.company }}</td><td>@for (p of m.partners; track p) { <span class="chip">{{ partnerName(p) }}</span> }</td><td>{{ m.industry }}</td><td class="small">{{ m.size }}</td><td class="small">{{ m.ourProducts.join(', ') }}</td><td class="small">{{ m.theirProducts.join(', ') }}</td>
                        <td class="num"><span class="badge" [class.badge--green]="m.upsellScore >= 80" [class.badge--amber]="m.upsellScore < 80">{{ m.upsellScore }}</span></td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </mat-tab>
            <mat-tab label="Account mapping">
              <div class="table-wrap">
                <table class="data">
                  <thead><tr><th>Partner</th><th></th><th>Target account</th><th>Owner</th><th>Status</th></tr></thead>
                  <tbody>
                    @for (a of data().accountMap; track a.id) {
                      <tr><td>{{ partnerName(a.partnerId) }}</td><td><mat-icon class="muted" style="font-size:18px;width:18px;height:18px">sync_alt</mat-icon></td><td class="cell-title">{{ a.account }}</td>
                        <td class="row"><app-avatar [userId]="a.owner" [size]="22" />{{ userName(a.owner) }}</td>
                        <td><span class="badge" [class.badge--green]="a.status === 'Won'" [class.badge--brand]="a.status === 'Intro requested' || a.status === 'Joint call booked'" [class.badge--amber]="a.status === 'Proposal'" [class.badge--grey]="a.status === 'Mapping'">{{ a.status }}</span></td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </mat-tab>
          </mat-tab-group>
        </section>

        <div class="grid grid--2">
          <section class="card">
            <div class="card__head"><h2>Industry analysis<span class="sub">Mutual customers and hot prospects by industry</span></h2></div>
            <app-chart type="bar" [horizontal]="true" [stacked]="true" [labels]="industry().labels" [series]="industry().series" [height]="280" ariaLabel="Accounts by industry, mutual customers and hot prospects" />
          </section>
          <section class="card">
            <div class="card__head"><h2>Company size<span class="sub">Where partner accounts sit</span></h2></div>
            <app-chart type="doughnut" [labels]="size().labels" [series]="[{ label: 'Accounts', data: size().data, color: '' }]" [colors]="['#0d9488', '#4f46e5', '#f59e0b']" [height]="280" ariaLabel="Accounts by company size" />
          </section>
        </div>
      }
    </div>
  `,
  styles: `
    .partner-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
    .pcard { display: flex; flex-direction: column; gap: 12px; }
    .plogo { width: 40px; height: 40px; border-radius: 10px; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 18px; flex-shrink: 0; }
    .pstats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .pstats div { display: flex; flex-direction: column; }
    .pstats strong { font-size: 17px; }
    .prospects { display: flex; flex-direction: column; }
    .prospect { display: flex; gap: 16px; align-items: center; padding: 14px 20px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    .heat { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(#ef4444 calc(var(--h) * 1%), var(--surface-2) 0); flex-shrink: 0; }
    .heat span { width: 36px; height: 36px; border-radius: 50%; background: var(--surface); display: grid; place-items: center; font-weight: 700; font-size: 13px; }
    .why { font-size: 15px; width: 15px; height: 15px; color: var(--amber); vertical-align: -2px; margin-right: 4px; }
  `,
})
export class Partners {
  private readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly loading = pageLoading();
  protected readonly data = computed(() => this.api.state().partners);
  protected readonly prospects = computed(() => [...this.data().hotProspects].sort((a, b) => b.score - a.score));

  protected readonly kpi = computed(() => {
    const d = this.data();
    return {
      partners: String(d.partners.filter((p) => p.status === 'Active').length),
      onboarding: d.partners.filter((p) => p.status !== 'Active').length,
      mutual: String(d.mutualCustomers.length),
      hot: String(d.hotProspects.filter((h) => !h.introRequested).length),
      pipeline: formatInr(sum(d.partners, (p) => p.influencedPipeline)),
    };
  });

  protected readonly industry = computed(() => {
    const d = this.data();
    const inds = [...new Set([...d.mutualCustomers.map((m) => m.industry), ...d.hotProspects.map((h) => h.industry)])];
    return {
      labels: inds,
      series: [
        { label: 'Mutual customers', data: inds.map((i) => d.mutualCustomers.filter((m) => m.industry === i).length), color: '#0d9488' },
        { label: 'Hot prospects', data: inds.map((i) => d.hotProspects.filter((h) => h.industry === i).length), color: '#ef4444' },
      ],
    };
  });
  protected readonly size = computed(() => {
    const d = this.data();
    const all = [...d.mutualCustomers.map((m) => m.size), ...d.hotProspects.map((h) => h.size)];
    const labels = [...new Set(all)];
    return { labels, data: labels.map((l) => all.filter((x) => x === l).length) };
  });

  partnerName(id: string) {
    return this.data().partners.find((p) => p.id === id)?.name ?? id;
  }
  userName(id: string) {
    return this.api.state().users.find((u) => u.id === id)?.name ?? '';
  }

  intro(h: HotProspect) {
    const partner = this.partnerName(h.partnerId);
    this.dialog.open(ConfirmDialog, {
      width: '480px',
      data: { title: `Request a warm intro to ${h.company}?`, icon: 'waving_hand', message: `We will ask ${partner} to introduce you. A follow-up task is created for you and the team is notified.`, confirm: 'Request intro', commentLabel: 'Message to the partner (optional)' },
    }).afterClosed().subscribe((r) => {
      if (!r) return;
      const task = this.api.requestIntro(h.id);
      this.toast.show(`Task created: ${task.title}`);
    });
  }
}

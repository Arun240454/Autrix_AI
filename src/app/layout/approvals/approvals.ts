import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { MarketingApi } from '../../core/marketing-api';
import { Approval } from '../../core/models';
import { SessionService } from '../../core/session.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmData, ConfirmDialog } from '../../shared/dialogs';
import { AppDatePipe, InrPipe } from '../../shared/format';
import { pageLoading } from '../../shared/util';
import { Avatar, EmptyState, PageHeader, Skeleton } from '../../shared/ui';

@Component({
  selector: 'app-approvals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTabsModule, MatTooltipModule, RouterLink, PageHeader, Skeleton, EmptyState, Avatar, AppDatePipe, InrPipe],
  template: `
    <div class="page">
      <app-page-header code="Global" title="Approval inbox" description="Content and campaign budgets waiting for a decision. Decisions update the source screen instantly and notify the requester.">
        <span class="badge" [class.badge--brand]="session.canApprove()" [class.badge--grey]="!session.canApprove()">
          <mat-icon style="font-size:16px;width:16px;height:16px">{{ session.canApprove() ? 'verified_user' : 'visibility' }}</mat-icon>
          {{ session.canApprove() ? 'You can approve' : 'View only – you can track your requests' }}
        </span>
      </app-page-header>

      @if (loading()) {
        <app-skeleton variant="table" [count]="6" />
      } @else {
        <div class="grid grid--kpi">
          <div class="card mini"><span class="muted small">Waiting</span><strong>{{ pending().length }}</strong></div>
          <div class="card mini"><span class="muted small">Budget waiting</span><strong>{{ session.canSeeBudget() ? (budgetPending() | inr) : '—' }}</strong></div>
          <div class="card mini"><span class="muted small">Due within 24 h</span><strong [class.text-red]="dueSoon() > 0">{{ dueSoon() }}</strong></div>
          <div class="card mini"><span class="muted small">Decided this week</span><strong>{{ decided().length }}</strong></div>
        </div>

        <mat-tab-group animationDuration="150ms">
          <mat-tab [label]="'Pending (' + pending().length + ')'">
            <div class="tab-body">
              @for (g of groups(); track g.type) {
                <h2 class="group-title"><mat-icon>{{ g.icon }}</mat-icon>{{ g.label }} <span class="muted">· {{ g.items.length }}</span></h2>
                <div class="list">
                  @for (a of g.items; track a.id) {
                    <article class="card item" [attr.data-testid]="'approval-' + a.id">
                      <div class="item__main">
                        <div class="row row--wrap">
                          <span class="muted small mono">{{ a.id }}</span>
                          <span class="sla" [class.sla--late]="sla(a).late" [class.sla--soon]="sla(a).soon"><mat-icon>timer</mat-icon>{{ sla(a).text }}</span>
                        </div>
                        <h3>{{ a.title }}</h3>
                        <div class="row row--wrap small muted">
                          <app-avatar [userId]="a.requester" [size]="22" /> {{ userName(a.requester) }} · requested {{ a.requestedAt | appDate: 'datetime' }} · due {{ a.dueAt | appDate: 'datetime' }}
                        </div>
                      </div>
                      @if (a.amount) {
                        <div class="amount">
                          <span class="muted small">Budget</span>
                          <strong>{{ session.canSeeBudget() ? (a.amount | inr: 'full') : 'Restricted' }}</strong>
                        </div>
                      }
                      <div class="item__actions">
                        <a mat-button [routerLink]="a.type === 'content' ? '/marketing/content' : '/marketing/campaigns/' + a.refId">Open</a>
                        <span [matTooltip]="session.canApprove() ? '' : session.noApproveReason">
                          <button mat-stroked-button (click)="decide(a, 'rejected')" [disabled]="!session.canApprove()">Reject</button>
                        </span>
                        <span [matTooltip]="session.canApprove() ? '' : session.noApproveReason">
                          <button mat-flat-button (click)="decide(a, 'approved')" [disabled]="!session.canApprove()" [attr.data-testid]="'approve-' + a.id">Approve</button>
                        </span>
                      </div>
                    </article>
                  }
                </div>
              } @empty {
                <app-empty-state icon="task_alt" title="All caught up" text="Nothing is waiting for a decision. New requests from Content Studio and Campaigns will appear here." />
              }
            </div>
          </mat-tab>
          <mat-tab [label]="'History (' + decided().length + ')'">
            <div class="tab-body">
              <div class="card card--flush table-wrap">
                <table class="data">
                  <thead><tr><th>Request</th><th>Type</th><th>Requester</th><th>Decision</th><th>By</th><th>Comment</th><th>When</th></tr></thead>
                  <tbody>
                    @for (a of decided(); track a.id) {
                      <tr>
                        <td><span class="cell-title">{{ a.title }}</span><div class="cell-sub">{{ a.id }}</div></td>
                        <td>{{ a.type === 'content' ? 'Content' : 'Campaign budget' }}</td>
                        <td>{{ userName(a.requester) }}</td>
                        <td><span class="badge" [class.badge--green]="a.status === 'approved'" [class.badge--red]="a.status === 'rejected'">{{ a.status }}</span></td>
                        <td>{{ userName(a.decidedBy ?? '') }}</td>
                        <td class="muted">{{ a.comment }}</td>
                        <td class="muted">{{ (a.decidedAt ?? a.dueAt) | appDate: 'datetime' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      }
    </div>
  `,
  styles: `
    .mini { display: flex; flex-direction: column; gap: 4px; padding: 16px; }
    .mini strong { font-size: 24px; }
    .tab-body { padding: 16px 0; display: flex; flex-direction: column; gap: 12px; }
    .group-title { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
    .group-title .mat-icon { color: var(--brand); }
    .list { display: flex; flex-direction: column; gap: 12px; }
    .item { display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
    .item__main { flex: 1; min-width: 260px; display: flex; flex-direction: column; gap: 6px; }
    .item__main h3 { font-size: 15px; }
    .amount { display: flex; flex-direction: column; align-items: flex-end; }
    .amount strong { font-size: 20px; }
    .item__actions { display: flex; gap: 8px; align-items: center; }
    .sla { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; padding: 1px 8px; border-radius: 999px; background: var(--green-soft); color: var(--green); }
    .sla .mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .sla--soon { background: var(--amber-soft); color: var(--amber); }
    .sla--late { background: var(--red-soft); color: var(--red); }
  `,
})
export class Approvals {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly loading = pageLoading();
  private readonly now = signal(Date.now());

  protected readonly pending = computed(() => {
    const all = this.api.state().approvals.filter((a) => a.status === 'pending');
    return this.session.canApprove() ? all : all.filter((a) => a.requester === this.session.userId());
  });
  protected readonly decided = computed(() => this.api.state().approvals.filter((a) => a.status !== 'pending'));
  protected readonly budgetPending = computed(() => this.pending().reduce((s, a) => s + (a.amount ?? 0), 0));
  protected readonly dueSoon = computed(() => this.pending().filter((a) => this.sla(a).soon || this.sla(a).late).length);
  protected readonly groups = computed(() => {
    const p = this.pending();
    return [
      { type: 'campaign-budget', label: 'Campaign budgets', icon: 'payments', items: p.filter((a) => a.type === 'campaign-budget') },
      { type: 'content', label: 'Content', icon: 'article', items: p.filter((a) => a.type === 'content') },
    ].filter((g) => g.items.length);
  });

  constructor() {
    const t = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }

  userName(id: string) {
    return this.api.state().users.find((u) => u.id === id)?.name ?? '—';
  }

  sla(a: Approval) {
    const ms = Date.parse(a.dueAt) - this.now();
    const abs = Math.abs(ms);
    const h = Math.floor(abs / 3_600_000);
    const m = Math.floor((abs % 3_600_000) / 60_000);
    const span = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
    return ms < 0 ? { text: `SLA breached ${span} ago`, late: true, soon: false } : { text: `${span} left`, late: false, soon: ms < 6 * 3_600_000 };
  }

  decide(a: Approval, decision: 'approved' | 'rejected') {
    const data: ConfirmData = {
      title: decision === 'approved' ? `Approve “${a.title}”?` : `Reject “${a.title}”?`,
      message: a.type === 'campaign-budget'
        ? `This ${decision === 'approved' ? 'releases' : 'blocks'} a budget of ₹${((a.amount ?? 0) / 100000).toFixed(1)}L. The requester is notified and the campaign updates immediately.`
        : `The content moves to ${decision === 'approved' ? 'Approved (ready to schedule)' : 'Draft with your comment'} and the author is notified.`,
      confirm: decision === 'approved' ? 'Approve' : 'Reject',
      icon: decision === 'approved' ? 'check_circle' : 'cancel',
      commentLabel: decision === 'approved' ? 'Comment (optional)' : 'Reason for rejection',
      commentRequired: decision === 'rejected',
      tone: decision === 'rejected' ? 'warn' : 'primary',
    };
    this.dialog.open(ConfirmDialog, { data, width: '480px' }).afterClosed().subscribe((r?: { comment: string }) => {
      if (!r) return;
      this.api.decide(a.id, decision, r.comment);
      this.toast.show(`${decision === 'approved' ? 'Approved' : 'Rejected'}: ${a.title}`, {
        link: a.type === 'content' ? '/marketing/content' : `/marketing/campaigns/${a.refId}`,
      });
    });
  }
}

import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { diffDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { CHANNELS } from '../../../core/metrics';
import { ChannelId, Lead, LeadStage } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { AppDatePipe, InrPipe } from '../../../shared/format';
import { pageLoading, sum } from '../../../shared/util';
import { Avatar, ChannelChip, PageHeader, Skeleton } from '../../../shared/ui';
import { LeadDrawer } from './lead-drawer';

export const STAGES: { id: LeadStage; label: string; color: string }[] = [
  { id: 'new', label: 'New', color: '#6366f1' },
  { id: 'contacted', label: 'Contacted', color: '#0ea5e9' },
  { id: 'qualified', label: 'Qualified', color: '#0d9488' },
  { id: 'proposal', label: 'Proposal', color: '#f59e0b' },
  { id: 'won', label: 'Won', color: '#16a34a' },
  { id: 'lost', label: 'Lost', color: '#94a3b8' },
];

@Component({
  selector: 'app-leads',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DragDropModule, FormsModule, MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MatSlideToggleModule, MatTooltipModule, PageHeader, Skeleton, Avatar, ChannelChip, InrPipe, AppDatePipe, LeadDrawer],
  template: `
    <div class="page">
      <app-page-header code="MKT-05" title="Marketing Lead CRM" description="Every lead from every campaign in one pipeline. Drag cards between stages, never miss a follow-up, and hand qualified leads to Sales.">
        <button mat-stroked-button (click)="simulate()"><mat-icon>bolt</mat-icon>Simulate new lead</button>
      </app-page-header>

      @if (loading()) {
        <app-skeleton variant="kpis" [count]="5" />
        <app-skeleton variant="board" [count]="5" />
      } @else {
        <section class="strip card" aria-label="Pipeline value by stage">
          <div class="strip__total">
            <span class="muted small">Open pipeline</span>
            <strong>{{ openValue() | inr }}</strong>
            <span class="muted small">{{ openCount() }} open leads · {{ wonValue() | inr }} won</span>
          </div>
          @for (s of stageSummary(); track s.id) {
            <button class="strip__stage" (click)="scrollTo(s.id)">
              <span class="strip__bar" [style.background]="s.color"></span>
              <span class="small muted">{{ s.label }}</span>
              <strong>{{ s.value | inr }}</strong>
              <span class="small muted">{{ s.count }} leads</span>
            </button>
          }
        </section>

        <section class="filters" aria-label="Filters">
          <mat-form-field class="dense search">
            <mat-icon matPrefix>search</mat-icon>
            <input matInput placeholder="Search company, contact, city" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Search leads" />
          </mat-form-field>
          <mat-form-field class="dense">
            <mat-select [ngModel]="owner()" (ngModelChange)="owner.set($event)" aria-label="Owner">
              <mat-option value="all">All owners</mat-option>
              @for (u of owners(); track u.id) { <mat-option [value]="u.id">{{ u.name }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field class="dense">
            <mat-select [ngModel]="source()" (ngModelChange)="source.set($event)" aria-label="Source">
              <mat-option value="all">All sources</mat-option>
              @for (c of channels; track c.id) { <mat-option [value]="c.id">{{ c.label }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field class="dense">
            <mat-select [ngModel]="minValue()" (ngModelChange)="minValue.set($event)" aria-label="Deal value">
              <mat-option [value]="0">Any value</mat-option>
              <mat-option [value]="500000">Above ₹5L</mat-option>
              <mat-option [value]="1000000">Above ₹10L</mat-option>
              <mat-option [value]="2500000">Above ₹25L</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-slide-toggle [checked]="overdueOnly()" (change)="overdueOnly.set($event.checked)" data-testid="overdue-toggle">Overdue only <span class="badge badge--red">{{ overdueCount() }}</span></mat-slide-toggle>
          <span class="spacer"></span>
          @if (filtered().length !== leads().length) {
            <span class="muted small">{{ filtered().length }} of {{ leads().length }} leads</span>
            <button mat-button (click)="clear()">Clear filters</button>
          }
        </section>

        <div class="kanban" cdkDropListGroup data-tour="kanban">
          @for (col of columns(); track col.id) {
            <section class="kanban__col" [id]="'col-' + col.id" [attr.aria-label]="col.label + ' stage'">
              <div class="kanban__head">
                <span class="dot" [style.background]="col.color"></span>{{ col.label }}
                <span class="count">{{ col.items.length }}</span>
                <span class="sum">{{ col.value | inr }}</span>
              </div>
              <div class="kanban__list" cdkDropList [cdkDropListData]="col.id" (cdkDropListDropped)="drop($event)" [attr.data-testid]="'col-' + col.id">
                @for (l of col.items; track l.id) {
                  <button class="kanban__card lead" cdkDrag [cdkDragData]="l" (click)="openLead(l.id)" [class.lead--overdue]="isOverdue(l)" [attr.data-testid]="'lead-' + l.id" [attr.aria-label]="l.company + ', ' + col.label">
                    <div class="row">
                      <span class="lead__company">{{ l.company }}</span>
                      <span class="score" [class.score--hot]="l.score >= 75" matTooltip="Lead score">{{ l.score }}</span>
                    </div>
                    <span class="small muted">{{ l.contact }} · {{ l.city }}</span>
                    <div class="row">
                      <app-channel [channel]="l.channel" [short]="true" />
                      <span class="spacer"></span>
                      <strong class="small">{{ l.value | inr }}</strong>
                    </div>
                    <div class="row lead__foot">
                      <app-avatar [userId]="l.owner" [size]="22" />
                      @if (l.handedOff) { <span class="badge badge--brand">With Sales</span> }
                      <span class="spacer"></span>
                      @if (l.nextFollowUp) {
                        <span class="follow" [class.follow--late]="isOverdue(l)"><mat-icon>{{ isOverdue(l) ? 'alarm' : 'event' }}</mat-icon>{{ isOverdue(l) ? daysLate(l) + 'd overdue' : (l.nextFollowUp | appDate: 'short') }}</span>
                      }
                    </div>
                  </button>
                } @empty {
                  <div class="col-empty">Drop leads here</div>
                }
              </div>
            </section>
          }
        </div>
      }
    </div>

    @if (selected(); as lead) {
      <app-lead-drawer [lead]="lead" (closed)="closeLead()" />
    }
  `,
  styles: `
    .strip { display: grid; grid-template-columns: 1.3fr repeat(6, 1fr); gap: 0; padding: 0; overflow: hidden; }
    .strip__total { padding: 16px 20px; display: flex; flex-direction: column; gap: 2px; background: var(--brand-soft); }
    .strip__total strong { font-size: 24px; color: var(--brand-ink); }
    .strip__stage { display: flex; flex-direction: column; gap: 2px; padding: 16px; border: 0; border-left: 1px solid var(--border); background: none; text-align: left; cursor: pointer; font: inherit; color: inherit; position: relative; }
    .strip__stage:hover { background: var(--surface-2); }
    .strip__stage strong { font-size: 17px; }
    .strip__bar { position: absolute; top: 0; left: 0; right: 0; height: 3px; }
    .filters { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .filters .search { width: 280px; }
    .filters mat-form-field:not(.search) { width: 170px; }
    .lead { gap: 8px; }
    .lead__company { font-weight: 600; font-size: 13px; flex: 1; line-height: 1.3; }
    .lead--overdue { border-left: 3px solid var(--red); }
    .score { font-size: 11px; font-weight: 700; border-radius: 6px; padding: 1px 6px; background: var(--surface-2); color: var(--muted); }
    .score--hot { background: var(--accent-soft); color: var(--accent); }
    .follow { display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--muted); }
    .follow .mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .follow--late { color: var(--red); font-weight: 600; }
    .col-empty { border: 2px dashed var(--border-strong); border-radius: 10px; padding: 24px 8px; text-align: center; color: var(--muted); font-size: 12px; }
    .kanban { grid-auto-columns: minmax(220px, 1fr); }
    .kanban__list { max-height: calc(100vh - 230px); overflow-y: auto; padding-right: 2px; }
    @media (max-width: 1200px) { .strip { grid-template-columns: repeat(4, 1fr); } .strip__total { grid-column: span 4; } }
  `,
})
export class Leads {
  private readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly loading = pageLoading();
  protected readonly channels = CHANNELS;

  protected readonly q = signal('');
  protected readonly owner = signal('all');
  protected readonly source = signal<ChannelId | 'all'>('all');
  protected readonly minValue = signal(0);
  protected readonly overdueOnly = signal(false);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly selectedId = computed(() => this.params().get('lead'));
  protected readonly selected = computed(() => this.leads().find((l) => l.id === this.selectedId()) ?? null);

  protected readonly leads = computed(() => this.api.state().leads);
  protected readonly owners = computed(() => this.api.state().users.filter((u) => ['u-head', 'u-exec', 'u-exec2'].includes(u.id)));
  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.leads().filter((l) =>
      (!q || [l.company, l.contact, l.city, l.industry].some((x) => x.toLowerCase().includes(q))) &&
      (this.owner() === 'all' || l.owner === this.owner()) &&
      (this.source() === 'all' || l.channel === this.source()) &&
      l.value >= this.minValue() &&
      (!this.overdueOnly() || this.isOverdue(l)));
  });
  protected readonly columns = computed(() =>
    STAGES.map((s) => {
      const items = this.filtered().filter((l) => l.stage === s.id).sort((a, b) => Number(this.isOverdue(b)) - Number(this.isOverdue(a)) || b.score - a.score);
      return { ...s, items, value: sum(items, (l) => l.value) };
    }));
  protected readonly open = computed(() => this.leads().filter((l) => !['won', 'lost'].includes(l.stage)));
  protected readonly openValue = computed(() => sum(this.open(), (l) => l.value));
  protected readonly openCount = computed(() => this.open().length);
  protected readonly wonValue = computed(() => sum(this.leads().filter((l) => l.stage === 'won'), (l) => l.value));
  protected readonly overdueCount = computed(() => this.leads().filter((l) => this.isOverdue(l)).length);
  protected readonly stageSummary = computed(() =>
    STAGES.map((s) => {
      const ls = this.leads().filter((l) => l.stage === s.id);
      return { ...s, count: ls.length, value: sum(ls, (l) => l.value) };
    }));

  constructor() {
    if (this.params().get('filter') === 'overdue') this.overdueOnly.set(true);
  }

  isOverdue(l: Lead) {
    return !!l.nextFollowUp && l.nextFollowUp < this.api.today() && !['won', 'lost'].includes(l.stage);
  }
  daysLate(l: Lead) {
    return diffDays(l.nextFollowUp!, this.api.today());
  }

  drop(e: CdkDragDrop<LeadStage, LeadStage, Lead>) {
    const to = e.container.data;
    const lead = e.item.data;
    if (lead.stage === to) return;
    this.api.moveLead(lead.id, to);
    this.toast.show(`${lead.company} moved to ${STAGES.find((s) => s.id === to)!.label}`, { link: `/marketing/leads?lead=${lead.id}`, action: 'Open' });
  }

  openLead(id: string) {
    this.router.navigate([], { queryParams: { lead: id }, queryParamsHandling: 'merge' });
  }
  closeLead() {
    this.router.navigate([], { queryParams: { lead: null }, queryParamsHandling: 'merge' });
  }
  clear() {
    this.q.set(''); this.owner.set('all'); this.source.set('all'); this.minValue.set(0); this.overdueOnly.set(false);
  }
  scrollTo(stage: string) {
    document.getElementById('col-' + stage)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
  simulate() {
    const lead = this.api.simulateNewLead();
    this.toast.show(`New lead: ${lead.company} from Google Search`, { link: `/marketing/leads?lead=${lead.id}`, action: 'Open' });
  }
}

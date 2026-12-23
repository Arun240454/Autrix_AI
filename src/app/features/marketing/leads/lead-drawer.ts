import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { addDays, diffDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { Lead, LeadStage } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { ConfirmDialog } from '../../../shared/dialogs';
import { AppDatePipe, InrPipe, formatInr } from '../../../shared/format';
import { Avatar, ChannelChip } from '../../../shared/ui';

const STAGE_LABEL: Record<LeadStage, string> = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', proposal: 'Proposal', won: 'Won', lost: 'Lost' };
const TL_ICON: Record<string, string> = { created: 'person_add', call: 'call', meeting: 'groups', email: 'mail', won: 'emoji_events', lost: 'block', stage: 'swap_horiz', note: 'sticky_note_2', handoff: 'send', whatsapp: 'chat' };

@Component({
  selector: 'app-lead-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, FormsModule, MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MatTabsModule, MatTooltipModule, RouterLink, Avatar, ChannelChip, InrPipe, AppDatePipe],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="backdrop" (click)="closed.emit()" aria-hidden="true"></div>
    <aside class="drawer" role="dialog" aria-modal="true" [attr.aria-label]="'Lead ' + lead().company" cdkTrapFocus cdkTrapFocusAutoCapture>
      <header class="drawer__head">
        <div class="stack" style="gap:2px;flex:1;min-width:0">
          <span class="muted small mono">{{ lead().id }} · created {{ lead().createdAt | appDate }}</span>
          <h2>{{ lead().company }}</h2>
          <span class="muted">{{ lead().contact }} · {{ lead().title }}</span>
        </div>
        <button mat-icon-button (click)="closed.emit()" aria-label="Close lead details"><mat-icon>close</mat-icon></button>
      </header>

      <div class="drawer__body">
        <div class="row row--wrap">
          <mat-form-field class="dense" style="width:170px">
            <mat-label>Stage</mat-label>
            <mat-select [value]="lead().stage" (selectionChange)="move($event.value)">
              @for (s of stages; track s) { <mat-option [value]="s">{{ stageLabel[s] }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <span class="spacer"></span>
          @if (lead().handedOff) {
            <span class="badge badge--brand"><mat-icon style="font-size:16px;width:16px;height:16px">send</mat-icon>In Sales queue · Sameer Joshi</span>
          } @else if (canHandOff()) {
            <button mat-flat-button (click)="handOff()" data-testid="handoff"><mat-icon>send</mat-icon>Hand off to Sales</button>
          } @else if (!['won', 'lost'].includes(lead().stage)) {
            <span matTooltip="Move the lead to Qualified or Proposal first"><button mat-stroked-button disabled><mat-icon>send</mat-icon>Hand off to Sales</button></span>
          }
        </div>

        <dl class="facts">
          <div><dt>Deal value</dt><dd><strong>{{ lead().value | inr: 'full' }}</strong></dd></div>
          <div><dt>Lead score</dt><dd><span class="score-bar"><span [style.width.%]="lead().score"></span></span> {{ lead().score }}/100</dd></div>
          <div><dt>Source</dt><dd><app-channel [channel]="lead().channel" /> <a class="link small" [routerLink]="['/marketing/campaigns', lead().campaignId]">{{ campaignName() }}</a></dd></div>
          <div><dt>Owner</dt><dd class="row"><app-avatar [userId]="lead().owner" [size]="22" />{{ ownerName() }}</dd></div>
          <div><dt>Interest</dt><dd>{{ lead().product }}</dd></div>
          <div><dt>Company</dt><dd>{{ lead().industry }} · {{ lead().size }} · {{ lead().city }}</dd></div>
          <div><dt>Contact</dt><dd><span class="mono small">{{ lead().email }}</span><br /><span class="mono small">{{ lead().phone }}</span></dd></div>
          <div><dt>Next follow-up</dt><dd [class.text-red]="overdue()">{{ lead().nextFollowUp ? (lead().nextFollowUp | appDate) : '—' }} @if (overdue()) { <strong>· overdue</strong> }</dd></div>
        </dl>

        <section class="ai card ai-card">
          <div class="row"><mat-icon class="ai-icon">auto_awesome</mat-icon><h3>AI summary</h3><span class="spacer"></span><span class="badge badge--ai">Demo AI</span></div>
          <p>{{ summary() }}</p>
          <div class="nba">
            <span class="small muted">Next best action</span>
            <div class="row"><mat-icon>bolt</mat-icon><strong class="nba__text">{{ nba().text }}</strong></div>
            <button mat-stroked-button (click)="doNba()" [disabled]="nbaDone()">{{ nbaDone() ? 'Task created' : nba().button }}</button>
          </div>
        </section>

        <mat-tab-group animationDuration="120ms" mat-stretch-tabs="false">
          <mat-tab [label]="'Timeline (' + lead().timeline.length + ')'">
            <ol class="timeline">
              @for (t of timeline(); track $index) {
                <li><span class="tl-icon"><mat-icon>{{ tlIcon[t.type] ?? 'circle' }}</mat-icon></span><div><div>{{ t.text }}</div><div class="small muted">{{ t.date | appDate: 'datetime' }}</div></div></li>
              }
            </ol>
          </mat-tab>
          <mat-tab [label]="'Notes (' + lead().notes.length + ')'">
            <div class="tab-pad">
              <mat-form-field class="full">
                <mat-label>Add a note</mat-label>
                <textarea matInput rows="2" [(ngModel)]="note"></textarea>
              </mat-form-field>
              <button mat-flat-button (click)="addNote()" [disabled]="!note.trim()">Save note</button>
              @for (n of lead().notes; track $index) {
                <div class="note"><div class="row small muted"><app-avatar [userId]="n.author" [size]="20" />{{ n.date | appDate: 'datetime' }}</div><p>{{ n.text }}</p></div>
              }
            </div>
          </mat-tab>
          <mat-tab [label]="'Tasks (' + openTasks() + ')'">
            <div class="tab-pad">
              <div class="row">
                <mat-form-field class="dense" style="flex:1"><input matInput placeholder="New task, e.g. Send case study" [(ngModel)]="task" aria-label="New task" (keydown.enter)="addTask()" /></mat-form-field>
                <button mat-stroked-button (click)="addTask()" [disabled]="!task.trim()">Add</button>
              </div>
              @for (t of lead().tasks; track t.id) {
                <label class="task" [class.task--done]="t.done">
                  <input type="checkbox" [checked]="t.done" (change)="api.toggleLeadTask(lead().id, t.id)" />
                  <span style="flex:1">{{ t.title }}</span>
                  <span class="small" [class.text-red]="!t.done && t.due && t.due < api.today()">{{ t.due | appDate: 'short' }}</span>
                </label>
              } @empty { <p class="muted small mt-8">No tasks.</p> }
            </div>
          </mat-tab>
        </mat-tab-group>
      </div>
    </aside>
  `,
  styles: `
    .backdrop { position: fixed; inset: 0; background: rgba(10, 10, 30, 0.35); z-index: 200; animation: fade 0.15s; }
    .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 520px; max-width: 100vw; background: var(--surface); z-index: 201; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; animation: slide 0.2s ease-out; }
    @keyframes slide { from { transform: translateX(40px); opacity: 0; } }
    @keyframes fade { from { opacity: 0; } }
    .drawer__head { display: flex; gap: 8px; padding: 20px 20px 12px; border-bottom: 1px solid var(--border); }
    .drawer__head h2 { font-size: 19px; }
    .drawer__body { padding: 16px 20px 32px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; margin: 0; }
    .facts dt { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .facts dd { margin: 2px 0 0; font-size: 13px; }
    .score-bar { display: inline-block; width: 70px; height: 6px; background: var(--surface-2); border-radius: 6px; overflow: hidden; vertical-align: middle; }
    .score-bar span { display: block; height: 100%; background: var(--accent); }
    .ai { display: flex; flex-direction: column; gap: 10px; padding: 16px; }
    .nba { background: var(--surface-2); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .nba .mat-icon { color: var(--amber); }
    .timeline { list-style: none; padding: 12px 0 0; margin: 0; display: flex; flex-direction: column; gap: 14px; }
    .timeline li { display: flex; gap: 12px; }
    .tl-icon { width: 30px; height: 30px; border-radius: 50%; background: var(--brand-soft); display: grid; place-items: center; flex-shrink: 0; }
    .tl-icon .mat-icon { font-size: 16px; width: 16px; height: 16px; color: var(--brand); }
    .tab-pad { padding-top: 12px; display: flex; flex-direction: column; gap: 10px; align-items: stretch; }
    .tab-pad > button { align-self: flex-start; }
    .note { border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
    .task { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
    .task--done span:first-of-type { text-decoration: line-through; color: var(--muted); }
    @media (max-width: 560px) { .facts { grid-template-columns: 1fr; } }
  `,
})
export class LeadDrawer {
  protected readonly api = inject(MarketingApi);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly lead = input.required<Lead>();
  readonly closed = output<void>();
  protected readonly stages: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];
  protected readonly stageLabel = STAGE_LABEL;
  protected readonly tlIcon = TL_ICON;
  protected readonly nbaDone = signal(false);
  note = '';
  task = '';

  protected readonly campaignName = computed(() => this.api.state().campaigns.find((c) => c.id === this.lead().campaignId)?.name ?? '');
  protected readonly ownerName = computed(() => this.api.state().users.find((u) => u.id === this.lead().owner)?.name ?? '');
  protected readonly overdue = computed(() => !!this.lead().nextFollowUp && this.lead().nextFollowUp! < this.api.today() && !['won', 'lost'].includes(this.lead().stage));
  protected readonly canHandOff = computed(() => ['qualified', 'proposal'].includes(this.lead().stage) && !this.lead().handedOff);
  protected readonly timeline = computed(() => [...this.lead().timeline].reverse());
  protected readonly openTasks = computed(() => this.lead().tasks.filter((t) => !t.done).length);

  protected readonly summary = computed(() => {
    const l = this.lead();
    const age = diffDays(l.createdAt, this.api.today());
    const touches = l.timeline.length;
    const last = l.timeline[l.timeline.length - 1];
    const lastAgo = last ? diffDays(last.date.slice(0, 10), this.api.today()) : 0;
    const scoreNote = l.score >= 75 ? 'well above average — treat as a priority' : l.score >= 55 ? 'about average for this stage' : 'below average; nurture rather than push';
    const size = l.size.split(' ')[0].toLowerCase();
    return `${l.title} at ${/^[aeiou]/.test(size) ? 'an' : 'a'} ${size} ${l.industry.toLowerCase()} company in ${l.city}, looking at ${l.product} worth ${formatInr(l.value)}. ` +
      `Came in ${age} days ago via “${this.campaignName()}” with ${touches} touchpoint${touches === 1 ? '' : 's'} so far; last activity ${lastAgo === 0 ? 'today' : lastAgo + ' days ago'}. ` +
      `Score ${l.score} is ${scoreNote}.${l.notes[0] ? ' Key context: ' + l.notes[0].text : ''}`;
  });

  protected readonly nba = computed(() => {
    const l = this.lead();
    const first = l.contact.split(' ')[0];
    switch (l.stage) {
      case 'new': return { text: `Call ${first} within 24 hours and share the IE3 savings case study on WhatsApp`, button: 'Create call task', task: `Call ${first} + send case study` };
      case 'contacted': return { text: `Book a plant visit — leads with a site visit close 2.4× more often`, button: 'Create site-visit task', task: 'Book plant visit' };
      case 'qualified': return { text: `Hand off to Sales with the budget and site notes, then send a payback calculation`, button: 'Create proposal task', task: 'Prepare payback calculation' };
      case 'proposal': return { text: `Follow up on the proposal — offer a call with an engineer to walk through the ROI`, button: 'Create follow-up task', task: 'Proposal follow-up call' };
      case 'won': return { text: `Ask ${first} for a referral and a short testimonial for LinkedIn`, button: 'Create referral task', task: 'Ask for referral & testimonial' };
      default: return { text: `Add to the “Cold lead re-engagement” workflow and revisit in 90 days`, button: 'Create reminder', task: 'Re-engage in 90 days' };
    }
  });

  move(stage: LeadStage) {
    this.api.moveLead(this.lead().id, stage);
    this.toast.show(`${this.lead().company} moved to ${STAGE_LABEL[stage]}`);
  }

  doNba() {
    const due = this.lead().stage === 'lost' ? addDays(this.api.today(), 90) : addDays(this.api.today(), 1);
    this.api.addLeadTask(this.lead().id, this.nba().task, due);
    this.nbaDone.set(true);
    this.toast.show(`Task added: ${this.nba().task}`);
  }

  handOff() {
    const l = this.lead();
    this.dialog.open(ConfirmDialog, {
      width: '480px',
      data: { title: `Hand off ${l.company} to Sales?`, icon: 'send', message: `The lead (${formatInr(l.value)}) moves into the Sales queue for Sameer Joshi. Marketing keeps visibility and attribution.`, confirm: 'Hand off', commentLabel: 'Note for Sales (optional)' },
    }).afterClosed().subscribe((r?: { comment: string }) => {
      if (!r) return;
      this.api.handOffToSales(l.id, r.comment);
      this.toast.show(`${l.company} handed off to Sales`, { link: `/marketing/leads?lead=${l.id}`, action: 'View' });
    });
  }

  addNote() {
    this.api.addLeadNote(this.lead().id, this.note.trim());
    this.note = '';
  }
  addTask() {
    if (!this.task.trim()) return;
    this.api.addLeadTask(this.lead().id, this.task.trim(), addDays(this.api.today(), 2));
    this.task = '';
  }
}

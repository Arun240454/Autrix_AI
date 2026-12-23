import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { addDays, atIST } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { ContentItem, Platform } from '../../../core/models';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { formatDate } from '../../../shared/format';
import { PLATFORMS } from '../../../shared/ui';

export interface ScheduleData { item?: ContentItem; date?: string }

@Component({
  selector: 'app-schedule-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule],
  template: `
    <h2 mat-dialog-title class="dialog-title"><mat-icon>event</mat-icon>{{ data.item ? 'Schedule post' : 'New scheduled post' }}</h2>
    <mat-dialog-content>
      <div class="sched">
        <div class="form">
          <span class="small muted">Platform</span>
          <mat-button-toggle-group [value]="platform()" (change)="platform.set($event.value)" aria-label="Platform" hideSingleSelectionIndicator class="plat">
            @for (p of platformList; track p.id) { <mat-button-toggle [value]="p.id"><span class="dot" [style.background]="p.color"></span>{{ p.label }}</mat-button-toggle> }
          </mat-button-toggle-group>
          <mat-form-field class="full mt-8"><mat-label>Title (internal)</mat-label><input matInput [ngModel]="title()" (ngModelChange)="title.set($event)" /></mat-form-field>
          <mat-form-field class="full"><mat-label>Post text</mat-label>
            <textarea matInput rows="6" [ngModel]="body()" (ngModelChange)="body.set($event)" data-testid="post-text"></textarea>
            <mat-hint align="end" [class.text-red]="over()">{{ body().length }}{{ platform() === 'x' ? ' / 280' : '' }}</mat-hint>
          </mat-form-field>
          <mat-form-field class="full"><mat-label>Hashtags</mat-label><input matInput [ngModel]="tags()" (ngModelChange)="tags.set($event)" /></mat-form-field>
          <div class="two">
            <mat-form-field><mat-label>Date</mat-label><input matInput type="date" [min]="today" [ngModel]="date()" (ngModelChange)="date.set($event)" /></mat-form-field>
            <mat-form-field><mat-label>Time (IST)</mat-label><input matInput type="time" [ngModel]="time()" (ngModelChange)="time.set($event)" /></mat-form-field>
          </div>
          <p class="small muted"><mat-icon style="font-size:14px;width:14px;height:14px;vertical-align:middle">tips_and_updates</mat-icon> Best time for {{ platforms[platform()].label }}: {{ bestTime() }}</p>
          @if (needsApproval()) { <p class="small approval"><mat-icon>verified_user</mat-icon>As a Marketing Executive this post goes to the approval inbox first; it is scheduled automatically once approved.</p> }
        </div>

        <div class="preview" aria-label="Live post preview">
          <span class="small muted">Live preview · {{ platforms[platform()].label }}</span>
          <div class="pv pv--{{ platform() }}">
            @switch (platform()) {
              @case ('instagram') {
                <div class="pv__top"><span class="pv__logo">A</span><strong>autrix.demo</strong><span class="spacer"></span>•••</div>
                <div class="pv__img pv__img--square"><mat-icon>image</mat-icon><span>{{ title() || 'Your image' }}</span></div>
                <div class="pv__icons">♡ 💬 ↗</div>
                <div class="pv__text"><strong>autrix.demo</strong> {{ body() }} <span class="pv__tags">{{ tags() }}</span></div>
              }
              @case ('x') {
                <div class="pv__row"><span class="pv__logo">A</span><div><strong>Autrix Demo Industries</strong> <span class="muted">&#64;autrixdemo · now</span>
                  <div class="pv__text">{{ body().slice(0, 280) }} <span class="pv__tags">{{ tags() }}</span></div>
                  <div class="pv__img"><mat-icon>image</mat-icon></div>
                  <div class="pv__icons muted">💬 12 · 🔁 8 · ♡ 64</div></div></div>
              }
              @case ('youtube') {
                <div class="pv__img pv__img--video"><mat-icon>play_circle</mat-icon><span class="pv__dur">1:02</span></div>
                <div class="pv__row mt-8"><span class="pv__logo">A</span><div><strong>{{ title() || 'Video title' }}</strong><div class="muted small">Autrix Demo Industries · Premieres {{ when() }}</div></div></div>
                <div class="pv__text small">{{ body() }}</div>
              }
              @default {
                <div class="pv__row"><span class="pv__logo">A</span><div><strong>Autrix Demo Industries</strong><div class="muted small">{{ platform() === 'linkedin' ? '12,480 followers · ' : '' }}{{ when() }} · 🌐</div></div></div>
                <div class="pv__text">{{ body() }} <span class="pv__tags">{{ tags() }}</span></div>
                <div class="pv__img"><mat-icon>image</mat-icon><span>{{ title() }}</span></div>
                <div class="pv__icons muted">👍 Like · 💬 Comment · ↗ {{ platform() === 'linkedin' ? 'Repost' : 'Share' }}</div>
              }
            }
          </div>
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button (click)="save()" [disabled]="!body().trim() || !title().trim() || over() || !date()" data-testid="schedule-save">
        <mat-icon>{{ needsApproval() ? 'send' : 'schedule_send' }}</mat-icon>{{ needsApproval() ? 'Submit for approval' : 'Schedule' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .sched { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px; width: 880px; max-width: 100%; }
    .form { display: flex; flex-direction: column; gap: 4px; }
    .plat { flex-wrap: wrap; font-size: 12px; }
    .plat .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .approval { display: flex; gap: 6px; background: var(--amber-soft); padding: 8px 10px; border-radius: 8px; }
    .approval .mat-icon { color: var(--amber); font-size: 18px; width: 18px; height: 18px; }
    .preview { background: var(--surface-2); border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
    .pv { background: #fff; color: #1f2333; border-radius: 12px; padding: 14px; box-shadow: var(--shadow); font-size: 13px; display: flex; flex-direction: column; gap: 10px; }
    .pv--x { border-radius: 16px; }
    .pv__top, .pv__row { display: flex; gap: 10px; align-items: center; }
    .pv__row { align-items: flex-start; }
    .pv__logo { width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, #5b54e8, #14b8a6); color: #fff; display: grid; place-items: center; font-weight: 800; flex-shrink: 0; }
    .pv__text { white-space: pre-line; line-height: 1.45; }
    .pv__tags { color: #0a66c2; }
    .pv__img { height: 150px; border-radius: 8px; background: linear-gradient(135deg, #c7d2fe, #99f6e4); display: grid; place-items: center; color: #3f37c9; text-align: center; font-weight: 600; padding: 8px; position: relative; }
    .pv__img .mat-icon { font-size: 32px; width: 32px; height: 32px; }
    .pv__img--square { height: 220px; border-radius: 0; margin: 0 -14px; }
    .pv__img--video { height: 170px; background: linear-gradient(135deg, #1e1b4b, #0f766e); color: #fff; }
    .pv__img--video .mat-icon { font-size: 52px; width: 52px; height: 52px; }
    .pv__dur { position: absolute; right: 8px; bottom: 8px; background: rgba(0, 0, 0, 0.75); color: #fff; font-size: 11px; padding: 1px 5px; border-radius: 4px; }
    .pv__icons { font-size: 13px; }
    @media (max-width: 860px) { .sched { grid-template-columns: 1fr; } }
  `,
})
export class ScheduleDialog {
  private readonly api = inject(MarketingApi);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly ref = inject(MatDialogRef<ScheduleDialog>);
  protected readonly data = inject<ScheduleData>(MAT_DIALOG_DATA);
  protected readonly platforms = PLATFORMS;
  protected readonly platformList = Object.entries(PLATFORMS).map(([id, p]) => ({ id: id as Platform, ...p }));
  protected readonly today = this.api.today();

  protected readonly platform = signal<Platform>(this.data.item?.platform ?? 'linkedin');
  protected readonly title = signal(this.data.item?.title ?? '');
  protected readonly body = signal(this.data.item?.body ?? 'Winter is the best time to service your pumps before the summer peak. Book a free health check this week and get a written report from our engineers.');
  protected readonly tags = signal((this.data.item?.hashtags ?? ['#AutrixDemo', '#Maintenance', '#Manufacturing']).join(' '));
  protected readonly date = signal(this.data.date && this.data.date >= this.today ? this.data.date : addDays(this.today, 1));
  protected readonly time = signal('10:30');

  protected readonly over = computed(() => this.platform() === 'x' && this.body().length > 280);
  protected readonly when = computed(() => `${formatDate(this.date(), 'short')}, ${formatDate(`${this.date()}T${this.time()}`, 'time')}`);
  protected readonly bestTime = computed(() => ({ linkedin: 'Tue–Thu, 10–11 AM', instagram: 'Weekdays, 7–9 PM', facebook: 'Weekdays, 1–3 PM', x: 'Weekdays, 12–1 PM', youtube: 'Fri–Sun, 5–7 PM' })[this.platform()]);
  protected readonly needsApproval = computed(() => !this.session.canApprove() && (!this.data.item || !['approved', 'scheduled'].includes(this.data.item.status)));

  save() {
    const [hh, mm] = this.time().split(':').map(Number);
    const at = atIST(this.date(), hh, mm);
    const patch = { title: this.title().trim(), body: this.body().trim(), platform: this.platform(), hashtags: this.tags().split(/\s+/).filter(Boolean) };
    let id = this.data.item?.id;
    if (id) this.api.updateContent(id, patch);
    else id = this.api.createContent({ ...patch, kind: 'Post', imagePrompt: `Image for: ${patch.title}` }).id;

    if (this.needsApproval()) {
      this.api.updateContent(id, { scheduledAt: at });
      this.api.submitForApproval(id);
      this.toast.show('Sent for approval – it will be scheduled once approved', { link: '/approvals', kind: 'info' });
    } else {
      this.api.updateContent(id, { status: 'scheduled', scheduledAt: at });
      const pending = this.api.state().approvals.find((a) => a.refId === id && a.status === 'pending');
      if (pending) this.api.decide(pending.id, 'approved', 'Approved while scheduling');
      this.toast.show(`Scheduled on ${PLATFORMS[this.platform()].label} for ${this.when()} IST`, { link: '/marketing/social' });
    }
    this.ref.close(id);
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { addDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { Automation, MessageTemplate } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { formatDate } from '../../../shared/format';

export function fillTemplate(text: string, today: string) {
  const vars: Record<string, string> = { first_name: 'Rahul', owner_name: 'Priya Nair', company: 'Sapphire Textile Mills', product: 'IE3 motors', days: '52', expiry_date: formatDate(addDays(today, 30)) };
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? k);
}

export interface TestSendData { automation: Automation | null; template: MessageTemplate; previewOnly?: boolean }

@Component({
  selector: 'app-test-send-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatInputModule],
  template: `
    <h2 mat-dialog-title class="dialog-title"><mat-icon>{{ data.template.channel === 'whatsapp' ? 'chat' : 'mail' }}</mat-icon>{{ data.previewOnly ? 'Template preview' : 'Test send' }} · {{ data.template.name }}</h2>
    <mat-dialog-content>
      <div class="ts">
        <div class="device-wrap">
          @if (data.template.channel === 'whatsapp') {
            <div class="phone" aria-label="WhatsApp preview">
              <div class="phone__bar"><mat-icon>arrow_back</mat-icon><span class="phone__avatar">A</span><div><strong>Autrix Demo Industries</strong><div class="tiny">Business account ✓</div></div></div>
              <div class="phone__chat">
                <div class="bubble">{{ text }}<span class="meta">{{ time }} @if (stage() >= 3) { <span class="ticks" [class.ticks--read]="stage() >= 4">✓✓</span> } @else if (stage() >= 2) { <span class="ticks">✓</span> }</span></div>
                <div class="quick"><span>Call me back</span><span>Not now</span></div>
              </div>
            </div>
          } @else {
            <div class="mail" aria-label="Email preview">
              <div class="mail__head"><div><span class="tiny muted">From</span> Team Autrix Demo &lt;hello&#64;example.com&gt;</div><div><span class="tiny muted">To</span> {{ recipient }}</div><div class="mail__subj">{{ subject }}</div></div>
              <div class="mail__logo">Autrix Demo Industries</div>
              <div class="mail__body">{{ text }}</div>
              <div class="mail__foot">You received this because you enquired with Autrix Demo Industries. Unsubscribe · Sample email, not sent.</div>
            </div>
          }
        </div>
        <div class="side">
          <span class="badge" [class.badge--green]="data.template.status.startsWith('Approved') || data.template.status === 'Active'" [class.badge--red]="data.template.status.startsWith('Paused')">{{ data.template.status }}</span>
          <p class="small muted">{{ data.template.category }} · {{ data.template.language === 'hi' ? 'Hindi' : 'English' }}. Variables are filled with sample values.</p>
          @if (!data.previewOnly) {
            <mat-form-field class="full"><mat-label>Test recipient</mat-label><input matInput [(ngModel)]="recipient" [disabled]="stage() > 0" /></mat-form-field>
            @if (data.template.status.startsWith('Paused')) {
              <p class="small text-red">Meta has paused this template. Pick an approved template in the configuration panel before sending.</p>
            }
            <button mat-flat-button (click)="send()" [disabled]="stage() > 0 || data.template.status.startsWith('Paused')" data-testid="send-test"><mat-icon>send</mat-icon>Send test</button>
            <ol class="receipt" aria-live="polite">
              @for (s of steps; track s; let i = $index) {
                <li [class.on]="stage() > i"><mat-icon>{{ stage() > i ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>{{ s }}</li>
              }
            </ol>
            @if (stage() >= steps.length) { <p class="small text-green">Delivery receipt logged in run history. Nothing was actually sent.</p> }
          }
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-button mat-dialog-close>Close</button></mat-dialog-actions>
  `,
  styles: `
    .ts { display: grid; grid-template-columns: 340px 1fr; gap: 24px; width: 760px; max-width: 100%; }
    .device-wrap { display: flex; justify-content: center; }
    .phone { width: 300px; border-radius: 28px; border: 8px solid #1f2333; overflow: hidden; background: #e5ddd5; }
    .phone__bar { background: #075e54; color: #fff; display: flex; gap: 8px; align-items: center; padding: 10px; font-size: 13px; }
    .phone__avatar { width: 30px; height: 30px; border-radius: 50%; background: linear-gradient(135deg, #5b54e8, #14b8a6); display: grid; place-items: center; font-weight: 700; }
    .tiny { font-size: 10.5px; opacity: 0.85; }
    .phone__chat { min-height: 360px; padding: 14px 10px; display: flex; flex-direction: column; gap: 6px; background-image: radial-gradient(rgba(0,0,0,0.04) 1px, transparent 1px); background-size: 12px 12px; }
    .bubble { background: #fff; color: #111; border-radius: 0 10px 10px 10px; padding: 8px 10px; font-size: 13px; max-width: 92%; white-space: pre-line; box-shadow: 0 1px 1px rgba(0,0,0,0.1); }
    .meta { display: block; text-align: right; font-size: 10px; color: #667; margin-top: 4px; }
    .ticks { color: #8a8a8a; } .ticks--read { color: #34b7f1; }
    .quick { display: flex; gap: 6px; }
    .quick span { background: #fff; color: #128c7e; border-radius: 8px; padding: 6px 10px; font-size: 12px; flex: 1; text-align: center; }
    .mail { width: 100%; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: #fff; color: #1f2333; font-size: 13px; }
    .mail__head { padding: 12px; border-bottom: 1px solid #e5e7eb; display: flex; flex-direction: column; gap: 2px; }
    .mail__subj { font-weight: 700; font-size: 15px; margin-top: 6px; }
    .mail__logo { background: linear-gradient(90deg, #3f37c9, #0d9488); color: #fff; padding: 14px; font-weight: 700; }
    .mail__body { padding: 16px; white-space: pre-line; line-height: 1.55; }
    .mail__foot { padding: 10px 16px; font-size: 11px; color: #6b7280; background: #f9fafb; }
    .side { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
    .receipt { list-style: none; padding: 0; margin: 8px 0 0; display: flex; flex-direction: column; gap: 6px; }
    .receipt li { display: flex; gap: 6px; align-items: center; color: var(--muted); font-size: 13px; }
    .receipt li.on { color: var(--green); }
    .receipt .mat-icon { font-size: 18px; width: 18px; height: 18px; }
    @media (max-width: 760px) { .ts { grid-template-columns: 1fr; } }
  `,
})
export class TestSendDialog {
  private readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  protected readonly data = inject<TestSendData>(MAT_DIALOG_DATA);
  protected readonly stage = signal(0);
  protected readonly steps = ['Queued', 'Sent', 'Delivered', 'Read'];
  protected readonly text = fillTemplate(this.data.template.body, this.api.today());
  protected readonly subject = fillTemplate(this.data.template.subject ?? '', this.api.today());
  protected readonly time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date());
  recipient = this.data.template.channel === 'whatsapp' ? '+91 55500 01234' : 'test.user@example.com';
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  send() {
    this.steps.forEach((_, i) => this.timers.push(setTimeout(() => {
      this.stage.set(i + 1);
      if (i === this.steps.length - 1) {
        this.api.logTestSend(this.data.automation?.id ?? 'template', this.recipient);
        this.toast.show(`Test delivered to ${this.recipient} (simulated)`);
      }
    }, 500 + i * 700)));
  }
}

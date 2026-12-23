import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { MarketingApi } from '../../../core/marketing-api';
import { Automation as AutomationModel, MessageTemplate } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { AppDatePipe, NumPipe, formatNum } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { pageLoading, sum } from '../../../shared/util';
import { EmptyState, PageHeader, Skeleton } from '../../../shared/ui';
import { TestSendDialog } from './test-send-dialog';

const TRIGGERS = ['New lead created', 'No activity for 30 days', 'Stage changed to Proposal', 'Form submitted: Webinar', 'Every Monday 10:00', '30 days before AMC expiry', 'Lead score above 75'];

@Component({
  selector: 'app-automation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MatSlideToggleModule, MatTabsModule, MatTooltipModule, RouterLink, PageHeader, KpiCard, Skeleton, EmptyState, AppDatePipe, NumPipe],
  templateUrl: './automation.html',
  styleUrl: './automation.scss',
})
export class Automation {
  protected readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly loading = pageLoading();
  protected readonly triggers = TRIGGERS;
  protected readonly selectedId = signal<string>('A5');
  protected readonly runFilter = signal<'all' | 'selected'>('all');

  private readonly d = computed(() => this.api.state().automation);
  protected readonly automations = computed(() => this.d().automations);
  protected readonly templates = computed(() => this.d().templates);
  protected readonly selected = computed(() => this.automations().find((a) => a.id === this.selectedId()) ?? null);
  protected readonly runs = computed(() => this.d().runs.filter((r) => this.runFilter() === 'all' || r.automationId === this.selectedId()).slice(0, 30));

  // config form (edited copy)
  cfg = { trigger: '', filter: '', waitDays: 1, templateId: '' };

  constructor() {
    effect(() => {
      const a = this.selected();
      if (!a) return;
      const def = this.templates().find((t) => t.channel === (a.channel === 'email' ? 'email' : 'whatsapp'));
      this.cfg = { trigger: a.trigger, filter: a.filter, waitDays: a.waitDays ?? 1, templateId: a.templateId ?? (a.failing ? 'TP4' : def?.id ?? '') };
    });
  }

  protected readonly kpi = computed(() => {
    const as = this.automations();
    const sent = sum(as, (a) => a.sent);
    const del = sum(as, (a) => a.delivered);
    return {
      active: String(as.filter((a) => a.status === 'on').length), total: as.length,
      sent: formatNum(sent), delivery: sent ? `${((del / sent) * 100).toFixed(1)}%` : '–',
      reply: del ? `${((sum(as, (a) => a.replied) / del) * 100).toFixed(1)}%` : '–',
      failing: String(as.filter((a) => a.failing).length),
    };
  });

  protected readonly templateOptions = computed(() => {
    const a = this.selected();
    if (!a) return [];
    return this.templates().filter((t) => a.channel === 'both' || t.channel === a.channel);
  });

  name(id: string) {
    return this.automations().find((a) => a.id === id)?.name ?? (id === 'template' ? 'Template test' : id);
  }
  rate(a: number, b: number) {
    return b ? `${((a / b) * 100).toFixed(0)}%` : '–';
  }
  toggle(a: AutomationModel) {
    this.api.toggleAutomation(a.id);
    this.toast.show(`${a.name} turned ${a.status === 'on' ? 'off' : 'on'}`);
  }
  save() {
    const a = this.selected();
    if (!a) return;
    const fixed = a.failing && this.cfg.templateId !== 'TP4';
    this.api.updateAutomation(a.id, { trigger: this.cfg.trigger, filter: this.cfg.filter, waitDays: this.cfg.waitDays, templateId: this.cfg.templateId });
    this.toast.show(fixed ? `${a.name}: switched to an approved template – automation healthy again` : `${a.name} saved`);
  }
  testSend() {
    const a = this.selected();
    const t = this.templates().find((x) => x.id === this.cfg.templateId) ?? this.templateOptions()[0];
    if (!t) return;
    this.dialog.open(TestSendDialog, { data: { automation: a, template: t }, maxWidth: '96vw', autoFocus: false });
  }
  preview(t: MessageTemplate) {
    this.dialog.open(TestSendDialog, { data: { automation: null, template: t, previewOnly: true }, maxWidth: '96vw', autoFocus: false });
  }
}

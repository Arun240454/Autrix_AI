import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Brief, Improve, Variant, generateVariants, improve } from '../../../core/content-generator';
import { addDays, dateOf } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { Approval, ContentItem, ContentStatus, Platform } from '../../../core/models';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { ContentCalendar } from '../../../shared/content-calendar';
import { ConfirmDialog } from '../../../shared/dialogs';
import { AppDatePipe, NumPipe, formatDate } from '../../../shared/format';
import { pageLoading, sum } from '../../../shared/util';
import { Avatar, EmptyState, PLATFORMS, PageHeader, PlatformChip, Skeleton } from '../../../shared/ui';
import { ScheduleDialog } from '../social/schedule-dialog';

const COLUMNS: { id: ContentStatus; label: string; color: string; icon: string }[] = [
  { id: 'draft', label: 'Draft', color: '#94a3b8', icon: 'edit' },
  { id: 'review', label: 'In review', color: '#f59e0b', icon: 'hourglass_top' },
  { id: 'approved', label: 'Approved', color: '#0d9488', icon: 'verified' },
  { id: 'scheduled', label: 'Scheduled', color: '#4f46e5', icon: 'schedule' },
  { id: 'published', label: 'Published', color: '#16a34a', icon: 'public' },
];

@Component({
  selector: 'app-content-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DragDropModule, FormsModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatMenuModule, MatProgressBarModule, MatSelectModule, MatTabsModule, MatTooltipModule, PageHeader, Skeleton, EmptyState, PlatformChip, Avatar, AppChart, ContentCalendar, AppDatePipe, NumPipe],
  templateUrl: './content-studio.html',
  styleUrl: './content-studio.scss',
})
export class ContentStudio {
  protected readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly loading = pageLoading();
  protected readonly columns = COLUMNS;
  protected readonly platforms = PLATFORMS;
  protected readonly platformList = Object.entries(PLATFORMS).map(([id, p]) => ({ id: id as Platform, ...p }));
  protected readonly tab = signal(0);

  // ---------- workspace ----------
  brief: Brief = { goal: 'Generate leads', audience: 'Plant & maintenance heads', tone: 'Professional', platform: 'linkedin', language: 'en', topic: 'IE3 motors that cut power bills by up to 18%' };
  protected readonly goals = ['Generate leads', 'Promote an offer', 'Build awareness', 'Educate', 'Promote an event'];
  protected readonly audiences = ['Plant & maintenance heads', 'Procurement teams', 'Dealers & distributors', 'Farmers & contractors'];
  protected readonly tones = ['Professional', 'Friendly', 'Bold', 'Educational'];
  protected readonly generating = signal(false);
  protected readonly variants = signal<Variant[]>([]);
  protected readonly busyVariant = signal<string | null>(null);
  protected readonly savedVariants = signal<Record<string, string>>({});

  // ---------- board / data ----------
  private readonly content = computed(() => this.api.state().content);
  protected readonly board = computed(() =>
    COLUMNS.map((c) => {
      const all = this.content().filter((x) => x.status === c.id).sort((a, b) => (b.scheduledAt ?? b.createdAt).localeCompare(a.scheduledAt ?? a.createdAt));
      return { ...c, total: all.length, items: c.id === 'published' ? all.slice(0, 8) : all };
    }));
  protected readonly calendarItems = computed(() => this.content().filter((c) => (c.status === 'scheduled' || c.status === 'published' || c.status === 'approved') && (c.scheduledAt || c.publishedAt)));
  protected readonly queue = computed(() => {
    const s = this.api.state();
    return s.content.filter((c) => c.status === 'review').map((c) => ({ c, a: s.approvals.find((a) => a.id === c.approvalId && a.status === 'pending') ?? null }));
  });

  protected readonly perf = computed(() => {
    const today = this.api.today();
    const pub = this.content().filter((c) => c.metrics && c.publishedAt);
    const weeks = Array.from({ length: 12 }, (_, i) => addDays(today, -7 * (12 - i)));
    const rows = weeks.map((start) => {
      const end = addDays(start, 7);
      const items = pub.filter((c) => dateOf(c.publishedAt!) >= start && dateOf(c.publishedAt!) < end);
      return { start, eng: sum(items, (c) => c.metrics!.likes + c.metrics!.comments + c.metrics!.shares), reach: sum(items, (c) => c.metrics!.reach), posts: items.length };
    });
    const top = [...pub].sort((a, b) => eng(b) - eng(a)).slice(0, 5);
    const byLang = (l: 'en' | 'hi') => {
      const xs = pub.filter((c) => c.language === l);
      const reach = sum(xs, (c) => c.metrics!.reach);
      return reach ? (sum(xs, eng) / reach) * 100 : 0;
    };
    return {
      labels: rows.map((r) => formatDate(r.start, 'short')),
      series: [
        { label: 'Engagements', data: rows.map((r) => r.eng), color: '#0d9488', type: 'bar' as const },
        { label: 'Reach', data: rows.map((r) => r.reach), color: '#4f46e5', type: 'line' as const, axis: 'y1' as const },
      ],
      top,
      en: byLang('en'),
      hi: byLang('hi'),
      posts: pub.length,
    };
  });

  generate() {
    this.generating.set(true);
    this.variants.set([]);
    this.savedVariants.set({});
    setTimeout(() => {
      this.variants.set(generateVariants(this.brief));
      this.generating.set(false);
    }, 1300);
  }

  edit(id: string, body: string) {
    this.variants.update((vs) => vs.map((v) => (v.id === id ? { ...v, body } : v)));
  }

  improve(v: Variant, action: Improve) {
    this.busyVariant.set(v.id);
    setTimeout(() => {
      this.variants.update((vs) => vs.map((x) => (x.id === v.id ? improve(x, action, this.brief) : x)));
      this.busyVariant.set(null);
    }, 650);
  }

  saveVariant(v: Variant, submit: boolean) {
    const title = `${this.brief.topic.slice(0, 48)}${this.brief.topic.length > 48 ? '…' : ''} (${v.angle})`;
    const item = this.api.createContent({ title, body: v.body, platform: this.brief.platform, language: v.language, hashtags: v.hashtags, imagePrompt: v.imagePrompt, kind: this.brief.goal });
    if (submit && this.session.canApprove()) {
      this.api.updateContent(item.id, { status: 'approved' });
      this.savedVariants.update((m) => ({ ...m, [v.id]: 'Approved' }));
      this.toast.show('Saved and approved – ready to schedule', { link: '/marketing/content' });
    } else if (submit) {
      this.api.submitForApproval(item.id);
      this.savedVariants.update((m) => ({ ...m, [v.id]: 'Submitted for approval' }));
      this.toast.show('Submitted for approval – the Marketing Head has been notified', { link: '/approvals', action: 'Inbox' });
    } else {
      this.savedVariants.update((m) => ({ ...m, [v.id]: 'Saved as draft' }));
      this.toast.show('Saved to drafts');
    }
  }

  copy(v: Variant) {
    navigator.clipboard?.writeText(`${v.body}\n\n${v.hashtags.join(' ')}`).then(
      () => this.toast.show('Copied to clipboard'),
      () => this.toast.show('Copy is not available in this browser', { kind: 'warn' }),
    );
  }

  // ---------- board actions ----------
  drop(e: CdkDragDrop<ContentStatus, ContentStatus, ContentItem>) {
    const to = e.container.data;
    const item = e.item.data;
    if (item.status === to) return;
    if (to === 'scheduled' && !item.scheduledAt) { this.schedule(item); return; }
    const r = this.api.moveContent(item.id, to);
    if (r.ok) this.toast.show(`${item.title}: ${r.message}`);
    else if (r.message) this.toast.show(r.message, { kind: 'warn' });
  }

  move(item: ContentItem, to: ContentStatus) {
    const r = this.api.moveContent(item.id, to);
    if (r.message) this.toast.show(r.ok ? `${item.title}: ${r.message}` : r.message, { kind: r.ok ? 'success' : 'warn' });
  }

  schedule(item?: ContentItem, date?: string) {
    this.dialog.open(ScheduleDialog, { data: { item, date }, maxWidth: '96vw', autoFocus: false });
  }

  decide(a: Approval, c: ContentItem, decision: 'approved' | 'rejected') {
    this.dialog.open(ConfirmDialog, {
      width: '460px',
      data: { title: `${decision === 'approved' ? 'Approve' : 'Reject'} “${c.title}”?`, message: decision === 'approved' ? 'It becomes ready to schedule and the author is notified.' : 'It goes back to Draft with your comment.', confirm: decision === 'approved' ? 'Approve' : 'Reject', commentLabel: decision === 'approved' ? 'Comment (optional)' : 'What should change?', commentRequired: decision === 'rejected', tone: decision === 'rejected' ? 'warn' : 'primary' },
    }).afterClosed().subscribe((r?: { comment: string }) => {
      if (!r) return;
      this.api.decide(a.id, decision, r.comment);
      this.toast.show(`${decision === 'approved' ? 'Approved' : 'Sent back'}: ${c.title}`);
    });
  }

  userName(id: string) {
    return this.api.state().users.find((u) => u.id === id)?.name ?? '';
  }
}

function eng(c: ContentItem) {
  return c.metrics ? c.metrics.likes + c.metrics.comments + c.metrics.shares : 0;
}

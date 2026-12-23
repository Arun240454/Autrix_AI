import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { addDays, dateOf } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { ContentItem, SocialComment } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { ContentCalendar } from '../../../shared/content-calendar';
import { streamText } from '../../../shared/dialogs';
import { AppDatePipe, NumPipe, formatDate, formatNum } from '../../../shared/format';
import { KpiCard } from '../../../shared/kpi-card';
import { pageLoading, sum } from '../../../shared/util';
import { EmptyState, PageHeader, PlatformChip, Skeleton } from '../../../shared/ui';
import { ScheduleDialog } from './schedule-dialog';

const REPLIES: Record<string, string[]> = {
  positive: ['Thank you so much, {name}! 🙏 Comments like yours keep our service team going. We have shared your note with them.', 'Delighted to hear this, {name}! If you ever need a quick health check, just WhatsApp us on +91 55500 01234.'],
  neutral: ['Great question, {name}! I have sent you a DM with the details. You can also reach our team on +91 55500 01234 (Mon–Sat, 9–7).', 'Thanks for asking, {name}. Yes — our team will share the full details with you over DM today.'],
  negative: ['We are sorry about this, {name}. This is not the experience we want for you. Our service head will call you today — could you DM us your ticket number?', 'Apologies, {name}. We have escalated this to our team and someone will reach out within 2 hours.'],
};

@Component({
  selector: 'app-social',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTabsModule, MatTooltipModule, PageHeader, KpiCard, Skeleton, EmptyState, AppChart, ContentCalendar, PlatformChip, AppDatePipe, NumPipe],
  template: `
    <div class="page">
      <app-page-header code="MKT-04" title="Social Media Management" description="Plan posts across LinkedIn, Instagram, Facebook, X and YouTube, preview them per platform, and respond to comments with AI help.">
        <button mat-flat-button (click)="schedule()" data-testid="new-post"><mat-icon>add</mat-icon>New post</button>
      </app-page-header>

      @if (loading()) {
        <app-skeleton variant="kpis" [count]="5" />
        <app-skeleton variant="chart" />
      } @else {
        <div class="grid grid--kpi">
          <app-kpi-card label="Reach (30 days)" [value]="kpi().reach" [delta]="kpi().reachDelta" icon="visibility" color="#4f46e5" />
          <app-kpi-card label="Engagements" [value]="kpi().eng" [delta]="kpi().engDelta" icon="favorite" color="#e11d48" />
          <app-kpi-card label="Engagement rate" [value]="kpi().er" icon="percent" color="#0d9488" hint="likes + comments + shares ÷ reach" />
          <app-kpi-card label="Scheduled posts" [value]="kpi().scheduled" icon="schedule" color="#f59e0b" hint="next 30 days" />
          <app-kpi-card label="Positive sentiment" [value]="kpi().positive" icon="sentiment_satisfied" color="#22c55e" hint="recent comments" />
        </div>

        <section class="card">
          <app-content-calendar [items]="calItems()" [today]="api.today()" (itemClick)="open($event)" (dayClick)="schedule(undefined, $event)" />
        </section>

        <div class="grid grid--2-1">
          <section class="card">
            <div class="card__head"><h2>Engagement<span class="sub">Weekly likes, comments and shares (bars) and reach (line)</span></h2></div>
            <app-chart type="bar" [stacked]="true" [labels]="eng().labels" [series]="eng().series" [height]="280" ariaLabel="Weekly social engagement by type, stacked, and reach as a line" />
          </section>
          <section class="card">
            <div class="card__head"><h2>Comment sentiment<span class="sub">{{ comments().length }} recent comments</span></h2></div>
            <app-chart type="doughnut" [labels]="['Positive', 'Neutral', 'Negative']" [series]="[{ label: 'Comments', data: sentiment(), color: '' }]" [colors]="['#22c55e', '#94a3b8', '#ef4444']" [height]="230" ariaLabel="Sentiment split of recent comments" />
          </section>
        </div>

        <div class="grid grid--2">
          <section class="card card--flush">
            <mat-tab-group animationDuration="120ms" mat-stretch-tabs="false">
              <mat-tab [label]="'Scheduled (' + scheduled().length + ')'">
                <div class="list">
                  @for (c of scheduled(); track c.id) {
                    <button class="li" (click)="open(c)"><app-platform [platform]="c.platform" [iconOnly]="true" /><span class="li__t">{{ c.title }}</span><span class="small muted">{{ c.scheduledAt | appDate: 'datetime' }}</span></button>
                  } @empty { <app-empty-state icon="event" title="Nothing scheduled" text="Click a day on the calendar to plan a post." /> }
                </div>
              </mat-tab>
              <mat-tab label="Published">
                <div class="list">
                  @for (c of publishedList(); track c.id) {
                    <div class="li"><app-platform [platform]="c.platform" [iconOnly]="true" /><span class="li__t">{{ c.title }}</span><span class="small muted">{{ c.publishedAt | appDate: 'short' }} · {{ c.metrics?.reach | num }} reach</span></div>
                  }
                </div>
              </mat-tab>
              <mat-tab label="Top posts">
                <div class="table-wrap">
                  <table class="data">
                    <thead><tr><th>Post</th><th class="num">Reach</th><th class="num">Likes</th><th class="num">Comments</th><th class="num">Shares</th><th class="num">ER</th></tr></thead>
                    <tbody>
                      @for (c of top(); track c.id) {
                        <tr><td><div class="row"><app-platform [platform]="c.platform" [iconOnly]="true" /><span class="cell-title">{{ c.title }}</span></div></td>
                          <td class="num">{{ c.metrics!.reach | num }}</td><td class="num">{{ c.metrics!.likes | num }}</td><td class="num">{{ c.metrics!.comments }}</td><td class="num">{{ c.metrics!.shares }}</td>
                          <td class="num">{{ ((c.metrics!.likes + c.metrics!.comments + c.metrics!.shares) / c.metrics!.reach * 100).toFixed(1) }}%</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              </mat-tab>
            </mat-tab-group>
          </section>

          <section class="card">
            <div class="card__head"><h2>Recent comments<span class="sub">Reply faster with AI-suggested responses</span></h2></div>
            <div class="comments">
              @for (c of comments(); track c.id) {
                <article class="comment">
                  <div class="row row--wrap">
                    <strong class="small">{{ c.author }}</strong><app-platform [platform]="c.platform" [iconOnly]="true" />
                    <span class="badge" [class.badge--green]="c.sentiment === 'positive'" [class.badge--grey]="c.sentiment === 'neutral'" [class.badge--red]="c.sentiment === 'negative'">{{ c.sentiment }}</span>
                    <span class="spacer"></span><span class="small muted">{{ c.date | appDate: 'short' }}</span>
                  </div>
                  <p>{{ c.text }}</p>
                  <span class="small muted">on “{{ postTitle(c.contentId) }}”</span>
                  @if (c.replied) {
                    <div class="reply reply--done"><mat-icon>reply</mat-icon><span>{{ c.reply }}</span></div>
                  } @else if (drafts()[c.id] !== undefined) {
                    <div class="reply"><mat-icon class="ai-icon">auto_awesome</mat-icon><span>{{ drafts()[c.id] }}@if (typing() === c.id) {<span class="caret"></span>}</span></div>
                    @if (typing() !== c.id) {
                      <div class="row"><span class="spacer"></span><button mat-button (click)="suggest(c, 1)">Another suggestion</button><button mat-flat-button (click)="post(c)">Post reply</button></div>
                    }
                  } @else {
                    <div class="row"><span class="spacer"></span><button mat-stroked-button (click)="suggest(c, 0)" [attr.data-testid]="'suggest-' + c.id"><mat-icon>auto_awesome</mat-icon>Suggest reply</button></div>
                  }
                </article>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
  styles: `
    .list { display: flex; flex-direction: column; padding: 8px; max-height: 420px; overflow-y: auto; }
    .li { display: flex; align-items: center; gap: 10px; padding: 10px; border: 0; background: none; font: inherit; color: inherit; text-align: left; border-radius: 8px; border-bottom: 1px solid var(--border); }
    button.li { cursor: pointer; } button.li:hover { background: var(--surface-2); }
    .li__t { flex: 1; font-weight: 500; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .comments { display: flex; flex-direction: column; gap: 12px; max-height: 520px; overflow-y: auto; padding-right: 4px; }
    .comment { border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 6px; }
    .reply { display: flex; gap: 8px; background: var(--brand-soft); padding: 10px; border-radius: 8px; font-size: 13px; }
    .reply--done { background: var(--surface-2); color: var(--muted); }
    .reply .mat-icon { font-size: 18px; width: 18px; height: 18px; }
  `,
})
export class Social {
  protected readonly api = inject(MarketingApi);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly loading = pageLoading();
  protected readonly drafts = signal<Record<string, string>>({});
  protected readonly typing = signal<string | null>(null);

  private readonly content = computed(() => this.api.state().content);
  private readonly published = computed(() => this.content().filter((c) => c.status === 'published' && c.metrics));
  protected readonly calItems = computed(() => this.content().filter((c) => (c.status === 'scheduled' || c.status === 'published') && (c.scheduledAt || c.publishedAt)));
  protected readonly scheduled = computed(() => this.content().filter((c) => c.status === 'scheduled').sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')));
  protected readonly publishedList = computed(() => [...this.published()].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 25));
  protected readonly top = computed(() => [...this.published()].sort((a, b) => er(b) - er(a)).slice(0, 8));
  protected readonly comments = computed(() => [...this.api.state().comments].sort((a, b) => b.date.localeCompare(a.date)));
  protected readonly sentiment = computed(() => {
    const cs = this.comments();
    return ['positive', 'neutral', 'negative'].map((s) => cs.filter((c) => c.sentiment === s).length);
  });

  protected readonly kpi = computed(() => {
    const today = this.api.today();
    const win = (from: number, to: number) => this.published().filter((c) => dateOf(c.publishedAt!) > addDays(today, -from) && dateOf(c.publishedAt!) <= addDays(today, -to));
    const cur = win(30, 0);
    const prev = win(60, 30);
    const reach = sum(cur, (c) => c.metrics!.reach);
    const reachPrev = sum(prev, (c) => c.metrics!.reach);
    const engs = sum(cur, eng);
    const engPrev = sum(prev, eng);
    const sent = this.sentiment();
    return {
      reach: formatNum(reach), reachDelta: reachPrev ? ((reach - reachPrev) / reachPrev) * 100 : 0,
      eng: formatNum(engs), engDelta: engPrev ? ((engs - engPrev) / engPrev) * 100 : 0,
      er: reach ? `${((engs / reach) * 100).toFixed(1)}%` : '–',
      scheduled: String(this.scheduled().filter((c) => c.scheduledAt! <= addDays(today, 30) + 'T23:59').length),
      positive: `${Math.round((sent[0] / Math.max(1, sent[0] + sent[1] + sent[2])) * 100)}%`,
    };
  });

  protected readonly eng = computed(() => {
    const today = this.api.today();
    const weeks = Array.from({ length: 12 }, (_, i) => addDays(today, -7 * (12 - i)));
    const rows = weeks.map((start) => {
      const items = this.published().filter((c) => dateOf(c.publishedAt!) >= start && dateOf(c.publishedAt!) < addDays(start, 7));
      return { start, likes: sum(items, (c) => c.metrics!.likes), comments: sum(items, (c) => c.metrics!.comments), shares: sum(items, (c) => c.metrics!.shares), reach: sum(items, (c) => c.metrics!.reach) };
    });
    return {
      labels: rows.map((r) => formatDate(r.start, 'short')),
      series: [
        { label: 'Likes', data: rows.map((r) => r.likes), color: '#4f46e5', stack: 'e' },
        { label: 'Comments', data: rows.map((r) => r.comments), color: '#0d9488', stack: 'e' },
        { label: 'Shares', data: rows.map((r) => r.shares), color: '#f59e0b', stack: 'e' },
        { label: 'Reach', data: rows.map((r) => r.reach), color: '#e11d48', type: 'line' as const, axis: 'y1' as const },
      ],
    };
  });

  schedule(item?: ContentItem, date?: string) {
    this.dialog.open(ScheduleDialog, { data: { item, date }, maxWidth: '96vw', autoFocus: false });
  }
  open(c: ContentItem) {
    if (c.status === 'published') this.toast.show(`${c.title}: ${formatNum(c.metrics?.reach ?? 0)} reach, ${formatNum(eng(c))} engagements`, { kind: 'info' });
    else this.schedule(c);
  }
  postTitle(id: string) {
    return this.content().find((c) => c.id === id)?.title ?? '';
  }

  suggest(c: SocialComment, alt: number) {
    const options = REPLIES[c.sentiment];
    const text = options[(alt + (this.drafts()[c.id] ? 1 : 0)) % options.length].replace('{name}', c.author.split(' ')[0]);
    this.typing.set(c.id);
    this.drafts.update((d) => ({ ...d, [c.id]: '' }));
    streamText([text], (parts) => this.drafts.update((d) => ({ ...d, [c.id]: parts[0] ?? '' })), () => this.typing.set(null), 18);
  }
  post(c: SocialComment) {
    this.api.replyComment(c.id, this.drafts()[c.id]);
    this.toast.show(`Reply posted to ${c.author} (simulated – nothing was sent)`);
  }
}

function eng(c: ContentItem) {
  return c.metrics ? c.metrics.likes + c.metrics.comments + c.metrics.shares : 0;
}
function er(c: ContentItem) {
  return c.metrics?.reach ? eng(c) / c.metrics.reach : 0;
}

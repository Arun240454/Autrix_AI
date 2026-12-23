import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MarketingApi } from '../core/marketing-api';
import { CHANNELS } from '../core/metrics';
import { ChannelId, Health, Platform } from '../core/models';

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <header class="page-header">
      <div class="page-header__text">
        <div class="page-header__eyebrow">{{ code() }}</div>
        <h1>{{ title() }}</h1>
        <p>{{ description() }}</p>
      </div>
      <div class="page-header__actions"><ng-content /></div>
    </header>
  `,
})
export class PageHeader {
  readonly code = input('');
  readonly title = input.required<string>();
  readonly description = input('');
}

@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="skeleton-wrap" role="status" aria-label="Loading">
      @switch (variant()) {
        @case ('kpis') {
          <div class="grid grid--kpi">@for (i of rows(); track i) { <div class="card skeleton-card"><div class="sk sk--sm"></div><div class="sk sk--lg"></div><div class="sk sk--sm" style="width:40%"></div></div> }</div>
        }
        @case ('chart') { <div class="card skeleton-card"><div class="sk sk--sm" style="width:30%"></div><div class="sk sk--block"></div></div> }
        @case ('board') {
          <div class="grid grid--board">@for (i of rows(); track i) { <div class="card skeleton-card">@for (j of [1,2,3]; track j) { <div class="sk sk--card"></div> }</div> }</div>
        }
        @default {
          <div class="card skeleton-card">@for (i of rows(); track i) { <div class="sk sk--row"></div> }</div>
        }
      }
    </div>
  `,
})
export class Skeleton {
  readonly variant = input<'kpis' | 'chart' | 'table' | 'board'>('table');
  readonly count = input(6);
  readonly rows = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}

@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="empty-state">
      <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
      <h3>{{ title() }}</h3>
      <p>{{ text() }}</p>
      <ng-content />
    </div>
  `,
})
export class EmptyState {
  readonly icon = input('inbox');
  readonly title = input('Nothing here yet');
  readonly text = input('');
}

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTooltipModule],
  template: `<span class="avatar" [style.background]="user()?.color" [style.width.px]="size()" [style.height.px]="size()" [style.font-size.px]="size() * 0.4" [matTooltip]="user()?.name ?? ''" role="img" [attr.aria-label]="user()?.name">{{ user()?.initials }}</span>`,
})
export class Avatar {
  private readonly api = inject(MarketingApi);
  readonly userId = input.required<string>();
  readonly size = input(28);
  readonly user = computed(() => this.api.state().users.find((u) => u.id === this.userId()));
}

@Component({
  selector: 'app-health',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTooltipModule],
  template: `<span class="badge badge--{{ health() }}" [matTooltip]="reason()"><span class="dot"></span>{{ label() }}</span>`,
})
export class HealthBadge {
  readonly health = input.required<Health>();
  readonly reason = input('');
  readonly label = computed(() => ({ green: 'Green', amber: 'Amber', red: 'Red' })[this.health()]);
}

@Component({
  selector: 'app-channel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip"><span class="dot" [style.background]="meta().color"></span>{{ short() ? meta().short : meta().label }}</span>`,
})
export class ChannelChip {
  readonly channel = input.required<ChannelId>();
  readonly short = input(false);
  readonly meta = computed(() => CHANNELS.find((c) => c.id === this.channel()) ?? CHANNELS[0]);
}

export const PLATFORMS: Record<Platform, { label: string; color: string; icon: string }> = {
  linkedin: { label: 'LinkedIn', color: '#0a66c2', icon: 'work' },
  instagram: { label: 'Instagram', color: '#d62976', icon: 'photo_camera' },
  facebook: { label: 'Facebook', color: '#1877f2', icon: 'thumb_up' },
  x: { label: 'X', color: '#3f3f46', icon: 'tag' },
  youtube: { label: 'YouTube', color: '#e11d48', icon: 'smart_display' },
};

@Component({
  selector: 'app-platform',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip chip--platform" [style.--pc]="meta().color" [attr.aria-label]="meta().label"><span class="dot" [style.background]="meta().color"></span>@if (!iconOnly()) { <span>{{ meta().label }}</span> }</span>`,
})
export class PlatformChip {
  readonly platform = input.required<Platform>();
  readonly iconOnly = input(false);
  readonly meta = computed(() => PLATFORMS[this.platform()]);
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { AppChart } from './chart';

@Component({
  selector: 'app-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, RouterLink, AppChart],
  template: `
    <a class="kpi card card--interactive" [routerLink]="link() || null" [queryParams]="query()" [attr.aria-label]="label() + ': ' + (locked() ? 'restricted' : value())"
       [matTooltip]="locked() ? lockReason() : ''" [class.kpi--locked]="locked()">
      <div class="kpi__top">
        <span class="kpi__icon" [style.background]="tint()"><mat-icon>{{ icon() }}</mat-icon></span>
        <span class="kpi__label">{{ label() }}</span>
      </div>
      @if (locked()) {
        <div class="kpi__value kpi__value--locked"><mat-icon>lock</mat-icon> Restricted</div>
        <div class="kpi__hint">Hidden for your role</div>
      } @else {
        <div class="kpi__value">{{ value() }}</div>
        <div class="kpi__foot">
          @if (delta() !== null) {
            <span class="delta" [class.delta--good]="good()" [class.delta--bad]="!good()">
              <mat-icon>{{ delta()! >= 0 ? 'trending_up' : 'trending_down' }}</mat-icon>{{ deltaText() }}
            </span>
          }
          <span class="kpi__hint">{{ hint() }}</span>
        </div>
        @if (spark().length) {
          <div class="kpi__spark"><app-chart type="line" [labels]="sparkLabels()" [series]="[{ label: label(), data: spark(), color: color() }]" [sparkline]="true" [height]="40" [ariaLabel]="label() + ' trend'" /></div>
        }
      }
    </a>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly delta = input<number | null>(null);
  /** Whether an increase is good (spend up = neutral/bad, CPL up = bad). */
  readonly upIsGood = input(true);
  readonly hint = input('vs previous period');
  readonly icon = input('insights');
  readonly color = input('#3f37c9');
  readonly link = input<string | null>(null);
  readonly query = input<Record<string, string> | null>(null);
  readonly locked = input(false);
  readonly lockReason = input('');
  readonly spark = input<number[]>([]);
  readonly sparkLabels = computed(() => this.spark().map((_, i) => String(i)));
  readonly tint = computed(() => this.color() + '1f');
  readonly good = computed(() => ((this.delta() ?? 0) >= 0) === this.upIsGood());
  readonly deltaText = computed(() => `${Math.abs(this.delta() ?? 0).toFixed(1)}%`);
}


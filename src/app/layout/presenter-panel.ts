import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router } from '@angular/router';
import { MarketingApi } from '../core/marketing-api';
import { NotificationType } from '../core/models';
import { ALL_NAV_ITEMS } from '../core/nav';
import { PresenterService } from '../core/presenter.service';
import { ToastService } from '../core/toast.service';

const SAMPLE_NOTES: Record<string, { type: NotificationType; title: string; body: string; link: string }> = {
  overspend: { type: 'overspend', title: 'Overspend risk: Google Display – Remarketing', body: 'Daily spend jumped 38% after a bid change. Review before it eats the January budget.', link: '/marketing/campaigns' },
  approval: { type: 'approval', title: 'Approval needed: LinkedIn carousel “Plant heads guide”', body: 'Neha Kulkarni submitted a post for review.', link: '/approvals' },
  automation: { type: 'automation', title: 'Automation failed: Dealer re-order reminder', body: '12 WhatsApp messages failed – recipients opted out.', link: '/marketing/automation' },
  ranking: { type: 'ranking', title: 'Ranking up: “solar submersible pump” now #3', body: 'Up 4 positions after the new product page went live.', link: '/marketing/seo' },
  overdue: { type: 'overdue', title: 'Follow-up overdue: Navkar Pharma Labs', body: 'Proposal follow-up was due yesterday.', link: '/marketing/leads?filter=overdue' },
};

@Component({
  selector: 'app-presenter-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatSelectModule, MatSlideToggleModule, FormsModule],
  template: `
    <h2 mat-dialog-title class="dialog-title"><mat-icon>tune</mat-icon>Presenter panel</h2>
    <mat-dialog-content>
      <p class="muted small mb-16">Hidden controls for the person running the demo. Shortcut: Ctrl + Shift + D.</p>
      <div class="pp-grid">
        <mat-form-field class="full">
          <mat-label>Jump to screen</mat-label>
          <mat-select (selectionChange)="jump($event.value)">
            @for (n of screens; track n.route) { <mat-option [value]="n.route">{{ n.code }} · {{ n.label }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field class="full">
          <mat-label>Trigger a notification</mat-label>
          <mat-select (selectionChange)="trigger($event.value)">
            <mat-option value="overspend">Campaign overspend risk</mat-option>
            <mat-option value="approval">Approval waiting</mat-option>
            <mat-option value="automation">Automation failure</mat-option>
            <mat-option value="ranking">Ranking change</mat-option>
            <mat-option value="overdue">Overdue follow-up</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="pp-actions">
        <button mat-stroked-button (click)="newLead()"><mat-icon>bolt</mat-icon>Simulate a new lead arriving</button>
        @if (!presenter.safeMode()) { <button mat-stroked-button (click)="reset()"><mat-icon>restart_alt</mat-icon>Reset demo data</button> }
      </div>
      <div class="pp-toggles">
        <mat-slide-toggle [checked]="api.slowNetwork()" [disabled]="presenter.safeMode()" (change)="api.setSlowNetwork($event.checked)">Slow network (1.5–2.5 s loads, shows skeletons)</mat-slide-toggle>
        <mat-slide-toggle [checked]="presenter.safeMode()" (change)="presenter.setSafeMode($event.checked)">Presenter-safe mode</mat-slide-toggle>
        <p class="muted small">Safe mode forces fast loads, hides “demo mode” notes in AI answers and hides destructive one-click actions (reset, remove competitor).</p>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-flat-button mat-dialog-close>Done</button></mat-dialog-actions>
  `,
  styles: `
    .pp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .pp-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 16px; }
    .pp-toggles { display: flex; flex-direction: column; gap: 12px; border-top: 1px solid var(--border); padding-top: 16px; }
    @media (max-width: 560px) { .pp-grid { grid-template-columns: 1fr; } }
  `,
})
export class PresenterPanel {
  protected readonly api = inject(MarketingApi);
  protected readonly presenter = inject(PresenterService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly ref = inject(MatDialogRef<PresenterPanel>);
  protected readonly screens = ALL_NAV_ITEMS;

  jump(route: string) {
    this.ref.close();
    this.router.navigateByUrl(route);
  }
  trigger(kind: string) {
    const n = SAMPLE_NOTES[kind];
    this.api.notify({ ...n, roles: ['founder', 'head', 'executive'] });
    this.toast.show(n.title, { link: n.link, kind: 'info' });
  }
  newLead() {
    const lead = this.api.simulateNewLead();
    this.toast.show(`New lead: ${lead.company} (Google Search)`, { link: `/marketing/leads?lead=${lead.id}` });
  }
  async reset() {
    await this.api.reset();
    this.ref.close();
    this.toast.show('Demo data restored to the original sample', { kind: 'info' });
    this.router.navigateByUrl('/marketing/command-centre');
  }
}

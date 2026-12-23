import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatStepperModule } from '@angular/material/stepper';
import { addDays, diffDays } from '../../../core/dates';
import { MarketingApi } from '../../../core/marketing-api';
import { APPROVAL_THRESHOLD } from '../../../core/mock-api.service';
import { CHANNELS } from '../../../core/metrics';
import { CampaignSeed, ChannelId } from '../../../core/models';
import { ToastService } from '../../../core/toast.service';
import { InrPipe, formatDate, formatInr } from '../../../shared/format';

const OBJECTIVES = [
  { id: 'Lead generation', icon: 'person_add', text: 'Collect enquiries from buyers' },
  { id: 'Sales', icon: 'shopping_cart', text: 'Drive orders with offers' },
  { id: 'Awareness', icon: 'visibility', text: 'Reach new audiences' },
  { id: 'Event footfall', icon: 'event', text: 'Fill an expo, demo day or webinar' },
  { id: 'Re-engagement', icon: 'replay', text: 'Win back dormant leads & dealers' },
  { id: 'Remarketing', icon: 'ads_click', text: 'Bring back website visitors' },
];
const CREATIVES = [
  { id: 'cr1', label: 'Product hero – submersible pump', color: '#4f46e5' },
  { id: 'cr2', label: 'Customer story – Pune dairy', color: '#0d9488' },
  { id: 'cr3', label: 'Offer banner – up to 15% off', color: '#f59e0b' },
  { id: 'cr4', label: 'Short video – VFD basics', color: '#e11d48' },
  { id: 'cr5', label: 'Hindi creative – बिजली बचत', color: '#a855f7' },
  { id: 'cr6', label: 'Carousel – IE3 savings calculator', color: '#0ea5e9' },
];
const LOCATIONS = ['Maharashtra', 'Gujarat', 'Tamil Nadu', 'Karnataka', 'Delhi NCR', 'Uttar Pradesh', 'Madhya Pradesh', 'Rajasthan', 'Punjab', 'Telangana', 'West Bengal', 'Pan-India'];

function datesValid(g: AbstractControl): ValidationErrors | null {
  const s = g.get('startDate')?.value as string;
  const e = g.get('endDate')?.value as string;
  return s && e && e <= s ? { range: true } : null;
}

@Component({
  selector: 'app-campaign-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MatStepperModule, InrPipe],
  template: `
    <h2 mat-dialog-title class="dialog-title"><mat-icon>campaign</mat-icon>{{ seed ? 'Create campaign from opportunity' : 'Create campaign' }}</h2>
    <mat-dialog-content class="wiz">
      @if (seed) { <div class="prefill"><mat-icon>auto_awesome</mat-icon>Pre-filled from AI insight — review and adjust before launching.</div> }
      <mat-stepper linear #stepper [orientation]="'horizontal'" labelPosition="bottom" animationDuration="150">
        <mat-step [stepControl]="objective" label="Objective">
          <form [formGroup]="objective" class="step">
            <p class="muted">What should this campaign achieve?</p>
            <div class="choices" role="radiogroup" aria-label="Objective">
              @for (o of objectives; track o.id) {
                <button type="button" class="choice" role="radio" [attr.aria-checked]="objective.value.objective === o.id" [class.choice--on]="objective.value.objective === o.id" (click)="objective.patchValue({ objective: o.id })">
                  <mat-icon>{{ o.icon }}</mat-icon><strong>{{ o.id }}</strong><span class="small muted">{{ o.text }}</span>
                </button>
              }
            </div>
            <div class="nav"><span class="spacer"></span><button mat-flat-button matStepperNext type="button" [disabled]="objective.invalid">Next</button></div>
          </form>
        </mat-step>

        <mat-step [stepControl]="audience" label="Audience">
          <form [formGroup]="audience" class="step">
            <mat-form-field class="full"><mat-label>Campaign name</mat-label><input matInput formControlName="name" data-testid="wiz-name" />
              @if (audience.controls.name.touched && audience.controls.name.invalid) { <mat-error>Give the campaign a name (at least 5 characters)</mat-error> }
            </mat-form-field>
            <div class="two">
              <mat-form-field><mat-label>Channel</mat-label>
                <mat-select formControlName="channel">@for (c of channels; track c.id) { <mat-option [value]="c.id">{{ c.label }}</mat-option> }</mat-select>
              </mat-form-field>
              <mat-form-field><mat-label>Language</mat-label>
                <mat-select formControlName="language"><mat-option value="English">English</mat-option><mat-option value="Hindi">Hindi</mat-option><mat-option value="English + Hindi">English + Hindi</mat-option></mat-select>
              </mat-form-field>
            </div>
            <mat-form-field class="full"><mat-label>Who are we targeting?</mat-label><textarea matInput rows="2" formControlName="audience"></textarea>
              @if (audience.controls.audience.touched && audience.controls.audience.invalid) { <mat-error>Describe the audience</mat-error> }
            </mat-form-field>
            <mat-form-field class="full"><mat-label>Locations</mat-label>
              <mat-select formControlName="locations" multiple>@for (l of locations; track l) { <mat-option [value]="l">{{ l }}</mat-option> }</mat-select>
            </mat-form-field>
            <div class="reach"><mat-icon>groups</mat-icon>Estimated reach: <strong>{{ reach() }}</strong> people</div>
            <div class="nav"><button mat-button matStepperPrevious type="button">Back</button><span class="spacer"></span><button mat-flat-button matStepperNext type="button" (click)="audience.markAllAsTouched()">Next</button></div>
          </form>
        </mat-step>

        <mat-step [stepControl]="budget" label="Budget & dates">
          <form [formGroup]="budget" class="step">
            <mat-form-field class="full"><mat-label>Total budget (₹)</mat-label><input matInput type="number" formControlName="budget" min="10000" step="5000" data-testid="wiz-budget" />
              <mat-hint>{{ (budget.value.budget ?? 0) | inr: 'full' }} · {{ dailyBudget() | inr }} per day</mat-hint>
              @if (budget.controls.budget.invalid) { <mat-error>Minimum budget is ₹10,000</mat-error> }
            </mat-form-field>
            <div class="two">
              <mat-form-field><mat-label>Start date</mat-label><input matInput type="date" formControlName="startDate" [min]="today" /></mat-form-field>
              <mat-form-field><mat-label>End date</mat-label><input matInput type="date" formControlName="endDate" [min]="budget.value.startDate ?? today" /></mat-form-field>
            </div>
            @if (budget.errors?.['range']) { <p class="text-red small">End date must be after the start date.</p> }
            @if (needsApproval()) {
              <div class="approval"><mat-icon>verified_user</mat-icon><div><strong>Needs approval</strong><br /><span class="small">Budgets above {{ threshold | inr }} go to the Founder / Marketing Head before any money is spent.</span></div></div>
            }
            <div class="nav"><button mat-button matStepperPrevious type="button">Back</button><span class="spacer"></span><button mat-flat-button matStepperNext type="button" [disabled]="budget.invalid">Next</button></div>
          </form>
        </mat-step>

        <mat-step [stepControl]="creative" label="Creatives">
          <form [formGroup]="creative" class="step">
            <mat-form-field class="full"><mat-label>Headline</mat-label><input matInput formControlName="headline" maxlength="90" />
              <mat-hint align="end">{{ (creative.value.headline ?? '').length }}/90</mat-hint>
              @if (creative.controls.headline.touched && creative.controls.headline.invalid) { <mat-error>A headline is required</mat-error> }
            </mat-form-field>
            <div class="two">
              <mat-form-field><mat-label>Call to action</mat-label>
                <mat-select formControlName="cta"><mat-option value="Get a quote">Get a quote</mat-option><mat-option value="Book a site visit">Book a site visit</mat-option><mat-option value="Download brochure">Download brochure</mat-option><mat-option value="Chat on WhatsApp">Chat on WhatsApp</mat-option></mat-select>
              </mat-form-field>
              <span></span>
            </div>
            <p class="small muted">Pick creatives from the library ({{ creative.value.creatives?.length ?? 0 }} selected)</p>
            <div class="creatives">
              @for (c of creatives; track c.id) {
                <button type="button" class="creative" [class.creative--on]="isPicked(c.id)" (click)="toggleCreative(c.id)" [attr.aria-pressed]="isPicked(c.id)">
                  <span class="creative__art" [style.background]="'linear-gradient(135deg,' + c.color + ',' + c.color + '66)'"><mat-icon>{{ isPicked(c.id) ? 'check_circle' : 'image' }}</mat-icon></span>
                  <span class="small">{{ c.label }}</span>
                </button>
              }
            </div>
            @if (creative.controls.creatives.invalid) { <p class="small text-red">Select at least one creative.</p> }
            <div class="nav"><button mat-button matStepperPrevious type="button">Back</button><span class="spacer"></span><button mat-flat-button matStepperNext type="button" (click)="creative.markAllAsTouched()">Review</button></div>
          </form>
        </mat-step>

        <mat-step label="Review">
          <div class="step">
            <dl class="review">
              <div><dt>Name</dt><dd>{{ audience.value.name }}</dd></div>
              <div><dt>Objective</dt><dd>{{ objective.value.objective }}</dd></div>
              <div><dt>Channel</dt><dd>{{ channelLabel() }} · {{ audience.value.language }}</dd></div>
              <div><dt>Audience</dt><dd>{{ audience.value.audience }}</dd></div>
              <div><dt>Locations</dt><dd>{{ (audience.value.locations ?? []).join(', ') || 'Pan-India' }}</dd></div>
              <div><dt>Budget</dt><dd><strong>{{ (budget.value.budget ?? 0) | inr: 'full' }}</strong> ({{ dailyBudget() | inr }}/day)</dd></div>
              <div><dt>Dates</dt><dd>{{ dates() }}</dd></div>
              <div><dt>Creative</dt><dd>“{{ creative.value.headline }}” · {{ creative.value.creatives?.length }} assets · CTA: {{ creative.value.cta }}</dd></div>
            </dl>
            @if (needsApproval()) {
              <div class="approval"><mat-icon>verified_user</mat-icon><div><strong>This will be sent for approval</strong><br /><span class="small">The campaign is saved as Scheduled and starts spending only after the budget is approved.</span></div></div>
            }
            <div class="nav"><button mat-button matStepperPrevious type="button">Back</button><span class="spacer"></span>
              <button mat-flat-button (click)="finish()" data-testid="wiz-submit"><mat-icon>{{ needsApproval() ? 'send' : 'rocket_launch' }}</mat-icon>{{ needsApproval() ? 'Submit for approval' : (startsToday() ? 'Launch campaign' : 'Schedule campaign') }}</button>
            </div>
          </div>
        </mat-step>
      </mat-stepper>
    </mat-dialog-content>
  `,
  styles: `
    .wiz { width: 760px; max-width: 100%; }
    .prefill { display: flex; align-items: center; gap: 8px; background: var(--brand-soft); color: var(--brand-ink); padding: 8px 12px; border-radius: 10px; font-size: 13px; margin-bottom: 8px; }
    .step { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
    .choices { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .choice { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; text-align: left; padding: 14px; border-radius: 12px; border: 1.5px solid var(--border); background: var(--surface); cursor: pointer; font: inherit; color: inherit; }
    .choice .mat-icon { color: var(--brand); }
    .choice:hover { border-color: var(--brand); }
    .choice--on { border-color: var(--brand); background: var(--brand-soft); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .nav { display: flex; gap: 8px; margin-top: 8px; }
    .reach { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }
    .approval { display: flex; gap: 12px; align-items: flex-start; background: var(--amber-soft); color: var(--amber); padding: 12px; border-radius: 10px; }
    .approval strong { color: var(--text); } .approval span { color: var(--text); }
    .creatives { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .creative { display: flex; flex-direction: column; gap: 6px; border: 1.5px solid var(--border); border-radius: 12px; padding: 8px; background: var(--surface); cursor: pointer; text-align: left; font: inherit; color: inherit; }
    .creative--on { border-color: var(--brand); box-shadow: 0 0 0 2px var(--brand-soft); }
    .creative__art { height: 64px; border-radius: 8px; display: grid; place-items: center; color: #fff; }
    .review { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; margin: 0 0 8px; }
    .review dt { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .review dd { margin: 2px 0 0; }
    @media (max-width: 640px) { .choices, .creatives { grid-template-columns: 1fr 1fr; } .two, .review { grid-template-columns: 1fr; } }
  `,
})
export class CampaignWizard {
  private readonly api = inject(MarketingApi);
  private readonly toast = inject(ToastService);
  private readonly ref = inject(MatDialogRef<CampaignWizard>);
  private readonly fb = inject(FormBuilder);
  protected readonly seed = inject<CampaignSeed | null>(MAT_DIALOG_DATA, { optional: true });

  protected readonly objectives = OBJECTIVES;
  protected readonly creatives = CREATIVES;
  protected readonly locations = LOCATIONS;
  protected readonly channels = CHANNELS;
  protected readonly threshold = APPROVAL_THRESHOLD;
  protected readonly today = this.api.today();

  readonly objective = this.fb.nonNullable.group({ objective: [this.seed?.objective ?? '', Validators.required] });
  readonly audience = this.fb.nonNullable.group({
    name: [this.seed?.name ?? '', [Validators.required, Validators.minLength(5)]],
    channel: [(this.seed?.channel ?? 'google') as ChannelId, Validators.required],
    language: [this.seed?.name.toLowerCase().includes('hindi') ? 'Hindi' : 'English'],
    audience: [this.seed?.audience ?? '', Validators.required],
    locations: [[] as string[]],
  });
  readonly budget = this.fb.nonNullable.group({
    budget: [this.seed?.budget ?? 150000, [Validators.required, Validators.min(10000)]],
    startDate: [addDays(this.today, 3), Validators.required],
    endDate: [addDays(this.today, 33), Validators.required],
  }, { validators: datesValid });
  readonly creative = this.fb.nonNullable.group({
    headline: [this.seed ? `${this.seed.name.split('–').pop()!.trim()} – talk to an expert today` : '', Validators.required],
    cta: ['Get a quote'],
    creatives: this.fb.nonNullable.control<string[]>(this.seed ? ['cr1', 'cr3'] : [], (c: AbstractControl) => ((c.value as string[]).length ? null : { required: true })),
  });

  private readonly budgetVal = toSignal(this.budget.valueChanges, { initialValue: this.budget.getRawValue() });
  private readonly audienceVal = toSignal(this.audience.valueChanges, { initialValue: this.audience.getRawValue() });
  protected readonly picked = signal<string[]>(this.creative.getRawValue().creatives);

  protected readonly needsApproval = computed(() => (this.budgetVal().budget ?? 0) > APPROVAL_THRESHOLD);
  protected readonly dailyBudget = computed(() => {
    const v = this.budgetVal();
    const days = v.startDate && v.endDate ? Math.max(1, diffDays(v.startDate, v.endDate) + 1) : 30;
    return (v.budget ?? 0) / days;
  });
  protected readonly startsToday = computed(() => (this.budgetVal().startDate ?? '') <= this.today);
  protected readonly dates = computed(() => `${formatDate(this.budgetVal().startDate)} – ${formatDate(this.budgetVal().endDate)}`);
  protected readonly channelLabel = computed(() => CHANNELS.find((c) => c.id === this.audienceVal().channel)?.label ?? '');
  protected readonly reach = computed(() => {
    const locs = this.audienceVal().locations?.length || 4;
    const base = { google: 180000, meta: 640000, linkedin: 92000, email: 8420, whatsapp: 3100, seo: 50000 }[this.audienceVal().channel ?? 'google'];
    return (Math.round((base * Math.min(locs, 6)) / 4 / 1000) * 1000).toLocaleString('en-IN');
  });

  isPicked(id: string) {
    return this.picked().includes(id);
  }
  toggleCreative(id: string) {
    const next = this.isPicked(id) ? this.picked().filter((x) => x !== id) : [...this.picked(), id];
    this.picked.set(next);
    this.creative.patchValue({ creatives: next });
  }

  finish() {
    const a = this.audience.getRawValue();
    const b = this.budget.getRawValue();
    const c = this.creative.getRawValue();
    const { campaign, approval } = this.api.createCampaign({
      name: a.name, channel: a.channel, objective: this.objective.getRawValue().objective, audience: a.audience + (a.locations.length ? ` · ${a.locations.join(', ')}` : ''),
      budget: b.budget, startDate: b.startDate, endDate: b.endDate, headline: c.headline, creatives: c.creatives.length,
    });
    if (approval) this.toast.show(`Sent for approval: ${formatInr(b.budget)} is above the ₹2L limit`, { link: '/approvals', action: 'Open inbox', kind: 'info' });
    else this.toast.show(`${campaign.status === 'active' ? 'Launched' : 'Scheduled'}: ${campaign.name}`, { link: `/marketing/campaigns/${campaign.id}` });
    this.ref.close(campaign.id);
  }
}

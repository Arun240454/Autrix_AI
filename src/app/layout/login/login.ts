import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { Role } from '../../core/models';
import { ROLE_LABEL, SessionService } from '../../core/session.service';

const EMAIL: Record<Role, string> = { founder: 'vikram.rao@example.com', head: 'priya.nair@example.com', executive: 'arjun.desai@example.com' };

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressBarModule],
  template: `
    <div class="login">
      <section class="login__brand" aria-hidden="true">
        <div class="logo">A</div>
        <h1>Autrix AI</h1>
        <p class="tag">Business Operations &amp; Intelligence Platform</p>
        <ul>
          <li><mat-icon>auto_awesome</mat-icon>An AI brain that explains your numbers</li>
          <li><mat-icon>campaign</mat-icon>Campaigns, content, leads and automation in one place</li>
          <li><mat-icon>verified_user</mat-icon>Role-based approvals for spend and content</li>
        </ul>
        <p class="by">Autrix Solutions Pvt. Ltd.</p>
      </section>

      <main class="login__panel">
        <div class="login__card">
          <span class="badge badge--amber demo-badge"><mat-icon>science</mat-icon>Demo – sample data, any password works</span>
          @if (busy()) { <mat-progress-bar mode="indeterminate" class="bar" /> }

          @if (step() === 'credentials') {
            <h2>Sign in</h2>
            <p class="muted">Marketing module · Autrix Demo Industries</p>
            <div class="role-pick">
              <span class="small muted">Sign in as</span>
              <mat-button-toggle-group [value]="role()" (change)="pickRole($event.value)" aria-label="Demo role" hideSingleSelectionIndicator>
                @for (r of roles; track r) { <mat-button-toggle [value]="r">{{ label[r] }}</mat-button-toggle> }
              </mat-button-toggle-group>
            </div>
            <form (ngSubmit)="submit()" class="stack">
              <mat-form-field>
                <mat-label>Work email</mat-label>
                <input matInput name="email" [(ngModel)]="email" type="email" autocomplete="username" required />
                <mat-icon matSuffix>mail</mat-icon>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Password</mat-label>
                <input matInput name="password" [(ngModel)]="password" type="password" autocomplete="current-password" required />
                <mat-icon matSuffix>lock</mat-icon>
              </mat-form-field>
              <button mat-flat-button type="submit" class="big" [disabled]="busy()" data-testid="sign-in">Sign in</button>
            </form>
            <div class="or"><span>or</span></div>
            <button mat-stroked-button class="big full" (click)="submit()" [disabled]="busy()"><mat-icon>key</mat-icon>Sign in with SSO (Microsoft Entra ID)</button>
          } @else {
            <h2>Two-step verification</h2>
            <p class="muted">Enter the 6-digit code from your authenticator app. In this demo any 6 digits work.</p>
            <form (ngSubmit)="verify()" class="stack mt-16">
              <mat-form-field>
                <mat-label>6-digit code</mat-label>
                <input matInput name="code" [(ngModel)]="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" data-testid="mfa-code" />
                <mat-icon matSuffix>pin</mat-icon>
                @if (codeError()) { <mat-hint class="text-red">Enter exactly 6 digits</mat-hint> }
              </mat-form-field>
              <button mat-flat-button type="submit" class="big" [disabled]="busy()" data-testid="verify">Verify &amp; continue</button>
              <button mat-button type="button" (click)="code = '246810'">Fill a demo code</button>
            </form>
          }
          <p class="foot small muted">Demo environment · no real customer data · times shown in IST</p>
        </div>
      </main>
    </div>
  `,
  styles: `
    .login { min-height: 100vh; display: grid; grid-template-columns: 1.1fr 1fr; }
    .login__brand { background: radial-gradient(circle at 20% 20%, #4c44e0 0%, #1d1a5a 55%, #0f0e2e 100%); color: #e9e8ff; padding: 64px; display: flex; flex-direction: column; justify-content: center; gap: 16px; position: relative; overflow: hidden; }
    .login__brand::after { content: ''; position: absolute; right: -120px; bottom: -120px; width: 380px; height: 380px; border-radius: 50%; background: radial-gradient(circle, rgba(45, 212, 191, 0.45), transparent 70%); }
    .logo { width: 56px; height: 56px; border-radius: 16px; background: linear-gradient(135deg, #6d66ff, #14b8a6); display: grid; place-items: center; font-weight: 800; font-size: 28px; color: #fff; }
    .login__brand h1 { font-size: 40px; color: #fff; }
    .tag { font-size: 18px; color: #c9c7ff; }
    .login__brand ul { list-style: none; padding: 0; margin: 16px 0; display: flex; flex-direction: column; gap: 12px; }
    .login__brand li { display: flex; gap: 10px; align-items: center; font-size: 15px; }
    .login__brand li .mat-icon { color: #5eead4; }
    .by { font-size: 12px; color: #a9a7d6; margin-top: 24px; }
    .login__panel { display: grid; place-items: center; padding: 32px; background: var(--bg); }
    .login__card { width: 100%; max-width: 420px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 32px; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; gap: 8px; position: relative; overflow: hidden; }
    .bar { position: absolute; top: 0; left: 0; right: 0; }
    .demo-badge { align-self: flex-start; margin-bottom: 8px; }
    .demo-badge .mat-icon { font-size: 16px; width: 16px; height: 16px; }
    h2 { font-size: 22px; }
    .role-pick { display: flex; flex-direction: column; gap: 6px; margin: 12px 0 16px; }
    .role-pick mat-button-toggle-group { font-size: 12px; }
    .big { height: 44px; }
    .or { text-align: center; position: relative; margin: 8px 0; color: var(--muted); font-size: 12px; }
    .or::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid var(--border); }
    .or span { background: var(--surface); padding: 0 8px; position: relative; }
    .foot { text-align: center; margin-top: 12px; }
    @media (max-width: 900px) { .login { grid-template-columns: 1fr; } .login__brand { display: none; } }
  `,
})
export class Login {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly roles: Role[] = ['founder', 'head', 'executive'];
  protected readonly label = ROLE_LABEL;
  protected readonly role = signal<Role>('founder');
  protected readonly step = signal<'credentials' | 'mfa'>('credentials');
  protected readonly busy = signal(false);
  protected readonly codeError = signal(false);
  email = EMAIL.founder;
  password = 'demo-password';
  code = '';

  pickRole(r: Role) {
    this.role.set(r);
    this.email = EMAIL[r];
  }

  submit() {
    this.busy.set(true);
    setTimeout(() => { this.busy.set(false); this.step.set('mfa'); }, 600);
  }

  verify() {
    if (!/^\d{6}$/.test(this.code.trim())) { this.codeError.set(true); return; }
    this.codeError.set(false);
    this.busy.set(true);
    setTimeout(() => {
      this.session.signIn(this.role());
      this.router.navigateByUrl('/marketing/command-centre');
    }, 500);
  }
}

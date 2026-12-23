import { Injectable, computed, signal } from '@angular/core';
import { Role } from './models';

const KEY = 'autrix-demo-session';

export const ROLE_LABEL: Record<Role, string> = {
  founder: 'Founder',
  head: 'Marketing Head',
  executive: 'Marketing Executive',
};
export const ROLE_USER: Record<Role, string> = {
  founder: 'u-founder',
  head: 'u-head',
  executive: 'u-exec',
};

interface SessionData { loggedIn: boolean; role: Role }

/** Demo session: who is signed in and which role they are viewing as. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly data = signal<SessionData>(this.read());

  readonly loggedIn = computed(() => this.data().loggedIn);
  readonly role = computed(() => this.data().role);
  readonly roleLabel = computed(() => ROLE_LABEL[this.role()]);
  readonly userId = computed(() => ROLE_USER[this.role()]);
  readonly canApprove = computed(() => this.role() !== 'executive');
  readonly canSeeBudget = computed(() => this.role() !== 'executive');
  readonly isFounder = computed(() => this.role() === 'founder');

  readonly noApproveReason = 'Marketing Executives can submit but not approve. Switch to Marketing Head or Founder.';
  readonly noBudgetReason = 'Budget totals are visible to the Founder and Marketing Head only.';

  signIn(role: Role = 'founder') {
    this.write({ loggedIn: true, role });
  }
  signOut() {
    this.write({ loggedIn: false, role: 'founder' });
  }
  setRole(role: Role) {
    this.write({ ...this.data(), role });
  }

  private write(d: SessionData) {
    this.data.set(d);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage unavailable */ }
  }
  private read(): SessionData {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as SessionData;
    } catch { /* ignore */ }
    return { loggedIn: false, role: 'founder' };
  }
}

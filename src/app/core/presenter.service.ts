import { Injectable, inject, signal } from '@angular/core';
import { MarketingApi } from './marketing-api';

/**
 * Presenter-safe mode keeps the live demo smooth:
 * forces fast responses, hides the "demo mode" fallback notes in AI answers,
 * and hides destructive one-click actions (Reset demo, remove competitor) from the UI.
 */
@Injectable({ providedIn: 'root' })
export class PresenterService {
  private readonly api = inject(MarketingApi);
  readonly safeMode = signal(false);

  setSafeMode(on: boolean) {
    this.safeMode.set(on);
    if (on) this.api.setSlowNetwork(false);
  }
}

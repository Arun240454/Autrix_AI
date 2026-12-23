import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { MarketingApi } from '../core/marketing-api';
import { channelMeta } from '../core/metrics';
import { SessionService } from '../core/session.service';
import { formatInr } from '../shared/format';

interface Hit { type: string; icon: string; title: string; sub: string; link: string }

/** Global search (Ctrl+K) across leads, campaigns, content, keywords and partners. */
@Component({
  selector: 'app-search-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="search" (keydown)="onKey($event)">
      <div class="search__bar">
        <mat-icon>search</mat-icon>
        <input #box [value]="q()" (input)="q.set(box.value); active.set(0)" placeholder="Search leads, campaigns, content, keywords, partners…" aria-label="Search" role="combobox" aria-controls="search-results" [attr.aria-expanded]="flat().length > 0" autocomplete="off" />
        <kbd>Esc</kbd>
      </div>
      <div class="search__results" id="search-results" role="listbox">
        @if (!q().trim()) {
          <div class="search__hint">
            <span class="muted small">Try:</span>
            @for (s of suggestions; track s) { <button class="chip" (click)="q.set(s); box.value = s">{{ s }}</button> }
          </div>
        } @else if (!flat().length) {
          <div class="search__empty"><mat-icon>search_off</mat-icon><p>No matches for “{{ q() }}”. Try a company, campaign or keyword.</p></div>
        } @else {
          @for (g of groups(); track g.type) {
            <div class="search__group">{{ g.type }} <span>{{ g.items.length }}</span></div>
            @for (h of g.items; track h.link + h.title) {
              <button class="hit" role="option" [class.hit--active]="flat().indexOf(h) === active()" [attr.aria-selected]="flat().indexOf(h) === active()" (click)="go(h)" (mouseenter)="active.set(flat().indexOf(h))">
                <mat-icon>{{ h.icon }}</mat-icon>
                <span class="hit__text"><span class="hit__title">{{ h.title }}</span><span class="hit__sub">{{ h.sub }}</span></span>
                <mat-icon class="hit__go">subdirectory_arrow_left</mat-icon>
              </button>
            }
          }
        }
      </div>
      <div class="search__foot muted small">↑↓ to navigate · Enter to open · results respect your role ({{ session.roleLabel() }})</div>
    </div>
  `,
  styles: `
    .search { display: flex; flex-direction: column; max-height: 70vh; }
    .search__bar { display: flex; align-items: center; gap: 10px; padding: 14px 18px; border-bottom: 1px solid var(--border); }
    .search__bar input { flex: 1; border: 0; outline: none; background: transparent; font: inherit; font-size: 16px; color: var(--text); }
    .search__bar .mat-icon { color: var(--muted); }
    kbd { font-family: inherit; font-size: 11px; border: 1px solid var(--border-strong); border-radius: 6px; padding: 1px 6px; color: var(--muted); }
    .search__results { overflow-y: auto; padding: 8px; flex: 1; }
    .search__hint { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 8px; }
    .search__empty { text-align: center; padding: 24px; color: var(--muted); }
    .search__group { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); padding: 10px 10px 4px; }
    .search__group span { margin-left: 4px; }
    .hit { display: flex; align-items: center; gap: 12px; width: 100%; border: 0; background: none; padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left; font: inherit; color: var(--text); }
    .hit > .mat-icon { color: var(--brand); }
    .hit--active { background: var(--brand-soft); }
    .hit__text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .hit__title { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hit__sub { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hit__go { opacity: 0; color: var(--muted); }
    .hit--active .hit__go { opacity: 1; }
    .search__foot { padding: 8px 18px; border-top: 1px solid var(--border); }
  `,
})
export class SearchDialog {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly ref = inject(MatDialogRef<SearchDialog>);
  private readonly router = inject(Router);
  protected readonly q = signal('');
  protected readonly active = signal(0);
  protected readonly suggestions = ['Pune', 'LinkedIn', 'submersible', 'Kshitij', 'clearance', 'Hindi'];

  protected readonly groups = computed(() => {
    const q = this.q().trim().toLowerCase();
    if (!q) return [];
    const s = this.api.state();
    const has = (...xs: (string | undefined)[]) => xs.some((x) => x?.toLowerCase().includes(q));
    const budget = this.session.canSeeBudget();
    const out: { type: string; items: Hit[] }[] = [
      { type: 'Leads', items: s.leads.filter((l) => has(l.company, l.contact, l.city, l.industry, l.product)).slice(0, 6)
        .map((l) => ({ type: 'Leads', icon: 'person', title: l.company, sub: `${l.contact} · ${l.city} · ${l.stage} · ${formatInr(l.value)}`, link: `/marketing/leads?lead=${l.id}` })) },
      { type: 'Campaigns', items: s.campaigns.filter((c) => has(c.name, c.objective, channelMeta(c.channel).label)).slice(0, 6)
        .map((c) => ({ type: 'Campaigns', icon: 'campaign', title: c.name, sub: `${channelMeta(c.channel).label} · ${c.status}${budget ? ` · budget ${formatInr(c.budget)}` : ''}`, link: `/marketing/campaigns/${c.id}` })) },
      { type: 'Content', items: s.content.filter((c) => has(c.title, c.body, c.language === 'hi' ? 'hindi' : '')).slice(0, 6)
        .map((c) => ({ type: 'Content', icon: 'article', title: c.title, sub: `${c.platform} · ${c.status}`, link: '/marketing/content' })) },
      { type: 'Keywords', items: s.seo.keywords.filter((k) => has(k.keyword)).slice(0, 5)
        .map((k) => ({ type: 'Keywords', icon: 'travel_explore', title: k.keyword, sub: `Position #${k.position} · ${k.volume.toLocaleString('en-IN')} searches/mo`, link: '/marketing/seo' })) },
      { type: 'Partners', items: [
        ...s.partners.partners.filter((p) => has(p.name, p.type, p.region)).map((p) => ({ type: 'Partners', icon: 'handshake', title: p.name, sub: `${p.type} · ${p.region}`, link: '/marketing/partners' })),
        ...s.partners.hotProspects.filter((p) => has(p.company, p.reason)).map((p) => ({ type: 'Partners', icon: 'local_fire_department', title: p.company, sub: `Hot prospect · ${p.reason}`, link: '/marketing/partners' })),
      ].slice(0, 5) },
      { type: 'Competitors', items: s.competitors.competitors.filter((c) => has(c.name)).map((c) => ({ type: 'Competitors', icon: 'radar', title: c.name, sub: `Share of voice ${c.shareOfVoice}%`, link: '/marketing/competitors' })) },
    ];
    return out.filter((g) => g.items.length);
  });
  protected readonly flat = computed(() => this.groups().flatMap((g) => g.items));

  onKey(e: KeyboardEvent) {
    const n = this.flat().length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.active.update((i) => (n ? (i + 1) % n : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.active.update((i) => (n ? (i - 1 + n) % n : 0)); }
    else if (e.key === 'Enter' && n) { e.preventDefault(); this.go(this.flat()[this.active()]); }
  }

  go(h: Hit) {
    this.ref.close();
    this.router.navigateByUrl(h.link);
  }
}

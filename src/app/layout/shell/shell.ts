import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { MarketingApi } from '../../core/marketing-api';
import { AppNotification, NotificationType, Role } from '../../core/models';
import { ALL_NAV_ITEMS, NAV, OTHER_MODULES } from '../../core/nav';
import { PresenterService } from '../../core/presenter.service';
import { ROLE_LABEL, SessionService } from '../../core/session.service';
import { ThemeService } from '../../core/theme.service';
import { ToastService } from '../../core/toast.service';
import { TourService } from '../../core/tour.service';
import { AppDatePipe } from '../../shared/format';
import { Avatar } from '../../shared/ui';
import { TourOverlay } from '../tour-overlay';

const NOTE_ICON: Record<NotificationType, string> = {
  assignment: 'person_add', overdue: 'schedule', approval: 'fact_check', overspend: 'trending_up', automation: 'error',
  ranking: 'trending_down', insight: 'auto_awesome', lead: 'bolt', handoff: 'send', task: 'task_alt', decision: 'verified',
};

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, MatButtonModule, MatTooltipModule, MatMenuModule, MatBadgeModule, MatDividerModule, Avatar, AppDatePipe, TourOverlay],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Shell {
  protected readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly tour = inject(TourService);
  protected readonly presenter = inject(PresenterService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  protected readonly nav = NAV;
  protected readonly otherModules = OTHER_MODULES;
  protected readonly roles: Role[] = ['founder', 'head', 'executive'];
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly noteIcon = NOTE_ICON;

  private readonly narrow = toSignal(inject(BreakpointObserver).observe('(max-width: 1023px)').pipe(map((r) => r.matches)), { initialValue: false });
  protected readonly collapsed = signal(false);
  protected readonly mobileOpen = signal(false);
  protected readonly isNarrow = this.narrow;

  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  protected readonly currentPage = computed(() => {
    const path = this.url().split('?')[0];
    return ALL_NAV_ITEMS.find((i) => path.startsWith(i.route)) ?? ALL_NAV_ITEMS[0];
  });

  protected readonly user = computed(() => this.api.state().users.find((u) => u.id === this.session.userId())!);

  protected readonly notifications = computed(() =>
    this.api.state().notifications
      .filter((n) => n.roles.includes(this.session.role()))
      .slice()
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 30),
  );
  protected readonly unread = computed(() => this.notifications().filter((n) => !n.read).length);
  protected readonly pendingApprovals = computed(() => {
    const pending = this.api.state().approvals.filter((a) => a.status === 'pending');
    return this.session.canApprove() ? pending.length : pending.filter((a) => a.requester === this.session.userId()).length;
  });

  constructor() {
    // The workflow canvas needs the width: collapse the sidebar there and restore the user's choice afterwards.
    let restore: boolean | null = null;
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.mobileOpen.set(false);
      const wide = this.router.url.startsWith('/marketing/workflows');
      if (wide && restore === null) { restore = this.collapsed(); this.collapsed.set(true); }
      if (!wide && restore !== null) { this.collapsed.set(restore); restore = null; }
    });
  }

  toggleSidebar() {
    if (this.isNarrow()) this.mobileOpen.update((v) => !v);
    else this.collapsed.update((v) => !v);
  }

  switchRole(role: Role) {
    if (role === this.session.role()) return;
    this.session.setRole(role);
    this.toast.show(`Switched to ${ROLE_LABEL[role]}`, { kind: 'info' });
  }

  openNotification(n: AppNotification) {
    this.api.markRead(n.id);
    this.router.navigateByUrl(n.link);
  }

  async openSearch() {
    const { SearchDialog } = await import('../search-dialog');
    if (this.dialog.openDialogs.some((d) => d.componentInstance instanceof SearchDialog)) return;
    this.dialog.open(SearchDialog, { width: '640px', maxWidth: '94vw', position: { top: '10vh' }, panelClass: 'search-panel', autoFocus: 'first-tabbable' });
  }

  async openPresenter() {
    const { PresenterPanel } = await import('../presenter-panel');
    if (this.dialog.openDialogs.some((d) => d.componentInstance instanceof PresenterPanel)) return;
    this.dialog.open(PresenterPanel, { width: '520px', maxWidth: '94vw' });
  }

  async resetDemo() {
    await this.api.reset();
    this.toast.show('Demo data restored to the original sample', { kind: 'info' });
    this.router.navigateByUrl('/marketing/command-centre');
  }

  startTour() {
    this.tour.start();
  }

  signOut() {
    this.session.signOut();
    this.router.navigateByUrl('/login');
  }

  onKey(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'd') { e.preventDefault(); this.openPresenter(); }
    else if ((e.ctrlKey || e.metaKey) && key === 'k') { e.preventDefault(); this.openSearch(); }
  }
}

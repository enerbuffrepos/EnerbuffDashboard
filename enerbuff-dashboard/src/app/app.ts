import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { StaffAuth } from './auth/staff-auth';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DashboardStore } from './core/dashboard-store';
import { Icon } from './shared/icon';
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, StaffAuth, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly store = inject(DashboardStore);
  readonly router = inject(Router);
  readonly menuOpen = signal(false);
  readonly notificationsOpen = signal(false);
  readonly profileOpen = signal(false);
  readonly search = signal('');
  readonly nav = [
    { path: '/overview', label: 'Overview', icon: 'grid' },
    { path: '/organizations', label: 'Organizations', icon: 'building' },
    { path: '/dr-events', label: 'DR Events', icon: 'bolt' },
    { path: '/users', label: 'Users', icon: 'users' },
    { path: '/approvals', label: 'Approvals', icon: 'shield' },
    { path: '/activity', label: 'Activity log', icon: 'activity' },
    { path: '/support', label: 'Support', icon: 'support' },
  ];
  readonly organizationResults = computed(() =>
    this.search().trim()
      ? this.store
          .organizations()
          .filter((o) =>
            (o.name + ' ' + o.consumer).toLowerCase().includes(this.search().toLowerCase()),
          )
          .slice(0, 4)
      : [],
  );
  readonly userResults = computed(() =>
    this.search().trim()
      ? this.store
          .users()
          .filter((u) =>
            (u.name + ' ' + u.phone).toLowerCase().includes(this.search().toLowerCase()),
          )
          .slice(0, 4)
      : [],
  );
  readonly orgDialog = viewChild<ElementRef<HTMLDialogElement>>('orgDialog');
  constructor() {
    void this.store.initialize();
    const refresh = () => {
      if (document.visibilityState !== 'hidden') void this.store.refresh();
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    });
    afterRenderEffect(() => {
      const dialog = this.orgDialog()?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
    });
  }
  orgResult(id: string) {
    this.store.selectedOrganization.set(this.store.organization(id));
    this.search.set('');
  }
  userResult() {
    void this.router.navigate(['/users'], { queryParams: { search: this.search() } });
    this.search.set('');
  }
  closeOverlays() {
    this.menuOpen.set(false);
    this.notificationsOpen.set(false);
    this.profileOpen.set(false);
    this.search.set('');
    this.store.selectedOrganization.set(null);
  }
}

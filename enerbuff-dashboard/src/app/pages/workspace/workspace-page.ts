import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, formatDate } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DashboardStore } from '../../core/dashboard-store';
import type { Approval, Ticket, User } from '../../core/models/dashboard.models';
import { Icon } from '../../shared/icon';
import {
  JoinedOrder,
  JoinedPeriod,
  compareRegistrations,
  firstRegistrations,
  joinedWithinDays,
} from './user-registration';
const PAGE_SIZE = 6;
@Component({
  selector: 'eb-workspace-page',
  imports: [Icon, DatePipe, RouterLink],
  templateUrl: './workspace-page.html',
  styleUrl: './workspace-page.scss',
})
export class WorkspacePage {
  readonly store = inject(DashboardStore);
  readonly route = inject(ActivatedRoute);
  readonly view = this.route.snapshot.data['view'] as string;
  readonly titles: Record<string, string> = {
    organizations: 'Organizations',
    users: 'People behind the power',
    approvals: 'Keep your network moving',
    activity: 'Every action, in view',
    support: 'A little help goes a long way',
  };
  readonly subtitles: Record<string, string> = {
    organizations: 'One connected view of every organization in the Enerbuff network.',
    users: 'Understand who’s joining, signing in, and working across your network.',
    approvals: 'Review new organizations and member access requests in one place.',
    activity: 'A clear record of registrations, logins, approvals, and facility updates.',
    support: 'Follow up on support requests and keep your organizations moving.',
  };
  readonly query = signal('');
  private readonly searchQuery = computed(() => this.query().trim().toLowerCase());
  readonly status = signal(this.view === 'approvals' ? 'Pending' : 'All');
  readonly role = signal('All');
  readonly joinedPeriod = signal<JoinedPeriod>('all');
  readonly joinedOrder = signal<JoinedOrder>('newest');
  readonly registrationDates = computed(() => firstRegistrations(this.store.users()));
  readonly registrationNow = computed(() => {
    const timestamp = Date.parse(this.store.generatedAt() ?? '');
    return Number.isFinite(timestamp) ? timestamp : Date.now();
  });
  readonly page = signal(1);
  readonly reviewRequest = signal<Approval | null>(null);
  readonly decision = signal<'Approved' | 'Rejected'>('Approved');
  readonly reason = signal('');
  readonly selectedRole = signal('Viewer');
  readonly selectedTicket = signal<Ticket | null>(null);
  readonly ticketStatus = signal<Ticket['status']>('Open');
  readonly filteredOrganizations = computed(() =>
    this.store
      .organizations()
      .filter(
        (o) =>
          this.matches(o.name + ' ' + o.consumer + ' ' + o.city + ' ' + o.industry) &&
          (this.status() === 'All' || o.status === this.status()),
      ),
  );
  readonly filteredUsers = computed(() =>
    this.store
      .users()
      .filter(
        (u) =>
          this.matches(
            u.name + ' ' + u.phone + ' ' + this.store.organization(u.organizationId).name,
          ) &&
          (this.status() === 'All' || u.status === this.status()) &&
          (this.role() === 'All' || u.role === this.role()) &&
          (this.joinedPeriod() === 'all' ||
            joinedWithinDays(
              this.registeredAt(u),
              this.joinedPeriod() === 'today' ? 1 : Number(this.joinedPeriod()),
              this.registrationNow(),
            )),
      )
      .sort((a, b) => compareRegistrations(a, b, this.registrationDates(), this.joinedOrder())),
  );
  readonly filteredApprovals = computed(() =>
    this.store
      .approvals()
      .filter(
        (a) =>
          this.matches(a.name + ' ' + this.store.organization(a.organizationId).name) &&
          (this.status() === 'All' || a.status === this.status()),
      ),
  );
  readonly filteredActivities = computed(() =>
    this.store
      .activities()
      .filter(
        (a) =>
          this.matches(a.title + ' ' + a.detail) &&
          (this.status() === 'All' || a.kind === this.status()),
      ),
  );
  readonly filteredTickets = computed(() =>
    this.store
      .tickets()
      .filter(
        (t) =>
          this.matches(
            t.title + ' ' + t.id + ' ' + this.store.organization(t.organizationId).name,
          ) &&
          (this.status() === 'All' || t.status === this.status()),
      ),
  );
  readonly total = computed(() =>
    this.view === 'organizations'
      ? this.filteredOrganizations().length
      : this.view === 'users'
        ? this.filteredUsers().length
        : this.view === 'approvals'
          ? this.filteredApprovals().length
          : this.view === 'activity'
            ? this.filteredActivities().length
            : this.filteredTickets().length,
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  readonly currentPage = computed(() => Math.min(this.page(), this.pages()));
  readonly start = computed(() => (this.total() ? (this.currentPage() - 1) * PAGE_SIZE + 1 : 0));
  readonly end = computed(() => Math.min(this.currentPage() * PAGE_SIZE, this.total()));
  readonly organizationRows = computed(() => this.paginate(this.filteredOrganizations()));
  readonly userRows = computed(() => this.paginate(this.filteredUsers()));
  readonly approvalRows = computed(() => this.paginate(this.filteredApprovals()));
  readonly activityRows = computed(() => this.paginate(this.filteredActivities()));
  readonly ticketRows = computed(() => this.paginate(this.filteredTickets()));
  readonly approvedUsers = computed(
    () => this.store.users().filter((u) => u.status === 'Approved').length,
  );
  readonly todayUsers = computed(() => this.store.summary().signedInToday);
  readonly pendingOrganizations = computed(
    () => this.store.pending().filter((a) => a.type === 'Organization').length,
  );
  readonly openTickets = computed(
    () => this.store.tickets().filter((t) => t.status !== 'Resolved').length,
  );
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      if (p.get('search')) this.query.set(p.get('search')!);
    });
  }
  matches(value: string) {
    return value.toLowerCase().includes(this.searchQuery());
  }
  private paginate<T>(rows: readonly T[]): T[] {
    return rows.slice((this.currentPage() - 1) * PAGE_SIZE, this.currentPage() * PAGE_SIZE);
  }
  setSearch(value: string) {
    this.query.set(value);
    this.page.set(1);
  }
  setStatus(value: string) {
    this.status.set(value);
    this.page.set(1);
  }
  setRole(value: string) {
    this.role.set(value);
    this.page.set(1);
  }
  registeredAt(user: User): number | null {
    return this.registrationDates().get(user.userId) ?? null;
  }
  isNewUser(user: User): boolean {
    return joinedWithinDays(this.registeredAt(user), 7, this.registrationNow());
  }
  setJoinedPeriod(value: string) {
    if (!['all', 'today', '7', '30'].includes(value)) return;
    this.joinedPeriod.set(value as JoinedPeriod);
    this.page.set(1);
  }
  setJoinedOrder(value: string) {
    if (value !== 'newest' && value !== 'oldest') return;
    this.joinedOrder.set(value);
    this.page.set(1);
  }
  private joinedDateText(user: User) {
    const timestamp = this.registeredAt(user);
    return timestamp === null
      ? 'Not recorded'
      : formatDate(timestamp, 'dd MMM yyyy, hh:mm a', 'en-US', '+0530');
  }
  reset() {
    this.query.set('');
    this.status.set('All');
    this.role.set('All');
    this.joinedPeriod.set('all');
    this.joinedOrder.set('newest');
    this.page.set(1);
  }
  openReview(request: Approval, dialog: HTMLDialogElement) {
    this.reviewRequest.set(request);
    this.decision.set('Approved');
    this.reason.set('');
    this.selectedRole.set(request.type === 'Organization' ? 'Admin' : 'Viewer');
    dialog.showModal();
  }
  closeOnBackdropClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    // Returning false from an Angular click listener cancels native form submission.
    if (!this.store.mutating() && event.target === dialog) dialog.close();
  }
  async confirmReview(dialog: HTMLDialogElement) {
    const request = this.reviewRequest();
    if (!request || this.reason().trim().length < 3) return;
    if (
      await this.store.review(request, this.decision(), this.reason().trim(), this.selectedRole())
    ) {
      dialog.close();
      this.reviewRequest.set(null);
    }
  }
  activityIcon(kind: string) {
    return (
      (
        {
          approval: 'shield',
          login: 'login',
          registration: 'users',
          facility: 'bolt',
          'dr-event': 'bolt',
          support: 'support',
        } as Record<string, string>
      )[kind] ?? 'activity'
    );
  }
  openTicket(ticket: Ticket, dialog: HTMLDialogElement) {
    this.selectedTicket.set(ticket);
    this.ticketStatus.set(ticket.status);
    dialog.showModal();
  }
  async saveTicket(dialog: HTMLDialogElement) {
    const ticket = this.selectedTicket();
    if (!ticket) return;
    if (await this.store.updateTicket(ticket, this.ticketStatus())) dialog.close();
  }
  export() {
    let rows: (string | number)[][] = [];
    if (this.view === 'organizations')
      rows = [
        ['Organization', 'Consumer number', 'Location', 'Status', 'Members', 'Capacity (kW)'],
        ...this.filteredOrganizations().map((o) => [
          o.name,
          o.consumer,
          o.city,
          o.status,
          this.store.members(o.id).length,
          o.capacity,
        ]),
      ];
    if (this.view === 'users')
      rows = [
        [
          'Name',
          'Phone',
          'Organization',
          'Role',
          'Status',
          'Joined on (IST)',
          'New user (last 7 IST days)',
          'Last login (IST)',
        ],
        ...this.filteredUsers().map((u) => [
          u.name,
          u.phone,
          this.store.organization(u.organizationId).name,
          u.role,
          u.status,
          this.joinedDateText(u),
          this.isNewUser(u) ? 'Yes' : 'No',
          u.lastLogin,
        ]),
      ];
    if (this.view === 'approvals')
      rows = [
        ['Name', 'Organization', 'Request type', 'Status'],
        ...this.filteredApprovals().map((a) => [
          a.name,
          this.store.organization(a.organizationId).name,
          a.type,
          a.status,
        ]),
      ];
    if (this.view === 'activity')
      rows = [
        ['Activity', 'Details', 'Time (IST)', 'Type'],
        ...this.filteredActivities().map((a) => [a.title, a.detail, a.time, a.kind]),
      ];
    if (this.view === 'support')
      rows = [
        ['Ticket', 'Title', 'Organization', 'Status', 'Priority'],
        ...this.filteredTickets().map((t) => [
          t.id,
          t.title,
          this.store.organization(t.organizationId).name,
          t.status,
          t.priority,
        ]),
      ];
    this.store.exportCsv(`enerbuff-${this.view}.csv`, rows);
  }
}

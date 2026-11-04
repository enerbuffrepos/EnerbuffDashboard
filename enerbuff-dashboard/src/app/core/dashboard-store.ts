import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Staff {
  id: string;
  username: string;
  email: string;
  role: 'admin';
}
export interface Organization {
  id: string;
  name: string;
  initials: string;
  consumer: string;
  city: string;
  industry: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  setup: number;
  capacity: number;
  commitment: number | null;
  smartMeterConnected?: boolean;
  email?: string | null;
  joined: string;
  color: string;
}
export interface User {
  id: string;
  userId: string;
  name: string;
  initials: string;
  phone: string;
  organizationId: string;
  role: string;
  status: 'Approved' | 'Pending' | 'Revoked' | 'Rejected';
  joined: string;
  lastLogin: string;
  lastLoginAt: string | null;
}
export interface Approval {
  id: string;
  organizationId: string;
  name: string;
  type: 'Organization' | 'Member access';
  requested: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  role: string;
}
export interface Activity {
  id: string;
  title: string;
  detail: string;
  time: string;
  createdAt: string;
  kind: string;
}
export interface DrEventOrganizationHistory {
  invitationId: string;
  organizationId: string;
  name: string;
  consumer: string;
  requestedReductionKw: number | null;
  declaredFlexibleLoadKw: number | null;
  status: 'accepted' | 'declined' | 'pending';
  commitment: number | null;
  modified: boolean;
  responder: string | null;
  respondedAt: string | null;
  timeline: {
    id: string;
    status: 'accepted' | 'declined';
    commitment: number | null;
    actor: string;
    at: string;
  }[];
}
export interface DrEventHistory {
  revision?: number;
  id: string;
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  triggeredAt: string;
  triggeredBy: string;
  targetCount: number;
  removedInvitations: number;
  acceptedCount: number;
  modifiedCount: number;
  declinedCount: number;
  pendingCount: number;
  organizations: DrEventOrganizationHistory[];
}
export interface DrEventHistoryPage {
  events: DrEventHistory[];
  nextCursor: string | null;
}
export interface DrEventInput {
  requestId: string;
  organizationIds: string[];
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  timeZone: 'Asia/Kolkata';
}
export interface DrEventResult {
  eventId: string;
  organizationCount: number;
  notificationCount: number;
}
export interface Ticket {
  id: string;
  kind: 'complaint' | 'deletion' | 'profile';
  title: string;
  organizationId: string | null;
  requester: string;
  priority: string;
  details: string;
  status: 'Open' | 'In progress' | 'Resolved';
  date: string;
  editable: boolean;
}
export interface SeriesDay {
  date: string;
  registrations: number;
  logins: number;
}
export interface Snapshot {
  organizations: Organization[];
  users: User[];
  approvals: Approval[];
  activities: Activity[];
  tickets: Ticket[];
  notifications: Activity[];
  unread: number;
  series: SeriesDay[];
  summary: {
    uniqueUsers: number;
    memberships: number;
    signedInToday: number;
    successfulLoginsToday: number;
  };
  generatedAt: string;
  loginTrackingStartedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class DashboardStore {
  private readonly http = inject(HttpClient);
  private readonly options = { withCredentials: true };
  private generation = 0;
  readonly staff = signal<Staff | null>(null);
  readonly sessionChecked = signal(false);
  readonly organizations = signal<Organization[]>([]);
  readonly users = signal<User[]>([]);
  readonly approvals = signal<Approval[]>([]);
  readonly activities = signal<Activity[]>([]);
  readonly tickets = signal<Ticket[]>([]);
  readonly notifications = signal<Activity[]>([]);
  readonly series = signal<SeriesDay[]>([]);
  readonly unread = signal(0);
  readonly summary = signal({
    uniqueUsers: 0,
    memberships: 0,
    signedInToday: 0,
    successfulLoginsToday: 0,
  });
  readonly generatedAt = signal<string | null>(null);
  readonly loginTrackingStartedAt = signal<string | null>(null);
  readonly loading = signal(false);
  readonly mutating = signal(false);
  readonly authBusy = signal(false);
  readonly error = signal('');
  readonly authError = signal('');
  readonly toast = signal('');
  readonly selectedOrganization = signal<Organization | null>(null);
  readonly pending = computed(() => this.approvals().filter((a) => a.status === 'Pending'));
  readonly capacity = computed(() =>
    this.organizations()
      .filter((o) => o.status === 'Approved')
      .reduce((sum, o) => sum + o.capacity, 0),
  );
  private toastTimer?: ReturnType<typeof setTimeout>;
  private readonly unknownOrg: Organization = {
    id: '',
    name: 'Personal profile',
    initials: 'PP',
    consumer: '—',
    city: '',
    industry: '',
    status: 'Approved',
    setup: 0,
    capacity: 0,
    commitment: null,
    joined: '',
    color: 'blue',
  };
  organization(id: string | null) {
    return this.organizations().find((o) => o.id === id) ?? this.unknownOrg;
  }
  members(id: string) {
    return this.users().filter((u) => u.organizationId === id);
  }
  notify(message: string) {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 5000);
  }
  private message(error: unknown) {
    return error instanceof HttpErrorResponse
      ? error.error?.error ||
          (error.status === 0
            ? 'Cannot reach the backend. Check that the API is running.'
            : 'Unable to complete this request.')
      : 'Unable to complete this request.';
  }
  async initialize() {
    const version = ++this.generation;
    try {
      const result = await firstValueFrom(
        this.http.get<{ staff: Staff }>('/dashboard/auth/session', this.options),
      );
      if (version !== this.generation) return;
      this.staff.set(result.staff);
      await this.refresh();
    } catch (error) {
      if (
        version === this.generation &&
        (!(error instanceof HttpErrorResponse) || error.status !== 401)
      )
        this.authError.set(this.message(error));
    } finally {
      if (version === this.generation) this.sessionChecked.set(true);
    }
  }
  async register(username: string, email: string, password: string) {
    if (this.authBusy()) return false;
    this.authBusy.set(true);
    this.authError.set('');
    try {
      await firstValueFrom(
        this.http.post('/dashboard/auth/register', { username, email, password }, this.options),
      );
      return true;
    } catch (error) {
      this.authError.set(this.message(error));
      return false;
    } finally {
      this.authBusy.set(false);
    }
  }
  async login(username: string, password: string) {
    if (this.authBusy()) return;
    this.authBusy.set(true);
    this.authError.set('');
    const version = ++this.generation;
    try {
      const result = await firstValueFrom(
        this.http.post<{ staff: Staff }>(
          '/dashboard/auth/login',
          { username, password },
          this.options,
        ),
      );
      if (version !== this.generation) return;
      this.staff.set(result.staff);
      this.sessionChecked.set(true);
      await this.refresh();
    } catch (error) {
      if (version === this.generation) this.authError.set(this.message(error));
    } finally {
      this.authBusy.set(false);
    }
  }
  private reset() {
    this.generation++;
    this.sessionChecked.set(true);
    this.staff.set(null);
    this.organizations.set([]);
    this.users.set([]);
    this.approvals.set([]);
    this.activities.set([]);
    this.tickets.set([]);
    this.notifications.set([]);
    this.series.set([]);
    this.unread.set(0);
    this.generatedAt.set(null);
    this.selectedOrganization.set(null);
    this.summary.set({
      uniqueUsers: 0,
      memberships: 0,
      signedInToday: 0,
      successfulLoginsToday: 0,
    });
    this.error.set('');
    this.toast.set('');
    this.loading.set(false);
  }
  async logout() {
    if (this.authBusy() || this.mutating()) return;
    this.authBusy.set(true);
    try {
      await firstValueFrom(this.http.post('/dashboard/auth/logout', {}, this.options));
      this.reset();
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) this.reset();
      else this.error.set('Sign-out failed. ' + this.message(error));
    } finally {
      this.authBusy.set(false);
    }
  }
  async refresh(force = false) {
    if (!this.staff() || this.loading() || (this.mutating() && !force)) return;
    const version = this.generation;
    this.loading.set(true);
    try {
      const data = await firstValueFrom(
        this.http.get<Snapshot>('/dashboard/snapshot', this.options),
      );
      if (version !== this.generation) return;
      this.organizations.set(data.organizations);
      this.users.set(data.users);
      this.approvals.set(data.approvals);
      this.activities.set(data.activities);
      this.tickets.set(data.tickets);
      this.series.set(data.series);
      this.notifications.set(data.notifications);
      this.unread.set(data.unread);
      this.summary.set(data.summary);
      this.generatedAt.set(data.generatedAt);
      this.loginTrackingStartedAt.set(data.loginTrackingStartedAt);
      this.error.set('');
      const selected = this.selectedOrganization();
      if (selected)
        this.selectedOrganization.set(data.organizations.find((o) => o.id === selected.id) ?? null);
    } catch (error) {
      if (version !== this.generation) return;
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.reset();
        this.authError.set('Your staff session expired. Please sign in again.');
      } else this.error.set(this.message(error));
    } finally {
      if (version === this.generation) this.loading.set(false);
    }
  }
  async review(request: Approval, decision: 'Approved' | 'Rejected', reason: string, role: string) {
    if (this.mutating()) return false;
    this.mutating.set(true);
    this.error.set('');
    const version = this.generation;
    try {
      await firstValueFrom(
        this.http.post(
          `/dashboard/approvals/${encodeURIComponent(request.id)}/review`,
          { decision, reason, role: role.toLowerCase() },
          this.options,
        ),
      );
      if (version !== this.generation) return false;
      await this.refresh(true);
      this.notify(`Access request ${decision.toLowerCase()} and saved.`);
      return true;
    } catch (error) {
      if (version === this.generation) this.error.set(this.message(error));
      return false;
    } finally {
      this.mutating.set(false);
    }
  }
  async updateTicket(ticket: Ticket, status: Ticket['status']) {
    if (this.mutating()) return false;
    this.mutating.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        this.http.post(
          `/dashboard/support/${ticket.kind}/${encodeURIComponent(ticket.id)}`,
          { status },
          this.options,
        ),
      );
      await this.refresh(true);
      this.notify('Support status saved.');
      return true;
    } catch (error) {
      this.error.set(this.message(error));
      return false;
    } finally {
      this.mutating.set(false);
    }
  }
  async updateSmartMeter(organization: Organization, connected: boolean) {
    if (this.mutating()) return false;
    this.mutating.set(true); this.error.set('');
    const version = this.generation;
    try {
      const result = await firstValueFrom(this.http.post<{smartMeterConnected: boolean}>('/dashboard/organizations/' + encodeURIComponent(organization.id) + '/smart-meter', {connected}, this.options));
      if (version !== this.generation) return false;
      this.organizations.update(orgs => orgs.map(org => org.id === organization.id ? {...org,smartMeterConnected:result.smartMeterConnected} : org));
      const selected = this.selectedOrganization();
      if (selected?.id === organization.id) this.selectedOrganization.set({...selected,smartMeterConnected:result.smartMeterConnected});
      this.notify('Smart meter status saved.'); return true;
    } catch(error) {if(version === this.generation) this.error.set(this.message(error)); return false;}
    finally {this.mutating.set(false);}
  }
  async loadDrEventHistory(before?: string): Promise<DrEventHistoryPage | null> {
    const version = this.generation;
    try {
      const result = await firstValueFrom(
        this.http.get<DrEventHistoryPage>(
          '/dashboard/dr-events' + (before ? '?before=' + encodeURIComponent(before) : ''),
          this.options,
        ),
      );
      return version === this.generation ? result : null;
    } catch (error) {
      if (
        version === this.generation &&
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {
        this.reset();
        this.authError.set('Your staff session expired. Please sign in again.');
      }
      throw new Error(this.message(error));
    }
  }
  async triggerDrEvent(
    input: DrEventInput,
    edit?: { id: string; revision: number },
  ): Promise<DrEventResult | null> {
    if (this.mutating()) return null;
    this.mutating.set(true);
    this.error.set('');
    const version = this.generation;
    try {
      const result = await firstValueFrom(
        this.http.post<DrEventResult>(
          edit
            ? `/dashboard/dr-events/${encodeURIComponent(edit.id)}/edit`
            : '/dashboard/dr-events',
          edit ? { ...input, expectedRevision: edit.revision } : input,
          this.options,
        ),
      );
      if (version !== this.generation) return null;
      this.notify(
        `DR event ${edit ? 'updated' : 'triggered'} for ${result.organizationCount} organizations. ${result.notificationCount} in-app notifications created.`,
      );
      return result;
    } catch (error) {
      if (version === this.generation) this.error.set(this.message(error));
      return null;
    } finally {
      this.mutating.set(false);
    }
  }
  async markNotificationsRead() {
    const before = this.notifications()[0]?.id;
    if (!before) return;
    try {
      await firstValueFrom(
        this.http.post('/dashboard/notifications/read', { before }, this.options),
      );
      await this.refresh();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }
  exportCsv(filename: string, rows: (string | number)[][]) {
    const csv = rows
      .map((row) =>
        row
          .map(
            (cell) =>
              '"' +
              String(cell)
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replace(/"/g, '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n');
    const url = URL.createObjectURL(
      new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.notify('Data exported as CSV.');
  }
}

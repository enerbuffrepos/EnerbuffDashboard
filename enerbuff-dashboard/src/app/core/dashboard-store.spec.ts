import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardStore } from '../core/dashboard-store';
import type { Organization, Snapshot, User } from './models/dashboard.models';
import { StaffAuth } from '../auth/staff-auth';
const staff = {
  id: 'staff-1',
  email: 'staff.one@enerbuff.com',
  role: 'admin' as const,
};
const empty: Snapshot = {
  organizations: [],
  users: [],
  approvals: [],
  activities: [],
  tickets: [],
  notifications: [],
  unread: 0,
  series: [],
  summary: { uniqueUsers: 0, memberships: 0, signedInToday: 0, successfulLoginsToday: 0 },
  generatedAt: '2026-11-04T10:00:00Z',
  loginTrackingStartedAt: '2026-11-04T09:00:00Z',
};
describe('Staff dashboard integration', () => {
  let store: DashboardStore;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('keeps organization and member lookups current when snapshots change', () => {
    const org: Organization = {
      id: 'org-a',
      name: 'Factory A',
      consumer: '123456789012',
      initials: 'FA',
      city: 'Pune',
      industry: '',
      status: 'Approved',
      setup: 100,
      capacity: 100,
      commitment: 70,
      joined: '',
      color: 'teal',
    };
    const user: User = {
      id: 'member-1',
      userId: 'user-1',
      name: 'Alex',
      initials: 'AL',
      phone: '+91 9876500000',
      organizationId: org.id,
      role: 'Viewer',
      status: 'Approved',
      joined: '',
      lastLogin: 'Not recorded',
      lastLoginAt: null,
    };
    store.organizations.set([org]);
    store.users.set([
      user,
      { ...user, id: 'member-2', userId: 'user-2', name: 'Sam' },
      { ...user, id: 'other', organizationId: 'org-b' },
    ]);
    expect(store.organization(org.id).name).toBe('Factory A');
    expect(store.members(org.id).map((member) => member.id)).toEqual(['member-1', 'member-2']);
    store.organizations.set([{ ...org, name: 'Renamed factory' }]);
    store.users.set([{ ...user, organizationId: 'org-b' }]);
    expect(store.organization(org.id).name).toBe('Renamed factory');
    expect(store.members(org.id)).toEqual([]);
    expect(store.members('org-b').map((member) => member.id)).toEqual(['member-1']);
    expect(store.organization('missing')).toBe(store.organization(null));
  });
  it('updates meter dropdowns only after a successful staff API response and preserves status on failure', async () => {
    const organization = {
      id: 'org-1',
      name: 'Factory',
      consumer: '200094188502',
      initials: 'FA',
      city: 'Pune',
      industry: '',
      status: 'Approved' as const,
      setup: 100,
      capacity: 100,
      commitment: 70,
      joined: '',
      color: 'teal',
      smartMeterConnected: false,
    };
    store.organizations.set([organization]);
    store.selectedOrganization.set(organization);
    const saving = store.updateSmartMeter(organization, true);
    const request = http.expectOne('/dashboard/organizations/org-1/smart-meter');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ connected: true });
    expect(store.organizations()[0].smartMeterConnected).toBe(false);
    request.flush({ smartMeterConnected: true });
    expect(await saving).toBe(true);
    expect(store.organizations()[0].smartMeterConnected).toBe(true);
    expect(store.selectedOrganization()!.smartMeterConnected).toBe(true);
    const failed = store.updateSmartMeter(store.organizations()[0], false);
    http
      .expectOne('/dashboard/organizations/org-1/smart-meter')
      .flush({ error: 'Unable to save meter status' }, { status: 500, statusText: 'Error' });
    expect(await failed).toBe(false);
    expect(store.organizations()[0].smartMeterConnected).toBe(true);
    expect(store.error()).toContain('Unable to save meter status');
  });
  it('handles unauthenticated sessions without sample data', async () => {
    const init = store.initialize();
    http
      .expectOne('/dashboard/auth/session')
      .flush({ error: 'Sign in' }, { status: 401, statusText: 'Unauthorized' });
    await init;
    expect(store.sessionChecked()).toBe(true);
    expect(store.staff()).toBeNull();
    expect(store.organizations()).toEqual([]);
  });
  it('restores a separate staff session and loads backend counts', async () => {
    const init = store.initialize();
    const session = http.expectOne('/dashboard/auth/session');
    expect(session.request.withCredentials).toBe(true);
    session.flush({ staff });
    await Promise.resolve();
    http
      .expectOne('/dashboard/snapshot')
      .flush({ ...empty, summary: { ...empty.summary, uniqueUsers: 4, memberships: 7 } });
    await init;
    expect(store.summary().uniqueUsers).toBe(4);
    expect(store.summary().memberships).toBe(7);
  });
  it('preserves the last snapshot and reports connection errors', async () => {
    store.staff.set(staff);
    store.summary.set({ ...empty.summary, uniqueUsers: 4 });
    const refresh = store.refresh();
    http
      .expectOne('/dashboard/snapshot')
      .flush({ error: 'Database unavailable' }, { status: 503, statusText: 'Unavailable' });
    await refresh;
    expect(store.summary().uniqueUsers).toBe(4);
    expect(store.error()).toContain('Database unavailable');
  });
  it('reports failed approval instead of returning success', async () => {
    const result = store.review(
      {
        id: 'request-1',
        organizationId: 'org-1',
        name: 'A user',
        type: 'Organization',
        requested: '',
        status: 'Pending',
        role: 'admin',
      },
      'Approved',
      'Verified',
      'Admin',
    );
    http
      .expectOne('/dashboard/approvals/request-1/review')
      .flush({ error: 'Already reviewed' }, { status: 409, statusText: 'Conflict' });
    expect(await result).toBe(false);
    expect(store.error()).toBe('Already reviewed');
    expect(store.mutating()).toBe(false);
  });
  it('clears private records when the session expires while loading the dashboard', async () => {
    const init = store.initialize();
    http.expectOne('/dashboard/auth/session').flush({ staff });
    await Promise.resolve();
    http
      .expectOne('/dashboard/snapshot')
      .flush({ error: 'Session expired' }, { status: 401, statusText: 'Unauthorized' });
    await init;
    expect(store.staff()).toBeNull();
    expect(store.sessionChecked()).toBe(true);
    expect(store.organizations()).toEqual([]);
  });
  it('refreshes from the backend only after a successful approval save', async () => {
    store.staff.set(staff);
    const result = store.review(
      {
        id: 'request-1',
        organizationId: 'org-1',
        name: 'A user',
        type: 'Member access',
        requested: '',
        status: 'Pending',
        role: 'viewer',
      },
      'Approved',
      'Verified member',
      'Operator',
    );
    const post = http.expectOne('/dashboard/approvals/request-1/review');
    expect(post.request.body.role).toBe('operator');
    post.flush({ status: 'Approved' });
    await Promise.resolve();
    http.expectOne('/dashboard/snapshot').flush(empty);
    expect(await result).toBe(true);
    expect(store.generatedAt()).toBe(empty.generatedAt);
  });
  it('provides email/password sign-in and verified registration with 8–12 character passwords', async () => {
    const fixture = TestBed.createComponent(StaffAuth);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('input[autocomplete="username"]')).toBeTruthy();
    fixture.componentInstance.switchMode(true);
    await fixture.whenStable();
    expect(root.querySelector('input[aria-label="Organization email name"]')).toBeTruthy();
    expect(root.textContent).toContain('Create staff account');
    const password = root.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')!;
    const confirmation = root.querySelector<HTMLInputElement>(
      'input[placeholder="Re-enter your password"]',
    )!;
    expect(password.minLength).toBe(8);
    expect(password.maxLength).toBe(12);
    expect(confirmation.minLength).toBe(8);
    expect(confirmation.maxLength).toBe(12);
    fixture.componentInstance.switchMode(false);
    await fixture.whenStable();
    expect(
      root.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!.maxLength,
    ).toBe(128);
  });
  it('blocks passwords outside 8–12 characters before registration reaches the API', async () => {
    const fixture = TestBed.createComponent(StaffAuth);
    const auth = fixture.componentInstance;
    auth.switchMode(true);
    auth.email.set('staff.test@enerbuff.com');
    for (const length of [7, 13]) {
      auth.password.set('a'.repeat(length));
      auth.confirmation.set(auth.password());
      await auth.submit();
      expect(auth.localError()).toContain('between 8 and 12');
      http.expectNone('/dashboard/auth/register');
    }
  });
  it('allows registration at both password length boundaries', async () => {
    const fixture = TestBed.createComponent(StaffAuth);
    const auth = fixture.componentInstance;
    for (const length of [8, 12]) {
      auth.switchMode(true);
      auth.email.set('staff.test@enerbuff.com');
      auth.password.set('a'.repeat(length));
      auth.confirmation.set(auth.password());
      auth.verificationToken.set('a'.repeat(64));
      auth.verifiedEmail.set(auth.normalizedEmail());
      auth.verifiedUntil.set(Date.now() + 300000);
      const submitting = auth.submit();
      const post = http.expectOne('/dashboard/auth/register');
      expect(post.request.body.password.length).toBe(length);
      post.flush({ staff }, { status: 201, statusText: 'Created' });
      await submitting;
      expect(auth.registering()).toBe(false);
    }
  });
});

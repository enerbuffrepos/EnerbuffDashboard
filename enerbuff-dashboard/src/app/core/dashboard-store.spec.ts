import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardStore, Snapshot } from './dashboard-store';
import { StaffAuth } from '../auth/staff-auth';
const staff = {
  id: 'staff-1',
  username: 'staff.one',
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
  it('updates meter dropdowns only after a successful staff API response and preserves status on failure', async () => {
    const organization = {id:'org-1',name:'Factory',consumer:'200094188502',initials:'FA',city:'Pune',industry:'',status:'Approved' as const,setup:100,capacity:100,commitment:70,joined:'',color:'teal',smartMeterConnected:false};
    store.organizations.set([organization]);store.selectedOrganization.set(organization);
    const saving = store.updateSmartMeter(organization,true);
    const request = http.expectOne('/dashboard/organizations/org-1/smart-meter');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({connected:true});
    expect(store.organizations()[0].smartMeterConnected).toBe(false);
    request.flush({smartMeterConnected:true});
    expect(await saving).toBe(true);
    expect(store.organizations()[0].smartMeterConnected).toBe(true);
    expect(store.selectedOrganization()!.smartMeterConnected).toBe(true);
    const failed = store.updateSmartMeter(store.organizations()[0],false);
    http.expectOne('/dashboard/organizations/org-1/smart-meter').flush({error:'Unable to save meter status'},{status:500,statusText:'Error'});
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
  it('provides registration and user ID/password sign-in', async () => {
    const fixture = TestBed.createComponent(StaffAuth);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('input[autocomplete="username"]')).toBeTruthy();
    fixture.componentInstance.switchMode(true);
    await fixture.whenStable();
    expect(root.querySelector('input[type="email"]')).toBeTruthy();
    expect(root.textContent).toContain('Create staff account');
  });
});

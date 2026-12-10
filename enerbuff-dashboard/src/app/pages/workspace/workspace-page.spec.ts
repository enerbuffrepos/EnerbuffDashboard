import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DashboardStore } from '../../core/dashboard-store';
import type { Approval, User } from '../../core/models/dashboard.models';
import { WorkspacePage } from './workspace-page';

describe('Approval dialog', () => {
  const request: Approval = {
    id: 'request-1',
    organizationId: 'org-1',
    name: 'K Kalyani1',
    type: 'Organization',
    requested: '04 Nov 2026, 04:03 pm',
    status: 'Pending',
    role: 'admin',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { view: 'approvals' } },
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('posts the decision when the review button is clicked', async () => {
    const fixture = TestBed.createComponent(WorkspacePage);
    const store = TestBed.inject(DashboardStore);
    store.approvals.set([request]);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    fixture.componentInstance.openReview(request, dialog);
    await fixture.whenStable();
    const note = dialog.querySelector('textarea')!;
    note.value = 'Your org has approved your request';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.reason()).toBe(note.value);
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    expect(dialog.querySelector('form')!.checkValidity()).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.form).toBe(
      dialog.querySelector('form'),
    );
    const confirm = vi.spyOn(fixture.componentInstance, 'confirmReview');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalled();
    const http = TestBed.inject(HttpTestingController);
    const post = http.expectOne('/dashboard/approvals/request-1/review');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ decision: 'Approved', reason: note.value, role: 'admin' });
    post.flush({});
    await confirm.mock.results[0].value;
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
  });
});

describe('Users registration dates', () => {
  const user = (id: string, userId: string, joined: string, extra: Partial<User> = {}): User => ({
    id,
    userId,
    joined,
    name: id,
    initials: 'US',
    phone: '+91 9876500000',
    organizationId: 'org-' + id,
    role: 'Viewer',
    status: 'Approved',
    lastLogin: 'Not recorded',
    lastLoginAt: null,
    ...extra,
  });
  const records = [
    user('older-membership', 'existing-person', '2026-11-01T10:00:00Z', { status: 'Pending' }),
    user('new-membership', 'existing-person', '2026-12-03T00:00:00Z'),
    user('new-today', 'new-person', '2026-12-02T20:00:00Z'),
    user('seven-day-boundary', 'week-person', '2026-11-26T18:30:00Z'),
    user('before-seven-days', 'older-person', '2026-11-26T18:29:59Z'),
    user('unknown-date', 'unknown-person', ''),
  ];
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { view: 'users' } },
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    }),
  );
  afterEach(() => {
    try {
      TestBed.inject(HttpTestingController).verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });
  function setup() {
    const store = TestBed.inject(DashboardStore);
    store.generatedAt.set('2026-12-03T00:30:00Z');
    store.users.set(records);
    const fixture = TestBed.createComponent(WorkspacePage);
    fixture.detectChanges();
    return {
      store,
      fixture,
      page: fixture.componentInstance,
      root: fixture.nativeElement as HTMLElement,
    };
  }
  it('shows first registration dates, NEW badges and newest-first order without changing the source list', () => {
    const { store, page, root } = setup();
    expect(page.filteredUsers()[0].id).toBe('new-today');
    expect(page.filteredUsers().at(-1)!.id).toBe('unknown-date');
    expect(page.registeredAt(records[1])).toBe(Date.parse(records[0].joined));
    expect(root.querySelectorAll('.new-user-badge').length).toBe(2);
    expect(root.querySelector('.user-joined-date')!.textContent).toContain('03 Dec 2026');
    expect(root.textContent).toContain('JOINED ON');
    expect(root.textContent).toContain('Not recorded');
    expect(store.users()).toEqual(records);
  });
  it('applies today, seven-day and thirty-day filters at IST boundaries and combines status, role and search', () => {
    const { page } = setup();
    page.page.set(3);
    page.setJoinedPeriod('today');
    expect(page.page()).toBe(1);
    expect(page.filteredUsers().map((user) => user.id)).toEqual(['new-today']);
    page.setJoinedPeriod('7');
    expect(page.filteredUsers().map((user) => user.id)).toEqual([
      'new-today',
      'seven-day-boundary',
    ]);
    page.setStatus('Approved');
    // Filtering away the old membership must not turn its existing owner into a new user.
    expect(page.filteredUsers().some((user) => user.id === 'new-membership')).toBe(false);
    page.setJoinedPeriod('30');
    expect(page.filteredUsers().map((user) => user.id)).toEqual([
      'new-today',
      'seven-day-boundary',
      'before-seven-days',
    ]);
    page.setSearch('new-today');
    page.setRole('Viewer');
    expect(page.filteredUsers().length).toBe(1);
    page.setRole('Admin');
    expect(page.filteredUsers().length).toBe(0);
  });
  it('sorts oldest-first, resets registration controls and updates when new snapshots arrive', () => {
    const { page, store } = setup();
    page.setJoinedOrder('oldest');
    expect(page.filteredUsers()[0].userId).toBe('existing-person');
    expect(page.filteredUsers().at(-1)!.id).toBe('unknown-date');
    page.setJoinedPeriod('today');
    page.reset();
    expect(page.joinedPeriod()).toBe('all');
    expect(page.joinedOrder()).toBe('newest');
    store.generatedAt.set('2026-12-10T00:30:00Z');
    expect(page.isNewUser(records[2])).toBe(false);
    store.users.set([...records, user('latest-person', 'latest-person', '2026-12-10T00:00:00Z')]);
    expect(page.filteredUsers()[0].id).toBe('latest-person');
  });
  it('exports only filtered users in the selected order with registration dates and an accurate phone header', () => {
    const { store, page } = setup();
    const exporting = vi.spyOn(store, 'exportCsv').mockImplementation(() => {});
    page.setJoinedPeriod('7');
    page.setJoinedOrder('oldest');
    page.export();
    const [filename, rows] = exporting.mock.calls[0];
    expect(filename).toBe('enerbuff-users.csv');
    expect(rows[0]).toContain('Phone');
    expect(rows[0]).toContain('Joined on (IST)');
    expect(rows.length).toBe(3);
    expect(rows[1][0]).toBe('seven-day-boundary');
    expect(rows[1][5]).toContain('27 Nov 2026');
    expect(rows[1][6]).toBe('Yes');
  });
});

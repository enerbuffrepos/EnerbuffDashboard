import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DrDashboard } from './dr-dashboard';
import { DashboardStore } from '../../core/dashboard-store';
import type { DrEventHistory } from '../../core/models/dashboard.models';
import { DrEvents } from '../dr-events/dr-events';
import { vi } from 'vitest';

const event = (id: string): DrEventHistory => ({
  id,
  title: 'Event ' + id,
  message: 'Reduce loads.',
  startsAt: '2099-12-01T12:30:00Z',
  endsAt: '2099-12-01T13:30:00Z',
  triggeredAt: '2026-11-30T12:30:00Z',
  timeZone: 'Asia/Kolkata',
  triggeredBy: 'admin',
  targetCount: 2,
  removedInvitations: 0,
  acceptedCount: 1,
  modifiedCount: 0,
  declinedCount: 0,
  pendingCount: 1,
  organizations: [],
});
describe('DR dashboard history integration', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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
    TestBed.inject(DashboardStore).staff.set({
      id: 'staff',
      email: 'staff@enerbuff.com',
      role: 'admin',
    });
    const fixture = TestBed.createComponent(DrDashboard);
    fixture.detectChanges();
    return {
      fixture,
      page: fixture.componentInstance,
      http: TestBed.inject(HttpTestingController),
    };
  }
  it('loads all pages atomically and deduplicates events before showing totals', async () => {
    const { fixture, page, http } = setup();
    http.expectOne('/dashboard/dr-events').flush({ events: [event('one')], nextCursor: 'older' });
    await Promise.resolve();
    await Promise.resolve();
    expect(page.events()).toBeNull();
    http
      .expectOne('/dashboard/dr-events?before=older')
      .flush({ events: [event('one'), event('two')], nextCursor: null });
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    await fixture.whenStable();
    expect(page.summary().events).toBe(2);
    expect(page.summary().accepted).toBe(2);
    expect(page.summary().targeted).toBe(4);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Organization participation',
    );
  });
  it('retains complete prior totals when a later refresh page fails', async () => {
    const { fixture, page, http } = setup();
    http.expectOne('/dashboard/dr-events').flush({ events: [event('one')], nextCursor: null });
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    await fixture.whenStable();
    const updated = page.updatedAt();
    const refreshing = page.refresh();
    http.expectOne('/dashboard/dr-events').flush({ events: [event('two')], nextCursor: 'older' });
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne('/dashboard/dr-events?before=older')
      .flush({ error: 'History unavailable' }, { status: 503, statusText: 'Unavailable' });
    await refreshing;
    expect(page.events()!.map((event) => event.id)).toEqual(['one']);
    expect(page.updatedAt()).toBe(updated);
    expect(page.error()).toContain('History unavailable');
  });
  it('leaves totals unavailable after an initial failure rather than displaying a false zero', async () => {
    const { fixture, page, http } = setup();
    http
      .expectOne('/dashboard/dr-events')
      .flush({ error: 'Sign in' }, { status: 401, statusText: 'Unauthorized' });
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    await fixture.whenStable();
    expect(page.events()).toBeNull();
    expect(TestBed.inject(DashboardStore).staff()).toBeNull();
  });
  it('opens the selected event in history even when it is on an older page', async () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        snapshot: { queryParamMap: convertToParamMap({ view: 'history', event: 'two' }) },
      },
    });
    const fixture = TestBed.createComponent(DrEvents);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/dashboard/dr-events').flush({ events: [event('one')], nextCursor: 'older' });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne('/dashboard/dr-events?before=older')
      .flush({ events: [event('two')], nextCursor: null });
    await vi.waitFor(() => expect(fixture.componentInstance.historyEvent()?.id).toBe('two'));
    await fixture.whenStable();
    expect(fixture.componentInstance.view()).toBe('history');
    expect(fixture.componentInstance.historyEvent()?.id).toBe('two');
  });
});

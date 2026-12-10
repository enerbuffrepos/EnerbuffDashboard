import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardStore } from '../../core/dashboard-store';
import type { Organization, DrEventHistory } from '../../core/models/dashboard.models';
import { DrEvents } from './dr-events';

describe('DR Events', () => {
  const organization = (
    index: number,
    status: Organization['status'] = 'Approved',
  ): Organization => ({
    id: `org-${index}`,
    name: `Organization ${index}`,
    consumer: `1000000000${index}`,
    initials: 'OR',
    city: index === 0 ? 'Pune' : 'Mumbai',
    industry: '',
    status,
    setup: 100,
    capacity: 50,
    commitment: null,
    joined: '',
    color: 'teal',
  });
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  async function setup() {
    const fixture = TestBed.createComponent(DrEvents);
    const store = TestBed.inject(DashboardStore);
    fixture.componentInstance.eventDate.set('2099-11-06');
    store.organizations.set([
      ...Array.from({ length: 12 }, (_, i) => organization(i)),
      organization(12, 'Pending'),
    ]);
    await fixture.whenStable();
    return {
      fixture,
      page: fixture.componentInstance,
      store,
      root: fixture.nativeElement as HTMLElement,
    };
  }
  const futureEvent: DrEventHistory = {
    id: 'event-1',
    revision: 2,
    title: 'Future peak event',
    message: 'Reduce flexible loads.',
    startsAt: '2099-11-06T12:30:00.000Z',
    endsAt: '2099-11-06T13:30:00.000Z',
    timeZone: 'Asia/Kolkata',
    triggeredAt: '2099-11-01T12:30:00.000Z',
    triggeredBy: 'staff',
    targetCount: 1,
    removedInvitations: 0,
    acceptedCount: 0,
    declinedCount: 0,
    pendingCount: 1,
    modifiedCount: 0,
    organizations: [
      {
        invitationId: 'invitation-1',
        organizationId: 'org-0',
        name: 'Organization 0',
        consumer: '10000000000',
        requestedReductionKw: 35,
        declaredFlexibleLoadKw: 50,
        status: 'pending',
        commitment: null,
        modified: false,
        responder: null,
        respondedAt: null,
        timeline: [],
      },
    ],
  };

  it('opens a future event from history and saves with its revision, retaining the draft after a conflict', async () => {
    const { page, root, fixture, store } = await setup();
    page.historyEvents.set([futureEvent]);
    page.view.set('history');
    await fixture.whenStable();
    Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Edit event')!
      .click();
    await fixture.whenStable();
    expect(page.eventDate()).toBe('2099-11-06');
    expect(page.startTime()).toBe('18:00');
    expect(page.title()).toBe(futureEvent.title);
    expect(page.selectedIds().has('org-0')).toBe(true);
    expect(root.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!.disabled).toBe(
      true,
    );
    page.toggle('org-1', true);
    expect(page.selectedIds().has('org-1')).toBe(false);
    page.title.set('Updated future event');
    const http = TestBed.inject(HttpTestingController);
    const saving = page.trigger();
    const request = http.expectOne('/dashboard/dr-events/event-1/edit');
    expect(request.request.body.expectedRevision).toBe(2);
    expect(request.request.body.title).toBe('Updated future event');
    const requestId = request.request.body.requestId;
    request.flush(
      { error: 'Refresh event history and edit again.' },
      { status: 409, statusText: 'Conflict' },
    );
    await saving;
    expect(page.editingEvent()?.id).toBe('event-1');
    expect(page.title()).toBe('Updated future event');
    expect(store.error()).toContain('Refresh');
    const refresh = vi.spyOn(page, 'loadHistory').mockResolvedValue();
    const retry = page.trigger();
    const second = http.expectOne('/dashboard/dr-events/event-1/edit');
    expect(second.request.body.requestId).toBe(requestId);
    second.flush({ eventId: 'event-1', organizationCount: 1, notificationCount: 2, revision: 3 });
    await retry;
    expect(page.editingEvent()).toBeNull();
    expect(page.view()).toBe('history');
    expect(refresh).toHaveBeenCalled();
    expect(page.success()).toContain('Event updated');
  });

  it('prevents editing started events and cancels an edit without a backend request', async () => {
    const { page } = await setup();
    const started = { ...futureEvent, startsAt: '2000-01-01T12:30:00.000Z' };
    expect(page.canEdit(started)).toBe(false);
    page.editEvent(started);
    expect(page.editingEvent()).toBeNull();
    page.editEvent(futureEvent);
    page.cancelEdit();
    expect(page.editingEvent()).toBeNull();
    expect(page.title()).toBe('');
    expect(page.selected().length).toBe(0);
    expect(page.view()).toBe('history');
    TestBed.inject(HttpTestingController).expectNone((request) => request.method === 'POST');
  });

  it('loads history, displays organization responses and filters modified and declined reductions', async () => {
    const { page, root, fixture } = await setup();
    const opening = page.showHistory();
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne('/dashboard/dr-events');
    expect(request.request.withCredentials).toBe(true);
    const response = (
      id: string,
      status: 'accepted' | 'declined' | 'pending',
      commitment: number | null,
      modified = false,
    ) => ({
      invitationId: id,
      organizationId: id,
      name: 'Organization ' + id,
      consumer: '100000000001',
      requestedReductionKw: 210,
      declaredFlexibleLoadKw: 300,
      status,
      commitment,
      modified,
      responder: status === 'pending' ? null : 'Energy admin',
      respondedAt: '2099-11-05T10:00:00Z',
      timeline:
        status === 'pending'
          ? []
          : [
              {
                id: 'change-' + id,
                status,
                commitment,
                actor: 'Energy admin',
                at: '2099-11-05T10:00:00Z',
              },
            ],
    });
    const event = {
      id: 'event-1',
      title: 'Evening peak',
      message: 'Review flexible loads',
      startsAt: '2099-11-06T12:30:00Z',
      endsAt: '2099-11-06T13:30:00Z',
      timeZone: 'Asia/Kolkata',
      triggeredAt: '2099-11-05T12:30:00Z',
      triggeredBy: 'staff.one',
      targetCount: 4,
      removedInvitations: 0,
      acceptedCount: 2,
      modifiedCount: 1,
      declinedCount: 1,
      pendingCount: 1,
      organizations: [
        response('one', 'accepted', 210),
        response('two', 'accepted', 180, true),
        response('three', 'declined', null),
        response('four', 'pending', null),
      ],
    };
    request.flush({ events: [event], nextCursor: 'older-cursor' });
    await opening;
    await fixture.whenStable();
    expect(root.textContent).toContain('Evening peak');
    expect(root.textContent).toContain('210 kW');
    expect(root.textContent).toContain('180 kW');
    expect(root.textContent).toContain('Declined');
    expect(root.textContent).toContain('Energy admin');
    expect(root.querySelector('details.response-timeline')).not.toBeNull();
    page.historyStatus.set('Modified');
    expect(page.historyOrganizations().map((o) => o.organizationId)).toEqual(['two']);
    page.historyStatus.set('Declined');
    expect(page.historyOrganizations().map((o) => o.organizationId)).toEqual(['three']);
    page.historyStatus.set('Accepted');
    expect(page.historyOrganizations().length).toBe(2);
    const more = page.loadHistory(page.historyCursor()!);
    http
      .expectOne('/dashboard/dr-events?before=older-cursor')
      .flush({ events: [{ ...event, id: 'event-2', title: 'Earlier event' }], nextCursor: null });
    await more;
    expect(page.historyEvents().length).toBe(2);
    expect(page.historyCursor()).toBeNull();
  });

  it('shows history errors and supports retry without inventing missing data', async () => {
    const { page, root, fixture } = await setup();
    const opening = page.showHistory();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne('/dashboard/dr-events')
      .flush({ error: 'Unable to load history' }, { status: 500, statusText: 'Server error' });
    await opening;
    await fixture.whenStable();
    expect(root.textContent).toContain('Unable to load history');
    const retry = page.loadHistory();
    http.expectOne('/dashboard/dr-events').flush({ events: [], nextCursor: null });
    await retry;
    await fixture.whenStable();
    expect(page.historyError()).toBe('');
    expect(root.textContent).toContain('No DR events have been triggered yet.');
  });

  it('selects filtered approved organizations across pages and preserves hidden selections', async () => {
    const { page } = await setup();
    page.toggleAll(true);
    expect(page.selected().length).toBe(12);
    expect(page.selectedIds().has('org-12')).toBe(false);
    page.query.set('Pune');
    expect(page.allSelected()).toBe(true);
    page.toggleAll(false);
    expect(page.selected().length).toBe(11);
    page.query.set('');
    expect(page.someSelected()).toBe(true);
    page.page.set(2);
    expect(page.rows().length).toBe(3);
    page.clearSelection();
    expect(page.selected().length).toBe(0);
  });

  it('posts the selected organizations from the form and clears selection only on success', async () => {
    const { fixture, page, root } = await setup();
    root.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!.click();
    for (const [selector, value] of [
      ['input[minlength]', 'Evening peak'],
      ['textarea', 'Reduce your flexible loads.'],
    ]) {
      const input = root.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await fixture.whenStable();
    const trigger = vi.spyOn(page, 'trigger');
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const http = TestBed.inject(HttpTestingController);
    const post = http.expectOne('/dashboard/dr-events');
    expect(post.request.withCredentials).toBe(true);
    expect(post.request.body).toMatchObject({
      organizationIds: ['org-0'],
      title: 'Evening peak',
      message: 'Reduce your flexible loads.',
      startsAt: '2099-11-06T12:30:00.000Z',
      endsAt: '2099-11-06T13:30:00.000Z',
      timeZone: 'Asia/Kolkata',
    });
    expect(page.store.mutating()).toBe(true);
    await page.trigger();
    http.expectNone('/dashboard/dr-events');
    post.flush({ eventId: 'event-1', organizationCount: 1, notificationCount: 3 });
    await trigger.mock.results[0].value;
    await fixture.whenStable();
    expect(page.selected().length).toBe(0);
    expect(root.textContent).toContain('3 in-app notifications created');
  });

  it('keeps the draft and request ID on failure so a retry cannot send twice', async () => {
    const { page, store } = await setup();
    page.toggle('org-0', true);
    page.title.set('Peak event');
    page.message.set('Reduce flexible load.');
    const http = TestBed.inject(HttpTestingController);
    const first = page.trigger();
    const post = http.expectOne('/dashboard/dr-events');
    const requestId = post.request.body.requestId;
    post.flush(
      { error: 'Notification service unavailable' },
      { status: 503, statusText: 'Unavailable' },
    );
    await first;
    expect(store.error()).toBe('Notification service unavailable');
    expect(page.selected().length).toBe(1);
    expect(page.title()).toBe('Peak event');
    expect(page.success()).toBe('');
    const retry = page.trigger();
    const second = http.expectOne('/dashboard/dr-events');
    expect(second.request.body.requestId).toBe(requestId);
    second.flush({ eventId: requestId, organizationCount: 1, notificationCount: 1 });
    await retry;
  });

  it('does not submit invalid time ranges or stale unapproved selections', async () => {
    const { page, store } = await setup();
    page.toggle('org-0', true);
    page.title.set('Peak event');
    page.message.set('Reduce flexible load.');
    page.startTime.set('18:30');
    await page.trigger();
    TestBed.inject(HttpTestingController).expectNone('/dashboard/dr-events');
    page.startTime.set('18:00');
    store.organizations.set([organization(0, 'Rejected')]);
    expect(page.selected().length).toBe(0);
    await page.trigger();
    TestBed.inject(HttpTestingController).expectNone('/dashboard/dr-events');
  });
  it('validates calendar dates, full hours, past starts, and formats the IST time range', async () => {
    const { page, store } = await setup();
    page.toggle('org-0', true);
    page.title.set('Peak event');
    page.message.set('Reduce flexible load.');
    expect(page.scheduleLabel()).toContain('6:00 PM');
    expect(page.scheduleLabel()).toContain('7:00 PM IST');
    page.eventDate.set('2099-02-30');
    expect(page.schedule()).toBeNull();
    page.eventDate.set('2099-11-06');
    page.startTime.set('18:15');
    expect(page.schedule()).toBeNull();
    page.startTime.set('18:00');
    page.eventDate.set('2000-01-01');
    await page.trigger();
    expect(store.error()).toContain('future');
    TestBed.inject(HttpTestingController).expectNone('/dashboard/dr-events');
  });
  it('always calculates a 60-minute event, including noon and midnight', async () => {
    const { page, root, fixture } = await setup();
    expect(page.hours.length).toBe(24);
    page.startTime.set('11:00');
    expect(page.endTimeLabel()).toBe('12:00 PM');
    page.startTime.set('23:00');
    expect(page.endTimeLabel()).toBe('12:00 AM (next day)');
    expect(page.schedule()!.endsAt).toBe('2099-11-06T18:30:00.000Z');
    expect(Date.parse(page.schedule()!.endsAt) - Date.parse(page.schedule()!.startsAt)).toBe(
      3600000,
    );
    expect(page.scheduleLabel()).toContain('ends next day');
    await fixture.whenStable();
    expect(root.querySelector('input[type="time"]')).toBeNull();
    expect(root.querySelector<HTMLInputElement>('input[type="number"]')!.readOnly).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[type="number"]')!.value).toBe('60');
  });
});

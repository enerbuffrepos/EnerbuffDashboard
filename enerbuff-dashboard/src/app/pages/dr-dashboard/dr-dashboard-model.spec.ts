import type { DrEventHistory } from '../../core/models/dashboard.models';
import { filterDrEvents, summarizeDrEvents } from './dr-dashboard-model';

const sampleDrEvent = (id: string, overrides: Partial<DrEventHistory> = {}): DrEventHistory => ({
  id,
  title: 'Peak reduction ' + id,
  message: 'Reduce flexible load.',
  startsAt: '2026-12-01T12:30:00Z',
  endsAt: '2026-12-01T13:30:00Z',
  timeZone: 'Asia/Kolkata',
  triggeredAt: '2026-11-30T12:30:00Z',
  triggeredBy: 'staff',
  targetCount: 4,
  removedInvitations: 0,
  acceptedCount: 2,
  declinedCount: 1,
  pendingCount: 1,
  modifiedCount: 1,
  organizations: [
    {
      invitationId: 'invitation-' + id,
      organizationId: 'org-1',
      name: 'Factory',
      consumer: '123456789012',
      requestedReductionKw: 50,
      declaredFlexibleLoadKw: 80,
      status: 'accepted',
      commitment: 40,
      modified: true,
      responder: 'Member',
      respondedAt: '2026-11-30T13:00:00Z',
      timeline: [],
    },
  ],
  ...overrides,
});

describe('DR dashboard totals', () => {
  const now = Date.parse('2026-12-01T13:00:00Z');
  it('counts organization responses independently of events and includes modified acceptances once', () => {
    const events = [
      sampleDrEvent('a'),
      sampleDrEvent('b', { startsAt: '2026-12-02T12:30:00Z', endsAt: '2026-12-02T13:30:00Z' }),
    ];
    const result = summarizeDrEvents(events, now);
    expect(result.events).toBe(2);
    expect(result.accepted).toBe(4);
    expect(result.declined).toBe(2);
    expect(result.pending).toBe(2);
    expect(result.modified).toBe(2);
    expect(result.responseRate).toBe(75);
    expect(result.acceptanceRate).toBeCloseTo(66.6667, 3);
    expect(result.active).toBe(1);
    expect(result.upcoming).toBe(1);
  });
  it('excludes removed invitations from response rates and uses schedule boundaries', () => {
    const result = summarizeDrEvents(
      [sampleDrEvent('a', { targetCount: 5, removedInvitations: 1 })],
      Date.parse('2026-12-01T13:30:00Z'),
    );
    expect(result.targeted).toBe(5);
    expect(result.invitations).toBe(4);
    expect(result.removed).toBe(1);
    expect(result.responseRate).toBe(75);
    expect(result.completed).toBe(1);
    expect(result.active).toBe(0);
  });
  it('filters on creation date using inclusive IST days rather than UTC days', () => {
    const events = [
      sampleDrEvent('before', { triggeredAt: '2026-11-24T18:29:59Z' }),
      sampleDrEvent('boundary', { triggeredAt: '2026-11-24T18:30:00Z' }),
      sampleDrEvent('future', { triggeredAt: '2026-12-02T00:00:00Z' }),
    ];
    expect(filterDrEvents(events, '7', now).map((event) => event.id)).toEqual(['boundary']);
    expect(filterDrEvents(events, 'all', now).length).toBe(3);
  });
  it('returns finite zero rates for an empty history', () => {
    const result = summarizeDrEvents([], now);
    expect(result.events).toBe(0);
    expect(result.responseRate).toBe(0);
    expect(result.acceptanceRate).toBe(0);
  });
});

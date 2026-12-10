import type { DrEventHistory } from '../../core/models/dashboard.models';

export type DrPeriod = 'all' | '7' | '30' | '90';
export const istDate = (value: string | number) =>
  new Date(new Date(value).getTime() + 330 * 60000).toISOString().slice(0, 10);

export function filterDrEvents(events: DrEventHistory[], period: DrPeriod, now: number) {
  if (period === 'all') return events;
  const today = istDate(now);
  const firstDay = new Date(`${today}T00:00:00+05:30`).getTime() - (Number(period) - 1) * 86400000;
  return events.filter(
    (event) => Date.parse(event.triggeredAt) >= firstDay && Date.parse(event.triggeredAt) <= now,
  );
}

export function summarizeDrEvents(events: DrEventHistory[], now: number) {
  const sum = (
    key:
      | 'targetCount'
      | 'acceptedCount'
      | 'declinedCount'
      | 'pendingCount'
      | 'modifiedCount'
      | 'removedInvitations',
  ) => events.reduce((total, event) => total + event[key], 0);
  const accepted = sum('acceptedCount');
  const declined = sum('declinedCount');
  const pending = sum('pendingCount');
  const invitations = accepted + declined + pending;
  return {
    events: events.length,
    targeted: sum('targetCount'),
    accepted,
    declined,
    pending,
    modified: sum('modifiedCount'),
    removed: sum('removedInvitations'),
    invitations,
    responseRate: invitations ? ((accepted + declined) / invitations) * 100 : 0,
    acceptanceRate: accepted + declined ? (accepted / (accepted + declined)) * 100 : 0,
    upcoming: events.filter((event) => Date.parse(event.startsAt) > now).length,
    active: events.filter(
      (event) => Date.parse(event.startsAt) <= now && Date.parse(event.endsAt) > now,
    ).length,
    completed: events.filter((event) => Date.parse(event.endsAt) <= now).length,
  };
}

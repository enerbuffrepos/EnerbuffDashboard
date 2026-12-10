import type { User } from '../../core/models/dashboard.models';

export type JoinedPeriod = 'all' | 'today' | '7' | '30';
export type JoinedOrder = 'newest' | 'oldest';

// Snapshot rows represent memberships. Group the full list before applying any UI filter.
export function firstRegistrations(users: User[]): Map<string, number> {
  const registrations = new Map<string, number>();
  for (const user of users) {
    const joined = Date.parse(user.joined);
    if (!Number.isFinite(joined)) continue;
    registrations.set(user.userId, Math.min(registrations.get(user.userId) ?? joined, joined));
  }
  return registrations;
}

export function joinedWithinDays(joined: number | null, days: number, now: number): boolean {
  if (joined === null || !Number.isFinite(joined) || joined > now) return false;
  const istOffset = 330 * 60000;
  const day = 86400000;
  const todayStart = Math.floor((now + istOffset) / day) * day - istOffset;
  return joined >= todayStart - (days - 1) * day;
}

export function compareRegistrations(
  a: User,
  b: User,
  registrations: Map<string, number>,
  order: JoinedOrder,
): number {
  const aJoined = registrations.get(a.userId);
  const bJoined = registrations.get(b.userId);
  // Unknown dates always follow recorded dates, regardless of sort direction.
  if (aJoined === undefined && bJoined !== undefined) return 1;
  if (bJoined === undefined && aJoined !== undefined) return -1;
  return (
    ((aJoined ?? 0) - (bJoined ?? 0)) * (order === 'newest' ? -1 : 1) ||
    a.userId.localeCompare(b.userId) ||
    a.id.localeCompare(b.id)
  );
}

import type { User } from '../../core/models/dashboard.models';
import { compareRegistrations, firstRegistrations, joinedWithinDays } from './user-registration';

describe('User registration dates', () => {
  const row = (id: string, userId: string, joined: string) => ({ id, userId, joined }) as User;
  it('uses the earliest valid membership per person even when newer memberships arrive first', () => {
    const rows = [
      row('new', 'person', '2026-12-03T00:00:00Z'),
      row('old', 'person', '2026-10-01T00:00:00Z'),
      row('invalid', 'person', ''),
      row('missing', 'missing', 'invalid'),
    ];
    const dates = firstRegistrations(rows);
    expect(dates.get('person')).toBe(Date.parse('2026-10-01T00:00:00Z'));
    expect(dates.has('missing')).toBe(false);
  });
  it('uses inclusive IST calendar days and excludes future and missing dates', () => {
    const now = Date.parse('2026-12-02T18:35:00Z'); // 00:05 on 3 December IST.
    expect(joinedWithinDays(Date.parse('2026-12-02T18:30:00Z'), 1, now)).toBe(true);
    expect(joinedWithinDays(Date.parse('2026-12-02T18:29:59Z'), 1, now)).toBe(false);
    expect(joinedWithinDays(Date.parse('2026-11-26T18:30:00Z'), 7, now)).toBe(true);
    expect(joinedWithinDays(Date.parse('2026-11-26T18:29:59Z'), 7, now)).toBe(false);
    expect(joinedWithinDays(now + 1, 7, now)).toBe(false);
    expect(joinedWithinDays(null, 7, now)).toBe(false);
    expect(joinedWithinDays(NaN, 7, now)).toBe(false);
  });
  it('orders users deterministically and keeps unknown dates last in both directions', () => {
    const rows = [
      row('missing', 'missing', ''),
      row('new', 'new', '2026-12-01T00:00:00Z'),
      row('old', 'old', '2026-10-01T00:00:00Z'),
    ];
    const dates = firstRegistrations(rows);
    expect(
      [...rows].sort((a, b) => compareRegistrations(a, b, dates, 'newest')).map((user) => user.id),
    ).toEqual(['new', 'old', 'missing']);
    expect(
      [...rows].sort((a, b) => compareRegistrations(a, b, dates, 'oldest')).map((user) => user.id),
    ).toEqual(['old', 'new', 'missing']);
  });
});

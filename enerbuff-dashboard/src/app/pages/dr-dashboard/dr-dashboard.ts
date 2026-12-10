import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DashboardStore } from '../../core/dashboard-store';
import type { DrEventHistory } from '../../core/models/dashboard.models';
import { Icon } from '../../shared/icon';
import { DrPeriod, filterDrEvents, istDate, summarizeDrEvents } from './dr-dashboard-model';

@Component({
  selector: 'eb-dr-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, Icon],
  templateUrl: './dr-dashboard.html',
  styleUrl: './dr-dashboard.scss',
})
export class DrDashboard {
  readonly store = inject(DashboardStore);
  readonly events = signal<DrEventHistory[] | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly updatedAt = signal<string | null>(null);
  readonly period = signal<DrPeriod>('all');
  readonly now = signal(Date.now());
  private destroyed = false;
  readonly filtered = computed(() =>
    filterDrEvents(this.events() ?? [], this.period(), this.now()),
  );
  readonly summary = computed(() => summarizeDrEvents(this.filtered(), this.now()));
  readonly recent = computed(() =>
    [...this.filtered()]
      .sort((a, b) => Date.parse(b.triggeredAt) - Date.parse(a.triggeredAt))
      .slice(0, 8),
  );
  readonly responses = computed(() => {
    const summary = this.summary();
    return [
      { label: 'Accepted', count: summary.accepted, color: 'accepted' },
      { label: 'Declined', count: summary.declined, color: 'declined' },
      { label: 'Pending', count: summary.pending, color: 'pending' },
    ].map((response) => ({
      ...response,
      percent: summary.invitations ? (response.count / summary.invitations) * 100 : 0,
    }));
  });
  readonly trend = computed(() => {
    const today = new Date(`${istDate(this.now())}T00:00:00+05:30`).getTime();
    const counts = new Map<string, number>();
    for (const event of this.filtered()) {
      const day = istDate(event.triggeredAt);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return Array.from({ length: 7 }, (_, index) => {
      const day = istDate(today - (6 - index) * 86400000);
      return { day, count: counts.get(day) ?? 0 };
    });
  });
  readonly trendMaximum = computed(() => Math.max(1, ...this.trend().map((day) => day.count)));

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    effect(() => {
      this.store.generatedAt();
      untracked(() => {
        void this.refresh();
      });
    });
  }
  setPeriod(value: string) {
    if (['all', '7', '30', '90'].includes(value)) this.period.set(value as DrPeriod);
  }
  async refresh() {
    if (this.loading() || this.destroyed) return;
    this.loading.set(true);
    this.error.set('');
    const staffId = this.store.staff()?.id;
    try {
      // The existing API returns ten events per page. Publish totals only after every page succeeds.
      const events = new Map<string, DrEventHistory>();
      const cursors = new Set<string>();
      let before: string | undefined;
      do {
        const result = await this.store.loadDrEventHistory(before);
        if (!result || this.destroyed || staffId !== this.store.staff()?.id) return;
        for (const event of result.events) if (!events.has(event.id)) events.set(event.id, event);
        before = result.nextCursor ?? undefined;
        if (before && cursors.has(before))
          throw new Error('Event history pagination could not be completed. Please refresh.');
        if (before) cursors.add(before);
      } while (before);
      this.events.set([...events.values()]);
      this.now.set(Date.now());
      this.updatedAt.set(new Date().toISOString());
    } catch (error) {
      if (!this.destroyed)
        this.error.set(error instanceof Error ? error.message : 'Unable to load DR dashboard.');
    } finally {
      if (!this.destroyed) this.loading.set(false);
    }
  }
  eventStatus(event: DrEventHistory) {
    if (Date.parse(event.startsAt) > this.now()) return 'Upcoming';
    return Date.parse(event.endsAt) > this.now() ? 'Active' : 'Completed';
  }
  export() {
    this.store.exportCsv('enerbuff-dr-events.csv', [
      [
        'Event reference',
        'Title',
        'Triggered at (UTC)',
        'Starts at (UTC)',
        'Ends at (UTC)',
        'Status',
        'Targeted organizations',
        'Accepted',
        'Declined',
        'Pending',
        'Modified acceptances',
        'Removed invitations',
      ],
      ...this.filtered().map((event) => [
        event.id,
        event.title,
        event.triggeredAt,
        event.startsAt,
        event.endsAt,
        this.eventStatus(event),
        event.targetCount,
        event.acceptedCount,
        event.declinedCount,
        event.pendingCount,
        event.modifiedCount,
        event.removedInvitations,
      ]),
    ]);
  }
}

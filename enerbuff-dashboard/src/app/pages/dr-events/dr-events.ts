import { Component, computed, inject, signal } from '@angular/core';
import { DashboardStore } from '../../core/dashboard-store';
import type { DrEventInput, DrEventHistory } from '../../core/models/dashboard.models';
import { Icon } from '../../shared/icon';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'eb-dr-events',
  imports: [Icon],
  templateUrl: './dr-events.html',
  styleUrl: './dr-events.scss',
})
export class DrEvents {
  readonly store = inject(DashboardStore);
  private readonly route = inject(ActivatedRoute, { optional: true });
  async ngOnInit() {
    const params = this.route?.snapshot.queryParamMap;
    if (params?.get('view') !== 'history') return;
    await this.showHistory();
    const eventId = params.get('event');
    const cursors = new Set<string>();
    while (
      eventId &&
      !this.historyError() &&
      !this.historyEvents().some((event) => event.id === eventId)
    ) {
      const cursor = this.historyCursor();
      if (!cursor || cursors.has(cursor)) break;
      cursors.add(cursor);
      await this.loadHistory(cursor);
    }
    if (eventId) {
      if (this.historyEvents().some((event) => event.id === eventId))
        this.selectHistoryEvent(eventId);
      else if (!this.historyError())
        this.historyError.set('The requested event is no longer available.');
    }
  }
  readonly view = signal<'trigger' | 'history'>('trigger');
  readonly editingEvent = signal<DrEventHistory | null>(null);
  canEdit(event: DrEventHistory) {
    return Date.parse(event.startsAt) > Date.now() && !event.removedInvitations;
  }
  editEvent(event: DrEventHistory) {
    if (this.store.mutating() || !this.canEdit(event)) return;
    this.editingEvent.set(event);
    this.title.set(event.title);
    this.message.set(event.message);
    const local = new Date(Date.parse(event.startsAt) + 330 * 60000).toISOString();
    this.eventDate.set(local.slice(0, 10));
    this.startTime.set(local.slice(11, 16));
    this.selectedIds.set(new Set(event.organizations.map((org) => org.organizationId)));
    this.query.set('');
    this.status.set('All');
    this.page.set(1);
    this.store.error.set('');
    this.success.set('');
    this.attempt = undefined;
    this.view.set('trigger');
  }
  cancelEdit() {
    if (this.store.mutating()) return;
    this.editingEvent.set(null);
    this.selectedIds.set(new Set());
    this.title.set('');
    this.message.set('');
    this.eventDate.set('');
    this.attempt = undefined;
    this.store.error.set('');
    this.view.set('history');
  }
  readonly historyEvents = signal<DrEventHistory[]>([]);
  readonly historyCursor = signal<string | null>(null);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly historySelected = signal<string | null>(null);
  readonly historyQuery = signal('');
  readonly historyStatus = signal('All');
  readonly historyOrgPage = signal(1);
  readonly historyEvent = computed(
    () =>
      this.historyEvents().find((event) => event.id === this.historySelected()) ??
      this.historyEvents()[0],
  );
  readonly historyOrganizations = computed(() => {
    const query = this.historyQuery().trim().toLowerCase();
    return (this.historyEvent()?.organizations ?? []).filter((org) => {
      const status = this.historyStatus();
      return (
        (org.name + ' ' + org.consumer).toLowerCase().includes(query) &&
        (status === 'All' ||
          (status === 'Modified' ? org.modified : org.status === status.toLowerCase()))
      );
    });
  });
  readonly historyOrgPages = computed(() =>
    Math.max(1, Math.ceil(this.historyOrganizations().length / 20)),
  );
  readonly historyCurrentPage = computed(() =>
    Math.min(this.historyOrgPage(), this.historyOrgPages()),
  );
  readonly historyOrgRows = computed(() =>
    this.historyOrganizations().slice(
      (this.historyCurrentPage() - 1) * 20,
      this.historyCurrentPage() * 20,
    ),
  );
  async showHistory() {
    this.view.set('history');
    await this.loadHistory();
  }
  async loadHistory(before?: string) {
    if (this.historyLoading()) return;
    this.historyLoading.set(true);
    this.historyError.set('');
    try {
      const result = await this.store.loadDrEventHistory(before);
      if (!result) return;
      this.historyEvents.update((previous) =>
        before
          ? [
              ...previous,
              ...result.events.filter(
                (event) => !previous.some((existing) => existing.id === event.id),
              ),
            ]
          : result.events,
      );
      this.historyCursor.set(result.nextCursor);
    } catch (error) {
      this.historyError.set(
        error instanceof Error ? error.message : 'Unable to load event history.',
      );
    } finally {
      this.historyLoading.set(false);
    }
  }
  selectHistoryEvent(id: string) {
    this.historySelected.set(id);
    this.historyQuery.set('');
    this.historyStatus.set('All');
    this.historyOrgPage.set(1);
  }
  historyDate(value: string) {
    return (
      new Date(value).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }) + ' IST'
    );
  }
  readonly query = signal('');
  readonly status = signal('All');
  readonly page = signal(1);
  readonly selectedIds = signal(new Set<string>());
  readonly title = signal('');
  readonly message = signal('');
  readonly eventDate = signal('');
  readonly startTime = signal('18:00');
  readonly durationMinutes = 60;
  readonly hours = Array.from({ length: 24 }, (_, hour) => ({
    value: `${String(hour).padStart(2, '0')}:00`,
    label: `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`,
  }));
  readonly endTimeLabel = computed(() => {
    const hour = Number(this.startTime().slice(0, 2));
    const end = this.hours[(hour + 1) % 24];
    return end ? `${end.label}${hour === 23 ? ' (next day)' : ''}` : '';
  });
  readonly schedule = computed(() => {
    const date = this.eventDate();
    const start = this.startTime();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):00$/.test(start)) return null;
    const day = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
    const startsAt = new Date(`${date}T${start}:00+05:30`);
    const endsAt = new Date(startsAt.getTime() + this.durationMinutes * 60000);
    return {
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      timeZone: 'Asia/Kolkata' as const,
    };
  });
  readonly scheduleLabel = computed(() => {
    const schedule = this.schedule();
    if (!schedule) return 'Choose an event date and time';
    const date = new Date(schedule.startsAt).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const time = (value: string) =>
      new Date(value)
        .toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
        .toUpperCase();
    return `${date} · ${time(schedule.startsAt)} – ${time(schedule.endsAt)} IST${this.startTime() === '23:00' ? ' (ends next day)' : ''}`;
  });
  get minDate() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
  readonly success = signal('');
  private attempt?: { signature: string; requestId: string };
  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.store
      .organizations()
      .filter(
        (o) =>
          `${o.name} ${o.consumer} ${o.city}`.toLowerCase().includes(query) &&
          (this.status() === 'All' || o.status === this.status()),
      );
  });
  readonly selected = computed(() =>
    this.store
      .organizations()
      .filter((o) => this.selectedIds().has(o.id) && o.status === 'Approved'),
  );
  readonly capacity = computed(() => this.selected().reduce((sum, o) => sum + o.capacity, 0));
  readonly selectable = computed(() => this.filtered().filter((o) => o.status === 'Approved'));
  readonly allSelected = computed(
    () =>
      this.selectable().length > 0 && this.selectable().every((o) => this.selectedIds().has(o.id)),
  );
  readonly someSelected = computed(
    () => !this.allSelected() && this.selectable().some((o) => this.selectedIds().has(o.id)),
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly currentPage = computed(() => Math.min(this.page(), this.pages()));
  readonly rows = computed(() =>
    this.filtered().slice((this.currentPage() - 1) * 10, this.currentPage() * 10),
  );
  readonly valid = computed(
    () =>
      this.selected().length > 0 &&
      this.title().trim().length >= 3 &&
      this.title().trim().length <= 120 &&
      this.message().trim().length >= 3 &&
      this.message().trim().length <= 1000 &&
      this.schedule() !== null,
  );

  toggle(id: string, checked: boolean) {
    if (this.store.mutating() || this.editingEvent()) return;
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  clearSelection() {
    if (!this.store.mutating() && !this.editingEvent()) this.selectedIds.set(new Set());
  }
  toggleAll(checked: boolean) {
    if (this.store.mutating() || this.editingEvent()) return;
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      for (const org of this.selectable()) {
        if (checked) next.add(org.id);
        else next.delete(org.id);
      }
      return next;
    });
  }
  async trigger() {
    if (!this.valid() || this.store.mutating()) return;
    this.success.set('');
    const schedule = this.schedule()!;
    const details = {
      organizationIds: this.selected()
        .map((o) => o.id)
        .sort(),
      title: this.title().trim(),
      message: this.message().trim(),
      ...schedule,
    };
    const editing = this.editingEvent();
    const signature = JSON.stringify({ ...details, editing: editing?.id });
    if (Date.parse(schedule.startsAt) <= Date.now() && this.attempt?.signature !== signature) {
      this.store.error.set('Choose an event start date and time in the future (IST).');
      return;
    }
    if (this.attempt?.signature !== signature)
      this.attempt = { signature, requestId: crypto.randomUUID() };
    const input: DrEventInput = { ...details, requestId: this.attempt!.requestId };
    const result = await this.store.triggerDrEvent(
      input,
      editing ? { id: editing.id, revision: editing.revision ?? 1 } : undefined,
    );
    if (result) {
      this.success.set(
        `Event ${editing ? 'updated' : 'triggered'} for ${result.organizationCount} organizations. ${result.notificationCount} in-app notifications created.`,
      );
      this.selectedIds.set(new Set());
      this.title.set('');
      this.message.set('');
      this.attempt = undefined;
      if (editing) {
        this.editingEvent.set(null);
        this.view.set('history');
        const loadedPages = Math.max(1, Math.ceil(this.historyEvents().length / 10));
        await this.loadHistory();
        // Keep an edited event selected even when it came from an older history page.
        for (
          let page = 1;
          page < loadedPages &&
          this.historyCursor() &&
          !this.historyEvents().some((event) => event.id === editing.id);
          page++
        ) {
          await this.loadHistory(this.historyCursor()!);
        }
        this.historySelected.set(editing.id);
      }
    }
  }
}

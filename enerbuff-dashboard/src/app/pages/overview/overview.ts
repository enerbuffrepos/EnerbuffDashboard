import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DashboardStore } from '../../core/dashboard-store';
import { Icon } from '../../shared/icon';
@Component({
  selector: 'eb-overview',
  imports: [Icon, RouterLink, DatePipe],
  templateUrl: './overview.html',
})
export class Overview {
  readonly store = inject(DashboardStore);
  readonly period = signal('7');
  readonly series = signal('both');
  readonly buckets = computed(() => {
    const days = this.store.series().slice(-Number(this.period()));
    const size = Math.max(1, Math.ceil(days.length / 7));
    const result: { label: string; registrations: number; logins: number }[] = [];
    for (let start = 0; start < days.length; start += size) {
      const bucket = days.slice(start, start + size);
      result.push({
        label: new Date(bucket.at(-1)!.date + 'T00:00:00+05:30').toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
        }),
        registrations: bucket.reduce((sum, d) => sum + Number(d.registrations), 0),
        logins: bucket.reduce((sum, d) => sum + Number(d.logins), 0),
      });
    }
    return result;
  });
  readonly registrations = computed(() => this.buckets().map((d) => d.registrations));
  readonly logins = computed(() => this.buckets().map((d) => d.logins));
  readonly labels = computed(() => this.buckets().map((d) => d.label));
  readonly maximum = computed(() =>
    Math.max(4, Math.ceil(Math.max(0, ...this.registrations(), ...this.logins()) / 4) * 4),
  );
  readonly tickValues = computed(() => [1, 0.75, 0.5, 0.25, 0].map((f) => this.maximum() * f));
  readonly approved = computed(
    () => this.store.organizations().filter((o) => o.status === 'Approved').length,
  );
  readonly completed = computed(
    () => this.store.organizations().filter((o) => o.setup === 100).length,
  );
  readonly inProgress = computed(() => this.approved() - this.completed());
  readonly completion = computed(() =>
    this.store.organizations().length
      ? Math.round((this.completed() / this.store.organizations().length) * 100)
      : 0,
  );
  readonly recent = computed(() =>
    [...this.store.users()]
      .sort((a, b) => b.joined.localeCompare(a.joined) || b.id.localeCompare(a.id))
      .slice(0, 4),
  );
  sum(values: number[]) {
    return values.reduce((a, b) => a + b, 0);
  }
  x(index: number) {
    return 62 + (index * 504) / Math.max(1, this.labels().length - 1);
  }
  points(values: number[]) {
    return values.map((v, i) => `${this.x(i)},${208 - (v / this.maximum()) * 176}`).join(' ');
  }
  area(values: number[]) {
    return `62,208 ${this.points(values)} 566,208`;
  }
  export() {
    this.store.exportCsv('enerbuff-overview.csv', [
      ['Metric', 'Value'],
      ['Organizations', this.store.organizations().length],
      ['Unique registered users', this.store.summary().uniqueUsers],
      ['Memberships', this.store.summary().memberships],
      ['Pending approvals', this.store.pending().length],
      ['Flexible capacity (kW)', this.store.capacity()],
    ]);
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { AdminTitleReport, AdminTitleReports } from '../../../core/services/admin-title-reports';

type TypeFilter = 'all' | 'problem' | 'request';
type StatusFilter = 'all' | 'open' | 'resolved' | 'rejected';

@Component({
  imports: [],
  selector: 'app-admin-reports',
  styleUrl: './reports.scss',
  templateUrl: './reports.html',
})
export class Reports {
  private readonly reportsService = inject(AdminTitleReports);

  readonly items = signal<AdminTitleReport[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly updatingId = signal<number | null>(null);

  readonly typeFilter = signal<TypeFilter>('all');
  readonly statusFilter = signal<StatusFilter>('open');

  readonly filteredItems = computed(() => {
    const type = this.typeFilter();
    const status = this.statusFilter();

    return this.items().filter(
      (item) => (type === 'all' || item.type === type) && (status === 'all' || item.status === status),
    );
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.reportsService.list().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.items.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load reports.");
      },
    });
  }

  setStatus(report: AdminTitleReport, status: 'open' | 'resolved' | 'rejected') {
    if (this.updatingId() !== null) return;

    this.updatingId.set(report.id);
    this.reportsService.setStatus(report.id, status).subscribe({
      next: (updated) => {
        this.updatingId.set(null);
        this.items.update((items) => items.map((item) => (item.id === updated.id ? updated : item)));
      },
      error: () => {
        this.updatingId.set(null);
        this.error.set("Couldn't update that report - try again.");
      },
    });
  }
}

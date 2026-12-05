import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminFilterProvider, AdminFilterProviders } from '../../../core/services/admin-filter-providers';

type SortField = 'order' | 'name' | 'active';
type SortDir = 'asc' | 'desc';

@Component({
  imports: [FormsModule],
  selector: 'app-admin-providers',
  styleUrl: './providers.scss',
  templateUrl: './providers.html',
})
export class Providers {
  private readonly providers = inject(AdminFilterProviders);

  readonly items = signal<AdminFilterProvider[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly newName = signal('');
  readonly saving = signal(false);

  // "Order" is the real, persisted display_order sequence - the only view
  // the ↑/↓ reorder buttons make sense in, since they swap adjacent
  // display_order values. Sorting by Name/Active is a display-only lens;
  // the buttons are disabled there to avoid reordering the wrong pair.
  readonly sortField = signal<SortField>('order');
  readonly sortDir = signal<SortDir>('asc');
  readonly sortedItems = computed(() => {
    const field = this.sortField();
    if (field === 'order') return this.items();

    const dir = this.sortDir();
    const sorted = [...this.items()].sort((a, b) => {
      if (field === 'name') {
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      return Number(b.use_provider) - Number(a.use_provider);
    });
    return dir === 'asc' ? sorted : sorted.reverse();
  });

  constructor() {
    this.load();
  }

  toggleSort(field: SortField) {
    if (field === 'order') {
      this.sortField.set('order');
      return;
    }
    if (this.sortField() === field) {
      this.sortDir.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortField.set(field);
      this.sortDir.set('asc');
    }
  }

  load() {
    this.loading.set(true);
    this.providers.list().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.items.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load providers.");
      },
    });
  }

  domainsText(provider: AdminFilterProvider): string {
    return (provider.domains ?? []).join(', ');
  }

  saveDomains(provider: AdminFilterProvider, value: string) {
    const domains = value
      .split(',')
      .map((domain) => domain.trim())
      .filter((domain) => domain.length > 0);

    const previous = provider.domains;
    this.items.update((items) => items.map((p) => (p.id === provider.id ? { ...p, domains } : p)));

    this.providers.update(provider.id, { domains }).subscribe({
      error: () => {
        this.items.update((items) => items.map((p) => (p.id === provider.id ? { ...p, domains: previous } : p)));
        this.error.set("Couldn't save those domains - try again.");
      },
    });
  }

  toggle(provider: AdminFilterProvider) {
    const use_provider = !provider.use_provider;
    this.items.update((items) => items.map((p) => (p.id === provider.id ? { ...p, use_provider } : p)));
    this.providers.update(provider.id, { use_provider }).subscribe({
      error: () => {
        this.items.update((items) => items.map((p) => (p.id === provider.id ? { ...p, use_provider: !use_provider } : p)));
        this.error.set("Couldn't update that - try again.");
      },
    });
  }

  moveUp(index: number) {
    if (index === 0) return;
    this.swap(index, index - 1);
  }

  moveDown(index: number) {
    if (index === this.items().length - 1) return;
    this.swap(index, index + 1);
  }

  addProvider() {
    const name = this.newName().trim();
    if (!name || this.saving()) return;

    this.saving.set(true);
    this.providers.create(name).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.newName.set('');
        this.items.update((items) => [...items, created]);
      },
      error: () => {
        this.saving.set(false);
        this.error.set("Couldn't add that provider - name may already exist.");
      },
    });
  }

  remove(provider: AdminFilterProvider) {
    if (!confirm(`Delete "${provider.name}"? This can't be undone.`)) return;

    this.providers.delete(provider.id).subscribe({
      next: () => this.items.update((items) => items.filter((p) => p.id !== provider.id)),
      error: () => this.error.set("Couldn't delete that - try again."),
    });
  }

  private swap(a: number, b: number) {
    const items = this.items();
    const providerA = items[a];
    const providerB = items[b];

    // Positions swap, and each provider takes over the other's
    // display_order - not just a straight object swap, since display_order
    // (not array position) is what the server persists and re-sorts by.
    const reordered = [...items];
    reordered[a] = { ...providerB, display_order: providerA.display_order };
    reordered[b] = { ...providerA, display_order: providerB.display_order };
    this.items.set(reordered);

    this.providers.update(providerA.id, { display_order: providerB.display_order }).subscribe();
    this.providers.update(providerB.id, { display_order: providerA.display_order }).subscribe({
      error: () => {
        this.error.set("Couldn't reorder - refreshing.");
        this.load();
      },
    });
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import {
  AdminTitleLink,
  AdminTitleLinks,
  AdminTitleSearchResult,
} from '../../../core/services/admin-title-links';
import { FilterProviders } from '../../../core/services/filter-providers';

type SortField = 'name' | 'provider' | 'url';
type SortDir = 'asc' | 'desc';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-admin-title-links',
  styleUrl: './title-links.scss',
  templateUrl: './title-links.html',
})
export class TitleLinks {
  private readonly titleLinks = inject(AdminTitleLinks);
  private readonly filterProviders = inject(FilterProviders);

  readonly items = signal<AdminTitleLink[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);

  // Only providers currently shown as a watchlist filter option are valid
  // choices here - title_links' provider names have to match filter_providers'
  // exactly for Title::matchedProviders() to ever match them up.
  readonly providerOptions = signal<string[]>([]);

  readonly sortField = signal<SortField>('name');
  readonly sortDir = signal<SortDir>('asc');
  readonly sortedItems = computed(() => {
    const field = this.sortField();
    const dir = this.sortDir();
    const sorted = [...this.items()].sort((a, b) => {
      const valueA = (field === 'name' ? a.name : a[field]) ?? '';
      const valueB = (field === 'name' ? b.name : b[field]) ?? '';
      return valueA.localeCompare(valueB, undefined, { numeric: true, sensitivity: 'base' });
    });
    return dir === 'asc' ? sorted : sorted.reverse();
  });

  // Existing-links table search.
  readonly search = new FormControl('', { nonNullable: true });

  // Add/edit form.
  readonly titlePicker = new FormControl('', { nonNullable: true });
  readonly titlePickerResults = signal<AdminTitleSearchResult[]>([]);
  readonly titlePickerLoading = signal(false);
  readonly selectedTitle = signal<AdminTitleSearchResult | null>(null);
  readonly provider = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly url = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly editingId = signal<number | null>(null);
  readonly editingTitleName = signal<string | null>(null);

  constructor() {
    this.load();
    this.loadProviderOptions();

    this.search.valueChanges
      .pipe(map((v) => v.trim()), debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.load());

    this.titlePicker.valueChanges
      .pipe(
        map((v) => v.trim()),
        debounceTime(300),
        distinctUntilChanged(),
        tap((v) => {
          if (!v) {
            this.titlePickerResults.set([]);
            this.titlePickerLoading.set(false);
          }
        }),
        switchMap((v) => {
          if (!v || this.editingId() !== null) return EMPTY;
          this.titlePickerLoading.set(true);
          return this.titleLinks.searchTitles(v).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((results) => {
        this.titlePickerLoading.set(false);
        this.titlePickerResults.set(results);
      });
  }

  load() {
    this.loading.set(true);
    this.titleLinks.list(this.search.value.trim() || undefined).subscribe({
      next: (items) => {
        this.loading.set(false);
        this.items.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load title links.");
      },
    });
  }

  displayYear(link: AdminTitleLink | AdminTitleSearchResult): string {
    return link.release_date ? link.release_date.slice(0, 4) : '';
  }

  toggleSort(field: SortField) {
    if (this.sortField() === field) {
      this.sortDir.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortField.set(field);
      this.sortDir.set('asc');
    }
  }

  pickTitle(result: AdminTitleSearchResult) {
    this.selectedTitle.set(result);
    this.titlePicker.setValue(result.name, { emitEvent: false });
    this.titlePickerResults.set([]);
  }

  startEdit(link: AdminTitleLink) {
    this.editingId.set(link.id);
    this.editingTitleName.set(link.name);
    this.selectedTitle.set(null);
    this.provider.setValue(link.provider);
    this.url.setValue(link.url);
  }

  cancelEdit() {
    this.editingId.set(null);
    this.editingTitleName.set(null);
    this.selectedTitle.set(null);
    this.titlePicker.setValue('');
    this.provider.setValue('');
    this.url.setValue('');
  }

  submit() {
    if (this.saving() || this.provider.invalid || this.url.invalid) return;

    const editingId = this.editingId();
    const provider = this.provider.value.trim();
    const url = this.url.value.trim();

    this.saving.set(true);
    this.error.set(null);

    const request = editingId
      ? this.titleLinks.update(editingId, { provider, url })
      : this.createFromPickedTitle(provider, url);

    if (!request) {
      this.saving.set(false);
      this.error.set('Pick a title first.');
      return;
    }

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.load();
      },
      error: () => {
        this.saving.set(false);
        this.error.set("Couldn't save that link - try again.");
      },
    });
  }

  remove(link: AdminTitleLink) {
    if (!confirm(`Delete the ${link.provider} link for "${link.name}"?`)) return;

    this.titleLinks.delete(link.id).subscribe({
      next: () => this.items.update((items) => items.filter((l) => l.id !== link.id)),
      error: () => this.error.set("Couldn't delete that - try again."),
    });
  }

  private createFromPickedTitle(provider: string, url: string) {
    const title = this.selectedTitle();
    if (!title) return null;

    return this.titleLinks.create(title.tmdb_id, title.type, provider, url);
  }

  private loadProviderOptions() {
    this.filterProviders.list().subscribe({
      next: (providers) => this.providerOptions.set(providers.map((p) => p.name)),
      // Non-fatal: the provider dropdown just won't have options if this fails.
      error: () => this.providerOptions.set([]),
    });
  }
}

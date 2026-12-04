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
import { SearchResult, Titles } from '../../../core/services/titles';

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
  private readonly titles = inject(Titles);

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

  // Fallback when the local catalog has no match: search live TMDB and
  // offer to import, so adding an untracked title never needs SSH/tinker.
  readonly tmdbResults = signal<SearchResult[]>([]);
  readonly tmdbLoading = signal(false);
  readonly importingKey = signal<string | null>(null);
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
          // A real valueChanges event here only ever comes from the user
          // typing (pickTitle sets the control's value with emitEvent:
          // false), so it means they're searching again - drop whatever
          // was previously picked rather than leaving a stale "Selected:"
          // line next to fresh (or empty) results.
          this.selectedTitle.set(null);
          if (!v) {
            this.titlePickerResults.set([]);
            this.titlePickerLoading.set(false);
            this.tmdbResults.set([]);
            this.tmdbLoading.set(false);
          }
        }),
        switchMap((v) => {
          if (!v || this.editingId() !== null) return EMPTY;
          this.titlePickerLoading.set(true);
          this.tmdbResults.set([]);
          return this.titleLinks.searchTitles(v).pipe(
            map((results) => ({ query: v, results })),
            catchError(() => of({ query: v, results: [] as AdminTitleSearchResult[] })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ query, results }) => {
        this.titlePickerLoading.set(false);
        this.titlePickerResults.set(results);
        if (results.length === 0) {
          this.searchTmdb(query);
        }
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
    this.tmdbResults.set([]);
  }

  tmdbYear(result: SearchResult): string {
    const date = result.release_date || result.first_air_date;
    return date ? date.slice(0, 4) : '';
  }

  tmdbKey(result: SearchResult): string {
    return `${result.id}-${result.media_type}`;
  }

  importFromTmdb(result: SearchResult) {
    const key = this.tmdbKey(result);
    this.importingKey.set(key);

    this.titles.import(result.id, result.media_type).subscribe({
      next: (title) => {
        this.importingKey.set(null);
        this.pickTitle({
          tmdb_id: title.tmdb_id,
          type: title.type,
          name: title.name,
          release_date: title.release_date,
          poster_path: title.poster_path,
        });
      },
      error: () => {
        this.importingKey.set(null);
        this.error.set("Couldn't import that title from TMDB - try again.");
      },
    });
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
    this.tmdbResults.set([]);
  }

  submit(event: Event) {
    // This form has no [formGroup]/NgForm backing it (each field is a
    // standalone FormControl), so there's no directive to turn a native
    // "submit" into Angular's ngSubmit and call preventDefault for us -
    // without this, the button just does a plain full-page form submit.
    event.preventDefault();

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
        // After adding (not editing), keep the title selected so another
        // provider's link can be added for it right away without
        // re-searching - only provider/url need clearing.
        if (editingId) {
          this.cancelEdit();
        } else {
          this.provider.setValue('');
          this.url.setValue('');
        }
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

  private searchTmdb(query: string) {
    this.tmdbLoading.set(true);

    this.titles
      .search(query)
      .pipe(catchError(() => of({ page: 1, results: [], total_pages: 0, total_results: 0 })))
      .subscribe((response) => {
        // The debounced local search this follows already guarantees `query`
        // is the picker's latest settled value, so no staleness check needed.
        this.tmdbLoading.set(false);
        this.tmdbResults.set(response.results);
      });
  }

  private createFromPickedTitle(provider: string, url: string) {
    const title = this.selectedTitle();
    if (!title) return null;

    return this.titleLinks.create(title.tmdb_id, title.type, provider, url);
  }

  private loadProviderOptions() {
    this.filterProviders.list().subscribe({
      next: (providers) => {
        const names = providers
          .map((p) => p.name)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
        this.providerOptions.set(names);
      },
      // Non-fatal: the provider dropdown just won't have options if this fails.
      error: () => this.providerOptions.set([]),
    });
  }
}

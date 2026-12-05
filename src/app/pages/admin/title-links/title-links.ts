import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  EMPTY,
  Observable,
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  from,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
import {
  AdminTitleLink,
  AdminTitleLinks,
  AdminTitleSearchResult,
} from '../../../core/services/admin-title-links';
import { FilterProviders } from '../../../core/services/filter-providers';
import { MediaType, SearchResult, Titles } from '../../../core/services/titles';

type BulkRowStatus = 'pending' | 'searching' | 'ambiguous' | 'importing' | 'done' | 'error' | 'skipped';

interface BulkCandidate {
  tmdb_id: number;
  type: MediaType;
  name: string;
  year: string;
  source: 'catalog' | 'tmdb';
}

interface BulkRow {
  lineNumber: number;
  raw: string;
  title: string;
  year: string | null;
  provider: string;
  url: string;
  status: BulkRowStatus;
  message: string | null;
  candidates: BulkCandidate[];
  selectedCandidate: number;
}

type SortField = 'name' | 'provider' | 'url';
type SortDir = 'asc' | 'desc';

// title_links.url is a Laravel string() column - VARCHAR(255) - so a longer
// paste would fail (or get silently truncated) at the DB, not in this form.
const URL_MAX_LENGTH = 255;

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
  private readonly destroyRef = inject(DestroyRef);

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
  readonly url = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(URL_MAX_LENGTH)],
  });
  readonly urlMaxLength = URL_MAX_LENGTH;
  private readonly urlValue = toSignal(this.url.valueChanges, { initialValue: this.url.value });
  readonly urlCharsLeft = computed(() => URL_MAX_LENGTH - this.urlValue().length);
  readonly editingId = signal<number | null>(null);
  readonly editingTitleName = signal<string | null>(null);

  // Bulk import: paste "Title | Provider | URL" lines (optionally "Title
  // (Year)" to disambiguate remakes/reboots) and batch-resolve each against
  // our catalog, falling back to TMDB import, the same two-step lookup the
  // single Add Link form does - just without a human picking one at a time.
  readonly bulkOpen = signal(false);
  readonly bulkHelpOpen = signal(false);
  readonly bulkText = new FormControl('', { nonNullable: true });
  readonly bulkRows = signal<BulkRow[]>([]);
  readonly bulkRunning = signal(false);
  readonly bulkSummary = computed(() => {
    const rows = this.bulkRows();
    return {
      done: rows.filter((r) => r.status === 'done').length,
      needsAttention: rows.filter((r) => r.status === 'ambiguous' || r.status === 'error').length,
      total: rows.length,
    };
  });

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

  toggleBulk() {
    this.bulkOpen.update((open) => !open);
  }

  toggleBulkHelp() {
    this.bulkHelpOpen.update((open) => !open);
  }

  parseBulk() {
    const lines = this.bulkText.value.split('\n');
    const rows: BulkRow[] = [];

    lines.forEach((raw, index) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;

      const parts = line.split('|').map((p) => p.trim());
      const lineNumber = index + 1;

      if (parts.length !== 3 || parts.some((p) => !p)) {
        rows.push({
          lineNumber,
          raw: line,
          title: '',
          year: null,
          provider: '',
          url: '',
          status: 'error',
          message: 'Expected "Title | Provider | URL".',
          candidates: [],
          selectedCandidate: 0,
        });
        return;
      }

      const [rawTitle, provider, url] = parts;
      const yearMatch = rawTitle.match(/^(.*?)\s*\((\d{4})\)$/);

      rows.push({
        lineNumber,
        raw: line,
        title: yearMatch ? yearMatch[1] : rawTitle,
        year: yearMatch ? yearMatch[2] : null,
        provider,
        url,
        status: 'pending',
        message: null,
        candidates: [],
        selectedCandidate: 0,
      });
    });

    this.bulkRows.set(rows);
  }

  runBulk() {
    if (this.bulkRunning()) return;

    const pendingIndexes = this.bulkRows()
      .map((row, index) => (row.status === 'pending' ? index : -1))
      .filter((index) => index >= 0);

    if (pendingIndexes.length === 0) return;

    this.bulkRunning.set(true);
    from(pendingIndexes)
      .pipe(
        concatMap((index) => this.processBulkRow(index)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        complete: () => this.bulkRunning.set(false),
      });
  }

  selectBulkCandidate(index: number, event: Event) {
    const value = Number((event.target as HTMLSelectElement).value);
    this.patchBulkRow(index, { selectedCandidate: value });
  }

  resolveBulkCandidate(index: number) {
    const row = this.bulkRows()[index];
    const candidate = row.candidates[row.selectedCandidate];
    if (!candidate) return;

    this.patchBulkRow(index, { status: 'importing', message: null });
    this.createBulkLink(index, row, candidate).subscribe();
  }

  retryBulkRow(index: number) {
    this.patchBulkRow(index, { status: 'pending', message: null, candidates: [] });
    this.processBulkRow(index).subscribe();
  }

  skipBulkRow(index: number) {
    this.patchBulkRow(index, { status: 'skipped', message: null });
  }

  private processBulkRow(index: number) {
    const row = this.bulkRows()[index];

    const providerMatch = this.providerOptions().find(
      (name) => name.toLowerCase() === row.provider.toLowerCase(),
    );
    if (!providerMatch) {
      this.patchBulkRow(index, { status: 'error', message: `Unknown provider "${row.provider}".` });
      return of(void 0);
    }

    this.patchBulkRow(index, { status: 'searching', provider: providerMatch });

    const typeHint = this.inferMediaTypeHint(row.url);

    return this.titleLinks.searchTitles(row.title).pipe(
      switchMap((localResults) => {
        const candidates = this.toCandidates(localResults, row.year, 'catalog');

        if (candidates.length === 1) {
          return this.createBulkLink(index, { ...row, provider: providerMatch }, candidates[0]);
        }
        if (candidates.length > 1) {
          const exact = this.pickExactMatch(candidates, row.title, typeHint);
          if (exact) {
            return this.createBulkLink(index, { ...row, provider: providerMatch }, exact);
          }
          this.patchBulkRow(index, { status: 'ambiguous', candidates, selectedCandidate: 0 });
          return of(void 0);
        }

        // Nothing in our catalog (or nothing matching the requested year) -
        // fall back to a live TMDB search, same as the single Add Link form.
        return this.titles.search(row.title).pipe(
          switchMap((response) => {
            const tmdbCandidates = this.toCandidates(response.results, row.year, 'tmdb');

            if (tmdbCandidates.length === 1) {
              return this.createBulkLink(index, { ...row, provider: providerMatch }, tmdbCandidates[0]);
            }
            if (tmdbCandidates.length > 1) {
              const exact = this.pickExactMatch(tmdbCandidates, row.title, typeHint);
              if (exact) {
                return this.createBulkLink(index, { ...row, provider: providerMatch }, exact);
              }
              this.patchBulkRow(index, { status: 'ambiguous', candidates: tmdbCandidates, selectedCandidate: 0 });
              return of(void 0);
            }

            this.patchBulkRow(index, {
              status: 'error',
              message: row.year ? `No match for "${row.title}" (${row.year}).` : `No match for "${row.title}".`,
            });
            return of(void 0);
          }),
          catchError(() => {
            this.patchBulkRow(index, { status: 'error', message: 'TMDB search failed.' });
            return of(void 0);
          }),
        );
      }),
      catchError(() => {
        this.patchBulkRow(index, { status: 'error', message: 'Catalog search failed.' });
        return of(void 0);
      }),
    );
  }

  // A bulk row carries no year or media-type hint of its own, so a common
  // one-word title can pull in a dozen unrelated worldwide results. Most of
  // that noise isn't a byte-for-byte match for what was actually scraped -
  // auto-picking only kicks in when exactly one candidate's name matches
  // the row's title exactly; 2+ exact matches (a same-named movie and show)
  // is genuine ambiguity and still needs a human pick.
  private pickExactMatch(
    candidates: BulkCandidate[],
    title: string,
    typeHint: MediaType | null,
  ): BulkCandidate | null {
    const normalized = title.trim().toLowerCase();
    const exact = candidates.filter((c) => c.name.trim().toLowerCase() === normalized);
    if (exact.length === 1) return exact[0];

    // Still 2+ exact-name matches (e.g. a show and an unrelated movie sharing
    // a title) - the scraped URL's own path tells us which media type we
    // actually want, so narrow to that before giving up.
    if (exact.length > 1 && typeHint) {
      const typed = exact.filter((c) => c.type === typeHint);
      if (typed.length === 1) return typed[0];
    }
    return null;
  }

  // Paramount+'s own URLs separate shows from movies (/shows/... vs
  // /movies/...), which is a free, reliable media-type signal a bulk row
  // otherwise doesn't carry.
  private inferMediaTypeHint(url: string): MediaType | null {
    if (/\/shows\//.test(url)) return 'tv';
    if (/\/movies\//.test(url)) return 'movie';
    return null;
  }

  private toCandidates(
    results: (AdminTitleSearchResult | SearchResult)[],
    year: string | null,
    source: 'catalog' | 'tmdb',
  ): BulkCandidate[] {
    const mapped = results.map((r) => {
      const isSearchResult = 'media_type' in r;
      const tmdbId = isSearchResult ? r.id : r.tmdb_id;
      const type = isSearchResult ? r.media_type : r.type;
      const name = isSearchResult ? (r.title ?? r.name ?? '') : r.name;
      const date = isSearchResult ? (r.release_date ?? r.first_air_date) : r.release_date;

      return { tmdb_id: tmdbId, type, name, year: date ? date.slice(0, 4) : '', source } as BulkCandidate;
    });

    if (!year) return mapped;

    const filtered = mapped.filter((c) => c.year === year);
    return filtered.length > 0 ? filtered : mapped;
  }

  private createBulkLink(index: number, row: BulkRow, candidate: BulkCandidate) {
    this.patchBulkRow(index, { status: 'importing' });

    const imported$: Observable<unknown> = candidate.source === 'tmdb'
      ? this.titles.import(candidate.tmdb_id, candidate.type)
      : of(null);

    return imported$.pipe(
      switchMap(() => this.titleLinks.create(candidate.tmdb_id, candidate.type, row.provider, row.url)),
      tap(() => {
        this.patchBulkRow(index, { status: 'done', message: `${candidate.name} (${candidate.year})` });
        this.load();
      }),
      catchError((err) => {
        const message = err?.error?.message ?? "Couldn't save that link.";
        this.patchBulkRow(index, { status: 'error', message });
        return of(void 0);
      }),
    );
  }

  private patchBulkRow(index: number, patch: Partial<BulkRow>) {
    this.bulkRows.update((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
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

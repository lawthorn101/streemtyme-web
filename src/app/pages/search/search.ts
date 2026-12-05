import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SearchResult, Titles } from '../../core/services/titles';
import { TitleReports } from '../../core/services/title-reports';
import { Watchlist } from '../../core/services/watchlist';

type SortOption = 'relevance' | 'title-asc' | 'title-desc' | 'year-desc' | 'year-asc';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-search',
  styleUrl: './search.scss',
  templateUrl: './search.html',
})
export class Search {
  private readonly titles = inject(Titles);
  private readonly watchlist = inject(Watchlist);
  private readonly titleReports = inject(TitleReports);
  private readonly router = inject(Router);
  private readonly imageBaseUrl = environment.tmdbImageBaseUrl;

  readonly query = new FormControl('', { nonNullable: true });
  readonly results = signal<SearchResult[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hasSearched = signal(false);

  readonly sortBy = signal<SortOption>('relevance');
  readonly sortedResults = computed(() => this.sortResults(this.results(), this.sortBy()));

  readonly pendingKey = signal<string | null>(null);
  readonly addedKeys = signal<ReadonlySet<string>>(new Set());
  readonly openingKey = signal<string | null>(null);

  readonly requestUrl = signal('');
  readonly requestPending = signal(false);
  readonly requestSubmitted = signal(false);
  readonly requestError = signal<string | null>(null);

  constructor() {
    this.query.valueChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(350),
        distinctUntilChanged(),
        tap((value) => {
          this.error.set(null);
          this.requestSubmitted.set(false);
          this.requestError.set(null);
          if (!value) {
            this.loading.set(false);
            this.hasSearched.set(false);
            this.results.set([]);
          }
        }),
        switchMap((value) => {
          if (!value) {
            return EMPTY;
          }

          this.loading.set(true);

          return this.titles.search(value).pipe(
            catchError(() => {
              this.error.set("Couldn't reach search right now. Try again.");
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        this.loading.set(false);
        this.hasSearched.set(true);
        if (response) {
          this.results.set(response.results);
        }
      });
  }

  displayTitle(result: SearchResult): string {
    return result.title ?? result.name ?? 'Untitled';
  }

  displayYear(result: SearchResult): string {
    const date = result.release_date ?? result.first_air_date;
    return date ? date.slice(0, 4) : '';
  }

  posterUrl(result: SearchResult): string | null {
    return result.poster_path ? `${this.imageBaseUrl}${result.poster_path}` : null;
  }

  resultKey(result: SearchResult): string {
    return `${result.media_type}:${result.id}`;
  }

  toggleSort(field: 'title' | 'year') {
    const current = this.sortBy();

    if (field === 'title') {
      this.sortBy.set(current === 'title-asc' ? 'title-desc' : 'title-asc');
    } else {
      // Defaults to newest-first, which is the more common thing to want.
      this.sortBy.set(current === 'year-desc' ? 'year-asc' : 'year-desc');
    }
  }

  addToWatchlist(result: SearchResult) {
    const key = this.resultKey(result);

    if (this.pendingKey() === key || this.addedKeys().has(key)) {
      return;
    }

    this.pendingKey.set(key);
    this.error.set(null);

    this.watchlist.addToWatchlist(result.id, result.media_type).subscribe({
      next: () => {
        this.pendingKey.set(null);
        this.addedKeys.update((keys) => new Set(keys).add(key));
      },
      error: () => {
        this.pendingKey.set(null);
        this.error.set("Couldn't add that to your watchlist. Try again.");
      },
    });
  }

  openTitle(result: SearchResult) {
    const key = this.resultKey(result);

    if (this.openingKey() !== null) {
      return;
    }

    this.openingKey.set(key);
    this.error.set(null);

    this.titles.import(result.id, result.media_type).subscribe({
      next: (title) => {
        this.openingKey.set(null);
        this.router.navigate(['/titles', title.id]);
      },
      error: () => {
        this.openingKey.set(null);
        this.error.set("Couldn't open that title. Try again.");
      },
    });
  }

  requestShow() {
    const title = this.query.value.trim();
    if (!title || this.requestPending()) {
      return;
    }

    this.requestPending.set(true);
    this.requestError.set(null);
    this.titleReports.requestShow(title, undefined, this.requestUrl().trim() || undefined).subscribe({
      next: () => {
        this.requestPending.set(false);
        this.requestSubmitted.set(true);
        this.requestUrl.set('');
      },
      error: () => {
        this.requestPending.set(false);
        this.requestError.set("Couldn't send your request - try again.");
      },
    });
  }

  private sortResults(results: SearchResult[], sort: SortOption): SearchResult[] {
    if (sort === 'relevance') {
      return results;
    }

    const sorted = [...results];

    if (sort === 'title-asc' || sort === 'title-desc') {
      sorted.sort((a, b) =>
        this.displayTitle(a).localeCompare(this.displayTitle(b), undefined, { numeric: true, sensitivity: 'base' }),
      );
      return sort === 'title-desc' ? sorted.reverse() : sorted;
    }

    // year-asc / year-desc - results with no known year stay pinned to the
    // end either way, so the direction is baked into the comparator instead
    // of sorting once and reversing (which would also flip their position).
    sorted.sort((a, b) => {
      const yearA = this.displayYear(a);
      const yearB = this.displayYear(b);

      if (!yearA && !yearB) return 0;
      if (!yearA) return 1;
      if (!yearB) return -1;

      const diff = Number(yearA) - Number(yearB);
      return sort === 'year-desc' ? -diff : diff;
    });

    return sorted;
  }
}

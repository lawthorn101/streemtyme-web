import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SearchResult, Titles } from '../../core/services/titles';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';

@Component({
  imports: [ReactiveFormsModule, RouterLink, BrandLogo],
  selector: 'app-search',
  styleUrl: './search.scss',
  templateUrl: './search.html',
})
export class Search {
  private readonly titles = inject(Titles);
  private readonly imageBaseUrl = environment.tmdbImageBaseUrl;

  readonly query = new FormControl('', { nonNullable: true });
  readonly results = signal<SearchResult[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hasSearched = signal(false);

  constructor() {
    this.query.valueChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(350),
        distinctUntilChanged(),
        tap((value) => {
          this.error.set(null);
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
}

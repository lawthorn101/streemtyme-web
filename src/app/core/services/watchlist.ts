import { Service, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';
import { MediaType, WatchProvider } from './titles';

interface Title {
  id: number;
  tmdb_id: number;
  type: MediaType;
  name: string;
  poster_path: string | null;
  release_date: string | null;
  /** TMDB's per-title provider data (logo, region, type) - only populated once the title's own detail page has been viewed. */
  watch_providers: WatchProvider[];
}

export type WatchStatus = 'plan_to_watch' | 'watching' | 'completed' | 'dropped';

export interface WatchlistItem {
  id: number;
  title_id: number;
  status: WatchStatus;
  is_favorite: boolean;
  title: Title;
  /** Which curated streaming services (see FilterProviders) this title is available on. */
  matched_providers: string[];
}

@Service()
export class Watchlist {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);

  list(status?: WatchStatus) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() =>
        this.http.get<WatchlistItem[]>(`${environment.apiBaseUrl}/watchlist`, {
          params: status ? { status } : {},
        }),
      ),
    );
  }

  /** The active profile's status for one title, or null if it isn't tracked. */
  getStatus(titleId: number) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() =>
        this.http.get<{ status: WatchStatus; is_favorite: boolean }>(`${environment.apiBaseUrl}/titles/${titleId}/status`),
      ),
      catchError((error: HttpErrorResponse) => (error.status === 404 ? of(null) : throwError(() => error))),
    );
  }

  updateStatus(titleId: number, status: WatchStatus) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.put(`${environment.apiBaseUrl}/titles/${titleId}/status`, { status })));
  }

  remove(titleId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.delete(`${environment.apiBaseUrl}/titles/${titleId}/status`)));
  }

  /**
   * Imports the title from TMDB into our catalog (idempotent - a no-op if
   * it's already cached) and marks it "plan to watch" on the caller's
   * default profile, minting a profile-scoped token first if this is the
   * first tracking action taken yet.
   */
  addToWatchlist(tmdbId: number, type: MediaType) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() => this.http.post<Title>(`${environment.apiBaseUrl}/titles`, { tmdb_id: tmdbId, type })),
      switchMap((title) =>
        this.http.put(`${environment.apiBaseUrl}/titles/${title.id}/status`, { status: 'plan_to_watch' }),
      ),
    );
  }
}

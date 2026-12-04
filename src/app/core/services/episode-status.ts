import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { map, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';

export interface EpisodeWatchState {
  watched: boolean;
  watched_at: string | null;
}

@Service()
export class EpisodeStatusService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);

  get(episodeId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.get<EpisodeWatchState>(`${environment.apiBaseUrl}/episodes/${episodeId}/status`)));
  }

  /** One request for a whole season instead of one per episode - returns the subset of `episodeIds` that are watched. */
  getBatch(episodeIds: number[]) {
    let params = new HttpParams();
    for (const id of episodeIds) {
      params = params.append('episode_ids[]', id);
    }

    return this.auth.ensureProfileToken().pipe(
      switchMap(() =>
        this.http.get<{ watched_episode_ids: number[] }>(`${environment.apiBaseUrl}/episodes/status`, { params }),
      ),
      map((response) => new Set(response.watched_episode_ids)),
    );
  }

  markWatched(episodeId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.put<EpisodeWatchState>(`${environment.apiBaseUrl}/episodes/${episodeId}/status`, {})));
  }

  markUnwatched(episodeId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.delete(`${environment.apiBaseUrl}/episodes/${episodeId}/status`)));
  }
}

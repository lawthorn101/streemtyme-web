import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { switchMap } from 'rxjs';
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

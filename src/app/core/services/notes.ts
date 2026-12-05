import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';

export interface Note {
  id: number;
  profile_id: number;
  title_id: number | null;
  episode_id: number | null;
  body: string;
  created_at: string;
  updated_at: string;
}

/** The active profile's personal notes on a title - a free-text journal, not TMDB data. */
@Service()
export class Notes {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly base = `${environment.apiBaseUrl}/notes`;

  forTitle(titleId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.get<Note[]>(this.base, { params: { title_id: titleId } })));
  }

  create(titleId: number, body: string) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.post<Note>(this.base, { title_id: titleId, body })));
  }

  update(id: number, body: string) {
    return this.auth.ensureProfileToken().pipe(switchMap(() => this.http.patch<Note>(`${this.base}/${id}`, { body })));
  }

  remove(id: number) {
    return this.auth.ensureProfileToken().pipe(switchMap(() => this.http.delete(`${this.base}/${id}`)));
  }
}

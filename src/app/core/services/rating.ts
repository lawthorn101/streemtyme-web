import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';

export interface Rating {
  rating: number;
}

@Service()
export class RatingService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);

  /** The active profile's rating for one title, or null if unrated. */
  get(titleId: number) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() => this.http.get<Rating>(`${environment.apiBaseUrl}/titles/${titleId}/rating`)),
      catchError((error: HttpErrorResponse) => (error.status === 404 ? of(null) : throwError(() => error))),
    );
  }

  set(titleId: number, rating: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.put<Rating>(`${environment.apiBaseUrl}/titles/${titleId}/rating`, { rating })));
  }

  remove(titleId: number) {
    return this.auth
      .ensureProfileToken()
      .pipe(switchMap(() => this.http.delete(`${environment.apiBaseUrl}/titles/${titleId}/rating`)));
  }
}

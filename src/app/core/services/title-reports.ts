import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';

export interface TitleReport {
  id: number;
  type: 'problem' | 'request';
  title_id: number | null;
  requested_title: string | null;
  url: string | null;
  platform: string | null;
  description: string | null;
  status: 'open' | 'resolved' | 'rejected';
}

/** Submits a "report a problem" / "request a show" from the active profile. */
@Service()
export class TitleReports {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly base = `${environment.apiBaseUrl}/title-reports`;

  reportProblem(titleId: number, description: string, url?: string) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() =>
        this.http.post<TitleReport>(this.base, { type: 'problem', title_id: titleId, description, url: url || undefined }),
      ),
    );
  }

  requestShow(requestedTitle: string, description?: string, url?: string) {
    return this.auth.ensureProfileToken().pipe(
      switchMap(() =>
        this.http.post<TitleReport>(this.base, {
          type: 'request',
          requested_title: requestedTitle,
          description: description || undefined,
          url: url || undefined,
        }),
      ),
    );
  }
}

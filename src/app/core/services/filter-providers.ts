import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * The ordered list of streaming services offered as a watchlist "filter by
 * service" option (see the backend's filter_providers table/migration for
 * why this is server-driven rather than a hardcoded frontend list - a
 * future admin dashboard manages this list, this just reads it).
 */
@Service()
export class FilterProviders {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<{ name: string }[]>(`${environment.apiBaseUrl}/filter-providers`);
  }
}

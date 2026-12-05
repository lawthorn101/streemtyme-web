import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface AdminFilterProvider {
  id: number;
  name: string;
  domains: string[] | null;
  display_order: number;
  use_provider: boolean;
}

/** Full filter_providers CRUD - the admin counterpart to FilterProviders, which only ever reads the active subset. */
@Service()
export class AdminFilterProviders {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/filter-providers`;

  list() {
    return this.http.get<AdminFilterProvider[]>(this.base);
  }

  create(name: string) {
    return this.http.post<AdminFilterProvider>(this.base, { name });
  }

  update(id: number, changes: Partial<Pick<AdminFilterProvider, 'name' | 'domains' | 'display_order' | 'use_provider'>>) {
    return this.http.patch<AdminFilterProvider>(`${this.base}/${id}`, changes);
  }

  delete(id: number) {
    return this.http.delete(`${this.base}/${id}`);
  }
}

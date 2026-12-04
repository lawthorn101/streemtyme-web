import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { MediaType } from './titles';

export interface AdminTitleLink {
  id: number;
  tmdb_id: number;
  type: MediaType;
  provider: string;
  url: string;
  created_at: string;
  name: string | null;
  poster_path: string | null;
  release_date: string | null;
}

export interface AdminTitleSearchResult {
  tmdb_id: number;
  type: MediaType;
  name: string;
  release_date: string | null;
  poster_path: string | null;
}

/** title_links CRUD against our own catalog - the admin counterpart to scripts/set-title-link.py. */
@Service()
export class AdminTitleLinks {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/title-links`;

  list(q?: string) {
    return this.http.get<AdminTitleLink[]>(this.base, { params: q ? { q } : {} });
  }

  /** Local-catalog title search for the "add a link" picker - never live TMDB. */
  searchTitles(q: string) {
    return this.http.get<AdminTitleSearchResult[]>(`${this.base}/search-titles`, { params: { q } });
  }

  create(tmdbId: number, type: MediaType, provider: string, url: string) {
    return this.http.post<AdminTitleLink>(this.base, { tmdb_id: tmdbId, type, provider, url });
  }

  update(id: number, changes: Partial<Pick<AdminTitleLink, 'provider' | 'url'>>) {
    return this.http.patch<AdminTitleLink>(`${this.base}/${id}`, changes);
  }

  delete(id: number) {
    return this.http.delete(`${this.base}/${id}`);
  }
}

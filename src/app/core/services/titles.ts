import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export type MediaType = 'movie' | 'tv';

export interface SearchResult {
  id: number;
  media_type: MediaType;
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
}

export interface SearchResponse {
  page: number;
  results: SearchResult[];
  total_pages: number;
  total_results: number;
}

@Service()
export class Titles {
  private readonly http = inject(HttpClient);

  search(query: string, page = 1) {
    return this.http.get<SearchResponse>(`${environment.apiBaseUrl}/titles/search`, {
      params: { query, page },
    });
  }
}

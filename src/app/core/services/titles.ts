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

export interface WatchProvider {
  id: number;
  region: string;
  provider_name: string;
  provider_logo_path: string | null;
  provider_type: 'flatrate' | 'rent' | 'buy' | 'free' | 'ads';
  link: string | null;
}

export interface TitleDetail {
  id: number;
  tmdb_id: number;
  imdb_id: string | null;
  type: MediaType;
  name: string;
  overview: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  genres: string[];
  number_of_seasons: number | null;
  number_of_episodes: number | null;
  runtime: number | null;
  avg_rating: string | null;
  rating_count: number;
  imdb_rating: string | null;
  rotten_tomatoes_rating: string | null;
  metascore: string | null;
  links: Record<string, string>;
  watch_providers: WatchProvider[];
}

export interface Episode {
  id: number;
  season_number: number;
  episode_number: number;
  name: string;
  overview: string | null;
  air_date: string | null;
  still_path: string | null;
  runtime: number | null;
}

@Service()
export class Titles {
  private readonly http = inject(HttpClient);

  search(query: string, page = 1) {
    return this.http.get<SearchResponse>(`${environment.apiBaseUrl}/titles/search`, {
      params: { query, page },
    });
  }

  import(tmdbId: number, type: MediaType) {
    return this.http.post<TitleDetail>(`${environment.apiBaseUrl}/titles`, { tmdb_id: tmdbId, type });
  }

  get(id: number) {
    return this.http.get<TitleDetail>(`${environment.apiBaseUrl}/titles/${id}`);
  }

  episodes(id: number, season: number) {
    return this.http.get<Episode[]>(`${environment.apiBaseUrl}/titles/${id}/episodes`, {
      params: { season },
    });
  }
}

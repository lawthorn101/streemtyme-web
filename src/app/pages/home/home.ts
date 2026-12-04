import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { FilterProviders } from '../../core/services/filter-providers';
import { WatchProvider } from '../../core/services/titles';
import { WatchStatus, Watchlist, WatchlistItem } from '../../core/services/watchlist';

type FilterOption = 'all' | WatchStatus;
type ProviderFilterOption = 'all' | string;

interface ProviderBadge {
  name: string;
  logoUrl: string | null;
}

const STATUS_LABELS: Record<WatchStatus, string> = {
  plan_to_watch: 'Plan to Watch',
  watching: 'Watching',
  completed: 'Completed',
  dropped: 'Dropped',
};

// Same region this app actually shows (title-detail.ts's own PROVIDER_REGION) - watch_providers
// stores every region TMDB returns, not just this one.
const PROVIDER_REGION = 'US';
const STREAMING_PROVIDER_TYPES: WatchProvider['provider_type'][] = ['flatrate', 'free', 'ads'];

@Component({
  imports: [RouterLink],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly watchlist = inject(Watchlist);
  private readonly filterProviders = inject(FilterProviders);
  private readonly imageBaseUrl = environment.tmdbImageBaseUrl;
  private readonly providerLogoBaseUrl = environment.tmdbProviderLogoBaseUrl;

  readonly statusOptions: WatchStatus[] = ['plan_to_watch', 'watching', 'completed', 'dropped'];

  readonly items = signal<WatchlistItem[]>([]);
  readonly providerOptions = signal<string[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly pendingId = signal<number | null>(null);

  readonly filter = signal<FilterOption>('all');
  readonly providerFilter = signal<ProviderFilterOption>('all');
  readonly searchTerm = signal('');
  readonly filteredItems = computed(() => {
    const filter = this.filter();
    const providerFilter = this.providerFilter();
    const search = this.searchTerm().trim().toLowerCase();
    return this.items().filter((item) => {
      const matchesStatus = filter === 'all' || item.status === filter;
      const matchesProvider = providerFilter === 'all' || item.matched_providers.includes(providerFilter);
      const matchesSearch = !search || item.title.name.toLowerCase().includes(search);
      return matchesStatus && matchesProvider && matchesSearch;
    });
  });

  constructor() {
    this.loadWatchlist();
    this.loadProviderOptions();
  }

  statusLabel(status: WatchStatus): string {
    return STATUS_LABELS[status];
  }

  filterLabel(filter: FilterOption): string {
    return filter === 'all' ? 'All' : STATUS_LABELS[filter];
  }

  displayYear(item: WatchlistItem): string {
    return item.title.release_date ? item.title.release_date.slice(0, 4) : '';
  }

  posterUrl(item: WatchlistItem): string | null {
    return item.title.poster_path ? `${this.imageBaseUrl}${item.title.poster_path}` : null;
  }

  setFilter(filter: FilterOption) {
    this.filter.set(filter);
  }

  setProviderFilter(provider: ProviderFilterOption) {
    this.providerFilter.set(provider);
  }

  setSearchTerm(term: string) {
    this.searchTerm.set(term);
  }

  /**
   * One badge per matched service: a real TMDB logo when this title's own
   * watch_providers data (only synced once its detail page has been
   * viewed) has a streaming entry whose name matches, otherwise just the
   * curated provider name as a plain chip.
   */
  providerBadges(item: WatchlistItem): ProviderBadge[] {
    const liveProviders = item.title.watch_providers.filter(
      (p) => p.region === PROVIDER_REGION && STREAMING_PROVIDER_TYPES.includes(p.provider_type),
    );
    return item.matched_providers.map((name) => {
      const match = liveProviders.find((p) => p.provider_name.startsWith(name));
      return {
        name,
        logoUrl: match?.provider_logo_path ? `${this.providerLogoBaseUrl}${match.provider_logo_path}` : null,
      };
    });
  }

  changeStatus(item: WatchlistItem, status: WatchStatus) {
    if (status === item.status || this.pendingId() === item.id) {
      return;
    }

    this.pendingId.set(item.id);
    this.watchlist.updateStatus(item.title_id, status).subscribe({
      next: () => {
        this.pendingId.set(null);
        this.items.update((items) => items.map((i) => (i.id === item.id ? { ...i, status } : i)));
      },
      error: () => {
        this.pendingId.set(null);
        this.error.set("Couldn't update that - try again.");
      },
    });
  }

  remove(item: WatchlistItem) {
    if (this.pendingId() === item.id) {
      return;
    }

    this.pendingId.set(item.id);
    this.watchlist.remove(item.title_id).subscribe({
      next: () => {
        this.pendingId.set(null);
        this.items.update((items) => items.filter((i) => i.id !== item.id));
      },
      error: () => {
        this.pendingId.set(null);
        this.error.set("Couldn't remove that - try again.");
      },
    });
  }

  private loadWatchlist() {
    this.loading.set(true);
    this.watchlist.list().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.items.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load your watchlist right now.");
      },
    });
  }

  private loadProviderOptions() {
    this.filterProviders.list().subscribe({
      next: (providers) => this.providerOptions.set(providers.map((p) => p.name)),
      // Non-fatal: the provider filter row just won't render if this fails.
      error: () => this.providerOptions.set([]),
    });
  }
}

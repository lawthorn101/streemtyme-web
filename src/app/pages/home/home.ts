import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Auth } from '../../core/services/auth';
import { WatchStatus, Watchlist, WatchlistItem } from '../../core/services/watchlist';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { ThemeToggle } from '../../shared/theme-toggle/theme-toggle';

type FilterOption = 'all' | WatchStatus;

const STATUS_LABELS: Record<WatchStatus, string> = {
  plan_to_watch: 'Plan to Watch',
  watching: 'Watching',
  completed: 'Completed',
  dropped: 'Dropped',
};

@Component({
  imports: [ThemeToggle, BrandLogo, RouterLink],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly auth = inject(Auth);
  private readonly watchlist = inject(Watchlist);
  private readonly router = inject(Router);
  private readonly imageBaseUrl = environment.tmdbImageBaseUrl;

  readonly user = this.auth.user;
  readonly statusOptions: WatchStatus[] = ['plan_to_watch', 'watching', 'completed', 'dropped'];

  readonly items = signal<WatchlistItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly pendingId = signal<number | null>(null);

  readonly filter = signal<FilterOption>('all');
  readonly filteredItems = computed(() => {
    const filter = this.filter();
    const items = this.items();
    return filter === 'all' ? items : items.filter((item) => item.status === filter);
  });

  constructor() {
    this.loadWatchlist();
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

  logout() {
    this.auth.logout().subscribe(() => this.router.navigateByUrl('/login'));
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
}

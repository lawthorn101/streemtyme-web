import { Location } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, concatMap, from, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EpisodeStatusService } from '../../core/services/episode-status';
import { Note, Notes } from '../../core/services/notes';
import { RatingService } from '../../core/services/rating';
import { TitleReports } from '../../core/services/title-reports';
import { Episode, TitleDetail, Titles, WatchProvider } from '../../core/services/titles';
import { WatchStatus, Watchlist } from '../../core/services/watchlist';

const STATUS_LABELS: Record<WatchStatus, string> = {
  plan_to_watch: 'Plan to Watch',
  watching: 'Watching',
  completed: 'Completed',
  dropped: 'Dropped',
};

const PROVIDER_REGION = 'US';

@Component({
  imports: [RouterLink, FormsModule],
  selector: 'app-title-detail',
  styleUrl: './title-detail.scss',
  templateUrl: './title-detail.html',
})
export class TitleDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly titles = inject(Titles);
  private readonly watchlist = inject(Watchlist);
  private readonly ratingService = inject(RatingService);
  private readonly episodeStatus = inject(EpisodeStatusService);
  private readonly titleReports = inject(TitleReports);
  private readonly notesService = inject(Notes);
  private readonly destroyRef = inject(DestroyRef);

  private readonly posterBaseUrl = environment.tmdbImageBaseUrl;
  private readonly backdropBaseUrl = environment.tmdbBackdropBaseUrl;
  private readonly providerLogoBaseUrl = environment.tmdbProviderLogoBaseUrl;
  private readonly amazonAssociateTag = environment.amazonAssociateTag;
  private readonly titleId: number;

  readonly statusOptions: WatchStatus[] = ['plan_to_watch', 'watching', 'completed', 'dropped'];
  readonly ratingOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  readonly title = signal<TitleDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly status = signal<WatchStatus | null>(null);
  readonly statusPending = signal(false);

  readonly rating = signal<number | null>(null);
  readonly ratingPending = signal(false);

  readonly reportFormOpen = signal(false);
  readonly reportDescription = signal('');
  readonly reportUrl = signal('');
  readonly reportPending = signal(false);
  readonly reportSubmitted = signal(false);
  readonly reportError = signal<string | null>(null);

  readonly notes = signal<Note[]>([]);
  readonly notesLoading = signal(true);
  readonly notesError = signal<string | null>(null);
  readonly newNoteBody = signal('');
  readonly newNoteSaving = signal(false);
  readonly editingNoteId = signal<number | null>(null);
  readonly editingBody = signal('');
  readonly savingNoteId = signal<number | null>(null);

  // Every season loads into this same combined scrollable container (see
  // title-detail.html), not one-at-a-time behind a dropdown - loaded
  // sequentially (not all in parallel) to stay gentle on the API, same
  // convention as the admin bulk-import's concatMap. activeSeason only
  // tracks which season-tab is highlighted/was last jumped to, not which
  // season is "showing" - they're all showing at once.
  readonly activeSeason = signal(1);
  readonly episodesBySeason = signal<ReadonlyMap<number, Episode[]>>(new Map());
  readonly loadingSeasons = signal<ReadonlySet<number>>(new Set());
  readonly failedSeasons = signal<ReadonlySet<number>>(new Set());
  readonly watchedEpisodeIds = signal<ReadonlySet<number>>(new Set());
  readonly pendingEpisodeId = signal<number | null>(null);

  readonly seasonOptions = computed(() => {
    const count = this.title()?.number_of_seasons ?? 0;
    return Array.from({ length: count }, (_, i) => i + 1);
  });

  constructor() {
    this.titleId = Number(this.route.snapshot.paramMap.get('id'));
    this.load();
  }

  // Landing here directly (bookmark, shared link, refresh) leaves no SPA
  // history to go back to - fall back home instead of leaving the app.
  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/']);
    }
  }

  statusLabel(status: WatchStatus): string {
    return STATUS_LABELS[status];
  }

  backdropUrl(): string | null {
    const path = this.title()?.backdrop_path;
    return path ? `${this.backdropBaseUrl}${path}` : null;
  }

  posterUrl(): string | null {
    const path = this.title()?.poster_path;
    return path ? `${this.posterBaseUrl}${path}` : null;
  }

  episodeStillUrl(episode: Episode): string | null {
    return episode.still_path ? `${this.posterBaseUrl}${episode.still_path}` : null;
  }

  displayYear(): string {
    const date = this.title()?.release_date;
    return date ? date.slice(0, 4) : '';
  }

  providersByType(type: WatchProvider['provider_type']): WatchProvider[] {
    const providers = this.title()?.watch_providers ?? [];
    const seen = new Set<string>();

    return providers.filter((provider) => {
      if (provider.region !== PROVIDER_REGION || provider.provider_type !== type) {
        return false;
      }
      if (this.isRedundantWithCuratedLink(provider)) {
        return false;
      }
      if (seen.has(provider.provider_name)) {
        return false;
      }
      seen.add(provider.provider_name);
      return true;
    });
  }

  // TMDB lists channel/bundle variants of a provider ("Apple TV Amazon
  // Channel", "Max Amazon Channel", etc.) as their own entries, all pointing
  // at the same generic TMDB "where to watch" page - once we've curated a
  // real direct link for the base provider (e.g. "Apple TV"), showing the
  // variant too is just clutter: two buttons for the same service, only one
  // of which actually goes anywhere specific. Drop the variant entirely
  // rather than relabel it, since the real button is already right there.
  private isRedundantWithCuratedLink(provider: WatchProvider): boolean {
    const links = this.title()?.links ?? {};
    if (links[provider.provider_name]) {
      return false;
    }

    return Object.keys(links).some(
      (baseName) => provider.provider_name !== baseName && provider.provider_name.startsWith(`${baseName} `),
    );
  }

  hasAnyProviders(): boolean {
    return (this.title()?.watch_providers ?? []).some((provider) => provider.region === PROVIDER_REGION);
  }

  // TMDB lists ad-tier variants ("Netflix Standard with Ads", etc.) as their
  // own provider entries with their own Netflix-branded logo, even though we
  // only ever have a curated direct link for the plain "Netflix" entry (see
  // providerHref below) - showing that logo on a variant makes it look like
  // a verified direct link when it's really just TMDB's generic watch page.
  isTmdbFallbackLogo(provider: WatchProvider): boolean {
    return provider.provider_name.startsWith('Netflix') && provider.provider_name !== 'Netflix';
  }

  // Swap in the TMDB logo instead to be honest about what the link actually
  // is. tmdb_org.svg is a wide wordmark (not a square icon like the real
  // provider logos), so the template gives it a wider box - see
  // provider-logo--tmdb in title-detail.scss.
  providerLogoUrl(provider: WatchProvider): string | null {
    if (this.isTmdbFallbackLogo(provider)) {
      return '/tmdb_org.svg';
    }

    return provider.provider_logo_path ? `${this.providerLogoBaseUrl}${provider.provider_logo_path}` : null;
  }

  // Shown as both the hover tooltip and the image's alt text - a TMDB
  // fallback logo showing the raw ad-tier provider name (e.g. "Netflix
  // Standard with Ads") reads as if that's a real, verified link, when it's
  // really just TMDB's generic watch page. Name what it actually is instead.
  // Every one of these links opens target="_blank", so the label always
  // warns of that context change too - the real Netflix link specifically
  // deep-links into the Netflix app on mobile instead (confirmed working),
  // so its wording covers both outcomes rather than just "a new tab".
  providerAccessibleLabel(provider: WatchProvider): string {
    if (this.isTmdbFallbackLogo(provider)) {
      return 'View this title on The Movie Database (opens in new tab)';
    }

    if (provider.provider_name === 'Netflix') {
      return 'Netflix (opens in Netflix or a new tab)';
    }

    return `${provider.provider_name} (opens in new tab)`;
  }

  // TMDB gives one "where to watch" link per region, not per provider - every
  // button opens the same page, which lists all of them with their own links
  // out. See TitleSyncService::syncWatchProviders on the backend.
  watchLink(): string | null {
    return (this.title()?.watch_providers ?? []).find((provider) => provider.region === PROVIDER_REGION)?.link ?? null;
  }

  // A manually curated deep link (title.links, see scripts/set-title-link.py
  // on the backend) beats the generic TMDB "where to watch" page for that
  // provider's logo button, when we have one.
  providerHref(provider: WatchProvider): string | null {
    return this.title()?.links?.[provider.provider_name] ?? this.watchLink();
  }

  // Not tied to TMDB's watch-provider data at all - this is a plain Amazon
  // search by title name, tagged with our own Associates id, shown for every
  // title regardless of whether Amazon is actually listed as a provider.
  amazonSearchUrl(): string | null {
    const title = this.title();
    if (!title) {
      return null;
    }

    // A manually curated exact product link (set via title.links.Amazon, see
    // scripts/set-title-link.py) beats the generic search fallback - still
    // stamp our Associates tag on it in case whoever set it forgot.
    const curated = title.links?.['Amazon'];
    if (curated) {
      const url = new URL(curated);
      url.searchParams.set('tag', this.amazonAssociateTag);
      return url.toString();
    }

    const query = this.displayYear() ? `${title.name} ${this.displayYear()}` : title.name;
    const params = new URLSearchParams({
      k: query,
      i: 'instant-video',
      tag: this.amazonAssociateTag,
    });

    return `https://www.amazon.com/s?${params.toString()}`;
  }

  // Real IMDb page when we have the id (TMDB-sourced, see
  // TitleSyncService::findOrFetchTitle on the backend); otherwise IMDb's own
  // search page - just a plain outbound link either way, never scraped.
  imdbUrl(): string | null {
    const title = this.title();
    if (!title) {
      return null;
    }

    return title.imdb_id
      ? `https://www.imdb.com/title/${title.imdb_id}/`
      : `https://www.imdb.com/find/?q=${encodeURIComponent(title.name)}`;
  }

  // Rotten Tomatoes and Wikipedia don't expose a TMDB-linked id we can rely
  // on, so these are always a search-results link rather than a guessed
  // direct page - still just a plain outbound link, not scraped data.
  rottenTomatoesSearchUrl(): string | null {
    const title = this.title();
    return title ? `https://www.rottentomatoes.com/search?search=${encodeURIComponent(title.name)}` : null;
  }

  wikipediaSearchUrl(): string | null {
    const title = this.title();
    if (!title) {
      return null;
    }

    const query = this.displayYear() ? `${title.name} ${this.displayYear()}` : title.name;
    return `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(query)}`;
  }

  changeStatus(status: WatchStatus) {
    if (this.statusPending() || status === this.status()) {
      return;
    }

    this.statusPending.set(true);
    this.watchlist.updateStatus(this.titleId, status).subscribe({
      next: () => {
        this.statusPending.set(false);
        this.status.set(status);
      },
      error: () => {
        this.statusPending.set(false);
        this.error.set("Couldn't update your status - try again.");
      },
    });
  }

  changeRating(rating: number) {
    if (this.ratingPending()) {
      return;
    }

    this.ratingPending.set(true);
    this.ratingService.set(this.titleId, rating).subscribe({
      next: () => {
        this.ratingPending.set(false);
        this.rating.set(rating);
      },
      error: () => {
        this.ratingPending.set(false);
        this.error.set("Couldn't save your rating - try again.");
      },
    });
  }

  clearRating() {
    if (this.ratingPending() || this.rating() === null) {
      return;
    }

    this.ratingPending.set(true);
    this.ratingService.remove(this.titleId).subscribe({
      next: () => {
        this.ratingPending.set(false);
        this.rating.set(null);
      },
      error: () => {
        this.ratingPending.set(false);
        this.error.set("Couldn't clear your rating - try again.");
      },
    });
  }

  toggleReportForm() {
    this.reportFormOpen.update((open) => !open);
  }

  submitReport() {
    const description = this.reportDescription().trim();
    if (!description || this.reportPending()) {
      return;
    }

    this.reportPending.set(true);
    this.reportError.set(null);
    this.titleReports.reportProblem(this.titleId, description, this.reportUrl().trim() || undefined).subscribe({
      next: () => {
        this.reportPending.set(false);
        this.reportSubmitted.set(true);
        this.reportFormOpen.set(false);
        this.reportDescription.set('');
        this.reportUrl.set('');
      },
      error: () => {
        this.reportPending.set(false);
        this.reportError.set("Couldn't send your report - try again.");
      },
    });
  }

  addNote() {
    const body = this.newNoteBody().trim();
    if (!body || this.newNoteSaving()) {
      return;
    }

    this.newNoteSaving.set(true);
    this.notesError.set(null);
    this.notesService.create(this.titleId, body).subscribe({
      next: (note) => {
        this.newNoteSaving.set(false);
        this.newNoteBody.set('');
        this.notes.update((notes) => [note, ...notes]);
      },
      error: () => {
        this.newNoteSaving.set(false);
        this.notesError.set("Couldn't save that note - try again.");
      },
    });
  }

  startEditNote(note: Note) {
    this.editingNoteId.set(note.id);
    this.editingBody.set(note.body);
  }

  cancelEditNote() {
    this.editingNoteId.set(null);
    this.editingBody.set('');
  }

  saveNote(note: Note) {
    const body = this.editingBody().trim();
    if (!body || this.savingNoteId() !== null) {
      return;
    }

    this.savingNoteId.set(note.id);
    this.notesError.set(null);
    this.notesService.update(note.id, body).subscribe({
      next: (updated) => {
        this.savingNoteId.set(null);
        this.editingNoteId.set(null);
        this.notes.update((notes) => notes.map((n) => (n.id === updated.id ? updated : n)));
      },
      error: () => {
        this.savingNoteId.set(null);
        this.notesError.set("Couldn't save that note - try again.");
      },
    });
  }

  deleteNote(note: Note) {
    if (!confirm('Delete this note?')) {
      return;
    }

    this.notesService.remove(note.id).subscribe({
      next: () => this.notes.update((notes) => notes.filter((n) => n.id !== note.id)),
      error: () => this.notesError.set("Couldn't delete that note - try again."),
    });
  }

  seasonEpisodes(season: number): Episode[] {
    return this.episodesBySeason().get(season) ?? [];
  }

  isSeasonLoading(season: number): boolean {
    return this.loadingSeasons().has(season);
  }

  // Every season's section already exists in the DOM (seasonOptions() is
  // known as soon as the title itself loads), so this can always scroll
  // there immediately - if that season hasn't finished loading yet, its
  // section just shows "Loading episodes..." until the sequential loader
  // reaches it.
  jumpToSeason(season: number) {
    this.activeSeason.set(season);
    this.scrollActiveTabIntoView(season);
    document.getElementById(`season-${season}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // The tabs row overflows horizontally once there are enough seasons to
  // bleed past the right margin - keep the active tab visible by sliding
  // the row itself, not just the page, as the user scrolls either way
  // through the episode list. `inline: 'nearest'` scrolls only the row
  // (its own overflow-x:auto), not the page, and only as far as needed.
  private scrollActiveTabIntoView(season: number) {
    document
      .querySelector(`.season-tabs [data-season="${season}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }

  toggleWatched(episode: Episode) {
    if (this.pendingEpisodeId() === episode.id) {
      return;
    }

    const currentlyWatched = this.watchedEpisodeIds().has(episode.id);
    this.pendingEpisodeId.set(episode.id);

    const request = currentlyWatched
      ? this.episodeStatus.markUnwatched(episode.id)
      : this.episodeStatus.markWatched(episode.id);

    request.subscribe({
      next: () => {
        this.pendingEpisodeId.set(null);
        this.watchedEpisodeIds.update((ids) => {
          const next = new Set(ids);
          currentlyWatched ? next.delete(episode.id) : next.add(episode.id);
          return next;
        });
      },
      error: () => {
        this.pendingEpisodeId.set(null);
        this.error.set("Couldn't update that episode - try again.");
      },
    });
  }

  private load() {
    this.loading.set(true);
    this.titles.get(this.titleId).subscribe({
      next: (title) => {
        this.loading.set(false);
        this.title.set(title);
        if (title.type === 'tv' && title.number_of_seasons) {
          this.loadAllSeasons();
        }
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load this title.");
      },
    });

    this.watchlist.getStatus(this.titleId).subscribe((result) => this.status.set(result?.status ?? null));
    this.ratingService.get(this.titleId).subscribe((result) => this.rating.set(result?.rating ?? null));
    this.loadNotes();
  }

  private loadNotes() {
    this.notesLoading.set(true);
    this.notesService.forTitle(this.titleId).subscribe({
      next: (notes) => {
        this.notesLoading.set(false);
        this.notes.set(notes);
      },
      error: () => {
        this.notesLoading.set(false);
        this.notesError.set("Couldn't load your notes.");
      },
    });
  }

  private loadAllSeasons() {
    const seasons = this.seasonOptions();
    this.loadingSeasons.set(new Set(seasons));
    this.setupScrollSpy();

    from(seasons)
      .pipe(
        concatMap((season) => this.loadOneSeason(season)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  // Keeps the season-tabs highlight in sync with whatever section is
  // actually scrolled into view, on top of the explicit highlight
  // jumpToSeason() sets on click. Deferred one tick so the @for over
  // seasonOptions() has rendered the season-section elements to read.
  //
  // Deliberately not IntersectionObserver-by-ratio: near a boundary, two
  // adjacent sections can both read as "most visible" within a tick of
  // each other as you scroll past, so the highlight flickers between
  // them. Scroll position is monotonic instead - exactly one section's
  // top has crossed the container's top at any given scrollTop, so the
  // active tab changes exactly once per boundary crossed, no flicker.
  private setupScrollSpy() {
    setTimeout(() => {
      const container = document.querySelector('.episode-scroll-container');
      if (!container) {
        return;
      }

      const updateActiveSeason = () => {
        const containerTop = container.getBoundingClientRect().top;
        const sections = Array.from(container.querySelectorAll('.season-section'));

        let current = sections[0];
        for (const section of sections) {
          if (section.getBoundingClientRect().top - containerTop <= 16) {
            current = section;
          } else {
            break;
          }
        }

        if (current) {
          const season = Number(current.id.replace('season-', ''));
          if (season !== this.activeSeason()) {
            this.activeSeason.set(season);
            this.scrollActiveTabIntoView(season);
          }
        }
      };

      container.addEventListener('scroll', updateActiveSeason, { passive: true });
      updateActiveSeason();
      this.destroyRef.onDestroy(() => container.removeEventListener('scroll', updateActiveSeason));
    });
  }

  private loadOneSeason(season: number) {
    return this.titles.episodes(this.titleId, season).pipe(
      switchMap((episodes) => {
        this.episodesBySeason.update((bySeason) => new Map(bySeason).set(season, episodes));

        if (episodes.length === 0) {
          return of(void 0);
        }

        return this.episodeStatus.getBatch(episodes.map((episode) => episode.id)).pipe(
          tap((watched) => this.watchedEpisodeIds.update((ids) => new Set([...ids, ...watched]))),
        );
      }),
      catchError(() => {
        this.failedSeasons.update((seasons) => new Set(seasons).add(season));
        return of(void 0);
      }),
      tap(() => {
        this.loadingSeasons.update((seasons) => {
          const next = new Set(seasons);
          next.delete(season);
          return next;
        });
      }),
    );
  }
}

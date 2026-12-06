# StreemTyme Web

The Angular frontend for [StreemTyme](https://www.streemtyme.com) — a personal show/movie tracker (watchlists, episode-level progress, ratings, private notes). Also the codebase Capacitor wraps for the iOS/Android apps.

This is the frontend half of a two-repo project. The backend is [`streemtyme-api`](https://github.com/lawthorn101/streemtyme-api) — a Laravel API, deployed separately to `api.streemtyme.com`. See that repo's [Architecture section](https://github.com/lawthorn101/streemtyme-api#architecture-separate-repo-separate-origin) for why they're split rather than a monorepo.

## Status

Active development, live in production at [www.streemtyme.com](https://www.streemtyme.com). Auth (register/login/logout, Google sign-in), search + title detail, a watchlist (track, change status, filter by watch status and by streaming service), private per-user notes on a title, logged-in users reporting a problem with a listing or requesting a show that isn't in the database yet, and an admin dashboard (`/admin` - manage filter providers including their domain lists, curated title links, and review submitted reports/requests) are all built. Not yet built: the Capacitor-wrapped mobile app.

## Stack

| Layer | Choice |
|---|---|
| Framework | Angular (standalone components, signals) |
| Mobile | Capacitor — wraps this same codebase for iOS/Android |
| API | [`streemtyme-api`](https://github.com/lawthorn101/streemtyme-api), consumed over HTTPS at `api.streemtyme.com` |
| Auth | Sanctum bearer tokens (see `src/app/core/services/auth.ts`), attached to every request via a functional `HttpInterceptor` |

## Admin dashboard

A lazy-loaded `/admin` section (`src/app/pages/admin/`) - its own JS
chunk, never fetched by a non-admin visitor - gives the admin account a UI
over backend-curated tables and submitted feedback: **Filter Providers**
(the ordered list of streaming services offered as a watchlist filter,
plus the `domains` list each one auto-detects from a submitted URL),
**Title Links** (manually-curated deep links into a title on a specific
provider), and **Reports** (user-submitted problem reports and show
requests awaiting review).

- Gated by `adminGuard` (`src/app/core/guards/admin-guard.ts`), checked on
  top of the existing `authGuard` - a non-admin bounces to `/`. The real
  enforcement is server-side (the API's `admin` Sanctum ability); this
  guard only keeps the UI from rendering before its API calls would 403.
- `AdminShell` (`src/app/pages/admin/admin-shell/`) is its own sidebar +
  topbar layout, separate from the consumer-facing `AppShell`. Visually
  referenced against [BootstrapMade's EasyAdmin
  template](https://bootstrapmade.com/easy-admin-bootstrap-admin-html-template/)
  but hand-built as Angular components against this app's own Bootstrap
  5 + CSS-variable theme (`src/styles.scss`) - EasyAdmin is plain
  HTML/CSS/jQuery, not an Angular component library, so it was a design
  reference only, never a dependency.
- `AdminFilterProviders`/`AdminTitleLinks` services
  (`src/app/core/services/admin-*.ts`) are the admin-only counterparts to
  the read-only `FilterProviders` service everyone else uses - full CRUD
  against `/api/admin/*` instead of just listing the active subset.
- The Title Links "Add Link" title picker searches our own cached catalog
  first; if nothing matches, it falls back to a live TMDB search (reusing
  the regular `Titles` service's `search()`/`import()` - same endpoints
  any logged-in user's search bar uses) with an "Import" button, so an
  admin can pull an untracked show or movie into the catalog and link it
  in one flow, no server access required.
- Title Links also has a **bulk import** panel for pasting many
  `Title | Provider | URL` lines (optionally `Title (Year)` to disambiguate
  same-name titles) at once - each line runs through the identical
  catalog-then-TMDB lookup as the single-add picker, sequentially
  (`concatMap`, not parallel, to stay gentle on the TMDB API), surfacing
  anything with more than one plausible match for a manual pick instead of
  guessing.
- Filter Providers' table has a **Domains** column (comma-separated input,
  saves on blur) - the hostnames the backend matches a user-submitted URL
  against to auto-detect which service a report/request is about. Purely
  admin-curated, low-volume, no CLI equivalent.
- **Reports** (`src/app/pages/admin/reports/`) lists everything submitted
  through the consumer-facing report-a-problem/request-a-show forms
  (described below), filterable by type and status, with a status
  dropdown (`open`/`resolved`/`rejected`) per row. `AdminTitleReports`
  service (`src/app/core/services/admin-title-reports.ts`).

Two consumer-facing entry points feed that queue, both logged-in only
(`src/app/core/services/title-reports.ts`): a "Report a problem" toggle
form on the title detail page (`src/app/pages/title-detail/`), and a
"Don't see it? Request it" form on the search page
(`src/app/pages/search/`) shown when a search comes back empty.

Also logged-in only: private per-user **notes** on a title
(`src/app/core/services/notes.ts`, surfaced in a "Your Notes" section on
the title detail page) - add, edit, and delete freeform notes for
yourself, title-scoped (the API supports episode-scoped notes too, not
yet surfaced in this UI).

See [`streemtyme-api`'s README](https://github.com/lawthorn101/streemtyme-api#admin-dashboard) and [RUNBOOK](https://github.com/lawthorn101/streemtyme-api/blob/main/RUNBOOK.md#admin-dashboard) for the backend half (the `admin` ability model, how `is_admin` is granted).

## Development server

```bash
ng serve
```

Runs against the live API at `api.streemtyme.com` (see `src/environments/environment.ts`) — there's no local backend to stand up.

## Building

```bash
ng build
```

Static output lands in `dist/streemtyme-web/browser/`, deployed as-is — no Node process runs in production; Apache serves the built files directly, same as any other static site.

## License

No license file is included. All rights reserved — this code is shared for portfolio/review purposes, not for reuse, and the repository does not accept external contributions.

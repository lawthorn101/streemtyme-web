# StreemTyme Web

The Angular frontend for [StreemTyme](https://www.streemtyme.com) — a personal show/movie tracker (watchlists, episode-level progress, ratings, private notes). Also the codebase Capacitor wraps for the iOS/Android apps.

This is the frontend half of a two-repo project. The backend is [`streemtyme-api`](https://github.com/lawthorn101/streemtyme-api) — a Laravel API, deployed separately to `api.streemtyme.com`. See that repo's [Architecture section](https://github.com/lawthorn101/streemtyme-api#architecture-separate-repo-separate-origin) for why they're split rather than a monorepo.

## Status

Early development. Scaffolded with Angular CLI; token-based auth (register/login/logout against the live API) is in place and verified. Everything past that — browsing, tracking, ratings, notes UI — is not yet built.

## Stack

| Layer | Choice |
|---|---|
| Framework | Angular (standalone components, signals) |
| Mobile | Capacitor — wraps this same codebase for iOS/Android |
| API | [`streemtyme-api`](https://github.com/lawthorn101/streemtyme-api), consumed over HTTPS at `api.streemtyme.com` |
| Auth | Sanctum bearer tokens (see `src/app/core/services/auth.ts`), attached to every request via a functional `HttpInterceptor` |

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

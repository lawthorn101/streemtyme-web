import { Service, computed, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Profiles } from './profiles';

const TOKEN_KEY = 'streemtyme_token';
const USER_KEY = 'streemtyme_user';
const HAS_PROFILE_TOKEN_KEY = 'streemtyme_has_profile_token';

export type Theme = 'light' | 'dark';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  theme: Theme;
  is_admin: boolean;
}

interface AuthResponse {
  user: AuthUser;
  token: string;
}

function readStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

@Service()
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly profiles = inject(Profiles);

  private readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly isAuthenticated = computed(() => this.token() !== null);
  readonly user = signal<AuthUser | null>(readStoredUser());

  // Sanctum tokens are opaque strings, not inspectable client-side, so we
  // track separately whether the current token has already been upgraded to
  // carry a "profile:{id}" ability (see ProfileController::mintToken on the
  // backend) rather than trying to decode it.
  private hasProfileToken = localStorage.getItem(HAS_PROFILE_TOKEN_KEY) === 'true';

  // Logged-out visitors get the Aventro comp's own default theme.
  readonly theme = computed<Theme>(() => this.user()?.theme ?? 'dark');

  constructor() {
    effect(() => {
      document.documentElement.setAttribute('data-theme', this.theme());
    });
  }

  currentToken(): string | null {
    return this.token();
  }

  /**
   * Profile-scoped endpoints (tracking status, ratings, notes) need a token
   * minted with a "profile:{id}" ability, not the plain account token login
   * gives you. This is a personal tracker first, so rather than make the
   * user set up a profile up front, we transparently use (or create) their
   * first profile the first time something actually needs one, and upgrade
   * the stored token in place - it keeps the "account" ability too, so it
   * still works for every plain account-scoped request as well.
   */
  ensureProfileToken(): Observable<void> {
    if (this.hasProfileToken) {
      return of(void 0);
    }

    return this.profiles.list().pipe(
      switchMap((profiles) => (profiles.length > 0 ? of(profiles[0]) : this.profiles.create('Me'))),
      switchMap((profile) => this.profiles.mintToken(profile.id)),
      tap(({ token }) => {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(HAS_PROFILE_TOKEN_KEY, 'true');
        this.token.set(token);
        this.hasProfileToken = true;
      }),
      map(() => void 0),
    );
  }

  updateTheme(theme: Theme) {
    return this.http.patch<AuthUser>(`${environment.apiBaseUrl}/user`, { theme }).pipe(
      tap((updatedUser) => {
        localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
        this.user.set(updatedUser);
      }),
    );
  }

  login(email: string, password: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/login`, { email, password })
      .pipe(tap((response) => this.setSession(response)));
  }

  register(name: string, email: string, password: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/register`, { name, email, password })
      .pipe(tap((response) => this.setSession(response)));
  }

  loginWithGoogle(credential: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/auth/google`, { credential })
      .pipe(tap((response) => this.setSession(response)));
  }

  logout() {
    return this.http.post(`${environment.apiBaseUrl}/logout`, {}).pipe(tap(() => this.clearSession()));
  }

  private setSession(response: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    localStorage.removeItem(HAS_PROFILE_TOKEN_KEY);
    this.token.set(response.token);
    this.user.set(response.user);
    this.hasProfileToken = false;
  }

  private clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(HAS_PROFILE_TOKEN_KEY);
    this.token.set(null);
    this.user.set(null);
    this.hasProfileToken = false;
  }
}

import { Service, computed, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { environment } from '../../../environments/environment';

const TOKEN_KEY = 'streemtyme_token';
const USER_KEY = 'streemtyme_user';

export type Theme = 'light' | 'dark';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  theme: Theme;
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

  private readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly isAuthenticated = computed(() => this.token() !== null);
  readonly user = signal<AuthUser | null>(readStoredUser());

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
    this.token.set(response.token);
    this.user.set(response.user);
  }

  private clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.token.set(null);
    this.user.set(null);
  }
}

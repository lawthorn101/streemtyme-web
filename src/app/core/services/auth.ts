import { Service, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { environment } from '../../../environments/environment';

const TOKEN_KEY = 'streemtyme_token';

interface AuthResponse {
  user: { id: number; name: string; email: string };
  token: string;
}

@Service()
export class Auth {
  private readonly http = inject(HttpClient);

  private readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly isAuthenticated = computed(() => this.token() !== null);

  currentToken(): string | null {
    return this.token();
  }

  login(email: string, password: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/login`, { email, password })
      .pipe(tap((response) => this.setToken(response.token)));
  }

  register(name: string, email: string, password: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/register`, { name, email, password })
      .pipe(tap((response) => this.setToken(response.token)));
  }

  logout() {
    return this.http.post(`${environment.apiBaseUrl}/logout`, {}).pipe(tap(() => this.clearToken()));
  }

  private setToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
    this.token.set(token);
  }

  private clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    this.token.set(null);
  }
}

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

/**
 * Gate on top of authGuard - a logged-in non-admin bounces to the
 * watchlist rather than /login, since they *are* authenticated, just not
 * allowed here. The real enforcement is server-side (the 'admin' Sanctum
 * ability, see Controller::tokenAbilities) - this only keeps a non-admin
 * from seeing the admin UI render before its API calls 403.
 */
export const adminGuard: CanActivateFn = () => {
  const auth = inject(Auth);

  return auth.user()?.is_admin ? true : inject(Router).createUrlTree(['/']);
};

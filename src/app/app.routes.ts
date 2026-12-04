import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { Home } from './pages/home/home';
import { Search } from './pages/search/search';
import { TitleDetailPage } from './pages/title-detail/title-detail';
import { AppShell } from './shared/app-shell/app-shell';
import { authGuard } from './core/guards/auth-guard';
import { adminGuard } from './core/guards/admin-guard';

export const routes: Routes = [
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    children: [
      { path: '', component: Home },
      { path: 'search', component: Search },
      { path: 'titles/:id', component: TitleDetailPage },
    ],
  },
  {
    // Lazy-loaded: its own chunk, never fetched by a non-admin visitor.
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./pages/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
];

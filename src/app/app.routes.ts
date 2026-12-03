import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { Home } from './pages/home/home';
import { Search } from './pages/search/search';
import { TitleDetailPage } from './pages/title-detail/title-detail';
import { AppShell } from './shared/app-shell/app-shell';
import { authGuard } from './core/guards/auth-guard';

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
  { path: 'login', component: Login },
  { path: 'register', component: Register },
];

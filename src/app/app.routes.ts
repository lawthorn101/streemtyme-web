import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { Home } from './pages/home/home';
import { Search } from './pages/search/search';
import { TitleDetailPage } from './pages/title-detail/title-detail';
import { authGuard } from './core/guards/auth-guard';

export const routes: Routes = [
  { path: '', component: Home, canActivate: [authGuard] },
  { path: 'search', component: Search, canActivate: [authGuard] },
  { path: 'titles/:id', component: TitleDetailPage, canActivate: [authGuard] },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
];

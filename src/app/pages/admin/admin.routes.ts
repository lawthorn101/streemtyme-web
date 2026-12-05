import { Routes } from '@angular/router';
import { AdminShell } from './admin-shell/admin-shell';
import { Providers } from './providers/providers';
import { Reports } from './reports/reports';
import { TitleLinks } from './title-links/title-links';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminShell,
    children: [
      { path: '', redirectTo: 'providers', pathMatch: 'full' },
      { path: 'providers', component: Providers },
      { path: 'title-links', component: TitleLinks },
      { path: 'reports', component: Reports },
    ],
  },
];

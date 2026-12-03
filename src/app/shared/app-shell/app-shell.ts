import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../../core/services/auth';
import { BrandLogo } from '../brand-logo/brand-logo';
import { ThemeToggle } from '../theme-toggle/theme-toggle';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, BrandLogo, ThemeToggle],
  selector: 'app-shell',
  styleUrl: './app-shell.scss',
  templateUrl: './app-shell.html',
})
export class AppShell {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  readonly user = this.auth.user;

  logout() {
    this.auth.logout().subscribe(() => this.router.navigateByUrl('/login'));
  }
}

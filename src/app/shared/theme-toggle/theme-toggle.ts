import { Component, computed, inject } from '@angular/core';
import { Auth } from '../../core/services/auth';

@Component({
  imports: [],
  selector: 'app-theme-toggle',
  styleUrl: './theme-toggle.scss',
  templateUrl: './theme-toggle.html',
})
export class ThemeToggle {
  private readonly auth = inject(Auth);

  readonly currentTheme = computed(() => this.auth.user()?.theme ?? 'dark');

  toggle() {
    const next = this.currentTheme() === 'dark' ? 'light' : 'dark';
    this.auth.updateTheme(next).subscribe();
  }
}

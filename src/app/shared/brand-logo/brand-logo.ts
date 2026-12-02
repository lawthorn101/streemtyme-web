import { Component, computed, inject, input } from '@angular/core';
import { Auth } from '../../core/services/auth';

@Component({
  imports: [],
  selector: 'app-brand-logo',
  styleUrl: './brand-logo.scss',
  templateUrl: './brand-logo.html',
})
export class BrandLogo {
  private readonly auth = inject(Auth);

  readonly height = input(64);
  readonly src = computed(() => (this.auth.theme() === 'dark' ? '/logo-dark.png' : '/logo-light.png'));
}

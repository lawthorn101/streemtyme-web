import { Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/services/auth';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { GoogleSignIn } from '../../shared/google-sign-in/google-sign-in';

@Component({
  imports: [ReactiveFormsModule, RouterLink, GoogleSignIn, BrandLogo],
  selector: 'app-register',
  styleUrl: './register.scss',
  templateUrl: './register.html',
})
export class Register {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  submit() {
    if (this.form.invalid) {
      return;
    }

    this.submitting.set(true);
    this.error.set(null);

    const { name, email, password } = this.form.getRawValue();

    this.auth.register(name, email, password).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (response) => {
        this.submitting.set(false);
        this.error.set(response.error?.errors?.email?.[0] ?? 'Something went wrong. Please try again.');
      },
    });
  }
}

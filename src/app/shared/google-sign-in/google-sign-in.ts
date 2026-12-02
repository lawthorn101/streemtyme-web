import { AfterViewInit, Component, ElementRef, inject, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../core/services/auth';
import { environment } from '../../../environments/environment';

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccountsId {
  initialize(config: { client_id: string; callback: (response: GoogleCredentialResponse) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

@Component({
  imports: [],
  selector: 'app-google-sign-in',
  styleUrl: './google-sign-in.scss',
  templateUrl: './google-sign-in.html',
})
export class GoogleSignIn implements AfterViewInit, OnDestroy {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  private pollTimer?: ReturnType<typeof setTimeout>;

  ngAfterViewInit() {
    this.waitForGoogle(20);
  }

  ngOnDestroy() {
    clearTimeout(this.pollTimer);
  }

  // The GIS script tag is async, so it's a race against Angular's own view
  // init - on a slow connection the script simply isn't there yet, not
  // blocked. Poll briefly for it instead of giving up after one check.
  private waitForGoogle(attemptsLeft: number) {
    const accountsId = window.google?.accounts?.id;

    if (!accountsId) {
      if (attemptsLeft > 0) {
        this.pollTimer = setTimeout(() => this.waitForGoogle(attemptsLeft - 1), 250);
      }
      return;
    }

    accountsId.initialize({
      client_id: environment.googleClientId,
      callback: (response) => {
        this.auth.loginWithGoogle(response.credential).subscribe({
          next: () => this.router.navigateByUrl('/'),
        });
      },
    });

    accountsId.renderButton(this.elementRef.nativeElement, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      width: 360,
    });
  }
}

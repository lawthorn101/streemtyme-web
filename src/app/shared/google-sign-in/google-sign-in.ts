import { AfterViewInit, Component, ElementRef, inject } from '@angular/core';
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
export class GoogleSignIn implements AfterViewInit {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  ngAfterViewInit() {
    const accountsId = window.google?.accounts?.id;

    // The GIS script is loaded async and can be blocked by an ad blocker or
    // slow network - failing soft here just means no Google button renders;
    // email/password sign-in still works fine.
    if (!accountsId) {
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

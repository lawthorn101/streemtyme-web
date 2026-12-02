import { Component, input } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-brand-logo',
  styleUrl: './brand-logo.scss',
  templateUrl: './brand-logo.html',
})
export class BrandLogo {
  readonly height = input(40);
}

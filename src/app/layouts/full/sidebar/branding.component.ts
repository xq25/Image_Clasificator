import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoreService } from 'src/app/services/core.service';
import { BRAND_FULL_NAME, brandAsset } from 'src/app/brand';

/**
 * Logo de la marca en el menú lateral (docs/diseno/DD-006).
 * Se muestran las dos versiones y el tema decide cuál se ve (.brand-on-light / .brand-on-dark).
 */
@Component({
  selector: 'app-branding',
  imports: [RouterLink],
  template: `
    <a routerLink="/" class="brand-link" [attr.aria-label]="name + ' · inicio'">
      <img [src]="logoOnLight" class="brand-logo brand-on-light" [alt]="name" width="160" height="56" />
      <img [src]="logoOnDark" class="brand-logo brand-on-dark" [alt]="name" width="160" height="56" />
    </a>
  `,
  styles: [`
    .brand-link { display: inline-flex; align-items: center; }
    .brand-logo { height: 56px; width: auto; display: block; }
  `],
})
export class BrandingComponent {
  readonly name = BRAND_FULL_NAME;
  readonly logoOnLight: string;
  readonly logoOnDark: string;

  constructor(private settings: CoreService) {
    const variant = this.settings.getOptions().brandVariant;
    this.logoOnLight = brandAsset('logo', 'light', variant);
    this.logoOnDark = brandAsset('logo', 'dark', variant);
  }
}

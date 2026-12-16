import { Injectable } from '@angular/core';

import { OAuthProviderId } from './oauth-service';

/** Lo que hace falta para completar el primer ingreso con un proveedor (docs/diseno/DD-010). */
export interface PendingOAuthRegistration {
  provider: OAuthProviderId;
  idToken: string;
  email: string;
  name: string;
}

/**
 * Guarda el registro OAuth pendiente solo en memoria, nunca en localStorage ni sessionStorage:
 * el idToken no debe quedar en el navegador. Al recargar se pierde y la página vuelve al login.
 */
@Injectable({
  providedIn: 'root'
})
export class OAuthRegistrationService {
  private pending: PendingOAuthRegistration | null = null;

  set(pending: PendingOAuthRegistration): void {
    this.pending = pending;
  }

  get(): PendingOAuthRegistration | null {
    return this.pending;
  }

  clear(): void {
    this.pending = null;
  }
}

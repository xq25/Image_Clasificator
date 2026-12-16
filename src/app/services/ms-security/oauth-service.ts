import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Auth, AuthProvider, GoogleAuthProvider, GithubAuthProvider, OAuthProvider, signInWithPopup, signOut } from '@angular/fire/auth';
import { environment } from '@environments/environment';
import { AuthResponse } from '@app/services/ms-security/security';
import { ApiResponse } from '@app/models/ms-clasificator/ApiResponse';
import { Session } from '@app/models/Session';
import { PatientProfilePayload } from '@app/models/patient-profile';

export type OAuthProviderId = 'google' | 'github' | 'microsoft';

/** `data` del 202 del login OAuth: el correo no tiene cuenta y falta el registro de paciente. */
export interface OAuthRegistrationRequired {
  registrationRequired: true;
  email: string;
  name: string;
}

export type OAuthLoginResponse = ApiResponse<Session | OAuthRegistrationRequired>;

export function isRegistrationRequired(data: unknown): data is OAuthRegistrationRequired {
  return !!data && typeof data === 'object' && (data as OAuthRegistrationRequired).registrationRequired === true;
}

@Injectable({
  providedIn: 'root'
})
export class OAuthService {
  private auth = inject(Auth);
  private http = inject(HttpClient);

  // =========================
  // FIREBASE — GOOGLE, GITHUB O MICROSOFT
  // =========================
  /**
   * Abre la ventana del proveedor y devuelve el idToken de Firebase, o null si no se pudo.
   * Luego cierra la sesión de Firebase: la app solo usa la sesión de ms-security, y así el navegador
   * no conserva la del proveedor (IndexedDB). El idToken ya emitido sigue sirviendo hasta que vence
   * (docs/diseno/DD-010).
   */
  async getIdToken(provider: OAuthProviderId): Promise<string | null> {
    try {
      const result = await signInWithPopup(this.auth, this.firebaseProvider(provider));
      return await result.user.getIdToken();
    } catch (error) {
      console.error(`Error ${provider} OAuth: `, error);
      return null;
    } finally {
      await signOut(this.auth).catch((error) => console.error('Error al cerrar la sesión de Firebase: ', error));
    }
  }

  private firebaseProvider(provider: OAuthProviderId): AuthProvider {
    switch (provider) {
      case 'google':    return new GoogleAuthProvider();
      case 'github':    return new GithubAuthProvider();
      case 'microsoft': return new OAuthProvider('microsoft.com');
    }
  }

  // =========================
  // BACKEND — LOGIN
  // =========================
  /**
   * 200 con la sesión si el correo ya tiene cuenta; 202 con `registrationRequired` si es
   * su primer ingreso y falta el registro de paciente (docs/diseno/DD-010). 401 si el token no sirve.
   */
  loginOAuth(provider: OAuthProviderId, idToken: string): Observable<OAuthLoginResponse> {
    return this.http.post<OAuthLoginResponse>(
      `${environment.url_backend}/api/public/security/login/oauth/${provider}`,
      { idToken }
    );
  }

  // =========================
  // BACKEND — REGISTRO
  // =========================
  /**
   * Crea el usuario (rol patient) y su ficha de paciente con el idToken del primer ingreso.
   * 201 con la sesión activa; 400 con el motivo; 401 si el idToken venció (dura 1 hora);
   * 503 si ms-clasificator no responde; 429 por el límite de nginx.
   */
  registerOAuth(provider: OAuthProviderId, idToken: string, patient: PatientProfilePayload): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(
      `${environment.url_backend}/api/public/security/register/oauth/${provider}`,
      { idToken, ...patient }
    );
  }
}

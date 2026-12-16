import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Auth, GoogleAuthProvider, GithubAuthProvider, OAuthProvider, signInWithPopup } from '@angular/fire/auth';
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
  // FIREBASE — GOOGLE
  // =========================
  async loginWithGoogle(): Promise<string | null> {
    try {
      const result = await signInWithPopup(this.auth, new GoogleAuthProvider());
      return await result.user.getIdToken();
    } catch (error) {
      console.error('Error Google OAuth: ', error);
      return null;
    }
  }

  // =========================
  // FIREBASE — GITHUB
  // =========================
  async loginWithGithub(): Promise<string | null> {
    try {
      const result = await signInWithPopup(this.auth, new GithubAuthProvider());
      return await result.user.getIdToken();
    } catch (error) {
      console.error('Error GitHub OAuth: ', error);
      return null;
    }
  }

  // =========================
  // FIREBASE — MICROSOFT
  // =========================
  async loginWithMicrosoft(): Promise<string | null> {
    try {
      const result = await signInWithPopup(this.auth, new OAuthProvider('microsoft.com'));
      return await result.user.getIdToken();
    } catch (error) {
      console.error('Error Microsoft OAuth: ', error);
      return null;
    }
  }

  /** Abre la ventana del proveedor y devuelve el idToken de Firebase, o null si no se pudo. */
  getIdToken(provider: OAuthProviderId): Promise<string | null> {
    switch (provider) {
      case 'google':    return this.loginWithGoogle();
      case 'github':    return this.loginWithGithub();
      case 'microsoft': return this.loginWithMicrosoft();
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

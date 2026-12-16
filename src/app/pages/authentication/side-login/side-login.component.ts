import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MaterialModule } from 'src/app/material.module';
import { LoginFormComponent, LoginFormData } from 'src/app/components/login-form/login-form.component';
import { SelectCardComponent, CardItem } from 'src/app/components/select-card/select-card.component';
import { SecurityService } from '@app/services/ms-security/security';
import { OAuthProviderId, OAuthService, isRegistrationRequired } from '@app/services/ms-security/oauth-service';
import { OAuthRegistrationService } from '@app/services/ms-security/oauth-registration.service';
import { environment } from '@environments/environment';
import Swal from 'sweetalert2';
import { BRAND_FULL_NAME, brandAsset } from '@app/brand';
import { CoreService } from '@app/services/core.service';

declare const grecaptcha: any;

@Component({
  selector: 'app-side-login',
  standalone: true,
  imports: [RouterModule, CommonModule, MaterialModule, LoginFormComponent],
  templateUrl: './side-login.component.html',
  styleUrl: './side-login.component.scss',
})
export class AppSideLoginComponent implements OnInit {
  /** Marca (docs/diseno/DD-006). Login y registro son siempre claros. */
  readonly brandName = BRAND_FULL_NAME;
  readonly brandLogo = brandAsset('logo', 'light', inject(CoreService).getOptions().brandVariant);

  // Tarjetas de selección de usuario
  userTypeCards: CardItem[] = [
    {
      id: 'doctor',
      name: 'Doctor',
      value: 'Usuario diferencial',
      icon: 'medical_services'
    },
    {
      id: 'patient',
      name: 'Patient',
      value: 'Usuario prueba',
      icon: 'person'
    }
  ];

  selectedUserType: CardItem | null = null;
  isLoading = false;

  constructor(
    private router: Router,
    private securityService: SecurityService,
    private oAuthService: OAuthService,
    private oAuthRegistration: OAuthRegistrationService
  ) {}

  ngOnInit(): void {
    this.loadRecaptcha();
  }

  // ─── RECAPTCHA ────────────────────────────────────────────

  private loadRecaptcha() {
    if ((window as any).grecaptcha) {
      return;
    }

    const script = document.createElement('script');
    script.src = `https://www.google.com/recaptcha/api.js?render=${environment.captchatkey}`;
    script.id = 'recaptcha-script';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  private removeRecaptcha() {
    const script = document.getElementById('recaptcha-script');
    if (script) {
      script.remove();
    }
    delete (window as any).grecaptcha;
  }

  // ─── SELECCIÓN DE TIPO DE USUARIO ─────────────────────────

  onUserTypeSelected(card: CardItem): void {
    this.selectedUserType = card;
    console.log('Usuario seleccionado:', card);
  }

  // ─── LOGIN CON EMAIL/PASSWORD ─────────────────────────────

  onLoginSubmit(loginData: LoginFormData): void {
    this.isLoading = true;

    // Ejecutar reCAPTCHA v3 y obtener token
    grecaptcha.ready(() => {
      grecaptcha.execute(environment.captchatkey, { action: 'login' }).then((captchaToken: string) => {
        
        // Enviar credenciales + captchaToken al backend
        this.securityService.login(loginData.email, loginData.password, captchaToken).subscribe({
          next: (response) => {
            if (response.data) {
              this.securityService.saveSession(response.data);
            }
            this.removeRecaptcha();
            this.isLoading = false;
            
            Swal.fire('Login exitoso', response.message || 'Has iniciado sesión correctamente', 'success');
            
            // Verificar si requiere 2FA
            this.router.navigate(['/auth/authentication/validate2FA']);
            
          },
          error: (error) => {
            this.isLoading = false;
            console.error('Error de login:', error);
            // 401, 429 (nginx) o 503 (servicio externo caído) traen su mensaje (F-1, F-13)
            Swal.fire('Error de login', error.error?.message || 'Credenciales incorrectas o captcha inválido', 'error');
          }
        });

      });
    });
  }

  // ─── LOGIN CON GOOGLE, GITHUB O MICROSOFT ────────────────

  onGoogleLogin(): void {
    this.loginWithProvider('google', 'Google');
  }

  onGithubLogin(): void {
    this.loginWithProvider('github', 'GitHub');
  }

  loginWithMicrosoft(): void {
    this.loginWithProvider('microsoft', 'Microsoft');
  }

  /**
   * 200: sesión y Panel. 202 (`registrationRequired`): primer ingreso; sin sesión, se guarda
   * el idToken solo en memoria y se piden los datos de paciente (docs/diseno/DD-010).
   */
  private loginWithProvider(provider: OAuthProviderId, label: string): void {
    this.isLoading = true;

    this.oAuthService.getIdToken(provider).then((idToken) => {
      if (!idToken) {
        Swal.fire('Error', `No se pudo obtener el token de ${label}`, 'error');
        this.isLoading = false;
        return;
      }

      this.oAuthService.loginOAuth(provider, idToken).subscribe({
        next: (response) => {
          this.isLoading = false;

          if (isRegistrationRequired(response.data)) {
            const { email, name } = response.data;
            this.oAuthRegistration.set({ provider, idToken, email, name });
            this.removeRecaptcha();
            this.router.navigate(['/auth/complete-registration']);
            return;
          }

          if (response.data) {
            this.securityService.saveSession(response.data);
          }
          this.removeRecaptcha();

          Swal.fire('Login exitoso', response.message || `Has iniciado sesión con ${label}`, 'success');
          this.router.navigate(['/dashboard']);
        },
        error: (error) => {
          this.isLoading = false;
          console.error(`Error OAuth ${label}:`, error);
          Swal.fire('Error de login', error.error?.message || `No se pudo autenticar con ${label}`, 'error');
        }
      });
    });
  }

  // ─── REDIRECCIONAMIENTOS ──────────────────────────────────

  goToRegister(): void {
    this.router.navigate(['/auth/authentication/register']);
  }

  goToForgotPassword(): void {
    this.router.navigate(['/auth/authentication/forgot-password']);
  }
}

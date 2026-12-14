import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { combineLatest } from 'rxjs';
import Swal from 'sweetalert2';
import { SecurityService, PasswordStrength } from '@app/services/ms-security/security';
import { UserService } from '@app/services/ms-security/user-service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule
  ],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss',
})
export class ForgotPasswordComponent implements OnInit {
  // Control de pasos
  // 1 = formulario de correo
  // 2 = correo enviado
  // 3 = restablecer contraseña (viene con token en URL)
  step: number = 1;
  loading: boolean = false;
  resendLoading: boolean = false;
  tokenLoading: boolean = false;
  tokenError: boolean = false;

  // Paso 1 y 2
  emailInput: string = '';
  emailError: string = '';

  // Paso 3
  resetToken: string = '';
  private processedToken: string = '';
  /**
   * Sesión de recuperar contraseña (S-5): solo sirve para `PUT /api/users/{id}/password`.
   * No se guarda como un login (ni localStorage ni tokenSubject) para que el menú y la cabecera no la usen.
   */
  private resetSession: { userId: string; token: string } | null = null;

  formData = {
    password: '',
    confirmPassword: ''
  };

  errors = {
    password: '',
    confirmPassword: ''
  };

  strength: PasswordStrength = {
    level: '',
    text: '',
    percent: 0,
    checks: { length: false, upper: false, lower: false, number: false, special: false },
    error: ''
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    public securityService: SecurityService,
    private userService: UserService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // Soporta token por query (?token=...) y por segmento de ruta (.../forgot-password/:token)
    combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([params, query]) => {
      const token = params.get('token') || query.get('token') || '';
      this.processResetToken(token);
    });
  }

  private processResetToken(token: string): void {
    const normalizedToken = token?.trim();
    if (!normalizedToken || normalizedToken === this.processedToken) return;

    this.processedToken = normalizedToken;
    this.resetToken = normalizedToken;
    this.step = 3;
    this.tokenLoading = true;
    this.tokenError = false;
    this.validateToken(normalizedToken);
  }

  // VALIDAR TOKEN Y GENERAR SESIÓN TEMPORAL
  validateToken(token: string): void {
    // Antes de generar la sesión temporal, se valida que el token sea válido
    this.securityService.getTemporalSession(token).subscribe({
      next: (response) => {
        this.tokenLoading = false;
        this.tokenError = false;
        const userId = response.data?.user?.id;
        const sessionToken = response.data?.token;
        this.resetSession = userId && sessionToken ? { userId, token: sessionToken } : null;
        this.tokenError = !this.resetSession;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.tokenLoading = false;
        if (err.status === 429) {
          Swal.fire('Espera un momento', err.error?.message || 'Demasiados intentos. Inténtalo de nuevo en un momento', 'warning');
        }
        this.tokenError = true;
        this.cdr.detectChanges();
      }
    });
  }

  // PASO 1 — Enviar correo de recuperación
  sendResetEmail(): void {
    this.emailError = this.securityService.validateEmail(this.emailInput);
    if (this.emailError) return;

    this.loading = true;
    // Realizamos el envío del correo únicamente si el correo que ingresó el usuario está en nuestra base de datos
    this.securityService.resetPassword(this.emailInput).subscribe({
      next: () => {
        this.loading = false;
        this.step = 2;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        // Demasiados intentos (nginx, F-13): se avisa y no se avanza
        if (err.status === 429) {
          Swal.fire('Espera un momento', err.error?.message || 'Demasiados intentos. Inténtalo de nuevo en un momento', 'warning');
          this.cdr.detectChanges();
          return;
        }
        // Aun en caso de error mostramos el paso 2 — no revelamos si el correo existe
        this.step = 2;
        this.cdr.detectChanges();
      }
    });
  }

  // PASO 2 — Reenviar correo (Opcional)
  resend(): void {
    this.resendLoading = true;
    this.securityService.resetPassword(this.emailInput).subscribe({
      next: () => {
        this.resendLoading = false;
        Swal.fire('Enviado', 'Te reenviamos las instrucciones a tu correo', 'success');
      },
      error: (err) => {
        this.resendLoading = false;
        if (err.status === 429) {
          Swal.fire('Espera un momento', err.error?.message || 'Demasiados intentos. Inténtalo de nuevo en un momento', 'warning');
          return;
        }
        Swal.fire('Enviado', 'Te reenviamos las instrucciones a tu correo', 'success');
      }
    });
  }

  // Validaciones de contraseña
  validatePassword(): void {
    this.strength = this.securityService.validatePassword(this.formData.password);
    this.errors.password = this.strength.error;
    if (this.formData.confirmPassword) this.validateConfirmPassword();
  }

  validateConfirmPassword(): void {
    this.errors.confirmPassword = this.securityService.validateConfirmPassword(
      this.formData.password,
      this.formData.confirmPassword
    );
  }

  isFormValid(): boolean {
    return (
      this.strength.level === 'strong' &&
      this.errors.password === '' &&
      this.formData.confirmPassword === this.formData.password &&
      this.formData.confirmPassword !== ''
    );
  }

  // PASO 3 — Cambiar contraseña
  changePassword(): void {
    this.validatePassword();
    this.validateConfirmPassword();
    if (!this.isFormValid()) return;

    this.loading = true;

    const reset = this.resetSession;
    if (!reset) {
      Swal.fire('Error', 'Sesión inválida, solicita un nuevo enlace', 'error');
      this.loading = false;
      return;
    }

    // PUT /api/users/{id}/password con el token del enlace (ADR-009, S-5)
    this.userService.changePassword(reset.userId, this.formData.password, reset.token).subscribe({
      next: () => {
        this.loading = false;
        this.resetSession = null;
        Swal.fire('¡Listo!', 'Tu contraseña fue restablecida exitosamente', 'success');
        this.router.navigate(['auth/authentication/side-login']);
      },
      error: (err) => {
        this.loading = false;
        if (err.status === 401) {
          Swal.fire(
            'Enlace expirado',
            'El tiempo para restablecer tu contraseña ha expirado. Solicita un nuevo enlace.',
            'warning'
          );
          this.resetSession = null;
          this.tokenError = true;
        } else {
          Swal.fire('Error', err.error?.message || 'No se pudo actualizar la contraseña, intenta de nuevo', 'error');
        }
        this.cdr.detectChanges();
      }
    });
  }

  // Volver al paso 1
  goBack(): void {
    this.step = 1;
    this.emailInput = '';
    this.emailError = '';
  }
}

import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { MaterialModule } from 'src/app/material.module';
import { SecurityService } from '@app/services/ms-security/security';
import { OAuthService } from '@app/services/ms-security/oauth-service';
import {
  OAuthRegistrationService,
  PendingOAuthRegistration,
} from '@app/services/ms-security/oauth-registration.service';
import {
  emptyPatientProfile,
  emptyPatientProfileErrors,
  toPatientProfilePayload,
  validatePatientProfile,
} from '@app/models/patient-profile';
import { apiErrorMessage } from '@app/models/ms-clasificator/ApiResponse';
import { PatientProfileFieldsComponent } from 'src/app/components/patient-profile-fields/patient-profile-fields.component';
import { BRAND_FULL_NAME, brandAsset } from '@app/brand';
import { CoreService } from '@app/services/core.service';

type FeedbackType = 'info' | 'success' | 'error';

const PROVIDER_LABELS = { google: 'Google', github: 'GitHub', microsoft: 'Microsoft' } as const;

/**
 * Primer ingreso con Google, GitHub o Microsoft: ms-security respondió 202 y falta el registro
 * de paciente (docs/diseno/DD-010). Hasta enviar este formulario no existe el usuario.
 */
@Component({
  selector: 'app-complete-registration',
  standalone: true,
  imports: [CommonModule, MaterialModule, PatientProfileFieldsComponent],
  templateUrl: './complete-registration.component.html',
  styleUrl: '../side-register/side-register.component.scss',
})
export class CompleteRegistrationComponent implements OnInit {
  /** Marca (docs/diseno/DD-006). Login y registro son siempre claros. */
  readonly brandName = BRAND_FULL_NAME;
  readonly brandLogo = brandAsset('logo', 'light', inject(CoreService).getOptions().brandVariant);

  private readonly router = inject(Router);
  private readonly securityService = inject(SecurityService);
  private readonly oAuthService = inject(OAuthService);
  private readonly oAuthRegistration = inject(OAuthRegistrationService);

  pending: PendingOAuthRegistration | null = null;
  providerLabel = '';

  loading = false;
  feedbackMessage = '';
  feedbackType: FeedbackType = 'info';

  profileData = emptyPatientProfile();
  profileErrors = emptyPatientProfileErrors();

  ngOnInit(): void {
    // Solo en memoria: tras recargar o al entrar por la URL no hay datos y se vuelve al login
    this.pending = this.oAuthRegistration.get();
    if (!this.pending) {
      this.router.navigate(['/auth/login']);
      return;
    }
    this.providerLabel = PROVIDER_LABELS[this.pending.provider];
  }

  register(): void {
    if (this.loading || !this.pending) {
      return;
    }

    this.feedbackMessage = '';
    if (!validatePatientProfile(this.profileData, this.profileErrors)) {
      // Los mat-error de los campos no se ven (ngModel sin validadores): se avisa el primero arriba
      const firstError = Object.values(this.profileErrors).find((e) => !!e);
      this.showFeedback(firstError || 'Revisa los datos del formulario', 'error');
      return;
    }

    const { provider, idToken } = this.pending;
    this.loading = true;
    this.oAuthService.registerOAuth(provider, idToken, toPatientProfilePayload(this.profileData)).subscribe({
      next: (response) => {
        this.loading = false;

        if (!response.success || !response.data) {
          this.showFeedback(response.message || 'No se pudo completar el registro.', 'error');
          return;
        }

        this.oAuthRegistration.clear();
        this.securityService.saveSession(response.data);
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.loading = false;

        if (error?.status === 401) {
          // El idToken venció (dura 1 hora) o no es válido: hay que volver a entrar con el proveedor
          this.oAuthRegistration.clear();
          Swal.fire(
            'Vuelve a iniciar sesión',
            `Tu ingreso con ${this.providerLabel} venció. Entra de nuevo para completar el registro.`,
            'warning',
          );
          this.router.navigate(['/auth/login']);
          return;
        }

        if (error?.status === 503) {
          this.showFeedback('El servicio no responde en este momento. Intenta más tarde.', 'error');
          return;
        }

        // 400 (documento repetido, fecha inválida, correo ya registrado…) y 429 traen su mensaje
        this.showFeedback(apiErrorMessage(error, 'No se pudo completar el registro.'), 'error');
      },
    });
  }

  cancel(): void {
    this.oAuthRegistration.clear();
    this.router.navigate(['/auth/login']);
  }

  private showFeedback(message: string, type: FeedbackType): void {
    this.feedbackMessage = message;
    this.feedbackType = type;
  }
}

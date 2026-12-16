import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

import { MaterialModule } from 'src/app/material.module';
import { SecurityService, PasswordStrength } from '@app/services/ms-security/security';
import { RegisterRequest } from '@app/models/RegisterRequest';
import { User } from '@app/models/User';
import {
	emptyPatientProfile,
	emptyPatientProfileErrors,
	toPatientProfilePayload,
	validatePatientProfile,
} from '@app/models/patient-profile';
import { PatientProfileFieldsComponent } from 'src/app/components/patient-profile-fields/patient-profile-fields.component';
import { BRAND_FULL_NAME, brandAsset } from '@app/brand';
import { CoreService } from '@app/services/core.service';

type FeedbackType = 'info' | 'success' | 'error';

@Component({
	selector: 'app-side-register',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, MaterialModule, PatientProfileFieldsComponent],
	templateUrl: './side-register.component.html',
	styleUrl: './side-register.component.scss',
})
export class AppSideRegisterComponent {
  /** Marca (docs/diseno/DD-006). Login y registro son siempre claros. */
  readonly brandName = BRAND_FULL_NAME;
  readonly brandLogo = brandAsset('logo', 'light', inject(CoreService).getOptions().brandVariant);

	loading = false;
	hidePassword = true;
	hideConfirmPassword = true;

	emailInput = '';

	feedbackMessage = '';
	feedbackType: FeedbackType = 'info';

	formData = {
		name: '',
		password: '',
		confirmPassword: ''
	};

	/** Datos del paciente: van en la misma petición de registro (ADR-016, docs/diseno/DD-010). */
	profileData = emptyPatientProfile();
	profileErrors = emptyPatientProfileErrors();

	errors = {
		email: '',
		name: '',
		password: '',
		confirmPassword: ''
	};

	strength: PasswordStrength = {
		level: '',
		text: '',
		percent: 0,
		checks: {
			length: false,
			upper: false,
			lower: false,
			number: false,
			special: false
		},
		error: ''
	};

	constructor(
		private router: Router,
		public securityService: SecurityService,
	) {}

	togglePasswordVisibility(): void {
		this.hidePassword = !this.hidePassword;
	}

	toggleConfirmPasswordVisibility(): void {
		this.hideConfirmPassword = !this.hideConfirmPassword;
	}

	goToLogin(): void {
		this.router.navigate(['/auth/authentication/login']);
	}

	validateEmail(): void {
		this.errors.email = this.securityService.validateEmail(this.emailInput.trim());
	}

	validateName(): void {
		this.errors.name = this.securityService.validateName(this.formData.name.trim());
	}

	validatePassword(): void {
		this.strength = this.securityService.validatePassword(this.formData.password);
		this.errors.password = this.strength.error;

		if (this.formData.confirmPassword) {
			this.validateConfirmPassword();
		}
	}

	validateConfirmPassword(): void {
		this.errors.confirmPassword = this.securityService.validateConfirmPassword(
			this.formData.password,
			this.formData.confirmPassword,
		);
	}

	private isFormValid(): boolean {
		this.validateEmail();
		this.validateName();
		this.validatePassword();
		this.validateConfirmPassword();
		const profileValid = validatePatientProfile(this.profileData, this.profileErrors);

		return (
			!this.errors.email &&
			!this.errors.name &&
			!this.errors.password &&
			!this.errors.confirmPassword &&
			this.strength.level === 'strong' &&
			profileValid
		);
	}

	/**
	 * Registro en una sola petición (ADR-016): usuario y paciente juntos. Si algo falla
	 * (400 con el motivo, 503 si ms-clasificator no responde) no queda nada creado y se puede reintentar.
	 */
	register(): void {
		if (this.loading) {
			return;
		}

		this.feedbackMessage = '';
		if (!this.isFormValid()) {
			// Los mat-error de los campos no se ven (ngModel sin validadores): se avisa el primero arriba
			const firstError = [...Object.values(this.errors), ...Object.values(this.profileErrors)].find((e) => !!e)
				|| (this.strength.level !== 'strong' ? 'La contraseña no cumple todos los requisitos' : '');
			this.showFeedback(firstError || 'Revisa los datos del formulario', 'error');
			return;
		}

		const request: RegisterRequest = {
			user: {
				name: this.formData.name.trim(),
				email: this.emailInput.trim(),
				password: this.formData.password
			} as User,
			patient: toPatientProfilePayload(this.profileData)
		};

		this.loading = true;
		this.securityService.register(request).subscribe({
			next: (response) => {
				this.loading = false;

				if (!response.success || !response.data) {
					this.showFeedback(response.message || 'No se pudo completar el registro.', 'error');
					return;
				}

				this.securityService.saveSession(response.data);
				this.showFeedback('Registro completado con éxito.', 'success');
				this.router.navigate(['/dashboard']);
			},
			error: (error) => {
				this.loading = false;
				this.showFeedback(this.extractErrorMessage(error), 'error');
			}
		});
	}

	private showFeedback(message: string, type: FeedbackType): void {
		this.feedbackMessage = message;
		this.feedbackType = type;
	}

	private extractErrorMessage(error: any): string {
		return (
			error?.error?.message ||
			error?.error?.errors?.message ||
			error?.message ||
			'Ocurrio un error inesperado. Intentalo de nuevo.'
		);
	}
}

import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

import { MaterialModule } from 'src/app/material.module';
import { SecurityService, PasswordStrength } from '@app/services/ms-security/security';
import { RegisterRequest } from '@app/models/RegisterRequest';
import { User } from '@app/models/User';
import { Sex } from '@app/models/ms-clasificator/Patient/Patient';
import { DOCUMENT_TYPES, DOCUMENT_NUMBER_PATTERN, DocumentType, joinDocument } from '@app/models/document-id';
import { BRAND_FULL_NAME, brandAsset } from '@app/brand';
import { CoreService } from '@app/services/core.service';

type FeedbackType = 'info' | 'success' | 'error';

@Component({
	selector: 'app-side-register',
	standalone: true,
	imports: [CommonModule, FormsModule, RouterModule, MaterialModule],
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

	/** Datos del paciente: van en la misma petición de registro (ADR-016). */
	profileData = {
		documentType: 'CC' as DocumentType,
		documentNumber: '',
		dob: '',          // yyyy-MM-dd, del <input type="date">
		sex: '' as Sex | '',
	};

	readonly documentTypes = DOCUMENT_TYPES;

	readonly sexOptions = [
		{ value: Sex.FEMALE,   label: 'Femenino' },
		{ value: Sex.MALE,     label: 'Masculino' },
		{ value: Sex.INTERSEX, label: 'Intersexual' },
	];

	/** Hoy, para el máximo del selector de fecha. */
	readonly today = this.toIsoDate(new Date());

	errors = {
		email: '',
		name: '',
		password: '',
		confirmPassword: '',
		document: '',
		dob: '',
		sex: ''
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

	validateDocument(): void {
		const number = this.profileData.documentNumber.trim();
		if (!number) {
			this.errors.document = 'El número de documento es requerido';
			return;
		}

		if (!DOCUMENT_NUMBER_PATTERN.test(number)) {
			this.errors.document = 'El número de documento debe tener solo números, de 6 a 11 dígitos';
			return;
		}

		this.errors.document = '';
	}

	validateDob(): void {
		const dob = this.profileData.dob;
		if (!dob) {
			this.errors.dob = 'La fecha de nacimiento es requerida';
			return;
		}

		if (dob > this.today) {
			this.errors.dob = 'La fecha no puede ser futura';
			return;
		}

		const oldest = new Date();
		oldest.setFullYear(oldest.getFullYear() - 120);
		if (dob < this.toIsoDate(oldest)) {
			this.errors.dob = 'La fecha no puede ser de hace más de 120 años';
			return;
		}

		this.errors.dob = '';
	}

	validateSex(): void {
		this.errors.sex = this.profileData.sex ? '' : 'Selecciona el sexo';
	}

	private isFormValid(): boolean {
		this.validateEmail();
		this.validateName();
		this.validatePassword();
		this.validateConfirmPassword();
		this.validateDocument();
		this.validateDob();
		this.validateSex();

		return (
			!this.errors.email &&
			!this.errors.name &&
			!this.errors.password &&
			!this.errors.confirmPassword &&
			this.strength.level === 'strong' &&
			!this.errors.document &&
			!this.errors.dob &&
			!this.errors.sex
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
			const firstError = Object.values(this.errors).find((e) => !!e)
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
			patient: {
				document: joinDocument(this.profileData.documentType, this.profileData.documentNumber),
				dob: this.profileData.dob,
				sex: this.profileData.sex as Sex,
			}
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

	private toIsoDate(date: Date): string {
		const m = String(date.getMonth() + 1).padStart(2, '0');
		const d = String(date.getDate()).padStart(2, '0');
		return `${date.getFullYear()}-${m}-${d}`;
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

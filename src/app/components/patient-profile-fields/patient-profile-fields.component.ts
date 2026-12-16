import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MaterialModule } from 'src/app/material.module';
import { DOCUMENT_TYPES } from '@app/models/document-id';
import {
  PatientProfileErrors,
  PatientProfileForm,
  SEX_OPTIONS,
  toIsoDate,
  validateDob,
  validateDocumentNumber,
  validateSex,
} from '@app/models/patient-profile';

/**
 * Campos de paciente de los formularios de registro: tipo y número de documento,
 * fecha de nacimiento y sexo (docs/diseno/DD-010). Edita `profile` y deja los mensajes
 * en `errors`; el formulario que lo usa valida todo con `validatePatientProfile` al enviar.
 */
@Component({
  selector: 'app-patient-profile-fields',
  standalone: true,
  imports: [FormsModule, MaterialModule],
  templateUrl: './patient-profile-fields.component.html',
  styleUrl: './patient-profile-fields.component.scss',
})
export class PatientProfileFieldsComponent {
  @Input({ required: true }) profile!: PatientProfileForm;
  @Input({ required: true }) errors!: PatientProfileErrors;

  readonly documentTypes = DOCUMENT_TYPES;
  readonly sexOptions = SEX_OPTIONS;

  /** Hoy, para el máximo del selector de fecha. */
  readonly today = toIsoDate(new Date());

  validateDocument(): void {
    this.errors.document = validateDocumentNumber(this.profile.documentNumber);
  }

  validateDob(): void {
    this.errors.dob = validateDob(this.profile.dob);
  }

  validateSex(): void {
    this.errors.sex = validateSex(this.profile.sex);
  }
}

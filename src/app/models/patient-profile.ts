import { Sex } from './ms-clasificator/Patient/Patient';
import { DOCUMENT_NUMBER_PATTERN, DocumentType, joinDocument } from './document-id';

/**
 * Datos de paciente que se piden al registrarse (ADR-016): en el registro con contraseña
 * y al completar el primer ingreso con Google, GitHub o Microsoft (docs/diseno/DD-010).
 */
export interface PatientProfileForm {
  documentType: DocumentType;
  documentNumber: string;
  dob: string;          // yyyy-MM-dd, del <input type="date">
  sex: Sex | '';
}

export interface PatientProfileErrors {
  document: string;
  dob: string;
  sex: string;
}

/** Lo que reciben ms-security y ms-clasificator: documento unido, fecha yyyy-MM-dd y enum Sex. */
export interface PatientProfilePayload {
  document: string;
  dob: string;
  sex: Sex;
}

export const SEX_OPTIONS = [
  { value: Sex.FEMALE,   label: 'Femenino' },
  { value: Sex.MALE,     label: 'Masculino' },
  { value: Sex.INTERSEX, label: 'Intersexual' },
] as const;

export function emptyPatientProfile(): PatientProfileForm {
  return { documentType: 'CC', documentNumber: '', dob: '', sex: '' };
}

export function emptyPatientProfileErrors(): PatientProfileErrors {
  return { document: '', dob: '', sex: '' };
}

/** Fecha local en yyyy-MM-dd (sin pasar por UTC). */
export function toIsoDate(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function validateDocumentNumber(documentNumber: string): string {
  const number = documentNumber.trim();
  if (!number) {
    return 'El número de documento es requerido';
  }
  if (!DOCUMENT_NUMBER_PATTERN.test(number)) {
    return 'El número de documento debe tener solo números, de 6 a 11 dígitos';
  }
  return '';
}

export function validateDob(dob: string): string {
  if (!dob) {
    return 'La fecha de nacimiento es requerida';
  }
  if (dob > toIsoDate(new Date())) {
    return 'La fecha no puede ser futura';
  }
  const oldest = new Date();
  oldest.setFullYear(oldest.getFullYear() - 120);
  if (dob < toIsoDate(oldest)) {
    return 'La fecha no puede ser de hace más de 120 años';
  }
  return '';
}

export function validateSex(sex: Sex | ''): string {
  return sex ? '' : 'Selecciona el sexo';
}

/** Valida los tres campos, deja los mensajes en `errors` y dice si todo está bien. */
export function validatePatientProfile(profile: PatientProfileForm, errors: PatientProfileErrors): boolean {
  errors.document = validateDocumentNumber(profile.documentNumber);
  errors.dob = validateDob(profile.dob);
  errors.sex = validateSex(profile.sex);
  return !errors.document && !errors.dob && !errors.sex;
}

/** Úsalo después de `validatePatientProfile`. */
export function toPatientProfilePayload(profile: PatientProfileForm): PatientProfilePayload {
  return {
    document: joinDocument(profile.documentType, profile.documentNumber),
    dob: profile.dob,
    sex: profile.sex as Sex,
  };
}

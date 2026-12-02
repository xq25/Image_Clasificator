import { MedicalDiagnostic } from "@models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic";
import { ImageDiagnostic } from "../ImageDiagnostic/ImageDiagnostic";

/** Sub-diagnóstico de una clasificación (listados) */
export interface ImageDoctorDiagnostics {
  id?: number;
  imageDiagnosticId: number;
  medicalDiagnostic: MedicalDiagnostic;
}

/** Detalle de un sub-diagnóstico (por id y respuesta del POST) */
export interface ImageDoctorDiagnosticsExtended {
  id?: number;
  imageDiagnostic: ImageDiagnostic;
  medicalDiagnostic: MedicalDiagnostic;
}

/** Cuerpo de POST /api/image-doctor-diagnostics → ClassificationDiagnosisCreateDTO */
export interface ClassificationDiagnosisCreateDTO {
  imageDiagnosticId: number;
  medicalDiagnosticId: number;
}

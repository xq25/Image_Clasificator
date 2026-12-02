import { MedicalImg } from "@models/ms-clasificator/MedicalImage/MedicalImg";
import { Doctor } from "@app/models/ms-clasificator/Doctor/Doctor";
import { MedicalDiagnostic } from "@models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic";

/** Resumen de una clasificación (listados) → ImageDiagnosticSummaryDTO */
export interface ImageDiagnostic {
  id?: number;
  doctorId?: number;
  medicalImageId?: number;
  diagnosticDate: Date | string;
  datasetCategoryId?: number;
}

/** Categoría hacia la que se deslizó la imagen. */
export interface ClassificationCategory {
  id: number;
  name: string;
  numValue: number;
}

/** Detalle de una clasificación (por id y respuesta del POST) → ImageDiagnosticResponseDTO */
export interface ImageDiagnosticExtended {
  id?: number;
  doctor: Doctor;
  medicalImg: MedicalImg;
  diagnosticDate: Date | string;
  datasetCategory: ClassificationCategory;
  /** Definición de la categoría vigente al deslizar: los únicos sub-diagnósticos permitidos. */
  diagnostics: MedicalDiagnostic[];
}

/** Cuerpo del deslizamiento: POST /api/image-diagnostics → ImageClassificationCreateDTO */
export interface ImageClassificationCreateDTO {
  doctorId: number;
  medicalImgId: number;
  datasetCategoryId: number;
}

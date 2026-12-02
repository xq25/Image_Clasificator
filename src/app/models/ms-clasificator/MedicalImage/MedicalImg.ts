import { MedicalImageType } from "@models/ms-clasificator/MedicalImageType/MedicalImageType";
import { ClinicalRecord } from "@models/ms-clasificator/ClinicalRecord/ClinicalRecord";

/** Resumen de una imagen (listados, sin URL) → MedicalImgSummaryDTO */
export interface MedicalImg {
  id?: number;
  imageKey: string;
  /** URL pre-firmada de MinIO (7 días). Solo en el detalle por id. */
  imageUrl?: string;
  provider: string;
  contentType?: string;
  medicalImageTypeName?: string;
  /** false = el tipo de imagen está retirado. */
  medicalImageTypeActive?: boolean;
  fileSize?: number;
  createdAt?: Date | string;
  /** false = imagen retirada (soft delete); sus clasificaciones quedan congeladas. */
  active?: boolean;
}

/** Detalle de una imagen por id → MedicalImgResponseDTO */
export interface MedicalImgExtended extends MedicalImg {
  medicalImageType: MedicalImageType;
  clinicalRecord?: ClinicalRecord;
}

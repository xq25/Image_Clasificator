import { EvaluationArea } from "@models/ms-clasificator/EvaluationArea/EvaluationArea";

export interface MedicalImageType {
  id?: number;
  name: string;
  /** false = retirado (soft delete). Solo se ve por id; los listados traen solo activos. */
  active?: boolean;
}
export interface MedicalImageTypeExtended extends MedicalImageType {
  evaluationArea: EvaluationArea;
}

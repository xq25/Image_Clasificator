export interface MedicalDiagnostic {
  id?: number;
  diagnosticCode: string;
  diagnosticName: string;
  /** false = retirado (soft delete). Solo se ve por id; los listados traen solo activos. */
  active?: boolean;
}

export interface MedicalDiagnosticExtended extends MedicalDiagnostic {
  parentDiagnostic?: MedicalDiagnostic;
}

/**
 * Soft delete (ADR-011/013): Dataset, DatasetCategory, CategoryDiagnostic, MedicalImageType,
 * MedicalDiagnostic y MedicalImage no se borran, se retiran con su DELETE.
 * Los listados solo traen activos; por id se ven con `active: false`.
 */
export interface SoftDeletable {
  active?: boolean;
}

export function isRetired(entity: SoftDeletable | null | undefined): boolean {
  return entity?.active === false;
}

/** Chip de estado para app-entity-detail (BadgeConfig). */
export function activeBadge(entity: SoftDeletable | null | undefined): { label: string; color: 'success' | 'danger' } {
  return isRetired(entity)
    ? { label: 'Retirado', color: 'danger' }
    : { label: 'Activo', color: 'success' };
}

/** Texto común de la confirmación de retiro. */
export const RETIRE_SUBMESSAGE =
  'Dejará de aparecer en los listados y no podrá usarse en nada nuevo. Se conserva el histórico (clasificaciones y definiciones).';

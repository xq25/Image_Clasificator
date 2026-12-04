import { PermissionRequirement } from '@app/services/ms-security/permission-check.service';

/** Sección del menú lateral (docs/diseno/DD-007). */
export interface SidebarSection {
  navCap: NavCap;
  routes: SidebarRoute[];
}

/** Entrada del menú lateral. */
export interface SidebarRoute {
  displayName: string;
  /** Nombre de un ícono de Material Icons (DD-005). */
  iconName?: string;
  route?: string;
  /** Permiso de ms-security necesario para ver la entrada. Sin él, la entrada siempre se ve. */
  requires?: PermissionRequirement;
  disabled?: boolean;
  /** Texto corto a la derecha (p. ej. "Sin dataset"). */
  hint?: string;
  /** Si está, el ítem muestra el contador de imágenes pendientes de ese tipo de imagen. */
  pendingImageTypeId?: number;
  children?: SidebarRoute[];
}

export enum NavCap {
  HOME = 'Inicio',
  CLASSIFICATION = 'Clasificación',
  PATIENT = 'Mi salud',
  CLINICAL = 'Gestión clínica',
  CATALOGS = 'Catálogos y datasets',
  SECURITY = 'Seguridad',
}

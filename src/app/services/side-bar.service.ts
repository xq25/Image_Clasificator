import { Injectable, signal } from '@angular/core';
import { Observable, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, startWith, switchMap, tap } from 'rxjs/operators';

import { NavCap, SidebarRoute, SidebarSection } from '@app/models/sideBarRules';
import { SecurityService } from '@app/services/ms-security/security';
import { PermissionCheckService } from '@app/services/ms-security/permission-check.service';
import { InternalServicesService } from '@app/services/ms-clasificator/internal-services.service';
import { PatientService } from '@app/services/ms-clasificator/patient.service';
import { ClassificationOverviewService } from '@app/services/ms-clasificator/classification-overview.service';

/**
 * Catálogo de entradas del menú (docs/diseno/DD-007).
 * Cada entrada con `requires` solo se muestra si ms-security concede ese permiso al usuario.
 * Para agregar una pantalla: sumar aquí su ruta, su ícono (Material Icons) y el endpoint GET que lista.
 */
const MENU: SidebarSection[] = [
  {
    navCap: NavCap.HOME,
    routes: [
      { displayName: 'Panel', iconName: 'dashboard', route: '/dashboard' },
      { displayName: 'Mi perfil', iconName: 'account_circle', route: '/profile' },
    ],
  },
  {
    navCap: NavCap.CLINICAL,
    routes: [
      { displayName: 'Pacientes', iconName: 'personal_injury', route: '/patients/list', requires: { url: '/api/patients', method: 'GET' } },
      { displayName: 'Doctores', iconName: 'medical_services', route: '/doctors/list', requires: { url: '/api/doctors', method: 'GET' } },
      { displayName: 'Áreas de evaluación', iconName: 'account_tree', route: '/evaluation-areas/list', requires: { url: '/api/evaluation-areas', method: 'GET' } },
    ],
  },
  {
    navCap: NavCap.CATALOGS,
    routes: [
      { displayName: 'Diagnósticos CIE-10', iconName: 'menu_book', route: '/medical-diagnostics/list', requires: { url: '/api/medical-diagnostics', method: 'GET' } },
      { displayName: 'Tipos de imagen y datos clínicos', iconName: 'biotech', route: '/system-data/list', requires: { url: '/api/medical-image-types', method: 'GET' } },
      { displayName: 'Datasets', iconName: 'dataset', route: '/datasets/list', requires: { url: '/api/datasets', method: 'GET' } },
    ],
  },
  {
    navCap: NavCap.SECURITY,
    routes: [
      { displayName: 'Usuarios', iconName: 'group', route: '/users/list', requires: { url: '/api/users', method: 'GET' } },
      { displayName: 'Roles', iconName: 'admin_panel_settings', route: '/roles/list', requires: { url: '/api/roles', method: 'GET' } },
      { displayName: 'Permisos', iconName: 'vpn_key', route: '/permissions/list', requires: { url: '/api/permissions', method: 'GET' } },
    ],
  },
];

/** Posición de las secciones dinámicas: después de Inicio. */
const DYNAMIC_AFTER = NavCap.HOME;

@Injectable({ providedIn: 'root' })
export class SideBarService {
  /** Últimas secciones calculadas; las usa también el buscador "Ir a…" del header (DD-007). */
  readonly sections = signal<SidebarSection[]>([]);
  private lastToken: string | null = null;

  constructor(
    private securityService: SecurityService,
    private permissions: PermissionCheckService,
    private internalService: InternalServicesService,
    private patientService: PatientService,
    private overview: ClassificationOverviewService,
  ) {}

  /**
   * Secciones visibles para el usuario actual. Nunca falla: ante errores devuelve lo que pudo resolver.
   * Emite en dos tiempos: primero las secciones por permisos y luego, cuando terminan de cargar,
   * las de clasificación y paciente (que dependen de varias consultas encadenadas).
   */
  getSideBarSections(): Observable<SidebarSection[]> {
    const userId = this.securityService.getCurrentSession()?.user?.id;
    const token = this.securityService.activeToken;
    if (token !== this.lastToken) { this.overview.clear(); this.lastToken = token; }

    if (!userId) return of(this.filterByPermissions(new Map()).filter((s) => s.navCap === NavCap.HOME));

    const required = MENU.flatMap((s) => s.routes).map((r) => r.requires).filter((r) => !!r);

    return combineLatest({
      allowed: this.permissions.canAll(required, token).pipe(catchError(() => of(new Map<string, boolean>()))),
      dynamic: this.resolveDynamicSections(userId).pipe(startWith([] as SidebarSection[])),
    }).pipe(
      map(({ allowed, dynamic }) => {
        const base = this.filterByPermissions(allowed);
        const at = base.findIndex((s) => s.navCap === DYNAMIC_AFTER) + 1;
        return [...base.slice(0, at), ...dynamic, ...base.slice(at)];
      }),
      tap((sections) => this.sections.set(sections)),
    );
  }

  private filterByPermissions(allowed: Map<string, boolean>): SidebarSection[] {
    return MENU
      .map((section) => ({
        ...section,
        routes: section.routes.filter((r) => !r.requires || allowed.get(`${r.requires.method} ${r.requires.url}`) === true),
      }))
      .filter((section) => section.routes.length > 0);
  }

  // ── Secciones que dependen de quién es el usuario (doctor / paciente) ───────

  private resolveDynamicSections(userId: string): Observable<SidebarSection[]> {
    const isDoctor$ = this.internalService.existRelationWithDoctor(userId).pipe(catchError(() => of(false)));
    const isPatient$ = this.internalService.existRelationWithPatient(userId).pipe(catchError(() => of(false)));

    return forkJoin({ isDoctor: isDoctor$, isPatient: isPatient$ }).pipe(
      switchMap(({ isDoctor, isPatient }) =>
        forkJoin({
          doctor: isDoctor ? this.resolveClassificationSection(userId) : of(null),
          patient: isPatient ? this.resolvePatientSection(userId) : of(null),
        }),
      ),
      map(({ doctor, patient }) => [doctor, patient].filter((s): s is SidebarSection => !!s)),
      catchError(() => of([] as SidebarSection[])),
    );
  }

  private resolvePatientSection(userId: string): Observable<SidebarSection | null> {
    return this.patientService.findByUserId(userId).pipe(
      map((res) => {
        const document = res?.data?.document;
        if (!document) return null;
        return {
          navCap: NavCap.PATIENT,
          routes: [{ displayName: 'Mis visitas médicas', iconName: 'event_note', route: `/clinical-records/patient/${document}/records` }],
        };
      }),
      catchError(() => of(null)),
    );
  }

  /** Clasificación: un grupo por área del doctor, con sus tipos de imagen (sin dataset → deshabilitado). */
  private resolveClassificationSection(userId: string): Observable<SidebarSection | null> {
    return this.overview.forUser(userId).pipe(
      map((doctor) => {
        if (!doctor) return null;
        if (!doctor.areas.length) {
          return {
            navCap: NavCap.CLASSIFICATION,
            routes: [{ displayName: 'Sin áreas asignadas', iconName: 'info', disabled: true, hint: 'Pide acceso' }],
          };
        }
        return {
          navCap: NavCap.CLASSIFICATION,
          routes: doctor.areas.map((area) => ({
            displayName: area.name,
            iconName: 'monitor_heart',
            children: area.imageTypes.map((t): SidebarRoute => t.hasDataset
              ? { displayName: t.name, iconName: 'swipe', route: `/classification/${t.id}`, pendingImageTypeId: t.id }
              : { displayName: t.name, iconName: 'swipe', disabled: true, hint: 'Sin dataset' }),
          })),
        };
      }),
    );
  }
}

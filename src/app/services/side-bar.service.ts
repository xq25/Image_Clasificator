import { Injectable } from '@angular/core';
import { Observable, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';

import { NavCap, SidebarRoute, SidebarSection } from '@app/models/sideBarRules';
import { SecurityService } from '@app/services/ms-security/security';
import { PermissionCheckService } from '@app/services/ms-security/permission-check.service';
import { DoctorService } from '@app/services/ms-clasificator/doctor.service';
import { DoctorAreaService } from '@app/services/ms-clasificator/doctor-area.service';
import { EvaluationAreaService } from '@app/services/ms-clasificator/evaluation-area.service';
import { MedicalImageTypeService } from '@app/services/ms-clasificator/medical-image-type.service';
import { MedicalImageService } from '@app/services/ms-clasificator/medical-image.service';
import { DatasetService } from '@app/services/ms-clasificator/dataset.service';
import { InternalServicesService } from '@app/services/ms-clasificator/internal-services.service';
import { PatientService } from '@app/services/ms-clasificator/patient.service';
import { ClassificationQueueStore } from '@app/services/ms-clasificator/classification-queue.store';
import { ApiResponse, DoctorArea, EvaluationArea, MedicalImageType } from '@app/models/ms-clasificator';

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
  constructor(
    private securityService: SecurityService,
    private permissions: PermissionCheckService,
    private doctorService: DoctorService,
    private doctorAreaService: DoctorAreaService,
    private evaluationAreaService: EvaluationAreaService,
    private medicalImageTypeService: MedicalImageTypeService,
    private medicalImageService: MedicalImageService,
    private datasetService: DatasetService,
    private internalService: InternalServicesService,
    private patientService: PatientService,
    private queue: ClassificationQueueStore,
  ) {}

  /**
   * Secciones visibles para el usuario actual. Nunca falla: ante errores devuelve lo que pudo resolver.
   * Emite en dos tiempos: primero las secciones por permisos y luego, cuando terminan de cargar,
   * las de clasificación y paciente (que dependen de varias consultas encadenadas).
   */
  getSideBarSections(): Observable<SidebarSection[]> {
    const userId = this.securityService.getCurrentSession()?.user?.id;
    const token = this.securityService.activeToken;
    this.queue.clear();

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

  /** Clasificación: un grupo por área del doctor, con sus tipos de imagen, dataset y pendientes. */
  private resolveClassificationSection(userId: string): Observable<SidebarSection | null> {
    return this.doctorService.findByUserId(userId).pipe(
      map((res) => res?.data?.id ?? null),
      switchMap((doctorId) => {
        if (doctorId == null) return of(null);
        return this.doctorAreaService.findByDoctorId(doctorId).pipe(
          map((res) => this.toArray<DoctorArea>(res).map((a) => a.evaluationAreaId).filter((id): id is number => id != null)),
          switchMap((areaIds) => {
            if (!areaIds.length) {
              return of<SidebarSection>({
                navCap: NavCap.CLASSIFICATION,
                routes: [{ displayName: 'Sin áreas asignadas', iconName: 'info', disabled: true, hint: 'Pide acceso' }],
              });
            }
            return forkJoin(areaIds.map((areaId) => this.resolveArea(areaId, doctorId))).pipe(
              map((groups) => {
                const routes = groups.filter((g): g is SidebarRoute => !!g);
                return routes.length ? { navCap: NavCap.CLASSIFICATION, routes } : null;
              }),
            );
          }),
        );
      }),
      catchError(() => of(null)),
    );
  }

  private resolveArea(areaId: number, doctorId: number): Observable<SidebarRoute | null> {
    return forkJoin({
      area: this.evaluationAreaService.findById(areaId),
      types: this.medicalImageTypeService.findByEvaluationAreaId(areaId),
    }).pipe(
      switchMap(({ area, types }) => {
        const theArea = area.data as EvaluationArea | undefined;
        const imageTypes = (this.toArray<MedicalImageType>(types)).filter((t) => t.id != null && t.active !== false);
        if (!theArea || !imageTypes.length) return of(null);
        return forkJoin(imageTypes.map((t) => this.resolveImageType(t, doctorId))).pipe(
          map((children) => ({
            displayName: theArea.name,
            iconName: 'monitor_heart',
            children,
          })),
        );
      }),
      catchError(() => of(null)),
    );
  }

  /** Un tipo de imagen: deshabilitado si no tiene dataset activo; si lo tiene, con su contador. */
  private resolveImageType(type: MedicalImageType, doctorId: number): Observable<SidebarRoute> {
    const id = type.id!;
    return this.datasetService.findByMedicalImageTypeId(id).pipe(
      map((res) => !!res?.data),
      catchError(() => of(false)),
      switchMap((hasDataset) => {
        if (!hasDataset) {
          return of<SidebarRoute>({ displayName: type.name, iconName: 'swipe', disabled: true, hint: 'Sin dataset' });
        }
        // Contador de pendientes. Hoy la API solo expone la cola completa; ver DD-007 (endpoint de conteo).
        return this.medicalImageService.findUndiagnosedByDoctorAndMedicalImageType(doctorId, id).pipe(
          map((res) => {
            this.queue.set(id, this.toArray(res).length);
            return { displayName: type.name, iconName: 'swipe', route: `/classification/${id}`, pendingImageTypeId: id };
          }),
          catchError(() => of<SidebarRoute>({ displayName: type.name, iconName: 'swipe', route: `/classification/${id}` })),
        );
      }),
    );
  }

  /** `data` de un ApiResponse como arreglo (lista plana, paginada o un solo objeto). */
  private toArray<T>(res: ApiResponse<unknown> | unknown): T[] {
    const data = (res as ApiResponse<unknown>)?.data ?? res;
    if (Array.isArray(data)) return data as T[];
    if (data && typeof data === 'object' && Array.isArray((data as { content?: unknown }).content)) {
      return (data as { content: T[] }).content;
    }
    return data ? [data as T] : [];
  }
}

import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { SecurityService } from '@app/services/ms-security/security';
import { PermissionCheckService, PermissionRequirement } from '@app/services/ms-security/permission-check.service';
import { InternalServicesService } from '@app/services/ms-clasificator/internal-services.service';
import { PatientService } from '@app/services/ms-clasificator/patient.service';
import { ClinicalRecordService } from '@app/services/ms-clasificator/clinical-record.service';
import { ImageDiagnosticService } from '@app/services/ms-clasificator/image-diagnostic.service';
import { DatasetCategoryService } from '@app/services/ms-clasificator/dataset-category.service';
import { DatasetService } from '@app/services/ms-clasificator/dataset.service';
import { MedicalImageTypeService } from '@app/services/ms-clasificator/medical-image-type.service';
import { EvaluationAreaService } from '@app/services/ms-clasificator/evaluation-area.service';
import { ClassificationQueueStore } from '@app/services/ms-clasificator/classification-queue.store';
import {
  ClassificationOverviewService, DoctorOverview, toArray,
} from '@app/services/ms-clasificator/classification-overview.service';
import { CountableResource, StatsService } from '@app/services/ms-clasificator/stats.service';
import { SecurityStatsService, UserWithoutRole } from '@app/services/ms-security/security-stats.service';
import { ImageDiagnostic } from '@app/models/ms-clasificator/ImageDiagnostic/ImageDiagnostic';
import { ClinicalRecord } from '@app/models/ms-clasificator/ClinicalRecord/ClinicalRecord';
import { EvaluationArea, MedicalImageType } from '@app/models/ms-clasificator';

interface Kpi { label: string; icon: string; value: number | null; route?: string; }
interface RecentClassification { id: number; imageId?: number; date: Date | string; category: string; }
interface CategoryShare { name: string; count: number; pct: number; }
interface ConfigAlert { icon: string; text: string; detail: string; route: string; queryParams?: Record<string, string | number>; }
interface PatientSummary { visits: number; last: ClinicalRecord | null; route: string; }
interface SecuritySummary { kpis: Kpi[]; usersWithoutRole: number; withoutRole: UserWithoutRole[]; }

/** Indicadores del sistema: cada uno se muestra solo con permiso sobre su `/count` (DD-008). */
const KPI_DEFS: { label: string; icon: string; resource: CountableResource; route?: string }[] = [
  { label: 'Pacientes', icon: 'personal_injury', resource: 'patients', route: '/patients/list' },
  { label: 'Doctores', icon: 'medical_services', resource: 'doctors', route: '/doctors/list' },
  { label: 'Imágenes médicas', icon: 'image', resource: 'medical-images' },
  { label: 'Clasificaciones', icon: 'swipe', resource: 'image-diagnostics' },
  { label: 'Datasets', icon: 'dataset', resource: 'datasets', route: '/datasets/list' },
  { label: 'Diagnósticos CIE-10', icon: 'menu_book', resource: 'medical-diagnostics', route: '/medical-diagnostics/list' },
];

/**
 * Panel de inicio con datos reales, según quién entra (docs/diseno/DD-008).
 * Cada bloque carga por su cuenta y se muestra solo si el usuario tiene el permiso
 * del endpoint que lo alimenta; un error en un bloque no afecta a los demás.
 */
@Component({
  selector: 'app-panel',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule, DatePipe],
  templateUrl: './panel.component.html',
  styleUrl: './panel.component.scss',
})
export class PanelComponent implements OnInit {
  private security = inject(SecurityService);
  private permissions = inject(PermissionCheckService);
  private internal = inject(InternalServicesService);
  private patients = inject(PatientService);
  private clinicalRecords = inject(ClinicalRecordService);
  private imageDiagnostics = inject(ImageDiagnosticService);
  private datasetCategories = inject(DatasetCategoryService);
  private datasets = inject(DatasetService);
  private imageTypes = inject(MedicalImageTypeService);
  private areas = inject(EvaluationAreaService);
  private overviewService = inject(ClassificationOverviewService);
  private stats = inject(StatsService);
  private securityStats = inject(SecurityStatsService);
  readonly queue = inject(ClassificationQueueStore);

  readonly name = this.security.getCurrentSession()?.user?.name?.split(' ')[0] ?? '';

  // undefined = cargando · null = no aplica / sin permiso
  readonly doctor = signal<DoctorOverview | null | undefined>(undefined);
  readonly isPatient = signal(false);
  readonly classifiedTotal = signal<number | null | undefined>(undefined);
  readonly recent = signal<RecentClassification[]>([]);
  readonly byCategory = signal<CategoryShare[]>([]);
  readonly kpis = signal<Kpi[] | undefined>(undefined);
  readonly alerts = signal<ConfigAlert[] | null | undefined>(undefined);
  readonly patient = signal<PatientSummary | null | undefined>(undefined);
  readonly securitySummary = signal<SecuritySummary | null | undefined>(undefined);

  readonly roleLine = computed(() => {
    const d = this.doctor();
    const parts: string[] = [];
    if (d?.areas.length) parts.push(`Doctor en ${d.areas.map((a) => a.name).join(', ')}`);
    else if (d) parts.push('Doctor');
    if (this.isPatient()) parts.push('Paciente');
    return parts.join(' · ');
  });

  /** Tipos de imagen del doctor, aplanados, con su área. */
  readonly doctorTypes = computed(() =>
    (this.doctor()?.areas ?? []).flatMap((a) => a.imageTypes.map((t) => ({ ...t, areaName: a.name }))));

  /** Pendientes en total (se actualiza en vivo con ClassificationQueueStore). */
  readonly totalPending = computed(() =>
    this.doctorTypes().reduce((sum, t) => sum + (t.hasDataset ? (this.queue.pending(t.id) ?? 0) : 0), 0));

  ngOnInit(): void {
    const userId = this.security.getCurrentSession()?.user?.id;
    const token = this.security.activeToken;
    if (!userId) return;

    this.loadDoctor(userId, token);
    this.loadPatient(userId);
    this.loadKpis(token);
    this.loadAlerts(token);
    this.loadSecurity(token);
  }

  // ─── Doctor: tipos a clasificar, totales, recientes y reparto por categoría ──
  private loadDoctor(userId: string, token: string | null): void {
    this.internal.existRelationWithDoctor(userId).pipe(
      catchError(() => of(false)),
      switchMap((isDoctor) => (isDoctor ? this.overviewService.forUser(userId) : of(null))),
    ).subscribe((doctor) => {
      this.doctor.set(doctor);
      if (doctor) this.loadClassifications(doctor.doctorId, token);
      else this.classifiedTotal.set(null);
    });
  }

  private loadClassifications(doctorId: number, token: string | null): void {
    const req: PermissionRequirement = { url: `/api/image-diagnostics/doctor/${doctorId}`, method: 'GET' };
    this.permissions.can(req, token).pipe(
      switchMap((allowed) => allowed
        ? this.imageDiagnostics.findByDoctorId(doctorId, { size: 100, sortBy: 'diagnosticDate', direction: 'desc' })
        : of(null)),
      catchError(() => of(null)),
    ).subscribe((res) => {
      if (!res?.data) { this.classifiedTotal.set(null); return; }
      const items = res.data.content ?? [];
      this.classifiedTotal.set(res.data.totalElements ?? items.length);
      this.resolveCategoryNames(items).subscribe((names) => {
        this.recent.set(items.slice(0, 5).map((c) => ({
          id: c.id!, imageId: c.medicalImageId, date: c.diagnosticDate,
          category: names.get(c.datasetCategoryId!) ?? 'Sin categoría',
        })));
        const counts = new Map<string, number>();
        for (const c of items) {
          const n = names.get(c.datasetCategoryId!) ?? 'Sin categoría';
          counts.set(n, (counts.get(n) ?? 0) + 1);
        }
        const total = items.length || 1;
        this.byCategory.set([...counts.entries()]
          .map(([name, count]) => ({ name, count, pct: Math.round((count / total) * 100) }))
          .sort((a, b) => b.count - a.count));
      });
    });
  }

  /** Nombres de las categorías usadas (una consulta por categoría distinta). */
  private resolveCategoryNames(items: ImageDiagnostic[]): Observable<Map<number, string>> {
    const ids = [...new Set(items.map((c) => c.datasetCategoryId).filter((id): id is number => id != null))];
    if (!ids.length) return of(new Map());
    return forkJoin(ids.map((id) => this.datasetCategories.findById(id).pipe(
      map((r) => [id, r?.data?.name ?? `Categoría ${id}`] as const),
      catchError(() => of([id, `Categoría ${id}`] as const)),
    ))).pipe(map((pairs) => new Map(pairs)));
  }

  /** Ancho de la barra relativo a la categoría más usada. */
  barWidth(count: number): number {
    const max = this.byCategory()[0]?.count || 1;
    return Math.max(4, Math.round((count / max) * 100));
  }

  // ─── Paciente: visitas y la última ──────────────────────────────────────────
  private loadPatient(userId: string): void {
    this.internal.existRelationWithPatient(userId).pipe(
      catchError(() => of(false)),
      switchMap((isPatient) => {
        this.isPatient.set(isPatient);
        if (!isPatient) return of(null);
        return this.patients.findByUserId(userId).pipe(
          switchMap((res) => {
            const p = res?.data;
            if (!p?.id) return of(null);
            return this.clinicalRecords.findByPatientId(p.id, { size: 1, sortBy: 'visitDate', direction: 'desc' }).pipe(
              map((r): PatientSummary => ({
                visits: r?.data?.totalElements ?? 0,
                last: r?.data?.content?.[0] ?? null,
                route: `/clinical-records/patient/${p.document}/records`,
              })),
            );
          }),
        );
      }),
      catchError(() => of(null)),
    ).subscribe((summary) => this.patient.set(summary));
  }

  // ─── Resumen del sistema (con permiso sobre cada /count) ────────────────────
  private loadKpis(token: string | null): void {
    const reqs = KPI_DEFS.map((k) => ({ url: `/api/${k.resource}/count`, method: 'GET' as const }));
    this.permissions.canAll(reqs, token).pipe(
      switchMap((allowed) => {
        const visible = KPI_DEFS.filter((k) => allowed.get(`GET /api/${k.resource}/count`));
        if (!visible.length) return of([] as Kpi[]);
        return forkJoin(visible.map((k) => this.stats.count(k.resource).pipe(
          map((value): Kpi => ({ label: k.label, icon: k.icon, value, route: k.route })),
        )));
      }),
      catchError(() => of([] as Kpi[])),
    ).subscribe((kpis) => this.kpis.set(kpis));
  }

  // ─── Seguridad (administrador de ms-security, con permiso sobre /api/security-stats) ─
  private loadSecurity(token: string | null): void {
    this.permissions.can({ url: '/api/security-stats', method: 'GET' }, token).pipe(
      switchMap((allowed) => (allowed ? this.securityStats.get() : of(null))),
      map((s): SecuritySummary | null => s && {
        kpis: [
          { label: 'Usuarios', icon: 'group', value: s.users, route: '/users/list' },
          { label: 'Con sesión abierta', icon: 'login', value: s.activeUsers },
          { label: 'Sesiones abiertas', icon: 'devices', value: s.openSessions },
          { label: 'Roles', icon: 'admin_panel_settings', value: s.roles, route: '/roles/list' },
          { label: 'Permisos', icon: 'key', value: s.permissions, route: '/permissions/list' },
        ],
        usersWithoutRole: s.usersWithoutRole,
        withoutRole: s.usersWithoutRoleSample ?? [],
      }),
      catchError(() => of(null)),
    ).subscribe((summary) => this.securitySummary.set(summary));
  }

  // ─── Pendientes de configuración ────────────────────────────────────────────
  private loadAlerts(token: string | null): void {
    const reqs: PermissionRequirement[] = [
      { url: '/api/medical-image-types', method: 'GET' },
      { url: '/api/evaluation-areas', method: 'GET' },
    ];
    this.permissions.canAll(reqs, token).pipe(
      switchMap((allowed) => {
        const canTypes = allowed.get('GET /api/medical-image-types') === true;
        const canAreas = allowed.get('GET /api/evaluation-areas') === true;
        if (!canTypes && !canAreas) return of(null);
        return forkJoin({
          typesWithoutDataset: canTypes ? this.typesWithoutDataset() : of([] as MedicalImageType[]),
          areasWithoutDoctors: canAreas ? this.areasWithoutDoctors() : of([] as EvaluationArea[]),
        }).pipe(map(({ typesWithoutDataset, areasWithoutDoctors }) => [
          ...typesWithoutDataset.map((t): ConfigAlert => ({
            icon: 'dataset', text: `${t.name} no tiene dataset activo`,
            // "Resolver" abre el asistente con el tipo de imagen ya elegido
            detail: 'Sus imágenes no se pueden clasificar', route: '/datasets/create', queryParams: { imageTypeId: t.id! },
          })),
          ...areasWithoutDoctors.map((a): ConfigAlert => ({
            icon: 'account_tree', text: `${a.name} no tiene doctores`,
            detail: 'Nadie puede clasificar sus tipos de imagen', route: '/evaluation-areas/list',
          })),
        ]));
      }),
      catchError(() => of(null)),
    ).subscribe((alerts) => this.alerts.set(alerts));
  }

  private typesWithoutDataset(): Observable<MedicalImageType[]> {
    return this.imageTypes.findAll({ size: 100 }).pipe(
      map((res) => toArray<MedicalImageType>(res).filter((t) => t.id != null && t.active !== false)),
      switchMap((types) => types.length
        ? forkJoin(types.map((t) => this.datasets.findByMedicalImageTypeId(t.id!).pipe(
            map((r) => (r?.data ? null : t)),
            catchError(() => of(t)),
          )))
        : of([] as (MedicalImageType | null)[])),
      map((list) => list.filter((t): t is MedicalImageType => !!t)),
      catchError(() => of([] as MedicalImageType[])),
    );
  }

  private areasWithoutDoctors(): Observable<EvaluationArea[]> {
    return this.areas.findAll({ size: 100 }).pipe(
      map((res) => toArray<EvaluationArea>(res).filter((a) => (a.doctorsCount ?? 0) === 0)),
      catchError(() => of([] as EvaluationArea[])),
    );
  }
}

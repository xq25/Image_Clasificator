import { Injectable } from '@angular/core';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, map, shareReplay, switchMap } from 'rxjs/operators';

import { DoctorService } from './doctor.service';
import { DoctorAreaService } from './doctor-area.service';
import { EvaluationAreaService } from './evaluation-area.service';
import { MedicalImageTypeService } from './medical-image-type.service';
import { MedicalImageService } from './medical-image.service';
import { DatasetService } from './dataset.service';
import { ClassificationQueueStore } from './classification-queue.store';
import { ApiResponse, DoctorArea, EvaluationArea, MedicalImageType } from '@app/models/ms-clasificator';

/** Un tipo de imagen que el doctor puede clasificar. */
export interface ImageTypeOverview {
  id: number;
  name: string;
  /** Tiene dataset activo: se puede clasificar. */
  hasDataset: boolean;
}

/** Un área de evaluación del doctor con sus tipos de imagen activos. */
export interface AreaOverview {
  id: number;
  name: string;
  codeArea: string;
  imageTypes: ImageTypeOverview[];
}

/** Lo que el doctor puede clasificar. `areas` vacío = no tiene áreas asignadas. */
export interface DoctorOverview {
  doctorId: number;
  areas: AreaOverview[];
}

/**
 * Resumen de clasificación del doctor actual: áreas → tipos de imagen → dataset activo y pendientes
 * (docs/diseno/DD-007 y DD-008). Lo usan el menú lateral y el Panel; se calcula una vez por usuario
 * y deja los pendientes en ClassificationQueueStore.
 */
@Injectable({ providedIn: 'root' })
export class ClassificationOverviewService {
  private cache = new Map<string, Observable<DoctorOverview | null>>();

  constructor(
    private doctorService: DoctorService,
    private doctorAreaService: DoctorAreaService,
    private evaluationAreaService: EvaluationAreaService,
    private medicalImageTypeService: MedicalImageTypeService,
    private medicalImageService: MedicalImageService,
    private datasetService: DatasetService,
    private queue: ClassificationQueueStore,
  ) {}

  /** Resumen del doctor ligado a `userId`; null si el usuario no es doctor o algo falla. */
  forUser(userId: string): Observable<DoctorOverview | null> {
    let result = this.cache.get(userId);
    if (!result) {
      result = this.load(userId).pipe(shareReplay(1));
      this.cache.set(userId, result);
    }
    return result;
  }

  /** Olvida lo calculado (p. ej. al cambiar de sesión). */
  clear(): void {
    this.cache.clear();
    this.queue.clear();
  }

  private load(userId: string): Observable<DoctorOverview | null> {
    return this.doctorService.findByUserId(userId).pipe(
      map((res) => res?.data?.id ?? null),
      switchMap((doctorId) => {
        if (doctorId == null) return of(null);
        return this.doctorAreaService.findByDoctorId(doctorId).pipe(
          map((res) => toArray<DoctorArea>(res).map((a) => a.evaluationAreaId).filter((id): id is number => id != null)),
          switchMap((areaIds) => areaIds.length
            ? forkJoin(areaIds.map((areaId) => this.loadArea(areaId, doctorId)))
            : of([] as (AreaOverview | null)[])),
          map((areas) => ({ doctorId, areas: areas.filter((a): a is AreaOverview => !!a && a.imageTypes.length > 0) })),
        );
      }),
      catchError(() => of(null)),
    );
  }

  private loadArea(areaId: number, doctorId: number): Observable<AreaOverview | null> {
    return forkJoin({
      area: this.evaluationAreaService.findById(areaId),
      types: this.medicalImageTypeService.findByEvaluationAreaId(areaId),
    }).pipe(
      switchMap(({ area, types }) => {
        const theArea = area.data as EvaluationArea | undefined;
        const imageTypes = toArray<MedicalImageType>(types).filter((t) => t.id != null && t.active !== false);
        if (!theArea?.id || !imageTypes.length) return of(null);
        return forkJoin(imageTypes.map((t) => this.loadImageType(t, doctorId))).pipe(
          map((overviews) => ({ id: theArea.id!, name: theArea.name, codeArea: theArea.codeArea, imageTypes: overviews })),
        );
      }),
      catchError(() => of(null)),
    );
  }

  /** Dataset activo y, si lo tiene, cantidad de imágenes pendientes (va a ClassificationQueueStore). */
  private loadImageType(type: MedicalImageType, doctorId: number): Observable<ImageTypeOverview> {
    const id = type.id!;
    return this.datasetService.findByMedicalImageTypeId(id).pipe(
      map((res) => !!res?.data),
      catchError(() => of(false)),
      switchMap((hasDataset) => {
        if (!hasDataset) return of({ id, name: type.name, hasDataset: false });
        // Contador de pendientes con `/count` (ADR-014): no descarga la cola ni sus imágenes.
        // Transición: si el backend aún no tiene `/count` (404 de ruta), se cuenta la cola como antes.
        const fromQueue = () => this.medicalImageService.findUndiagnosedByDoctorAndMedicalImageType(doctorId, id).pipe(
          map((res) => toArray(res).length),
        );
        return this.medicalImageService.countUndiagnosedByDoctorAndMedicalImageType(doctorId, id).pipe(
          map((res) => (typeof res?.data === 'number' ? res.data : 0)),
          catchError((err) => (err?.status === 404 ? fromQueue() : throwError(() => err))),
          map((count) => {
            this.queue.set(id, count);
            return { id, name: type.name, hasDataset: true };
          }),
          catchError(() => of({ id, name: type.name, hasDataset: true })),
        );
      }),
    );
  }
}

/** `data` de un ApiResponse como arreglo (lista plana, paginada o un solo objeto). */
export function toArray<T>(res: ApiResponse<unknown> | unknown): T[] {
  const data = (res as ApiResponse<unknown>)?.data ?? res;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as { content?: unknown }).content)) {
    return (data as { content: T[] }).content;
  }
  return data ? [data as T] : [];
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { ApiResponse } from '@app/models/ms-clasificator';

/** Recursos de ms-clasificator con `GET /api/<recurso>/count`. */
export type CountableResource =
  | 'patients' | 'doctors' | 'medical-images' | 'image-diagnostics'
  | 'datasets' | 'medical-diagnostics' | 'evaluation-areas' | 'clinical-records';

/** Conteos para el Panel (docs/diseno/DD-008). Ante cualquier error devuelve null. */
@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly base = `${environment.url_backend_clasificator}/api`;

  constructor(private http: HttpClient) {}

  count(resource: CountableResource): Observable<number | null> {
    return this.http.get<ApiResponse<number>>(`${this.base}/${resource}/count`).pipe(
      map((res) => (typeof res?.data === 'number' ? res.data : null)),
      catchError(() => of(null)),
    );
  }
}

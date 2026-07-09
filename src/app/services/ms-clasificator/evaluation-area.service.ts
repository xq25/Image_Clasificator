import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EvaluationArea, ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';

const apiUrl = `${environment.url_backend_clasificator}/api/evaluation-areas`;

@Injectable({
  providedIn: 'root'
})
export class EvaluationAreaService {
  constructor(private http: HttpClient) {}

  /** Obtener todas las áreas de evaluación paginado → PagedResponse<EvaluationAreaResponseDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<EvaluationArea>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<EvaluationArea>>>(`${apiUrl}`, { params });
  }

  /** Obtener un área por ID → EvaluationAreaResponseDTO */
  findById(id: number): Observable<ApiResponse<EvaluationArea>> {
    return this.http.get<ApiResponse<EvaluationArea>>(`${apiUrl}/${id}`);
  }

  /** Crear un área de evaluación → EvaluationAreaResponseDTO */
  create(evaluationArea: Partial<EvaluationArea>): Observable<ApiResponse<EvaluationArea>> {
    return this.http.post<ApiResponse<EvaluationArea>>(`${apiUrl}`, evaluationArea);
  }

  /** Actualizar un área de evaluación → EvaluationAreaResponseDTO */
  update(id: number, evaluationArea: Partial<EvaluationArea>): Observable<ApiResponse<EvaluationArea>> {
    return this.http.put<ApiResponse<EvaluationArea>>(`${apiUrl}/${id}`, evaluationArea);
  }

  /** Búsqueda dinámica por nombre (paginada) → PagedResponse<EvaluationAreaSummaryDTO> */
  searchByName(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<EvaluationArea>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<EvaluationArea>>>(`${apiUrl}/search/by-name`, { params });
  }

  /** Búsqueda dinámica por código (paginada) → PagedResponse<EvaluationAreaSummaryDTO> */
  searchByCode(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<EvaluationArea>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<EvaluationArea>>>(`${apiUrl}/search/by-code`, { params });
  }

  private toStringMap(obj: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    );
  }

  /** Eliminar un área de evaluación */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}
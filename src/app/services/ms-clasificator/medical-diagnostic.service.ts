import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse, SearchPage, extractContent, extractPaginationMeta } from '@models/ms-clasificator';
import { MedicalDiagnostic, MedicalDiagnosticExtended } from '@app/models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic';

const apiUrl = `${environment.url_backend_clasificator}/api/medical-diagnostics`;

@Injectable({
  providedIn: 'root'
})
export class MedicalDiagnosticService {
  constructor(private http: HttpClient) {}

  /** Obtener todos los diagnósticos médicos paginado → PagedResponse<MedicalDiagnosticResponseDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>>(`${apiUrl}`, { params });
  }

  /** Obtener un diagnóstico por ID → MedicalDiagnosticResponseDTO */
  findById(id: number): Observable<ApiResponse<MedicalDiagnosticExtended>> {
    return this.http.get<ApiResponse<MedicalDiagnosticExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener sub-diagnósticos por ID de padre → List<MedicalDiagnosticSummaryDTO> */
  findByParentId(parentId: number): Observable<ApiResponse<MedicalDiagnostic[]>> {
    return this.http.get<ApiResponse<MedicalDiagnostic[]>>(`${apiUrl}/parentId/${parentId}`);
  }

  /** Búsqueda dinámica por nombre (paginada) → PagedResponse<MedicalDiagnosticSummaryDTO> */
  searchByName(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>>(`${apiUrl}/search/by-name`, { params });
  }

  /** Búsqueda dinámica por código (paginada) → PagedResponse<MedicalDiagnosticSummaryDTO> */
  searchByCode(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<MedicalDiagnosticExtended>>>(`${apiUrl}/search/by-code`, { params });
  }

  /**
   * Búsqueda en el servidor para elegir un diagnóstico, por páginas (el backend no da más de 100 por página).
   * Sin texto: todos. "J", "J70" o "J70.1" (letra y, si hay, dígitos): por código. Lo demás: por nombre.
   */
  search(query: string, page = 0, size = 20): Observable<SearchPage<MedicalDiagnosticExtended>> {
    const q = (query ?? '').trim();
    const request = !q
      ? this.findAll({ page, size })
      : /^[A-Za-z](\d[\d.]*)?$/.test(q)
        ? this.searchByCode(q, { page, size })
        : this.searchByName(q, { page, size });
    return request.pipe(map((res) => {
      const meta = extractPaginationMeta(res.data);
      return { items: extractContent(res.data), ...meta };
    }));
  }

  private toStringMap(obj: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    );
  }

  /** Crear un nuevo diagnóstico médico → MedicalDiagnosticResponseDTO */
  create(medicalDiagnostic: Partial<MedicalDiagnostic>): Observable<ApiResponse<MedicalDiagnosticExtended>> {
    return this.http.post<ApiResponse<MedicalDiagnosticExtended>>(`${apiUrl}`, medicalDiagnostic);
  }

  /** Actualizar un diagnóstico médico → MedicalDiagnosticResponseDTO */
  update(id: number, medicalDiagnostic: Partial<MedicalDiagnostic>): Observable<ApiResponse<MedicalDiagnosticExtended>> {
    return this.http.put<ApiResponse<MedicalDiagnosticExtended>>(`${apiUrl}/${id}`, medicalDiagnostic);
  }

  /** Eliminar un diagnóstico médico */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }

  /** Agregar un sub-diagnóstico a un padre → MedicalDiagnosticResponseDTO */
  addSubDiagnostic(parentDiagnosticId: number, subDiagnosticId: number): Observable<ApiResponse<MedicalDiagnosticExtended>> {
    return this.http.put<ApiResponse<MedicalDiagnosticExtended>>(
      `${apiUrl}/${parentDiagnosticId}/add-sub-diagnostic/${subDiagnosticId}`,
      {}
    );
  }

  /** Remover un sub-diagnóstico de un padre → MedicalDiagnosticResponseDTO */
  removeSubDiagnostic(parentDiagnosticId: number, subDiagnosticId: number): Observable<ApiResponse<MedicalDiagnosticExtended>> {
    return this.http.delete<ApiResponse<MedicalDiagnosticExtended>>(
      `${apiUrl}/${parentDiagnosticId}/remove-sub-diagnostic/${subDiagnosticId}`
    );
  }
}
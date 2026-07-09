import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { MedicalImageType, MedicalImageTypeExtended } from '@models/ms-clasificator/MedicalImageType/MedicalImageType';

const apiUrl = `${environment.url_backend_clasificator}/api/medical-image-types`;

@Injectable({
  providedIn: 'root'
})
export class MedicalImageTypeService {
  constructor(private http: HttpClient) {}

  /** Obtener todos los tipos de imagen médica paginado → PagedResponse<MedicalImageTypeSummaryDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalImageType>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<MedicalImageType>>>(`${apiUrl}`, { params });
  }

  /** Obtener un tipo de imagen médica por ID → MedicalImageTypeResponseDTO */
  findById(id: number): Observable<ApiResponse<MedicalImageTypeExtended>> {
    return this.http.get<ApiResponse<MedicalImageTypeExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener tipos de imagen por área de evaluación → List<MedicalImageTypeSummaryDTO> */
  findByEvaluationAreaId(evaluationAreaId: number): Observable<ApiResponse<MedicalImageType[]>> {
    return this.http.get<ApiResponse<MedicalImageType[]>>(`${apiUrl}/area/${evaluationAreaId}`);
  }

  /** Búsqueda dinámica por nombre (paginada) → PagedResponse<MedicalImageTypeSummaryDTO> */
  searchByName(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalImageType>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<MedicalImageType>>>(`${apiUrl}/search/by-name`, { params });
  }

  private toStringMap(obj: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    );
  }

  /** Crear un nuevo tipo de imagen médica → MedicalImageTypeResponseDTO */
  create(dto: Partial<MedicalImageType>): Observable<ApiResponse<MedicalImageTypeExtended>> {
    return this.http.post<ApiResponse<MedicalImageTypeExtended>>(`${apiUrl}`, dto);
  }

  /** Actualizar un tipo de imagen médica → MedicalImageTypeResponseDTO */
  update(id: number, dto: Partial<MedicalImageType>): Observable<ApiResponse<MedicalImageTypeExtended>> {
    return this.http.put<ApiResponse<MedicalImageTypeExtended>>(`${apiUrl}/${id}`, dto);
  }

  /** Eliminar un tipo de imagen médica */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }

  /** Asignar un área de evaluación a un tipo de imagen → MedicalImageTypeResponseDTO */
  assignEvaluationArea(id: number, evaluationAreaId: number): Observable<ApiResponse<MedicalImageTypeExtended>> {
    return this.http.post<ApiResponse<MedicalImageTypeExtended>>(
      `${apiUrl}/${id}/evaluation-area/${evaluationAreaId}`,
      {}
    );
  }

  /** Remover el área de evaluación de un tipo de imagen → MedicalImageTypeResponseDTO */
  removeEvaluationArea(id: number): Observable<ApiResponse<MedicalImageTypeExtended>> {
    return this.http.delete<ApiResponse<MedicalImageTypeExtended>>(`${apiUrl}/${id}/evaluation-area`);
  }
}

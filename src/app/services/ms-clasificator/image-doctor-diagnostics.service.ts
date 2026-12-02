import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import {
  ClassificationDiagnosisCreateDTO,
  ImageDoctorDiagnostics,
  ImageDoctorDiagnosticsExtended,
} from '@models/ms-clasificator/ImageDoctorDiagnostics/ImageDoctorDiagnostics';

const apiUrl = `${environment.url_backend_clasificator}/api/image-doctor-diagnostics`;

/** Sub-diagnósticos (opcionales) de una clasificación — docs/api/clasificacion.md */
@Injectable({
  providedIn: 'root'
})
export class ImageDoctorDiagnosticsService {
  constructor(private http: HttpClient) {}

  private params(pageRequest: PageRequest): HttpParams {
    return new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
  }

  /** Listar sub-diagnósticos (paginado) */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ImageDoctorDiagnostics>>> {
    return this.http.get<ApiResponse<PagedResponse<ImageDoctorDiagnostics>>>(apiUrl, { params: this.params(pageRequest) });
  }

  /** Obtener un sub-diagnóstico por ID */
  findById(id: number): Observable<ApiResponse<ImageDoctorDiagnosticsExtended>> {
    return this.http.get<ApiResponse<ImageDoctorDiagnosticsExtended>>(`${apiUrl}/${id}`);
  }

  /** Sub-diagnósticos de una clasificación (paginado) */
  findByImageDiagnosticId(imageDiagnosticId: number, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ImageDoctorDiagnostics>>> {
    return this.http.get<ApiResponse<PagedResponse<ImageDoctorDiagnostics>>>(`${apiUrl}/image-diagnostic/${imageDiagnosticId}`, { params: this.params(pageRequest) });
  }

  /** Agregar un sub-diagnóstico: debe estar en la lista `diagnostics` de la clasificación */
  create(dto: ClassificationDiagnosisCreateDTO): Observable<ApiResponse<ImageDoctorDiagnosticsExtended>> {
    return this.http.post<ApiResponse<ImageDoctorDiagnosticsExtended>>(apiUrl, dto);
  }

  /** Quitar un sub-diagnóstico de una clasificación */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}

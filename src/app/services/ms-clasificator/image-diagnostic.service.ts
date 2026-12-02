import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import {
  ImageClassificationCreateDTO,
  ImageDiagnostic,
  ImageDiagnosticExtended,
} from '@app/models/ms-clasificator/ImageDiagnostic/ImageDiagnostic';

const apiUrl = `${environment.url_backend_clasificator}/api/image-diagnostics`;

/** Clasificaciones (deslizamientos) de imágenes — docs/api/clasificacion.md */
@Injectable({
  providedIn: 'root'
})
export class ImageDiagnosticService {
  constructor(private http: HttpClient) {}

  private params(pageRequest: PageRequest): HttpParams {
    return new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
  }

  /** Listar clasificaciones (paginado) */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ImageDiagnostic>>> {
    return this.http.get<ApiResponse<PagedResponse<ImageDiagnostic>>>(apiUrl, { params: this.params(pageRequest) });
  }

  /** Detalle de una clasificación: categoría y su definición de diagnósticos */
  findById(id: number): Observable<ApiResponse<ImageDiagnosticExtended>> {
    return this.http.get<ApiResponse<ImageDiagnosticExtended>>(`${apiUrl}/${id}`);
  }

  /** Clasificaciones de un doctor (paginado) */
  findByDoctorId(doctorId: number, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ImageDiagnostic>>> {
    return this.http.get<ApiResponse<PagedResponse<ImageDiagnostic>>>(`${apiUrl}/doctor/${doctorId}`, { params: this.params(pageRequest) });
  }

  /** Clasificaciones de una imagen (paginado) */
  findByMedicalImageId(medicalImageId: number, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ImageDiagnostic>>> {
    return this.http.get<ApiResponse<PagedResponse<ImageDiagnostic>>>(`${apiUrl}/image/${medicalImageId}`, { params: this.params(pageRequest) });
  }

  /**
   * Clasificar una imagen: un deslizamiento = un POST.
   * La respuesta trae en `diagnostics` los sub-diagnósticos que se pueden agregar (opcionales).
   */
  classify(dto: ImageClassificationCreateDTO): Observable<ApiResponse<ImageDiagnosticExtended>> {
    return this.http.post<ApiResponse<ImageDiagnosticExtended>>(apiUrl, dto);
  }

  /** Eliminar una clasificación (no se permite si la imagen está retirada) */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}

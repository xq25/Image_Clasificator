import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { MedicalImg, MedicalImgExtended } from '@app/models/ms-clasificator/MedicalImage/MedicalImg';

const apiUrl = `${environment.url_backend_clasificator}/api/medical-images`;

@Injectable({
  providedIn: 'root'
})
export class MedicalImageService {
  constructor(private http: HttpClient) {}

  /** Obtener todas las imágenes médicas → List<MedicalImgSummaryDTO> */
  findAll(): Observable<ApiResponse<MedicalImg[]>> {
    return this.http.get<ApiResponse<MedicalImg[]>>(`${apiUrl}`);
  }

  /** Obtener una imagen médica por ID → MedicalImgResponseDTO */
  findById(id: number): Observable<ApiResponse<MedicalImgExtended>> {
    return this.http.get<ApiResponse<MedicalImgExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener imágenes por tipo de imagen médica → List<MedicalImgResponseDTO> */
  findByMedicalImageType(medicalImageTypeId: number): Observable<ApiResponse<MedicalImgExtended[]>> {
    return this.http.get<ApiResponse<MedicalImgExtended[]>>(`${apiUrl}/image-type/${medicalImageTypeId}`);
  }

  /** Obtener imágenes por clinical record paginado */
  findByClinicalRecord(clinicalRecordId: number, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<MedicalImg>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<MedicalImg>>>(`${apiUrl}/clinical-record/${clinicalRecordId}`, { params });
  }

  /**
   * Subir una nueva imagen médica (multipart/form-data)
   * @param file Archivo de imagen
   * @param medicalImageTypeId ID del tipo de imagen médica
   * @param folder Carpeta destino (default: 'diagnostics')
   */
  upload(
    file: File,
    medicalImageTypeId: number,
    folder = 'diagnostics',
    clinicalRecordId?: number
  ): Observable<ApiResponse<MedicalImgExtended>> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('medicalImageTypeId', String(medicalImageTypeId));
    formData.append('folder', folder);
    if (clinicalRecordId != null) {
      formData.append('clinicalRecordId', String(clinicalRecordId));
    }
    return this.http.post<ApiResponse<MedicalImgExtended>>(`${apiUrl}/upload`, formData);
  }

  /** Obtener imágenes sin diagnóstico por doctor y tipo de imagen → List<MedicalImgSummaryDTO> */
  findUndiagnosedByDoctorAndMedicalImageType(doctorId: number, medicalImageTypeId: number): Observable<ApiResponse<MedicalImgExtended[]>> {
    return this.http.get<ApiResponse<MedicalImgExtended[]>>(`${apiUrl}/undianosed/doctor/${doctorId}/image-type/${medicalImageTypeId}`);
  }

  /** Cantidad de imágenes pendientes del doctor para un tipo (ADR-014): sin descargar la cola. */
  countUndiagnosedByDoctorAndMedicalImageType(doctorId: number, medicalImageTypeId: number): Observable<ApiResponse<number>> {
    return this.http.get<ApiResponse<number>>(`${apiUrl}/undianosed/doctor/${doctorId}/image-type/${medicalImageTypeId}/count`);
  }

  /** Eliminar una imagen médica */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}
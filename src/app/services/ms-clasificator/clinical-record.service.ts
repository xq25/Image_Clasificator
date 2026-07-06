import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { ClinicalRecord, ClinicalRecordExtended } from '@models/ms-clasificator/ClinicalRecord/ClinicalRecord';

const apiUrl = `${environment.url_backend_clasificator}/api/clinical-records`;

@Injectable({
  providedIn: 'root'
})
export class ClinicalRecordService {
  constructor(private http: HttpClient) {}

  /** Obtener todos los registros clínicos paginado */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ClinicalRecord>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<ClinicalRecord>>>(`${apiUrl}`, { params });
  }

  /** Obtener un registro clínico por ID → ClinicalRecordResponseDTO */
  findById(id: number): Observable<ApiResponse<ClinicalRecordExtended>> {
    return this.http.get<ApiResponse<ClinicalRecordExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener los registros clínicos de un paciente paginado */
  findByPatientId(patientId: number, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<ClinicalRecord>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<ClinicalRecord>>>(`${apiUrl}/patient/${patientId}`, { params });
  }

  /** Crear un nuevo registro clínico → ClinicalRecordResponseDTO */
  create(clinicalRecord: Partial<ClinicalRecord>): Observable<ApiResponse<ClinicalRecordExtended>> {
    return this.http.post<ApiResponse<ClinicalRecordExtended>>(`${apiUrl}`, clinicalRecord);
  }

  /** Actualizar un registro clínico → ClinicalRecordResponseDTO */
  update(id: number, clinicalRecord: Partial<ClinicalRecord>): Observable<ApiResponse<ClinicalRecordExtended>> {
    return this.http.put<ApiResponse<ClinicalRecordExtended>>(`${apiUrl}/${id}`, clinicalRecord);
  }

  /** Eliminar un registro clínico */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }

  /** Cambiar el paciente asociado a un registro clínico → ClinicalRecordResponseDTO */
  changePatient(clinicalRecordId: number, newPatientId: number): Observable<ApiResponse<ClinicalRecordExtended>> {
    return this.http.put<ApiResponse<ClinicalRecordExtended>>(
      `${apiUrl}/${clinicalRecordId}/patient/${newPatientId}`,
      {}
    );
  }
}

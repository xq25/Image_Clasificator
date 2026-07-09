import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { Patient, PatientExtended } from '@app/models/ms-clasificator/Patient/Patient';

const apiUrl = `${environment.url_backend_clasificator}/api/patients`;

@Injectable({
  providedIn: 'root'
})
export class PatientService {
  constructor(private http: HttpClient) {}

  /** Obtener todos los pacientes paginado → PagedResponse<PatientSummaryDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<Patient>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<Patient>>>(`${apiUrl}`, { params });
  }

  /** Obtener un paciente por ID → PatientResponseDTO */
  findById(id: number): Observable<ApiResponse<PatientExtended>> {
    return this.http.get<ApiResponse<PatientExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener un paciente por userId → PatientResponseDTO */
  findByUserId(userId: string): Observable<ApiResponse<PatientExtended>> {
    return this.http.get<ApiResponse<PatientExtended>>(`${apiUrl}/user-id/${userId}`);
  }

  /** Obtener un paciente por documento → PatientResponseDTO */
  findByDocument(document: string): Observable<ApiResponse<PatientExtended>> {
    return this.http.get<ApiResponse<PatientExtended>>(`${apiUrl}/document/${document}`);
  }

  /** Búsqueda dinámica por documento (paginada) → PagedResponse<PatientSummaryDTO> */
  searchByDocument(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<Patient>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<Patient>>>(`${apiUrl}/search/by-document`, { params });
  }

  private toStringMap(obj: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    );
  }

  /** Crear un nuevo paciente → PatientSummaryDTO */
  create(patient: Partial<Patient>): Observable<ApiResponse<Patient>> {
    return this.http.post<ApiResponse<Patient>>(`${apiUrl}`, patient);
  }

  /** Actualizar un paciente existente → PatientSummaryDTO */
  update(id: number, patient: Partial<Patient>): Observable<ApiResponse<Patient>> {
    return this.http.put<ApiResponse<Patient>>(`${apiUrl}/${id}`, patient);
  }

  /** Eliminar un paciente */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}
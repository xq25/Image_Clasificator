import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { Doctor, DoctorExtended } from '@app/models/ms-clasificator/Doctor/Doctor';
const apiUrl = `${environment.url_backend_clasificator}/api/doctors`;

@Injectable({
  providedIn: 'root'
})
export class DoctorService {
  constructor(private http: HttpClient) {}

  /** Obtener todos los doctores paginado → PagedResponse<DoctorSummaryDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<Doctor>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<Doctor>>>(`${apiUrl}`, { params });
  }

  /** Obtener un doctor por ID → DoctorResponseDTO */
  findById(id: number): Observable<ApiResponse<DoctorExtended>> {
    return this.http.get<ApiResponse<DoctorExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener un doctor por userId → DoctorResponseDTO */
  findByUserId(userId: string): Observable<ApiResponse<DoctorExtended>> {
    return this.http.get<ApiResponse<DoctorExtended>>(`${apiUrl}/user-id/${userId}`);
  }

  /** Obtener un doctor por código → DoctorResponseDTO */
  findByCode(code: string): Observable<ApiResponse<DoctorExtended>> {
    return this.http.get<ApiResponse<DoctorExtended>>(`${apiUrl}/code/${code}`);
  }

  /** Búsqueda dinámica por código (paginada) → PagedResponse<DoctorSummaryDTO> */
  searchByCode(query: string, pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<Doctor>>> {
    const params = new HttpParams({ fromObject: this.toStringMap({ query, ...pageRequest }) });
    return this.http.get<ApiResponse<PagedResponse<Doctor>>>(`${apiUrl}/search/by-code`, { params });
  }

  private toStringMap(obj: Record<string, unknown>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    );
  }

  /** Crear un nuevo doctor → DoctorSummaryDTO */
  create(doctor: Partial<Doctor>): Observable<ApiResponse<Doctor>> {
    return this.http.post<ApiResponse<Doctor>>(`${apiUrl}`, doctor);
  }

  /** Actualizar un doctor existente → DoctorSummaryDTO */
  update(id: number, doctor: Partial<Doctor>): Observable<ApiResponse<Doctor>> {
    return this.http.put<ApiResponse<Doctor>>(`${apiUrl}/${id}`, doctor);
  }

  /** Eliminar un doctor */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}
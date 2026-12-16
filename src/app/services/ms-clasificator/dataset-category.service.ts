import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageRequest, PagedResponse } from '@models/ms-clasificator';
import { DatasetCategory, DatasetCategoryExtended } from '@models/ms-clasificator/DatasetCategory/DatasetCategory';

const apiUrl = `${environment.url_backend_clasificator}/api/dataset-categories`;

/** Cuerpo de POST /api/dataset-categories */
export interface DatasetCategoryCreate {
  name: string;
  numValue: number;
  datasetId: number;
}

@Injectable({
  providedIn: 'root'
})
export class DatasetCategoryService {
  constructor(private http: HttpClient) {}

  /** Obtener todas las categorías paginado → PagedResponse<DatasetCategoryResponseDTO> */
  findAll(pageRequest: PageRequest = {}): Observable<ApiResponse<PagedResponse<DatasetCategoryExtended>>> {
    const params = new HttpParams({ fromObject: { ...pageRequest } as Record<string, string> });
    return this.http.get<ApiResponse<PagedResponse<DatasetCategoryExtended>>>(`${apiUrl}`, { params });
  }

  /** Obtener una categoría por ID → DatasetCategoryResponseDTO */
  findById(id: number): Observable<ApiResponse<DatasetCategoryExtended>> {
    return this.http.get<ApiResponse<DatasetCategoryExtended>>(`${apiUrl}/${id}`);
  }

  /** Obtener categorías por dataset → List<DatasetCategorySummaryDTO> */
  findByDatasetId(datasetId: number): Observable<ApiResponse<DatasetCategory[]>> {
    return this.http.get<ApiResponse<DatasetCategory[]>>(`${apiUrl}/dataset/${datasetId}`);
  }

  /**
   * Crear una nueva categoría de dataset → DatasetCategoryResponseDTO.
   * Los tres campos son obligatorios en el backend (DatasetCategoryCreateDTO).
   */
  create(datasetCategory: DatasetCategoryCreate): Observable<ApiResponse<DatasetCategoryExtended>> {
    return this.http.post<ApiResponse<DatasetCategoryExtended>>(`${apiUrl}`, datasetCategory);
  }

  /** Actualizar una categoría de dataset */
  update(id: number, data: Partial<DatasetCategory>): Observable<ApiResponse<DatasetCategoryExtended>> {
    return this.http.put<ApiResponse<DatasetCategoryExtended>>(`${apiUrl}/${id}`, data);
  }

  /** Eliminar una categoría de dataset */
  delete(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${apiUrl}/${id}`);
  }
}

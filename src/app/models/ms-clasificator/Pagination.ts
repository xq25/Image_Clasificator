export interface PageRequest {
  page?: number;
  size?: number;
  sortBy?: string;
  direction?: 'asc' | 'desc';
}

/** Una página de resultados de búsqueda: los ítems y si es la última. */
export interface SearchPage<T> {
  items: T[];
  last: boolean;
  /** Páginas y resultados en total, si el servidor los informa (para un paginador). */
  totalPages?: number;
  totalElements?: number;
}

/** Búsqueda en el servidor por texto y número de página (empieza en 0). */
export type SearchFn<T> = (query: string, page: number) => import('rxjs').Observable<SearchPage<T>>;

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

/**
 * Extrae el contenido de una respuesta paginada (PagedResponse)
 * o de un array plano (formato antiguo del backend).
 */
export function extractContent<T>(data: PagedResponse<T> | T[] | undefined | null): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.content ?? [];
}

/**
 * Extrae los metadatos de paginación de una respuesta del backend.
 * Si el backend devuelve array plano, simula una sola página con todos los elementos.
 */
export function extractPaginationMeta<T>(data: PagedResponse<T> | T[] | undefined | null): Pick<PagedResponse<T>, 'totalPages' | 'totalElements' | 'last'> {
  if (!data) return { totalPages: 1, totalElements: 0, last: true };
  if (Array.isArray(data)) return { totalPages: 1, totalElements: data.length, last: true };
  return { totalPages: data.totalPages ?? 1, totalElements: data.totalElements ?? 0, last: data.last ?? true };
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { ApiResponse } from '@app/models/ms-clasificator';

/** Un permiso de ms-security: URL real de la API, con los ids (ADR-013), y método HTTP. */
export interface PermissionRequirement {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
}

/**
 * Pregunta a ms-security si el usuario actual puede usar una URL con un método.
 * Usa `POST /api/public/security/permissions-validation`, la misma verificación que hace
 * ms-clasificator en cada petición, así que el menú muestra exactamente lo que el backend permite
 * (docs/diseno/DD-007).
 *
 * Los resultados se guardan por sesión; `clear()` los borra (al iniciar o cerrar sesión).
 */
@Injectable({ providedIn: 'root' })
export class PermissionCheckService {
  private readonly endpoint = `${environment.url_backend}/api/public/security/permissions-validation`;
  private cache = new Map<string, Observable<boolean>>();
  private cachedToken: string | null = null;

  constructor(private http: HttpClient) {}

  /** ¿El usuario de este token puede usar `method url`? Ante cualquier error responde false. */
  can(req: PermissionRequirement, token: string | null): Observable<boolean> {
    if (token !== this.cachedToken) {
      this.cache.clear();
      this.cachedToken = token;
    }
    const key = `${req.method} ${req.url}`;
    let result = this.cache.get(key);
    if (!result) {
      result = this.http
        .post<ApiResponse<boolean>>(this.endpoint, { url: req.url, method: req.method })
        .pipe(
          map((res) => res?.data === true),
          catchError(() => of(false)),
          shareReplay(1),
        );
      this.cache.set(key, result);
    }
    return result;
  }

  /** Valida varios permisos en paralelo y devuelve un mapa `"METHOD url" → boolean`. */
  canAll(reqs: PermissionRequirement[], token: string | null): Observable<Map<string, boolean>> {
    const unique = [...new Map(reqs.map((r) => [`${r.method} ${r.url}`, r])).values()];
    if (!unique.length) return of(new Map());
    return forkJoin(unique.map((r) => this.can(r, token))).pipe(
      map((results) => new Map(unique.map((r, i) => [`${r.method} ${r.url}`, results[i]]))),
    );
  }

  clear(): void {
    this.cache.clear();
    this.cachedToken = null;
  }
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

const apiUrl = `${environment.url_backend_clasificator}/api/medical-images`;
/** Cuántas imágenes se guardan en memoria (la actual y las precargadas). */
const CACHE_SIZE = 4;

/**
 * Caché en memoria de las imágenes pedidas. Va en una clase sin dependencias para que el
 * interceptor y el cierre de sesión puedan vaciarla sin depender de HttpClient (evita una
 * dependencia circular HttpClient → interceptor → servicio → HttpClient).
 */
@Injectable({ providedIn: 'root' })
export class SecureImageCache {
  readonly entries = new Map<number, Observable<Blob>>();

  /** Olvida las imágenes en memoria (p. ej. al cerrar sesión). */
  clear(): void {
    this.entries.clear();
  }
}

/**
 * Lee las imágenes médicas por el endpoint protegido `GET /api/medical-images/{id}/content`
 * (ADR-014): exige el JWT (lo agrega el interceptor) y valida pertenencia en ms-clasificator.
 * Las imágenes nunca llegan como URL pública; se entregan como Blob y la directiva
 * `appSecureImage` las muestra con un `blob:` que libera al terminar.
 *
 * Guarda en memoria las últimas imágenes pedidas (no en disco ni en localStorage) para
 * poder precargar la siguiente en la pantalla de clasificación.
 */
@Injectable({ providedIn: 'root' })
export class SecureImageService {
  constructor(private http: HttpClient, private store: SecureImageCache) {}

  private get cache(): Map<number, Observable<Blob>> {
    return this.store.entries;
  }

  /** Bytes de la imagen. Errores: 400 (no existe o no es suya), 403, 503 (almacenamiento). */
  content(id: number): Observable<Blob> {
    const cached = this.cache.get(id);
    if (cached) {
      // Refrescar su posición (LRU)
      this.cache.delete(id);
      this.cache.set(id, cached);
      return cached;
    }
    const request = this.http.get(`${apiUrl}/${id}/content`, { responseType: 'blob' }).pipe(
      catchError((err) => {
        this.cache.delete(id); // no guardar errores
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.cache.set(id, request);
    while (this.cache.size > CACHE_SIZE) {
      this.cache.delete(this.cache.keys().next().value!);
    }
    return request;
  }

  /** Pide la imagen sin mostrarla, para que la siguiente aparezca sin espera. */
  prefetch(id: number | undefined | null): void {
    if (id == null) return;
    this.content(id).subscribe({ error: () => undefined });
  }

  /** Olvida las imágenes en memoria (p. ej. al cerrar sesión). */
  clear(): void {
    this.store.clear();
  }
}

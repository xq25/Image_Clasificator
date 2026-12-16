import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { ApiResponse } from '@app/models/ms-clasificator/ApiResponse';

/** Resumen de ms-security (`GET /api/security-stats`). */
export interface SecurityStats {
  users: number;
  /** Usuarios distintos con alguna sesión abierta ahora. */
  activeUsers: number;
  /** Sesiones abiertas ahora: activas, sin vencer y que no son de recuperar contraseña. */
  openSessions: number;
  roles: number;
  permissions: number;
  usersWithoutRole: number;
  /** Los primeros usuarios sin rol, por nombre (hasta 6). */
  usersWithoutRoleSample: UserWithoutRole[];
}

export interface UserWithoutRole {
  id: string;
  name: string;
  email: string;
}

/** Conteos de ms-security para el Panel (docs/diseno/DD-008). Ante cualquier error devuelve null. */
@Injectable({ providedIn: 'root' })
export class SecurityStatsService {
  private readonly url = `${environment.url_backend}/api/security-stats`;

  constructor(private http: HttpClient) {}

  get(): Observable<SecurityStats | null> {
    return this.http.get<ApiResponse<SecurityStats>>(this.url).pipe(
      map((res) => res?.data ?? null),
      catchError(() => of(null)),
    );
  }
}

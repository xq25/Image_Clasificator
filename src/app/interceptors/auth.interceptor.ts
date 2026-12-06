import { Injectable } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
  HttpErrorResponse
} from '@angular/common/http';
import { catchError, from, Observable, switchMap, throwError } from 'rxjs';
import { SecurityService } from '@app/services/ms-security/security';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from '../../environments/environment';
import { SecureImageCache } from '@app/services/ms-clasificator/secure-image.service';

/** Mensaje del filtro de ms-clasificator cuando ms-security no respondió (no es un token inválido). */
const SECURITY_VALIDATION_FAILED = 'Error al validar permisos';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {

  constructor(
    private securityService: SecurityService,
    private router: Router,
    private secureImages: SecureImageCache,
  ) {}

  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = this.securityService.activeToken;

    // Si la solicitud es para rutas públicas, no adjunta el token
    if (request.url.includes('/login') ||
        request.url.includes('/register') ||
        request.url.includes('/token-validation') ||
        request.url.includes('/reset-password') ||
        request.url.includes('/get-temporal-session')) {
      return next.handle(request);
    }

    // Adjunta el token a la solicitud
    let authRequest = request;
    if (token) {
      authRequest = request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
    }

    const isClasificator = request.url.startsWith(environment.url_backend_clasificator);
    // Peticiones de fondo de imágenes y contadores (ADR-014): sus errores los maneja quien llama
    // (appSecureImage queda en estado de error; el contador no se muestra), sin alertas ni redirecciones.
    const isImageBackground = isClasificator && /\/medical-images\/.*\/(content|count)$/.test(request.url.split('?')[0]);

    return next.handle(authRequest).pipe(
      catchError((err: HttpErrorResponse) => {
        // Todas las respuestas de error usan ApiResponse { success, message, timestamp }
        const errorBody = err.error || {};
        const backendMessage: string = (typeof errorBody === 'object' && errorBody.message) || 'Error desconocido';

        // ms-clasificator responde 401 "Error al validar permisos" cuando ms-security no respondió:
        // no es un token vencido, así que no se cierra la sesión; se ofrece reintentar.
        if (isClasificator && err.status === 401 && backendMessage === SECURITY_VALIDATION_FAILED) {
          return this.offerRetry(request, next, err, backendMessage);
        }

        switch (err.status) {
          case 401: // Token faltante, inválido o expirado
            Swal.fire({
              title: 'Sesión expirada',
              text: backendMessage,
              icon: 'warning',
              timer: 5000
            });
            // Limpiar token, imágenes en memoria (ADR-014) y redirigir a login
            this.secureImages.clear();
            this.securityService.logout();
            this.router.navigateByUrl('/auth/authentication/login');
            return new Observable<never>();

          case 403: // Sin permisos para la ruta
            if (isImageBackground) return throwError(() => err);
            Swal.fire({
              title: 'Acceso denegado',
              text: backendMessage,
              icon: 'error',
              timer: 5000
            });
            this.router.navigateByUrl('/dashboard');
            return new Observable<never>();

          case 503: // ms-security no disponible (altas/consultas de pacientes y doctores)
            return this.offerRetry(request, next, err, backendMessage);

          case 400:
            // En ms-clasificator el 400 es validación, formato o negocio: lo muestra el componente
            // con su `message` (apiErrorMessage), para no duplicar el aviso.
            if (!isClasificator) {
              Swal.fire({ title: 'Error', text: backendMessage, icon: 'error', timer: 5000 });
            }
            return throwError(() => err);

          case 413: // Archivo mayor al límite de subida (10 MB)
            Swal.fire({ title: 'Archivo demasiado grande', text: backendMessage, icon: 'error', timer: 5000 });
            return throwError(() => err);

          case 404: // Ruta inexistente
            // Transición ADR-014: /content y /count pueden no estar desplegados todavía; quien los
            // llama (appSecureImage, contadores) cae al modo anterior sin alertar al usuario.
            if (isImageBackground) {
              return throwError(() => err);
            }
            Swal.fire({ title: 'Petición no válida', text: backendMessage, icon: 'error', timer: 5000 });
            return throwError(() => err);

          case 405: // Método no permitido
          case 415: // Content-Type no soportado
            Swal.fire({ title: 'Petición no válida', text: backendMessage, icon: 'error', timer: 5000 });
            return throwError(() => err);

          case 0: // Sin conexión con el servidor
            Swal.fire({ title: 'Sin conexión', text: 'No se pudo conectar con el servidor', icon: 'error', timer: 5000 });
            return throwError(() => err);

          case 500:
          default:
            Swal.fire({
              title: 'Error',
              text: backendMessage,
              icon: 'error',
              timer: 5000
            });
            return throwError(() => err);
        }
      })
    );
  }

  /**
   * Servicio de seguridad no disponible: ofrece reintentar la misma petición.
   * Si el usuario cancela, propaga el error para que el componente libere su estado de carga.
   */
  private offerRetry(
    request: HttpRequest<any>,
    next: HttpHandler,
    err: HttpErrorResponse,
    message: string
  ): Observable<HttpEvent<any>> {
    return from(Swal.fire({
      title: 'Servicio de seguridad no disponible',
      text: message,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Reintentar',
      cancelButtonText: 'Cancelar',
    })).pipe(
      switchMap(result => result.isConfirmed
        ? this.intercept(request, next)
        : throwError(() => err))
    );
  }
}

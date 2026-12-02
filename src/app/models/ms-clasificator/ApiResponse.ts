/** Formato común de respuesta de ms-clasificator (ver docs/api/README.md §3). */
export interface ApiResponse<T> {
  success: boolean;
  /** Siempre viene, en español, listo para mostrar. */
  message: string;
  /** No viene en errores ni en operaciones sin contenido (p. ej. DELETE). */
  data?: T;
  /** Fecha-hora del servidor, ISO sin zona. */
  timestamp?: string;
}

/**
 * Devuelve el `message` del ApiResponse de un error HTTP (o de una respuesta con success=false).
 * Si no viene (p. ej. sin conexión), usa el texto de respaldo.
 */
export function apiErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado'): string {
  const e = err as { error?: { message?: unknown }; message?: unknown; status?: number } | null;
  const fromBody = e?.error && typeof e.error === 'object' ? e.error.message : undefined;
  if (typeof fromBody === 'string' && fromBody.trim()) return fromBody;
  // Respuesta 2xx con success=false
  if (e && !('status' in e) && typeof e.message === 'string' && e.message.trim()) return e.message;
  if (e?.status === 0) return 'No se pudo conectar con el servidor';
  return fallback;
}

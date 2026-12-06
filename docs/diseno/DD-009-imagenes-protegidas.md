# DD-009 — Imágenes médicas protegidas en el front

- **Estado:** Aceptada
- **Fecha:** 2026-12-05
- **Implementa:** la fase 4 del ADR-014 de ms-clasificator (pertenencia de los datos clínicos y entrega protegida de imágenes).
- **Archivos:**
  - `src/app/components/secure-image/secure-image.directive.ts`
  - `src/app/services/ms-clasificator/secure-image.service.ts`

## Contexto

El front mostraba las imágenes con `<img [src]="imageUrl">`. Esa URL era una URL pre-firmada de MinIO **válida por 7 días**:

- cualquiera que la copiara podía ver la imagen sin sesión;
- la cola del doctor traía una URL por cada imagen pendiente, aunque se muestra de a una;
- el menú y el Panel descargaban esa cola solo para contar.

Con el ADR-014, ms-clasificator entrega las imágenes por `GET /api/medical-images/{id}/content`, que exige el JWT y valida la pertenencia del dato. `imageUrl` queda obsoleto y llega en `null`.

## Decisión

### Mostrar imágenes: directiva `appSecureImage`

```html
<img [appSecureImage]="image.id" alt="Imagen médica a clasificar" />
```

- **Cómo pide la imagen:** usa `HttpClient`, que agrega el token por el interceptor, pide `/content` como `Blob` y lo muestra con `URL.createObjectURL`.
- **Cuándo la libera:** el `blob:` se libera con `URL.revokeObjectURL` al cambiar de imagen o al destruir el componente.
- **Estados:** mientras carga, `secure-image--loading` (barra animada); si falla, `secure-image--error`. Los estilos están en `assets/scss/tokens/_secure-image.scss`.
- **Texto alternativo:** describe la imagen. No se usa el `imageKey`, que es la ruta del archivo en el almacenamiento.

### Caché solo en memoria y precarga

- `SecureImageService` guarda en memoria las últimas **4** imágenes pedidas. **Nunca** en disco, `localStorage` ni caché HTTP: el backend responde con `no-store`.
- La pantalla de clasificación **precarga la siguiente imagen**, así deslizar no tiene espera.
- **Al cerrar sesión** (menú de perfil, o un 401 del interceptor), la caché se vacía, para que el siguiente usuario del equipo no vea imágenes del anterior.

### Contadores sin descargar la cola

El menú lateral y el Panel cuentan los pendientes con `GET /api/medical-images/undianosed/doctor/{doctorId}/image-type/{t}/count`. Ya no descargan la cola ni reciben URLs.

### Transición

Mientras `/content` y `/count` no estén desplegados en un entorno:

| Caso | Comportamiento |
|---|---|
| `/content` responde **404** (la ruta no existe) | La directiva usa `secureImageFallback`, la `imageUrl` vieja, si viene |
| `/count` responde **404** | Se cuenta la cola como antes |
| Esos 404 | El interceptor no muestra la alerta "Petición no válida" |

**Quitar la transición** cuando el endpoint esté desplegado en todos los entornos y nginx deje de exponer `/api/minio` (fase 0, `TODO ADR-014 fase 3/4`). Hay que borrar:

- `secureImageFallback` y su uso en las plantillas;
- el respaldo con la cola en `ClassificationOverviewService`;
- la excepción del 404 en `auth.interceptor.ts`.

## Permisos en ms-security

`/content` y `/count` necesitan su permiso. Sin él, ms-clasificator responde 403. Como son peticiones de fondo, el interceptor del front no muestra "Acceso denegado" ni redirige al inicio: la imagen queda en estado de error y el contador no aparece.

| Permiso | Roles |
|---|---|
| `GET /api/medical-images/?/content` | admin, Doctor |
| `GET /api/medical-images/undianosed/doctor/?/image-type/?/count` | admin, Doctor |

`GET /api/medical-images/?/url` (URL de 60 s) no la usa el front y no necesita asignarse a ningún rol.

## Consecuencias

- Las pantallas que muestran imágenes son la clasificación y el historial de subidas de una historia clínica. Ambas usan la directiva. El detalle de una historia sigue mostrando solo íconos y no carga imágenes.
- Una imagen ajena se responde igual que "no encontrada" (ADR-014). La directiva queda en estado de error, sin URL ni detalles.
- La CSP de nginx (fase 0) ya permite `img-src blob:`.

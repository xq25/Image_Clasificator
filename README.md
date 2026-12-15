# Front: clasificador de imágenes médicas

Aplicación web (Angular 21 y Angular Material) del sistema de clasificación de imágenes médicas. Se apoya en dos servicios:

- **ms-security:** usuarios, sesiones, roles y permisos.
- **ms-clasificator:** pacientes, doctores, historias clínicas, catálogos, imágenes y clasificación.

En Docker la sirve **nginx**, que también reenvía las peticiones a esos servicios.

## Pantallas por rol

El menú y los botones no dependen del nombre del rol. El front le pregunta a ms-security, con `permissions-validation`, si el usuario puede abrir cada ruta, y muestra solo lo permitido (ver [Permisos en pantalla](#permisos-en-pantalla)). Con los permisos por defecto (ADR-010 de ms-security):

| Rol | Ve |
|---|---|
| `patient` | Panel, Mi perfil y **Mis visitas médicas**: sus historias, diagnósticos e imágenes |
| `doctor` | Panel, Mi perfil, Pacientes, historias clínicas (crear, editar y cargar datos clínicos, diagnósticos e imágenes) y **Clasificación** de su cola por área y tipo de imagen. Los catálogos, solo en lectura. |
| `catalog-admin` | Diagnósticos CIE-10 (con sub-diagnósticos), Tipos de imagen y datos clínicos, Áreas de evaluación y Datasets |
| `security-admin` | Usuarios, Roles y Permisos |
| `admin` | Todo lo anterior. Es el único que borra pacientes e historias clínicas. |

Las secciones **Mis visitas médicas** y **Clasificación** salen solo si el usuario es paciente o doctor en ms-clasificator. Un doctor sin áreas asignadas ve "Sin áreas asignadas".

Pantallas públicas (sin sesión), bajo `/auth`. El enlace del correo de recuperación abre `/reset-password?token=…`, fuera de `/auth`, donde se elige la contraseña nueva.

| Ruta | Qué hace |
|---|---|
| `login` | Correo y contraseña con reCAPTCHA, o Google, GitHub o Microsoft |
| `register` | Registro de paciente: usuario y datos del paciente (documento, fecha de nacimiento, sexo) en una sola petición |
| `validate2fa` | Código de 2FA enviado al correo |
| `authentication/forgot-password` | Pedir el enlace de recuperación por correo |

## Requisitos

- Node.js 20.19 o superior (la imagen de nginx compila con `node:20-alpine`).
- npm. Las dependencias se instalan con `npm install --legacy-peer-deps`, igual que en Docker.
- Para usar la aplicación, ms-security y ms-clasificator corriendo (ver el README del repositorio raíz).

## Configuración

Los archivos `environment` **no se versionan** porque llevan las claves de Firebase y reCAPTCHA. Créalos desde la plantilla:

```bash
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/environments/environment.example.ts src/environments/environment.prod.ts
```

- `environment.ts` es el que usan `ng serve` y `ng build --configuration development`.
- `environment.prod.ts` lo usa `ng build --configuration production`, que es lo que compila la imagen de nginx. Ahí va `production: true`.
- **Los dos tienen que existir para compilar:** la configuración de producción reemplaza un archivo por el otro.

| Campo | Qué es | Valor detrás de nginx |
|---|---|---|
| `production` | Modo de compilación | `true` |
| `url_backend` | Dirección de ms-security | `/api/security` |
| `url_backend_clasificator` | Dirección de ms-clasificator | `/api/clasificator` |
| `firebase` | Configuración web del proyecto de Firebase, para OAuth con Google, GitHub y Microsoft | — |
| `captchatkey` | Clave **pública** (*site key*) de reCAPTCHA v3. La secreta va en ms-security. | — |

Para saber de dónde sale cada valor y cómo se relaciona con los otros servicios, consulta el documento central [VARIABLES-DE-ENTORNO.md](../docs/VARIABLES-DE-ENTORNO.md) del repositorio raíz.

## Correr en local

```bash
npm install --legacy-peer-deps
npx ng serve
```

La aplicación queda en `http://localhost:4200` y se recarga al guardar.

**Importante:** en Docker los servicios no publican sus puertos al equipo; solo nginx sale por el puerto 80. Para `ng serve` tienes dos opciones:

- correr ms-security y ms-clasificator fuera de Docker y poner sus URLs en `environment.ts` (por ejemplo `http://127.0.0.1:8080` y `http://127.0.0.1:8081`);
- o publicar sus puertos en el `docker-compose` mientras desarrollas.

## Docker (nginx)

El contenedor `nginx` compila y sirve el front (`../nginx/Dockerfile`):

1. **Etapa de compilación:** instala las dependencias y ejecuta `ng build --configuration production` con `environment.prod.ts`.
2. **Etapa final:** copia `dist/TailwindAdmin/browser` a nginx y aplica `../nginx/nginx.conf`. Esa configuración:
   - sirve la aplicación, y cualquier ruta desconocida devuelve `index.html` para que el enrutador de Angular la resuelva;
   - reenvía `/api/security/` a ms-security y `/api/clasificator/` a ms-clasificator;
   - limita la frecuencia de login, 2FA, OAuth, registro y recuperación de contraseña. Al pasarse responde `429` con un `ApiResponse`, y el front lo muestra.

Desde la carpeta raíz (`Backend-Proyect`), después de cambiar el front:

```bash
docker compose up -d --build nginx
```

La aplicación queda en `http://localhost`.

## Compilar

```bash
npx ng build                                  # producción (por defecto): environment.prod.ts → dist/TailwindAdmin/browser
npx ng build --configuration development      # sin optimizar, con source maps: environment.ts
```

## Autenticación

**Sesión.** Al entrar, ms-security devuelve la sesión (token, usuario y estado del 2FA). El front la guarda en `localStorage` (clave `session`) desde `SecurityService`.

**Login con captcha y 2FA:**

1. `/auth/login` carga reCAPTCHA v3 con `captchatkey` y, al enviar, pide un token con la acción `login`.
2. Envía correo, contraseña y token del captcha a `POST /api/public/security/login`. ms-security valida el captcha con su clave secreta.
3. Si la cuenta tiene 2FA, la sesión queda en espera y el front lleva a `/auth/validate2fa`. El código llega por correo y se envía a `validateCode2FA`. Cuando el servidor dice que hay que empezar de nuevo, el front cierra la sesión y vuelve al login.
4. Con la sesión activa se entra al **Panel**.

**OAuth:**

- Google, GitHub y Microsoft abren la ventana de Firebase (`signInWithPopup`, en `OAuthService`).
- El token de Firebase se envía a `POST /api/public/security/login/oauth/{google|github|microsoft}`, y ms-security devuelve una sesión como la del login normal.

**Recuperar la contraseña:**

1. El usuario pide el enlace con su correo.
2. Al abrir el enlace, el front pide una sesión temporal.
3. Con esa sesión, que solo sirve para `PUT /api/users/{id}/password`, guarda la contraseña nueva. Esa sesión nunca se guarda como sesión normal.

**Guards:**

- `authenticationGuard` protege toda la aplicación. Sin sesión activa manda a `/auth/login`, y con el 2FA pendiente, a `/auth/validate2fa`.
- `noAuthenticationGuard` impide volver al login con la sesión abierta.

**Interceptor** (`interceptors/auth.interceptor.ts`):

- Agrega `Authorization: Bearer <token>` a cada petición. Deja pasar sin cambios las rutas públicas (login, registro, recuperación) y las que ya traen su propio `Authorization`, como el cierre de sesión o el cambio de contraseña con la sesión temporal.
- Traduce los errores a avisos con el mensaje que manda el servidor (`ApiResponse.message`):

| Respuesta | Qué hace el front |
|---|---|
| `401` | Sesión expirada: cierra la sesión y lleva al login |
| `403` | Acceso denegado: vuelve al Panel |
| `503` | Un servicio no está disponible: ofrece **Reintentar** |
| `400`, `413`, `404`/`405`/`415`, `500` | Muestra el mensaje |
| `0` | Sin conexión |

Los formularios muestran además el error dentro del panel, y no se pueden volver a enviar sin cambiar algún campo.

### Permisos en pantalla

`PermissionCheckService` (`services/ms-security/permission-check.service.ts`) pregunta `POST /api/public/security/permissions-validation` con la **URL real** y el método, por ejemplo `GET /api/patients` o `DELETE /api/clinical-records/42`. Es la misma verificación que hace ms-security al recibir la petición.

- `can(…)` responde una ruta y `canAll(…)` varias a la vez. Las respuestas se guardan en memoria mientras no cambie el token.
- El **menú lateral** (`SideBarService`) muestra cada entrada solo si el usuario puede abrir su listado.
- Las pantallas ocultan los botones de crear, editar o borrar que el usuario no puede usar.
- Ocultar un botón no reemplaza la seguridad: el servidor vuelve a verificar cada petición.

## Estructura

```
src/app/
  components/     componentes reutilizables (formulario y tabla dinámicos, buscador de diagnósticos, visor de imágenes…)
  guards/         guards de autenticación
  interceptors/   interceptor de token y errores
  layouts/        diseño público (auth) y diseño con menú (full)
  models/         tipos de ms-security y ms-clasificator
  pages/          pantallas: authentication, panel, profile, ms-clasificator/*, ms-security/*
  services/       acceso a la API por servicio
docs/diseno/      decisiones de diseño de la interfaz (DD-001 … DD-009)
```

Las decisiones de diseño (tokens y temas, tipografía, menú lateral, panel, imágenes protegidas…) están en [docs/diseno](docs/diseno/README.md).

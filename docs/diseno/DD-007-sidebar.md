# DD-007 — Menú lateral según permisos reales y datos de clasificación

- **Estado:** Aceptada
- **Fecha:** 2026-12-04
- **Archivos:**
  - `src/app/services/side-bar.service.ts` (catálogo `MENU` y secciones dinámicas)
  - `src/app/services/ms-security/permission-check.service.ts`
  - `src/app/services/ms-clasificator/classification-queue.store.ts`
  - `src/app/services/ms-clasificator/classification-overview.service.ts` (cálculo compartido con el Panel, DD-008)
  - `src/app/layouts/full/sidebar/nav-item/`

## Contexto

El menú venía de la plantilla:

- **Visibilidad por IDs de rol fijos.** Lo que veía cada usuario dependía de tres IDs de rol escritos en `environment.ts` (`fullAccessRoleId`, `securityAccessRoleId`, `doctorRole`). Darle a un rol permiso sobre una pantalla en ms-security no cambiaba el menú, y recrear un rol lo rompía.
- **Textos en inglés y duplicados.** "Patients" y "Medical Diagnostics" aparecían dos veces.
- **Íconos de Iconify**, contra lo que define DD-005.
- **Una lista estática sin uso**, `sidebar-data.ts`.
- **Ningún dato útil para el doctor.** No mostraba cuántas imágenes tenía pendientes, y los tipos de imagen sin dataset activo aparecían igual y fallaban al entrar.

## Decisión

### 1. Visibilidad por permisos de ms-security

Cada entrada declara el permiso que necesita, normalmente el `GET` del listado de su pantalla:

```ts
{ displayName: 'Pacientes', iconName: 'personal_injury', route: '/patients/list',
  requires: { url: '/api/patients', method: 'GET' } }
```

Al cargar el menú, `PermissionCheckService` consulta en paralelo `POST /api/public/security/permissions-validation` con `{url, method}` y el JWT del usuario.

- Es una ruta pública de ms-security y aplica **la misma regla que usa ms-clasificator en cada petición**. Por eso el menú muestra exactamente lo que el backend deja usar.
- Los resultados se guardan mientras dure el token. Con otro usuario o al reiniciar sesión, se vuelve a consultar.
- Una entrada sin `requires` (Panel, Mi perfil) se ve siempre.

Con esto se eliminan `fullAccessRoleId`, `securityAccessRoleId` y `doctorRole` de `environment*.ts`. Queda solo `patientRole`, que usa el registro.

### 2. Secciones

| Sección | Entradas | Se muestra si… |
|---|---|---|
| Inicio | Panel, Mi perfil | siempre |
| Clasificación | Un grupo por área del doctor → sus tipos de imagen | el usuario es doctor (`exist-relation-doctor`) |
| Mi salud | Mis visitas médicas | el usuario es paciente (`exist-relation-patient`) |
| Gestión clínica | Pacientes, Doctores, Áreas de evaluación | permiso `GET` de cada listado |
| Catálogos y datasets | Diagnósticos CIE-10, Tipos de imagen y datos clínicos, Datasets | permiso `GET` de cada listado |
| Seguridad | Usuarios, Roles, Permisos | permiso `GET` de cada listado |

Una sección sin entradas visibles no aparece. Los textos van en español y sin duplicados.

### 3. Datos en Clasificación

- **Tipo de imagen con dataset activo** (`GET /api/datasets/image-type/{id}`): enlaza a `/classification/{id}` y muestra un contador con las imágenes pendientes del doctor.
- **Tipo sin dataset activo:** aparece deshabilitado con la etiqueta "Sin dataset". Antes fallaba al entrar.
- **Área sin tipos activos:** no aparece.
- **Doctor sin áreas:** una línea deshabilitada, "Sin áreas asignadas · Pide acceso".

**Contador de pendientes** (`ClassificationQueueStore`, basado en *signals*):

- El menú lo llena con el tamaño de la cola `GET /api/medical-images/undianosed/doctor/{d}/image-type/{t}`.
- La pantalla de clasificación lo sincroniza al cargar la cola y le resta 1 en cada deslizamiento exitoso. El número del menú baja en vivo, sin recargar.
- Con 0 pendientes el contador no se muestra.

### 4. Carga progresiva

El menú emite dos veces:

1. Primero las secciones por permisos, que son consultas en paralelo.
2. Después agrega Clasificación y Mi salud, que dependen de consultas encadenadas: doctor → áreas → tipos → dataset y cola.

El usuario puede navegar mientras se completa. Si una parte falla, el resto se muestra igual.

### 5. Presentación

- **Íconos de Material Icons** (DD-005):
  - `dashboard`, `account_circle`, `monitor_heart` (área), `swipe` (tipo de imagen);
  - `personal_injury`, `medical_services`, `account_tree`, `menu_book`, `biotech`, `dataset`;
  - `group`, `admin_panel_settings`, `vpn_key`, `event_note`.
- **Contador:** píldora `--med-primary` con texto `--med-on-primary`. En el ítem activo se invierte.
- **Etiqueta de estado:** `.nav-hint`, con la tipografía `--med-caption` en color muted.
- **Nombres largos en el submenú:** terminan en "…" en vez de cortar palabras, y el nombre completo va en el `title` del ítem.

### 6. Buscador "Ir a…" del header

- **Qué hace:** busca entre las **mismas entradas del menú** que el usuario puede ver, incluidos los tipos de imagen a clasificar. Lo hace a través del *signal* `SideBarService.sections`, así que nunca ofrece una pantalla sin permiso.
- **Cómo busca:** ignora tildes y mayúsculas y combina palabras. Por ejemplo, "eco card" encuentra "Ecocardiograma · Clasificación · Cardiología General". Muestra hasta 8 resultados.
- **Uso:** con Enter o con un clic navega a la pantalla. El atajo **Ctrl+K** (⌘K en Mac) enfoca el buscador desde cualquier pantalla.
- **Código:** `src/app/layouts/full/header/quick-nav/`.

## Cómo agregar una pantalla al menú

1. En `MENU` de `side-bar.service.ts`, sumar la entrada en su sección. Necesita:
   - `displayName` en español;
   - `iconName` de Material Icons;
   - `route`;
   - `requires: { url: '/api/<recurso>', method: 'GET' }`.
2. Comprobar que el permiso exista en ms-security con esa URL exacta y asignarlo a los roles que deban verla. Los ids en la URL se escriben como `?`.
3. No hay que tocar roles en el front.

## Alternativas descartadas

- **Seguir con IDs de rol en `environment.ts`:** se desincroniza con ms-security y obliga a desplegar el front para cambiar quién ve qué.
- **Leer los permisos del usuario con `user-role` + `role-permission`:** esos endpoints de administración exigen permisos que un doctor o un paciente no tienen (devolverían 403).
- **Calcular el contador con `GET /api/image-diagnostics/doctor/{id}`:** cuenta lo clasificado, no lo pendiente.

## Consecuencias y pendientes

- **Costo del contador.** La API solo expone la cola completa, con una URL firmada por imagen, así que el contador descarga la cola de cada tipo con dataset. Con colas grandes o muchos tipos conviene un endpoint de conteo en ms-clasificator:

  ```
  GET /api/medical-images/undianosed/doctor/{d}/image-type/{t}/count
  ```

  Cuando exista, solo cambia `resolveImageType` en `side-bar.service.ts`.
- **Tiempo de carga.** ms-security tarda hasta unos 2,5 s por validación de permiso (medido en Docker local). La carga progresiva evita que el menú quede vacío mientras tanto.
- **Panel (`/dashboard`).** Sigue mostrando el contenido de muestra de la plantilla; rehacerlo con datos reales es una tarea aparte.

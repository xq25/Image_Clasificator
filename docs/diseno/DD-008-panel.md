# DD-008 — Panel de inicio con datos reales según quién entra

- **Estado:** Aceptada
- **Fecha:** 2026-12-04
- **Archivos:**
  - `src/app/pages/panel/`
  - `src/app/services/ms-clasificator/classification-overview.service.ts`
  - `src/app/services/ms-clasificator/stats.service.ts`

## Contexto

`/dashboard` mostraba siete componentes de muestra de la plantilla con datos inventados: el saludo "Welcome back! John", tarjetas de "Payroll/Events", gráficos de ingresos y ganancias, transacciones y proyectos. Nada de eso tenía relación con el hospital ni con la clasificación.

## Decisión

Un Panel armado con datos de ms-clasificator y ms-security, **por bloques que dependen de quién entra**. Cada bloque:

- se muestra solo si el usuario tiene el permiso del endpoint que lo alimenta, con el mismo `PermissionCheckService` del menú (DD-007), así que nunca muestra un 403;
- carga por su cuenta, con un esqueleto mientras espera; un error en un bloque no afecta a los demás;
- usa solo tokens, tipografía y Material Icons (DD-002 a DD-005), en claro y en oscuro.

| Bloque | Se muestra si… | Datos |
|---|---|---|
| **Saludo** | siempre | Nombre del usuario y su contexto ("Doctor en Cardiología General", "Paciente") |
| **Tu trabajo de clasificación** | el usuario es doctor | Pendientes en total; una tarjeta por tipo de imagen con su área, pendientes y botón **Clasificar** (deshabilitada si no tiene dataset activo) |
| ↳ Clasificadas por ti, últimas clasificaciones, reparto por categoría | además, permiso `GET /api/image-diagnostics/doctor/?` | Total, las 5 más recientes (categoría, imagen, fecha) y barras por categoría sobre las últimas 100 |
| **Mi salud** | el usuario es paciente | Cantidad de visitas, la última (fecha y motivo) y enlace a "Mis visitas médicas" |
| **Resumen del sistema** | permiso `GET /api/<recurso>/count` de cada indicador | Pacientes, doctores, imágenes médicas, clasificaciones, datasets, diagnósticos CIE-10 |
| **Seguridad** | permiso `GET /api/security-stats` (roles `admin` y `security-admin`) | Usuarios, usuarios con sesión abierta, sesiones abiertas, roles y permisos en una sola petición; usuarios, roles y permisos enlazan a su gestión. Si hay usuarios sin rol, los lista (hasta 6, con "Y N más") y cada uno tiene "Asignar rol", que abre Usuarios con su panel de roles (`/users/list?roles=<id>`) |
| **Pendientes de configuración** | permiso `GET /api/medical-image-types` y/o `GET /api/evaluation-areas` | Tipos de imagen sin dataset activo y áreas sin doctores, cada uno con su enlace "Resolver". Muestra 6 y "Y N más"; si no hay ninguno, "Todo configurado" |

### Reparto por categoría: barras, no dona

Para comparar cuántas clasificaciones hay en cada categoría se usan **barras horizontales ordenadas de mayor a menor, en un solo tono (`--med-primary`)**, con la cifra y el porcentaje al lado:

- **Por qué no una dona:** las barras alineadas sobre una misma base permiten comparar valores cercanos con más exactitud que los sectores de una dona.
- **Sin librería:** el gráfico es HTML y CSS con tokens, así que no necesita `ng-apexcharts` y cambia solo con el tema y la temporada.
- **Accesibilidad:** cada fila lleva un `title` con nombre, cantidad y porcentaje, y las cifras están impresas, así que el dato no depende solo del color.

### Datos compartidos con el menú

El cálculo de "doctor → áreas → tipos de imagen → dataset activo → pendientes" se movió del menú a `ClassificationOverviewService`:

- se calcula **una vez por usuario** y lo usan el menú y el Panel;
- la cola de cada tipo se descarga una sola vez;
- los pendientes viven en `ClassificationQueueStore`, así que el número del Panel y el del menú bajan en vivo cuando el doctor clasifica.

## Alternativas descartadas

- **Mantener los gráficos de la plantilla con datos reales:** sus formas (ingresos mensuales, ganancias anuales) no corresponden a ningún dato del dominio.
- **Un panel distinto por rol (admin, doctor, paciente):** un mismo usuario puede tener varios roles, por ejemplo administrador y doctor a la vez. Los bloques por permiso se combinan solos.
- **Dona para el reparto por categoría:** ver arriba.

## Consecuencias

- Se eliminaron `pages/starter` y los componentes de muestra `mathew-anderson`, `top-cards`, `revenue-updates`, `yearly-breakup`, `monthly-earnings`, `recent-transactions` y `top-projects`.
- **Tiempo de carga.** ms-security tarda hasta unos 2,5 s por validación de permiso. Los bloques aparecen a medida que cargan; en Docker local el Panel completo tardó unos 20 s.
- **Costo de las alertas.** Detectar tipos sin dataset hace una consulta `datasets/image-type/{id}` por tipo de imagen activo; con 13 tipos son 13 consultas. Un endpoint en ms-clasificator que liste los tipos sin dataset lo reduciría a una.
- **Permisos requeridos en ms-security.** Los permisos se guardan en la base de datos de ms-security, no en el repo. Cada entorno debe crear estos permisos (pantalla Permisos) y asignarlos a sus roles (pantalla Roles):

  | Permiso | Modelo | Roles | Para qué |
  |---|---|---|---|
  | `GET /api/image-diagnostics/doctor/?` | ImageDiagnostic | admin, Doctor | Panel: clasificadas por ti, últimas y reparto por categoría |
  | `DELETE /api/image-doctor-diagnostics/?` | ImageDoctorDiagnostics | admin, Doctor | Clasificación: quitar un sub-diagnóstico (sin él da 403) |
  | `GET /api/patients/document/TI?` | Patient | admin, Doctor, Patient | Historias de pacientes con documento TI (el de CC ya existía) |
  | `GET /api/patients/count` | Patient | admin | Panel: resumen del sistema |
  | `GET /api/doctors/count` | Doctor | admin | ídem |
  | `GET /api/medical-images/count` | MedicalImage | admin | ídem |
  | `GET /api/image-diagnostics/count` | ImageDiagnostic | admin | ídem |
  | `GET /api/datasets/count` | DataSet | admin | ídem |
  | `GET /api/medical-diagnostics/count` | MedicalDiagnostic | admin | ídem |

  Se crearon y asignaron en el entorno local el 2026-12-04, y se verificaron con `permissions-validation`.

  **Permisos de rutas que ya no existen.** Se borraron el 2026-12-04, porque apuntaban a rutas que no están en el código de ms-clasificator. Al borrar un permiso, ms-security también lo quita de los roles. Conviene borrarlos también en los demás entornos:

  | Permiso borrado | Motivo |
  |---|---|
  | `DELETE /api/medical-images/?/remove-patient/?` | La ruta ya no existe |
  | `PUT /api/medical-images/?/change-evaluation-area/?` | La ruta ya no existe |
  | `PUT /api/image-diagnostics/?` | Las clasificaciones ya no se editan (ADR-010) |
  | `PUT /api/datasets/?/change-diagnostic` | Se reemplazó por `PUT /api/datasets/?` |

  También se quitó una asignación del rol admin que apuntaba a un permiso ya borrado.

  **Asignación retirada.** Al rol **Patient** se le quitó `GET /api/user-role/role/?` (ver los usuarios que tienen un rol), porque un paciente no lo necesita y ninguna pantalla lo usa. El permiso sigue asignado a admin y a Security Admin. Patient conserva `GET /api/user-role/user/?`.

  **Cómo se escribe la URL:** como la compara ms-security, con los números y los ids de 24 caracteres reemplazados por `?`. Las letras no se reemplazan; por eso un documento `CC123` coincide con `CC?` y uno `TI123` necesita `TI?`.

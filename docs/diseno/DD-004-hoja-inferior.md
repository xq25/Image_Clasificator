# DD-004 — Hoja inferior única para ver, crear y editar

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Componente:** `src/app/components/bottom-sheet/` (`<app-bottom-sheet>`)

## Contexto

Cada listado mostraba el detalle o el formulario de un elemento de forma distinta:

- **Escritorio:** casi todos usaban un panel **lateral** (columna de 420px que comprimía la tabla).
- **Móvil:** esos mismos paneles salían como hoja **desde abajo**.
- **Datasets:** el detalle aparecía **debajo de la tabla**, dentro de la página.

El CSS del panel estaba copiado en 11 componentes. El equipo prefiere cómo se ve la hoja que sube desde abajo y pidió usarla en todos los casos.

## Decisión

Todas las acciones sobre un elemento (ver, crear, editar, asignar) se abren en una **hoja inferior** compartida, en todos los tamaños de pantalla:

```html
@if (panelOpen()) {
  <app-bottom-sheet ariaLabel="Panel de tipo de imagen" (closed)="closePanel()">
    <div sheetHeader class="panel-header">…título y botón cerrar…</div>
    <div class="panel-body">…detalle o formulario…</div>
  </app-bottom-sheet>
}
```

| Aspecto | Comportamiento |
|---|---|
| Posición | Fija abajo y centrada. Ancho máximo según `size`: `md` 720px, `lg` 960px (por defecto), `xl` 1200px (detalle de dataset). Ocupa el 100% en móvil. |
| Alto | Hasta el 88% de la ventana; el contenido se desplaza dentro de la hoja. |
| Encabezado | Lo marcado con el atributo `sheetHeader` (título, botón cerrar, avisos) queda fijo arriba y no se desplaza. En modo ver, `app-entity-detail` con `[closable]="true"` deja su encabezado fijo y muestra una X que emite `close`. |
| Forma | Esquinas superiores `--med-radius-lg` (20px), manija superior, sombra `--med-shadow-lg`. |
| Fondo | Capa `--med-backdrop`; un clic en el fondo cierra la hoja. |
| Teclado | `Esc` cierra la hoja, salvo que haya un desplegable abierto (`mat-select`, menú): ese primer `Esc` cierra solo el desplegable y no se pierde el formulario. Al abrir, el foco pasa a la hoja; al cerrar, vuelve al elemento que la abrió. |
| Página de fondo | No se desplaza mientras la hoja está abierta. |
| Animación | Sube en `--med-dur-base` con `--med-ease-out`. Se desactiva con `prefers-reduced-motion`. |
| Accesibilidad | `role="dialog"`, `aria-modal="true"` y `aria-label` propio de cada página. |
| Capas | Mientras está abierta, la hoja se monta en `<body>`, para quedar por encima del menú lateral. El contexto de apilamiento de `mat-sidenav-content` la dejaba debajo. |

La página sigue controlando cuándo se abre (`@if`) y aporta su cabecera y su cuerpo. La hoja solo pone el contenedor y su comportamiento.

## Alternativas descartadas

- **Mantener el panel lateral en escritorio:** comprime la tabla y no coincide con el comportamiento en móvil.
- **`MatBottomSheet` de Angular Material:** abre componentes por código (`open(Component, {data})`). Eso obligaba a extraer cada formulario a un componente propio y a pasar los datos por inyección, lo que suponía reescribir 11 páginas. `<app-bottom-sheet>` en cambio se declara en la plantilla y la migración es mínima.
- **Diálogo centrado (`MatDialog`):** el equipo prefirió la hoja que sube desde abajo.

## Consecuencias

- Páginas migradas:
  - ms-clasificator: historias clínicas, doctores, áreas de evaluación, CIE-10, tipos de imagen, pacientes, datos del sistema y datasets;
  - ms-security: permisos, roles y usuarios.
- Se eliminó el CSS duplicado de panel lateral (`.form-panel`, `.mobile-backdrop`, `.panel-open`, `.detail-panel`).
- La clase `.split-layout` queda como contenedor de una sola columna. Su limpieza entra en el paso de limpieza de estilos.
- Los diálogos de confirmación (`app-confirm-delete`) siguen siendo modales centrados: confirman una acción, no muestran un elemento.

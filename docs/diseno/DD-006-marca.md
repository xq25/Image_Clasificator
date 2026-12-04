# DD-006 — Marca medicalX · Hospital de Caldas

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Archivos:**
  - `src/assets/images/brand/`
  - `src/app/brand.ts`
  - `src/app/config.ts` (`brandVariant`)
  - `src/app/layouts/full/sidebar/branding.component.ts`

## Contexto

El front seguía mostrando la identidad de la plantilla administrativa: el logo "Tailwindadmin", su favicon y el título "TailwindAdmin - Angular". El equipo entregó los logos de la marca **medicalX · Hospital de Caldas**:

- **Símbolo:** una X formada por cuatro hojas, con cuatro granos de café en el centro.
- **Colores:** los de la paleta de DD-002 (azules, teal y verde).
- **Formatos:** logo horizontal (1200×420) e icono (420×420), en SVG y PNG.
- **Versiones:** clara y oscura.
- **Variantes:**
  - **base:** granos azules;
  - **café:** granos marrones;
  - **geométrica:** hojas rectas; solo existe en icono.

## Decisión

**Variante por defecto: base.** Se puede cambiar a café con `brandVariant: 'cafe'` en `src/app/config.ts`, sin tocar componentes, por ejemplo en una temporada o en una campaña regional.

### Dónde va cada pieza

| Lugar | Pieza | Versión |
|---|---|---|
| Menú lateral | Logo horizontal, 56px de alto | `on-light` en tema claro, `on-dark` en tema oscuro (se intercambian con el tema) |
| Login y registro, panel izquierdo (escritorio) | Logo horizontal, 80px de alto | `on-light` (estas pantallas son siempre claras) |
| Login y registro, sobre el formulario (móvil) | Logo horizontal, 48px de alto | `on-light` |
| Favicon y pestaña | Icono claro (SVG, con PNG de respaldo) | — |
| Ícono al guardar en el inicio de iPhone/Android | Icono claro PNG 420×420 | — |
| Título de la pestaña | "medicalX · Hospital de Caldas" | — |
| Color de la barra del navegador móvil (`theme-color`) | `#0020E0` | — |

### Reglas de uso

- **Usar siempre los SVG** de `src/assets/images/brand/`, a través de `brandAsset(tipo, fondo, variante)` en `src/app/brand.ts`. No se escriben rutas a mano.
- **Versión según el fondo:** `on-light` (texto `#263645`) va sobre fondos claros y `on-dark` (texto claro) sobre fondos oscuros.
- **Tamaño mínimo:** 40px de alto el logo horizontal y 24px el icono. Por debajo, "HOSPITAL DE CALDAS" deja de leerse.
- **No deformar, recolorear ni recortar.** Si hace falta otra versión, se pide al equipo de diseño.
- **Fondo del logo horizontal:** los archivos originales traen un fondo pintado (`#F3F5F9` / `#263645`). Al incorporarlos se quitó **solo ese rectángulo**, para que el logo se apoye sobre la superficie del menú o de la página. El icono conserva su cuadrado redondeado, porque es parte del icono de aplicación.
- **Texto del logo:** está dibujado con trazos, así que no depende de que la fuente esté cargada.

## Alternativas descartadas

- **PNG del logo horizontal:** no tiene transparencia (es RGB con el fondo pintado) y no escala en pantallas de alta densidad.
- **Usar el icono en el menú lateral:** el menú tiene ancho fijo de 270px y no usa modo colapsado, así que el logo completo entra y comunica el nombre del hospital.
- **Variante geométrica:** no tiene logo horizontal, así que no se usa por ahora. Si en el futuro se agrega un modo de menú colapsado, el icono (base o geométrico) es el candidato.

## Consecuencias

- Se eliminaron los recursos de la plantilla:
  - `src/assets/images/logos/dark-logo.svg`;
  - `src/assets/images/logos/light-logo.svg`;
  - `src/favicon.ico`, que también se quitó de los `assets` de `angular.json`.
- Las clases `.logodark` / `.logolight` de la plantilla se reemplazan por `.brand-on-light` / `.brand-on-dark` (en `src/assets/scss/dark/_dark.scss`).
- Archivos incorporados a `src/assets/images/brand/`:
  - logo horizontal e icono, claro y oscuro, en variantes base y café;
  - PNG del icono claro.

  El zip original tiene además las versiones geométricas y los PNG, que no se usan.

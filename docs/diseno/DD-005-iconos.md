# DD-005 — Íconos: solo Material Icons, sin emojis

- **Estado:** Aceptada
- **Fecha:** 2026-12-02

## Contexto

El proyecto carga cuatro fuentes de íconos:

- Material Icons (`<mat-icon>`);
- Font Awesome (`@fortawesome/fontawesome-free`);
- Tabler (`angular-tabler-icons`);
- Iconify (script de `code.iconify.design`).

En la práctica, unos 250 usos son de Material Icons. Además había emojis en la interfaz: 👋 en el saludo del dashboard y ✓/○ en las reglas de contraseña. El equipo pidió usar la librería de íconos disponible y no emojis.

## Decisión

- **Toda la interfaz usa `<mat-icon>` (Material Icons).**
  - Tiene íconos clínicos suficientes: `medical_services`, `monitor_heart`, `biotech`, `vaccines`, `healing`, `local_hospital`, `bloodtype`, `stethoscope` y `radiology`.
  - Hereda el color y el tamaño del texto con el atributo `inline`.
- **No se usan emojis** en plantillas ni en mensajes de la interfaz. Reemplazos hechos:

  | Antes | Ahora |
  |---|---|
  | 👋 (dashboard) | `<mat-icon inline>waving_hand</mat-icon>` |
  | ✓ (regla cumplida) | `<mat-icon inline>check_circle</mat-icon>` |
  | ○ (regla pendiente) | `<mat-icon inline>radio_button_unchecked</mat-icon>` |

- **Accesibilidad:** los íconos decorativos llevan `aria-hidden="true"`. Un botón que solo tiene ícono lleva `aria-label`.
- **Color:** el ícono hereda el color del texto (`currentColor`). Para dar énfasis se usa un token (`color: var(--med-primary)`), no un hex.

### Excepción: logos de marcas de terceros

Los botones "Continuar con Google / GitHub / Microsoft" del login usan los logos de **Font Awesome** (`fab fa-google`, `fa-github`, `fa-microsoft`). Material Icons no incluye logos de marcas, y esos botones deben mostrar el logo de cada proveedor. Es el único uso permitido de Font Awesome. Por eso Font Awesome no se puede quitar del proyecto mientras existan esos botones.

### Header y menú de perfil

El header y el menú de perfil también usan Material Icons:

- **Header:** `menu`, `search`, `dark_mode` / `light_mode`.
- **Menú de perfil:** `person`, `manage_accounts`, `logout`.

Antes usaban Iconify y Tabler.

## Alternativas descartadas

- **Mezclar librerías según el ícono:** produce estilos de trazo inconsistentes y más peso descargado.
- **Tabler como librería principal:** obligaba a migrar los ~250 usos actuales sin ganar nada clínicamente relevante.

## Consecuencias

- Font Awesome, Tabler e Iconify ya no deberían recibir usos nuevos. Quitarlas del proyecto (`package.json`, `styles.scss`, `index.html`) es una tarea aparte. Antes hay que comprobar que ninguna pantalla de la plantilla dependa de ellas.

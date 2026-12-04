# DD-002 — Tokens de diseño, tema claro/oscuro y temporadas

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Archivos:**
  - `src/assets/scss/tokens/_tokens.scss`
  - `src/assets/scss/tokens/_seasons.scss`
  - `src/assets/scss/themecolors/_medical_theme.scss`
  - `src/app/config.ts`

## Contexto

- **Estilos dispersos.** Había unos 850 colores hex y 500 tamaños de fuente escritos directamente en los `.scss` de los componentes, sobre una plantilla administrativa (azul `#5D87FF`, DM Sans). Cambiar la estética obligaba a editar decenas de archivos.
- **Lo que pide el equipo:**
  - una estética médica, con azules, blanco y bordes suaves;
  - tema claro y oscuro;
  - poder cambiar el aspecto por temporadas sin tocar componentes.
- **Paleta.** Sale de la web de un hospital: azules `#0020E0` / `#011DCC` / `#001699`, celestes `#13B7FF` a `#EEF8FE`, teal `#009DAC`, verde `#3BB867`, grises azulados `#263645` / `#65717B` / `#E2E5F1` / `#F3F5F9`.

## Decisión

Una única capa de **tokens CSS** (`--med-*`), organizada en tres niveles:

1. **Paleta base** (`--med-blue-500`, `--med-sky-50`…): los hex de la paleta. No se usan directamente en componentes.
2. **Roles** (`--med-primary`, `--med-surface`, `--med-text-muted`, `--med-success`…): es lo que consumen los componentes.
3. **Forma y movimiento:**
   - radios `--med-radius-xs/sm/md/lg/pill` (6, 8, 12, 20 y 999px);
   - sombras suaves `--med-shadow-sm/md/lg`;
   - espaciado `--med-space-1…6`;
   - duraciones `--med-dur-*`.

| Rol | Claro | Oscuro |
|---|---|---|
| `--med-primary` | `#0020E0` | `#5BC3EF` |
| `--med-secondary` | `#13B7FF` | `#89D4F4` |
| `--med-accent` | `#009DAC` | `#33C6D4` |
| `--med-success` | `#3BB867` | `#5FD08A` |
| `--med-bg` | `#F3F5F9` | `#121C26` |
| `--med-surface` | `#FFFFFF` | `#16212C` |
| `--med-border` | `#E2E5F1` | `#2B3B4C` |
| `--med-text` | `#263645` | `#EEF8FE` |
| `--med-text-muted` | `#65717B` | `#9AA7B2` |

### Mecanismo de temas (clases en `<html>`)

| Clase | Origen | Efecto |
|---|---|---|
| `light-theme` / `dark-theme` | Botón sol/luna del header (`options.theme`) | `html.dark-theme` redefine los roles |
| `medical_theme` | `config.ts → activeTheme` | Conecta Angular Material (`--mat-sys-*`) y los colores de Tailwind con los tokens |
| `season-<nombre>` | `config.ts → activeSeason` | Redefine solo los tokens de acento (`--med-accent`, `--med-secondary` y sus `-soft`) |

- En **modo oscuro** el primario pasa de `#0020E0` a `#5BC3EF`: el azul profundo no tiene contraste suficiente sobre fondo oscuro.
- **Una temporada** no cambia `--med-primary`: el azul es la identidad médica. Cada temporada define siempre su variante oscura.
- Los temas de la plantilla (`blue_theme`, `aqua_theme`…) siguen existiendo, pero ya no son los temas por defecto.

## Alternativas descartadas

- **Variables Sass (`$primary`):** se resuelven al compilar y no permiten cambiar el tema en tiempo de ejecución ni tener temas por temporada.
- **Paleta generada por Angular Material (`mat.$azure-palette`):** produce tonos que no son los del hospital, y los componentes propios (fuera de Material) no la usan.
- **Un archivo SCSS por temporada con overrides por componente:** escala mal y se desincroniza.

## Consecuencias

- Los componentes nuevos o migrados usan solo `var(--med-*)`.
- **Limpieza (estética, paso 3):** se migraron a tokens los ~850 colores fijos de los `.scss` de componentes y páginas:
  - la paleta índigo y gris de la plantilla pasó a roles `--med-*`;
  - los `rgba(...)` pasaron a `color-mix(in srgb, var(--med-*) N%, transparent)`;
  - se eliminaron los bloques `:host-context(.dark-theme)` escritos a mano, porque los tokens ya resuelven el modo oscuro.
- **Colores fijos que se conservan a propósito:**
  - el rojo de la marca de Google en el botón de login;
  - `CATEGORY_COLORS` de la clasificación (DD-001);
  - el fondo negro de previsualización de imágenes.
- Cambiar la paleta de toda la app consiste en editar `_tokens.scss`.

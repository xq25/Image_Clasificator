# DD-003 — Tipografía: Manrope, Inter y JetBrains Mono

- **Estado:** Aceptada (opción A entre tres propuestas)
- **Fecha:** 2026-12-02
- **Archivos:**
  - `src/index.html` (carga de fuentes)
  - `src/assets/scss/tokens/_tokens.scss` (tokens `--med-h1`…)
  - `src/assets/scss/tokens/_typography.scss` (estilos globales)

## Contexto

La plantilla usaba DM Sans en todo el sitio, y los tamaños se fijaban en cada componente, lo que daba títulos de 16px junto a párrafos de 14px. Se buscaba una tipografía con lectura médica: sobria, legible en tablas densas y con buena distinción de los números y los códigos CIE-10.

## Decisión

| Uso | Fuente | Motivo |
|---|---|---|
| Títulos (`h1`–`h4`) | **Manrope** 600–700 | Geométrica y moderna; transmite confianza sin perder sobriedad |
| Texto, tablas, formularios | **Inter** 400–600 | Muy legible en pantalla, con buenos números tabulares |
| Códigos CIE-10 e ids | **JetBrains Mono** 500 | Distingue `0`/`O` e `1`/`l` y alinea los códigos |

Las tres se cargan desde Google Fonts en `index.html`. DM Sans se deja de cargar.

### Escala

| Token / clase | Peso · tamaño / interlineado | Uso |
|---|---|---|
| `--med-h1` · `h1`, `.med-h1` | 700 · 28/1.25 · Manrope | Título de página |
| `--med-h2` · `h2`, `.med-h2` | 700 · 22/1.3 · Manrope | Sección, título de tarjeta |
| `--med-h3` · `h3`, `.med-h3` | 600 · 18/1.35 · Manrope | Panel, hoja inferior |
| `--med-h4` · `h4`, `.med-h4` | 600 · 16/1.4 · Manrope | Subsección |
| `--med-subtitle` · `.med-subtitle` | 500 · 15/1.5 · Inter, color `--med-text-muted` | Bajada de títulos |
| `--med-body` · `body`, `.med-body` | 400 · 15/1.6 · Inter | Párrafos |
| `--med-body-sm` · `.med-body-sm` | 400 · 14/1.55 · Inter | Tablas, formularios |
| `--med-label` · `.med-label` | 500 · 13/1.4 · Inter | Etiquetas, botones |
| `--med-caption` · `.med-caption` | 500 · 12/1.4 · Inter, color muted | Chips, metadatos |
| `--med-code` · `code`, `.med-code` | 500 · 13/1.4 · JetBrains Mono, color `--med-text-code` | Códigos CIE-10 |

Angular Material usa la misma familia: en `mat.theme` se fija `brand-family: Manrope` y `plain-family: Inter`.

## Alternativas descartadas

- **B — Poppins + Source Sans 3:** Poppins resulta más informal y pesada en títulos largos.
- **C — Solo DM Sans con escala nueva:** no requería fuentes nuevas, pero tiene menos carácter médico y peor distinción de los códigos.

## Consecuencias

- Los componentes no fijan `font-family` ni `font-size`: usan la etiqueta semántica o una clase `.med-*`.
- **Ya migrados a la escala:** los títulos y subtítulos de cabeceras (`.header-title`, `.page-title`, `.header-bar h2/p`), de paneles (`.panel-title`, `.detail-title`, `.card-title`) y de secciones (`.section-title`).
- **Pendiente:** el resto de `font-size` de componentes (tablas, chips, etiquetas), que se ajusta a la escala a medida que se toque cada pantalla.
- Se agregan tres familias de Google Fonts, aprobadas por el equipo el 2026-12-02.

# Decisiones de diseño (front)

Registro de las decisiones de diseño visual y de interacción del front. Cada decisión es un documento `DD-NNN` con su contexto, la decisión, las alternativas que se descartaron y sus consecuencias, igual que los ADR de ms-clasificator.

| Id | Decisión | Estado |
|---|---|---|
| [DD-001](DD-001-clasificacion-por-deslizamiento.md) | Clasificación de imágenes por deslizamiento (estilo tinder) | Aceptada |
| [DD-002](DD-002-tokens-y-temas.md) | Tokens de diseño, tema claro/oscuro y temporadas | Aceptada |
| [DD-003](DD-003-tipografia.md) | Tipografía: Manrope, Inter y JetBrains Mono | Aceptada |
| [DD-004](DD-004-hoja-inferior.md) | Hoja inferior única para ver, crear y editar | Aceptada |
| [DD-005](DD-005-iconos.md) | Íconos: solo Material Icons, sin emojis | Aceptada |
| [DD-006](DD-006-marca.md) | Marca medicalX · Hospital de Caldas: logos, favicon y variante | Aceptada |
| [DD-007](DD-007-sidebar.md) | Menú lateral según permisos reales y datos de clasificación | Aceptada |
| [DD-008](DD-008-panel.md) | Panel de inicio con datos reales según quién entra | Aceptada |
| [DD-009](DD-009-imagenes-protegidas.md) | Imágenes médicas protegidas (`appSecureImage`, ADR-014) | Aceptada |
| [DD-010](DD-010-registro-oauth.md) | Registro de paciente en el primer ingreso con Google, GitHub o Microsoft | Aceptada |

## Reglas rápidas para quien escribe componentes

1. **Colores, radios, sombras y tipografía solo con tokens** `var(--med-*)` ([DD-002](DD-002-tokens-y-temas.md)). Nunca un hex ni un `font-size` suelto.
2. **Títulos con etiquetas semánticas** (`h1`–`h4`) o con las clases `.med-h1`…`.med-caption` ([DD-003](DD-003-tipografia.md)).
3. **Íconos:** solo `<mat-icon>` (Material Icons), sin emojis ([DD-005](DD-005-iconos.md)).
4. **Bordes suaves:** usar `--med-radius-sm` en controles, `--med-radius-md` en tarjetas y `--med-radius-lg` en hojas.
5. **Ver, crear o editar un elemento se hace en `<app-bottom-sheet>`** ([DD-004](DD-004-hoja-inferior.md)). No se usan paneles laterales.
6. **Logos solo con `brandAsset()`** de `src/app/brand.ts` ([DD-006](DD-006-marca.md)), con la versión `on-light` u `on-dark` según el fondo.
7. **Pantallas nuevas en el menú:** se agregan en `MENU` (`side-bar.service.ts`) con su permiso `requires` de ms-security ([DD-007](DD-007-sidebar.md)); nunca por ID de rol.
8. **Imágenes médicas solo con `appSecureImage`** ([DD-009](DD-009-imagenes-protegidas.md)): nunca `<img [src]="imageUrl">` ni URLs de MinIO.
9. **Todo componente debe verse bien en claro y en oscuro.** Si un token no alcanza, se agrega un token nuevo en `_tokens.scss` con sus dos valores, no un override en el componente.

## Textos de la interfaz

- **Idioma:** todo en **español**, incluidos placeholders, errores de validación, `aria-label` y textos alternativos. No se mezclan textos en inglés de la plantilla ("Sign In", "Email Address", "My Profile").
- **Ortografía:** con tildes y ñ ("contraseña", "sesión", "años").
- **Mayúsculas:** solo al inicio de la frase ("Editar cuenta", no "Editar Cuenta"). Los botones empiezan con un verbo y no llevan punto: "Iniciar sesión", "Cerrar sesión", "Crear una".
- **Errores:** dicen qué falta o qué está mal, sin "Error:" ni "por favor". Por ejemplo: "Ingresa tu correo", "El correo no es válido".
- **Datos de muestra:** no se muestran notificaciones, avatares ni números de ejemplo. Si un dato no existe, el elemento no aparece. Por ejemplo, sin foto de perfil se muestran las iniciales del usuario.

## Cómo crear una temporada estética

Una temporada cambia el aspecto de toda la app sin tocar componentes. Solo se redefinen tokens de acento.

1. **Definir la clase** en `src/assets/scss/tokens/_seasons.scss` con sus dos variantes:
   ```scss
   html.season-verano {
     --med-accent: #f59e0b;
     --med-accent-soft: #fef3c7;
     --med-secondary: #0ea5e9;
     --med-secondary-soft: #e0f2fe;
   }
   html.dark-theme.season-verano {
     --med-accent: #fbbf24;
     --med-accent-soft: #3a2d0f;
     --med-secondary: #7dd3fc;
     --med-secondary-soft: #0b3a52;
   }
   ```
2. **Activarla** en `src/app/config.ts`: `activeSeason: 'verano'`. Para desactivarla se vuelve a `''`.
3. **Revisar el contraste** en claro y en oscuro: el texto sobre `--med-accent-soft` debe usar `--med-accent` o `--med-text`.

Temporadas disponibles: `octubre-rosa` y `navidad`.

**Regla:** el azul primario (`--med-primary`) es la identidad médica y no cambia por temporada. Si una campaña realmente lo exige, se documenta en un DD nuevo.

## Archivos

| Archivo | Contenido |
|---|---|
| `src/assets/scss/tokens/_tokens.scss` | Paleta base, roles de color, radios, sombras, espaciado, movimiento y tipografía (claro y `html.dark-theme`) |
| `src/assets/scss/tokens/_seasons.scss` | Temporadas (`html.season-*`) |
| `src/assets/scss/tokens/_typography.scss` | Estilos globales de `body`, `h1`–`h4` y clases `.med-*` |
| `src/assets/scss/themecolors/_medical_theme.scss` | Conexión de Angular Material (`--mat-sys-*`) con los tokens |
| `src/app/config.ts` | `activeTheme: 'medical_theme'` y `activeSeason` |

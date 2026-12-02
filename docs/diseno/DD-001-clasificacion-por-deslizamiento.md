# DD-001 — Clasificación de imágenes por deslizamiento (estilo tinder)

- **Estado:** Aceptada (documenta la base existente)
- **Fecha:** 2026-12-02
- **Pantalla:** `src/app/pages/ms-clasificator/classification/classify.component.*` (ruta `/classification/:imageTypeId`)
- **Relacionada:** ADR-010 de ms-clasificator (un deslizamiento = un POST)

## Contexto

Un doctor clasifica muchas imágenes médicas de un mismo tipo (p. ej. electrocardiogramas) en las categorías del dataset activo de ese tipo. La tarea es repetitiva: lo importante es la velocidad y que el gesto sea inequívoco, con la imagen siempre como protagonista. Por eso se eligió una interacción de deslizamiento, al estilo de las apps de citas ("tinder").

## Decisión

### Modos según el número de categorías

| Categorías del dataset | Modo | Interacción |
|---|---|---|
| 1 a 4 | **Deslizamiento** | La imagen va al centro y cada categoría ocupa una dirección: 1 arriba, 2 izquierda, 3 derecha, 4 abajo. |
| 5 o más | **Botones** | La imagen va a la izquierda y la lista de categorías a la derecha, numeradas. |

Con más de 4 categorías no hay direcciones suficientes que se distingan sin ambigüedad. Por eso ese caso pasa a botones en lugar de usar diagonales.

### Gesto de deslizamiento

- **Umbral de clasificación:** se clasifica al soltar cuando el arrastre supera **80px** (`DRAG_THRESHOLD`). Por debajo, la tarjeta vuelve a su lugar.
- **Dirección:** gana el eje dominante (|x| contra |y|).
- **Respuesta visual durante el arrastre:**
  - la tarjeta se traslada y rota `x · 0.04°`;
  - a partir de 20px se resalta la zona destino;
  - un indicador con el nombre de la categoría y su número de códigos CIE-10 empieza a aparecer a los 15px y llega a opacidad total a los 55px (a la mitad del umbral).
- **Teclado:**
  - `↑ ← → ↓` clasifican en la categoría de esa dirección;
  - `D` descarta;
  - `Esc` cierra paneles;
  - con el panel de sub-diagnósticos abierto, `Enter` o `Esc` pasan a la siguiente imagen.
- **Colores por categoría:** cada categoría toma un color fijo según su posición. La paleta está en `CATEGORY_COLORS` y se usa en la tarjeta, la zona y el indicador, así que la misma categoría tiene siempre el mismo color.

### Flujo por imagen

1. **Clasificar:** deslizar (o tocar la categoría) hace **un solo** `POST /api/image-diagnostics` con `{doctorId, medicalImgId, datasetCategoryId}` (ADR-010). Mientras la petición está en curso, la tarjeta se bloquea con un indicador de carga para evitar dobles envíos.
2. **Detallar (opcional):** si la categoría tiene diagnósticos definidos, aparece un panel con esa lista (`diagnostics` de la respuesta). El doctor puede marcar uno o varios sub-diagnósticos (`POST`/`DELETE /api/image-doctor-diagnostics`) o seguir sin marcar nada.
3. **Avanzar:** pasa a la siguiente imagen de la cola (`/api/medical-images/undianosed/doctor/{d}/image-type/{t}`).

"No estoy seguro" y "Descartar" solo avanzan en la cola local, sin llamar a la API: la imagen vuelve a la cola en la próxima sesión.

### Jerarquía visual

- La **imagen** es el elemento dominante: va al centro, en tarjeta grande y con bordes suaves.
- Las **categorías** quedan en la periferia y muestran su número, la dirección, el nombre y la cantidad de códigos CIE-10.
- La **cabecera** muestra el diagnóstico padre del dataset y el progreso de la sesión (`clasificadas / total`).
- Los mensajes (toasts) muestran el `message` de la API, tanto en éxitos como en rechazos.

## Alternativas descartadas

- **Un formulario por imagen** (selects y botón guardar): es demasiado lento para clasificar en volumen.
- **Diagonales para tener hasta 8 categorías:** el gesto se vuelve ambiguo y propenso a errores, algo inaceptable en un contexto clínico.
- **Asignar automáticamente todos los códigos de la categoría** (el flujo previo a ADR-010): mezclaba clasificar con diagnosticar y generaba N peticiones por imagen.

## Consecuencias

- La pantalla depende de que el tipo de imagen tenga **dataset activo** y **área de evaluación**, y de que el doctor pertenezca a esa área. Si falta algo, se muestra un aviso y se redirige.
- Cualquier cambio estético de esta pantalla debe conservar:
  - el umbral y los ejes del gesto;
  - los atajos de teclado;
  - el color fijo por categoría;
  - el bloqueo durante la petición.
- La estética global (tokens, DD-002) se aplica a la pantalla. En cambio, la paleta `CATEGORY_COLORS` pertenece a esta decisión porque codifica categorías, no la marca.

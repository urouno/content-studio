# Diseño de Content Studio (v3 · "Studio")

Claro, neutro y ordenado para manejar mucha información. Resumen para mantenerlo coherente:

- **Tema:** claro por defecto (fondo `#f7f7f5`), con variante oscura gris grafito. Se cambia en **Ajustes → Apariencia**.
- **Letra:** solo Inter, también en títulos, guardada en `assets/letra/` (no se pide a Google). La monoespaciada es la del sistema y se reserva para código, URL y tokens; los números usan cifras tabulares, no otra fuente.
- **Color:** un solo acento (azul `#3355e0`); el color se usa solo para estados (urgente, por hacer, listo) y fases del flujo (`js/core/schema.js`). Botón principal en negro; los botones de IA son botones normales (sin violeta ni icono de destellos). Nada de degradados, desenfoques (glass), halos ni sombras de color. Logo plano.
- **Formas:** tarjetas 12 px, botones y campos 7–9 px, etiquetas 5 px (no píldoras; solo el interruptor es redondo), bordes finos. Sin franjas de color a la izquierda de las tarjetas ni cuadros de icono tintados.
- **Textos:** títulos en minúscula normal («Antes de publicar», no «Kit y Checklist de Publicación»), sin subtítulos de relleno ni descripciones que repiten el título.
- **Estructura:** barra lateral en escritorio (solo iconos entre 861 y 1100 px); en celular, menú inferior fijo (sin flotar) con Inicio, Ideas, **Crear**, Contenidos y **Más**.
- **Selector de marca:** una pestaña por marca, siempre hay una elegida (ya no existe «Todas»).
- **Panel:** cinco totales (ideas, guiones, en proceso, programados, publicados, con su % del total), acciones pendientes ordenadas por urgencia y próximas publicaciones por día con aviso de lo que falta.
- **Celular:** lo que se toca debe medir 44 px; en un enlace de texto crece el área, no el dibujo.
- **Quitar** un bloque, una toma, un color o una tipografía no pregunta: se va y ofrece «Deshacer» 6 segundos (`offerUndo` en `ui.js`).
- **Texto sobre el azul:** siempre `--accent-text` (blanco en claro, casi negro en oscuro, donde el azul es más claro).
- **Ideas:** tablero kanban de post-its (un solo color, sin arcoíris pastel) (Algún día → En valoración → Aprobadas). En celular se ve una columna a la vez.

Archivos: `css/tokens.css` y `css/pulse.css` (capas anteriores) y `css/studio.css` (capa actual: va al final y manda).

## Ideas sin cambiar la hoja de Google Sheets

- Aprobadas = estado «aprobada». Algún día = estado «idea» con prioridad 3. En valoración = estado «idea» con otra prioridad.
- Referencias de la idea (enlace, nota, imagen) = filas de «Referencias» con `ideaId`. Las imágenes subidas se guardan solo en el dispositivo («Recursos»).
- La IA, antes de aprobar, solo propone el texto de la idea. Al aprobarla, «Desarrollar ficha con IA» llena título, problema, objetivo, gancho, etc.

## Contenidos y guion (v3.1)

- **Contenidos** es solo una lista de las ideas aprobadas. Nada se llena ahí: etapa, guion, grabado, editado, publicado y **avance (%)** se calculan solos (`progressOf` en `js/services/workflow.js`).
- Avance en 4 pasos de 25 % cada uno: **Guion** (aprobado), **Grabación**, **Edición**, **Publicación** (guion generado sin aprobar = 10 %; programado = +15 %).
- Al abrir un contenido: línea de 4 pasos (Grabación y Edición se marcan con un clic), pestaña **Idea** con los datos para el guion y botón **Generar guion**.
- Datos que usa la IA para el guion (`js/views/content-idea.js`): formato, plataforma, duración, a quién le habla y qué le pasa, qué se lleva, ángulo propio, objetivo, tipo, cómo se graba, qué se puede mostrar o grabar, llamado a la acción y datos verificados. Si faltan los esenciales, se completan con IA antes de escribir.
- El guion sale **listo para grabar**: gancho, bloques con lo que se dice + tipo de toma (a cámara / de apoyo / pantalla) + cómo se graba, cierre, «Antes de grabar» y lista de tomas. Sin tiempos por bloque. Lineamientos en `RECORDING_GUIDE` (`js/services/prompts.js`).

## Recorrido de un contenido (v3.2)

Idea (tuya o de la IA) → **Guion** (la IA lo desarrolla, lo ajustas y lo apruebas) → **Grabación** (teleprompter + lista de tomas + toma por toma; «Ya está grabado») → **Edición** (copias el mensaje para Claude Code, la skill edita; «Ya está editado») → **Publicación** («Publicar ahora» o «Programar»; al confirmar queda en 100 %) → Resultados.
Cada pestaña empieza con una tarjeta de paso con su botón de confirmar. La línea de 4 pasos de arriba lleva a cada pestaña.

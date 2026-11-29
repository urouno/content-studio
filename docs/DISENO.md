# Diseño de Content Studio (v3 · "Studio")

Claro, neutro y ordenado para manejar mucha información. Resumen para mantenerlo coherente:

- **Tema:** claro por defecto (fondo `#f7f7f5`), con variante oscura gris grafito. Se cambia en **Ajustes → Apariencia**.
- **Letra:** Inter (Google Fonts). Sin conexión usa la letra del sistema.
- **Color:** un solo acento (azul `#3355e0`); el color se usa solo para estados (urgente, por hacer, listo) y fases del flujo (`js/core/schema.js`). Botón principal en negro; botón de IA con borde violeta, sin degradados ni brillos.
- **Formas:** tarjetas 12 px, botones y campos 7–9 px, bordes finos.
- **Estructura:** barra lateral en escritorio (solo iconos entre 861 y 1100 px); en celular, menú inferior con Inicio, Ideas, **Crear**, Calendario y **Más**.
- **Selector de marca:** una píldora por marca, siempre hay una elegida (ya no existe «Todas»).
- **Panel:** cinco totales (ideas, guiones, en proceso, programados, publicados, con su % del total), acciones pendientes ordenadas por urgencia y próximas publicaciones por día con aviso de lo que falta.
- **Ideas:** tablero kanban de post-its (Algún día → En valoración → Aprobadas). En celular se ve una columna a la vez.

Archivos: `css/tokens.css` y `css/pulse.css` (capas anteriores) y `css/studio.css` (capa actual: va al final y manda).

## Ideas sin cambiar la hoja de Google Sheets

- Aprobadas = estado «aprobada». Algún día = estado «idea» con prioridad 3. En valoración = estado «idea» con otra prioridad.
- Referencias de la idea (enlace, nota, imagen) = filas de «Referencias» con `ideaId`. Las imágenes subidas se guardan solo en el dispositivo («Recursos»).
- La IA, antes de aprobar, solo propone el texto de la idea. Al aprobarla, «Desarrollar ficha con IA» llena título, problema, objetivo, gancho, etc.

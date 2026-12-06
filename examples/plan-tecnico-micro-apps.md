# Plan técnico: de apps personales a producto

Cómo llevar tus micro apps (ropa, Foco, lentes, calendario en pareja, alimentación, carro y creación de contenido) de un uso personal a algo que otras personas puedan usar y, más adelante, pagar. Va por fases para que **no tengas que rehacer todo de golpe**.

---

## 1. Lo que tienes hoy (y por qué no es tan amateur)

**Tu forma actual:** repositorio público en GitHub → GitHub Pages → Safari → «Agregar a inicio». Los datos están en Google Sheets y se conectan con Apps Script.

Para **uso personal y para prototipos** es una buena arquitectura: no cuesta nada, no necesita servidor, los datos están en tu Drive y Claude la entiende muy bien. Es la misma base de Content Studio. El problema no es que sea amateur: es que **está pensada para una sola persona**.

### Dónde se rompe cuando la usa más gente

| Límite | Por qué importa |
|---|---|
| **Una hoja = una persona** | Si 100 personas usan tu app de ropa, sus datos se mezclan en tu hoja o cada una tiene que copiar su propia hoja y su propio Apps Script (difícil para alguien que no es técnico). |
| **No hay cuentas ni contraseñas** | No hay forma segura de que cada persona vea solo sus datos. |
| **Apps Script tiene cuotas** | Google limita las ejecuciones por día y las simultáneas; con muchos usuarios, la app se vuelve lenta o falla. |
| **Datos sensibles** | La graduación de lentes, la alimentación, la agenda en pareja y las fotos del análisis de color son datos personales: no deben vivir en tu Drive personal. |
| **Cobrar** | No hay forma razonable de conectar pagos y suscripciones. |
| **GitHub Pages** | Sus reglas de uso no permiten usarlo como hosting de un negocio o de un software que se vende como servicio. Para uso personal y demos está bien. |

---

## 2. Revisión de seguridad urgente (hazla hoy, 15 minutos)

Como tus repositorios son públicos, cualquiera puede leer el código **y todo su historial**. En cada repositorio de tus apps revisa:

1. **La URL de Apps Script** (`script.google.com/macros/s/…`). Si está en el código y el Apps Script no pide token, **cualquiera puede leer o borrar tus datos**. Solución: pedir un token como Content Studio (el token se escribe en la app y se guarda en el navegador, nunca en el repositorio).
2. **Claves de API** (de Claude, Gemini u otras). Nunca deben estar en el código; van en *Propiedades del script* de Apps Script.
3. **El ID de tu hoja de cálculo** (`docs.google.com/spreadsheets/d/…`) y si la hoja está compartida con «cualquier persona con el enlace».
4. **El historial:** borrar una clave en un commit nuevo no basta, sigue en el historial. Si alguna vez subiste una clave, **revócala y crea una nueva**.

> Content Studio pasa esta revisión: no hay URL de Apps Script, claves ni enlaces a la hoja en el repositorio ni en su historial, y el backend pide token. Úsalo como modelo para las demás.

Si quieres, añade los repositorios de tus otras apps a esta sesión y los reviso uno por uno.

---

## 3. Hacia dónde ir: una plataforma, siete apps

Como la idea es **una sola suscripción para todas tus herramientas**, la arquitectura debería ser igual: **una cuenta, una base de datos, un pago y varias apps**.

| Pieza | Hoy | Propuesta | Por qué |
|---|---|---|---|
| **Pantallas (frontend)** | HTML/JS en GitHub Pages | Igual (no hace falta cambiar a otro lenguaje), alojado en **Cloudflare Pages, Netlify o Vercel** | Planes gratuitos, permiten uso comercial y se conectan a tu repositorio igual que Pages |
| **Dominio** | `usuario.github.io/app` | Dominio propio: `tumarca.com`, con `ropa.tumarca.com`, `foco.tumarca.com`… | Marca, confianza y que «Agregar a inicio» muestre tu nombre |
| **Base de datos** | Google Sheets | **Supabase** (base de datos Postgres + cuentas + almacenamiento de fotos) | Plan gratuito, cuentas con correo, reglas para que cada persona vea solo sus datos y Claude la conoce muy bien |
| **Cuentas** | No hay | Inicio de sesión con correo (enlace mágico, sin contraseña) o con Google/Apple | El mismo correo sirve para la app y para El Laboratorio |
| **Pagos** | No hay | **Stripe** o un «merchant of record» como **Lemon Squeezy** o **Paddle** | Estos últimos cobran más comisión, pero se encargan de impuestos de otros países. Para México, revisa también **Mercado Pago** |
| **App instalable** | «Agregar a inicio» en Safari | Igual, como **PWA bien hecha**: manifiesto, iconos, modo sin conexión e instrucciones de instalación dentro de la app | Sin tiendas de apps ni comisiones de tienda. Tiendas solo si algún día hay demanda real |
| **Código** | Un repositorio público por app | Un repositorio con carpetas por app y una carpeta **compartida** (diseño, cuenta, pago) | Lo que arreglas una vez sirve para las siete apps |
| **Visibilidad del código** | Público | Público mientras sea beta (construir en público es tu marca); **privado** cuando cobres | Lo que vendes es el servicio, pero no regales la versión de pago lista para copiar |

> **¿Por qué no Firebase?** También sirve. Recomiendo Supabase porque es una base de datos de tablas (se parece a tus hojas de Sheets, así que el cambio mental es pequeño) y porque las reglas de privacidad por usuario son sencillas.

---

## 4. Ruta por fases (alineada con tu plan de negocio)

### Fase 1 · Meses 1–3: beta pública, sin reescribir nada
- Revisión de seguridad (sección 2).
- **Dominio propio** y mover el hosting a Cloudflare Pages o Netlify (mismo código).
- PWA bien hecha en la **app de ropa**: icono, nombre, pantalla de carga e instrucciones «Agregar a inicio».
- **Modo «trae tu hoja»** para quien quiera probarla ya: copia una plantilla de Google Sheets + Apps Script, como hace Content Studio con su guía de instalación. Es más técnico, así que es para El Laboratorio, no para todo el público.
- **Lista de espera** dentro de la app: correo + «¿qué te gustaría que hiciera?». Ese correo entra a El Laboratorio.
- Medición simple y respetuosa de la privacidad: cuántas personas abren la app cada semana.

### Fase 2 · Meses 3–6: la primera app de verdad
- Solo la app con más uso real (probablemente ropa) pasa a **Supabase con cuentas**.
- Las fotos del análisis de color se guardan cifradas y por usuario, o mejor: se analizan y **no se guardan**.
- Plan gratuito + plan de pago con Stripe o Lemon Squeezy; precio de **miembro fundador** para El Laboratorio.
- Aviso de privacidad y términos de uso (obligatorio en cuanto guardas datos de otras personas).

### Fase 3 · Mes 6 en adelante: la plataforma
- Las demás apps se suman a la **misma cuenta y la misma suscripción**, una por una.
- Panel «Mis herramientas»: una sola pantalla de inicio con todas las apps.
- Tus apps personales en Sheets pueden seguir funcionando para ti mientras migras.

---

## 5. Tus siete apps: orden y cuidados

| App | Decisión que quita | Encaje con la marca | Prioridad | Cuidado técnico o legal |
|---|---|---|---|---|
| **Ropa** | ¿Qué me pongo? | Muy alto: es la serie «Armario mínimo» | **1** (ya existe) | Fotos de la cara: no guardarlas o guardarlas cifradas |
| **Foco** | ¿Qué hago hoy? | Muy alto: es tu filosofía hecha app | **2** | Mercado lleno: diferenciarla por simple y sin culpa |
| **Lentes** | ¿Cuándo los cambio? ¿Cuál es mi graduación? | Alto: historia propia y nicho claro | **3** | Datos de salud; la app recuerda, no da indicaciones médicas |
| **Calendario en pareja** | ¿Cuándo nos vemos? ¿Quién hace qué? | Alto: carga mental compartida | **4** | Necesita cuentas compartidas entre dos personas (mejor directamente en Supabase). Crece sola: cada usuario invita a su pareja |
| **Alimentación** | ¿Qué como hoy? | Alto | 5 | Nada de dietas ni consejos de nutrición: planear comidas y lista del súper |
| **Carro** | ¿Qué le toca al carro? | Medio: depende del enfoque | 6 | Por definir (¿mantenimiento, verificación, seguro, gastos?) |
| **Creación de contenido** | ¿Qué publico? | Para otro público (creadores) | Aparte | Úsala para construir en público; venderla sería otro negocio |

**Regla:** una app nueva a la vez. Siete apps a medias van contra tu propio mensaje; una app terminada y usada es mejor contenido y mejor producto.

---

## 6. Cómo trabajar con Claude en esta migración

- Pídele **una fase a la vez** y que te explique cada decisión en español sencillo antes de escribir código.
- Antes de pasar una app a Supabase, pídele que escriba **pruebas** como las de Content Studio (`npm test`). Así sabrás que no se rompió nada sin revisar el código línea por línea (y es contenido para «Testear tu app sin ser programador»).
- Guarda las claves (Supabase, Stripe) solo en las variables de entorno del hosting, nunca en el repositorio.

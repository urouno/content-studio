// Base de conocimiento compartida entre marcas (Manual de guiones: contenido corto y largo).
// Las identidades de marca NUNCA se guardan aquí: viven en cada workspace.

export const LENGTH_MODES = [
  { id: 'corto', name: 'Corto (15–90 s)', defaultDuration: 45, minSec: 15, maxSec: 90, wpm: 155,
    desc: 'TikTok, Reels, Shorts. Frases <10 palabras, cambio visual cada 3–5 s y cierre en bucle.' },
  { id: 'largo', name: 'Largo (5–20 min)', defaultDuration: 480, minSec: 300, maxSec: 1200, wpm: 150,
    desc: 'YouTube largo. Gancho 0–15 s, credencial, mapa, capítulos con reinicio cada 60–90 s y CTA intermedio.' },
];

export const SCRIPT_FLOW = [
  'Objetivo: ¿vender, generar familiaridad o que te recuerden?',
  'Pregunta del público: ¿qué duda o dolor real responde? (no lo que tú quieres decir).',
  'Final primero: escribe la última frase (el mensaje que se lleva).',
  'Gancho: escribe la primera frase directa (sin ganchos vacíos).',
  'Medio: rellena con una estructura (E1–E15 o L1–L5), conectando con PERO / POR LO TANTO.',
  'Gancho visual: define qué se ve en el segundo 0.',
  'Leer en voz alta y recortar todo lo que no aporte.',
  'Pasar el checklist antes de grabar y el filtro de 3 preguntas.',
];

export const PRINCIPLES = [
  'Cada video se entiende solo: quién eres, qué haces y dónde estás, aunque sea la primera vez que te ven.',
  'Habla de los problemas y dudas reales del público, no de lo que la marca quiere contar.',
  'Triángulo obligatorio: se entiende a qué te dedicas + entretenido + profesional. Sin profesional es "dentista bailando" (no vende); sin entretenido es tesis doctoral (nadie lo ve).',
  'Prueba de los 11 años: si un niño de 11 años no lo entiende, simplifícalo sin perder precisión.',
  'Mostrar > decir: ponlo a prueba o demuéstralo en cámara, no solo lo afirmes.',
  'Nada genérico: di cosas que nadie dice o que casi nadie sabe, desde tu lente propia.',
  'El gancho es una excusa para hablar de lo que te interesa, nunca un gancho vacío; el desarrollo debe cumplir la promesa.',
  'La identidad de marca se mantiene en tono, vocabulario y estilo visual.',
  'No inventes datos, especificaciones, resultados ni beneficios. Marca lo que deba verificarse.',
];

export const WRITING_TECHNIQUES = [
  { id: 'T1', name: 'El baile: contexto ↔ conflicto', rule: 'Entre cada punto pon PERO o POR LO TANTO, nunca solo "y entonces". Cada respuesta abre una nueva pregunta (bucle abierto).' },
  { id: 'T2', name: 'Picos de atención', rule: 'Marca los momentos interesantes (mito roto, dato raro, resultado) y ordénalos de menor a mayor hasta el final. Si el mejor está tarde, súbelo al inicio.' },
  { id: 'T3', name: 'Frase = componente con objetivo', rule: 'Cada frase cumple una función (contexto, problema, característica, resultado, conflicto, prueba, CTA). La frase sin objetivo se borra.' },
  { id: 'T4', name: 'Ritmo irregular', rule: 'Mezcla frases cortas, medias y largas (borde derecho irregular). Lee siempre en voz alta. En corto: frases de <10 palabras y cambio visual cada 3–5 s.' },
  { id: 'T5', name: 'Tono conversacional', rule: 'Escribe como nota de voz o WhatsApp a un amigo. Háblale a UNA persona, no a "la audiencia".' },
  { id: 'T6', name: 'Dirección (final primero)', rule: 'Define primero la última frase (último gancho, tan memorable que den ganas de compartir). En corto, la última frase conecta en bucle con la primera.' },
  { id: 'T7', name: 'Lente propia', rule: 'Mismo tema que todos, ángulo tuyo (tu experiencia, tu dato, tu postura): ¿qué respuesta quiere mi público que nadie le ha dado?' },
];

export const HOOK_RULES = [
  'Primera frase directa: que quede claro de qué va el video.',
  'Prohibido el gancho vacío ("Espera a ver esto", "No vas a creer lo que pasó").',
  'Gancho visual siempre: imagen potente en el segundo 0 que confirme lo que dices.',
  'Texto en pantalla que repita o refuerce el gancho (mucha gente ve sin sonido).',
  'Ve al grano y enseña mientras hablas.',
];

export const SCRIPT_RULES = [
  'Lenguaje oral y cotidiano, como nota de voz a UNA persona; evita frases escritas ("proceder", "cabe destacar").',
  'Conecta cada bloque con PERO o POR LO TANTO (nunca solo "y entonces"); cada respuesta abre una nueva pregunta.',
  'Si una frase se puede quitar y se entiende igual, sobra. Cada frase cumple una función (contexto, problema, dato, característica, conflicto, prueba, resultado, transición o CTA).',
  'Define el final primero: última frase memorable; en video corto debe conectar en bucle con la primera frase.',
  'Coloca los picos de atención de menor a mayor; si el mejor momento ocurre tarde, anticípalo al inicio.',
  'Ritmo irregular: mezcla frases cortas, medias y largas; en video corto, prioriza frases de <10 palabras y cambio visual cada 3–5 s.',
  'Usa ejemplos cotidianos y analogías fáciles de visualizar (prueba de los 11 años).',
  'Un término técnico solo si es necesario: nómbralo una vez y explícalo enseguida con una comparación.',
  'Un solo CTA principal (en corto al final; en largo puedes añadir un CTA intermedio tras entregar valor), conectado con lo visto.',
  'El video debe entenderse solo: quién eres, qué haces y dónde estás, aunque sea la primera vez que te ven.',
];

export const SCRIPT_RULES_LONG = [
  'Gancho (0:00–0:15): promesa concreta + resultado + por qué verlo completo.',
  'Credencial breve (15–30 s): quién eres y por qué escucharte.',
  'Mapa al inicio: "vamos a verlo en N partes" (bucle abierto).',
  'Cada bloque/capítulo lleva: mini-gancho + contenido + ejemplo real + transición con PERO / POR LO TANTO.',
  'Reinicio de atención cada 60–90 s: cambio de plano, gráfico, historia o pregunta.',
  'CTA a mitad del video tras entregar valor real (ej. "Si te está gustando, tengo algo para ti").',
  'Clímax: deja el punto más fuerte para el final.',
  'Cierre: resumen en 1–2 frases + CTA + pregunta abierta para comentarios.',
];

export const KNOWLEDGE_LEVELS = [
  { id: 0, name: 'Nuevo', desc: 'Nunca ha oído del tema', rules: 'Cero tecnicismos. Analogía obligatoria. Una sola idea.' },
  { id: 1, name: 'Familiar', desc: 'Conoce el problema, no la solución', rules: 'Tecnicismos mínimos y explicados. Ejemplo cotidiano.' },
  { id: 2, name: 'Interesado', desc: 'Ha investigado y compara opciones', rules: 'Términos del sector explicados brevemente. Datos concretos verificables.' },
  { id: 3, name: 'Experto', desc: 'Profesional o aficionado avanzado', rules: 'Vocabulario técnico permitido. Profundidad. Evitar obviedades.' },
];

export const CONTENT_TYPES = [
  { id: 'venta', name: 'Venta / conversión', desc: 'Producto o servicio como solución a un problema concreto.' },
  { id: 'familiaridad', name: 'Familiaridad / autoridad', desc: 'Dudas resueltas, procesos, detrás de cámaras: genera confianza.' },
  { id: 'memorable', name: 'Memorable / emocional', desc: 'Historias, retos, series, causas: que te recuerden.' },
];

export const FUNNEL = [
  { id: 'tofu', name: 'Descubrimiento', goal: 'alcance' },
  { id: 'mofu', name: 'Consideración', goal: 'confianza' },
  { id: 'bofu', name: 'Decisión', goal: 'conversion' },
  { id: 'loyal', name: 'Comunidad', goal: 'comunidad' },
];

export const OBJECTIVES = [
  { id: 'alcance', name: 'Alcance', primary: ['views', 'reach', 'sendRate'], control: ['avgPct'] },
  { id: 'retencion', name: 'Retención', primary: ['avgPct', 'completion', 'retention3s'], control: ['durationSec'] },
  { id: 'interaccion', name: 'Interacción', primary: ['commentRate'], control: ['likeRate'] },
  { id: 'confianza', name: 'Confianza', primary: ['saveRate', 'profileVisits'], control: ['commentRate'] },
  { id: 'comunidad', name: 'Comunidad', primary: ['followsPer1k', 'commentRate'], control: ['sendRate'] },
  { id: 'conversion', name: 'Conversión', primary: ['inquiriesPer1k', 'conversionsPer1k', 'clicksPer1k'], control: ['views'] },
];

export const STRUCTURES = [
  // ---------- Video corto (15–90 s): E1–E15 ----------
  { id: 'tres-actos', code: 'E1', length: 'corto', name: 'E1 · Tres actos (base)', goal: ['alcance', 'confianza'],
    beats: ['Inicio: contexto + problema', 'Nudo: información ordenada con picos crecientes (PERO / POR LO TANTO)', 'Desenlace: conclusión o CTA'],
    when: 'Base universal para cualquier video corto.' },
  { id: 'lista', code: 'E2', length: 'corto', name: 'E2 · Bloques / Top N', goal: ['confianza', 'alcance'],
    beats: ['Gancho numérico apalancado en un dolor', 'Elementos 1…N: qué es → para qué sirve → en qué te beneficia', 'El mejor elemento al final (pico más alto)', 'Cierre / CTA'],
    when: 'Varios consejos, errores o productos. Cada ítem explicado, no solo nombrado.' },
  { id: 'pregunta-frecuente', code: 'E3', length: 'corto', name: 'E3 · Duda resuelta', goal: ['confianza', 'alcance'],
    beats: ['La pregunta tal como la hace el cliente', 'Respuesta corta y directa', 'Por qué (1 dato o explicación)', 'Tip extra que nadie dice', 'Cierre de autoridad / CTA'],
    when: 'Dudas reales y frecuentes del público. Cuanto más común la duda, más alcance.' },
  { id: 'problema-solucion', code: 'E4', length: 'corto', name: 'E4 · Dolor → Solución', goal: ['conversion', 'confianza'],
    beats: ['Si te pasa [dolor] (mostrarlo en segundo 0)', 'La causa', 'La solución en pasos', 'Resultado / antes y después', 'CTA'],
    when: 'Resolver un punto de dolor concreto. Ideal para "Si te pasa X, haz Y".' },
  { id: 'experimento', code: 'E5', length: 'corto', name: 'E5 · Experimento / Prueba', goal: ['alcance', 'confianza'],
    beats: ['"Hemos cogido…" + qué vamos a probar', 'Hipótesis o lo que la gente cree', 'La prueba en cámara (mostrar > decir)', 'Resultado inesperado', 'Lección + quién eres + CTA'],
    when: 'Demostrar en cámara en vez de afirmar. Muy visual.' },
  { id: 'comparativa', code: 'E6', length: 'corto', name: 'E6 · Comparativa X vs. Y', goal: ['alcance', 'interaccion'],
    beats: ['"Esto es X y esto es Y"', 'Criterio de comparación', 'Prueba o reacción de la gente', 'Ganador + por qué', 'CTA "¿cuál eliges?"'],
    when: 'Dilemas de compra, versiones de producto, "¿esto o esto?".' },
  { id: 'descubrimiento', code: 'E7', length: 'corto', name: 'E7 · Descubrimiento / Novedad (venta)', goal: ['conversion', 'alcance'],
    beats: ['"Necesitas esto en tu [lugar]" + producto visible', 'El problema que resuelve (que no sabías que tenías)', 'Demostración en cámara', 'Dónde / cómo conseguirlo (CTA: "Comenta X y te mando el enlace")'],
    when: 'Venta directa enseñando el producto desde el segundo 0.' },
  { id: 'todo-saber', code: 'E8', length: 'corto', name: 'E8 · Todo lo que debes saber de [X]', goal: ['confianza', 'conversion'],
    beats: ['"Si vas a [acción], antes tienes que saber esto"', '3–5 datos poco conocidos (nada genérico)', 'El error más caro', 'Cierre / CTA'],
    when: 'Presentar un servicio o decisión importante diciendo lo que nadie dice.' },
  { id: 'ideal-perfecto', code: 'E9', length: 'corto', name: 'E9 · Cómo debería ser [X] perfecto', goal: ['conversion', 'confianza'],
    beats: ['Pregunta: "¿Cómo debería ser [X] perfecto?"', 'Criterios del ideal', 'Tu producto cumpliéndolos (solo si de verdad es muy bueno)', 'CTA'],
    when: 'Educar en criterios de calidad y posicionar tu producto/servicio como estándar.' },
  { id: 'proceso', code: 'E10', length: 'corto', name: 'E10 · Proceso / Detrás de cámaras', goal: ['confianza', 'comunidad'],
    beats: ['"Hoy te enseño cómo hacemos [producto/servicio]"', 'Quién eres + dónde estás', 'Pasos visuales rápidos en orden', 'Resultado final apetecible', 'CTA'],
    when: 'Generar familiaridad y autoridad mostrando el proceso real.' },
  { id: 'recopilacion', code: 'E11', length: 'corto', name: 'E11 · Recopilación (N trabajos este mes)', goal: ['confianza', 'interaccion'],
    beats: ['"N [trabajos/proyectos] que he hecho este mes"', 'Uno por uno: 1 frase + dato (vistas, resultado)', 'El mejor al final', 'Pregunta al público / CTA'],
    when: 'Prueba social rápida y portafolio dinámico.' },
  { id: 'reaccion', code: 'E12', length: 'corto', name: 'E12 · Reacción / Excusa entretenida', goal: ['alcance'],
    beats: ['Momento entretenido o llamativo', 'Giro: "¿sabes cómo funciona esto?"', 'Explicación técnica sencilla de lo tuyo', 'Cierre de experto / CTA'],
    when: 'Usar algo entretenido o viral como excusa para explicar algo técnico.' },
  { id: 'historia', code: 'E13', length: 'corto', name: 'E13 · Historia personal (familiaridad)', goal: ['comunidad', 'confianza'],
    beats: ['"Todo empezó cuando…"', 'Conflicto (PERO)', 'Decisión / aprendizaje (POR LO TANTO)', 'Dónde estás hoy + por qué te importa el cliente', 'CTA'],
    when: 'Contenido memorable, origen de marca, casos de clientes con contexto.' },
  { id: 'no-volveria', code: 'E14', length: 'corto', name: 'E14 · Lo que no volvería a hacer', goal: ['confianza', 'alcance'],
    beats: ['"N cosas que no volvería a hacer si empezara de cero después de [credencial]"', 'Error → qué hacer en su lugar (por cada punto)', 'Punto extra / bonus', 'Quién eres + CTA'],
    when: 'Autoridad basada en experiencia real; genera guardados y comentarios.' },
  { id: 'serie', code: 'E15', length: 'corto', name: 'E15 · Serie (memorable)', goal: ['comunidad', 'alcance'],
    beats: ['"Día N de [reto]" o formato repetible', 'Avance del día', 'Momento emotivo o gracioso', 'Gancho al siguiente episodio / CTA'],
    when: 'Retos o formatos episódicos (truco: fusiona dos formatos que ya funcionan).' },

  // ---------- Video largo (5–20 min): L1–L5 ----------
  { id: 'largo-esqueleto', code: 'L1', length: 'largo', name: 'L1 · Esqueleto general (largo)', goal: ['retencion', 'confianza'],
    beats: ['Gancho (0:00–0:15): promesa concreta + resultado + por qué verlo completo', 'Credencial breve (15–30 s): quién eres y por qué escucharte', 'Mapa: "vamos a verlo en N partes" (bucle abierto)', 'Bloques/capítulos: mini-gancho + contenido + ejemplo + PERO/POR LO TANTO (reinicio cada 60–90 s)', 'CTA a mitad del video (tras entregar valor)', 'Clímax: el mejor punto al final', 'Cierre: resumen 1–2 frases + CTA + pregunta para comentarios'],
    when: 'Plantilla maestra para cualquier video largo de 5 a 20 minutos.' },
  { id: 'largo-tutorial', code: 'L2', length: 'largo', name: 'L2 · Tutorial / Guía por partes', goal: ['confianza', 'conversion'],
    beats: ['Gancho: "Si quieres [resultado], este video es largo: guárdalo"', 'Requisitos o base + mapa', 'Parte 1, 2, 3… (cada una con ejemplo real y reinicio cada 60–90 s)', 'Errores comunes + CTA intermedio', 'Casos / resultados con números', 'Cierre + CTA'],
    when: 'Guías completas paso a paso donde el espectador busca dominar un proceso.' },
  { id: 'largo-tecnicas', code: 'L3', length: 'largo', name: 'L3 · Técnicas / Consejos numerados', goal: ['alcance', 'retencion'],
    beats: ['Promesa: "Las N técnicas que más uso…" + "nunca volverás a hacerlo igual"', 'Credencial breve + mapa', 'Consejos 1…N: nombre → qué es → por qué funciona → ejemplo → cómo aplicarlo', 'CTA intermedio tras valor', 'El consejo más importante al final (clímax)', 'Recurso gratis / CTA + "¿quieres parte 2?"'],
    when: 'Listas profundas de alto valor (frameworks, métodos, herramientas).' },
  { id: 'largo-caso', code: 'L4', length: 'largo', name: 'L4 · Caso de éxito', goal: ['conversion', 'confianza'],
    beats: ['Resultado final primero ("de X a Y")', 'Situación inicial', 'Problemas en el camino (PERO)', 'Qué hicimos (POR LO TANTO) + CTA intermedio', 'Números reales + aprendizaje para el espectador', 'Cierre + CTA de servicio'],
    when: 'Demostrar resultados concretos y vender un servicio con evidencia.' },
  { id: 'largo-mito', code: 'L5', length: 'largo', name: 'L5 · Mito / Debate', goal: ['alcance', 'interaccion'],
    beats: ['Pregunta polémica ("¿X o Y?")', 'Postura común (lo que todo el mundo cree)', 'Datos y ejemplos que la rompen (PERO / POR LO TANTO)', 'Tu postura / conclusión (lente propia)', 'Pregunta a la comunidad + CTA'],
    when: 'Posicionar criterio propio, generar debate y atraer audiencia nueva.' },
];

// Compatibilidad con IDs antiguos guardados en guiones/ideas previos.
const LEGACY_STRUCTURE_ALIAS = {
  'paso-a-paso': 'proceso',
  'mito-realidad': 'largo-mito',
  auditoria: 'ideal-perfecto',
  'resultado-primero': 'descubrimiento',
};

export const structuresFor = (lengthMode) => (lengthMode ? STRUCTURES.filter((s) => s.length === lengthMode) : STRUCTURES);
export const structureById = (id) => STRUCTURES.find((s) => s.id === id) || STRUCTURES.find((s) => s.id === LEGACY_STRUCTURE_ALIAS[id]) || null;
export const isLongStructure = (id) => structureById(id)?.length === 'largo';
export function lengthModeFor({ lengthMode, platform, durationSec, structureId } = {}) {
  if (lengthMode === 'largo' || lengthMode === 'corto') return lengthMode;
  if (structureId && isLongStructure(structureId)) return 'largo';
  if (platform === 'youtube_long') return 'largo';
  if (Number(durationSec) >= 180) return 'largo';
  return 'corto';
}

export function targetWordsFor(durationSec, lengthMode = 'corto') {
  const sec = Number(durationSec) || (lengthMode === 'largo' ? 480 : 45);
  if (lengthMode === 'largo' || sec >= 180) return { approx: Math.round((sec / 60) * 150), range: `${Math.round((sec / 60) * 140)}–${Math.round((sec / 60) * 160)}` };
  if (sec <= 30) return { approx: Math.round(sec * 2.5), range: '40–80' };
  if (sec <= 60) return { approx: Math.round(sec * 2.5), range: '80–150' };
  return { approx: Math.round(sec * 2.5), range: `${Math.round(sec * 2.2)}–${Math.round(sec * 2.7)}` };
}

export const HOOK_LAYERS = [
  { id: 'narrado', name: 'Narrado', desc: 'Primera frase hablada directa (sin ganchos vacíos).' },
  { id: 'visual', name: 'Visual', desc: 'Imagen potente en el segundo 0 que confirma lo que dices (resultado, problema, objeto).' },
  { id: 'textual', name: 'Textual', desc: 'Texto en pantalla en 0–3 s que repite o refuerza el gancho.' },
  { id: 'auditivo', name: 'Auditivo', desc: 'Sonido inicial: objeto, efecto, silencio + golpe.' },
];

export const HOOK_PATTERNS = [
  { id: 'lista', code: 'G1', name: 'G1 · N elementos + característica + acción', template: '[N] [elementos] que [característica] y que [acción]', use: 'Curiosidad, guardados' },
  { id: 'pregunta', code: 'G2', name: 'G2 · Pregunta frecuente', template: 'Si tengo [situación], ¿qué hago?', use: 'Autoridad, dudas' },
  { id: 'experimento', code: 'G3', name: 'G3 · Hemos cogido… + experimento', template: 'Hemos cogido [elementos] y vamos a [prueba]', use: 'Diseccionar un tema' },
  { id: 'premio', code: 'G4', name: 'G4 · Acción por premio', template: '¿Me cambias [X] por [Y]?', use: 'Producto, comunidad' },
  { id: 'climax', code: 'G5', name: 'G5 · Clímax al inicio', template: '[Momento más interesante del video]', use: 'Cuando lo mejor ocurre tarde' },
  { id: 'esto-y-esto', code: 'G6', name: 'G6 · Esto es X y esto es Y', template: 'Esto es [X] y esto es [Y]. [Pregunta]', use: 'Comparativa, prueba social' },
  { id: 'si-dolor', code: 'G7', name: 'G7 · Si [situación] + dolor', template: 'Si [situación], [consecuencia/dolor]', use: 'Resolver un problema' },
  { id: 'si-haces', code: 'G8', name: 'G8 · Si haces esto…', template: 'Si [haces/has hecho] [acción]…', use: 'Enseñar algo cotidiano' },
  { id: 'esta-fatal', code: 'G9', name: 'G9 · No está mal: está fatal', template: 'Si [acción], no está mal: está fatal', use: 'Corregir un error' },
  { id: 'debes-saber', code: 'G10', name: 'G10 · Si estás pensando en…', template: 'Si estás pensando en [acción], esto es lo que deberías saber', use: 'Presentar servicio' },
  { id: 'sabias', code: 'G11', name: 'G11 · ¿Sabías que / por qué…?', template: '¿Sabías que [dato sorprendente]?', use: 'Descubrimiento' },
  { id: 'dilema', code: 'G12', name: 'G12 · ¿Esto o esto?', template: '¿[X] o [Y]?', use: 'Rápido de grabar, comentarios' },
  { id: 'antes', code: 'G13', name: 'G13 · Historia con antes', template: '¿Te acuerdas de [estado inicial]?', use: 'Transformación' },
  { id: 'reaccion', code: 'G14', name: 'G14 · Reacción', template: '[Algo entretenido]… ¿sabes cómo funciona?', use: 'Entretenido → técnico' },
  { id: 'problema-propio', code: 'G15', name: 'G15 · Problema del creador', template: 'Me encanta [X], pero cada vez que [situación] pienso: [problema]', use: 'Proceso, diseño' },
  { id: 'mito', code: 'G16', name: 'G16 · Mito vs. realidad', template: 'Todo el mundo cree que [X]. Es al revés.', use: 'Alcance, debate' },
  { id: 'error', code: 'G17', name: 'G17 · Error común', template: 'El error que comete casi todo el mundo con [X]', use: 'Autoridad' },
  { id: 'resultado', code: 'G18', name: 'G18 · Resultado primero', template: '[Resultado]. Así lo hicimos.', use: 'Transformaciones' },
  { id: 'experiencia', code: 'G19', name: 'G19 · Número de experiencia', template: 'Lo que aprendí después de [N] [unidad]', use: 'Autoridad' },
  { id: 'identidad', code: 'G20', name: 'G20 · Identidad', template: 'Si eres [perfil], esto te interesa', use: 'Segmentar' },
  { id: 'pov', code: 'G21', name: 'G21 · Situación reconocible / POV', template: '[Escena cotidiana del público]', use: 'Identificación' },
];

export const CTA_TYPES = [
  { id: 'comentarios', name: 'Comentarios', mechanism: 'Pregunta abierta que se responde desde la experiencia, dilema o petición de parte 2.', examples: ['¿Cuál elegirías tú? Te leo.', '¿Quieres la parte 2? Dímelo en comentarios.'] },
  { id: 'guardados', name: 'Guardados', mechanism: 'Utilidad futura.', examples: ['Guárdalo para la próxima vez que…'] },
  { id: 'compartidos', name: 'Compartidos', mechanism: 'Utilidad o identificación para un tercero.', examples: ['Envíaselo a quien siempre…'] },
  { id: 'seguidores', name: 'Seguidores', mechanism: 'Continuidad / serie.', examples: ['Síguenos para la parte 2.', 'Si has llegado hasta aquí, deberías seguirnos.'] },
  { id: 'dm', name: 'Mensajes directos', mechanism: 'Palabra clave + recompensa medible.', examples: ['Comenta "GUÍA" y te mando el enlace directo.'] },
  { id: 'web', name: 'Visitas al sitio', mechanism: 'Recurso concreto.', examples: ['El enlace está en el perfil.'] },
  { id: 'info', name: 'Solicitud de información', mechanism: 'Diagnóstico o análisis personalizado.', examples: ['Si quieres que revisemos tu caso, déjanos un comentario.'] },
  { id: 'venta', name: 'Ventas', mechanism: 'Oferta clara + palabra clave medible.', examples: ['Comenta "QUIERO" y te mando el enlace directo.'] },
];

export const CTA_FOR_OBJECTIVE = {
  alcance: ['compartidos', 'seguidores'],
  retencion: ['seguidores', 'comentarios'],
  interaccion: ['comentarios'],
  confianza: ['guardados', 'comentarios'],
  comunidad: ['seguidores', 'comentarios'],
  conversion: ['venta', 'dm', 'info', 'web'],
};

// ---------- Producción y edición (skills editar-reels-claude y animar-reels-claude) ----------

/** Cómo se produce el video. Decide qué skill lo edita y qué recursos visuales tienen sentido. */
export const PRODUCTION_TYPES = [
  { id: 'cabeza', name: 'Cabeza parlante', desc: 'Una persona habla a cámara. Se corta y se enriquece con gráficos, escenas y cámara.', skill: 'editar-reels-claude', record: true },
  { id: 'producto', name: 'Producto con voz en off', desc: 'Tomas del producto sobre una voz grabada aparte.', skill: 'editar-reels-claude', record: true },
  { id: 'animado', name: 'Video animado completo', desc: 'Sin grabación a cámara: escenas animadas cada 3-5 s sobre una voz (grabada, clonada o genérica).', skill: 'animar-reels-claude', record: false },
];

/** Cuántos gráficos lleva un video (los mismos presets que ofrece la skill de edición). Varía por video. */
export const GRAPHICS_PRESETS = [
  { id: 'sin', name: 'Sin gráficos', flotantes: 0, pantalla: 0 },
  { id: 'pocos', name: 'Pocos (3 + 1)', flotantes: 3, pantalla: 1 },
  { id: 'equilibrado', name: 'Equilibrado (5 + 2)', flotantes: 5, pantalla: 2 },
  { id: 'muchos', name: 'Muchos (8 + 3)', flotantes: 8, pantalla: 3 },
];

/**
 * Recursos visuales que la skill sabe hacer, con sus nombres reales. `kind`: flotante (sobre el video),
 * pantalla (cubre el video 2-4 s), escena (animación de animar-reels-claude), camara, broll.
 * `only`: tipos de producción donde tiene sentido. Gratis: todos salen de HyperFrames, three.js, mapas o tomas propias.
 */
export const RESOURCE_TYPES = [
  { id: 'gancho', name: 'Gancho (titular 0-3 s)', kind: 'flotante', when: 'Primeros segundos: el texto del primer cuadro.' },
  { id: 'tarjeta', name: 'Tarjeta', kind: 'flotante', when: 'Una idea o dato corto.' },
  { id: 'lista', name: 'Lista', kind: 'flotante', when: 'La voz enumera (3 razones, 4 errores): un renglón al decir cada uno.' },
  { id: 'contador', name: 'Contador', kind: 'flotante', when: 'Un número que la voz dice (precio, %, cantidad).' },
  { id: 'subrayado', name: 'Subrayado', kind: 'flotante', when: 'Resaltar 1-4 palabras clave.' },
  { id: 'cinetico', name: 'Texto cinético', kind: 'flotante', when: 'Frase central o remate, palabra a palabra.' },
  { id: 'detras', name: 'Palabra detrás de la cabeza', kind: 'flotante', when: 'La palabra fuerte del video, gigante detrás de quien habla.', only: ['cabeza'] },
  { id: 'chat', name: 'Chat', kind: 'flotante', when: 'Pregunta de un cliente y su respuesta.' },
  { id: 'precio', name: 'Precio', kind: 'flotante', when: 'Precio u oferta que dice la voz.' },
  { id: 'barras', name: 'Barras', kind: 'flotante', when: 'Comparar 2-4 cosas con barras que crecen.' },
  { id: 'etiqueta', name: 'Etiqueta sobre el producto', kind: 'flotante', when: 'Nombrar una pieza que se ve.', only: ['producto', 'cabeza'] },
  { id: 'pantalla', name: 'Pantalla de sección', kind: 'pantalla', when: 'Cambio de sección o idea fuerte.' },
  { id: 'dato', name: 'Cifra gigante', kind: 'pantalla', when: 'La cifra del video, contando en grande.' },
  { id: 'comparativa', name: 'Comparativa', kind: 'pantalla', when: 'La voz compara dos opciones y una gana.' },
  { id: 'pasos', name: 'Pasos', kind: 'pantalla', when: 'Proceso de 2-6 pasos que se encienden al nombrarlos.' },
  { id: 'escena-mapa', name: 'Escena: mapa con zoom', kind: 'escena', when: 'Se nombra un lugar. Hoy solo México y sus estados.' },
  { id: 'escena-iconos', name: 'Escena: lista con íconos', kind: 'escena', when: 'Enumeración con íconos animados.' },
  { id: 'escena-cifra', name: 'Escena: cifra animada', kind: 'escena', when: 'Número dicho por la voz.' },
  { id: 'escena-comparar', name: 'Escena: comparar', kind: 'escena', when: 'Dos cosas frente a frente.' },
  { id: 'escena-mecanismo', name: 'Escena: mecanismo', kind: 'escena', when: 'Cómo funciona algo: engranes o capas.' },
  { id: 'escena-palabras', name: 'Escena: texto grande con palabra clave', kind: 'escena', when: 'Una frase fuerte o pregunta de gancho, a pantalla.' },
  { id: 'escena-fondo', name: 'Escena: fondo animado con texto', kind: 'escena', when: 'Un texto corto sobre el fondo animado de la marca.' },
  { id: 'escena-objeto', name: 'Escena: ícono que se transforma', kind: 'escena', when: 'Un objeto o concepto.' },
  { id: 'escena-3d', name: 'Escena: pieza 3D', kind: 'escena', when: 'Idea física (un kit, una caja, un disco). Estilizada, no el producto real.' },
  { id: 'escena-foto', name: 'Escena: foto en capas', kind: 'escena', when: 'Una foto propia con texto entre fondo y sujeto.' },
  { id: 'broll', name: 'Toma de apoyo (B-roll)', kind: 'broll', when: 'Una toma propia o de un banco libre de lo que se nombra.' },
  { id: 'camara', name: 'Movimiento de cámara', kind: 'camara', when: 'Acercamiento o corte a primer plano en una frase fuerte.', only: ['cabeza', 'producto'] },
];
export const resourcesFor = (production) => RESOURCE_TYPES.filter((r) => !r.only || !production || r.only.includes(production));

/** El gancho de las 4 P (método de Sloth), en los primeros 3 segundos (video corto). */
export const HOOK_4P = [
  { id: 'promesa', name: 'Promesa', desc: 'Qué gana quien lo ve. Va de inmediato.' },
  { id: 'prueba', name: 'Prueba', desc: 'Enseñar el resultado primero: algo real que la marca tiene.' },
  { id: 'plan', name: 'Plan', desc: 'Cómo se va a conseguir (apenas un adelanto).' },
  { id: 'persona', name: 'Persona', desc: 'A quién le habla, que se reconozca de inmediato.' },
];

export const EVAL_CRITERIA = [
  { id: 'hook', name: 'Claridad del hook' },
  { id: 'promesa', name: 'Fuerza de la promesa inicial' },
  { id: 'coherencia', name: 'Coherencia narrativa' },
  { id: 'ritmo', name: 'Ritmo y conectores (PERO / POR LO TANTO)' },
  { id: 'lenguaje', name: 'Sencillez y tono conversacional' },
  { id: 'densidad', name: 'Densidad de información' },
  { id: 'desarrollo', name: 'Desarrollo de la idea' },
  { id: 'abandono', name: 'Potenciales puntos de abandono' },
  { id: 'hook-contenido', name: 'Relación hook ↔ contenido' },
  { id: 'cta', name: 'Naturalidad del CTA' },
  { id: 'duracion', name: 'Duración' },
  { id: 'empaque', name: 'Primer cuadro y gancho (4 P)' },
  { id: 'recursos', name: 'Recursos visuales' },
  { id: 'bucle', name: 'Final memorable / bucle con el principio' },
];

export const PUBLISH_FILTER = [
  '¿Se entiende quién eres y qué haces aunque sea la primera vez que te ven?',
  '¿Le interesa a quien te conoce y también a quien no?',
  '¿Es mejor que los videos de tu competencia sobre lo mismo?',
  '¿Es entretenido, profesional y deja claro a qué te dedicas?',
  '¿Toda afirmación técnica está verificada o marcada para verificar?',
];

export const PRE_RECORD_CHECKLIST = [
  '¿La primera frase dice claramente de qué va?',
  '¿Hay gancho visual en el segundo 0?',
  '¿Se entiende quién soy y qué hago?',
  '¿Responde a un dolor o duda real?',
  '¿Es entretenido y profesional?',
  '¿Usé PERO / POR LO TANTO entre puntos?',
  '¿Los picos van de menor a mayor?',
  '¿Cada frase tiene un objetivo?',
  '¿El borde derecho del guion es irregular (ritmo variado)?',
  '¿Lo leí en voz alta?',
  '¿La última frase es memorable / conecta con la primera?',
  '¿Pasa el filtro de 3 preguntas?',
  '¿Es mejor que el de mi competencia?',
];

// Expresiones escritas/formales que suenan poco naturales en voz alta.
export const WRITTEN_PHRASES = [
  'cabe destacar', 'cabe mencionar', 'proceder', 'procedemos', 'en lo que respecta', 'asimismo', 'no obstante',
  'por consiguiente', 'en aras de', 'dicho lo cual', 'en este video te voy a enseñar', 'hola a todos', 'bienvenidos a',
  'sin más preámbulos', 'en el día de hoy', 'hoy vamos a hablar', 'mediante', 'llevar a cabo', 'a nivel de',
];

// Ganchos vacíos prohibidos por el manual (sección 3).
export const EMPTY_HOOK_PHRASES = [
  'espera a ver esto', 'no vas a creer', 'quédate hasta el final', 'quedate hasta el final',
  'lo que pasó después', 'lo que paso despues', 'tienes que ver esto', 'mira lo que pasa',
  'no te imaginas lo que', 'te vas a sorprender',
];

// Muletillas típicas de guion genérico de IA (prohibidas).
export const AI_CLICHE_PHRASES = [
  'alguna vez te has preguntado', 'cansado de', 'en el mundo actual', 'al siguiente nivel',
  'descubre el secreto', 'no esperes más', 'no esperes mas', 'transforma tu vida',
  'y eso no es todo', 'prepárate para', 'preparate para', 'en el vídeo de hoy', 'en el video de hoy',
];

export const EDITING_GUIDELINES = [
  { tip: 'Subtítulos incrustados, legibles y funcionales; contraste ≥ 4.5:1.', level: 'I' },
  { tip: 'Respetar zonas seguras: evitar texto en el 15 % superior e inferior y la franja derecha.', level: 'P' },
  { tip: 'Cortes simples; transiciones solo si aportan significado.', level: 'A' },
  { tip: 'Música baja; la voz siempre por encima.', level: 'A' },
  { tip: 'En corto: cambio visual cada 3–5 s. En largo: reinicio de atención cada 60–90 s.', level: 'O' },
  { tip: 'B-roll que muestre lo que se dice, no decorativo (mostrar > decir).', level: 'I' },
  { tip: 'Efectos sonoros en revelaciones y cambios, con moderación.', level: 'O' },
  { tip: 'Publica lo mismo en TikTok e Instagram; el algoritmo reparte por interés, no por horario.', level: 'O' },
];

export const PLATFORMS = [
  { id: 'tiktok', name: 'TikTok', maxCaption: 4000, hashtags: [3, 5], defaultDuration: 45, length: 'corto' },
  { id: 'instagram', name: 'Instagram Reels', maxCaption: 2200, hashtags: [3, 5], defaultDuration: 40, length: 'corto' },
  { id: 'facebook', name: 'Facebook Reels', maxCaption: 2200, hashtags: [1, 3], defaultDuration: 40, length: 'corto' },
  { id: 'youtube', name: 'YouTube Shorts', maxCaption: 5000, titleMax: 100, hashtags: [1, 3], defaultDuration: 45, length: 'corto' },
  { id: 'youtube_long', name: 'YouTube (largo)', maxCaption: 5000, titleMax: 100, hashtags: [1, 3], defaultDuration: 480, length: 'largo' },
  { id: 'linkedin', name: 'LinkedIn', maxCaption: 3000, hashtags: [1, 3], defaultDuration: 60, length: 'corto' },
];
export const platformsFor = (lengthMode) => (lengthMode ? PLATFORMS.filter((p) => p.length === lengthMode) : PLATFORMS);

export const EVIDENCE_LEGEND = {
  P: 'Plataforma', I: 'Investigación', O: 'Observado', H: 'Hipótesis', A: 'Agencia (explícito)', 'A*': 'Inferido del material',
};

export const byId = (list, id) => list.find((x) => x.id === id);

// ---------- Bloques selectivos de metodología para los prompts (solo lo necesario por tarea) ----------

/** Versión corta para tareas que no escriben un guion completo (hooks, CTA, copies, investigación, análisis). */
export function methodologyShort() {
  return [
    'REGLAS DE ORO:', ...PRINCIPLES.slice(0, 7).map((p) => '- ' + p),
    'REGLAS DEL GANCHO:', ...HOOK_RULES.map((r) => '- ' + r),
    'CAPAS DEL HOOK: narrado, visual (segundo 0), textual, auditivo. Deben reforzar la misma idea por canales distintos.',
    'CTA: un solo CTA principal, conectado con el contenido y adecuado al objetivo.',
  ].join('\n');
}

/** Contexto selectivo para GENERAR IDEAS (sin reglas de ritmo ni catálogo de edición). */
export function methodologyForIdeas({ lengthMode = 'corto' } = {}) {
  const sts = structuresFor(lengthMode);
  const mode = byId(LENGTH_MODES, lengthMode) || LENGTH_MODES[0];
  return [
    `FORMATO DE CONTENIDO: ${mode.name} — ${mode.desc}`,
    'REGLAS DE ORO:', ...PRINCIPLES.slice(0, 7).map((p) => '- ' + p),
    'MEZCLA 80/20: 80 % formatos seguros (variantes de lo que ya funcionó) y 20 % experimental (promoción o formatos nuevos). Combina siempre los 3 tipos.',
    'TIPOS DE CONTENIDO: ' + CONTENT_TYPES.map((t) => `${t.id} (${t.desc})`).join('; '),
    'FILTRO DE 3 PREGUNTAS (toda idea debe pasarlo): ' + PUBLISH_FILTER.slice(0, 3).join(' | '),
    `ESTRUCTURAS DISPONIBLES PARA ${mode.id.toUpperCase()} (elige la id más adecuada): ` + sts.map((s) => `${s.id} [${s.code}: ${s.name.replace(/^[^·]+·\s*/, '')} — ${s.when}]`).join(' | '),
  ].join('\n');
}

/**
 * Contexto selectivo para GENERAR / REESCRIBIR GUIONES.
 * Si el usuario ya eligió estructura o patrón de hook, se inyecta SOLO ese en lugar de todo el catálogo.
 */
export function methodologyForScript({ lengthMode = 'corto', structureId = '', patternId = '' } = {}) {
  const mode = byId(LENGTH_MODES, lengthMode) || LENGTH_MODES[0];
  const st = structureId ? structureById(structureId) : null;
  const pat = patternId ? byId(HOOK_PATTERNS, patternId) : null;
  const sts = structuresFor(mode.id);
  const lines = [
    `FORMATO: ${mode.name} — ${mode.desc}`,
    'REGLAS DE ORO:', ...PRINCIPLES.slice(0, 7).map((p) => '- ' + p),
    'TÉCNICAS DE ESCRITURA (T1–T7):', ...WRITING_TECHNIQUES.map((t) => `- ${t.id} ${t.name}: ${t.rule}`),
    'REGLAS DEL GANCHO:', ...HOOK_RULES.map((r) => '- ' + r),
    ...(mode.id === 'largo' ? ['REGLAS DE VIDEO LARGO (5–20 min):', ...SCRIPT_RULES_LONG.map((r) => '- ' + r)] : []),
    'TIPOS DE CONTENIDO: ' + CONTENT_TYPES.map((t) => `${t.id} (${t.desc})`).join('; '),
    st
      ? `ESTRUCTURA ELEGIDA (${st.id} · ${st.name}): ${st.beats.join(' > ')}`
      : `ESTRUCTURAS DISPONIBLES (${mode.id}): ` + sts.map((s) => `${s.id} = ${s.beats.join(' > ')}`).join(' | '),
    pat
      ? `PATRÓN DE HOOK ELEGIDO (${pat.id}): "${pat.template}" (${pat.use})`
      : 'PATRONES DE HOOK: ' + HOOK_PATTERNS.map((h) => `${h.id}: "${h.template}"`).join(' | '),
    'CAPAS DEL HOOK: narrado, visual (segundo 0), textual, auditivo. Deben decir lo mismo por canales distintos.',
    'CTA: un solo CTA principal, conectado con el contenido y adecuado al objetivo.',
  ];
  return lines.join('\n');
}

export function methodologyBrief() {
  return methodologyForScript({ lengthMode: 'corto' });
}

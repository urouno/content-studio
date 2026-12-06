// Pruebas unitarias de lógica pura del frontend.  Ejecutar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { similarity, wordCount, estimateSeconds, median, deepSet, deepGet, debounce } from '../js/core/utils.js';
import { hasRealChanges } from '../js/core/store.js';
import { localEvaluate, normalizeScript, scriptStats, emptyScript } from '../js/services/scriptkit.js';
import { derive } from '../js/services/analytics.js';
import { brandContext, scriptPrompt, systemPrompt } from '../js/services/prompts.js';
import { parseJSON } from '../js/services/ai.js';
import { TABLES, PIPELINE } from '../js/core/schema.js';
import { cleanDoc, docCompleteness, docsContext, templateMarkdown, baseDocId, DOC_TEMPLATES } from '../js/services/branddocs.js';
import { mdToHtml } from '../js/core/markdown.js';
import { productionState } from '../js/services/workflow.js';
import { readFileSync } from 'node:fs';

test('similarity detecta ideas casi iguales y separa distintas', () => {
  assert.ok(similarity('Si te pasa esto, tu café está quemado', 'Si te pasa esto tu cafe esta quemado!') > 0.8);
  assert.ok(similarity('Cómo limpiar el retenedor', 'Tres cafés que no deberías comprar') < 0.2);
});

test('conteo de palabras y duración', () => {
  assert.equal(wordCount('Hola, ¿qué tal? Bien.'), 4);
  assert.equal(estimateSeconds(160, 160), 60);
});

test('median ignora nulos', () => { assert.equal(median([3, null, 1, 2]), 2); assert.equal(median([]), null); });
test('deepSet / deepGet', () => { const o = {}; deepSet(o, 'a.b.0.c', 5); assert.equal(deepGet(o, 'a.b.0.c'), 5); });

test('normalizeScript completa campos faltantes', () => {
  const s = normalizeScript({ hook: { narrado: 'x' }, sections: [{ voice: 'hola', peak: '2' }] });
  assert.equal(s.hook.visual, ''); assert.equal(s.sections[0].peak, 2); assert.deepEqual(s.verify, []);
});

test('evaluador local: hook largo, sin promesa, sin CTA, palabras prohibidas', () => {
  const s = normalizeScript({ hook: { narrado: 'Hola a todos en el día de hoy vamos a hablar de un tema muy interesante sobre café y molienda' }, sections: [{ act: 'inicio', voice: 'Es exquisito.' }], cta: {} });
  const f = localEvaluate(s, { avoid: 'exquisito', durationTarget: 40 });
  const txt = f.map((x) => x.text).join(' | ');
  assert.match(txt, /hook narrado tiene \d+ palabras/);
  assert.match(txt, /No hay promesa/);
  assert.match(txt, /Falta el CTA/);
  assert.match(txt, /palabras prohibidas/);
  assert.match(txt, /poco orales/);
});

test('evaluador local: guion correcto no tiene problemas graves', () => {
  const s = normalizeScript({
    promise: 'Sabrás evitar el café quemado', hook: { narrado: 'Si te sale así, tu café está quemado', visual: 'Café oscuro', textual: '¿Café quemado?' },
    sections: [{ act: 'inicio', voice: 'Ese borboteo indica que el café se quema por exceso de calor.', peak: 1 }, { act: 'nudo', voice: 'No aprietes el café en la cafetera.', peak: 2 }, { act: 'desenlace', voice: 'Enfría la base y el café no se quema.', peak: 3 }],
    cta: { type: 'guardados', text: 'Guárdalo.' },
  });
  assert.equal(localEvaluate(s, { durationTarget: 15 }).filter((x) => x.severity === 'problema').length, 0);
});

test('picos decrecientes se señalan', () => {
  const s = normalizeScript({ promise: 'p', hook: { narrado: 'a b c', visual: 'v', textual: 't' }, sections: [{ act: 'inicio', voice: 'uno', peak: 3 }, { act: 'nudo', voice: 'dos', peak: 1 }, { act: 'desenlace', voice: 'tres', peak: 0 }], cta: { text: 'x' } });
  assert.ok(localEvaluate(s).some((x) => /decrecen/.test(x.text)));
});

test('scriptStats usa palabras por minuto', () => {
  const s = emptyScript({}); s.hook.narrado = Array(80).fill('palabra').join(' ');
  assert.deepEqual(scriptStats(s, 160), { words: 80, seconds: 30 });
});

test('derive calcula tasas por alcance y por 1k vistas', () => {
  const d = derive({ views: 10000, reach: 8000, likes: 800, shares: 80, saves: 160, follows: 50, inquiries: 5, avgWatchSec: 10, durationSec: 40 });
  assert.equal(d.likeRate, 0.1); assert.equal(d.sendRate, 0.01); assert.equal(d.saveRate, 0.02);
  assert.equal(d.followsPer1k, 5); assert.equal(d.inquiriesPer1k, 0.5); assert.equal(d.avgPct, 0.25);
  assert.equal(derive({ avgPctViewed: 45 }).avgPct, 0.45);
});

test('aislamiento multimarca en el prompt', () => {
  const ctxA = { brand: { name: 'Marca A', products: 'Producto A' }, config: { voice: { avoid: 'barato' }, visual: {} }, platforms: [], pillars: [], hooks: [], ctas: [], examples: [], learnings: [] };
  const sys = systemPrompt(ctxA);
  assert.ok(sys.includes('Marca A')); assert.ok(sys.includes('PROHIBIDO usar: barato'));
  assert.ok(sys.includes('No inventes datos'));
  assert.ok(!sys.includes('Marca B'));
  const p = scriptPrompt({ idea: { title: 'Idea', objective: 'conversion' }, platform: 'tiktok', durationSec: 40, knowledgeLevel: 0, recentHooks: ['hook viejo'] });
  assert.ok(p.includes('hook viejo')); assert.ok(p.includes('Cero tecnicismos'));
  assert.ok(brandContext(ctxA).includes('fuente de verdad'));
});

test('parseJSON tolera bloques de código y texto alrededor', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('Aquí tienes: {"b":[1,2]} gracias'), { b: [1, 2] });
  assert.equal(parseJSON('nada'), null);
});

test('el esquema del frontend coincide con el de Apps Script', () => {
  const gs = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
  for (const [t, def] of Object.entries(TABLES)) {
    const m = gs.match(new RegExp(`${t}:\\s*\\{ sheet: '([^']+)',\\s*prefix: '([A-Z]+)', cols: \\[([^\\]]*)\\]`));
    assert.ok(m, `Falta la tabla ${t} en Code.gs`);
    assert.equal(m[1], def.sheet, `Hoja distinta en ${t}`); assert.equal(m[2], def.prefix, `Prefijo distinto en ${t}`);
    const cols = m[3].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean);
    const expected = def.cols.filter((c) => !(def.localOnly || []).includes(c));
    assert.deepEqual(cols, expected, `Columnas distintas en ${t}`);
  }
});

test('flujo simplificado: sin fichas de producción ni edición', () => {
  assert.ok(!TABLES.productions && !TABLES.editions);
  assert.deepEqual(PIPELINE.map((p) => p.id).slice(4, 7), ['por_grabar', 'grabado', 'listo']);
  assert.ok(!PIPELINE.some((p) => p.id === 'edicion'));
  assert.deepEqual(productionState({ status: 'por_grabar' }), { recorded: false, edited: false, locked: false });
  assert.deepEqual(productionState({ status: 'grabado' }), { recorded: true, edited: false, locked: false });
  assert.deepEqual(productionState({ status: 'calendarizado' }), { recorded: true, edited: true, locked: false });
  assert.equal(productionState({ status: 'publicado' }).locked, true);
});

test('documentos de marca: la plantilla vacía no envía nada a la IA', () => {
  const md = templateMarkdown('buyer', {});
  assert.match(md, /^# Buyer persona/); assert.match(md, /## Perfil principal/);
  assert.equal(cleanDoc(md), ''); assert.equal(docCompleteness(md), 0);
  const filled = templateMarkdown('buyer', { audience: 'Personas que toman café en casa' });
  assert.match(cleanDoc(filled), /## Perfil principal\nPersonas que toman café en casa/);
  assert.ok(!cleanDoc(filled).includes('<!--')); assert.ok(!cleanDoc(filled).includes('## Situación y contexto'));
  assert.ok(docCompleteness(filled) > 0 && docCompleteness(filled) < 0.5);
});

test('documentos de marca: tipos base, ids deterministas y contexto por tarea', () => {
  const types = DOC_TEMPLATES.map((t) => t.type);
  for (const t of ['identidad', 'buyer', 'dolores', 'discurso', 'oferta', 'reglas', 'foco']) assert.ok(types.includes(t), t);
  assert.equal(baseDocId('MRC-ab12-cd34', 'buyer'), 'DOC-ab12cd34-buyer');
  assert.match(baseDocId('MRC-ab12-cd34', 'buyer'), /^DOC-[a-z0-9]+-[a-z0-9]+$/);
  const docs = [
    { id: 'D1', docType: 'reglas', title: 'Reglas', content: '# Reglas\n## Prohibido\nNo prometer curas', active: true, order: 0 },
    { id: 'D2', docType: 'voz', title: 'Voz', content: '# Voz\n## Cómo sonamos\nCercana', active: true, order: 1 },
    { id: 'D3', docType: 'buyer', title: 'Buyer', content: '# Buyer\n## Perfil\nLaura', active: false, order: 2 },
    { id: 'D4', docType: 'custom', title: 'Lanzamiento', content: '# L\n\nNuevo curso en marzo', active: true, order: 3, tasks: ['ideas'] },
  ];
  const ideas = docsContext('MRC-x', 'ideas', { docs });
  assert.ok(ideas.text.includes('No prometer curas')); assert.ok(ideas.text.includes('Nuevo curso en marzo'));
  assert.ok(!ideas.text.includes('Cercana'), 'la voz no se usa para ideas'); assert.ok(!ideas.text.includes('Laura'), 'desactivado');
  const guion = docsContext('MRC-x', 'guion', { docs });
  assert.ok(guion.text.includes('Cercana')); assert.ok(!guion.text.includes('Nuevo curso'));
  const small = docsContext('MRC-x', 'guion', { docs, limits: { perDoc: 10, total: 1000 } });
  assert.ok(small.used.every((u) => u.truncated));
});

test('los documentos llegan al prompt y sustituyen el resumen de la ficha', () => {
  const ctx = { brand: { name: 'Marca A', products: 'Resumen de productos', audience: 'Resumen de público' }, config: { voice: {}, visual: {} }, docs: '### Productos\nCurso de 3 horas', filled: new Set(['oferta']) };
  const sys = systemPrompt(ctx);
  assert.ok(sys.includes('DOCUMENTOS DE REFERENCIA')); assert.ok(sys.includes('Curso de 3 horas'));
  assert.ok(!sys.includes('Resumen de productos')); assert.ok(sys.includes('Resumen de público'));
});

test('mdToHtml escapa HTML y muestra las indicaciones como ayuda', () => {
  const h = mdToHtml('# T\n<!-- ayuda -->\n<script>alert(1)</script>\n- **uno** [COMPLETAR: precio]\n\n| a | b |\n|---|---|\n| 1 | 2 |');
  assert.ok(!h.includes('<script>')); assert.ok(h.includes('&lt;script&gt;'));
  assert.ok(h.includes('class="md-hint"')); assert.ok(h.includes('<b>uno</b>')); assert.ok(h.includes('<mark>'));
  assert.ok(h.includes('<table'));
});

test('salir de un formulario sin editar no guarda (debounce.flush sin llamada pendiente)', () => {
  let n = 0; const d = debounce(() => { n += 1; }, 1000);
  d.flush(); assert.equal(n, 0);
  d(); d.flush(); assert.equal(n, 1);
  d.flush(); assert.equal(n, 1);
});

test('hasRealChanges: vacío = vacío, y solo cuenta cambios de contenido', () => {
  const base = { id: 'CNT-1', title: 'Hola', topic: undefined, notes: null, version: 3, updatedAt: 'a' };
  assert.equal(hasRealChanges(base, { ...base, topic: '', notes: '', version: 4, updatedAt: 'b' }), false);
  assert.equal(hasRealChanges(base, { ...base, title: 'Hola 2' }), true);
  assert.equal(hasRealChanges({ platforms: ['ig'] }, { platforms: ['ig', 'tt'] }), true);
});

test('IA: con búsqueda web van primero los proveedores que la admiten', async () => {
  const { chainFor, DEFAULT_CHAIN } = await import('../js/services/ai.js');
  assert.deepEqual(chainFor().map((c) => c.provider), DEFAULT_CHAIN);
  const g = chainFor({ grounding: true }).map((c) => c.provider);
  assert.equal(g[0], 'gemini'); assert.equal(g.length, DEFAULT_CHAIN.length);
  assert.deepEqual(chainFor({ only: 'groq' }), [{ provider: 'groq', model: 'auto' }]);
});

test('IA: el presupuesto de documentos es menor en las tareas cortas', async () => {
  const { TASK_LIMITS, DOC_LIMITS } = await import('../js/services/branddocs.js');
  assert.equal(TASK_LIMITS.guion, DOC_LIMITS);
  assert.ok(TASK_LIMITS.copies.total < DOC_LIMITS.total && TASK_LIMITS.hooks.total < DOC_LIMITS.total);
});

test('guion: los recursos visuales siguen las reglas de la skill de edición', async () => {
  const { normalizeScript, localEvaluate } = await import('../js/services/scriptkit.js');
  const base = { hook: { narrado: 'Por qué el chocolate te sube el ánimo', visual: 'taza', textual: 'Chocolate', p4: { promesa: 'sabrás por qué' } }, promise: 'x', cta: { text: 'Guárdalo para el chocolate' } };
  const crit = (s) => localEvaluate(normalizeScript({ ...base, ...s }), {}).filter((f) => ['recursos', 'empaque'].includes(f.criterion)).map((f) => f.text);
  // Cifra en pantalla que no se dice, anclaje que no está en la voz, enumeración sin lista y gancho sin prueba.
  let t = crit({ graphics: 'pocos', sections: [{ act: 'inicio', voice: 'Hay tres razones para comerlo.', resource: { type: 'tarjeta', what: '70 % cacao', anchor: 'cinco motivos' } }] });
  assert.ok(t.some((x) => /muestra 70/.test(x)));
  assert.ok(t.some((x) => /no está en lo que se dice/.test(x)));
  assert.ok(t.some((x) => /enumera/.test(x)));
  assert.ok(t.some((x) => /prueba/.test(x)));
  // Topes del video: 2 a pantalla completa con «pocos» (tope 1).
  t = crit({ graphics: 'pocos', sections: [{ act: 'inicio', voice: 'Uno dos', resource: { type: 'dato', what: 'uno', anchor: 'Uno' } }, { act: 'desenlace', voice: 'Tres cuatro', resource: { type: 'pasos', what: 'tres', anchor: 'Tres' } }] });
  assert.ok(t.some((x) => /2 gráficos a pantalla completa para un tope de 1/.test(x)));
  // Video animado: cada sección necesita su escena; la palabra detrás de la cabeza no vale.
  t = crit({ productionType: 'animado', sections: [{ act: 'inicio', voice: 'El cacao viene de lejos y tiene historia', resource: { type: 'detras', what: 'cacao', anchor: 'cacao' } }] });
  assert.ok(t.some((x) => /sin escena en un video animado/.test(x)));
  assert.ok(t.some((x) => /solo funciona con cabeza parlante/.test(x)));
  // Uno correcto no tiene avisos de recursos.
  t = crit({ graphics: 'equilibrado', hook: { ...base.hook, p4: { promesa: 'a', prueba: 'b' } }, sections: [{ act: 'inicio', voice: 'Tiene 70 por ciento de cacao.', resource: { type: 'contador', what: '70', anchor: '70 por ciento' } }] });
  assert.deepEqual(t, []);
});

test('ideas: el empaque propuesto por la IA se guarda con la forma de la ficha', async () => {
  const { ideaPitch } = await import('../js/services/assistant.js');
  const p = ideaPitch({ firstFrameText: 'A', variants: [{ text: 'B' }, 'C'], p4: { prueba: 'P' } });
  assert.equal(p.variants, 'B\nC'); assert.equal(p.p4.prueba, 'P'); assert.equal(p.p4.plan, '');
});

test('ideas: antes de aprobar la IA solo propone la idea (sin título, gancho ni «por qué»)', async () => {
  const { ideasPrompt } = await import('../js/services/prompts.js');
  const p = ideasPrompt({ count: 4, lengthMode: 'largo' });
  assert.match(p, /Propón 4 ideas/); assert.match(p, /YouTube/); assert.match(p, /"idea"/);
  assert.doesNotMatch(p, /firstFrameText|keepChange|"problem"/);
  const s = ideasPrompt({ count: 3, seed: 'El aceite de la transmisión huele a quemado' });
  assert.match(s, /IDEA DE PARTIDA: El aceite/); assert.match(s, /3 versiones/);
});

test('ideas: al aprobarla, la IA desarrolla la ficha completa', async () => {
  const { developIdeaPrompt } = await import('../js/services/prompts.js');
  const p = developIdeaPrompt({ idea: { title: 'Mi idea' }, refs: ['Nota: algo'], winners: ['«Café quemado» · 12.000 vistas'] });
  assert.match(p, /APROBADA/); assert.match(p, /IDEA: Mi idea/); assert.match(p, /Nota: algo/); assert.match(p, /firstFrameText/); assert.match(p, /keepChange/);
});

test('ideas: columnas del tablero sin cambiar el esquema', async () => {
  const { laneOf, laneFields } = await import('../js/services/ideas.js');
  assert.equal(laneOf({ status: 'idea', priority: 3 }), 'someday');
  assert.equal(laneOf({ status: 'idea', priority: 2 }), 'review');
  assert.equal(laneOf({ status: 'aprobada', priority: 3 }), 'approved');
  assert.equal(laneOf({ status: 'guion' }), null);
  assert.deepEqual(laneFields('someday'), { status: 'idea', priority: 3 });
});

test('marca para la skill: exporta lo estable y conserva lo afinado en el editor en vivo', async () => {
  const R = await import('../js/services/reels.js');
  // Lo que ya tenía la skill: medidas finas, otras claves y efectos.
  const skillFile = { nombre: 'Café Lumbre', estado: 'por confirmar', colores: { texto: '#ffffff', acento: '#000000' },
    subtitulos: { tam: 92, y: 1350, animacion: 'linea' }, fuentes: { clave: { familia: 'Anton', ancho_car: 0.47 }, archivos: [{ familia: 'Anton', archivo: 'Anton.woff2' }] },
    sonido: { musica_db: -12, efectos: { activo: true, tipos: { glitch: {}, riser: {} }, usos: { camara: 'riser' } } }, correcciones: { 'Lunbre': 'Lumbre' }, notas: ['Sin emojis'] };
  const imported = R.parseMarcaJson(JSON.stringify(skillFile), { fileName: 'cafe-lumbre.json' });
  assert.equal(imported.file, 'cafe-lumbre'); assert.equal(imported.fonts.clave, 'Anton'); assert.deepEqual(imported.sfx, ['glitch', 'riser']);
  assert.equal(imported.never, 'Sin emojis'); assert.match(imported.corrections, /Lunbre = Lumbre/);
  // Content Studio cambia lo estable.
  const edit = { ...imported, status: '', guideLinked: true, roles: { texto: '#FFFFFF', acento: '#F59E0B' }, fonts: { texto: 'Rajdhani', clave: 'Anton' }, subtitles: { animacion: 'karaoke', mayusculas: true, contorno: null, sin_puntuacion: null }, cards: 'cristal', camera: [], sfx: ['whoosh', 'pop'], corrections: 'Lunbre = Lumbre\nexpreso = espresso' };
  const brand = { name: 'Café Lumbre' };
  const config = { voice: { avoid: 'barato, garantizado' }, visual: { fonts: [{ role: 'Títulos', family: 'Anton' }, { role: 'Texto', family: 'Rajdhani' }], colors: [{ name: 'Ámbar', hex: '#F59E0B' }], edit } };
  const out = R.buildMarcaJson({ brand, config });
  assert.equal(out.estado, 'definida');
  assert.equal(out.colores.acento, '#F59E0B');
  assert.equal(out.subtitulos.animacion, 'karaoke'); assert.equal(out.subtitulos.tam, 92); assert.equal(out.subtitulos.y, 1350); // medidas conservadas
  assert.deepEqual(out.fuentes.clave, { familia: 'Anton', ancho_car: 0.47 }); // objeto de la skill respetado
  assert.deepEqual(out.fuentes.texto, { familia: 'Rajdhani' });
  assert.deepEqual(out.zoom.movimientos, []); // ninguno = solo zoom de fondo
  assert.deepEqual(Object.keys(out.sonido.efectos.tipos), ['whoosh', 'pop']); // sin los tipos viejos
  assert.equal(out.sonido.musica_db, -12); assert.equal(out.sonido.efectos.usos.camara, 'riser');
  assert.equal(out.correcciones.expreso, 'espresso');
  assert.ok(Array.isArray(out.notas) && out.notas.some((n) => /barato, garantizado/.test(n)));
  assert.equal(out.guia, 'Reglas-de-estilo-Cafe-Lumbre.md');
  assert.equal(out.nombre, 'Café Lumbre');
  // Reimportar no duplica la línea de palabras prohibidas.
  assert.ok(!R.parseMarcaJson(out).never.includes('barato'));
  // Sin colores ni fuentes, queda por confirmar.
  assert.equal(R.buildMarcaJson({ brand, config: { visual: {} } }).estado, 'pendiente');
  // La guía corta usa los campos audiovisuales de texto libre de la ficha.
  const md = R.buildStyleGuide({ brand, config: { ...config, visual: { ...config.visual, pace: 'Cambio de plano cada 2-4 s', intro: 'Logo 1 s' } } });
  assert.match(md, /^# Reglas de estilo · Café Lumbre/); assert.match(md, /Cambio de plano cada 2-4 s/); assert.match(md, /Intro: Logo 1 s/); assert.match(md, /220 px/);
});

test('guía de la skill: se conserva entera y solo se pone al día el bloque de Content Studio', async () => {
  const R = await import('../js/services/reels.js');
  const brand = { name: 'Marca X' };
  const config = { voice: { tone: 'Cercano', avoid: 'barato' }, visual: { colors: [{ name: 'Rojo', hex: '#D90B0B' }], edit: { roles: { acento: '#D90B0B' } } } };
  const skillGuide = '# Reglas de estilo · Marca X\n\n## Subtítulos\n- Montserrat 800, 84 px.\n\n## Aprendido en los reels\n- Whisper escribe «Marca Equis».\n';
  const once = R.mergeStyleGuide(skillGuide, { brand, config });
  assert.ok(once.startsWith(skillGuide.trim()));               // lo de la skill, intacto y primero
  assert.match(once, /Aprendido en los reels/); assert.match(once, /84 px/);
  assert.equal(once.split(R.GUIDE_START).length, 2);           // un solo bloque
  assert.match(once, /Tono: Cercano/); assert.match(once, /### Color/);
  // Volver a descargar con otros datos sustituye el bloque, no lo duplica.
  const twice = R.mergeStyleGuide(once, { brand, config: { ...config, voice: { tone: 'Directo' } } });
  assert.equal(twice.split(R.GUIDE_START).length, 2); assert.match(twice, /Tono: Directo/); assert.doesNotMatch(twice, /Tono: Cercano/);
  assert.ok(twice.startsWith(skillGuide.trim()));
  // Al importar una guía que ya trae el bloque, se guarda sin él.
  assert.equal(R.stripGuideBlock(once), skillGuide.trim());
  // Sin guía previa, se genera una entera.
  assert.match(R.mergeStyleGuide('', { brand, config }), /^# Reglas de estilo · Marca X/);
});

test('marca para la skill: el formato real de sus archivos (fuentes con peso, estado, nombre y guía)', async () => {
  const R = await import('../js/services/reels.js');
  // Forma real de un archivo de la skill (datos inventados).
  const skillFile = { nombre: 'Marca Demo S.A.', estado: 'por confirmar', guia: 'Reglas-de-estilo.md',
    fuentes: { archivos: [{ familia: 'Montserrat', peso: 800, archivo: 'montserrat-800.woff2' }, { familia: 'Montserrat', peso: 700, archivo: 'montserrat-700.woff2' }],
      texto: { familia: 'Montserrat', peso: 700 }, clave: { familia: 'Montserrat', peso: 800, ancho_car: 0.72 }, tarjeta: { familia: 'Montserrat' } },
    colores: { texto: '#FFFFFF', acento: '#3BAEEA' }, subtitulos: { tam: 70, animacion: 'resaltado' }, tarjetas: { estilo: 'blanca', y: 300 },
    notas: ['Borrador del manual de identidad.'] };
  const ed = R.parseMarcaJson(skillFile, { fileName: 'demo.json' });
  assert.equal(ed.status, 'por confirmar'); assert.equal(ed.fonts.texto, 'Montserrat'); assert.equal(ed.fontWeights.texto, '700');
  const brand = { name: 'Demo' };
  // Sin cambios: el archivo sale igual (salvo las notas propias, que siguen siendo lista).
  const same = R.buildMarcaJson({ brand, config: { visual: { edit: ed } } });
  assert.equal(same.estado, 'por confirmar'); assert.equal(same.nombre, 'Marca Demo S.A.'); assert.equal(same.guia, 'Reglas-de-estilo.md');
  assert.deepEqual(same.fuentes, skillFile.fuentes); assert.deepEqual(same.notas, skillFile.notas);
  assert.equal(R.guideFileName(brand, { visual: { edit: ed } }), 'Reglas-de-estilo.md');
  // Cambiar la clave a Anton: nuevo archivo anton-400.woff2 y su ancho de letra; se conservan los de Montserrat.
  const out = R.buildMarcaJson({ brand, config: { visual: { edit: { ...ed, status: 'definida', fonts: { ...ed.fonts, clave: 'Anton' }, fontWeights: { ...ed.fontWeights, clave: '' } } } } });
  assert.equal(out.estado, 'definida');
  assert.deepEqual(out.fuentes.clave, { familia: 'Anton', ancho_car: 0.47 });
  assert.deepEqual(out.fuentes.texto, { familia: 'Montserrat', peso: 700 });
  assert.ok(out.fuentes.archivos.some((a) => a.archivo === 'anton-400.woff2' && a.peso === 400));
  assert.equal(out.fuentes.archivos.filter((a) => a.familia === 'Montserrat').length, 2);
  // Marca nueva: fuentes como objetos con peso y archivo con la convención de la skill.
  const nueva = R.buildMarcaJson({ brand: { name: 'Nueva' }, config: { visual: { edit: { fonts: { texto: 'Outfit' }, fontWeights: { texto: '600' } } } } });
  assert.deepEqual(nueva.fuentes.texto, { familia: 'Outfit', peso: 600 });
  assert.deepEqual(nueva.fuentes.archivos, [{ familia: 'Outfit', peso: 600, archivo: 'outfit-600.woff2' }]);
  assert.equal(nueva.estado, 'por confirmar');
});

test('marca para la skill: no nombra una guía que la skill no tiene', async () => {
  const R = await import('../js/services/reels.js');
  const ed = R.parseMarcaJson({ nombre: 'Sin guía', estado: 'pendiente', notas: ['No inventes colores.'] });
  const out = R.buildMarcaJson({ brand: { name: 'Sin guía' }, config: { visual: { edit: ed } } });
  assert.equal(out.guia, undefined); assert.equal(out.estado, 'pendiente'); assert.deepEqual(out.notas, ['No inventes colores.']);
  assert.equal(R.buildMarcaJson({ brand: { name: 'Sin guía' }, config: { visual: { edit: { ...ed, guideLinked: true } } } }).guia, 'Reglas-de-estilo-Sin-guia.md');
});

test('encargo de edición: archivos del reel, tomas y mensaje para Claude Code', async () => {
  const R = await import('../js/services/reels.js');
  const idea = { id: 'CNT-ab12-cd34', title: 'Café: ¿quemado? / italiana', platforms: ['tiktok'], keyword: 'cafetera italiana', productionType: 'cabeza' };
  const script = { productionType: 'cabeza', graphics: 'pocos', promise: 'Sabrás por qué', hook: { narrado: 'Si tu café sale así', textual: '¿Café quemado?', visual: 'Chorro oscuro' },
    sections: [{ beat: 'Problema', voice: 'Hay tres errores | comunes.', onScreenText: '3 errores', resource: { type: 'lista', what: 'A · B · C', anchor: 'tres errores' } }, { voice: 'En Jalisco pasa mucho.', resource: { type: 'escena-mapa', what: 'Jalisco', anchor: 'Jalisco' } }],
    cta: { text: 'Guárdalo' }, verify: [{ claim: 'tres errores', reason: 'fuente' }] };
  const brand = { name: 'Lumbre' }; const config = { visual: { edit: { file: 'lumbre', music: 'lofi', corrections: 'Lunbre = Lumbre' } } };
  assert.equal(R.reelFolderName(idea, new Date(2026, 10, 23)), '2026-11-23 · Café ¿quemado italiana');
  const opts = R.defaultVideoOpts({ idea, script });
  assert.equal(opts.scenes, 'algunas'); assert.equal(opts.platform, 'tiktok');
  const p = R.buildProyecto({ idea, brand, config, opts, take: 'CNT-ab12-cd34 toma1.mov' });
  assert.equal(p.marca, 'lumbre'); assert.equal(p.tipo, 'cabeza parlante'); assert.equal(p.flotantes, 3); assert.equal(p.pantalla, 1);
  assert.equal(p.musica, 'lofi'); assert.equal(p.contenido, idea.id); assert.equal(p.content_studio.skill, 'editar-reels-claude');
  const anim = R.buildProyecto({ idea, brand, config, opts: { ...opts, production: 'animado', voice: 'clonada' }, durationSec: 60 });
  assert.equal(anim.content_studio.skill, 'animar-reels-claude'); assert.equal(anim.tipo, 'animacion'); assert.equal(anim.voz, 'clonada'); assert.equal(anim.formato, 'medio');
  assert.equal(R.buildProyecto({ idea, brand, config, opts: { ...opts, production: 'producto' } }).tipo, 'voz en off + imagenes de producto');
  assert.equal(R.animFormat(40), 'corto'); assert.equal(R.animFormat(90), 'largo'); assert.equal(R.animFormat(110), 'extendido');
  const md = R.buildGuionMd({ idea, brand, script });
  assert.match(md, /Si tu café sale así/); assert.match(md, /Hay tres errores \/ comunes/); assert.match(md, /Verificar antes de publicar/);
  const prop = R.buildPropuestaMd({ script, opts });
  assert.match(prop, /\| 1 \| «tres errores» \| A · B · C \| lista \|/); assert.match(prop, /escena · mapa/); assert.match(prop, /3 flotantes y 1 a pantalla completa/);
  assert.equal(R.buildVocab({ idea, brand, config }), 'Lumbre, cafetera italiana\n');
  assert.equal(R.takeName(idea.id, 2, '.MOV'), 'CNT-ab12-cd34 toma2.mov');
  const files = [{ kind: 'file', name: 'CNT-ab12-cd34 toma1.mov' }, { kind: 'file', name: 'CNT-zz toma1.mov' }, { kind: 'file', name: 'otra.mov' }];
  assert.deepEqual(R.takesOf(idea.id, files).map((f) => f.name), ['CNT-ab12-cd34 toma1.mov']);
  assert.equal(R.finalOf([{ kind: 'file', name: 'preview.mp4' }, { kind: 'file', name: 'FINAL - Café.mp4' }]).name, 'FINAL - Café.mp4');
  const msg = R.editMessage({ folderName: '2026-11-23 · Café', opts, take: 'CNT-ab12-cd34 toma1.mov' });
  assert.equal(msg, 'Usa la skill editar-reels-claude con el reel «Reels/2026-11-23 · Café» (encargo de Content Studio). La toma es «Tomas/CNT-ab12-cd34 toma1.mov».');
  assert.equal(R.spokenFromPlan({ subtitulos: [{ frase: 'No tienes que | abrir *editor*' }, { palabras: [{ w: 'de' }, { w: 'vídeos' }] }] }), 'No tienes que abrir editor de vídeos');
});

test('modo grabación: guion segundo a segundo y lista de qué preparar', async () => {
  const { timeline, prepList } = await import('../js/views/recording.js');
  const script = { hook: { narrado: 'Si tu café sale así lo estás quemando', visual: 'Chorro oscuro' }, cta: { text: 'Guárdalo para tu próximo café', visual: 'Taza servida' },
    sections: [{ beat: 'Error 1', voice: 'Primer error: apretar el café con la cuchara', visual: 'Cuchara aplastando', resource: { type: 'broll', what: 'café suelto' } }],
    verify: [{ claim: '25 segundos', reason: 'medir' }] };
  const { rows, total } = timeline(script, 120); // 2 palabras por segundo
  assert.deepEqual(rows.map((r) => r.kind), ['hook', 'section', 'cta']);
  assert.equal(rows[0].from, 0); assert.equal(rows[0].to, 4); assert.equal(rows[1].from, 4); assert.equal(total, rows.at(-1).to);
  const prep = prepList(script, 'cabeza').map((p) => p.text);
  assert.ok(prep.includes('Primer cuadro: Chorro oscuro'));
  assert.ok(prep.some((t) => /Toma de apoyo: café suelto/.test(t)));
  assert.ok(prep.some((t) => /Comprobar antes de grabar: 25 segundos/.test(t)));
  assert.ok(prep.some((t) => /Luz de frente/.test(t)));
  assert.ok(prepList(script, 'producto').some((p) => /Una toma por frase/.test(p.text)));
});

test('vía Claude: el pedido trae todo el contexto y la respuesta vuelve con el formato de la IA', async () => {
  const C = await import('../js/services/claudecode.js');
  const req = C.buildRequest({ task: 'guion', system: 'Eres guionista…', prompt: 'Devuelve JSON: {…}', json: true, grounding: false, maxTokens: 7000 });
  assert.match(req.id, /^PED-\d{14}-[a-z0-9]{4}$/); assert.equal(req.salida, 'json'); assert.equal(req.system, 'Eres guionista…'); assert.equal(req.max_palabras, 4900);
  const r = C.toResult({ id: req.id, json: { versions: [{ title: 'A' }] } }, { json: true });
  assert.deepEqual(r.json, { versions: [{ title: 'A' }] }); assert.equal(r.provider, 'claude-code');
  // También si el JSON viene como texto, o el texto con fuentes.
  assert.deepEqual(C.toResult({ texto: '```json\n{"ideas": []}\n```' }, { json: true }).json, { ideas: [] });
  const t = C.toResult({ texto: '# Investigación', fuentes: [{ titulo: 'OMS', url: 'https://who.int' }, 'https://x.org'] }, { json: false });
  assert.equal(t.text, '# Investigación'); assert.deepEqual(t.sources.map((s) => s.uri), ['https://who.int', 'https://x.org']);
  assert.throws(() => C.toResult({ error: 'falta la marca' }, { json: true }), /falta la marca/);
  assert.throws(() => C.toResult({ texto: 'no es json' }, { json: true }), /formato inesperado/);
});

test('créditos del material de terceros (FUENTES.md) para los copies', async () => {
  const { creditsFromSources } = await import('../js/services/reels.js');
  const md = `# Fuentes y derechos\n\n## B1 · moka pot\n- Autor: Shokuiku Cuisine\n- Licencia: CC BY 3.0\n- URL: https://commons.wikimedia.org/x\n\n## A2 · coffee\n- Autor: Ana\n- Licencia: CC0\n\n## C3\n- Autor: Pepe Pérez\n- Licencia: CC BY-SA 4.0\n`;
  assert.deepEqual(creditsFromSources(md), ['Shokuiku Cuisine (CC BY 3.0)', 'Pepe Pérez (CC BY-SA 4.0)']);
  assert.deepEqual(creditsFromSources('| B1 | Autor: Mia | CC BY 4.0 |'), ['Mia (CC BY 4.0)']);
  assert.deepEqual(creditsFromSources(''), []);
});

test('créditos: el formato real de FUENTES.md de la skill (lista con sublíneas)', async () => {
  const { creditsFromSources } = await import('../js/services/reels.js');
  const md = `# Fuentes del B-roll de bancos libres

Revisa este archivo antes de publicar: algunas licencias piden atribución.
- **B1** · moka pot stove · video · Wikimedia Commons
  - Autor: Autora Uno
  - Licencia: CC BY 3.0 · requiere atribución
  - URL: https://commons.wikimedia.org/wiki/File:x.webm
  - Archivo: trabajo/broll-banco/B1.mp4 (en el plan: \`assets/broll-B1.mp4\`)
- **H4** · earth from space · video · NASA
  - Autor: NASA
  - Licencia: dominio público
- **G2** · coffee · foto · Openverse
  - Autor: Autor Dos
  - Licencia: CC BY 2.0 · requiere atribución
`;
  assert.deepEqual(creditsFromSources(md), ['Autora Uno (CC BY 3.0)', 'Autor Dos (CC BY 2.0)']);
});

test('biblioteca de escenas: resumen para la IA y marca «de la biblioteca» en la propuesta', async () => {
  const R = await import('../js/services/reels.js'); const P = await import('../js/services/prompts.js');
  const lib = R.librarySummary([
    { id: 'engranes-presion', json: { escena: { tipo: 'mecanismo', titulo: 'Soporta la presión' }, para: 'Explicar que algo aguanta', reel: '2026-11-18 · Kit' } },
    { id: 'gancho-fugas', json: { id: 'gancho-fugas', marca: 'marca-x', sirve: 'pregunta de gancho sobre un problema', reel: '2026-11-18 · Kit', origen_id: 'e2', escena: { tipo: 'palabras', texto: '¿Fugas de *presión*?', variante: 'golpe' } } },
    { id: 'roto', json: null },
  ]);
  assert.equal(lib.length, 2); assert.equal(lib[0].resource, 'escena-mecanismo'); assert.equal(lib[0].para, 'Explicar que algo aguanta'); assert.equal(lib[1].texto, '¿Fugas de presión?'); assert.equal(lib[1].para, 'pregunta de gancho sobre un problema'); assert.equal(lib[1].resource, 'escena-palabras'); assert.equal(lib[1].reel, '2026-11-18 · Kit');
  assert.deepEqual(R.libraryDirs({ name: 'Afinazone' }, { visual: { edit: { file: 'afinazone', raw: { nombre: 'Afinazone' } } } }), ['afinazone', 'Afinazone']);
  const brief = P.resourcesBrief('producto', 'pocos', lib);
  assert.match(brief, /BIBLIOTECA DE LA MARCA/); assert.match(brief, /engranes-presion \[escena-mecanismo\]: Explicar que algo aguanta/);
  assert.doesNotMatch(P.resourcesBrief('producto', 'pocos', []), /BIBLIOTECA/);
  const prop = R.buildPropuestaMd({ script: { sections: [{ voice: 'Resiste el calor de la transmisión.', resource: { type: 'escena-mecanismo', what: 'biblioteca: engranes-presion · Resiste el calor', anchor: 'Resiste el calor' } }] }, opts: { graphics: 'pocos' } });
  assert.match(prop, /escena · mecanismo \(de la biblioteca: engranes-presion\)/);
});

test('fechas YYYY-MM-DD no pierden un día por zona horaria y fmtDate tolera vacíos/inválidos', async () => {
  const { toDateKey, daysBetween, fmtDate } = await import('../js/core/utils.js');
  assert.equal(toDateKey('2026-11-26'), '2026-11-26');
  assert.equal(daysBetween('2026-11-20', '2026-11-26'), 6);
  assert.ok(Number.isNaN(daysBetween('', '2026-11-26')));
  assert.equal(fmtDate('fecha-invalida'), '—');
});

test('debounce.flush conserva los últimos argumentos al ejecutarse sin parámetros', () => {
  const seen = [];
  const d = debounce((a, b) => seen.push([a, b]), 500);
  d('x', 42);
  d.flush();
  assert.deepEqual(seen, [['x', 42]]);
});

test('derive escala porcentajes pequeños (1 %) y >100 % correctamente', () => {
  assert.equal(derive({ avgPctViewed: 1 }).avgPct, 0.01);
  assert.equal(derive({ completion: 1 }).completion, 0.01);
  assert.equal(derive({ avgPctViewed: 120 }).avgPct, 1.2);
});

test('evaluador local: avisa de cifras sin verificar aunque ya haya otra en verify', () => {
  const s = normalizeScript({
    title: 'Datos', promise: 'Veremos dos datos',
    hook: { narrado: 'Estos dos datos cambian tu café', visual: 'Grano', textual: '2 datos' },
    sections: [{ act: 'inicio', voice: 'El 80 % quema el café y tarda 15 minutos más.', peak: 1 }, { act: 'desenlace', voice: 'Así ahorras 30 % de café.', peak: 2 }],
    cta: { text: 'Guárdalo para tu próximo café' },
    verify: [{ claim: 'El 80 % quema el café', reason: 'encuesta' }],
  });
  const f = localEvaluate(s);
  assert.ok(f.some((x) => x.criterion === 'veracidad'));
});

test('reels: parseCorrections acepta ":" y buildMarcaJson permite eliminar correcciones importadas', async () => {
  const R = await import('../js/services/reels.js');
  assert.deepEqual(R.parseCorrections('Afinazón: Afinazone\nmal = bien'), { Afinazón: 'Afinazone', mal: 'bien' });
  const imported = R.parseMarcaJson({ nombre: 'Marca', correcciones: { vieja: 'corregida' } }, { fileName: 'marca.json' });
  const out = R.buildMarcaJson({ brand: { name: 'Marca' }, config: { visual: { edit: { ...imported, corrections: '' } } } });
  assert.equal(out.correcciones, undefined);
});

test('scriptFromStructure: genera bloques guiados desde una estructura base y soporta vacío', async () => {
  const { scriptFromStructure } = await import('../js/services/scriptkit.js');
  const idea = { title: 'Errores al preparar café', problem: 'Sale amargo', format: 'errores' };
  const s = scriptFromStructure(idea, 'errores');
  assert.equal(s.structureId, 'errores');
  assert.equal(s.title, idea.title);
  assert.equal(s.problem, idea.problem);
  assert.ok(s.sections.length >= 2);
  assert.equal(s.sections[0].act, 'inicio');
  assert.equal(s.sections.at(-1).act, 'desenlace');
  assert.ok(s.sections.every((sec) => typeof sec.beat === 'string' && sec.beat.length > 0));
  // Fallback si no existe la estructura
  const fallback = scriptFromStructure({ title: 'Idea libre' }, 'inexistente');
  assert.equal(fallback.structureId, '');
  assert.ok(fallback.sections.length >= 1);
});

test('manual: contexto selectivo por tarea (ideas vs guion, corto vs largo, estructura única)', async () => {
  const { structuresFor, structureById } = await import('../js/services/methodology.js');
  assert.equal(structuresFor('corto').length, 15);
  assert.equal(structuresFor('largo').length, 5);
  assert.equal(structureById('paso-a-paso')?.id, 'proceso');

  const ctx = { brand: { name: 'Marca Test' }, config: { voice: {}, visual: {} } };
  // Ideas en corto: incluye E1–E15 y mezcla 80/20, pero NO técnicas T1–T7 ni estructuras largas.
  const sysIdeas = systemPrompt(ctx, 'estratega', { task: 'ideas', lengthMode: 'corto' });
  assert.ok(sysIdeas.includes('MEZCLA 80/20'));
  assert.ok(sysIdeas.includes('E1:'));
  assert.ok(!sysIdeas.includes('L1:'));
  assert.ok(!sysIdeas.includes('TÉCNICAS DE ESCRITURA'));

  // Guion en largo con estructura elegida (L2): inyecta SOLO L2, reglas de largo, y NO las demás estructuras ni E1–E15.
  const sysLong = systemPrompt(ctx, 'guionista', { task: 'guion', lengthMode: 'largo', structureId: 'largo-tutorial', patternId: 'lista' });
  assert.ok(sysLong.includes('REGLAS DE VIDEO LARGO'));
  assert.ok(sysLong.includes('ESTRUCTURA ELEGIDA (largo-tutorial'));
  assert.ok(!sysLong.includes('largo-caso'));
  assert.ok(!sysLong.includes('tres-actos'));
  assert.ok(sysLong.includes('PATRÓN DE HOOK ELEGIDO (lista)'));
});

test('manual: scriptPrompt soporta corto/largo, lente propia (T7) y final primero (T6)', () => {
  const longP = scriptPrompt({
    idea: { title: 'Guía de café', objective: 'confianza', pitch: { lengthMode: 'largo', lens: 'Nadie habla del agua', finalLine: 'El agua hace el café.' } },
    platform: 'youtube_long', durationSec: 600, structureId: 'largo-tutorial', knowledgeLevel: 1,
  });
  assert.ok(longP.includes('Video LARGO'));
  assert.ok(longP.includes('Nadie habla del agua'));
  assert.ok(longP.includes('El agua hace el café.'));
  assert.ok(!longP.includes('RECURSOS VISUALES'));

  const shortP = scriptPrompt({
    idea: { title: 'Café quemado', objective: 'alcance' },
    platform: 'tiktok', durationSec: 40, structureId: 'problema-solucion', patternId: 'si-dolor', knowledgeLevel: 1,
  });
  assert.ok(shortP.includes('Video CORTO'));
  assert.ok(shortP.includes('Patrón de hook elegido: si-dolor'));
  assert.ok(shortP.includes('RECURSOS VISUALES'));
});

test('manual: evaluador local detecta ganchos vacíos, falta de PERO/POR LO TANTO y respeta formato largo', async () => {
  const { scriptFromStructure } = await import('../js/services/scriptkit.js');
  const bad = normalizeScript({
    lengthMode: 'corto', promise: 'Aprenderás a moler',
    hook: { narrado: 'No vas a creer lo que pasa con tu café', visual: 'taza', textual: 'Café' },
    sections: [
      { act: 'inicio', voice: 'Primero compra grano fresco en tu tienda local favorita.', peak: 1 },
      { act: 'nudo', voice: 'Luego muele los granos finos con un molino manual.', peak: 2 },
      { act: 'desenlace', voice: 'Sirve el café caliente y disfruta el sabor diario.', peak: 3 },
    ],
    cta: { type: 'guardados', text: 'Guárdalo.' },
  });
  const findings = localEvaluate(bad, { durationTarget: 25 });
  assert.ok(findings.some((x) => x.criterion === 'hook' && /Gancho vacío/.test(x.text)));
  assert.ok(findings.some((x) => x.criterion === 'ritmo' && /PERO \/ POR LO TANTO/.test(x.text)));

  // En formato largo: hook de ~25 palabras es válido y no exige recursos visuales de Reels ni bucle corto.
  const longBase = scriptFromStructure({ title: 'Guía larga' }, 'largo-esqueleto');
  assert.equal(longBase.lengthMode, 'largo');
  longBase.promise = 'Dominarás el método completo';
  longBase.hook.narrado = 'Si quieres multiplicar tus ventas orgánicas sin depender de anuncios pagados, en los próximos diez minutos te enseño el sistema completo que usamos cada semana.';
  longBase.hook.visual = 'Gráfica real de crecimiento';
  longBase.hook.textual = 'Sistema orgánico';
  longBase.sections[0].voice = 'Muchos creen que subir más videos resuelve el problema, pero sin retención nadie llega al final.';
  longBase.cta.text = 'Comenta GUÍA y te mando el enlace.';
  const longF = localEvaluate(longBase, { durationTarget: 480 });
  assert.ok(!longF.some((x) => x.criterion === 'hook' && x.severity === 'problema'));
  assert.ok(!longF.some((x) => x.criterion === 'recursos'));
  assert.ok(!longF.some((x) => x.criterion === 'bucle'));
});

test('manual: ideaPitch conserva lengthMode, lens y finalLine', async () => {
  const { ideaPitch } = await import('../js/services/assistant.js');
  const p = ideaPitch({ lengthMode: 'largo', lens: 'Postura propia', finalLine: 'Frase final memorable', firstFrameText: 'Miniatura' });
  assert.equal(p.lengthMode, 'largo');
  assert.equal(p.lens, 'Postura propia');
  assert.equal(p.finalLine, 'Frase final memorable');
});



test('contenidos: avance automático en 4 pasos (guion, grabación, edición, publicación)', async () => {
  const { progressOf } = await import('../js/services/workflow.js');
  assert.equal(progressOf({ status: 'aprobada' }).pct, 0);
  assert.equal(progressOf({ status: 'aprobada' }).next.id, 'guion');
  assert.equal(progressOf({ status: 'guion' }).pct, 10);
  assert.equal(progressOf({ status: 'por_grabar' }).pct, 25);
  assert.equal(progressOf({ status: 'grabado' }).pct, 50);
  assert.equal(progressOf({ status: 'listo' }).pct, 75);
  assert.equal(progressOf({ status: 'publicado' }).pct, 100);
  assert.equal(progressOf({ status: 'publicado' }).next, null);
});

test('guion: listo para grabar (tomas a cámara y de apoyo, sin tiempos)', async () => {
  const { scriptPrompt } = await import('../js/services/prompts.js');
  const p = scriptPrompt({ idea: { title: 'X', pitch: {} }, platform: 'tiktok', durationSec: 45, lengthMode: 'corto', props: 'el kit y el taller', promise: 'saber cuándo cambiarlo' });
  assert.match(p, /LISTO PARA GRABAR/); assert.match(p, /shotList/); assert.match(p, /NO pongas tiempos/);
  assert.match(p, /el kit y el taller/); assert.match(p, /saber cuándo cambiarlo/);
  const { normalizeScript } = await import('../js/services/scriptkit.js');
  const s = normalizeScript({ sections: [{ voice: 'a', shot: 'apoyo' }, { voice: 'b', shot: 'raro' }], shotList: ['toma suelta', { type: 'acamara', what: 'a cámara' }] });
  assert.equal(s.sections[0].shot, 'apoyo'); assert.equal(s.sections[1].shot, '');
  assert.deepEqual(s.shotList.map((t) => t.type), ['apoyo', 'acamara']);
});

test('guion corto: incluye ejemplos de ritmo oral, reglas anti-IA y evaluador detecta clichés de IA', async () => {
  const { scriptPrompt } = await import('../js/services/prompts.js');
  const p = scriptPrompt({ idea: { title: 'Cómo limpiar retenedores sin dañarlos', objective: 'alcance' }, platform: 'tiktok', durationSec: 45, lengthMode: 'corto' });
  assert.match(p, /ESTILO Y NIVEL DE CALIDAD OBLIGATORIO/);
  assert.match(p, /PROHIBIDO SONAR A IA/);
  const { normalizeScript, localEvaluate } = await import('../js/services/scriptkit.js');
  const s = normalizeScript({
    lengthMode: 'corto', promise: 'Limpiar retenedores',
    hook: { narrado: '¿Alguna vez te has preguntado cómo limpiar retenedores?', visual: 'retenedor', textual: 'Retenedores' },
    sections: [{ act: 'inicio', voice: 'Descubre el secreto para llevar tu higiene al siguiente nivel.', peak: 1 }],
    cta: { type: 'guardados', text: 'Guárdalo.' },
  });
  const f = localEvaluate(s, { durationTarget: 30 });
  assert.ok(f.some((x) => x.criterion === 'lenguaje' && x.severity === 'problema' && /genérico de IA/.test(x.text)));
});

test('ficha de marca .md: plantilla vacía parsea sin avisos ni contenido fantasma', async () => {
  const { brandSheetTemplate, parseBrandSheet } = await import('../js/services/brand-sheet.js');
  const tpl = brandSheetTemplate({ includeDocs: true });
  const parsed = parseBrandSheet(tpl);
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.brand.name, '');
  assert.equal(parsed.summary.activePlatforms, 0);
  assert.equal(parsed.summary.pillars, 0);
  assert.equal(parsed.summary.hooks, 0);
  assert.equal(parsed.summary.ctas, 0);
  assert.equal(parsed.summary.references, 0);
  assert.equal(parsed.summary.docsWithContent, 0);
  assert.equal(parsed.docs.length, DOC_TEMPLATES.length);
});

test('ficha de marca .md: round-trip completo conserva todos los campos, tablas, pipes y Documentos IA', async () => {
  const { serializeBrandSheet, parseBrandSheet } = await import('../js/services/brand-sheet.js');
  const bundle = {
    brand: {
      name: 'Café Bruma',
      sector: 'Café de especialidad',
      color: '#0d9488',
      status: 'activa',
      description: 'Tostadero independiente en Guadalajara.\n\nTostamos lotes pequeños cada semana.',
      valueProp: 'Café fresco tostado bajo pedido con guía clara para casa.',
      products: '- Espresso Casa (250 g, $220)\n- Filtro Etiopía (250 g, $260)',
      businessGoals: 'Duplicar suscripciones mensuales.',
      audience: 'Amantes del café en casa de 25 a 45 años.',
      painPoints: 'Me queda amargo en prensa francesa\nNo sé qué molienda pedir',
    },
    config: {
      voice: {
        personality: 'Cercana, directa y sin esnobismo',
        person: 'tú',
        tone: 'Como un barista amigo que te explica sin palabras raras.',
        formality: 2,
        vocabulary: 'extracción, molienda, tueste reciente',
        avoid: 'exquisito, premium, experiencia sensorial',
        knowledgeLevel: 1,
        narrationStyle: 'A cámara en la barra con tomas de apoyo del café.',
        approvedExamples: 'Si tu café huele bien pero sabe quemado, el agua está hirviendo.',
      },
      visual: {
        colors: [{ name: 'Principal', hex: '#0d9488' }, { name: 'Crema', hex: '#fef3c7' }],
        fonts: [{ role: 'Títulos', family: 'Montserrat' }, { role: 'Subtítulos', family: 'Inter' }],
        subtitleStyle: 'Blanco con borde oscuro, palabra clave en crema',
        textPosition: 'Tercio central',
        editingStyle: 'Cortes limpios con B-roll de vertido',
        pace: 'Cambio de plano cada 3 s',
        transitions: 'Cortes simples',
        music: 'Lo-fi acústico suave',
        sfx: 'Pop suave',
        graphics: 'Tarjetas mínimas con gramos y segundos',
        intro: 'Sin intro',
        outro: 'Logo breve 1 s',
        references: 'Cuentas de café didácticas sin pretensiones.',
      },
      strategy: {
        monthlyTarget: 12,
        safeRatio: 80,
        wpm: 155,
        notes: 'Campaña de frío en noviembre y diciembre.',
      },
    },
    platforms: [
      { platform: 'instagram', active: true, goal: 'confianza', durationTarget: 40, frequencyPerWeek: 3, formats: ['problema-solucion', 'proceso'], ctas: ['guardados', 'dm'] },
      { platform: 'tiktok', active: true, goal: 'alcance', durationTarget: 35, frequencyPerWeek: 4, formats: ['experimento'], ctas: ['comentarios'] },
    ],
    pillars: [
      { name: 'Errores en casa', description: 'Corregir fallos típicos al preparar café', objective: 'alcance', share: 40 },
      { name: 'Orígenes y tueste', description: 'Proceso real del tostadero', objective: 'confianza', share: 35 },
    ],
    hooks: [
      { text: 'Si tu café sabe amargo | revisa esto\nen 5 segundos', layer: 'narrado', patternId: 'si-dolor', status: 'aprobado', notes: 'Funciona muy bien en IG' },
      { text: 'Hola amigos del café', layer: 'narrado', patternId: '', status: 'evitar', notes: 'Genérico' },
    ],
    ctas: [
      { text: 'Comenta GUÍA y te mando la tabla de moliendas.', type: 'dm', status: 'aprobado' },
      { text: 'Compra ya antes de que se acabe.', type: 'venta', status: 'evitar' },
    ],
    references: [
      { kind: 'video', title: 'Prueba de agua fría vs caliente', url: 'https://example.com/v1', metrics: '180k vistas', notes: 'Buen ritmo' },
    ],
    docs: [
      { docType: 'reglas', title: 'Reglas, límites y temas sensibles', active: true, tasks: ['ideas', 'guion'], content: '# Reglas, límites y temas sensibles\n\n## Afirmaciones prohibidas\nNunca prometer beneficios médicos.\n' },
      { docType: 'custom', title: 'Lanzamiento Navidad', active: false, tasks: ['copies'], content: '# Lanzamiento Navidad\n\n## Fechas\nDel 1 al 20 de diciembre.\n' },
    ],
  };

  const md = serializeBrandSheet(bundle, { includeDocs: true });
  const p = parseBrandSheet(md);

  assert.equal(p.warnings.length, 0);
  assert.equal(p.brand.name, 'Café Bruma');
  assert.equal(p.brand.sector, 'Café de especialidad');
  assert.equal(p.brand.color, '#0d9488');
  assert.equal(p.brand.status, 'activa');
  assert.equal(p.brand.description, bundle.brand.description);
  assert.equal(p.brand.painPoints, bundle.brand.painPoints);

  assert.equal(p.voice.personality, bundle.config.voice.personality);
  assert.equal(p.voice.person, 'tú');
  assert.equal(p.voice.formality, 2);
  assert.equal(p.voice.knowledgeLevel, 1);
  assert.equal(p.voice.avoid, bundle.config.voice.avoid);

  assert.deepEqual(p.visual.colors, bundle.config.visual.colors);
  assert.deepEqual(p.visual.fonts, bundle.config.visual.fonts);
  assert.equal(p.visual.subtitleStyle, bundle.config.visual.subtitleStyle);
  assert.equal(p.visual.references, bundle.config.visual.references);

  const ig = p.platforms.find((x) => x.platform === 'instagram');
  assert.equal(ig.active, true);
  assert.equal(ig.goal, 'confianza');
  assert.equal(ig.durationTarget, 40);
  assert.equal(ig.frequencyPerWeek, 3);
  assert.deepEqual(ig.formats, ['problema-solucion', 'proceso']);
  assert.deepEqual(ig.ctas, ['guardados', 'dm']);

  assert.equal(p.pillars.length, 2);
  assert.equal(p.pillars[0].objective, 'alcance');
  assert.equal(p.pillars[0].share, 40);
  assert.equal(p.strategy.monthlyTarget, 12);
  assert.equal(p.strategy.wpm, 155);
  assert.equal(p.strategy.notes, bundle.config.strategy.notes);

  assert.equal(p.hooks.length, 2);
  assert.equal(p.hooks[0].text, 'Si tu café sabe amargo | revisa esto\nen 5 segundos');
  assert.equal(p.hooks[0].patternId, 'si-dolor');
  assert.equal(p.hooks[1].status, 'evitar');

  assert.equal(p.ctas.length, 2);
  assert.equal(p.ctas[0].type, 'dm');
  assert.equal(p.ctas[1].status, 'evitar');

  assert.equal(p.references.length, 1);
  assert.equal(p.references[0].url, 'https://example.com/v1');

  assert.equal(p.docs.length, 2);
  assert.equal(p.docs[0].docType, 'reglas');
  assert.deepEqual(p.docs[0].tasks, ['ideas', 'guion']);
  assert.match(p.docs[0].content, /^# Reglas, límites y temas sensibles/);
  assert.match(p.docs[0].content, /## Afirmaciones prohibidas/);
  assert.equal(p.docs[1].docType, 'custom');
  assert.equal(p.docs[1].active, false);
  assert.match(p.docs[1].content, /## Fechas/);
});

test('ficha de marca .md: parser tolerante con archivo parcial, alias en español y respaldo de título H1', async () => {
  const { parseBrandSheet } = await import('../js/services/brand-sheet.js');
  const md = `# Ficha de marca: Clínica Solar

## Identidad general
- **Sector:** Odontología preventiva

### Propuesta de valor
Odontología sin prisa y explicada claro.

## Redes sociales
| Plataforma | Activa | Objetivo | Duración (s) | Publicaciones/semana | Formatos | CTA |
| --- | --- | --- | --- | --- | --- | --- |
| IG | si | Conversión | 45 | 2.5 | E4, E10 | DM, Comentarios |
`;
  const p = parseBrandSheet(md);
  assert.equal(p.brand.name, 'Clínica Solar');
  assert.equal(p.brand.sector, 'Odontología preventiva');
  assert.equal(p.brand.valueProp, 'Odontología sin prisa y explicada claro.');
  assert.equal(p.pillars, null);
  assert.equal(p.docs, null);
  assert.equal(p.platforms.length, 1);
  assert.equal(p.platforms[0].platform, 'instagram');
  assert.equal(p.platforms[0].goal, 'conversion');
  assert.equal(p.platforms[0].frequencyPerWeek, 2.5);
  assert.deepEqual(p.platforms[0].formats, ['problema-solucion', 'proceso']);
  assert.deepEqual(p.platforms[0].ctas, ['dm', 'comentarios']);
});

test('puente de guiones: parsea Markdown estándar (con code fences) y conserva tomas, CTA, lista de tomas y verify', async () => {
  const { parsePastedScripts, formatScriptAsMarkdown } = await import('../js/services/script-bridge.js');
  const raw = `\`\`\`markdown
# Guion: Café amargo en cafetera italiana
- **Opción:** Directo al dolor
- **Formato:** corto
- **Estructura:** E4 · Dolor → Solución
- **Promesa:** Evitar que tu café sepa a ceniza
- **Última frase:** Mañana tu café va a saber distinto.

## Gancho
- **Narrado:** Si tu cafetera italiana escupe café al final, lo estás quemando.
- **Visual:** Primer plano de la cafetera escupiendo vapor oscuro
- **Texto en pantalla:** Estás quemando tu café

## Desarrollo
### 1. [A cámara] La causa
Mucha gente pone agua fría en la base y la deja a fuego alto.
- **Toma:** Plano medio en la barra
- **Texto en pantalla:** Agua fría = café quemado

### 2. [Apoyo] La solución
Pon agua ya caliente en la base, fuego al mínimo y apágala antes de que escupa.
- **Toma:** Mano sirviendo agua caliente en la base metálica

## Cierre (CTA)
- **Tipo:** Guardados
- **Narrado:** Guárdalo para mañana antes de prender la estufa.
- **Toma:** Taza servida humeando

## Antes de grabar
Cafetera italiana, agua caliente y café molido medio-fino.

## Lista de tomas
- [A cámara] Explicación en la barra | Plano medio | Tostadero
- [Apoyo] Vertido de agua caliente | Cenital | Estufa

## Verificar antes de publicar
- Temperatura exacta 92 °C — confirmar con termómetro
\`\`\``;

  const res = parsePastedScripts(raw, { title: 'Fallback' }, 160);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.scripts.length, 1);
  const { label, data, stats } = res.scripts[0];
  assert.equal(label, 'Directo al dolor');
  assert.equal(data.title, 'Café amargo en cafetera italiana');
  assert.equal(data.structureId, 'problema-solucion');
  assert.equal(data.promise, 'Evitar que tu café sepa a ceniza');
  assert.equal(data.hook.narrado, 'Si tu cafetera italiana escupe café al final, lo estás quemando.');
  assert.equal(data.hook.textual, 'Estás quemando tu café');
  assert.equal(data.sections.length, 2);
  assert.equal(data.sections[0].shot, 'acamara');
  assert.equal(data.sections[1].shot, 'apoyo');
  assert.equal(data.cta.type, 'guardados');
  assert.equal(data.shotList.length, 2);
  assert.equal(data.shotList[0].type, 'acamara');
  assert.equal(data.shotList[1].angle, 'Cenital');
  assert.equal(data.verify.length, 1);
  assert.ok(stats.words > 20);

  // Round-trip formatScriptAsMarkdown -> parsePastedScripts
  const rt = parsePastedScripts(formatScriptAsMarkdown(data, { label }));
  assert.equal(rt.scripts.length, 1);
  assert.equal(rt.scripts[0].data.hook.narrado, data.hook.narrado);
  assert.equal(rt.scripts[0].data.sections.length, 2);
  assert.equal(rt.scripts[0].data.cta.type, 'guardados');
});

test('puente de guiones: soporta 2 opciones pegadas a la vez, formato viñetas y JSON', async () => {
  const { parsePastedScripts, guionistaInstructions } = await import('../js/services/script-bridge.js');
  const twoOpts = `# Guion: Opción A
- **Opción:** Enfoque rápido
## Gancho
- **Narrado:** Deja de guardar el café en el refri.
## Desarrollo
- [A cámara] La humedad arruina el grano en tres días.
- [Apoyo] Mejor déjalo en su bolsa en la alacena.
## Cierre
- **Tipo:** Comentarios
- **Narrado:** ¿Tú dónde lo guardas? Te leo.

---

# Guion: Opción B
- **Opción:** Experimento visual
## Gancho
- **Narrado:** Dejamos este café 3 días en el refri y mira cómo salió.
## Desarrollo
- [Apoyo] Comparativa de crema y aroma en dos tazas.
## Cierre
- **Tipo:** Guardados
- **Narrado:** Guárdalo para no arruinar tu próxima bolsa.`;

  const res = parsePastedScripts(twoOpts);
  assert.equal(res.scripts.length, 2);
  assert.equal(res.scripts[0].label, 'Enfoque rápido');
  assert.equal(res.scripts[0].data.sections[1].shot, 'apoyo');
  assert.equal(res.scripts[1].label, 'Experimento visual');
  assert.equal(res.scripts[1].data.cta.type, 'guardados');

  const jsonRes = parsePastedScripts(JSON.stringify({ hook: { narrado: 'Gancho JSON' }, sections: [{ voice: 'Cuerpo JSON', shot: 'acamara' }], cta: { type: 'dm', text: 'Comenta GUIA' } }));
  assert.equal(jsonRes.scripts.length, 1);
  assert.equal(jsonRes.scripts[0].data.hook.narrado, 'Gancho JSON');

  const guide = guionistaInstructions();
  assert.match(guide, /E1 · Tres actos/);
  assert.match(guide, /L1 · Esqueleto general/);
  assert.match(guide, /## Gancho/);
  assert.match(guide, /## Copy: Instagram Reels/);
});

test('puente de copies: parsea múltiples plataformas en Markdown, JSON y agrega créditos obligatorios al copiar', async () => {
  const { parsePastedCopies, formatCopyForClipboard } = await import('../js/services/script-bridge.js');
  const md = `## Copy: Instagram Reels
- **Texto de portada:** Deja de quemar tu café
- **CTA escrito:** Comenta GUÍA y te la mando.
- **Hashtags:** #cafe #cafetera #tipsdecafe

### Caption
Pon agua ya caliente en tu cafetera italiana y bájale al fuego.

---

## Copy: YouTube Shorts
- **Título:** Por qué tu cafetera italiana quema el café
- **Texto de portada:** Error en cafetera italiana
- **Hashtags:** #shorts #cafe

### Caption
El error de 1 minuto que arruina tu café de la mañana.

### Descripción
Guía rápida para cafetera italiana sin amargor.`;

  const res = parsePastedCopies(md);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.copies.length, 2);
  assert.equal(res.copies[0].platform, 'instagram');
  assert.equal(res.copies[0].coverText, 'Deja de quemar tu café');
  assert.deepEqual(res.copies[0].hashtags, ['#cafe', '#cafetera', '#tipsdecafe']);
  assert.equal(res.copies[1].platform, 'youtube');
  assert.equal(res.copies[1].title, 'Por qué tu cafetera italiana quema el café');
  assert.equal(res.copies[1].description, 'Guía rápida para cafetera italiana sin amargor.');

  const clip = formatCopyForClipboard(res.copies[0], 'Video por Pexels (CC BY)');
  assert.match(clip, /Créditos: Video por Pexels \(CC BY\)/);
  assert.match(clip, /#cafe #cafetera #tipsdecafe/);
  // No duplica créditos si ya estaban en el caption
  const clip2 = formatCopyForClipboard({ ...res.copies[0], caption: 'Hola\nCréditos: Video por Pexels (CC BY)' }, 'Video por Pexels (CC BY)');
  assert.equal((clip2.match(/Créditos:/g) || []).length, 1);

  const jsonRes = parsePastedCopies(JSON.stringify([{ platform: 'TT', caption: 'Caption TikTok', hashtags: ['cafe', '#tips'] }]));
  assert.equal(jsonRes.copies.length, 1);
  assert.equal(jsonRes.copies[0].platform, 'tiktok');
  assert.deepEqual(jsonRes.copies[0].hashtags, ['#cafe', '#tips']);
});

test('ideas: aprobadas desarrolladas pasan al desplegable «Desarrolladas» sin desaparecer', async () => {
  const { laneOf, isDeveloped, LANES } = await import('../js/services/ideas.js');
  assert.equal(LANES.find((l) => l.id === 'someday').desc, 'Ideas en el tintero');
  assert.equal(LANES.find((l) => l.id === 'review').desc, 'Potenciales de aprobación');
  assert.equal(isDeveloped({ status: 'idea' }), false);
  assert.equal(isDeveloped({ status: 'aprobada' }), false);
  assert.equal(isDeveloped({ status: 'descartada' }), false);
  assert.equal(isDeveloped({ status: 'guion' }), true);
  assert.equal(isDeveloped({ status: 'por_grabar' }), true);
  assert.equal(isDeveloped({ status: 'publicado' }), true);
  assert.equal(isDeveloped({ status: 'analizado' }), true);
  // laneOf sigue manteniendo el comportamiento original para aprobadas pendientes vs desarrolladas.
  assert.equal(laneOf({ status: 'aprobada' }), 'approved');
  assert.equal(laneOf({ status: 'guion' }), null);
});

test('inspiración: genera enlaces de búsqueda para TikTok e Instagram Reels y normaliza resultados IA', async () => {
  const { buildSearchLinks, toHashtag, detectVideoPlatform, normalizeInspirationResults } = await import('../js/services/inspiration.js');
  const { inspirationPrompt } = await import('../js/services/prompts.js');

  assert.equal(toHashtag('Café de Especialidad!'), 'cafedeespecialidad');
  assert.equal(detectVideoPlatform('https://www.tiktok.com/@user/video/123'), 'tiktok');
  assert.equal(detectVideoPlatform('https://www.instagram.com/reel/ABC123/'), 'instagram');

  const both = buildSearchLinks('café quemado', 'both');
  assert.equal(both.length, 4);
  assert.ok(both.some((l) => l.platform === 'tiktok' && l.url.includes('tiktok.com/search/video?q=')));
  assert.ok(both.some((l) => l.platform === 'instagram' && l.url.includes('site%3Ainstagram.com%2Freel')));

  const onlyTt = buildSearchLinks('café quemado', 'tiktok');
  assert.equal(onlyTt.length, 2);
  assert.ok(onlyTt.every((l) => l.platform === 'tiktok'));

  const norm = normalizeInspirationResults({
    videos: [
      { title: 'Error al moler café', platform: 'tiktok', creator: '@barista', url: 'https://www.tiktok.com/@barista/video/99', whyItWorks: 'Gancho visual', adaptationIdea: 'Mostrar molienda fina vs gruesa' },
      { title: 'Cómo limpiar cafetera', platform: 'instagram', url: '', searchQuery: 'limpiar cafetera italiana', whyItWorks: 'Paso a paso rápido', adaptationIdea: 'Reel de 30s de limpieza' },
    ],
    searchQueries: [{ query: 'trucos cafetera italiana', platform: 'both', hashtag: '#cafe' }],
  }, { query: 'café', platform: 'both', sources: [{ title: 'Reel café', uri: 'https://www.instagram.com/reel/XYZ/' }] });

  assert.equal(norm.videos.length, 2);
  // El enlace de la IA no aparece en la búsqueda web: no se presenta como video real.
  assert.equal(norm.videos[0].isDirectUrl, false);
  assert.equal(norm.videos[0].unverifiedUrl, 'https://www.tiktok.com/@barista/video/99');
  assert.ok(norm.videos[0].url.includes('tiktok.com/search/video'));
  const verified = normalizeInspirationResults({ videos: [{ title: 'Reel café', url: 'https://www.instagram.com/reel/XYZ/' }] }, { sources: [{ uri: 'https://www.instagram.com/reel/XYZ/' }] });
  assert.equal(verified.videos[0].isDirectUrl, true);
  assert.equal(verified.videos[0].unverifiedUrl, '');
  assert.equal(norm.videos[0].platform, 'tiktok');
  assert.equal(norm.videos[1].isDirectUrl, false);
  assert.equal(norm.videos[1].platform, 'instagram');
  assert.ok(norm.videos[1].url.includes('instagram.com%2Freel'));
  assert.equal(norm.searchQueries[0].hashtag, 'cafe');
  assert.equal(norm.sources[0].platform, 'instagram');

  const p = inspirationPrompt({ query: 'molienda', platform: 'both', brandName: 'Café Lumbre', sector: 'Café', pillars: ['Educación'] });
  assert.match(p, /TikTok e Instagram Reels/);
  assert.match(p, /Café Lumbre/);
  assert.match(p, /molienda/);
});

test('ideas: límite máximo de 10 en IA y análisis de afinidad con mejora obligatoria', async () => {
  const { MAX_AI_IDEAS, normalizeIdeaAnalysis } = await import('../js/services/assistant.js');
  const { analyzeIdeaPrompt } = await import('../js/services/prompts.js');

  assert.equal(MAX_AI_IDEAS, 10);

  const prompt = analyzeIdeaPrompt({ text: 'Mostrar cómo hacer un latte art básico en casa', refs: ['Nota: sin máquina profesional'] });
  assert.match(prompt, /afín/i);
  assert.match(prompt, /SIEMPRE propón/);
  assert.match(prompt, /latte art/);
  assert.match(prompt, /sin máquina profesional/);

  const ok = normalizeIdeaAnalysis({ afin: true, razon: 'Conecta con principiantes', mejora: 'Cómo hacer espuma cremosa en casa sin máquina de espresso', enfoque: 'Más específico y accionable' });
  assert.equal(ok.afin, true);
  assert.equal(ok.razon, 'Conecta con principiantes');
  assert.match(ok.mejora, /espuma cremosa/);

  const no = normalizeIdeaAnalysis({ afin: 'no', razon: 'Fuera de tema', mejora: 'Reenfocar hacia el cuidado del grano' });
  assert.equal(no.afin, false);
  assert.equal(no.mejora, 'Reenfocar hacia el cuidado del grano');
});

test('contenidos: sin guion pegado no ilumina paso Guion ni cuenta como avance iniciado', async () => {
  const { progressOf } = await import('../js/services/workflow.js');
  const pending = progressOf({ status: 'aprobada' });
  assert.equal(pending.started, false);
  assert.equal(pending.pct, 0);
  assert.equal(pending.steps.some((s) => s.current || s.done), false);

  const scripted = progressOf({ status: 'guion' });
  assert.equal(scripted.started, true);
  assert.equal(scripted.pct, 10);
  assert.equal(scripted.steps[0].current, true);
});

test('ideas: red social obligatoria para aprobar y agrupación por red en En valoración', async () => {
  const { hasPlatform, groupIdeasByPlatform } = await import('../js/services/ideas.js');
  assert.equal(hasPlatform({ platforms: [] }), false);
  assert.equal(hasPlatform({}), false);
  assert.equal(hasPlatform({ platforms: ['tiktok'] }), true);

  const groups = groupIdeasByPlatform([
    { id: '1', title: 'Old TT', platforms: ['tiktok'], updatedAt: '2026-01-01T10:00:00Z' },
    { id: '2', title: 'No plat', platforms: [], updatedAt: '2026-01-03T10:00:00Z' },
    { id: '3', title: 'New TT', platforms: ['tiktok'], updatedAt: '2026-01-04T10:00:00Z' },
    { id: '4', title: 'IG', platforms: ['instagram'], updatedAt: '2026-01-02T10:00:00Z' },
  ]);
  assert.deepEqual(groups.map((g) => g.id), ['tiktok', 'instagram', '_none']);
  assert.deepEqual(groups[0].items.map((i) => i.id), ['3', '1']);
  assert.equal(groups[2].name, 'Sin red asignada');
});

test('puente de guiones: prompt incluye redes heredadas, duración, objetivo, cómo se graba e indicaciones del creador', async () => {
  const { buildScriptPrompt } = await import('../js/services/script-bridge.js');
  const prompt = buildScriptPrompt({
    id: 'idea-prompt-1',
    brandId: 'brand-test',
    title: 'Por qué el aceite de transmisión sí se cambia',
    platforms: ['tiktok', 'instagram'],
    objective: 'confianza',
    productionType: 'producto',
    notes: 'Comparar aceite viejo negro vs nuevo en el taller. CTA: comentar KIT.',
    pitch: { lengthMode: 'corto', durationSec: 45 },
  }, { mode: 'short', count: 2 });

  assert.match(prompt, /Plataforma principal:\*\* TikTok/);
  assert.match(prompt, /También se publicará en:\*\* Instagram Reels/);
  assert.match(prompt, /Duración objetivo:\*\* 45 s/);
  assert.match(prompt, /Objetivo del video:\*\* Confianza/);
  assert.match(prompt, /Cómo se graba:\*\* Producto con voz en off/);
  assert.match(prompt, /Indicaciones y contexto del creador:\*\* Comparar aceite viejo negro vs nuevo/);
});

test('ficha de marca .md: la ficha de marca personal de ejemplo se importa completa y sin avisos', async () => {
  const { parseBrandSheet } = await import('../js/services/brand-sheet.js');
  const parsed = parseBrandSheet(readFileSync(new URL('../examples/ficha-marca-personal.md', import.meta.url), 'utf8'));
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.summary.pillars, 4);
  assert.equal(parsed.summary.activePlatforms, 5);
  assert.equal(parsed.summary.docsWithContent, DOC_TEMPLATES.length);
  assert.ok(parsed.hooks.every((h) => h.status !== 'aprobado' || h.patternId));
});

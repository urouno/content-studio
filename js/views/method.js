// Biblioteca de metodología compartida (Manual de guiones: contenido corto y largo).
import { icon, tabs } from '../core/ui.js';
import { esc } from '../core/utils.js';
import * as M from '../services/methodology.js';
import { pageHeader } from './shared.js';

const TABS = [
  { id: 'principios', label: 'Reglas y flujo' },
  { id: 'tecnicas', label: 'Técnicas (T1–T7)' },
  { id: 'estructuras', label: 'Estructuras (E1–E15 / L1–L5)' },
  { id: 'hooks', label: 'Ganchos' },
  { id: 'cta', label: 'CTA' },
  { id: 'niveles', label: 'Niveles y tipos' },
  { id: 'edicion', label: 'Edición y checklist' },
  { id: 'metricas', label: 'Métricas' },
];

export function render(main, { params }) {
  let tab = TABS.some((t) => t.id === params[0]) ? params[0] : 'principios';
  const draw = () => {
    main.innerHTML = `${pageHeader({ title: 'Método', sub: 'Manual de guiones (contenido corto y largo). La IA consulta solo las piezas necesarias para cada tarea.' })}
      ${tabs(TABS, tab)}<div class="method">${body(tab)}</div>`;
    main.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => { tab = t.dataset.tab; history.replaceState(null, '', `#/metodo/${tab}`); draw(); }));
  };
  draw();
}

function body(tab) {
  const legend = `<p class="xs muted">${Object.entries(M.EVIDENCE_LEGEND).map(([k, v]) => `<span class="ev">${k}</span> ${v}`).join(' · ')}</p>`;
  const structCard = (s) => `<section class="card"><div class="card-h"><h3>${esc(s.name)}</h3></div><div class="card-b small"><p class="muted">${esc(s.when)}</p><ol>${s.beats.map((b) => `<li>${esc(b)}</li>`).join('')}</ol><div class="row">${s.goal.map((g) => `<span class="tag">${esc(M.byId(M.OBJECTIVES, g)?.name || g)}</span>`).join('')}</div></div></section>`;

  switch (tab) {
    case 'principios': return `<div class="grid g-2">
      <section class="card"><div class="card-h"><h3>Flujo rápido (de idea a guion)</h3></div><div class="card-b"><ol class="stack small">${M.SCRIPT_FLOW.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div></section>
      <section class="card"><div class="card-h"><h3>Reglas de oro</h3></div><div class="card-b"><ul class="stack small">${M.PRINCIPLES.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div></section>
      <section class="card"><div class="card-h"><h3>Filtro de 3 preguntas (y veracidad)</h3></div><div class="card-b"><ol class="stack small">${M.PUBLISH_FILTER.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div></section>
      <section class="card"><div class="card-h"><h3>Mezcla mensual 80/20 y duraciones</h3></div><div class="card-b stack small">
        <div><b>80 % seguro:</b> formatos parecidos a tus videos que ya funcionaron (cambia solo una variable).</div>
        <div><b>20 % experimental:</b> mitad promoción, mitad formatos nuevos.</div>
        <div><b>Corto (15–90 s):</b> 15–30 s → 40–80 pal. · 30–60 s → 80–150 pal.</div>
        <div><b>Largo (5–20 min):</b> ≈ 140–160 palabras por minuto.</div>
      </div></section></div>`;
    case 'tecnicas': return `<div class="grid g-2">
      <section class="card"><div class="card-h"><h3>Técnicas de escritura (T1–T7)</h3></div><div class="card-b stack small">${M.WRITING_TECHNIQUES.map((t) => `<div><b>${esc(t.id)} · ${esc(t.name)}</b><p class="muted" style="margin:2px 0 0">${esc(t.rule)}</p></div>`).join('')}</div></section>
      <section class="card"><div class="card-h"><h3>Reglas para video largo (5–20 min)</h3></div><div class="card-b"><ul class="stack small">${M.SCRIPT_RULES_LONG.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div></section>
    </div>`;
    case 'estructuras': return `<div class="stack-lg">
      <div><div class="divider-label">Video corto (15–90 s) · E1–E15</div><div class="grid g-3">${M.structuresFor('corto').map(structCard).join('')}</div></div>
      <div><div class="divider-label">Video largo (5–20 min) · L1–L5</div><div class="grid g-3">${M.structuresFor('largo').map(structCard).join('')}</div></div>
    </div>`;
    case 'hooks': return `<div class="grid g-2" style="margin-bottom:16px">${M.HOOK_LAYERS.map((l) => `<div class="card card-b"><b>${esc(l.name)}</b><p class="small muted" style="margin:0">${esc(l.desc)}</p></div>`).join('')}</div>
      <section class="card" style="margin-bottom:16px"><div class="card-h"><h3>Reglas del gancho</h3></div><div class="card-b"><ul class="stack small">${M.HOOK_RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div></section>
      <section class="card"><div class="card-h"><h3>Banco de ganchos (G1–G21)</h3><span class="xs muted">Plantillas abstraídas; prohibido el gancho vacío</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Patrón</th><th>Plantilla</th><th>Uso</th></tr></thead><tbody>${M.HOOK_PATTERNS.map((h) => `<tr><td><b>${esc(h.name)}</b></td><td class="mono small">${esc(h.template)}</td><td class="small">${esc(h.use)}</td></tr>`).join('')}</tbody></table></div></section>`;
    case 'cta': return `<section class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Objetivo</th><th>Mecanismo</th><th>Ejemplos de patrón</th></tr></thead><tbody>${M.CTA_TYPES.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td class="small">${esc(c.mechanism)}</td><td class="small">${c.examples.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></div>
      <div class="card-f small">Un solo CTA principal, conectado con lo visto. Para venta/DM prefiere CTA medible («Comenta [PALABRA] y te mando el enlace»). En video largo puedes añadir un CTA intermedio tras entregar valor.</div></section>`;
    case 'niveles': return `<div class="grid g-2"><section class="card"><div class="card-h"><h3>Niveles de conocimiento</h3></div><div class="table-wrap"><table class="tbl"><tbody>${M.KNOWLEDGE_LEVELS.map((l) => `<tr><td><b>${l.id} · ${esc(l.name)}</b><div class="xs muted">${esc(l.desc)}</div></td><td class="small">${esc(l.rules)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="card-h"><h3>Tipos de contenido</h3></div><div class="card-b stack small">${M.CONTENT_TYPES.map((t) => `<div><b>${esc(t.name)}</b> — ${esc(t.desc)}</div>`).join('')}<p class="xs muted">Triángulo obligatorio: se entiende a qué te dedicas + entretenido + profesional.</p></div></section></div>`;
    case 'edicion': return `<div class="grid g-2">
      <section class="card"><div class="card-h"><h3>Checklist antes de grabar (${M.PRE_RECORD_CHECKLIST.length} puntos)</h3></div><div class="card-b"><ol class="stack small">${M.PRE_RECORD_CHECKLIST.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div></section>
      <section class="card"><div class="card-h"><h3>Lineamientos de edición y publicación</h3></div><div class="card-b stack small">${M.EDITING_GUIDELINES.map((g) => `<div><span class="ev">${g.level}</span> ${esc(g.tip)}</div>`).join('')}${legend}</div></section>
    </div>`;
    case 'metricas': return `<section class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Objetivo</th><th>Métricas primarias</th><th>Métricas de control</th></tr></thead><tbody>${M.OBJECTIVES.map((o) => `<tr><td><b>${esc(o.name)}</b></td><td class="small mono">${o.primary.join(', ')}</td><td class="small mono">${o.control.join(', ')}</td></tr>`).join('')}</tbody></table></div>
      <div class="card-f small">${icon('info', 'ic-sm')} Vistas reales = quien llega al final. La retención a 3 s y al final definen el alcance. Frecuencia sostenible: ~2 videos/semana con tiempo para analizar.</div></section>`;
    default: return '';
  }
}

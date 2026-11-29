// Modo grabación: utilidades de preparación (timeline, prepList) y teleprompter a pantalla completa.
import { store } from '../core/store.js';
import { icon, toast, emptyState } from '../core/ui.js';
import { esc, wordCount } from '../core/utils.js';
import { approvedVersion, brandConfig } from '../services/workflow.js';
import { normalizeScript } from '../services/scriptkit.js';

/** El guion en tramos con su segundo de inicio y fin, según las palabras por minuto de la marca. */
export function timeline(script, wpm = 160) {
  const s = normalizeScript(script);
  const per = 60 / (wpm || 160);
  const rows = []; let t = 0;
  const push = (kind, label, voice, screen, visual, resource) => { const d = Math.max(1, Math.round(wordCount(voice) * per)); rows.push({ kind, label, voice, screen, visual, resource, from: t, to: t + d }); t += d; };
  if (s.hook.narrado) push('hook', 'Gancho', s.hook.narrado, s.hook.textual, s.hook.visual, null);
  s.sections.forEach((x, i) => push('section', x.beat || `Parte ${i + 1}`, x.voice, x.onScreenText, x.visual, x.resource?.type ? x.resource : null));
  if (s.cta.text) push('cta', 'CTA', s.cta.text, '', s.cta.visual, null);
  return { rows, total: t };
}

/** Qué preparar antes de grabar: lo que pide el guion y lo básico según el tipo de producción. */
export function prepList(script, production = 'cabeza') {
  const s = normalizeScript(script);
  const items = [];
  if (s.hook.visual) items.push({ id: 'primer-cuadro', text: `Primer cuadro: ${s.hook.visual}`, group: 'Del guion' });
  s.sections.forEach((x, i) => {
    if (x.visual) items.push({ id: `toma-${i}`, text: `Toma de la parte ${i + 1}: ${x.visual}`, group: 'Del guion' });
    if (x.resource?.type === 'broll') items.push({ id: `broll-${i}`, text: `Toma de apoyo: ${x.resource.what || x.visual}`, group: 'Del guion' });
    if (x.resource?.type === 'escena-foto') items.push({ id: `foto-${i}`, text: `Foto para la escena: ${x.resource.what}`, group: 'Del guion' });
  });
  if (s.cta.visual) items.push({ id: 'cta', text: `Para el cierre: ${s.cta.visual}`, group: 'Del guion' });
  (s.verify || []).filter((v) => v.claim).forEach((v, i) => items.push({ id: `verif-${i}`, text: `Comprobar antes de grabar: ${v.claim}`, group: 'Del guion' }));
  const basic = {
    cabeza: ['Celular en vertical, a la altura de los ojos', 'Luz de frente (una ventana o un aro), nunca detrás', 'Micrófono cerca o lugar sin eco', 'Pantalla limpia: sin notificaciones (modo avión)', 'Deja 1 s de silencio al empezar y al terminar cada toma', 'Graba el guion entero 2 o 3 veces: la skill corta lo que sobra'],
    producto: ['Celular en vertical, con el producto limpio y bien iluminado', 'Una toma por frase del guion (ver la tabla)', 'Cada toma de 3 a 6 s, con un movimiento suave', 'La voz en off, aparte y en un lugar sin eco'],
    animado: ['Graba la voz en un lugar sin eco (o elige voz clonada al editar)', 'Ten a mano las fotos o capturas que pide el guion'],
  }[production] || [];
  basic.forEach((t, i) => items.push({ id: `base-${i}`, text: t, group: 'Para grabar bien' }));
  return items;
}

export function render(main, { params }) {
  const [id, mode] = params;
  // Las indicaciones de grabación viven en la pestaña «Grabación» del contenido; aquí solo queda el teleprompter.
  if (mode !== 'teleprompter') { location.replace(`#/contenido/${id}/grabacion`); return null; }
  const idea = store.get('ideas', id);
  const ver = idea && approvedVersion(id);
  if (!idea || !ver) {
    main.innerHTML = `<div class="card">${emptyState(idea ? 'El guion aún no está aprobado' : 'Contenido no encontrado', 'El teleprompter usa el guion aprobado.', idea ? `<a class="btn btn-primary" href="#/contenido/${id}/guion">Ir al guion</a>` : '<a class="btn" href="#/contenidos">Contenidos</a>', 'camera')}</div>`;
    return null;
  }
  const s = normalizeScript(ver.data);
  const wpm = brandConfig(idea.brandId).strategy?.wpm || 160;
  return teleprompter(main, idea, s, wpm);
}

// ---------- Teleprompter ----------
function teleprompter(main, idea, s, wpm) {
  const blocks = [
    s.hook.narrado && { label: 'Gancho', text: s.hook.narrado },
    ...s.sections.map((x, i) => x.voice && { label: x.beat || `Parte ${i + 1}`, text: x.voice }),
    s.cta.text && { label: 'Cierre', text: s.cta.text },
  ].filter(Boolean);
  const words = blocks.reduce((n, b) => n + wordCount(b.text), 0);
  const pref = (() => { try { return JSON.parse(localStorage.getItem('cs.prompter')) || {}; } catch { return {}; } })();
  const state = { size: pref.size || 44, speed: 1, mirror: !!pref.mirror, playing: false, y: 0, last: 0, raf: 0, lock: null };
  main.innerHTML = `<div class="prompter ${state.mirror ? 'mirror' : ''}" data-p tabindex="0">
    <div class="pr-scroll"><div class="pr-text" style="font-size:${state.size}px">
      <div class="pr-pad"></div>${blocks.map((b) => `<p><span class="pr-label">${esc(b.label)}</span>${esc(b.text)}</p>`).join('')}<div class="pr-pad"></div></div></div>
    <div class="pr-guide"></div>
    <div class="pr-bar">
      <a class="pr-btn" href="#/contenido/${idea.id}/grabacion" title="Salir">${icon('x')}</a>
      <button class="pr-btn" data-restart title="Desde el principio">${icon('refresh')}</button>
      <button class="pr-btn main" data-play title="Empezar o pausar (barra espaciadora)">${icon('camera')}<span>Empezar</span></button>
      <span class="pr-group"><button class="pr-btn" data-slow title="Más lento">−</button><span data-speed>${wpm} p/min</span><button class="pr-btn" data-fast title="Más rápido">+</button></span>
      <span class="pr-group"><button class="pr-btn" data-small title="Letra más pequeña">A−</button><button class="pr-btn" data-big title="Letra más grande">A+</button></span>
      <button class="pr-btn" data-mirror title="Espejo (para pantallas con cristal)">⇋</button>
      <button class="pr-btn" data-full title="Pantalla completa">⤢</button>
    </div></div>`;
  const root = main.querySelector('[data-p]'); const sc = root.querySelector('.pr-scroll'); const tx = root.querySelector('.pr-text');
  const save = () => { try { localStorage.setItem('cs.prompter', JSON.stringify({ size: state.size, mirror: state.mirror })); } catch { /* */ } };
  // Velocidad: palabras por minuto de la marca → píxeles por segundo según lo que ocupa el texto.
  const pxPerSec = () => {
    const pads = [...tx.querySelectorAll('.pr-pad')].reduce((n, p) => n + p.offsetHeight, 0);
    const secs = (words / (wpm * state.speed)) * 60;
    return secs > 0 ? Math.max(5, (tx.scrollHeight - pads) / secs) : 30;
  };
  const tick = (ts) => {
    if (!state.playing) return;
    const dt = state.last ? (ts - state.last) / 1000 : 0; state.last = ts;
    sc.scrollTop += pxPerSec() * dt;
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) { stop(); return; }
    state.raf = requestAnimationFrame(tick);
  };
  const playBtn = root.querySelector('[data-play] span');
  const start = async () => {
    state.playing = true; state.last = 0; playBtn.textContent = 'Pausa'; root.classList.add('playing');
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (!state.playing) { lock?.release?.().catch(() => {}); return; }
      state.lock = lock;
    } catch { /* sin bloqueo de pantalla */ }
    if (state.playing) state.raf = requestAnimationFrame(tick);
  };
  const stop = () => { state.playing = false; cancelAnimationFrame(state.raf); playBtn.textContent = 'Seguir'; root.classList.remove('playing'); state.lock?.release?.().catch(() => {}); state.lock = null; };
  const toggle = () => (state.playing ? stop() : start());
  const speedLbl = root.querySelector('[data-speed]');
  const setSpeed = (k) => { state.speed = Math.min(2, Math.max(0.5, Math.round((state.speed + k) * 10) / 10)); speedLbl.textContent = `${Math.round(wpm * state.speed)} p/min`; };
  const setSize = (k) => { state.size = Math.min(96, Math.max(24, state.size + k)); tx.style.fontSize = `${state.size}px`; save(); };
  root.querySelector('[data-play]').onclick = toggle;
  root.querySelector('[data-restart]').onclick = () => { stop(); sc.scrollTop = 0; playBtn.textContent = 'Empezar'; };
  root.querySelector('[data-slow]').onclick = () => setSpeed(-0.1);
  root.querySelector('[data-fast]').onclick = () => setSpeed(0.1);
  root.querySelector('[data-small]').onclick = () => setSize(-4);
  root.querySelector('[data-big]').onclick = () => setSize(4);
  root.querySelector('[data-mirror]').onclick = () => { state.mirror = !state.mirror; root.classList.toggle('mirror', state.mirror); save(); };
  root.querySelector('[data-full]').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => toast('Este navegador no deja usar pantalla completa.', 'info')));
  sc.addEventListener('click', toggle); // tocar el texto pausa o sigue
  const onKey = (e) => {
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSpeed(0.1); } else if (e.key === 'ArrowDown') { e.preventDefault(); setSpeed(-0.1); }
    else if (e.key === 'Escape' && !document.fullscreenElement) location.hash = `#/contenido/${idea.id}/grabacion`;
  };
  document.addEventListener('keydown', onKey);
  document.body.classList.add('prompter-on');
  root.focus();
  return () => { stop(); document.removeEventListener('keydown', onKey); document.body.classList.remove('prompter-on'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
}

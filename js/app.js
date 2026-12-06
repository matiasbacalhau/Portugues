import { parseHash } from './core/router.js';
import * as store from './core/store.js';
import home from './ui/home.js';
import ajustes from './ui/ajustes.js';
import pruebas from './ui/pruebas.js';
import grupo from './ui/grupo.js';
import fin from './ui/fin.js';
import ficha from './ui/ficha.js';
import mapa from './ui/mapa.js';
import tema from './ui/tema.js';
import escritura from './ui/escritura.js';
import * as lt from './services/languagetool.js';
import { withGrammar } from './services/grammar.js';
import { applyResolved } from './core/inicio.js';
import { activeTagsFor } from './core/progress.js';
import { loadContent } from './core/content.js';
import { seedSrs } from './core/srs.js';
import { applyTheme } from './ui/dom.js';

const views = { home, ajustes, pruebas, grupo, fin, ficha, mapa, tema, escritura };
let contentPromise;
const content = () => (contentPromise ??= loadContent());
const main = document.getElementById('view');

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const { view, params } = parseHash(location.hash);
  const buf = document.createElement('div');
  await (views[view] ?? home)(buf, { store, content, params });
  if (seq !== renderSeq) return;
  main.replaceChildren(...buf.childNodes);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

// El service worker nuevo espera hasta que el usuario toca el aviso; después se recarga una sola vez.
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const banner = document.getElementById('update');
  const reg = await navigator.serviceWorker.register('sw.js');
  const show = worker => {
    banner.hidden = false;
    banner.onclick = () => worker.postMessage('skipWaiting');
  };
  if (reg.waiting && navigator.serviceWorker.controller) show(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) show(worker);
    });
  });
  // En la primera visita el SW toma control sin versión vieja que reemplazar: recargar ahí solo cortaría lo que se está haciendo.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
}

// Cola de LanguageTool: las escrituras sin red se corrigen al arrancar, al volver la conexión y al volver a la app.
// Cada una se resuelve en el grupo abierto (si sigue ahí, pendiente) o en el intento ya registrado; penaliza el mastery
// (salvo cuarentena), suma al log y deja un aviso en el inicio.
let processing = false;
async function processLtQueue() {
  if (processing || !navigator.onLine) return;
  processing = true;
  try {
    if (!((await store.get('ltQueue')) ?? []).length) return;
    const settings = (await store.get('settings')) ?? {};
    const resolved = await lt.processQueue(store, withGrammar(text => lt.check(text), undefined, { token: settings.grammarToken }));
    if (!resolved.length) return;
    const { ltMap, units } = await content();
    const defOf = id => Object.values(units).flatMap(u => u.topics).find(t => t.topic === id);
    // Una sola transacción (lectura incluida): resultados, grupo abierto, avisos y salida de la cola.
    // Si algo falla antes, las escrituras siguen en la cola.
    await store.update(['progress', 'mastery', 'log', 'quarantine', 'notices', 'group', 'ltQueue', 'settings'], v => {
      let state = { progress: v.progress ?? { steps: {} }, mastery: v.mastery ?? { tags: {}, pairs: {} }, log: v.log ?? [], group: v.group ?? null };
      let notices = v.notices ?? [];
      const acceptedWords = [v.settings?.name, ...(v.settings?.customWords ?? [])].filter(Boolean);
      for (const entry of resolved) {
        const activeTags = activeTagsFor(units, state.progress, entry.topic);
        const topicTags = defOf(entry.topic)?.tags ?? [];
        const { notice, ...next } = applyResolved({ state, entry, ltMap, quarantine: v.quarantine ?? [], now: Date.now(), acceptedWords, activeTags, topicTags });
        state = next;
        notices = [...notices.filter(n => n.key !== notice.key), notice];
      }
      return { ...state, notices, ltQueue: lt.withoutResolved(v.ltQueue, resolved) };
    });
    if (['', '#/'].includes(location.hash)) render();
  } catch (e) {
    console.warn('cola de LanguageTool', e);
  } finally {
    processing = false;
  }
}

await store.init();
applyTheme((await store.get('settings'))?.theme);
// Carga inicial de la SRS, una sola vez: el glosario viejo no dejó registro de qué palabras se vieron (spec §5.1).
try {
  const { lexicon, units } = await content();
  await store.update(['srs', 'meta', 'progress'], v => {
    if (v.meta?.srsSeeded) return {};
    return { srs: seedSrs(v.srs ?? {}, { progress: v.progress ?? { steps: {} }, units, lexicon, now: Date.now() }), meta: { ...v.meta, srsSeeded: true } };
  });
} catch (e) {
  console.warn('carga inicial de la SRS', e);
}
window.addEventListener('hashchange', render);
render();
processLtQueue();
window.addEventListener('online', processLtQueue);
// En iOS la PWA vuelve del fondo sin evento online: se reintenta al volver a verse.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') processLtQueue(); });
window.addEventListener('pageshow', e => { if (e.persisted) processLtQueue(); });
store.requestPersist();
registerSW().catch(() => {});

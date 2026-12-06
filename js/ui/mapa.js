// Mapa de temas A1–C1 (spec §5.8): agrupado por nivel; los "próximamente" no son enlaces.
import { h } from './dom.js';
import { topicStatus } from '../core/progress.js';

const LABEL = { nuevo: 'novo', 'en-curso': 'em andamento', dominado: 'dominado', reforzar: 'repetir', proximamente: 'em breve' };

export default async function mapa(el, { store, content }) {
  const C = await content();
  const [progress, mastery] = await Promise.all([store.get('progress'), store.get('mastery')]);
  const units = Object.values(C.units);
  const activeLevels = new Set(['A1', ...units.map(u => u.level).filter(Boolean)]);
  const byLevel = new Map();
  for (const t of C.curriculum.topics.filter(x => activeLevels.has(x.level))) {
    if (!byLevel.has(t.level)) byLevel.set(t.level, []);
    byLevel.get(t.level).push(t);
  }
  const sections = [...byLevel.entries()].flatMap(([level, topics]) => [
    h('h2', {}, level),
    h('div', { class: 'card' }, topics.map(t => {
      const status = topicStatus(t, progress ?? { steps: {} }, mastery ?? { tags: {}, pairs: {} }, C.curriculum, units);
      // La etiqueta visible sale del CSS (::after); aria-label la deja también en el árbol de accesibilidad.
      const props = { class: 'map-topic', 'data-status': status, 'aria-label': `${t.title}, ${LABEL[status]}` };
      return status === 'proximamente'
        ? h('div', props, h('span', {}, t.title))
        : h('a', { ...props, href: `#/tema/${encodeURIComponent(t.id)}` }, h('span', {}, t.title));
    })),
  ]);
  el.append(h('h1', {}, 'Mapa de temas'), ...sections, h('a', { class: 'button secondary', href: '#/' }, 'Início'));
}

// order: se tocan los chunks para armar la frase; tocar uno ya usado lo devuelve. answer = textos en orden.
import { h, rich, inSpanish } from '../ui/dom.js';
import { onceButton, shuffledIndexes } from './common.js';

export function render(ex, el, { submit }) {
  const n = ex.chunks.length;
  let order = shuffledIndexes(n);
  const solved = (ixs) => (ex.answers ?? []).some((ans) => ans.length === ixs.length && ans.every((a, k) => a === ex.chunks[ixs[k]]));
  if (n >= 2 && solved(order)) order = [...order.slice(1), order[0]];
  const chunks = order.map((i) => ex.chunks[i]);
  const picked = [];
  const line = h('div', { class: 'built', lang: 'pt-BR', 'aria-live': 'polite' });
  const pool = h('div', { class: 'pool', lang: 'pt-BR' });
  const btn = onceButton('Verificar', () => submit(picked.map(i => chunks[i])), () => picked.length === chunks.length);
  const toggle = i => {
    const at = picked.indexOf(i);
    if (at >= 0) picked.splice(at, 1); else picked.push(i);
    draw();
  };
  const draw = () => {
    line.replaceChildren(...(picked.length
      ? picked.map(i => h('button', { type: 'button', class: 'chunk', onclick: () => toggle(i) }, chunks[i]))
      : [h('span', { class: 'muted' }, 'Toque nos blocos na ordem certa.')]));
    pool.replaceChildren(...chunks.map((c, i) => h('button', {
      type: 'button', class: picked.includes(i) ? 'chunk used' : 'chunk', 'aria-pressed': String(picked.includes(i)), onclick: () => toggle(i),
    }, c)));
    btn.refresh();
  };
  draw();
  el.append(ex.prompt && h('p', { lang: 'pt-BR' }, rich(ex.prompt)), inSpanish(ex.prompt_es), line, pool, btn);
}

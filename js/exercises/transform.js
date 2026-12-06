// transform: una frase y una instrucción; se escribe la frase completa. answer = string.
import { h, rich } from '../ui/dom.js';
import { answerInput } from '../ui/inputs.js';
import { onceButton, onEnter } from './common.js';

export function render(ex, el, { submit }) {
  const input = answerInput({ label: 'Sua frase' });
  const btn = onceButton('Verificar', () => submit(input.value()), () => input.value().trim() !== '');
  input.addEventListener('input', btn.refresh);
  onEnter(input, () => btn.click());
  el.append(h('p', { class: 'sentence', lang: 'pt-BR' }, rich(ex.source)), h('p', { lang: 'pt-BR' }, rich(ex.instruction)), input, btn);
}

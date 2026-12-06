// Comparación de respuestas: tolera teclado y ortografía solo cuando el tag no es ortográfico.

// Limpia comillas tipográficas, espacios y puntuación final, y compone las tildes (e + ´ → é, forma NFC).
export function clean(s) {
  return s.normalize('NFC').trim().replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'").replace(/[„“”]/g, '"')
    .replace(/[.!?]+$/, '').trim();
}

const lower = (s) => s.toLocaleLowerCase('pt-BR');

// Pliega tildes y ç en minúsculas (á à â ã → a, ç → c…).
const strip = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
function fold(s) {
  return strip(lower(s));
}

// Palabras que sin la tilde son OTRA palabra: ahí la tilde no se tolera nunca (*é* es "es"; *e* es "y").
const CONTRASTIVE = new Set(['é', 'está', 'estás', 'nós', 'à', 'às', 'dá', 'dás', 'dê', 'têm', 'vêm', 'pôr', 'pôde', 'avó', 'avô',
  'sé', 'pé', 'pás', 'nó', 'pôs',
  'país', 'chegará', 'análise', 'mantém', 'mantêm', 'contém', 'contêm', 'obtém', 'obtêm', 'más', 'saía', 'saíamos', 'dúvida', 'início', 'prática', 'público']);
const words = (s) => s.match(/[\p{L}\p{M}]+/gu) ?? [];
const count = (xs, x) => xs.filter((y) => y === x).length;
const badCedilla = (answer, target) => /[çÇ][eéiíêî]/.test(answer) && !/[çÇ][eéiíêî]/.test(target);
const breaksMeaning = (answer, target) => {
  const aw = words(lower(answer));
  const tw = words(lower(target));
  if (aw.length === tw.length) {
    return tw.some((w, i) => (CONTRASTIVE.has(w) || CONTRASTIVE.has(aw[i])) && aw[i] !== w);
  }
  return tw.some((w) => CONTRASTIVE.has(w) && count(aw, w) !== count(tw, w))
    || aw.some((w) => CONTRASTIVE.has(w) && count(aw, w) !== count(tw, w));
};

// Primer rasgo que la respuesta no respetó: ç, luego la tilde que falta o sobra, luego mayúscula.
function notice(answer, target) {
  const ac = [...lower(answer)], tc = [...lower(target)];
  if (tc.length === ac.length) {
    if (tc.some((c, i) => c === 'ç' && ac[i] !== 'ç')) return 'ojo: ç';
    const mark = tc.find((c, i) => c !== strip(c) && c !== 'ç' && ac[i] !== c);
    if (mark) return `ojo: ${mark}`;
    const extra = ac.find((c, i) => c !== strip(c) && c !== tc[i]);
    if (extra) return extra === 'ç' ? 'ojo: sin ç' : 'ojo: sin tilde';
    return 'ojo: mayúscula';
  }
  const a = lower(answer), t = lower(target);
  if (count(tc, 'ç') > count(ac, 'ç')) return 'ojo: ç';
  const mark = tc.find((c) => c !== strip(c) && c !== 'ç' && count(tc, c) > count(ac, c));
  if (mark) return `ojo: ${mark}`;
  const extra = ac.find((c) => c !== strip(c) && count(ac, c) > count(tc, c));
  if (extra) return extra === 'ç' ? 'ojo: sin ç' : 'ojo: sin tilde';
  return a === t ? null : 'ojo: mayúscula';
}

const sameButFirstCase = (a, b) => a.slice(1) === b.slice(1) && lower(a[0]) === lower(b[0]);

export function matchAnswer(answer, accepted, {orthographic}) {
  const a = clean(answer);
  const targets = accepted.map(clean);
  // En modo ortográfico, la mayúscula inicial solo se tolera en frases (inicio de oración).
  const firstCaseOk = (t) => !orthographic || t.includes(' ');
  if (targets.some((t) => t === a || (a && firstCaseOk(t) && sameButFirstCase(a, t)))) return {ok: true, notice: null};
  if (orthographic) return {ok: false, notice: null};
  for (const t of targets) {
    if (fold(a) === fold(t) && !badCedilla(a, t) && !breaksMeaning(a, t)) return {ok: true, notice: notice(a, t)};
  }
  return {ok: false, notice: null};
}

const tokens = (s) => [...s.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({w: m[0], offset: m.index, length: m[0].length}));

const same = (x, y, orthographic) => (x = x.normalize('NFC'), y = y.normalize('NFC'), lower(x) === lower(y)) || (!orthographic && fold(x) === fold(y) && !badCedilla(x, y) && !breaksMeaning(x, y));

// Alinea una frase con la respuesta aceptada más parecida (por subsecuencia común más larga).
function align(answer, accepted, {orthographic}) {
  const a = tokens(answer);
  let best = null;
  for (const target of accepted) {
    const t = tokens(target).map((x) => x.w);
    // L[i][j]: subsecuencia común más larga entre a[i..] y t[j..].
    const L = Array.from({length: a.length + 1}, () => new Array(t.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = t.length - 1; j >= 0; j--) {
        L[i][j] = same(a[i].w, t[j], orthographic) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      }
    }
    if (best && L[0][0] <= best.L[0][0]) continue;
    best = {L, t, target};
  }
  return {a, best};
}

export const closestAnswer = (answer, accepted, opts) => align(answer, accepted, opts).best?.target ?? null;

// Las palabras de una frase que no están en la respuesta aceptada más parecida, como [{offset, length}] sobre `answer`.
// Solo subraya: nunca dice cuál es la forma correcta (regla 3).
export function wrongWords(answer, accepted, {orthographic}) {
  const {a, best} = align(answer, accepted, {orthographic});
  if (a.length < 2 || !best) return [];
  const wrong = [];
  for (let i = 0, j = 0; i < a.length;) {
    if (j < best.t.length && same(a[i].w, best.t[j], orthographic)) { i++; j++; }
    else if (j < best.t.length && best.L[i][j + 1] >= best.L[i + 1][j]) j++;
    else wrong.push({offset: a[i].offset, length: a[i].length}), i++;
  }
  return wrong;
}

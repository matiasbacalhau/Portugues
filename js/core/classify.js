// Nivel 3 de la cascada de corrección: cuando una respuesta escrita no coincide con ninguna aceptada ni con un error
// anotado, decide QUÉ TIPO de error es para elegir la devolución. Nunca dice cuál es la forma correcta (regla 3).
// Tipos: 'spelling' (letra de más o de menos), 'accent' (la tilde cambia la palabra: esta/está), 'content' (el dato o la
// palabra no corresponde: otro nombre, otro lugar), 'grammar-tag' (forma del tema del ejercicio), 'grammar-other'
// (forma de otro tema) y 'unknown': se abstiene cuando no puede decidir, y la app muestra un mensaje neutro.
import { present, PERSONS } from './morph.js';

const lower = (s) => String(s).toLocaleLowerCase('pt-BR').normalize('NFC');
const fold = (s) => lower(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
const tokens = (s) => [...String(s).normalize('NFC').matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({w: m[0], offset: m.index, length: m[0].length}));

const ART = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas']);
const CONTR = new Set(['no', 'na', 'nos', 'nas', 'num', 'numa', 'do', 'da', 'dos', 'das', 'dum', 'duma', 'pelo', 'pela', 'pelos', 'pelas',
  'ao', 'à', 'aos', 'às', 'em', 'de', 'por']);
const PRON = new Set(['eu', 'você', 'ele', 'ela', 'nós', 'vocês', 'eles', 'elas', 'gente']);
const INTERROG = new Set([
  'não', 'nunca', 'nada', 'ninguém', 'nem', 'onde', 'quem', 'quando',
  'qual', 'quais', 'como', 'quanto', 'quanta', 'quantos', 'quantas', 'cadê', 'que', 'quê',
]);
const POSS = new Set([
  'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas',
  'nosso', 'nossa', 'nossos', 'nossas', 'dele', 'dela', 'deles', 'delas',
]);
const DEM = new Set([
  'este', 'esta', 'estes', 'estas', 'isto',
  'esse', 'essa', 'esses', 'essas', 'isso',
  'aquele', 'aquela', 'aqueles', 'aquelas', 'aquilo',
  'neste', 'nesta', 'nestes', 'nestas', 'nisto',
  'nesse', 'nessa', 'nesses', 'nessas', 'nisso',
  'naquele', 'naquela', 'naqueles', 'naquelas', 'naquilo',
  'deste', 'desta', 'destes', 'destas', 'disto',
  'desse', 'dessa', 'desses', 'dessas', 'disso',
  'daquele', 'daquela', 'daqueles', 'daquelas', 'daquilo',
  'àquele', 'àquela', 'àqueles', 'àquelas', 'àquilo',
]);
const PREP = new Set(['para', 'com', 'sem', 'até', 'entre', 'sobre', 'desde', 'durante', 'atrás', 'perto', 'longe', 'dentro', 'fora', 'embaixo']);
const OBJ = new Set(['me', 'te', 'se', 'nos', 'lhe', 'lhes', 'lo', 'la', 'los', 'las']);
const COMP = new Set(['mais', 'menos', 'tão', 'tanto', 'tanta', 'tantos', 'tantas', 'quanto', 'melhor', 'pior', 'maior', 'menor', 'melhores', 'piores', 'maiores', 'menores']);
const CONJ = new Set(['mas', 'porém', 'contudo', 'todavia', 'entanto', 'embora', 'apesar', 'porque', 'portanto', 'então', 'assim', 'enquanto', 'pois', 'logo', 'além']);

const TOPONYMS = new Set([
  'brasil', 'rio', 'bahia', 'paraná', 'ceará', 'pernambuco', 'amazonas', 'minas', 'goiás', 'pará',
  'argentina', 'uruguai', 'paraguai', 'chile', 'peru', 'bolívia', 'colômbia', 'venezuela', 'equador',
  'portugal', 'espanha', 'frança', 'itália', 'alemanha', 'inglaterra', 'méxico', 'cuba',
]);

// Formas irregulares reais (pretérito perfeito, imperfeito, subjuntivo, futuro do subjuntivo) para não sintetizar pretérito regular errado em verbos irregulares.
const IRREG_FORMS = {
  ser: ['fui', 'foi', 'fomos', 'foram', 'era', 'éramos', 'eram', 'seja', 'sejamos', 'sejam', 'fosse', 'fôssemos', 'fossem', 'for', 'formos', 'forem'],
  ir: ['fui', 'foi', 'fomos', 'foram', 'ia', 'íamos', 'iam', 'vá', 'vamos', 'vão', 'fosse', 'fôssemos', 'fossem', 'for', 'formos', 'forem'],
  estar: ['estive', 'esteve', 'estivemos', 'estiveram', 'estava', 'estávamos', 'estavam', 'esteja', 'estejamos', 'estejam', 'estivesse', 'estivéssemos', 'estivessem', 'estiver', 'estivermos', 'estiverem'],
  ter: ['tive', 'teve', 'tivemos', 'tiveram', 'tinha', 'tínhamos', 'tinham', 'tenha', 'tenhamos', 'tenham', 'tivesse', 'tivéssemos', 'tivessem', 'tiver', 'tivermos', 'tiverem'],
  fazer: ['fiz', 'fez', 'fizemos', 'fizeram', 'fazia', 'fazíamos', 'faziam', 'faça', 'façamos', 'façam', 'fizesse', 'fizéssemos', 'fizessem', 'fizer', 'fizermos', 'fizerem'],
  dizer: ['disse', 'dissemos', 'disseram', 'dizia', 'dizíamos', 'diziam', 'diga', 'digamos', 'digam', 'dissesse', 'disséssemos', 'dissessem', 'disser', 'dissermos', 'disserem'],
  poder: ['pude', 'pôde', 'pudemos', 'puderam', 'podia', 'podíamos', 'podiam', 'possa', 'possamos', 'possam', 'pudesse', 'pudéssemos', 'pudessem', 'puder', 'pudermos', 'puderem'],
  querer: ['quis', 'quisemos', 'quiseram', 'queria', 'queríamos', 'queriam', 'queira', 'queiramos', 'queiram', 'quisesse', 'quiséssemos', 'quisessem', 'quiser', 'quisermos', 'quiserem'],
  saber: ['soube', 'soubemos', 'souberam', 'sabia', 'sabíamos', 'sabiam', 'saiba', 'saibamos', 'saibam', 'soubesse', 'soubéssemos', 'soubessem', 'souber', 'soubermos', 'souberem'],
  trazer: ['trouxe', 'trouxemos', 'trouxeram', 'trazia', 'trazíamos', 'traziam', 'traga', 'tragamos', 'tragam', 'trouxesse', 'trouxéssemos', 'trouxessem', 'trouxer', 'trouxermos', 'trouxerem'],
  vir: ['vim', 'veio', 'viemos', 'vieram', 'vinha', 'vínhamos', 'vinham', 'venha', 'venhamos', 'venham', 'viesse', 'viéssemos', 'viessem', 'vier', 'viermos', 'vierem'],
  ver: ['vi', 'viu', 'vimos', 'viram', 'via', 'víamos', 'viam', 'veja', 'vejamos', 'vejam', 'visse', 'víssemos', 'vissem', 'vir', 'virmos', 'virem'],
  dar: ['dei', 'deu', 'demos', 'deram', 'dava', 'dávamos', 'davas', 'dê', 'deem', 'desse', 'déssemos', 'dessem', 'der', 'dermos', 'derem'],
  pôr: ['pus', 'pôs', 'pusemos', 'puseram', 'punha', 'púnhamos', 'punham', 'ponha', 'ponhamos', 'ponham', 'pusesse', 'puséssemos', 'pusessem', 'puser', 'pusermos', 'puserem'],
  haver: ['houve', 'houvemos', 'houveram', 'havia', 'havíamos', 'haviam', 'haja', 'hajamos', 'hajam', 'houvesse', 'houvéssemos', 'houvessem', 'houver', 'houvermos', 'houverem'],
};

// Índice por léxico (se arma una vez): forma conjugada → lema, y los lemas (para no tomar *Brasil* por un nombre propio).
const indexes = new WeakMap();
function indexOf(lexicon) {
  if (!indexes.has(lexicon)) {
    const verbs = new Map();
    for (const [lemma, forms] of Object.entries(IRREG_FORMS)) {
      for (const f of forms) verbs.set(f, lemma);
    }
    for (const v of lexicon.filter((w) => w.pos === 'verb')) {
      const lemma = lower(v.lemma);
      verbs.set(lemma, v.lemma);
      if (lemma.endsWith('r')) {
        verbs.set(`${lemma.slice(0, -1)}ndo`, v.lemma);
        if (!v.irregular && !(lemma in IRREG_FORMS)) {
          const stem = lemma.slice(0, -2);
          const end = lemma.slice(-2);
          const perf = end === 'ar' ? ['ei', 'ou', 'amos', 'aram'] : end === 'er' ? ['i', 'eu', 'emos', 'eram'] : end === 'ir' ? ['i', 'iu', 'imos', 'iram'] : [];
          for (const e of perf) verbs.set(`${stem}${e}`, v.lemma);
        }
      }
      for (const p of PERSONS) for (const f of present(v, p)) verbs.set(lower(f), v.lemma);
    }
    const words = new Set(lexicon.flatMap((w) => [w.lemma, w.plural].filter(Boolean).map(lower)));
    indexes.set(lexicon, {verbs, words});
  }
  return indexes.get(lexicon);
}

// Todas las familias gramaticales de una palabra (p. ej. *nos* es 'det' y 'obj'; *para* puede ser 'verb' y 'prep').
function familiesOf(w, idx) {
  const x = lower(w);
  const fams = [];
  if (idx.verbs.has(x)) fams.push(['ser', 'estar'].includes(idx.verbs.get(x)) ? `verb:${idx.verbs.get(x)}` : 'verb');
  if (ART.has(x) || CONTR.has(x)) fams.push('det');
  if (PRON.has(x)) fams.push('pron');
  if (INTERROG.has(x)) fams.push('interrog');
  if (POSS.has(x)) fams.push('poss');
  if (DEM.has(x)) fams.push('dem');
  if (PREP.has(x)) fams.push('prep');
  if (OBJ.has(x)) fams.push('obj');
  if (COMP.has(x)) fams.push('comp');
  if (CONJ.has(x)) fams.push('conj');
  return fams;
}
const sameGroup = (a, b) => a === b || (a?.startsWith('verb') && b?.startsWith('verb')) || ((a === 'det' || a === 'prep' || a === 'obj') && (b === 'det' || b === 'prep' || b === 'obj'));
const sharesGroup = (fa, fb) => fa.some((a) => fb.some((b) => sameGroup(a, b)));

// Las familias de palabras que evalúa cada tag (A1–C1).
function tagFamilies(tag = '') {
  if (/^a1\.(genero|contr)\./.test(tag)) return ['det'];
  if (tag === 'a1.ser.presente') return ['verb:ser'];
  if (tag === 'a1.estar.presente') return ['verb:estar'];
  if (tag === 'a1.ser.estar') return ['verb:ser', 'verb:estar'];
  if (/^a1\.presente\./.test(tag)) return ['verb', 'verb:ser', 'verb:estar'];
  if (tag === 'a1.pron.sujeito') return ['pron'];
  if (tag === 'a1.interrog') return ['interrog'];
  if (tag === 'a1.possessivos') return ['poss'];
  if (tag === 'a1.demonstrativos') return ['dem'];
  if (tag === 'a1.ir.infinitivo') return ['verb', 'verb:ser', 'verb:estar'];
  if (tag === 'a1.estar.gerundio') return ['verb', 'verb:estar'];
  if (tag === 'a1.preposicoes') return ['det', 'prep'];
  if (tag === 'a1.perfeito.regular') return ['verb'];
  if (tag === 'a1.gostar.de') return ['det', 'prep', 'verb'];
  if (tag === 'a2.por.para') return ['det', 'prep'];
  if (tag === 'a2.pron.objeto' || tag === 'a2.reflexivos') return ['obj'];
  if (tag === 'a2.comparativos') return ['comp'];
  if (/^(a2\.(perfeito\.irregular|imperfeito|perfeito\.imperfeito|imperativo)|b1\.(subj\.(presente|futuro|imperfeito)|infinitivo\.pessoal|passiva|mais\.que\.perfeito)|b2\.(subj\.(adverbial|compostos)|participios\.duplos)|c1\.concordancia)$/.test(tag)) {
    return ['verb', 'verb:ser', 'verb:estar'];
  }
  if (tag === 'b1.discurso.indireto') return ['verb', 'verb:ser', 'verb:estar', 'poss', 'dem'];
  if (tag === 'b1.conectores') return ['conj'];
  if (tag === 'b2.relativos') return ['interrog', 'det', 'prep'];
  if (tag === 'c1.mesoclise') return ['obj', 'verb'];
  return [];
}

// Nombre propio de persona: mayúscula y no es palabra del léxico, familia gramatical ni topónimo.
const isName = (w, idx) => /^\p{Lu}/u.test(w) && !idx.words.has(lower(w)) && !TOPONYMS.has(lower(w)) && !familiesOf(w, idx).length;

// En Brasil el artículo ante nombre de persona es opcional: "O Leo mora…" acepta también "Leo mora…".
// Solo se agrega la variante sin artículo; un artículo del otro género (*A Leo*) sigue siendo error.
export function nameArticleVariants(accepted, lexicon) {
  const idx = indexOf(lexicon);
  const out = [];
  for (const a of accepted) {
    if (typeof a !== 'string') continue;
    // Cada artículo ante nombre se puede omitir por separado ("Mia e a Lea", "A Mia e Lea", "Mia e Lea").
    const spots = [...a.matchAll(/(^|\s)(o|a|O|A) (?=(\p{Lu}[\p{L}\p{M}]*))/gu)].filter((m) => isName(m[3], idx)).slice(0, 3);
    for (let mask = 1; mask < 1 << spots.length; mask++) {
      let v = a;
      for (let k = spots.length - 1; k >= 0; k--) {
        if (!(mask & (1 << k))) continue;
        const m = spots[k];
        v = v.slice(0, m.index) + m[1] + v.slice(m.index + m[0].length);
      }
      v = v.trim();
      if (v) out.push(v.charAt(0).toLocaleUpperCase('pt-BR') + v.slice(1));
    }
  }
  return out;
}

function lev(a, b) {
  const d = Array.from({length: a.length + 1}, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

// Diferencias palabra a palabra (subsecuencia común más larga): pares {a: token de la respuesta | null, t: palabra | null}.
function diff(a, t) {
  const eq = (x, y) => lower(x) === lower(y);
  const L = Array.from({length: a.length + 1}, () => new Array(t.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = t.length - 1; j >= 0; j--) L[i][j] = eq(a[i].w, t[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = [];
  let i = 0, j = 0, extra = [], missing = [];
  const flush = () => {
    for (let k = 0; k < Math.max(extra.length, missing.length); k++) ops.push({a: extra[k] ?? null, t: missing[k] ?? null});
    extra = []; missing = [];
  };
  while (i < a.length || j < t.length) {
    if (i < a.length && j < t.length && eq(a[i].w, t[j])) { flush(); i++; j++; }
    else if (j < t.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) missing.push(t[j++]);
    else extra.push(a[i++]);
  }
  flush();
  return {ops, score: L[0][0]};
}

// Casi la misma palabra: una o dos letras de diferencia según el largo (*Chiile*, *gossto*), pero no *Lea*/*Mia*.
const near = (w, t) => {
  const x = fold(w), y = fold(t);
  return lev(x, y) <= (Math.min(x.length, y.length) >= 5 ? 2 : 1);
};
// Cambia la terminación (*estam* por *estão*, *falan* por *falam*): eso es conjugar, no tipear.
const endingChanged = (w, t) => fold(w).slice(-2) !== fold(t).slice(-2);

function kindOf({a, t}, tag, idx) {
  const w = a?.w ?? null;
  if (w && t && fold(w) === fold(t)) return 'accent';
  const fw = w ? familiesOf(w, idx) : [];
  const ft = t ? familiesOf(t, idx) : [];
  const fams = tagFamilies(tag);
  const inTag = (fs) => fs.some((f) => fams.includes(f));
  // Una palabra inexistente casi igual a la esperada: tipeo, salvo que cambie la terminación de una forma del tema.
  if (w && t && !fw.length && !idx.words.has(lower(w)) && near(w, t)) return inTag(ft) && endingChanged(w, t) ? 'grammar-tag' : 'spelling';
  if ((w && isName(w, idx)) || (t && isName(t, idx))) return 'content';
  // Forma gramatical cambiada, sobrante o faltante (artículo, contracción, verbo, pronombre).
  if ((fw.length || ft.length) && (!w || !t || sharesGroup(fw, ft))) return inTag(fw) || inTag(ft) ? 'grammar-tag' : 'grammar-other';
  return 'content';
}

// Un error de gramática que señaló la revisión con IA (la cita): ¿es del tema del tag o de otro? Sin cita, o con un tag
// sin familias conocidas, se toma como del tema.
export function grammarScope(quote, tag, lexicon = []) {
  const idx = indexOf(lexicon);
  const fams = tagFamilies(tag);
  const found = tokens(quote ?? '').flatMap((x) => familiesOf(x.w, idx));
  if (!found.length || !fams.length) return 'grammar-tag';
  return found.some((f) => fams.includes(f)) ? 'grammar-tag' : 'grammar-other';
}

// accepted: respuestas aceptadas; opts: {tag, reading, lexicon}. Devuelve {type, wrong: [{offset, length}]}.
export function classifyMiss(answer, accepted, {tag, reading = false, lexicon = []} = {}) {
  const idx = indexOf(lexicon);
  const a = tokens(answer);
  const targets = accepted.filter((x) => typeof x === 'string');
  if (!a.length || !targets.length) return {type: 'unknown', wrong: []};
  const best = targets.map((x) => diff(a, tokens(x).map((y) => y.w))).sort((x, y) => y.score - x.score)[0];
  const wrong = best.ops.filter((o) => o.a).map((o) => ({offset: o.a.offset, length: o.a.length}));
  // Demasiado distinta de toda respuesta aceptada: no hay base para afirmar un tipo.
  if (!best.ops.length || best.ops.length > 3) return {type: 'unknown', wrong};
  const kinds = new Set(best.ops.map((o) => kindOf(o, tag, idx)));
  // Un tag sin familias conocidas no puede afirmar "es de otro tema": muestra su propia regla.
  if (!tagFamilies(tag).length && kinds.delete('grammar-other')) kinds.add('grammar-tag');
  // En un hueco (una palabra contra una palabra) lo escrito es justo lo evaluado: otra palabra es error del tema.
  if (!reading && a.length === 1 && best.ops.length === 1 && kinds.delete('content')) kinds.add('grammar-tag');
  const main = ['grammar-tag', 'grammar-other', 'content'].filter((k) => kinds.has(k));
  let type;
  if (!main.length) type = kinds.has('spelling') ? 'spelling' : 'accent';
  else if (main.length === 1) type = main[0];
  else if (kinds.has('content')) type = reading ? 'content' : 'unknown'; // gramática y contenido a la vez
  else type = 'grammar-tag'; // del tema y de otro tema: manda el del tema
  return {type, wrong};
}

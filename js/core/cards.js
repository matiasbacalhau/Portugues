// Tarjetas de vocabulario (spec §4). Puro: el azar entra por `rng` (() => [0,1)).
import { dueLemmas } from './srs.js';
import { tagUnlocked } from './scheduler.js';
import { instancesOf } from './generators/index.js';
import { present } from './morph.js';
import { countItems } from './checks/index.js';
import { itemInfo, containsAnswer } from './runner.js';
import { pickDictation, revealing } from './dictation.js';
import { shuffled } from './random.js';

// 3 traducciones distintas de otras palabras: primero del mismo campo y clase, luego de la misma clase, luego del mismo
// campo, luego cualquiera (así un sustantivo no lleva un verbo de distractor si hay sustantivos de sobra).
function distractors(word, lexicon, rng) {
  const others = lexicon.filter((w) => w.lemma !== word.lemma);
  const seen = new Set([word.es]);
  const out = [];
  const samePos = others.filter((w) => w.pos === word.pos);
  for (const pool of [samePos.filter((w) => w.field === word.field), samePos, others.filter((w) => w.field === word.field), others]) {
    for (const w of shuffled(pool, rng)) {
      if (out.length === 3) return out;
      if (!seen.has(w.es)) { seen.add(w.es); out.push(w.es); }
    }
  }
  return out;
}

// Ejercicio de tarjeta: nivel 1 elige la traducción entre 4; nivel 2 no tiene opciones (se escribe).
export function makeCard(word, {rung, mode, lexicon, rng}) {
  const ex = {
    id: `card:${word.lemma}:${rung}:${mode}`, type: 'card', rung, mode, lemma: word.lemma, word,
    review: true, vocab: {lemma: word.lemma, rung, mode},
  };
  if (rung === 1) {
    ex.options = shuffled([{text: word.es, correct: true}, ...distractors(word, lexicon, rng).map((text) => ({text}))], rng);
  }
  return ex;
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

// Hueco de nivel 3: un gap generado de siempre (cuenta para el mastery de su tag) que además repasa la palabra.
const asLevel3 = (ex, lemma) => ({...ex, id: `card3:${ex.id}`, review: true, vocab: {lemma, rung: 3, mode: 'read'}});

// Sustantivo: una plantilla de artículos con lugar para el lema; si ninguna sirve, la genérica (`card_only`).
// Países sin artículo (`article: null`, p. ej. Portugal/Cuba): tarjeta escrita de nivel 2 contabilizada en nivel 3.
function nounGap(word, templates, lexicon, usable, rng) {
  if (word.article === null) {
    return {...makeCard(word, {rung: 2, mode: 'read', lexicon, rng}), id: `card3:noun:${word.lemma}`, vocab: {lemma: word.lemma, rung: 3, mode: 'read'}};
  }
  const from = (tpls) => tpls.flatMap((t) => instancesOf(t, [word])).filter((e) => usable(e.tag));
  const articles = templates.filter((t) => !t.kind);
  const regular = from(articles.filter((t) => !t.card_only));
  const pool = regular.length ? regular : from(articles.filter((t) => t.card_only));
  return pool.length ? asLevel3(pick(pool, rng), word.lemma) : null;
}

// Un sujeto por forma del presente de Brasil (*você* va con la forma de *ele*; *vocês*, con la de *eles*).
const SUBJECTS = {eu: 'Eu', ele: 'Você', nos: 'Nós', eles: 'Vocês'};
const PERSONS = Object.keys(SUBJECTS);

// Verbo: forma conjugada en contexto (spec §4). Un verbo con `tag` en el léxico (*ser*, *estar*) cuenta para ese tag;
// en los demás, la persona con forma irregular cuenta para a1.presente.irregular.
function verbGap(word, usable, rng) {
  const tagOf = (p) => word.tag ?? (word.irregular?.[p] !== undefined ? 'a1.presente.irregular' : 'a1.presente.regular');
  const allowed = word.impersonal ? ['ele'] : PERSONS;
  const persons = allowed.filter((p) => usable(tagOf(p)));
  if (!persons.length) return null;
  const person = pick(persons, rng);
  return asLevel3({
    id: `verb:${word.lemma}`, type: 'gap', tag: tagOf(person), context: 'Conjugue o verbo entre parênteses.', context_es: 'Conjugá el verbo entre paréntesis.',
    text: word.impersonal ? `Hoje ___ (${word.lemma}) …` : `${SUBJECTS[person]} ___ (${word.lemma}) …`,
    answers: present(word, person), dims: {person}, verb: word.lemma, generated: true,
  }, word.lemma);
}

// ¿Algún ítem de `exercises` evalúa el artículo o la forma de `word`? (regla 1) Un verbo, también por sus formas conjugadas.
export function evaluatedBy(exercises) {
  const nouns = new Set();
  const answers = [];
  for (const ex of exercises) {
    for (const x of [ex, ...(ex.gaps ?? [])]) if (x.noun) nouns.add(x.noun);
    for (let n = 0; n < countItems(ex); n++) answers.push(...(itemInfo(ex, `${ex.id}#${n}`).answers ?? []));
  }
  const forms = (word) => (word.pos === 'verb' ? [word.lemma, ...PERSONS.flatMap((p) => present(word, p))] : [word.lemma]);
  return (word) => nouns.has(word.lemma)
    || forms(word).some((f) => answers.some((a) => typeof a === 'string' && containsAnswer(a, f)));
}

// Tarjetas para un grupo (spec §5.2): las vencidas, la más atrasada primero, hasta `max`.
// - Nivel 1–2: `card`. Nivel 3: hueco generado con `vocab`; un verbo sin el presente desbloqueado sigue en nivel 2.
// - Ningún sustantivo si el tema esconde el artículo; ningún lema que evalúe otro ítem del grupo; ningún nivel 3
//   con tag bloqueado o del tema del grupo.
// - Ninguna palabra de `glossary` (el glosario del grupo ya la muestra; regla 1): vuelve en el grupo siguiente.
// - Escuchando solo con `audio` y la escucha habilitada en ese nivel, alternando al azar con leyendo. Nivel 3
//   escuchando es un dictado de `pool` con la palabra (sin ninguno que sirva, sale leyendo); ninguna tarjeta
//   posterior repasa otra palabra de esa frase (regla 1).
export function pickCards(srs, {now, rng, lexicon, templates, topic, groupExercises = [], glossary = [], mastery, curriculum, audio, pool = [], max = 3}) {
  const hidesArticle = (topic.hides ?? []).includes('article');
  const evaluated = evaluatedBy(groupExercises);
  const usable = (tag) => !topic.tags.includes(tag) && tagUnlocked(tag, mastery, curriculum);
  const shown = new Set(glossary);
  const out = [];
  for (const lemma of dueLemmas(srs, now)) {
    if (out.length >= max) break;
    if (shown.has(lemma)) continue;
    const word = lexicon.find((w) => w.lemma === lemma);
    if (!word || (word.pos === 'noun' && hidesArticle) || evaluated(word)) continue;
    if (out.some((c) => c.type === 'dictation' && c.lemmas.includes(lemma))) continue;
    const entry = srs[lemma];
    let rung = entry.rung;
    if (rung === 3 && word.pos === 'verb' && !tagUnlocked(word.tag ?? 'a1.presente.regular', mastery, curriculum)) rung = 2;
    let ex = null;
    if (rung === 3 && audio && entry.listenUnlocked?.[3] && rng() < 0.5) {
      const reveals = revealing([...groupExercises, ...out]);
      const d = pickDictation(pool, srs, {rng, exclude: (e) => !e.lemmas.includes(lemma) || reveals(e) || e.lemmas.some((l) => shown.has(l))});
      if (d) ex = {...d, vocab: {lemma, rung: 3, mode: 'listen'}};
    }
    if (!ex && rung === 3) ex = word.pos === 'verb' ? verbGap(word, usable, rng) : nounGap(word, templates, lexicon, usable, rng);
    else if (!ex) {
      const mode = audio && entry.listenUnlocked?.[rung] && rng() < 0.5 ? 'listen' : 'read';
      ex = makeCard(word, {rung, mode, lexicon, rng});
    }
    if (ex) out.push(ex);
  }
  return out;
}

// Un ejercicio con audio sin audio (spec §6.3): la tarjeta de escucha pasa a su variante de lectura; el dictado (suelto o
// de nivel 3) y la situación de escucha (ya vista: con texto contaría como una situación más) se saltean: null. Sin
// audio, el mismo ejercicio.
export function withoutAudio(ex, {lexicon, rng}) {
  if (ex.type === 'card' && ex.mode === 'listen') return makeCard(ex.word, {rung: ex.rung, mode: 'read', lexicon, rng});
  if (ex.type === 'dictation' || ex.type === 'pares' || (ex.type === 'situation' && ex.listen)) return null;
  return ex;
}

// Después de responder una tarjeta (reglas 2 y 3): imagen y "a chave · llave" (con 🔊 de `pt`) solo si acertó. Tras
// un error, nada: en el nivel 1 la imagen es el significado; en el nivel 2, la palabra es la respuesta.
export function cardReveal(ex, results) {
  if (!results.length || !results.every((r) => r.ok)) return {picture: false, pt: null, label: null};
  const {word} = ex;
  const pt = word.article ? `${word.article} ${word.lemma}` : word.lemma;
  return {picture: true, pt, label: `${pt} · ${word.es}`};
}

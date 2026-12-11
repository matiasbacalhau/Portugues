// Lista todo el portugués que entra a la app, para que lt_check.py lo pase por LanguageTool.
// Uso: node tools/portuguese_texts.mjs  →  JSON [{where, text, ignore?}]
// Los textos de varias oraciones (reading.text, model) llevan multi: true y se chequean de a uno.
// No se chequean: distractores de choice, la frase con el error de spot-error, ni las
// cursivas/tablas de la ficha (son fragmentos; el resto de la ficha es castellano).
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { instancesOf } from '../js/core/generators/index.js';

const fill = (text, answer) => text.replace('___', answer);

function exerciseTexts(ex) {
  const out = [];
  const add = (field, text, multi) => out.push({where: `${ex.id}: ${field}`, text, ...(multi && {multi: true})});
  // Consignas y contextos en portugués (los que tienen su versión `_es`).
  if (ex.prompt_es) add('prompt', ex.prompt);
  if (ex.context_es) add('context', ex.context);
  if (ex.scene?.context_es) add('scene.context', ex.scene.context);
  switch (ex.type) {
    case 'gap':
      ex.answers.forEach((a, n) => add(n ? `text[${n}]` : 'text', fill(ex.text, a)));
      break;
    case 'situation': {
      let i = 0;
      ex.bubbles.forEach((b, n) => {
        const start = i;
        const text = b.text.replace(/___/g, () => ex.gaps[i++]?.answers[0] ?? '___');
        add(`bubbles[${n}]`, text);
        for (let k = start; k < i; k++) {
          const alts = ex.gaps[k]?.answers ?? [];
          for (let m = 1; m < alts.length; m++) {
            let j = start;
            const altText = b.text.replace(/___/g, () => {
              const v = j === k ? alts[m] : ex.gaps[j]?.answers[0];
              j++;
              return v ?? '___';
            });
            add(`bubbles[${n}][${k - start}:${m}]`, altText);
          }
        }
      });
      break;
    }
    case 'transform':
      if (ex.instruction) add('instruction', ex.instruction);
      ex.answers.forEach((a, n) => add(`answers[${n}]`, a));
      break;
    case 'translate':
      ex.answers.forEach((a, n) => add(`answers[${n}]`, a));
      break;
    case 'order': {
      // Los chunks van en mayúscula de mitad de frase: la oración se chequea con la primera letra en mayúscula.
      const sentence = (a) => { const t = a.join(' '); return t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1); };
      ex.answers.forEach((a, n) => add(`answers[${n}]`, sentence(a)));
      break;
    }
    case 'choice':
      ex.options.forEach((o, n) => { if (o.correct) add(`options[${n}]`, o.text); });
      break;
    case 'spot-error':
      ex.corrections.forEach((c, n) => {
        const tokens = ex.tokens.slice();
        tokens[ex.wrong] = c;
        add(n ? `corrected[${n}]` : 'corrected', tokens.join(' '));
      });
      break;
    case 'dictation':
      add('text', ex.text);
      break;
    case 'reading':
      add('text', ex.text, true);
      // Las preguntas se escriben en portugués (prompt, respuestas escritas y opciones); si una
      // va en castellano, el ejercicio lleva lt_ignore.
      ex.questions.forEach((q, i) => {
        add(`questions[${i}].prompt`, q.prompt);
        (q.answers ?? []).forEach((a, n) => { if (typeof a === 'string') add(`questions[${i}].answers[${n}]`, a); });
        (q.options ?? []).forEach((o, n) => { if (o.correct) add(`questions[${i}].options[${n}]`, o.text); });
      });
      break;
    case 'detective':
      ex.sentences.forEach((s, n) => add(`sentences[${n}]`, s.pt));
      ex.apply.forEach((a, i) => a.answers.forEach((ans, n) =>
        add(`apply[${i}].answers[${n}]`, a.text.includes('___') ? fill(a.text, ans) : ans)));
      break;
    case 'pares':
      ex.pair.forEach((p, n) => add(`pair[${n}]`, ex.frame ? fill(ex.frame, p.pt) : p.pt));
      break;
    case 'writing-guided':
    case 'writing-free':
      add('model', ex.model, true);
      break;
    case 'cancao': {
      let i = 0;
      (ex.lines ?? []).forEach((line, n) => {
        const start = i;
        const text = line.replace(/___/g, () => ex.gaps[i++]?.answers[0] ?? '___');
        add(`lines[${n}]`, text);
        for (let k = start; k < i; k++) {
          const alts = ex.gaps[k]?.answers ?? [];
          for (let m = 1; m < alts.length; m++) {
            let j = start;
            const altText = line.replace(/___/g, () => {
              const v = j === k ? alts[m] : ex.gaps[j]?.answers[0];
              j++;
              return v ?? '___';
            });
            add(`lines[${n}][${k - start}:${m}]`, altText);
          }
        }
      });
      break;
    }
  }
  if (ex.lt_ignore) out.forEach(o => { o.ignore = ex.lt_ignore; });
  return out;
}

export function portugueseTexts({curriculum, lexicon, templates, units}) {
  const out = [];
  for (const [tag, t] of Object.entries(curriculum.tags ?? {}))
    (t.examples ?? []).forEach((e, n) => out.push({where: `curriculum ${tag}: examples[${n}]`, text: e.pt}));
  for (const tpl of templates) {
    if (tpl.context_es) out.push({where: `${tpl.id}: context`, text: tpl.context});
    for (const ex of instancesOf(tpl, lexicon)) out.push({where: `${ex.id}: text`, text: fill(ex.text, ex.answers[0])});
  }
  for (const u of units)
    for (const topic of u.topics)
      for (const [i, step] of (topic.steps ?? []).entries()) {
        if (step.scene?.context_es) out.push({where: `${topic.topic} step ${i + 1}: scene`, text: step.scene.context});
        for (const ex of step.exercises ?? []) out.push(...exerciseTexts(ex));
      }
  return out;
}

function main() {
  const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const read = f => JSON.parse(readFileSync(join(data, f), 'utf8'));
  const units = [];
  for (const level of readdirSync(join(data, 'levels')))
    for (const f of readdirSync(join(data, 'levels', level)).sort()) units.push(read(`levels/${level}/${f}`));
  const texts = portugueseTexts({curriculum: read('curriculum.json'), lexicon: read('lexicon.json'),
    templates: read('templates.json'), units});
  process.stdout.write(JSON.stringify(texts));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

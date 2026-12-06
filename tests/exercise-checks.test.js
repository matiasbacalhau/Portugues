import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkExercise, countItems } from '../js/core/checks/index.js';
import { EVALUATED_OK } from '../js/core/checks/common.js';
import { instances } from '../js/core/generators/artigo.js';

const RULE = 'Regla del tag.';
const RULE_DE = 'Regra do tag.';
const ctx = {
  lexicon: JSON.parse(readFileSync(new URL('../data/lexicon.json', import.meta.url))),
  curriculum: {tags: {
    t: {rule: RULE, rule_pt: RULE_DE, orthographic: false},
    o: {rule: RULE, rule_pt: RULE_DE, orthographic: true},
    'a1.contr.em': {rule: 'Regla contracción.', rule_pt: 'Regra da contração.', orthographic: false},
    'a1.estar.presente': {rule: 'Regla estar.', rule_pt: 'Regra do estar.', orthographic: false},
    'a1.pron.sujeito': {rule: 'Regla pronombres.', rule_pt: 'Regra dos pronomes.', orthographic: false},
  }},
};
const run = (ex, answer) => checkExercise(ex, answer, ctx);
// ¿`text` contiene `answer` como palabra(s) entera(s)? Las respuestas del portugués son cortas (*na*, *é*): un
// substring daría falsos positivos (*na* dentro de *una*).
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, answer) => new RegExp(`(^|[^\\p{L}])${esc(answer)}([^\\p{L}]|$)`, 'iu').test(text ?? '');
const noLeak = (rs, accepted) => rs.forEach((r) => accepted.forEach((a) => {
  assert.ok(!hasWord(r.rule, a), `${r.key} filtra ${a}`);
  if (!r.ok) {
    assert.ok(r.rule_pt, `${r.key} debe tener rule_pt`);
    assert.ok(!hasWord(r.rule_pt, a), `${r.key} filtra ${a} en rule_pt`);
  }
}));

test('choice: índice correcto e incorrecto con regla propia', async () => {
  const ex = {id: 'c', type: 'choice', tag: 't', prompt: '?', options: [{text: 'a', correct: true}, {text: 'b', rule: 'Mirá el género.'}, {text: 'c'}]};
  const [ok] = await run(ex, 0);
  assert.deepEqual([ok.key, ok.ok, ok.rule, ok.review], ['c', true, null, false]);
  assert.equal((await run(ex, 1))[0].rule, 'Mirá el género.');
  assert.equal((await run(ex, 2))[0].rule, RULE);
});

test('gap: ok, error anotado, error sin anotar, aviso', async () => {
  const ex = {id: 'g', type: 'gap', tag: 't', text: '___', answers: ['der'], errors: [{answer: 'die', rule: 'No es femenino.'}]};
  assert.equal((await run(ex, 'der'))[0].ok, true);
  assert.equal((await run(ex, 'die'))[0].rule, 'No es femenino.');
  const bad = await run(ex, 'xyz');
  assert.equal(bad[0].rule, RULE);
  noLeak(bad, ex.answers);
  const orth = await run({...ex, tag: 'o', answers: ['recepção'], errors: []}, 'recepcao');
  assert.equal(orth[0].ok, false);
  const lax = await run({...ex, answers: ['recepção']}, 'recepcao');
  assert.deepEqual([lax[0].ok, lax[0].notice], [true, 'ojo: ç']);
});

test('gap generado: usa diagnose y completa prereq', async () => {
  const tpl = {id: 'tpl', tag_prefix: 'a1.contr', prep: 'em', det: 'def', context: 'x', text: 'O celular estava ___ {noun}.', slot: {pos: 'noun', fields: ['casa']}};
  const lex = [{lemma: 'mesa', article: 'a', pos: 'noun', field: 'casa', plural: 'mesas'}];
  const [g] = instances(tpl, lex);
  assert.equal(g.tag, 'a1.contr.em');
  const [r] = await run(g, 'em a');
  assert.match(r.rule, /se contrae/);
  assert.ok(!/\bna\b/.test(r.rule));
  const [r2] = await run(g, 'no');
  assert.equal(r2.prereq, 'a1.genero.fem');
  assert.equal((await run(g, 'na'))[0].ok, true);
});

test('situation con 2 gaps: dos Result con key ex#0 y ex#1', async () => {
  const ex = {id: 'ex', type: 'situation', scene: {title: 't', context: 'c'}, bubbles: [],
    gaps: [{tag: 't', answers: ['der']}, {tag: 't', answers: ['die']}]};
  const rs = await run(ex, ['der', 'das']);
  assert.deepEqual(rs.map((r) => [r.key, r.ok]), [['ex#0', true], ['ex#1', false]]);
  noLeak(rs, ['der', 'die']);
});

test('transform y translate comparan con matchAnswer', async () => {
  const tr = {id: 'tf', type: 'transform', tag: 't', source: 's', instruction: 'i', answers: ['Eu tenho um cachorro']};
  assert.equal((await run(tr, 'eu tenho um cachorro.'))[0].ok, true);
  const tl = {id: 'tl', type: 'translate', tag: 't', from: 'es', source: 's', answers: ['Eu preciso de uma colher']};
  assert.equal((await run(tl, 'Eu preciso de uma colhér'.replace('é', 'e')))[0].ok, true);
  assert.equal((await run(tl, 'Eu preciso de uma mesa'))[0].ok, false);
});

test('transform y translate: una frase mal escrita lleva las palabras que difieren, sin la forma correcta', async () => {
  const tl = {id: 'tl', type: 'translate', tag: 't', from: 'es', source: 's', answers: ['A senhora está no quarto 3.', 'A senhora fica no quarto 3.']};
  const [r] = await run(tl, 'A senhora estão na quarto 3.');
  assert.deepEqual(r.wrong, [{offset: 10, length: 5}, {offset: 16, length: 2}]);
  assert.equal(r.rule, RULE);
  assert.equal(r.given, 'A senhora estão na quarto 3.');
  assert.equal((await run(tl, 'A senhora está no quarto 3.'))[0].wrong, undefined);
  assert.equal((await run(tl, 'A senhora está no quarto 3.'))[0].given, undefined);
});

test('frase con lo evaluado bien y el error en otra palabra: no culpa al tema', async () => {
  const tl = {id: 'tl', type: 'translate', tag: 'a1.estar.presente', from: 'es', source: 's', answers: ['Nós estamos na cozinha.', 'Na cozinha estamos nós.']};
  const [r] = await run(tl, 'Nós estamos no cozinha.');
  assert.equal(r.ok, false);
  assert.equal(r.rule, EVALUATED_OK);
  assert.equal(r.wrong.length, 1);
  // Si la forma de estar también difiere, la regla es la del tema.
  assert.equal((await run(tl, 'Nós está no cozinha.'))[0].rule, 'Regla estar.');
  // Falta el pronombre: lo evaluado (pronombres) no está bien, aunque lo subrayado no lo muestre.
  const pr = {...tl, tag: 'a1.pron.sujeito'};
  assert.equal((await run(pr, 'Estamos na cozinha.'))[0].rule, 'Regla pronombres.');
  assert.equal((await run(pr, 'Nós estamos no cozinha.'))[0].rule, EVALUATED_OK);
  // Un tag sin palabras clave conocidas siempre muestra su regla.
  assert.equal((await run({...tl, tag: 't'}, 'Nós estamos no cozinha.'))[0].rule, RULE);
  // Un error anotado gana.
  assert.equal((await run({...tl, errors: [{answer: 'Nós estamos no cozinha.', rule: 'Anotada.'}]}, 'Nós estamos no cozinha.'))[0].rule, 'Anotada.');
});

test('order: acepta cualquier orden válido, compara por texto', async () => {
  const ex = {id: 'o', type: 'order', tag: 't', chunks: ['Die', 'Katze', 'sieht', 'die', 'Maus'],
    answers: [['Die', 'Katze', 'sieht', 'die', 'Maus']]};
  assert.equal((await run(ex, ['Die', 'Katze', 'sieht', 'die', 'Maus']))[0].ok, true);
  const bad = (await run(ex, ['Die', 'Maus', 'sieht', 'die', 'Katze']))[0];
  assert.equal(bad.ok, false);
  assert.equal(bad.rule, RULE);
  assert.equal(bad.rule_pt, RULE_DE);
  const two = {...ex, answers: [ex.answers[0], ['Die', 'Maus', 'sieht', 'die', 'Katze']]};
  assert.equal((await run(two, ['Die', 'Maus', 'sieht', 'die', 'Katze']))[0].ok, true);
});

test('order: la mayúscula de la primera letra se pliega; la del resto de la frase no', async () => {
  const ex = {id: 'o', type: 'order', tag: 't', chunks: ['im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe'],
    answers: [['im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe'], ['der', 'Toaster', 'und', 'die', 'Lampe', 'sind', 'im Karton']]};
  // Un chunk escrito en minúscula puede abrir la frase.
  assert.equal((await run(ex, ['im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe']))[0].ok, true);
  assert.equal((await run(ex, ['der', 'Toaster', 'und', 'die', 'Lampe', 'sind', 'im Karton']))[0].ok, true);
  // Se pliega de los dos lados: una respuesta aceptada escrita con mayúscula inicial coincide con el chunk en minúscula.
  const cap = {...ex, answers: [['Im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe']]};
  assert.equal((await run(cap, ['im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe']))[0].ok, true);
  // En medio de la frase la mayúscula sigue contando.
  const mid = {...ex, chunks: ['Im Karton', 'sind', 'der', 'Toaster', 'und', 'die', 'Lampe']};
  assert.equal((await run(mid, ['der', 'Toaster', 'und', 'die', 'Lampe', 'sind', 'Im Karton']))[0].ok, false);
  assert.equal((await run(ex, ['im Karton', 'sind', 'der', 'toaster', 'und', 'die', 'Lampe']))[0].ok, false);
});

test('chunks repetidos', async () => {
  const ex = {id: 'o', type: 'order', tag: 't', chunks: ['Die', 'Katze', 'sieht', 'die', 'Maus'],
    answers: [['Die', 'Katze', 'sieht', 'die', 'Maus']]};
  // Orden por índice con los dos chunks "die" intercambiados en la bandeja: el texto resultante es el aceptado.
  const swapped = [3, 1, 2, 0, 4].map((i) => ex.chunks[i]);
  assert.deepEqual(swapped, ['die', 'Katze', 'sieht', 'Die', 'Maus']);
  assert.equal((await run(ex, ['Die', 'Katze', 'sieht', 'die', 'Maus']))[0].ok, true);
  // Chunks idénticos intercambiados por índice: mismo texto, ok.
  const twin = {...ex, chunks: ['die', 'Katze', 'sieht', 'die', 'Maus'], answers: [['die', 'Katze', 'sieht', 'die', 'Maus']]};
  const twinSwapped = [3, 1, 2, 0, 4].map((i) => twin.chunks[i]);
  assert.equal((await run(twin, twinSwapped))[0].ok, true);
  // Negativos: orden equivocado y mayúsculas intercambiadas (se evalúa el orden, no se pliega).
  assert.equal((await run(ex, ['Die', 'Maus', 'sieht', 'die', 'Katze']))[0].ok, false);
  assert.equal((await run(twin, ['Maus', 'sieht', 'die', 'Katze', 'die']))[0].ok, false);
});

test('spot-error: palabra correcta tocada, corrección mal escrita, ok', async () => {
  const ex = {id: 's', type: 'spot-error', tag: 't', tokens: ['Ich', 'habe', 'ein', 'Hund'], wrong: 2, corrections: ['einen'], rule: 'Akkusativ.'};
  const touched = await run(ex, {index: 1, text: 'x'});
  assert.equal(touched[0].ok, false);
  // Tocar una palabra correcta muestra la regla del ítem (la pista que hace falta), no el título del tema.
  assert.equal(touched[0].rule, 'Esa palabra está bien. Akkusativ.');
  assert.equal(touched[0].rule_pt, `Esta palavra está certa. ${RULE_DE}`);
  assert.equal((await run({...ex, rule: undefined}, {index: 1, text: 'x'}))[0].rule, 'Esa palabra está bien. ' + RULE);
  assert.equal((await run({...ex, rule: undefined}, {index: 1, text: 'x'}))[0].rule_pt, `Esta palavra está certa. ${RULE_DE}`);
  const wrongCorr = await run(ex, {index: 2, text: 'eine'});
  assert.equal(wrongCorr[0].ok, false);
  assert.equal(wrongCorr[0].given, 'eine');
  assert.equal(touched[0].given, 'habe');
  assert.equal(wrongCorr[0].rule_pt, RULE_DE);
  noLeak(wrongCorr, ex.corrections);
  assert.equal((await run(ex, {index: 2, text: 'einen'}))[0].ok, true);
});

test('reading: opciones y escritas, una Result por pregunta', async () => {
  const ex = {id: 'r', type: 'reading', title: 't', text: 'x', questions: [
    {tag: 't', prompt: '?', options: [{text: 'a'}, {text: 'b', correct: true}]},
    {tag: 't', prompt: '?', answers: ['recepção']}]};
  const rs = await run(ex, [0, 'recepcao']);
  assert.deepEqual(rs.map((r) => [r.key, r.ok]), [['r#0', false], ['r#1', true]]);
});

test('detective: regla incorrecta lleva showFicha; apply se evalúa', async () => {
  const ex = {id: 'd', type: 'detective', tag: 't', sentences: [], rules: [{text: 'a'}, {text: 'b', correct: true}],
    apply: [{text: '___', answers: ['einen']}, {text: '___', answers: ['eine']}]};
  const rs = await run(ex, {rule: 0, apply: ['einen', 'x']});
  assert.deepEqual(rs.map((r) => r.key), ['d#0', 'd#1', 'd#2']);
  assert.deepEqual(rs.map((r) => r.ok), [false, true, false]);
  assert.equal(rs[0].showFicha, true);
  assert.equal(rs[0].rule_pt, RULE_DE);
  assert.equal(rs[2].rule_pt, RULE_DE);
  noLeak(rs, ['einen', 'eine']);
  const good = await run(ex, {rule: 1, apply: ['einen', 'eine']});
  assert.ok(good.every((r) => r.ok && !r.showFicha));
});

test('countItems coincide con count_items de Python (fixture compartido)', () => {
  const cases = JSON.parse(readFileSync(new URL('./fixtures/count-items.json', import.meta.url)));
  for (const c of cases) assert.equal(countItems(c.exercise), c.items, c.exercise.type);
});

test('multi-ítem siempre usa id#n, aun con un ítem; los de un ítem usan id', async () => {
  const sit = {id: 's1', type: 'situation', scene: {}, bubbles: [], gaps: [{tag: 't', answers: ['der']}]};
  assert.deepEqual((await run(sit, ['der'])).map((r) => r.key), ['s1#0']);
  const rd = {id: 'r1', type: 'reading', title: 't', text: 'x', questions: [{tag: 't', prompt: '?', answers: ['der']}]};
  assert.deepEqual((await run(rd, ['der'])).map((r) => r.key), ['r1#0']);
  const gp = {id: 'g1', type: 'gap', tag: 't', text: '___', answers: ['der']};
  assert.deepEqual((await run(gp, 'der')).map((r) => r.key), ['g1']);
});

const tpl = {id: 'tpl', tag_prefix: 'a1.contr', prep: 'em', det: 'def', context: 'x', text: 'O celular estava ___ {noun}.', slot: {pos: 'noun', fields: ['casa']}};
const generated = instances(tpl, [{lemma: 'mesa', article: 'a', pos: 'noun', field: 'casa', plural: 'mesas'}])[0];
const SWEEP = [
  [{id: 'c', type: 'choice', tag: 't', prompt: '?', options: [{text: 'der', correct: true}, {text: 'die'}]}, 1, ['der']],
  [{id: 'g', type: 'gap', tag: 't', text: '___', answers: ['der'], errors: [{answer: 'die', rule: 'No es femenino.'}]}, 'die', ['der']],
  [{id: 'g2', type: 'gap', tag: 't', text: '___', answers: ['der']}, 'xyz', ['der']],
  [generated, 'no', ['na']],
  [generated, 'em a', ['na']],
  [generated, 'a', ['na']],
  [{id: 's', type: 'situation', scene: {}, bubbles: [], gaps: [{tag: 't', answers: ['der']}, {tag: 't', answers: ['die']}]}, ['x', 'y'], ['der', 'die']],
  [{id: 'tf', type: 'transform', tag: 't', source: 's', instruction: 'i', answers: ['Ich habe einen Hund']}, 'x', ['Ich habe einen Hund']],
  [{id: 'tl', type: 'translate', tag: 't', from: 'es', source: 's', answers: ['Ich brauche einen Löffel']}, 'x', ['Ich brauche einen Löffel']],
  [{id: 'o', type: 'order', tag: 't', chunks: ['Die', 'Katze'], answers: [['Die', 'Katze']]}, ['Katze', 'Die'], ['Die Katze']],
  [{id: 'se', type: 'spot-error', tag: 't', tokens: ['a', 'b'], wrong: 1, corrections: ['einen'], rule: 'Akkusativ.'}, {index: 1, text: 'x'}, ['einen']],
  [{id: 'se2', type: 'spot-error', tag: 't', tokens: ['a', 'b'], wrong: 1, corrections: ['einen'], rule: 'Akkusativ.'}, {index: 0, text: 'x'}, ['einen']],
  [{id: 'r', type: 'reading', title: 't', text: 'x', questions: [{tag: 't', prompt: '?', options: [{text: 'a', correct: true}, {text: 'b'}]}, {tag: 't', prompt: '?', answers: ['Löffel']}]}, [1, 'x'], ['Löffel']],
  [{id: 'd', type: 'detective', tag: 't', sentences: [], rules: [{text: 'a'}, {text: 'b', correct: true}], apply: [{text: '___', answers: ['einen']}]}, {rule: 0, apply: ['x']}, ['einen']],
];

test('ninguna regla contiene una respuesta aceptada (todos los tipos)', async () => {
  for (const [ex, wrong, accepted] of SWEEP) {
    const rs = await run(ex, wrong);
    assert.ok(rs.some((r) => !r.ok), `${ex.id}: la respuesta mala debe fallar`);
    for (const r of rs) {
      if (!r.ok) {
        assert.ok(r.rule_pt, `${ex.id}/${r.key} debe tener rule_pt`);
        assert.equal(typeof r.rule_pt, 'string');
        assert.ok(r.rule_pt.length > 0, `${ex.id}/${r.key} rule_pt no debe estar vacío`);
      }
      for (const a of accepted) {
        assert.ok(!hasWord(r.rule, a), `${ex.id}/${r.key} filtra "${a}": ${r.rule}`);
        assert.ok(!hasWord(r.rule_pt, a), `${ex.id}/${r.key} filtra "${a}" en rule_pt: ${r.rule_pt}`);
      }
    }
  }
});

test('tipo desconocido rechaza', async () => {
  await assert.rejects(run({id: 'x', type: 'nada'}, null));
});

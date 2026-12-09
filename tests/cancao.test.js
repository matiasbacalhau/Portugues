// Etapa 6 (canción): huecos sobre la letra que pega el usuario, bucle A–B y su lugar en el progreso del tema.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { songLines, markLoop, loopBack, fmtTime } from '../js/core/cancao.js';
import { checkExercise } from '../js/core/checks/index.js';
import { itemInfo } from '../js/core/runner.js';
import { topicStatus, buildGroup, scoreGroup, suggestNext, stepPos } from '../js/core/progress.js';

// Letra inventada para el test (la real nunca entra al repo).
const LYRICS = 'Ela mora no Rio\nE come na praia\n\nEla mora no Rio\nNada aqui\nNós moramos nas casas, no centro';
const TARGETS = [{form: 'no', tag: 'a1.contr.em'}, {form: 'na', tag: 'a1.contr.em'}, {form: 'nas', tag: 'a1.contr.em'}, {form: 'mora', tag: 'a1.presente.regular'}];

test('songLines: versos con formas del tema, sin repetir y con la palabra como está en la letra', () => {
  const lines = songLines(LYRICS, TARGETS);
  assert.deepEqual(lines.map((l) => l.text), ['Ela ___ ___ Rio', 'E come ___ praia', 'Nós moramos ___ casas, ___ centro']);
  assert.deepEqual(lines[0].gaps, [{tag: 'a1.presente.regular', answers: ['mora']}, {tag: 'a1.contr.em', answers: ['no']}]);
  // Palabra entera: "moramos" no es "mora"; "Nada" no es "na".
  assert.equal(lines[2].gaps.length, 2);
  assert.deepEqual(songLines(LYRICS, TARGETS, {maxLines: 1}).length, 1);
  assert.deepEqual(songLines('', TARGETS), []);
  assert.deepEqual(songLines(LYRICS, []), []);
});

test('songLines: mayúsculas y tildes de la letra se conservan en la respuesta', () => {
  const [l] = songLines('Na manhã', [{form: 'na', tag: 't'}, {form: 'manhã', tag: 'n'}]);
  assert.equal(l.text, '___ ___');
  assert.deepEqual(l.gaps.map((g) => g.answers[0]), ['Na', 'manhã']);
});

test('markLoop y loopBack: el tramo nunca queda al revés', () => {
  assert.deepEqual(markLoop({}, 'a', 34.27), {a: 34.3});
  assert.deepEqual(markLoop({a: 34}, 'b', 62), {a: 34, b: 62});
  assert.deepEqual(markLoop({a: 34}, 'b', 20), {a: 34}, 'un fin antes del inicio no se acepta');
  assert.deepEqual(markLoop({a: 34, b: 62}, 'a', 70), {a: 70}, 'un inicio después del fin borra el fin');
  assert.equal(loopBack({a: 34, b: 62}, true, 62.1), true);
  assert.equal(loopBack({a: 34, b: 62}, false, 62.1), false);
  assert.equal(loopBack({a: 34}, true, 99), false);
  assert.equal(fmtTime(62.9), '1:02');
});

const lexicon = JSON.parse(readFileSync(new URL('../data/lexicon.json', import.meta.url)));
const ctx = {lexicon, curriculum: {tags: {'a1.contr.em': {rule: 'Regla em.', rule_pt: 'Regra em.'}, 'a1.presente.regular': {rule: 'Regla p.', rule_pt: 'Regra p.'}}}};

test('check: un resultado por hueco, con el tag de su forma', async () => {
  const ex = {id: 'c', type: 'cancao', tag: 'a1.contr.em', gaps: songLines(LYRICS, TARGETS)[0].gaps.map((g) => ({...g, line: 'Ela ___ ___ Rio'}))};
  const rs = await checkExercise(ex, ['mora', 'na'], ctx);
  assert.deepEqual(rs.map((r) => [r.key, r.tag, r.ok]), [['c#0', 'a1.presente.regular', true], ['c#1', 'a1.contr.em', false]]);
  assert.equal(itemInfo(ex, 'c#1').label, 'Ela ___ ___ Rio');
  assert.deepEqual(await checkExercise({id: 'c', type: 'cancao'}, [], ctx), [], 'sin letra no hay huecos');
});

// Unidad mínima con un tema de 6 etapas (la 6 es la canción).
const step = (n) => ({n, name: `E${n}`, scene: {title: 's'}, exercises: [{id: `e${n}`, type: 'gap', tag: 'a1.contr.em', answers: ['no']}]});
const unit = {topics: [{topic: 'a1.u1.t2', tags: ['a1.contr.em'], steps: [1, 2, 3, 4, 6, 5].map(step)}]};
const curriculum = {topics: [{id: 'a1.u1.t2', unit: 'a1.u01'}]};
const passed = (n) => ({attempts: [{at: n, passed: true, pct: 1}]});
const mastery = {tags: {'a1.contr.em': {m: 0.9, n: 10}}, pairs: {}};
const noMastery = {tags: {}, pairs: {}};

test('progreso: la etapa 6 cuenta para dominar el tema', () => {
  const five = {steps: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`a1.u1.t2/${n}`, passed(n)]))};
  const six = {steps: {...five.steps, 'a1.u1.t2/6': passed(6)}};
  const m = (p) => topicStatus('a1.u1.t2', p, mastery, curriculum, [unit]);
  assert.equal(m(five), 'en-curso');
  assert.equal(m(six), 'dominado');
});

test('grupo de la etapa 6: solo la canción, sin repaso de otros temas', () => {
  const other = [{id: 'x', type: 'gap', tag: 'a1.ser.presente', answers: ['é']}];
  const g = buildGroup(unit, 'a1.u1.t2', 6, {steps: {}}, noMastery, {now: 1, rng: () => 0.5, otherExercises: other});
  assert.deepEqual(g.exercises.map((e) => e.id), ['e6']);
  assert.equal(scoreGroup({...g, results: [{key: 'e6', ok: true}]}).passed, true);
});

test('la canción va antes de la escritura: se sugiere primero y se muestra como etapa 5', () => {
  const four = {steps: Object.fromEntries([1, 2, 3, 4].map((n) => [`a1.u1.t2/${n}`, passed(n)]))};
  assert.deepEqual(suggestNext([unit], four, 10, noMastery), {topic: 'a1.u1.t2', step: 6});
  assert.equal(stepPos(unit.topics[0], 6), 5);
  assert.equal(stepPos(unit.topics[0], 5), 6);
  assert.equal(stepPos(undefined, 3), 3);
});

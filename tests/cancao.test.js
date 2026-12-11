// Etapa 6 (canción): fragmentos curados con `lines`/`gaps`/`loop`, catálogo único, emparejamiento de archivos,
// exclusión del repaso y lugar en el progreso del tema.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  LOOP_CLIP_MAX_SECONDS,
  resolveLoopRange,
  markLoop,
  loopBack,
  fmtTime,
  lineForGap,
  collectSongs,
  matchSongFile,
} from '../js/core/cancao.js';
import { checkExercise, countItems } from '../js/core/checks/index.js';
import { itemInfo, reviewCandidates } from '../js/core/runner.js';
import { topicStatus, buildGroup, scoreGroup, suggestNext, stepPos } from '../js/core/progress.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url)));
const lexicon = read('lexicon.json');
const unitFiles = readdirSync(new URL('../data/levels/', import.meta.url))
  .flatMap((lvl) => readdirSync(new URL(`../data/levels/${lvl}/`, import.meta.url)).map((f) => read(`levels/${lvl}/${f}`)));

test('resolveLoopRange: recorte corto, tramo por defecto, ajuste custom y tope de duración', () => {
  assert.equal(LOOP_CLIP_MAX_SECONDS, 45);
  assert.deepEqual(resolveLoopRange(28, { start: 13, end: 32 }), { start: 0, end: 28, mode: 'clip' });
  assert.deepEqual(resolveLoopRange(105, { start: 13, end: 32 }), { start: 13, end: 32, mode: 'song' });
  assert.deepEqual(resolveLoopRange(20, { start: 13, end: 32 }, { a: 5, b: 15 }), { start: 5, end: 15, mode: 'custom' });
  assert.deepEqual(resolveLoopRange(12, { start: 5, end: 30 }, { a: 5, b: 25 }), { start: 5, end: 12, mode: 'custom' });
  assert.deepEqual(resolveLoopRange(90, null), { start: 0, end: 90, mode: 'full' });
});

test('markLoop, loopBack y fmtTime: el tramo nunca queda al revés', () => {
  assert.deepEqual(markLoop({}, 'a', 34.27), { a: 34.3 });
  assert.deepEqual(markLoop({ a: 34 }, 'b', 62), { a: 34, b: 62 });
  assert.deepEqual(markLoop({ a: 34 }, 'b', 20), { a: 34 }, 'un fin antes del inicio no se acepta');
  assert.deepEqual(markLoop({ a: 34, b: 62 }, 'a', 70), { a: 70 }, 'un inicio después del fin borra el fin');
  assert.equal(loopBack({ start: 34, end: 62 }, true, 62.1), true);
  assert.equal(loopBack({ start: 34, end: 62 }, false, 62.1), false);
  assert.equal(loopBack({ start: 34, end: 34 }, true, 99), false);
  assert.equal(fmtTime(62.9), '1:02');
});

test('lineForGap ubica cada hueco en su verso', () => {
  const lines = ['Primeiro verso', 'Tem ___ encontro que ___ espera', 'Só ___ final'];
  assert.equal(lineForGap(lines, 0), lines[1]);
  assert.equal(lineForGap(lines, 1), lines[1]);
  assert.equal(lineForGap(lines, 2), lines[2]);
  assert.equal(lineForGap(lines, 3), null);
});

const ctx = {
  lexicon,
  curriculum: {
    tags: {
      'a1.contr.em': { rule: 'Regla em.', rule_pt: 'Regra em.' },
      'a1.presente.regular': { rule: 'Regla p.', rule_pt: 'Regra p.' },
    },
  },
};

test('check, countItems e itemInfo usan lines, gaps y dims curados', async () => {
  const ex = {
    id: 'c',
    type: 'cancao',
    tag: 'a1.contr.em',
    lines: ['Ela ___ ___ Rio', 'E come ___ praia'],
    gaps: [
      { tag: 'a1.presente.regular', answers: ['mora'], dims: { person: 'ele' } },
      { tag: 'a1.contr.em', answers: ['no'], dims: { gender: 'm' } },
      { tag: 'a1.contr.em', answers: ['na'], dims: { gender: 'f' } },
    ],
  };
  assert.equal(countItems(ex), 3);
  const rs = await checkExercise(ex, ['mora', 'na', 'na'], ctx);
  assert.deepEqual(rs.map((r) => [r.key, r.tag, r.ok]), [
    ['c#0', 'a1.presente.regular', true],
    ['c#1', 'a1.contr.em', false],
    ['c#2', 'a1.contr.em', true],
  ]);
  assert.deepEqual(itemInfo(ex, 'c#1'), {
    tag: 'a1.contr.em',
    dims: { gender: 'm' },
    answers: ['no'],
    label: 'Ela ___ ___ Rio',
  });
  assert.equal(itemInfo(ex, 'c#2').label, 'E come ___ praia');
});

test('collectSongs deduplica las 22 canciones reales y matchSongFile reconoce nombres', () => {
  const songs = collectSongs(unitFiles);
  assert.equal(songs.length, 22);
  assert.equal(songs.filter((s) => s.id === 'cotidiano').length, 1);
  assert.equal(songs.filter((s) => s.id === 'teresinha').length, 1);
  assert.equal(matchSongFile('04 - A Banda (Remastered).m4a', songs)?.id, 'a-banda');
  assert.equal(matchSongFile('04. Chico Buarque - A Banda.mp3', songs)?.id, 'a-banda');
  assert.equal(matchSongFile('01. Chico Buarque - A Volta Do Malandro.mp3', songs)?.id, 'a-volta-do-malandro');
  assert.equal(matchSongFile('08. Chico Buarque - Lígia.mp3', songs)?.id, 'ligia');
  assert.equal(matchSongFile('01. Chico Buarque - Deus Lhe Pague.mp3', songs)?.id, 'deus-lhe-pague');
  assert.equal(matchSongFile('Joao e Maria (Ao Vivo).mp3', songs)?.id, 'joao-e-maria');
  assert.equal(matchSongFile('essa-moca-ta-diferente.flac', songs)?.id, 'essa-moca-ta-diferente');
  assert.equal(matchSongFile('pista-desconocida.mp3', songs), null);
});

test('reviewCandidates nunca incluye ejercicios cancao', () => {
  const candidates = reviewCandidates(unitFiles, 'a1.u1.t1');
  assert.equal(candidates.some((e) => e.type === 'cancao'), false);
});

// Unidad mínima con un tema de 6 etapas (la 6 es la canción).
const cancaoEx = (id) => ({
  id,
  type: 'cancao',
  tag: 'a1.contr.em',
  lines: ['Tem ___ encontro'],
  gaps: [{ tag: 'a1.contr.em', answers: ['no'] }],
  loop: { start: 13, end: 32 },
  song: { id: 's', title: 'T', artist: 'A', album: 'B', year: 1966, lyrics_url: 'https://x' },
});
const step = (n) => ({
  n,
  name: `E${n}`,
  scene: { title: 's' },
  exercises: [n === 6 ? cancaoEx('e6') : { id: `e${n}`, type: 'gap', tag: 'a1.contr.em', answers: ['no'] }],
});
const unit = { topics: [{ topic: 'a1.u1.t2', tags: ['a1.contr.em'], steps: [1, 2, 3, 4, 6, 5].map(step) }] };
const curriculum = { topics: [{ id: 'a1.u1.t2', unit: 'a1.u01' }] };
const passed = (n) => ({ attempts: [{ at: n, passed: true, pct: 1 }] });
const mastery = { tags: { 'a1.contr.em': { m: 0.9, n: 10 } }, pairs: {} };
const noMastery = { tags: {}, pairs: {} };

test('progreso: la etapa 6 cuenta para dominar el tema y permite reintentar sin límite MIN_ITEMS', () => {
  const five = { steps: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`a1.u1.t2/${n}`, passed(n)])) };
  const six = { steps: { ...five.steps, 'a1.u1.t2/6': passed(6) } };
  const m = (p) => topicStatus('a1.u1.t2', p, mastery, curriculum, [unit]);
  assert.equal(m(five), 'en-curso');
  assert.equal(m(six), 'dominado');
  const retry = buildGroup(unit, 'a1.u1.t2', 6, six, mastery, { now: 9 });
  assert.deepEqual(retry.exercises.map((e) => e.id), ['e6']);
});

test('grupo de la etapa 6: solo la canción, sin repaso de otros temas', () => {
  const other = [{ id: 'x', type: 'gap', tag: 'a1.ser.presente', answers: ['é'] }];
  const g = buildGroup(unit, 'a1.u1.t2', 6, { steps: {} }, noMastery, { now: 1, rng: () => 0.5, otherExercises: other });
  assert.deepEqual(g.exercises.map((e) => e.id), ['e6']);
  assert.equal(scoreGroup({ ...g, results: [{ key: 'e6#0', ok: true }] }).passed, true);
});

test('la canción va antes de la escritura: se sugiere primero y se muestra como etapa 5', () => {
  const four = { steps: Object.fromEntries([1, 2, 3, 4].map((n) => [`a1.u1.t2/${n}`, passed(n)])) };
  assert.deepEqual(suggestNext([unit], four, 10, noMastery), { topic: 'a1.u1.t2', step: 6 });
  assert.equal(stepPos(unit.topics[0], 6), 5);
  assert.equal(stepPos(unit.topics[0], 5), 6);
  assert.equal(stepPos(undefined, 3), 3);
});

// Proxy del corrector de gramática (proxy/): validación, prompt, adaptadores y handler, sin red ni SDK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate } from '../proxy/validate.js';
import { nounIndex, recategorize } from '../proxy/genders.js';
import { buildPrompt } from '../proxy/prompt.js';
import { makeClaude } from '../proxy/providers/claude.js';
import { makeGemini } from '../proxy/providers/gemini.js';
import { handle } from '../proxy/worker.js';
import { buildJudgePrompt, judgeInput, judgeOutput, VERDICTS } from '../proxy/judge.js';

const catalog = {
  ART_MASC: {tag: 'a1.genero.masc', es: 'Regla del artículo masculino.', hint: 'Masculine noun with a feminine article.'},
  VERB_PERSON: {es: 'Regla de la persona del verbo.', hint: 'Verb does not agree with the subject.'},
};

// validate: de {quote, occurrence, category} a {offset, length, category}

test('validate ubica la cita según la aparición pedida', () => {
  const text = 'Ich habe ein Hund und ein Hund.';
  const {marks, dropped} = validate(text, [{quote: 'ein', occurrence: 2, category: 'ART_MASC'}], catalog);
  assert.deepEqual(marks, [{offset: 22, length: 3, category: 'ART_MASC'}]);
  assert.deepEqual(dropped, {});
});

test('validate descarta categorías fuera del catálogo, citas ausentes y citas dentro de otra palabra', () => {
  const text = 'Ich habe ein Hund.';
  const {marks, dropped} = validate(text, [
    {quote: 'ein', occurrence: 1, category: 'SPELLING'},
    {quote: 'eine', occurrence: 1, category: 'ART_MASC'},
    {quote: 'ein', occurrence: 2, category: 'ART_MASC'},
    {quote: 'in', occurrence: 1, category: 'ART_MASC'},
    {quote: '', occurrence: 1, category: 'ART_MASC'},
  ], catalog);
  assert.deepEqual(marks, []);
  assert.deepEqual(dropped, {category_unknown: 1, quote_not_found: 3, offset_off_word: 1});
});

test('validate acepta citas de varias palabras y descarta la misma marca repetida', () => {
  const text = 'Ich sehe der Mann.';
  const {marks, dropped} = validate(text, [
    {quote: 'der Mann', occurrence: 1, category: 'ART_MASC'},
    {quote: 'der Mann', occurrence: 1, category: 'ART_MASC'},
  ], catalog);
  assert.deepEqual(marks, [{offset: 9, length: 8, category: 'ART_MASC'}]);
  assert.deepEqual(dropped, {duplicate: 1});
});

test('validate cuenta las apariciones como palabra: "ein" dentro de "einen" no cuenta', () => {
  const text = 'Ich habe einen Bruder und ein Schwester.';
  const {marks} = validate(text, [{quote: 'ein', occurrence: 1, category: 'ART_MASC'}], catalog);
  assert.deepEqual(marks, [{offset: 26, length: 3, category: 'ART_MASC'}]);
});

test('validate trata ä, ö, ü y ß como letras', () => {
  const {dropped} = validate('Ich möchte Kaffee.', [{quote: 'chte', occurrence: 1, category: 'VERB_PERSON'}], catalog);
  assert.deepEqual(dropped, {offset_off_word: 1});
});

// genders: el género sale del léxico cuando el sustantivo está en él

const nouns = nounIndex([
  {lemma: 'leite', pos: 'noun', article: 'o', plural: null},
  {lemma: 'viagem', pos: 'noun', article: 'a', plural: 'viagens'},
  {lemma: 'personagem', pos: 'noun', article: 'o', plural: 'personagens'},
  {lemma: 'personagem', pos: 'noun', article: 'a', plural: 'personagens'},
  {lemma: 'Portugal', pos: 'noun', article: null, plural: null},
  {lemma: 'café da manhã', pos: 'noun', article: 'o', plural: 'cafés da manhã'},
  {lemma: 'manhã', pos: 'noun', article: 'a', plural: 'manhãs'},
  {lemma: 'Sábado', pos: 'noun', article: 'o', plural: 'sábados'},
  {lemma: 'morar', pos: 'verb'},
]);
const err = (category, noun) => ({quote: 'a', occurrence: 1, category, noun});

test('recategorize: el género del léxico manda sobre el del modelo (que a veces sigue al español)', () => {
  assert.equal(recategorize(err('ART_FEM', 'leite')).category, 'ART_FEM', 'sin índice no cambia nada');
  assert.equal(recategorize(err('ART_FEM', 'leite'), nouns).category, 'ART_MASC');
  assert.equal(recategorize(err('ART_MASC', 'viagem'), nouns).category, 'ART_FEM');
  assert.equal(recategorize(err('ART_FEM', 'Leite'), nouns).category, 'ART_MASC');
});

test('recategorize: el plural tiene el género del lema', () => {
  assert.equal(recategorize(err('ART_MASC', 'viagens'), nouns).category, 'ART_FEM');
});

test('recategorize: no toca sustantivos desconocidos, de dos géneros o sin artículo, ni categorías de verbo', () => {
  for (const e of [err('ART_FEM', 'cachorro'), err('ART_MASC', 'personagem'), err('ART_FEM', 'Portugal'), err('ART_MASC', ''), err('SER_FORM', 'leite'), err('CONTR_MISSING', 'leite')]) {
    assert.deepEqual(recategorize(e, nouns), e);
  }
});

test('recategorize: toma la última palabra si el modelo manda artículo y sustantivo', () => {
  assert.equal(recategorize(err('ART_FEM', 'a leite'), nouns).category, 'ART_MASC');
});

test('recategorize: prioriza el lema compuesto completo y normaliza mayúsculas del léxico', () => {
  assert.equal(recategorize(err('ART_FEM', 'café da manhã'), nouns).category, 'ART_MASC');
  assert.equal(recategorize(err('ART_FEM', 'o café da manhã'), nouns).category, 'ART_MASC');
  assert.equal(recategorize(err('ART_FEM', 'sábado'), nouns).category, 'ART_MASC');
});

// prompt

test('buildPrompt: el esquema solo admite las categorías del catálogo y el prompt no lleva los textos en español', () => {
  const p = buildPrompt('Eu bebo um água.', catalog);
  assert.deepEqual(p.schema.properties.errors.items.properties.category.enum, ['ART_MASC', 'VERB_PERSON']);
  assert.deepEqual(p.schema.properties.errors.items.required, ['quote', 'occurrence', 'noun', 'category']);
  assert.match(p.system, /ART_MASC: Masculine noun/);
  assert.ok(!p.system.includes('Regla del'));
  assert.match(p.user, /Eu bebo um água\./);
});

// adaptadores

const prompt = buildPrompt('Eu bebo um água.', catalog);
const errors = [{quote: 'um', occurrence: 1, category: 'ART_MASC'}];

test('claude: Haiku 5.5 por defecto, salida JSON por esquema y sin temperature', async () => {
  let params, opts;
  const client = {messages: {create: async (p, o) => {
    params = p; opts = o;
    return {stop_reason: 'end_turn', model: 'claude-haiku-5-5', content: [{type: 'thinking', thinking: ''}, {type: 'text', text: JSON.stringify({errors})}]};
  }}};
  const out = await makeClaude(() => client).correct(prompt, {ANTHROPIC_API_KEY: 'k'});
  assert.equal(params.model, 'claude-haiku-5-5');
  assert.deepEqual(params.output_config.format, {type: 'json_schema', schema: prompt.schema});
  assert.equal('temperature' in params, false);
  assert.equal(opts.maxRetries, 0);
  assert.deepEqual(out, {model: 'claude-haiku-5-5', errors});
});

test('claude: CLAUDE_MODEL y EFFORT cambian el modelo y el esfuerzo', async () => {
  let params;
  const client = {messages: {create: async p => { params = p; return {stop_reason: 'end_turn', model: p.model, content: [{type: 'text', text: '{"errors":[]}'}]}; }}};
  await makeClaude(() => client).correct(prompt, {ANTHROPIC_API_KEY: 'k', CLAUDE_MODEL: 'claude-sonnet-5-5', EFFORT: 'low'});
  assert.equal(params.model, 'claude-sonnet-5-5');
  assert.equal(params.output_config.effort, 'low');
});

test('claude: una respuesta rechazada o cortada es un error, no una lista vacía', async () => {
  for (const stop_reason of ['refusal', 'max_tokens']) {
    const client = {messages: {create: async () => ({stop_reason, content: []})}};
    await assert.rejects(makeClaude(() => client).correct(prompt, {}), e => e.stopReason === stop_reason);
  }
});

test('gemini: generateContent con esquema y temperatura 0', async () => {
  let url, init;
  const fetch = async (u, i) => {
    url = u; init = i;
    return new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify({errors})}]}}]}));
  };
  const out = await makeGemini(fetch).correct(prompt, {GEMINI_API_KEY: 'g'});
  assert.match(url, /models\/gemini-2\.5-flash-lite:generateContent$/);
  assert.equal(init.headers['x-goog-api-key'], 'g');
  const body = JSON.parse(init.body);
  assert.equal(body.generationConfig.temperature, 0);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(body.generationConfig.responseSchema.properties.errors.items.properties.category.enum, ['ART_MASC', 'VERB_PERSON']);
  assert.deepEqual(out, {model: 'gemini-2.5-flash-lite', errors});
});

test('gemini: un status de error se propaga con el status', async () => {
  const fetch = async () => new Response('{}', {status: 429});
  await assert.rejects(makeGemini(fetch).correct(prompt, {GEMINI_API_KEY: 'g'}), e => e.status === 429);
});

// handler

const ORIGIN = 'https://matiasbacalhau.github.io';
const env = {ALLOWED_ORIGINS: ORIGIN, PROVIDER: 'fake', FAKE_KEY: 'x', CF_VERSION_METADATA: {id: 'v1'}};
const TEXT = 'Eu bebo um água.';

function setup({correct = async () => ({model: 'fake-1', errors})} = {}) {
  const lines = [];
  const deps = {
    catalog: {...catalog, ART_FEM: {es: 'f', hint: 'h'}},
    nouns: nounIndex([{lemma: 'água', pos: 'noun', article: 'a', plural: 'águas'}]),
    providers: {fake: {key: 'FAKE_KEY', correct}, other: {key: 'OTHER_KEY', correct}},
    log: (level, msg, fields) => lines.push({level, msg, ...fields}),
    hits: new Map(),
  };
  const call = (body, {method = 'POST', origin = ORIGIN, ip = '1.2.3.4'} = {}) => handle(new Request('https://proxy.example/', {
    method, headers: {origin, 'cf-connecting-ip': ip, 'cf-ray': 'ray-1', 'content-type': 'application/json'},
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  }), env, deps);
  return {lines, call};
}

test('handler: corrige y devuelve proveedor, modelo, versión, traceId y marcas, con CORS', async () => {
  const {call, lines} = setup();
  const res = await call({text: TEXT});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  assert.deepEqual(await res.json(), {provider: 'fake', model: 'fake-1', version: 'v1', traceId: 'ray-1', marks: [{offset: 8, length: 2, category: 'ART_MASC'}]});
  const summary = lines.find(l => l.msg === 'grammar corrected');
  assert.equal(summary.level, 'info');
  assert.equal(summary.traceId, 'ray-1');
  assert.equal(summary.marks, 1);
});

test('handler: corrige el género con el léxico y lo cuenta en el resumen', async () => {
  const {call, lines} = setup({correct: async () => ({model: 'fake-1', errors: [{quote: 'um', occurrence: 1, noun: 'água', category: 'ART_MASC'}]})});
  const res = await call({text: TEXT});
  assert.deepEqual((await res.json()).marks, [{offset: 8, length: 2, category: 'ART_FEM'}]);
  assert.equal(lines.find(l => l.msg === 'grammar corrected').recategorized, 1);
});

test('handler: preflight del origen permitido', async () => {
  const {call} = setup();
  const res = await call(null, {method: 'OPTIONS'});
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-methods'), 'POST');
});

test('handler: rechaza otro origen, otro método, texto largo y proveedor desconocido o sin clave, y deja una línea por cada rechazo', async () => {
  const {call, lines} = setup();
  assert.equal((await call({text: TEXT}, {origin: 'https://evil.example'})).status, 403);
  assert.equal((await call(null, {method: 'GET'})).status, 405);
  assert.equal((await call({text: 'a'.repeat(2001)})).status, 413);
  assert.equal((await call({text: 42})).status, 400);
  assert.equal((await call({text: TEXT, provider: 'nope'})).status, 400);
  assert.equal((await call({text: TEXT, provider: 'other'})).status, 503);
  assert.deepEqual(lines.map(l => [l.level, l.reason]), [
    ['warn', 'origin'], ['warn', 'method'], ['warn', 'too_long'], ['warn', 'bad_body'], ['warn', 'unknown_provider'], ['warn', 'provider_not_configured'],
  ]);
});

test('handler: rate limit por IP', async () => {
  const {call} = setup();
  for (let i = 0; i < 20; i++) assert.equal((await call({text: TEXT})).status, 200);
  assert.equal((await call({text: TEXT})).status, 429);
  assert.equal((await call({text: TEXT}, {ip: '5.6.7.8'})).status, 200);
});

test('handler: error del proveedor → 502 con una línea warn', async () => {
  const {call, lines} = setup({correct: async () => { throw Object.assign(new Error('upstream'), {status: 529}); }});
  const res = await call({text: TEXT});
  assert.equal(res.status, 502);
  const l = lines.find(x => x.msg === 'provider failed');
  assert.equal(l.level, 'warn');
  assert.equal(l.status, 529);
});

test('handler: el rechazo por origen dice qué origen llegó; el fallo del proveedor, su stop_reason', async () => {
  const {call, lines} = setup({correct: async () => { throw Object.assign(new Error('stop_reason refusal'), {stopReason: 'refusal'}); }});
  await call({text: TEXT}, {origin: 'https://otro.example'});
  await call({text: TEXT});
  assert.equal(lines.find(l => l.reason === 'origin').origin, 'https://otro.example');
  assert.equal(lines.find(l => l.msg === 'provider failed').stopReason, 'refusal');
});

test('handler: las marcas descartadas se loguean con su motivo', async () => {
  const {call, lines} = setup({correct: async () => ({model: 'fake-1', errors: [{quote: 'zz', occurrence: 1, category: 'ART_MASC'}]})});
  await call({text: TEXT});
  const l = lines.find(x => x.msg === 'marks dropped');
  assert.deepEqual(l.dropped, {quote_not_found: 1});
});

test('handler: el texto del usuario nunca llega al log', async () => {
  const {call, lines} = setup({correct: async () => { throw new Error('boom'); }});
  await call({text: 'Geheimnis eins.'});
  await call({text: 'Geheimnis zwei.'}, {origin: 'https://evil.example'});
  assert.ok(!JSON.stringify(lines).includes('Geheimnis'));
});

test('wrangler.toml: ALLOWED_ORIGINS admite GitHub Pages y localhost:8000', async () => {
  const toml = readFileSync(new URL('../proxy/wrangler.toml', import.meta.url), 'utf8');
  const origins = toml.match(/^ALLOWED_ORIGINS\s*=\s*"([^"]+)"/m)?.[1] ?? '';
  const list = origins.split(',').map(s => s.trim());
  assert.ok(list.includes('https://matiasbacalhau.github.io'));
  assert.ok(list.includes('http://localhost:8000'));
});

test('handler: cuando APP_TOKEN está configurado, rechaza con 401 sin token válido y acepta con token válido', async () => {
  const lines = [];
  const deps = {
    catalog,
    nouns,
    providers: {fake: {key: 'FAKE_KEY', correct: async () => ({model: 'fake-1', errors})}},
    log: (level, msg, fields) => lines.push({level, msg, ...fields}),
    hits: new Map(),
  };
  const envWithToken = {...env, APP_TOKEN: 'mi-secreto'};
  const req = body => handle(new Request('https://proxy.example/', {
    method: 'POST',
    headers: {origin: ORIGIN, 'cf-connecting-ip': '1.2.3.4', 'cf-ray': 'ray-t', 'content-type': 'application/json'},
    body: JSON.stringify(body),
  }), envWithToken, deps);

  assert.equal((await req({text: TEXT})).status, 401);
  assert.equal((await req({text: TEXT, token: 'malo'})).status, 401);
  assert.equal(lines.filter(l => l.reason === 'unauthorized').length, 2);

  const ok = await req({text: TEXT, token: 'mi-secreto'});
  assert.equal(ok.status, 200);
});

// ── Modo juez (apelación desde la app)
const JUDGE = {mode: 'judge', context: 'Pergunta: Onde o Leo mora?', expected: ['Em Rosario.'], answer: 'Leo mora em Rosario'};

test('juez: el prompt lleva el ejercicio, las aceptadas y la respuesta; el esquema solo admite veredicto y cita', () => {
  const p = buildJudgePrompt(JUDGE);
  assert.match(p.user, /<exercise>\nPergunta: Onde o Leo mora\?\n<\/exercise>/);
  assert.match(p.user, /<accepted>\nEm Rosario\.\n<\/accepted>/);
  assert.match(p.user, /<answer>\nLeo mora em Rosario\n<\/answer>/);
  assert.deepEqual(p.schema.properties.verdict.enum, VERDICTS);
  assert.deepEqual(p.schema.required, ['verdict', 'quote']);
  assert.match(p.system, /Never include a correction/);
});

test('juez: valida la forma del pedido y los topes', () => {
  assert.equal(judgeInput({...JUDGE, expected: []}), null);
  assert.equal(judgeInput({...JUDGE, answer: 3}), null);
  assert.equal(judgeInput({...JUDGE, answer: 'x'.repeat(501)}), 'too_long');
  assert.deepEqual(judgeInput(JUDGE), {context: JUDGE.context, expected: JUDGE.expected, answer: JUDGE.answer});
});

test('juez: un veredicto desconocido falla; una cita que no está en la respuesta se descarta; correct nunca cita', () => {
  assert.equal(judgeOutput({verdict: 'great'}, 'x'), null);
  assert.deepEqual(judgeOutput({verdict: 'grammar', quote: 'moram'}, 'Leo mora em Rosario'), {verdict: 'grammar', quote: ''});
  assert.deepEqual(judgeOutput({verdict: 'grammar', quote: 'mora'}, 'Leo mora em Rosario'), {verdict: 'grammar', quote: 'mora'});
  assert.deepEqual(judgeOutput({verdict: 'correct', quote: 'Leo'}, 'Leo mora em Rosario'), {verdict: 'correct', quote: ''});
});

test('handler juez: responde el veredicto validado, sin texto en los logs', async () => {
  const {call, lines} = setup({correct: async (prompt) => ({model: 'fake-1', verdict: 'correct', quote: '', seen: prompt.user})});
  const res = await call(JUDGE);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {provider: 'fake', model: 'fake-1', version: 'v1', traceId: 'ray-1', verdict: 'correct', quote: ''});
  const line = lines.find(l => l.msg === 'answer judged');
  assert.equal(line.verdict, 'correct');
  assert.ok(!JSON.stringify(lines).includes('Rosario'));
});

test('handler juez: pedido mal formado, veredicto inválido y token', async () => {
  const {call} = setup({correct: async () => ({model: 'fake-1', verdict: 'nope', quote: ''})});
  assert.equal((await call({...JUDGE, expected: 'x'})).status, 400);
  assert.equal((await call(JUDGE)).status, 502);
  const tokenEnv = {...env, APP_TOKEN: 's'};
  const deps = {catalog, nouns: nounIndex([]), providers: {fake: {key: 'FAKE_KEY', correct: async () => ({model: 'm', verdict: 'content', quote: ''})}}, log: () => {}, hits: new Map()};
  const req = (body) => new Request('https://proxy.example/', {method: 'POST', headers: {origin: ORIGIN, 'content-type': 'application/json'}, body: JSON.stringify(body)});
  assert.equal((await handle(req(JUDGE), tokenEnv, deps)).status, 401);
  assert.equal((await handle(req({...JUDGE, token: 's'}), tokenEnv, deps)).status, 200);
});

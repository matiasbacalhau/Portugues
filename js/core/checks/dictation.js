// dictation: answer = la frase escrita. Sin tag: no toca el mastery (la SRS la mueve applyCommit con `lemmaOk`).
// Cada palabra en aprendizaje se juzga sola (spec §6.1): bien si está escrita y no quedó subrayada.
import { matchAnswer, wrongWords } from '../normalize.js';
import { wordForms } from '../dictation.js';
import { result } from './common.js';

const RULE = 'Compará tu frase con la original.';

const tokens = (s) => [...String(s).normalize('NFC').matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({w: m[0], offset: m.index}));

const formMatched = (toks, form) => {
  const ft = tokens(form).map((x) => x.w);
  if (!ft.length) return false;
  for (let i = 0; i + ft.length <= toks.length; i++) {
    if (ft.every((fw, k) => toks[i + k] && matchAnswer(toks[i + k], [fw], {orthographic: false}).ok)) return true;
  }
  return false;
};

export async function check(ex, answer, ctx) {
  const given = String(answer);
  const tag = ex.tag ?? null;
  const lemmas = ex.lemmas ?? [];
  const m = matchAnswer(given, [ex.text], {orthographic: false});
  const lemmaOk = {};
  if (m.ok) {
    for (const l of lemmas) lemmaOk[l] = true;
    return [result(ex.id, tag, true, {notice: m.notice, lemmaOk})];
  }
  const wrong = wrongWords(given, [ex.text], {orthographic: false});
  const marked = new Set(wrong.map((w) => w.offset));
  const written = tokens(given).map((t) => (marked.has(t.offset) ? null : t.w));
  for (const l of lemmas) {
    const word = (ctx.lexicon ?? []).find((w) => w.lemma === l);
    const forms = word ? wordForms(word) : [l];
    lemmaOk[l] = forms.some((f) => formMatched(written, f));
  }
  // Una sola pista: con palabras subrayadas, la del subrayado (grupo.js); sin ellas, la regla.
  return [result(ex.id, tag, false, {given, lemmaOk, ...(wrong.length ? {wrong} : {rule: RULE})})];
}

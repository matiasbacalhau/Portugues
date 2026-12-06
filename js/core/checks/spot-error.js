import { matchAnswer } from '../normalize.js';
import { result, tagInfo } from './common.js';

export async function check(ex, {index, text}, ctx) {
  const info = tagInfo(ctx, ex.tag);
  const rule = ex.rule ?? info.rule;
  const rule_pt = ex.rule_pt ?? info.rule_pt;
  // Si tocó una palabra correcta, la regla del ítem es la pista para encontrar el error (no revela la forma).
  if (index !== ex.wrong) {
    return [result(ex.id, ex.tag, false, {
      given: ex.tokens?.[index] ?? '',
      rule: `Esa palabra está bien. ${rule}`,
      rule_pt: rule_pt ? `Esta palavra está certa. ${rule_pt}` : null,
    })];
  }
  const given = text ?? '';
  const ok = matchAnswer(given, ex.corrections, {orthographic: !!info.orthographic});
  return [result(ex.id, ex.tag, ok.ok, {given, rule, rule_pt, notice: ok.notice})];
}

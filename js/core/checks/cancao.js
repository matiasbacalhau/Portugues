// cancao: answer = string[] (uno por hueco, en orden). Los huecos vienen curados en `ex.gaps` (mismo contrato que
// situation). Cada hueco se corrige con el tag de su forma.
import { checkWritten, keyFor } from './common.js';

export async function check(ex, answer, ctx) {
  return (ex.gaps ?? []).map((g, i) => checkWritten(keyFor(ex, i), g, answer[i] ?? '', ctx));
}

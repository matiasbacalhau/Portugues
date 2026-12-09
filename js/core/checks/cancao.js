// cancao: answer = string[] (uno por hueco, en orden). Los huecos salen de la letra que el usuario guardó en su
// teléfono: el plugin los deja en `ex.gaps` antes de responder (cancao.js). Cada hueco se corrige con el tag de su forma.
import { checkWritten, keyFor } from './common.js';

export async function check(ex, answer, ctx) {
  return (ex.gaps ?? []).map((g, i) => checkWritten(keyFor(ex, i), g, answer[i] ?? '', ctx));
}

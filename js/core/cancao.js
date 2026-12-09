// Etapa 6 de un tema: una canción que trae lo que el tema enseña. La letra y el audio tienen derechos de autor: nunca
// entran al repo ni al backup. El usuario los carga en su teléfono (media.js) y el contenido trae solo `targets`: las
// formas que practican el tema, con su tag. Acá, lo puro: los huecos sobre la letra pegada y el tramo A–B del bucle.

const norm = (s) => String(s).normalize('NFC').toLocaleLowerCase('pt-BR');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// lyrics: la letra pegada; targets: [{form, tag}]. Devuelve hasta `maxLines` versos con al menos una forma del tema, en
// el orden de la letra y sin repetir versos (los estribillos vuelven): [{text: 'verso con ___', gaps: [{tag, answers}]}].
// La respuesta de cada hueco es la palabra tal como está en la letra.
export function songLines(lyrics, targets, {maxLines = 6} = {}) {
  const tagOf = new Map(targets.map((t) => [norm(t.form), t.tag]));
  if (!tagOf.size) return [];
  const re = new RegExp(`(^|[^\\p{L}\\p{M}])(${[...tagOf.keys()].map(esc).join('|')})(?![\\p{L}\\p{M}])`, 'giu');
  const seen = new Set();
  const lines = [];
  for (const raw of String(lyrics ?? '').normalize('NFC').split(/\r?\n/)) {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (!line || seen.has(norm(line))) continue;
    seen.add(norm(line));
    const gaps = [];
    const text = line.replace(re, (_, pre, w) => {
      gaps.push({tag: tagOf.get(norm(w)), answers: [w]});
      return `${pre}___`;
    });
    if (gaps.length) lines.push({text, gaps});
    if (lines.length === maxLines) break;
  }
  return lines;
}

// Marca el inicio (A) o el fin (B) del tramo en `t` segundos. Un inicio después del fin borra el fin, y un fin antes
// del inicio no se acepta: el bucle nunca queda al revés.
export function markLoop(loop = {}, which, t) {
  const at = Math.max(0, Math.round(t * 10) / 10);
  if (which === 'a') return loop.b != null && at >= loop.b ? {a: at} : {...loop, a: at};
  if (loop.a != null && at <= loop.a) return loop;
  return {...loop, b: at};
}

// ¿Hay que volver al inicio del tramo? Solo con A y B marcados y el bucle prendido.
export const loopBack = (loop, on, t) => !!(on && loop?.a != null && loop?.b != null && t >= loop.b);

export const fmtTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

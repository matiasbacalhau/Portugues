// Etapa 6 de un tema: fragmento breve y continuo de una canción curada por tema, sin carga manual de letra.
// El usuario carga solo el archivo de audio una vez (media.js). Aquí vive la lógica pura de bucle híbrido, huecos,
// catálogo único de canciones y emparejamiento de archivos.

export const LOOP_CLIP_MAX_SECONDS = 45;

// Resuelve el rango del bucle [start, end] según prioridad:
// 1. Ajuste manual por ejercicio (`customLoop`), si es válido y acotado a `duration`.
// 2. Recorte corto (< 45 s): repite todo el archivo cargado [0, duration].
// 3. Tramo curado (`defaultLoop`), acotado a `duration`.
// 4. Fallback: todo el audio disponible.
export function resolveLoopRange(duration, defaultLoop, customLoop) {
  const cap = (start, end) => {
    const cappedEnd = duration > 0 ? Math.min(end, duration) : end;
    const cappedStart = Math.min(Math.max(0, start), cappedEnd);
    return cappedEnd > cappedStart ? {start: cappedStart, end: cappedEnd} : null;
  };
  if (customLoop?.a != null && customLoop?.b != null && customLoop.b > customLoop.a) {
    const r = cap(customLoop.a, customLoop.b);
    if (r) return {...r, mode: 'custom'};
  }
  if (duration > 0 && duration < LOOP_CLIP_MAX_SECONDS) {
    return {start: 0, end: duration, mode: 'clip'};
  }
  if (defaultLoop && defaultLoop.end > defaultLoop.start) {
    const r = cap(defaultLoop.start, defaultLoop.end);
    if (r) return {...r, mode: 'song'};
  }
  return {start: 0, end: duration || 0, mode: 'full'};
}

// Marca el inicio (A) o el fin (B) del tramo en `t` segundos. Un inicio después del fin borra el fin, y un fin antes
// del inicio no se acepta: el bucle nunca queda al revés.
export function markLoop(loop = {}, which, t) {
  const at = Math.max(0, Math.round(t * 10) / 10);
  if (which === 'a') return loop.b != null && at >= loop.b ? {a: at} : {...loop, a: at};
  if (loop.a != null && at <= loop.a) return loop;
  return {...loop, b: at};
}

// ¿Hay que volver al inicio del tramo? Solo si el rango es válido, el bucle está prendido y el tiempo llegó al final.
export const loopBack = (range, on, t) => !!(on && range && range.end > range.start && t >= range.end);

export const fmtTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Devuelve el verso de `lines` al que pertenece el hueco `gapIndex` (o null si no existe).
export function lineForGap(lines, gapIndex) {
  let offset = 0;
  for (const line of lines ?? []) {
    const count = String(line).split('___').length - 1;
    if (gapIndex >= offset && gapIndex < offset + count) return line;
    offset += count;
  }
  return null;
}

// Lista única de canciones en orden curricular (deduplicadas por `song.id`).
export function collectSongs(units) {
  const seen = new Set();
  const out = [];
  for (const unit of Object.values(units ?? {})) {
    for (const topic of unit?.topics ?? []) {
      for (const step of topic?.steps ?? []) {
        for (const ex of step?.exercises ?? []) {
          const s = ex?.type === 'cancao' ? ex.song : null;
          if (!s?.id || seen.has(s.id)) continue;
          seen.add(s.id);
          out.push({id: s.id, title: s.title, artist: s.artist, album: s.album, year: s.year, lyrics_url: s.lyrics_url});
        }
      }
    }
  }
  return out;
}

const normMatch = (s) => String(s ?? '')
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const cleanFilename = (filename) => String(filename ?? '')
  .replace(/\.(mp3|m4a|flac|wav|ogg|aac)$/i, '')
  .replace(/^\s*\d{1,3}[\s._-]+/, '')
  .replace(/^\s*chico\s+buarque(?:\s*&\s*[^-]+)?\s*-\s*/i, '')
  .replace(/\([^)]*\)/g, ' ')
  .replace(/\[[^\]]*\]/g, ' ');

// Empareja un nombre de archivo de audio con una única canción del catálogo (o null si hay 0 o ambigüedad).
export function matchSongFile(filename, songs) {
  const fileNorm = normMatch(cleanFilename(filename));
  if (!fileNorm) return null;
  const exact = (songs ?? []).filter((s) => normMatch(s.id) === fileNorm || normMatch(s.title) === fileNorm);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const partial = (songs ?? []).filter((s) => {
    const t = normMatch(s.title);
    const id = normMatch(s.id);
    return (t && (fileNorm.includes(t) || t.includes(fileNorm))) || (id && fileNorm.includes(id));
  });
  return partial.length === 1 ? partial[0] : null;
}

// cancao (etapa 6): la canción del tema. El MP3 y la letra los pone el usuario en su teléfono (media.js); la app trae el
// enlace a la letra oficial y las formas del tema (`targets`), que se vuelven huecos. answer = string[] (uno por hueco).
// Reproductor con ±5 s, 0,85× y bucle A–B marcado por el usuario mientras escucha.
import { h, rich, inSpanish } from '../ui/dom.js';
import { answerInput } from '../ui/inputs.js';
import { onceButton, withGaps } from './common.js';
import { songLines, markLoop, loopBack, fmtTime } from '../core/cancao.js';
import { getSong, saveSong } from '../core/media.js';

export async function render(ex, el, { submit }) {
  const { song } = ex;
  let rec = {};
  try { rec = await getSong(song.id); } catch { /* sin IndexedDB: se pide todo de nuevo */ }
  const box = h('div');
  // La canción y su álbum ya están en la escena de la etapa (grupo.js).
  el.append(box);
  const lines = () => songLines(rec.lyrics, ex.targets);
  const draw = () => box.replaceChildren(...(rec.blob && lines().length ? exercise() : setup()));

  // ── Preparación: el audio y la letra, una vez por canción ──
  function setup() {
    const status = h('p', { class: 'status', role: 'status' });
    const file = h('input', { type: 'file', class: 'sr-only', accept: 'audio/*,.mp3,.m4a', onchange: async e => {
      const f = e.target.files?.[0];
      if (!f) return;
      rec = await saveSong(song.id, { blob: f, name: f.name });
      draw();
    } });
    const lyrics = h('textarea', { rows: 6, lang: 'pt-BR', placeholder: 'Cole aqui a letra em português' }, rec.lyrics ?? '');
    const saveLyrics = h('button', { type: 'button', class: 'secondary', onclick: async () => {
      rec = await saveSong(song.id, { lyrics: lyrics.value });
      if (!lines().length) {
        status.textContent = 'Não encontrei nesta letra as palavras do tema. Confira se colou a letra em português.';
        return;
      }
      draw();
    } }, 'Guardar a letra');
    return [
      h('p', { lang: 'pt-BR' }, 'Para esta etapa, a canção fica no seu telefone: o áudio e a letra não vão para o backup.'),
      inSpanish('Para esta etapa la canción queda en tu teléfono: el audio y la letra no van al backup.'),
      h('div', { class: 'card' },
        h('p', { lang: 'pt-BR' }, h('strong', {}, '1 · Áudio '), rec.blob ? `✓ ${rec.name}` : `o MP3 de ${song.title} (álbum ${song.album}).`),
        h('label', { class: 'button secondary' }, rec.blob ? 'Trocar o áudio' : 'Carregar o MP3', file),
      ),
      h('div', { class: 'card' },
        h('p', { lang: 'pt-BR' }, h('strong', {}, '2 · Letra '), 'copie a letra em português do site oficial e cole aqui.'),
        h('a', { class: 'button secondary', href: song.lyrics_url, target: '_blank', rel: 'noopener' }, 'Abrir a letra'),
        lyrics, saveLyrics, status,
      ),
    ];
  }

  // ── El ejercicio: reproductor y huecos ──
  function exercise() {
    const ls = lines();
    // Los huecos viven en el teléfono: se dejan en el ejercicio para el corrector y la devolución (checks/cancao.js).
    ex.gaps = ls.flatMap(l => l.gaps.map(g => ({ ...g, line: l.text })));
    const gapSpans = [];
    const verses = ls.map(l => {
      const { nodes, gaps } = withGaps(l.text, gapSpans.length);
      gapSpans.push(...gaps);
      return h('p', { class: 'sentence', lang: 'pt-BR' }, nodes);
    });
    const inputs = gapSpans.map((_, i) => answerInput({ label: `Lacuna ${i + 1}` }));
    const filled = () => inputs.every(x => x.value().trim() !== '');
    const btn = onceButton('Verificar', () => { player.stop(); submit(inputs.map(x => x.value())); }, filled);
    inputs.forEach((x, i) => x.addEventListener('input', () => { gapSpans[i].textContent = x.value() || `(${i + 1})`; btn.refresh(); }));
    const player = makePlayer();
    return [
      player.el,
      h('p', { class: 'muted', lang: 'pt-BR' }, rich(ex.prompt)),
      inSpanish(ex.prompt_es),
      ...verses, ...inputs, btn,
      h('details', { class: 'rule-accordion' }, h('summary', { lang: 'pt-BR' }, 'Trocar o áudio ou a letra'),
        h('button', { type: 'button', class: 'secondary small', onclick: () => { player.stop(); box.replaceChildren(...setup()); } }, 'Abrir a preparação')),
    ];
  }

  function makePlayer() {
    const audio = new Audio();
    const url = URL.createObjectURL(rec.blob);
    audio.src = url;
    let loop = rec.loop ?? {};
    let on = true;
    const status = h('p', { class: 'muted', role: 'status' });
    const sync = () => {
      const ab = loop.a != null ? `A ${fmtTime(loop.a)}${loop.b != null ? ` – B ${fmtTime(loop.b)}` : ''}` : 'sem trecho marcado';
      status.textContent = `${fmtTime(audio.currentTime)} · ${ab}${on ? '' : ' · repetição desligada'}`;
    };
    const mark = which => async () => {
      loop = markLoop(loop, which, audio.currentTime);
      rec = await saveSong(song.id, { loop });
      sync();
    };
    const btn = (label, aria, fn) => h('button', { type: 'button', class: 'secondary small', 'aria-label': aria, onclick: fn }, label);
    const play = btn('▶︎', 'Tocar ou pausar', () => {
      if (audio.paused) {
        if (on && loop.a != null && (audio.currentTime < loop.a || loopBack(loop, on, audio.currentTime))) audio.currentTime = loop.a;
        audio.play().catch(() => {});
      } else audio.pause();
    });
    const repeat = btn('Repetir: sim', 'Repetir o trecho', () => {
      on = !on;
      repeat.textContent = on ? 'Repetir: sim' : 'Repetir: não';
      sync();
    });
    const slow = btn('1×', 'Velocidade', () => {
      audio.playbackRate = audio.playbackRate === 1 ? 0.85 : 1;
      slow.textContent = audio.playbackRate === 1 ? '1×' : '0,85×';
    });
    audio.addEventListener('play', () => { play.textContent = '⏸'; });
    audio.addEventListener('pause', () => { play.textContent = '▶︎'; });
    audio.addEventListener('timeupdate', () => {
      if (loopBack(loop, on, audio.currentTime)) audio.currentTime = loop.a;
      sync();
    });
    const stop = () => {
      audio.pause();
      URL.revokeObjectURL(url);
      window.removeEventListener('hashchange', stop);
    };
    window.addEventListener('hashchange', stop);
    sync();
    const el = h('div', { class: 'card song-player' },
      h('div', { class: 'song-controls' },
        play,
        btn('−5 s', 'Voltar 5 segundos', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); }),
        btn('+5 s', 'Avançar 5 segundos', () => { audio.currentTime += 5; }),
        slow,
        btn('A', 'Marcar o início do trecho', mark('a')),
        btn('B', 'Marcar o fim do trecho', mark('b')),
        repeat,
      ),
      status,
      h('p', { class: 'muted', lang: 'pt-BR' }, 'Toque A quando começar a estrofe e B quando terminar: o trecho se repete.'),
    );
    return { el, stop };
  }

  draw();
}

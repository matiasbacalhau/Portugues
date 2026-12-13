// cancao (etapa 6): fragmento curado por tema (`lines`, `gaps`, `loop`). El audio lo carga el usuario una sola vez
// (media.js); los versos, huecos y tramo A–B automático vienen del currículo, con ajuste oculto A/B por si el archivo es otra edición.
import { h, rich, inSpanish } from '../ui/dom.js';
import { answerInput } from '../ui/inputs.js';
import { onceButton, withGaps } from './common.js';
import { resolveLoopRange, markLoop, loopBack, fmtTime } from '../core/cancao.js';
import { getSong, songAudioBlob, saveAudio, saveLoopOverride, clearLoopOverride } from '../core/media.js';

export async function render(ex, el, { submit }) {
  const { song } = ex;
  let rec = {};
  try { rec = await getSong(song.id); } catch { /* sin IndexedDB: funciona respondiendo fuera */ }

  const player = makePlayer();
  const gapSpans = [];
  const verses = (ex.lines ?? []).map(line => {
    const { nodes, gaps } = withGaps(line, gapSpans.length);
    gapSpans.push(...gaps);
    return h('p', { class: 'sentence', lang: 'pt-BR' }, nodes);
  });
  const inputs = gapSpans.map((_, i) => answerInput({ label: `Lacuna ${i + 1}` }));
  const filled = () => inputs.every(x => x.value().trim() !== '');
  const btn = onceButton('Verificar', () => { player.stop(); submit(inputs.map(x => x.value())); }, filled);
  inputs.forEach((x, i) => x.addEventListener('input', () => {
    gapSpans[i].textContent = x.value() || `(${i + 1})`;
    btn.refresh();
  }));

  el.append(
    player.el,
    h('p', { class: 'muted', lang: 'pt-BR' }, rich(ex.prompt)),
    inSpanish(ex.prompt_es),
    ...verses,
    ...inputs,
    btn,
  );

  function makePlayer() {
    const audio = new Audio();
    audio.preload = 'metadata';
    let url = null;
    let hasAudio = false;
    let loopOn = true;
    let range = resolveLoopRange(0, ex.loop, rec.loops?.[ex.id]);

    const status = h('p', { class: 'muted', role: 'status' });
    const btn = (label, aria, fn) => h('button', { type: 'button', class: 'secondary small', 'aria-label': aria, onclick: fn }, label);

    const playBtn = btn('▶︎', 'Tocar ou pausar', () => {
      if (!hasAudio) return;
      if (audio.paused) {
        if (loopOn && range.end > range.start && (audio.currentTime < range.start || loopBack(range, loopOn, audio.currentTime))) {
          audio.currentTime = range.start;
        }
        audio.play().catch(() => {});
      } else {
        audio.pause();
      }
    });
    const backBtn = btn('−5 s', 'Voltar 5 segundos', () => {
      if (!hasAudio) return;
      audio.currentTime = Math.max(loopOn ? range.start : 0, audio.currentTime - 5);
    });
    const fwdBtn = btn('+5 s', 'Avançar 5 segundos', () => {
      if (!hasAudio) return;
      const cap = audio.duration || range.end || audio.currentTime + 5;
      audio.currentTime = Math.min(cap, audio.currentTime + 5);
    });
    const slowBtn = btn('1×', 'Velocidade', () => {
      const next = audio.playbackRate === 1 ? 0.85 : 1;
      audio.playbackRate = next;
      slowBtn.textContent = next === 1 ? '1×' : '0,85×';
    });
    const repeatBtn = btn('Repetir: sim', 'Repetir o trecho', () => {
      loopOn = !loopOn;
      repeatBtn.textContent = loopOn ? 'Repetir: sim' : 'Repetir: não';
      sync();
    });

    const mark = which => async () => {
      if (!hasAudio) return;
      const next = markLoop(rec.loops?.[ex.id] ?? {}, which, audio.currentTime);
      rec = await saveLoopOverride(song.id, ex.id, next);
      range = resolveLoopRange(audio.duration || 0, ex.loop, rec.loops?.[ex.id]);
      sync();
    };
    const markABtn = btn('A', 'Marcar o início do trecho', mark('a'));
    const markBBtn = btn('B', 'Marcar o fim do trecho', mark('b'));
    const resetBtn = btn('Restaurar padrão', 'Restaurar trecho padrão', async () => {
      rec = await clearLoopOverride(song.id, ex.id);
      range = resolveLoopRange(audio.duration || 0, ex.loop, null);
      if (loopOn && range.start > 0 && hasAudio) audio.currentTime = range.start;
      sync();
    });

    const fileText = document.createTextNode('Carregar áudio');
    const fileInput = h('input', {
      type: 'file',
      class: 'sr-only',
      accept: 'audio/*,.mp3,.m4a,.flac',
      onchange: async e => {
        const f = e.target.files?.[0];
        if (!f) return;
        rec = await saveAudio(song.id, f);
        attachAudio();
        e.target.value = '';
      },
    });
    const fileLabel = h('label', { class: 'button secondary small' }, fileText, fileInput);

    function sync() {
      const disableAudio = !hasAudio;
      for (const b of [playBtn, backBtn, fwdBtn, slowBtn, repeatBtn, markABtn, markBBtn]) b.disabled = disableAudio;
      resetBtn.disabled = disableAudio || !rec.loops?.[ex.id];
      fileText.textContent = hasAudio ? 'Trocar áudio' : 'Carregar áudio';
      if (!hasAudio) {
        status.textContent = `Sem áudio carregado · trecho ${fmtTime(ex.loop.start)}–${fmtTime(ex.loop.end)} (${song.album}, ${song.year}). Carregue o arquivo uma vez ou responda ouvindo fora.`;
        return;
      }
      const modeLabel = range.mode === 'clip'
        ? 'recorte completo'
        : `trecho ${fmtTime(range.start)}–${fmtTime(range.end)}`;
      const tail = loopOn ? modeLabel : `${modeLabel}, sem repetição`;
      status.textContent = `${fmtTime(audio.currentTime)} · ${tail} (${rec.name ?? song.title})`;
    }

    function attachAudio() {
      const blob = songAudioBlob(rec);
      hasAudio = !!blob;
      if (url) { URL.revokeObjectURL(url); url = null; }
      if (blob) {
        url = URL.createObjectURL(blob);
        audio.src = url;
        audio.playbackRate = slowBtn.textContent === '1×' ? 1 : 0.85;
      } else {
        audio.removeAttribute('src');
      }
      range = resolveLoopRange(0, ex.loop, rec.loops?.[ex.id]);
      sync();
    }

    audio.addEventListener('play', () => { playBtn.textContent = '⏸'; });
    audio.addEventListener('pause', () => { playBtn.textContent = '▶︎'; });
    audio.addEventListener('loadedmetadata', () => {
      range = resolveLoopRange(audio.duration, ex.loop, rec.loops?.[ex.id]);
      if (loopOn && range.start > 0) audio.currentTime = range.start;
      sync();
    });
    audio.addEventListener('timeupdate', () => {
      if (loopBack(range, loopOn, audio.currentTime)) audio.currentTime = range.start;
      sync();
    });

    const stop = () => {
      audio.pause();
      if (url) { URL.revokeObjectURL(url); url = null; }
      window.removeEventListener('hashchange', stop);
    };
    window.addEventListener('hashchange', stop);

    attachAudio();

    const playerEl = h('div', { class: 'card song-player' },
      h('div', { class: 'song-controls' }, playBtn, backBtn, fwdBtn, slowBtn, repeatBtn, fileLabel),
      status,
      h('details', { class: 'rule-accordion' },
        h('summary', { lang: 'pt-BR' }, 'Ajustar trecho (outra edição)'),
        h('p', { class: 'muted', lang: 'pt-BR' }, 'Se o seu arquivo for de outra gravação ou ao vivo, marque A e B ou restaure o trecho padrão.'),
        h('div', { class: 'song-controls' }, markABtn, markBBtn, resetBtn,
          h('a', { class: 'button secondary small', href: song.lyrics_url, target: '_blank', rel: 'noopener' }, 'Ver letra oficial')),
      ),
    );
    return { el: playerEl, stop };
  }
}

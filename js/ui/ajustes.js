import { h, applyTheme } from './dom.js';
import { collectSongs, matchSongFile } from '../core/cancao.js';
import { listAudioIds, saveAudio, deleteAudio } from '../core/media.js';

// En iOS el menú Compartir es la forma fiable de guardar un archivo; en otros navegadores, descarga directa.
async function saveFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default async function ajustes(el, { store, content }) {
  const meta = await store.get('meta');
  const status = h('p', { class: 'status', role: 'status' });
  const last = meta?.lastBackupAt ? new Date(meta.lastBackupAt).toLocaleString('es-AR') : 'nunca';

  const exportar = async () => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      await saveFile(`portugues-backup-${date}.json`, await store.exportAll());
      await store.markBackup();
      status.className = 'status ok';
      status.textContent = 'Backup exportado.';
    } catch (e) {
      status.className = 'status bad';
      status.textContent = e.name === 'AbortError' ? 'Exportación cancelada.' : `No se pudo exportar: ${e.message}`;
    }
  };

  const importar = async e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('Importar reemplaza todo el progreso actual por el del backup. ¿Seguir?')) {
      e.target.value = '';
      return;
    }
    try {
      await store.importAll(await file.text());
      applyTheme((await store.get('settings'))?.theme);
      status.className = 'status ok';
      status.textContent = 'Backup importado.';
    } catch (err) {
      status.className = 'status bad';
      status.textContent = err.message;
    }
    e.target.value = '';
  };

  const settings = (await store.get('settings')) ?? {};
  const saveSetting = patch => store.update(['settings'], v => ({ settings: { ...(v.settings ?? {}), ...patch } }));
  const name = h('input', { id: 'name', type: 'text', value: settings.name ?? '', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false',
    onchange: e => saveSetting({ name: e.target.value.trim() }) });

  const theme = h('select', {
    id: 'theme',
    onchange: e => {
      applyTheme(e.target.value);
      return saveSetting({ theme: e.target.value });
    },
  },
  h('option', { value: 'light', selected: settings.theme !== 'dark' }, 'Claro'),
  h('option', { value: 'dark', selected: settings.theme === 'dark' }, 'Oscuro'));

  const grammarToken = h('input', {
    id: 'grammar-token',
    type: 'password',
    value: settings.grammarToken ?? '',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'Opcional (APP_TOKEN del Worker)',
    onchange: e => saveSetting({ grammarToken: e.target.value.trim() }),
  });

  const customWordsArea = h('textarea', {
    id: 'custom-words',
    rows: 4,
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    placeholder: 'Ej: Córdoba, Matías, La Plata',
    onchange: e => {
      const words = e.target.value
        .split(/[\n,]+/)
        .map(w => w.trim())
        .filter(Boolean);
      return saveSetting({ customWords: words });
    },
  });
  customWordsArea.value = (settings.customWords ?? []).join('\n');

  const reportsStatus = h('p', { class: 'status', role: 'status' });
  const exportarReportes = async () => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      await saveFile(`portugues-reportes-${date}.json`, JSON.stringify({ reports: (await store.get('reports')) ?? [] }, null, 2));
      reportsStatus.className = 'status ok';
      reportsStatus.textContent = 'Reportes exportados.';
    } catch (e) {
      reportsStatus.className = 'status bad';
      reportsStatus.textContent = e.name === 'AbortError' ? 'Exportación cancelada.' : `No se pudo exportar: ${e.message}`;
    }
  };

  const songs = content ? collectSongs((await content()).units) : [];
  let audioIds = new Set();
  try { audioIds = await listAudioIds(); } catch { /* sin IndexedDB */ }
  const songsCount = h('p', { class: 'muted' });
  const songsStatus = h('p', { class: 'status', role: 'status' });
  const songsList = h('div', {});
  const renderSongs = () => {
    songsCount.textContent = `${audioIds.size} / ${songs.length} canciones cargadas en este dispositivo (fuera del backup).`;
    songsList.replaceChildren(...songs.map(s => {
      const has = audioIds.has(s.id);
      return h('div', { class: 'song-row' },
        h('span', { lang: 'pt-BR' }, has ? `✓ ${s.title} (${s.album})` : `${s.title} (${s.album})`),
        has && h('button', {
          type: 'button',
          class: 'secondary small',
          onclick: async () => {
            await deleteAudio(s.id);
            audioIds.delete(s.id);
            renderSongs();
          },
        }, 'Quitar'),
      );
    }));
  };
  renderSongs();
  const bulkInput = h('input', {
    id: 'bulk-songs',
    type: 'file',
    class: 'sr-only',
    multiple: true,
    accept: 'audio/*,.mp3,.m4a,.flac',
    onchange: async e => {
      const files = [...(e.target.files ?? [])];
      if (!files.length) return;
      let matched = 0;
      const unmatched = [];
      for (const file of files) {
        const song = matchSongFile(file.name, songs);
        if (song) {
          await saveAudio(song.id, file);
          audioIds.add(song.id);
          matched++;
        } else {
          unmatched.push(file.name);
        }
      }
      renderSongs();
      songsStatus.className = unmatched.length ? 'status' : 'status ok';
      songsStatus.textContent = unmatched.length
        ? `${matched} cargada(s) · ${unmatched.length} sin coincidencia: ${unmatched.join(', ')}`
        : `${matched} canción(es) cargada(s).`;
      e.target.value = '';
    },
  });

  el.append(
    h('h1', {}, 'Ajustes'),
    h('div', { class: 'card' },
      h('label', { for: 'name' }, 'Tu nombre'),
      name,
    ),
    h('div', { class: 'card' },
      h('label', { for: 'theme' }, 'Modo'),
      theme,
    ),
    h('div', { class: 'card' },
      h('h2', {}, 'Palabras aceptadas'),
      h('p', { class: 'muted' }, 'Nombres propios, lugares o palabras que el corrector no debe marcar como error de ortografía (separadas por coma o renglón). Se suman a los nombres y lugares del curso sin distinguir mayúsculas ni tildes.'),
      h('label', { for: 'custom-words' }, 'Tus palabras y nombres:'),
      customWordsArea,
    ),
    h('div', { class: 'card' },
      h('h2', {}, 'Corrector de gramática (IA)'),
      h('p', { class: 'muted' }, 'Clave personal para usar tu Worker con Claude/Gemini. Si queda vacía, la app corrige gratis solo con LanguageTool.'),
      h('label', { for: 'grammar-token' }, 'Clave del Worker (APP_TOKEN):'),
      grammarToken,
    ),
    h('div', { class: 'card' },
      h('h2', {}, 'Canções (áudio local)'),
      songsCount,
      h('label', { class: 'button secondary', for: 'bulk-songs' }, 'Cargar varias canciones', bulkInput),
      songsStatus,
      h('details', { class: 'rule-accordion' },
        h('summary', {}, 'Ver listado de canciones'),
        songsList,
      ),
    ),
    h('div', { class: 'card' },
      h('h2', {}, 'Backup'),
      h('p', { class: 'muted' }, `Último backup: ${last}. El progreso vive solo en este dispositivo.`),
      h('button', { type: 'button', onclick: exportar }, 'Exportar backup'),
      h('label', { class: 'button secondary', for: 'import' },
        'Importar backup (.json)',
        h('input', { id: 'import', type: 'file', class: 'sr-only', accept: 'application/json,.json', onchange: importar }),
      ),
      status,
    ),
    h('div', { class: 'card' },
      h('h2', {}, 'Reportes'),
      h('p', { class: 'muted' }, 'Los ejercicios que marcaste con ⚑. El archivo no incluye tu progreso.'),
      h('button', { type: 'button', onclick: exportarReportes }, 'Exportar reportes ⚑'),
      reportsStatus,
    ),
    h('a', { class: 'button secondary', href: '#/pruebas' }, 'Pruebas del iPhone'),
    h('p', { class: 'muted' }, 'Pictogramas: ', h('a', { href: 'https://openmoji.org', target: '_blank', rel: 'noopener' }, 'OpenMoji'), ' (CC BY-SA 4.0)'),
  );
}

import { test } from 'node:test';
import assert from 'node:assert/strict';

function mockDom(win = {}) {
  const mk = (tag) => {
    const node = {
      tag,
      attrs: {},
      children: [],
      value: '',
      append(...c) { this.children.push(...c); },
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener() {},
      querySelectorAll: () => [],
    };
    return node;
  };
  globalThis.document = {
    createElement: mk,
    createElementNS: (_ns, tag) => mk(tag),
    createDocumentFragment: () => mk('#fragment'),
  };
  globalThis.window = win;
  return { mk, restore() { delete globalThis.document; delete globalThis.window; } };
}

test('answerInput: pone lang="pt-BR" en el campo y normaliza value() a NFC', async () => {
  const { restore } = mockDom();
  try {
    const { answerInput } = await import('../js/ui/inputs.js');
    const root = answerInput({ label: 'Sua resposta' });
    const field = root.children.find((c) => c.tag === 'input');
    assert.equal(field.attrs.lang, 'pt-BR');
    field.value = 'você'.normalize('NFD');
    assert.equal(root.value(), 'você'.normalize('NFC'));
  } finally {
    restore();
  }
});

test('listenButton: usa SVG accesible (aria-hidden) en vez de emoji 🔊', async () => {
  const { restore } = mockDom({ speechSynthesis: {} });
  try {
    const { listenButton } = await import('../js/ui/inputs.js');
    const btn = listenButton('Bom dia');
    const flat = JSON.stringify(btn);
    assert.ok(!flat.includes('🔊'), 'no debe usar emoji 🔊');
    const svg = btn.children.find((c) => c?.tag === 'svg');
    assert.ok(svg, 'debe contener un <svg>');
    assert.equal(svg.attrs['aria-hidden'], 'true');
  } finally {
    restore();
  }
});

test('pares UI: sin speechSynthesis no renderiza botones de audio rotos', async () => {
  const { mk, restore } = mockDom();
  try {
    const { render } = await import('../js/exercises/pares.js');
    const el = mk('div');
    const ex = { id: 'p1', type: 'pares', tag: 'a1.som.nasal', pair: [{ pt: 'pão', es: 'pan' }, { pt: 'pau', es: 'palo' }] };
    render(ex, el, { submit() {} });
    const flat = JSON.stringify(el);
    assert.ok(!flat.includes('"class":"listen"'), 'sin speechSynthesis no debe mostrar botón listen');
  } finally {
    restore();
  }
});

test('cancao UI: el estado nunca encadena dos o más puntos medios (Gate 63) y el input file queda en .button', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.button:has(> input:focus-visible)'), 'app.css debe dar foco visible al label.button de archivos');
  assert.ok(css.includes('.song-player:has(details[open])'), 'app.css debe soltar sticky cuando abre el acordeón A/B');

  const listeners = {};
  globalThis.Audio = class {
    constructor() { this.paused = true; this.currentTime = 26; this.duration = 120; this.playbackRate = 1; }
    addEventListener(ev, fn) { listeners[ev] = fn; }
    removeAttribute() {}
    pause() {}
  };
  const { mk, restore } = mockDom({ addEventListener() {}, removeEventListener() {} });
  globalThis.document.createTextNode = (t) => ({ tag: '#text', textContent: t });
  try {
    const { render } = await import('../js/exercises/cancao.js');
    const el = mk('div');
    const ex = {
      id: 'c1', type: 'cancao', tag: 'a1.contr.em',
      prompt: 'Ouça.', prompt_es: 'Escuchá.',
      lines: ['Eis ___ praça'], gaps: [{ tag: 'a1.contr.em', answers: ['na'] }],
      loop: { start: 26, end: 46 },
      song: { id: 's1', title: 'A volta do malandro', album: 'Malandro', year: 1985, lyrics_url: 'https://x' },
    };
    await render(ex, el, { submit() {} });
    const player = el.children[0];
    const status = player.children.find((c) => c?.attrs?.role === 'status');
    assert.ok((status.textContent.match(/·/g) ?? []).length <= 1, `demasiados puntos medios: ${status.textContent}`);
  } finally {
    delete globalThis.Audio;
    restore();
  }
});

test('ficha UI: usa h2 embebida en el runner y h1 en la vista independiente #/ficha', async () => {
  const { restore } = mockDom();
  try {
    const { renderFicha } = await import('../js/ui/ficha.js');
    const inline = renderFicha({ ficha: { short: ['Regra'] } }, 'Artigos');
    const page = renderFicha({ ficha: { short: ['Regra'] } }, 'Artigos', { heading: 'h1' });
    assert.equal(inline.children[0].tag, 'h2');
    assert.equal(page.children[0].tag, 'h1');
  } finally {
    restore();
  }
});

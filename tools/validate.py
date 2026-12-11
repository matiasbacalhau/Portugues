"""Valida el contenido compilado (data/*.json): tags, ids, mínimos por escalón y léxico."""
import json
import os
import sys
import unicodedata

ROOT = os.path.join(os.path.dirname(__file__), '..')
MINIMOS = {1: 10, 2: 14, 3: 12, 4: 14}
STEP_NAMES = {2: 'Reconhecer', 5: 'Escrever livremente'}
CLOSED_TYPES = ('gap', 'choice', 'order', 'transform', 'translate', 'spot-error', 'dictation', 'detective')
SONG_CAMPOS = ['id', 'title', 'artist', 'album', 'year', 'lyrics_url']
LEXICO_CAMPOS = ['lemma', 'pos', 'es', 'field', 'freq', 'level']


def count_items(ex):
    """Ítems que aporta un ejercicio (tabla de la Tarea 6)."""
    t = ex.get('type')
    if t == 'situation':
        return len(ex.get('gaps', []))
    if t == 'cancao':
        return len(ex.get('gaps', []))
    if t == 'reading':
        return len(ex.get('questions', []))
    if t == 'detective':
        return 1 + len(ex.get('apply', []))
    return 1


def tags_de(ex):
    """Todos los tags que usa un ejercicio, incluidos los de gaps, preguntas y apply internos."""
    out = [ex['tag']] if ex.get('tag') else []
    for sub in ex.get('gaps', []) + ex.get('questions', []) + ex.get('apply', []):
        if sub.get('tag'):
            out.append(sub['tag'])
    return out


def _pick_example_ok(tag_info, dims):
    keys = list((dims or {}).keys())
    if not keys:
        return True
    for ex in tag_info.get('examples', []):
        ed = ex.get('dims', {})
        shared = [k for k in keys if k in ed]
        if shared and all(ed[k] != dims[k] for k in shared):
            return True
    return False


def hay_ciclo(tags):
    estado = {}

    def visita(t):
        if estado.get(t) == 1:
            return True
        if estado.get(t) == 2 or t not in tags:
            return False
        estado[t] = 1
        if any(visita(r) for r in tags[t].get('requires', [])):
            return True
        estado[t] = 2
        return False

    return any(visita(t) for t in tags)


def validar_curriculum(cur, errs):
    tags = cur.get('tags', {})
    for t, info in tags.items():
        for r in info.get('requires', []):
            if r not in tags:
                errs.append(f'curriculum: {t} requiere un tag inexistente: {r}')
    if hay_ciclo(tags):
        errs.append('curriculum: ciclo en los requires')


def validar_lexico(lex, errs):
    for i, w in enumerate(lex):
        nombre = w.get('lemma', f'#{i}')
        campos = LEXICO_CAMPOS + (['article', 'plural'] if w.get('pos') == 'noun' else [])
        for c in campos:
            if c not in w:
                errs.append(f'lexicon: {nombre} no tiene {c}')


def validar_imagenes(lex, images, credits, errs):
    """Cada `image` del léxico tiene su SVG, y cada SVG copiado tiene su crédito (OpenMoji pide atribución)."""
    for w in lex:
        if w.get('image') and f'{w["image"]}.svg' not in images:
            errs.append(f'lexicon: {w["lemma"]} usa la imagen {w["image"]}, pero falta images/openmoji/{w["image"]}.svg')
    creditados = {c.get('file') for c in credits}
    for f in sorted(f for f in set(images) - creditados if f.endswith('.svg')):  # LICENSE.txt no es una imagen
        errs.append(f'images/openmoji/{f} no tiene entrada en credits.json')


def validar_ltmap(lt, tags, errs):
    for rid, r in lt.get('rules', {}).items():
        if r.get('tag') and r['tag'] not in tags:
            errs.append(f'lt-map: la regla {rid} usa un tag inexistente: {r["tag"]}')
    for cid, c in lt.get('llm_categories', {}).items():
        if c.get('tag') and c['tag'] not in tags:
            errs.append(f'lt-map: la categoría {cid} usa un tag inexistente: {c["tag"]}')
        for campo in ('es', 'hint'):
            if not c.get(campo):
                errs.append(f'lt-map: la categoría {cid} no tiene {campo}')
    vistas = set()
    for w in lt.get('accepted_words', []):
        # LanguageTool marca de a una palabra: "Buenos Aires" nunca coincidiría.
        if ' ' in w.strip():
            errs.append(f'lt-map: la palabra aceptada "{w}" tiene que ser una sola palabra')
        clave = unicodedata.normalize('NFC', w).lower()
        if clave in vistas:
            errs.append(f'lt-map: palabra aceptada repetida: {w}')
        vistas.add(clave)


def validar_ejercicio(ex, tags, ids, errs):
    eid = ex.get('id')
    if not eid:
        errs.append(f'ejercicio sin id (tipo {ex.get("type")})')
    elif eid in ids:
        errs.append(f'id repetido: {eid}')
    ids.add(eid)
    if ex.get('reviewed') is not True:
        errs.append(f'{eid}: falta reviewed: true')
    for t in tags_de(ex):
        if t not in tags:
            errs.append(f'{eid}: tag inexistente: {t}')
    et = ex.get('type')
    if et in CLOSED_TYPES and not ex.get('tag'):
        errs.append(f'{eid}: falta tag en ejercicio {et}')
    if et == 'order':
        chunks = ex.get('chunks', [])
        if chunks in ex.get('answers', []):
            errs.append(f'{eid}: chunks ya viene resuelto en answers')
        for ans in ex.get('answers', []):
            for c in ans:
                if c not in chunks:
                    errs.append(f'{eid}: la respuesta usa "{c}", que no está en chunks')
    elif et == 'situation':
        holes = sum(b.get('text', '').count('___') for b in ex.get('bubbles', []))
        gaps = ex.get('gaps', [])
        if holes != len(gaps):
            errs.append(f'{eid}: situation tiene {holes} huecos y {len(gaps)} gaps')
        for i, g in enumerate(gaps):
            if not (g.get('tag') or ex.get('tag')):
                errs.append(f'{eid}: gaps[{i}] sin tag')
    elif et == 'reading':
        for i, q in enumerate(ex.get('questions', [])):
            if not (q.get('tag') or ex.get('tag')):
                errs.append(f'{eid}: questions[{i}] sin tag')
    elif et == 'detective':
        for i, e in enumerate(ex.get('examples', [])):
            hl = e.get('highlight')
            if hl and hl not in e.get('pt', ''):
                errs.append(f'{eid}: examples[{i}].highlight "{hl}" no está en pt')
        for i, a in enumerate(ex.get('apply', [])):
            if not (a.get('tag') or ex.get('tag')):
                errs.append(f'{eid}: apply[{i}] sin tag')
    elif et == 'spot-error':
        w = ex.get('wrong')
        if not isinstance(w, int) or isinstance(w, bool) or w < 0 or w >= len(ex.get('tokens', [])):
            errs.append(f'{eid}: wrong ({w}) fuera de rango en tokens')
    for sub in ex.get('gaps', []) + ex.get('apply', []) + [ex]:
        sub_tag = sub.get('tag') or ex.get('tag')
        if sub_tag in tags and sub.get('dims') and not _pick_example_ok(tags[sub_tag], sub['dims']):
            errs.append(f'{eid}: dims {sub["dims"]} sin ejemplo contrastante en {sub_tag}')


def validar_templates(templates, lexicon, errs):
    cubiertos = set()
    for t in templates:
        slot = t.get('slot', {})
        if slot.get('pos') == 'noun':
            cubiertos.update(slot.get('fields', []))
    faltan = sorted({w['field'] for w in lexicon if w.get('pos') == 'noun' and w.get('article')} - cubiertos)
    if faltan:
        errs.append(f'templates: campos de sustantivos sin plantilla: {", ".join(faltan)}')


def _es_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def validar_escalon(tid, s, errs, allowed_tags=None, all_tags=None):
    n = s.get('n')
    if n in STEP_NAMES and s.get('name') != STEP_NAMES[n]:
        errs.append(f'{tid}: escalón {n} debe llamarse "{STEP_NAMES[n]}" (dice "{s.get("name")}")')
    exs = s.get('exercises', [])
    if n in MINIMOS:
        items = sum(count_items(e) for e in exs if not e.get('reserve')) + s.get('generated', 0)
        if items < MINIMOS[n]:
            errs.append(f'{tid}: escalón {n} tiene {items} ítems sin reserva y necesita {MINIMOS[n]}')
        if sum(e.get('type') == 'choice' for e in exs) > 3:
            errs.append(f'{tid}: escalón {n} tiene más de 3 choice (spec §5.5)')
    elif n == 5:
        tipos = [e.get('type') for e in exs]
        if tipos.count('writing-guided') != 2 or tipos.count('writing-free') != 1:
            errs.append(f'{tid}: escalón 5 necesita 2 writing-guided y 1 writing-free')
    elif n == 6:
        # La canción: fragmento breve curado (máx. 6 versos con huecos) + tramo [start, end]; nunca letra completa.
        canciones = [e for e in exs if e.get('type') == 'cancao']
        if len(canciones) != 1:
            errs.append(f'{tid}: escalón 6 necesita exactamente una cancao')
        for e in canciones:
            eid = e.get('id')
            song = e.get('song', {})
            faltan = [k for k in SONG_CAMPOS if not song.get(k)]
            if faltan:
                errs.append(f'{eid}: a song le falta {", ".join(faltan)}')
            if 'lyrics' in e:
                errs.append(f'{eid}: la letra completa no va en el contenido (derechos de autor)')
            if 'targets' in e:
                errs.append(f'{eid}: cancao ya no usa targets; usar lines, gaps y loop')
            lines = e.get('lines')
            if not isinstance(lines, list) or not lines or any(not isinstance(l, str) or not l for l in lines):
                errs.append(f'{eid}: lines necesita una lista no vacía de versos')
                lines = []
            elif len(lines) > 6:
                errs.append(f'{eid}: fragmento con demasiados versos ({len(lines)}, máx. 6 por derechos de autor)')
            gaps = e.get('gaps')
            holes = sum(l.count('___') for l in lines)
            if not isinstance(gaps, list) or not gaps:
                errs.append(f'{eid}: gaps necesita al menos un hueco')
                gaps = []
            elif holes != len(gaps):
                errs.append(f'{eid}: cancao tiene {holes} huecos y {len(gaps)} gaps')
            for i, g in enumerate(gaps):
                ans = g.get('answers')
                if not isinstance(ans, list) or not ans or any(not isinstance(a, str) or not a for a in ans):
                    errs.append(f'{eid}: gaps[{i}] necesita answers no vacío')
                gt = g.get('tag') or e.get('tag')
                if not gt:
                    errs.append(f'{eid}: gaps[{i}] sin tag')
                elif allowed_tags is not None and (all_tags is None or gt in all_tags) and gt not in allowed_tags:
                    errs.append(f'{eid}: tag futuro en cancao: {gt}')
            loop = e.get('loop')
            if not isinstance(loop, dict) or not _es_num(loop.get('start')) or not _es_num(loop.get('end')) or loop['start'] < 0 or loop['start'] >= loop['end']:
                errs.append(f'{eid}: loop necesita start y end numéricos con 0 <= start < end')


def validar_unidades(units, tags, errs, curriculum_topics=None):
    ids = set()
    tags_por_tema = {t.get('topic'): set(t.get('tags', [])) for u in units.values() for t in u.get('topics', []) if t.get('topic')}
    orden_cur = [t.get('id') for t in (curriculum_topics or []) if t.get('id')]
    acumulados = {}
    vistos = set()
    for tid_cur in orden_cur:
        vistos = vistos | tags_por_tema.get(tid_cur, set())
        acumulados[tid_cur] = vistos
    for uid, unit in units.items():
        for topic in unit.get('topics', []):
            tid = topic.get('topic')
            allowed_tags = acumulados.get(tid, set(topic.get('tags', [])))
            for t in topic.get('tags', []):
                if t not in tags:
                    errs.append(f'{tid}: tag inexistente: {t}')
            for s in topic.get('steps', []):
                for ex in s.get('exercises', []):
                    validar_ejercicio(ex, tags, ids, errs)
                if not topic.get('draft'):
                    validar_escalon(tid, s, errs, allowed_tags=allowed_tags, all_tags=tags)
            # 5 escalones; si el tema tiene canción (id 6), va antes de la escritura (5), que siempre es la última.
            ns = [s.get('n') for s in topic.get('steps', [])]
            if not topic.get('draft') and ns not in ([1, 2, 3, 4, 5], [1, 2, 3, 4, 6, 5]):
                errs.append(f'{tid}: necesita los escalones 1 a 5 (y la canción, 6, justo antes de la escritura)')


def validate(data):
    errs = []
    cur = data.get('curriculum', {})
    tags = cur.get('tags', {})
    validar_curriculum(cur, errs)
    validar_lexico(data.get('lexicon', []), errs)
    if 'images' in data:
        validar_imagenes(data.get('lexicon', []), data['images'], data.get('credits', []), errs)
    validar_ltmap(data.get('ltMap', {}), tags, errs)
    if data.get('templates'):
        validar_templates(data['templates'], data.get('lexicon', []), errs)
    validar_unidades(data.get('units', {}), tags, errs, curriculum_topics=cur.get('topics', []))
    return errs


def cargar(path):
    with open(os.path.join(ROOT, 'data', path), encoding='utf-8') as f:
        return json.load(f)


def main():
    cur = cargar('curriculum.json')
    units = {}
    for t in cur['topics']:
        u = t.get('unit')
        if u and u not in units:
            nivel, num = u.split('.')
            units[u] = cargar(f'levels/{nivel}/unit-{num[1:]}.json')
    errs = validate({'curriculum': cur, 'lexicon': cargar('lexicon.json'), 'ltMap': cargar('lt-map.json'),
                     'templates': cargar('templates.json'), 'units': units,
                     'credits': cargar('credits.json'), 'images': sorted(os.listdir(os.path.join(ROOT, 'images', 'openmoji')))})
    for e in errs:
        print(e)
    if errs:
        sys.exit(1)
    print('validate: ok')


if __name__ == '__main__':
    main()

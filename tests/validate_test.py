import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
from validate import count_items, validate  # noqa: E402

MINIMOS = {1: 10, 2: 14, 3: 12, 4: 14}


def gap(i, tag='a1.nom.mask', **kw):
    return {'id': f'g{i}', 'type': 'gap', 'tag': tag, 'context': 'x', 'text': 'Das ist ___.',
            'answers': ['der'], 'reviewed': True, **kw}


STEP_NAMES = {1: 'Explorar', 2: 'Reconhecer', 3: 'Produzir', 4: 'Combinar', 5: 'Escrever livremente'}


def step(n, items, **kw):
    if n == 5:
        ex = [{'id': f'w{i}', 'type': t, 'reviewed': True} for i, t in
              enumerate(['writing-guided', 'writing-guided', 'writing-free'])]
    else:
        ex = [gap(f'{n}-{i}') for i in range(items)]
    return {'n': n, 'name': STEP_NAMES[n], 'scene': {'title': 't', 'context': 'c'}, 'exercises': ex, **kw}


def minimo():
    steps = [step(n, MINIMOS.get(n, 0)) for n in range(1, 6)]
    return {
        'curriculum': {
            'levels': ['A1'],
            'topics': [{'id': 'a1.u1.t1', 'level': 'A1', 'unit': 'a1.u01', 'title': 'T'}],
            'tags': {
                'a1.nom.mask': {'title': 'Nom m', 'requires': [], 'orthographic': False},
                'a1.akk.mask': {'title': 'Akk m', 'requires': ['a1.nom.mask'], 'orthographic': False},
            },
        },
        'lexicon': [{'lemma': 'Löffel', 'pos': 'noun', 'article': 'der', 'plural': 'Löffel',
                     'es': 'cuchara', 'field': 'kueche', 'freq': 2, 'level': 'A1'}],
        'ltMap': {'rules': {'R': {'tag': 'a1.nom.mask', 'es': 'x'}}, 'categories': {}, 'notice_categories': []},
        'templates': [],
        'units': {'a1.u01': {'id': 'a1.u01', 'topics': [
            {'topic': 'a1.u1.t1', 'tags': ['a1.nom.mask'], 'steps': steps}]}},
    }


def ejercicios(d, n):
    return d['units']['a1.u01']['topics'][0]['steps'][n - 1]['exercises']


class ValidateTest(unittest.TestCase):
    def assertError(self, d, *needles):
        errs = validate(d)
        self.assertTrue(any(all(n in e for n in needles) for e in errs), errs)

    def test_ok(self):
        self.assertEqual(validate(minimo()), [])

    def test_tag_inexistente(self):
        d = minimo()
        ejercicios(d, 1)[0]['tag'] = 'a1.zzz'
        self.assertError(d, 'a1.zzz')

    def test_requires_ciclo(self):
        d = minimo()
        d['curriculum']['tags']['a1.nom.mask']['requires'] = ['a1.akk.mask']
        self.assertError(d, 'ciclo')

    def test_sin_reviewed(self):
        d = minimo()
        del ejercicios(d, 1)[0]['reviewed']
        self.assertError(d, 'reviewed')

    def test_id_repetido(self):
        d = minimo()
        ejercicios(d, 2)[0]['id'] = ejercicios(d, 1)[0]['id']
        self.assertError(d, 'repetido', 'g1-0')

    def test_order_respuesta_con_chunk_ajeno(self):
        d = minimo()
        ejercicios(d, 2)[0] = {'id': 'o1', 'type': 'order', 'tag': 'a1.nom.mask', 'reviewed': True,
                               'chunks': ['Die', 'Katze'], 'answers': [['Die', 'Hund']]}
        self.assertError(d, 'o1', 'Hund')

    def test_escalon_sin_items_suficientes(self):
        d = minimo()
        del ejercicios(d, 2)[9:]
        self.assertError(d, 'escalón 2', '14')

    def test_reserva_no_cuenta(self):
        d = minimo()
        ejercicios(d, 2)[0]['reserve'] = True
        self.assertError(d, 'escalón 2', '14')

    def test_generated_suma(self):
        d = minimo()
        s = d['units']['a1.u01']['topics'][0]['steps'][2]
        del s['exercises'][10:]
        s['generated'] = 4
        self.assertEqual(validate(d), [])

    def test_draft_saltea_minimos(self):
        d = minimo()
        t = d['units']['a1.u01']['topics'][0]
        t['draft'] = True
        t['steps'] = []
        self.assertEqual(validate(d), [])

    def test_escalon_5_escrituras(self):
        d = minimo()
        ejercicios(d, 5)[0]['type'] = 'writing-free'
        self.assertError(d, 'escalón 5')

    def test_escalon_6_cancion(self):
        cancion = {
            'id': 'c', 'type': 'cancao', 'tag': 'a1.nom.mask', 'reviewed': True,
            'song': {'id': 's', 'title': 'T', 'artist': 'A', 'album': 'B', 'year': 1971, 'lyrics_url': 'https://x'},
            'loop': {'start': 13, 'end': 32},
            'lines': ['Das ist ___ Tisch'],
            'gaps': [{'tag': 'a1.nom.mask', 'answers': ['der']}],
        }
        d = minimo()
        steps = d['units']['a1.u01']['topics'][0]['steps']
        steps.insert(len(steps) - 1, {'n': 6, 'name': 'c', 'scene': {'title': 't'}, 'exercises': [cancion]})
        self.assertEqual(validate(d), [])
        cancion['gaps'][0]['tag'] = 'a1.otro'
        self.assertError(d, 'tag inexistente: a1.otro')
        # Un tag que existe en el currículo pero pertenece a un tema futuro no puede evaluarse aquí
        d['curriculum']['topics'].append({'id': 'a1.u1.t2', 'level': 'A1', 'unit': 'a1.u01', 'title': 'T2'})
        d['units']['a1.u01']['topics'].append({'topic': 'a1.u1.t2', 'tags': ['a1.akk.mask'], 'draft': True, 'steps': []})
        cancion['gaps'][0]['tag'] = 'a1.akk.mask'
        self.assertError(d, 'tag futuro en cancao: a1.akk.mask')
        cancion['gaps'][0]['tag'] = 'a1.nom.mask'
        cancion['lyrics'] = 'la letra entera'
        self.assertError(d, 'derechos de autor')
        del cancion['lyrics']
        cancion['lines'] = ['a ___'] * 7
        self.assertError(d, 'demasiados versos')
        cancion['lines'] = ['Das ist ___ ___']
        self.assertError(d, '2 huecos y 1 gaps')
        cancion['lines'] = ['Das ist ___ Tisch']
        cancion['loop'] = {'start': 30, 'end': 10}
        self.assertError(d, '0 <= start < end')
        cancion['loop'] = {'start': 13, 'end': 32}
        del cancion['song']['lyrics_url']
        self.assertError(d, 'lyrics_url')
        cancion['song']['lyrics_url'] = 'https://x'
        steps.append(steps.pop(-2))  # la canción después de la escritura
        self.assertError(d, 'justo antes de la escritura')

    def test_ltmap_tag_inexistente(self):
        d = minimo()
        d['ltMap']['rules']['R']['tag'] = 'a1.nada'
        self.assertError(d, 'a1.nada')

    def test_ltmap_categoria_llm(self):
        d = minimo()
        d['ltMap']['llm_categories'] = {'X': {'tag': 'a1.nada', 'es': 'x', 'hint': 'h'}, 'Y': {'es': 'y'}}
        self.assertError(d, 'a1.nada')
        self.assertError(d, 'Y no tiene hint')

    def test_ltmap_palabras_aceptadas(self):
        d = minimo()
        d['ltMap']['accepted_words'] = ['Matías', 'matías', 'Buenos Aires']
        self.assertError(d, 'repetida', 'matías')
        self.assertError(d, 'una sola palabra', 'Buenos Aires')

    def test_lexico_sin_campo(self):
        d = minimo()
        del d['lexicon'][0]['field']
        self.assertError(d, 'field')

    def test_lexico_sustantivo_sin_articulo(self):
        d = minimo()
        del d['lexicon'][0]['article']
        self.assertError(d, 'article')

    def test_imagen_sin_svg(self):
        d = minimo()
        d['lexicon'][0]['image'] = '1F944'
        d['images'] = []
        d['credits'] = []
        self.assertError(d, 'Löffel', '1F944.svg')

    def test_imagen_con_svg_y_credito(self):
        d = minimo()
        d['lexicon'][0]['image'] = '1F944'
        d['images'] = ['1F944.svg']
        d['credits'] = [{'file': '1F944.svg'}]
        self.assertEqual(validate(d), [])

    def test_svg_sin_credito(self):
        d = minimo()
        d['images'] = ['1F944.svg']
        d['credits'] = []
        self.assertError(d, '1F944.svg', 'credits')

    def test_licencia_no_es_un_svg_sin_credito(self):
        d = minimo()
        d['images'] = ['LICENSE.txt']
        d['credits'] = []
        self.assertEqual(validate(d), [])

    def test_mas_de_3_choice(self):
        d = minimo()
        for i in range(4):
            ejercicios(d, 2)[i] = {'id': f'c{i}', 'type': 'choice', 'tag': 'a1.nom.mask', 'reviewed': True,
                                   'prompt': 'p', 'options': [{'text': 'a', 'correct': True}, {'text': 'b'}]}
        self.assertError(d, 'choice')

    def test_tag_dentro_de_situation_y_reading(self):
        d = minimo()
        ejercicios(d, 2)[0] = {'id': 's1', 'type': 'situation', 'reviewed': True,
                               'scene': {}, 'bubbles': [], 'gaps': [{'tag': 'a1.malo', 'answers': ['x']}]}
        ejercicios(d, 2)[1] = {'id': 'r1', 'type': 'reading', 'reviewed': True, 'title': 't', 'text': 't',
                               'questions': [{'tag': 'a1.peor', 'answers': ['x']}]}
        self.assertError(d, 'a1.malo')
        self.assertError(d, 'a1.peor')

    def test_reglas_estructurales_nuevas(self):
        d = minimo()
        ejercicios(d, 2)[0] = {'id': 'g_notag', 'type': 'gap', 'reviewed': True, 'answers': ['x']}
        self.assertError(d, 'g_notag', 'falta tag')

        d = minimo()
        ejercicios(d, 2)[0] = {'id': 'o_solved', 'type': 'order', 'tag': 'a1.nom.mask', 'reviewed': True,
                               'chunks': ['a', 'b'], 'answers': [['a', 'b']]}
        self.assertError(d, 'o_solved', 'resuelto')

        d = minimo()
        ejercicios(d, 2)[0] = {'id': 's_mismatch', 'type': 'situation', 'reviewed': True,
                               'bubbles': [{'text': '___ ___'}], 'gaps': [{'tag': 'a1.nom.mask', 'answers': ['a']}]}
        self.assertError(d, 's_mismatch', '2 huecos', '1 gaps')

        d = minimo()
        ejercicios(d, 2)[0] = {'id': 'sp_oob', 'type': 'spot-error', 'tag': 'a1.nom.mask', 'reviewed': True,
                               'tokens': ['a', 'b'], 'wrong': 2, 'corrections': ['c']}
        self.assertError(d, 'sp_oob', 'fuera de rango')

        d = minimo()
        ejercicios(d, 1)[0] = {'id': 'det_hl', 'type': 'detective', 'tag': 'a1.nom.mask', 'reviewed': True,
                               'examples': [{'pt': 'Olá Ana', 'highlight': 'Tchau'}], 'apply': []}
        self.assertError(d, 'det_hl', 'highlight')

        d = minimo()
        d['curriculum']['tags']['a1.nom.mask']['examples'] = [{'pt': 'x', 'es': 'y', 'dims': {'other': '1'}}]
        ejercicios(d, 2)[0]['dims'] = {'kase': 'nom'}
        self.assertError(d, 'ejemplo contrastante')

        d = minimo()
        d['templates'] = [{'slot': {'pos': 'noun', 'fields': ['comida']}}]
        self.assertError(d, 'kueche')

        d = minimo()
        d['units']['a1.u01']['topics'][0]['steps'][1]['name'] = 'Praticar a forma'
        self.assertError(d, 'Reconhecer')


class CountItemsTest(unittest.TestCase):
    def test_conteos(self):
        self.assertEqual(count_items({'type': 'gap'}), 1)
        self.assertEqual(count_items({'type': 'situation', 'gaps': [{}, {}]}), 2)
        self.assertEqual(count_items({'type': 'cancao', 'gaps': [{}, {}, {}]}), 3)
        self.assertEqual(count_items({'type': 'reading', 'questions': [{}, {}, {}]}), 3)
        self.assertEqual(count_items({'type': 'detective', 'apply': [{}, {}]}), 3)
        self.assertEqual(count_items({'type': 'writing-free'}), 1)

    def test_fixture_compartido_con_js(self):
        with open(os.path.join(os.path.dirname(__file__), 'fixtures', 'count-items.json'), encoding='utf-8') as f:
            for caso in json.load(f):
                self.assertEqual(count_items(caso['exercise']), caso['items'], caso['exercise']['type'])


if __name__ == '__main__':
    unittest.main()

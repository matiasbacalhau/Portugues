# Progreso

Qué anda, cómo se comprobó y qué falta probar. Lo que dice "no probado" no está probado, aunque los tests pasen.

## Dónde estamos (2026-12-05)

- **Base:** copia de DeutschLernen (commit 38e6f1c), con el motor intacto (FSRS, mastery, scheduler, escalones, feedback) y la capa de idioma reescrita para portugués de Brasil.
- **Contenido (A1 → C1 completo — 18 unidades, 39 temas, 2.017 ejercicios / 464 de reserva):**
  - **A1 completo (6 unidades, 13 temas, 665 ejercicios / 152 de reserva):** U1 *Chegando* (3 temas), U2 *No dia a dia* (2), U3 *Coisas e lugares* (2), U4 *Planos e agora* (2), U5 *Tempo e espaço* (2), U6 *O que fiz e o que quero* (2).
  - **A2 completo (4 unidades, 8 temas, 416 ejercicios / 96 de reserva):** U1 *Memórias e histórias*, U2 *Contar e conectar*, U3 *Comparar e pedir*, U4 *Caminhos e rotina*.
  - **B1 completo (4 unidades, 8 temas, 416 ejercicios / 96 de reserva):** U1 *Hipóteses e futuro*, U2 *Condições e infinito*, U3 *Vozes e tempos*, U4 *Relatar e argumentar*.
  - **B2 completo (2 unidades, 5 temas, 260 ejercicios / 60 de reserva):** U1 *Precisão e nuances* (`subjuntivo adverbial`, `tempos compostos`, `relativos variáveis`), U2 *Registro e uso real* (`registro formal e informal`, `particípios duplos`).
  - **C1 completo (2 unidades, 5 temas, 260 ejercicios / 60 de reserva):** U1 *Domínio da norma culta* (`colocação pronominal e mesóclise`, `concordância avançada`, `estilo nominal`), U2 *Fluência e Celpe-Bras* (`tarefas integradas`, `expressões idiomáticas`).
  - **Léxico y plantillas:** 353 palabras de léxico (con pictogramas OpenMoji en U1) y 24 plantillas. Ya no quedan temas "em breve".
- **Identidad visual:** tema Sticker Bandeira (claro por defecto) y variante oscura Noite en Ajustes (`css/app.css`, tipografías locales Bowlby One SC y Sofia Sans, `sloplint`: 0 FAIL / 0 REFLEX / 0 WARN). Las propuestas previas siguen archivadas en `bakeoff/` (excluidas del deploy).

## Anda (comprobado con tests)
- `tools/build_content.py` y `tools/validate.py`: todo el curso A1–C1 compila y cumple los mínimos e invariantes estructurales en los 39 temas (incluidos tags obligatorios, `pickExample`, `order` mezclado, huecos de `situation`, rango de `spot-error` y cobertura de plantillas).
- 338 tests de JS, 35 de Python y `tools/e2e_smoke.mjs` (375×812, 226 archivos en caché del SW, 0 errores, 0 404) en verde. Incluye `tests/content-leaks.test.js` (0 filtraciones en A1–C1) y `tests/sw.test.js`.
- `tools/lt_check.py` (LanguageTool pt-BR): pasa sobre los **6.183 textos** compilados (incluidos dictados, instrucciones de transformación y variantes de respuesta).
- Morfología (artículos, contracciones, presente regular e irregular), tolerancia de tildes simétrica con excepciones contrastivas y rechazo de `çe`/`çi`, cascada de corrección por tipo de error (familias múltiples e irregulares reales en A1–C1 en `classify.js`), diagnóstico, `pares`, lemas compuestos, dictado por nivel y tarjetas de nivel 3 para todos los campos del léxico.
- UI y resiliencia: mapa agrupado por nivel A1–C1, veredicto explícito con avisos, escrituras atómicas con `store.update`, guarda de renderizado asíncrono y deduplicación de utilidades (`js/core/random.js`, `scoreMarks`).

## No probado / pendiente
- **Reglas de gramática pt-BR en `lt-map.yaml`:** se van agregando a `content-src/lt-map.yaml` al ver sus ids en respuestas reales de LanguageTool sobre escrituras de Etapa 5.
- **Corrector con IA** (`proxy/`): el Worker `portugues-grammar` no está desplegado. Sin él, la app corrige las escrituras solo con LanguageTool. Hay que desplegarlo y correr `tools/grammar_bench.mjs` (criterio: 0 falsos positivos).
- **Voz pt-BR en el iPhone** (pares mínimos y dictado): no probada en el dispositivo.
- La app entera en el iPhone real.

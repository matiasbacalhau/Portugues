# Pedagogía de los 5 escalones (Etapas)

Fundamentación y contrato arquitectónico de la secuencia de 5 etapas por tema en **Português A1 → C1**.

## 1. Secuencia canónica

Cada tema sube de menor a mayor carga cognitiva (Teoría de la Carga Cognitiva de Sweller, Taxonomía Revisada de Bloom y principios SLA: *Input Comprensible* de Krashen, *Noticing* de Schmidt, *Input Processing* de VanPatten, *Pushed Output* de Swain y producción de Levelt):

| Etapa | Nombre en UI / YAML | Foco cognitivo | Tipos de ejercicio | Mínimo de ítems |
|---|---|---|---|---|
| **1** | **Descobrir** | Inducción guiada del patrón antes de ver la ficha formal (salvo temas `arbitrary: true`, donde la ficha va primero) | `detective`, `choice`, `pares` | **10** |
| **2** | **Reconhecer** | Discriminación formal, orden oracional, detección elemental de errores y pares mínimos de pronunciación | `order`, `choice`, `spot-error`, `pares` | **14** |
| **3** | **Aplicar no contexto** | Input comprensible contextualizado: lectura auténtica, corrección en contexto y traducción guiada | `reading`, `spot-error`, `translate`, `gap` (generados) | **12** |
| **4** | **Produzir com apoio** | Producción activa guiada con glosario temático (`field`): diálogos situacionales, transformaciones y huecos generados | `situation`, `transform`, `gap` (generados) | **14** |
| **5** | **Escrever livremente** | Composición comunicativa abierta evaluada con LanguageTool (pt-BR) + corrector IA opcional y puntaje gradual | `2 × writing-guided`, `1 × writing-free` (+ 4–6 ítems de repaso) | **3** escrituras |

**Por qué Etapa 3 (*Aplicar no contexto*) precede a Etapa 4 (*Produzir com apoio*):** decodificar y monitorear formas en textos reales (`reading`, `spot-error`) exige memoria de reconocimiento con indicios y prepara el *noticing*; exigir producción dialógica y transformación estructural (`situation`, `transform`) antes de consolidar la lectura satura la memoria de trabajo en nivel inicial.

**Etapa 6 en Português: Ouvir a canção.** Diferencia con DeutschLernen, donde las canciones están en una pantalla aparte: acá cada tema con una canción suma una sexta etapa, que cuenta para dominarlo. La canción se elige porque el tema aparece denso en su letra (estribillo o estrofa que se repite), cotejada con la letra oficial de chicobuarque.com.br; no por gusto. Se escucha en bucle A–B (lo marca el usuario) y se completan huecos que son solo las formas del tema (`targets`, cada una con su tag), más 2 `choice` sobre la regla. El audio y la letra tienen derechos de autor: los carga el usuario en su teléfono (base `portugues-media`, fuera del backup); el repo trae solo el enlace a la letra oficial y las formas. Sin repaso de otros temas ni tarjetas. Ver `js/core/cancao.js` y `js/exercises/cancao.js`.

---

## 2. Reglas didácticas invariantes

1. **Cero spoilers (Regla 1):** ninguna consigna, contexto, glosario, imagen (`alt` en español) ni botón de audio revela la forma evaluada antes de responder. `tests/content-leaks.test.js` verifica esto sobre todo el contenido compilado.
2. **Cerrados vs. abiertos (Regla 2):** en ejercicios cerrados, ante un error se muestra la regla y un ejemplo distinto (que varía la dimensión evaluada) sin mostrar jamás la respuesta correcta ni permitir reintento inmediato. En tareas abiertas (`writing-*`, `dictation`), tras enviar se muestran las marcas o la frase original y la reescritura es opcional.
3. **Solo la regla (Regla 3):** `diagnose.js`, `classify.js`, `lt-map.yaml` y el modo juez (`proxy/judge.js`) nunca devuelven la solución. El flujo completo de corrección está en [docs/CORRECCION.md](CORRECCION.md).
4. **Vocabulario con FSRS:** solo los lemas del léxico entran en repetición espaciada (`js/core/srs.js`), sembrados desde los escalones que declaran `field` (`pousada`, `comida`, `verbos`, etc.), y suben por 3 niveles (reconocer → producir → usar en contexto o dictado).
5. **Repaso y cuarentena:** desde la Etapa 2 se intercalan ítems de repaso de otros temas desbloqueados (`scheduler.js`, máx. 2 seguidos del mismo tag). Todo ejercicio reportado con ⚑ entra en cuarentena y no afecta el `mastery`.

## 3. Contrato con el código y el contenido

- **Mínimos de validación:** `MINIMOS = {1: 10, 2: 14, 3: 12, 4: 14}` en `tools/validate.py` y `MIN_ITEMS = {1: 10, 2: 14, 3: 12, 4: 14, 5: 3}` en `js/core/progress.js`. Máximo 3 `choice` por etapa.
- **Desacoplamiento de `field`:** tanto el glosario (`js/ui/grupo.js`) como la carga inicial de SRS (`js/core/srs.js`) responden a `stepDef.field`, nunca a un número fijo de etapa.
- **Unidades y archivos:** cada unidad vive en `content-src/<nivel>/uNN/unit.yaml` + un YAML por tema (`t1-*.yaml`, etc.), se compila con `tools/build_content.py` a `data/levels/<nivel>/unit-NN.json` y se agrega a `SHELL` en `sw.js`.

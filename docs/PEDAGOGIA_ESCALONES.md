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

**Etapa de la canción (*Ouvir a canção*).** Diferencia con DeutschLernen, donde las canciones están en una pantalla aparte: acá cada tema con una canción suma una etapa, que cuenta para dominarlo. Va **justo antes de la escritura**, que siempre es la última: es el último input (escuchar el tema en uso real) antes de producir libre. Internamente conserva el id 6 y la escritura el 5, para no mover el progreso guardado; el número que ve el usuario es la posición (la canción se ve como Etapa 5 y la escritura como Etapa 6). La canción se elige porque las formas del tema aparecen densas en un fragmento continuo de la letra oficial de chicobuarque.com.br, no por gusto; una forma que está en el título no se ahueca (está a la vista), y los huecos evalúan únicamente tags del tema o de temas ya abordados. Siguiendo el modelo de DeutschLernen, el contenido trae solo el fragmento breve (máx. 6 versos curados con `lines`/`gaps`) y el rango `loop: {start, end}` automático (con ajuste opcional `A`/`B` en un detalle desplegable para otras ediciones), más 2 `choice` sobre la regla. El audio lo carga el usuario una sola vez en su teléfono (base `portugues-media`, fuera del backup, o en lote desde Ajustes); no hace falta cargar letras. Sin repaso de otros temas ni tarjetas. Ver `js/core/cancao.js` y `js/exercises/cancao.js`.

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

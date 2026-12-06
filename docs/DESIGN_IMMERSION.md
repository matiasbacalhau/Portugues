# Inmersión lingüística sin fricción

Política de idioma de la interfaz en **Português A1 → C1**. El objetivo es maximizar el contacto diario con el portugués de Brasil sin agregar fricción cognitiva en explicaciones metalingüísticas ni poner en riesgo acciones de persistencia y backup.

## 1. Tres niveles de inmersión

| Nivel | Ámbito | Idioma | Ejemplos reales en la app |
|---|---|---|---|
| **Nivel 1 · Estructural** | Navegación, botones de acción, nombres de etapas, badges de estado, anuncios de resultado (`aria-live`) | **Portugués** | `Começar`, `Continuar`, `Verificar`, `Enviar`, `Voltar`, `Início`, `Mapa de temas`, `Ficha`, `Vocabulário`, `Próximo grupo`, `Consegui!`, `Para repetir`, `Certo`/`Errado`, `Sem erros`/`Com erros` |
| **Nivel 2 · Guiado (bilingüe)** | Consignas (`prompt`/`prompt_es`), escenas (`context`/`context_es`) y reglas tras un error (`rule_pt` + `rule`) | **Portugués primario + español a un toque** (`<details>`) | Consigna en `pt-BR` + acordeón `Em espanhol`; regla en `pt-BR` + acordeón `Ver a explicação em espanhol` (si el error tiene diagnóstico específico solo en español, el acordeón abre desplegado) |
| **Nivel 3 · Seguridad y ajustes** | Ajustes, backup/restauración JSON, reportes ⚑, pruebas del iPhone, avisos de red/cuota | **Español** | `Ajustes`, `Exportar backup`, `Importar backup (.json)`, `Palabras aceptadas`, `Corrector de gramática (IA)`, `Pruebas del iPhone` |

## 2. Diccionario canónico de UI

### Acciones y navegación

| Uso | Etiqueta en la app | Dónde |
|---|---|---|
| Volver al inicio | `Início` | `fin.js`, `mapa.js`, `escritura.js`, `grupo.js` |
| Volver atrás | `Voltar` | `ficha.js` |
| Mapa curricular | `Mapa de temas` | `home.js`, `mapa.js`, `tema.js` |
| Ajustes y backup | `Ajustes` / `Ajustes e backup` | `index.html`, `home.js` |
| Empezar / retomar grupo | `Começar` / `Continuar` | `home.js`, `grupo.js` |
| Comprobar respuesta | `Verificar` (cerrados) · `Enviar` (escritura) | `js/exercises/*.js` |
| Consulta teórica y léxica | `Ficha` · `Vocabulário` | `tema.js`, `grupo.js` |
| Sin audio temporalmente | `Sem áudio agora` | `card.js`, `dictation.js`, `pares.js`, `situation.js` |
| Apelación al juez IA | `Revisar com IA` | `grupo.js` |

### Estados (desacoplados de la lógica)

Regla arquitectónica: las claves internas en `progress.js`, `inicio.js`, `store.js` y `srs.js` se mantienen en español e invariantes (`nuevo`, `en-curso`, `dominado`, `reforzar`, `proximamente`; `sin-intentar`, `superado`, `pendiente`). El portugués se inyecta solo al renderizar:

- **Mapa de temas** (`css/app.css` via `::after` + `aria-label` en `js/ui/mapa.js`):
  - `nuevo` → `novo`
  - `en-curso` → `em andamento`
  - `dominado` → `dominado`
  - `reforzar` → `repetir`
  - `proximamente` → `em breve`
- **Etapas de un tema** (`js/ui/tema.js`):
  - `sin-intentar` → `ainda não começada`
  - `superado` → `concluída`
  - `reforzar` → `repetir`
  - `pendiente` → `pendente`

## 3. Reglas de layout mobile-first (iPhone 375 × 812)

1. Todos los controles interactivos conservan un área táctil mínima de `44 × 44 px` y `touch-action: manipulation`.
2. Las etiquetas de estado en filas flex (`.map-topic::after`, `.map-step > span:last-child`) llevan `flex-shrink: 0; white-space: nowrap` para no cortarse ni empujar el título.
3. En la vista de tema (`tema.js`), cada fila apila `Etapa N` sobre el nombre de la etapa para evitar cortes con signos colgados.
4. Todo texto en portugués lleva `lang="pt-BR"` y todo texto en español en bloques mixtos lleva `lang="es"`, incluidos los campos `<input>`/`<textarea>` (`inputs.js`) con `autocorrect="off"`, `autocapitalize="off"`, `spellcheck="false"` y normalización Unicode `NFC`.

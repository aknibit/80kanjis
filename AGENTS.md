# AGENTS.md

Reglas para modificar este repositorio. 80kanjis es una web estática (TypeScript y Vite, sin framework) publicada en GitHub Pages. Qué hace cada función está en [README.md](README.md); el formato del contenido, en [CONTENIDO.md](CONTENIDO.md); la cuenta, en [docs/LOGIN.md](docs/LOGIN.md). `CLAUDE.md` es un enlace a este archivo.

**Cómo se escribe este archivo.** Cada regla dice qué hacer, dónde y con qué valor, en una o dos frases. Aquí solo va lo que hay que cumplir y no se deduce del código: nada de fechas, historia, alternativas descartadas ni descripciones de funciones. Al cambiar algo, edita su regla en lugar de añadir otra, y borra la que ya no se aplique. Tamaño máximo: 16 KB.

## Antes de dar un cambio por terminado

```sh
npm run check:content
npm test
npm run build
npm run check:build
```

- Las cuatro tienen que pasar. Si tocas la cuenta, la navegación o la política de seguridad, ejecuta además `npm run test:ui`: prueba la web compilada en Chrome. Si una falla, corrige la causa, no la comprobación. Si no puedes ejecutar alguna, dilo.
- Si el cambio se ve, míralo en el navegador: escritorio y 320, 375 y 430 px con emulación táctil, en claro y en oscuro, con teclado y con movimiento reducido.
- Actualiza README.md si cambia una función, y la ventana de ayuda (`src/about-dialog.ts`) si la explica.

## Git y versión

- Trabaja en la rama actual y deja los cambios sin confirmar. No crees ramas ni hagas commit ni `push` por tu cuenta: lo que llega a `main` se publica.
- La versión del pie sale de `package.json`. Para cambiarla: `npm version X.Y.Z --no-git-tag-version`.

## Contenido

- **Nivel (lo pide la profesora):** frases y ejemplos solo usan estructuras de las lecciones 1 a 10 de *Minna no Nihongo*. Se permite además lo que ya trae el material importado, el pasado de adjetivos y nombres, には, にも, に de finalidad y de lugar, まだ con negativa y の sencillo. No uses あなた. La lista completa está en el punto 11 de «Editar o añadir entradas» de CONTENIDO.md. Ningún chequeo lo comprueba: revisa a mano cada frase nueva.
- No inventes caracteres ni escribas de memoria un orden de trazos o una lectura.
- Confirma los archivos generados junto con lo que los cambia:

| Si cambias | Ejecuta |
| --- | --- |
| Una palabra o frase con audio, su lectura, el `id` de su entrada o el `value` o `form` que le da nombre | `npm run audio` |
| Una palabra, un contador o un kana nuevo | `npm run strokes` |
| Los kanji de `collection.json` | `npm run strokes`, y añade sus seis frases |
| Texto con un carácter nuevo, en `public/` o en `src/` | `npm run fonts` |
| El sello, sus colores o las fuentes | `npm run icons` |

- Los textos de la portada (80, 240, tres palabras, seis frases) están escritos a mano en `src/home-intro.ts`: cámbialos si cambia la colección.

## Arquitectura

| Archivo | Qué contiene |
| --- | --- |
| `src/main.ts` | Lo que permanece toda la visita: cabecera, menú, buscador, dificultad, reproductor y ventanas de los kanji. También el cambio de sección |
| `src/view.ts` | El contrato `View` que cumple cada sección |
| `src/kanji-page.ts`, `src/content-ui.ts` | La portada y las demás secciones |
| `src/search-bar.ts`, `src/home-intro.ts` | El panel del buscador y la presentación que muestra vacío en la portada |
| `src/lib/related.ts`, `src/search-related.ts` | La hoja de resultados: qué sale y cómo se dibuja |
| `src/kanji-ui.ts`, `src/kanji-writing.ts` | La ventana y la vista a pantalla completa de un kanji, y su escritura trazo a trazo |
| `src/lib/` | Lógica sin DOM, con sus tests al lado (añade los nuevos a `test` en `package.json`) |

- Usa lo que ya existe: un solo buscador, un desplegable de dificultad, un reproductor y una ventana de kanji para toda la web. No crees otros en una sección.
- Una sección no escucha eventos de `window` ni de `document`, y en `hide()` cancela sus temporizadores: si no, siguen vivos al salir de ella.
- Todo lo que cambia lo que se ve va en la dirección: `section`, `q`, `difficulty`, `group`, `mode`, `kanji`, `word`. Abrir una vista añade una entrada al historial; moverse dentro de ella la sustituye.
- El navegador solo guarda `80kanjis-theme`, `80kanjis-difficulty` y `80kanjis-flashcards`, y lo de la cuenta (ver «Cuenta»); `check:build` lo vigila. Guardar algo más es una decisión de producto: pregunta.

## Rendimiento

- **Sin dependencias en el navegador,** salvo `jose` y `oidc-client-ts`, que solo usa la cuenta y se piden al necesitarla (`import()` de `src/auth/runtime.ts`).
- **Nada de terceros:** ni CDN, ni Google Fonts, ni `@import` en el CSS. Las fuentes viven en `src/fonts/` y los iconos en `src/icons/`, nunca en `public/`, para que lleven hash.
- **`index.html` precarga solo** `content/navigation.json`, `collection.json` y DM Sans. Si cambia una ruta, cámbiala también en `scripts/check-build.mjs`.
- **Cada `fetch` coincide con su preload:** URL relativa a `document.baseURI`, sin parámetros y sin opciones `cache`, `mode` ni `credentials`. Si no, se descarga dos veces.
- **Sin peticiones en cadena:** lo que hace falta al cargar se pide a la vez en `boot()`. Lo demás, al usarlo: una sección al señalarla, las frases y los trazos al abrir un kanji, la hoja del buscador al enfocar la caja y el audio al pulsarlo.
- Si un cambio aumenta de forma apreciable estos tamaños, dilo y justifícalo:

| Archivo | Tamaño |
| --- | --- |
| JS inicial (gzip) | 39 KB |
| CSS (gzip) | 20 KB |
| Acceso a la cuenta (gzip, aparte) | 27 KB |
| Hoja del buscador (gzip, aparte) | 14 KB |
| `dm-sans.woff2`, `noto-sans-jp.woff2`, `noto-serif-jp.woff2` | 21, 84 y 196 KB |

- GitHub Pages guarda los archivos 10 minutos: tras publicar, puede verse el contenido anterior ese tiempo.

## Colores y temas

- Usa siempre variables de `src/style.css`, cada una con valor claro y oscuro. Al retocar un tema, no cambies el otro. Solo `::selection` y `dialog::backdrop` llevan colores literales por tema.
- `--accent` es para texto; `--accent-fill`, para fondos con `--on-accent` encima.
- Contraste mínimo en los dos temas: 4,5:1 en el texto y 3:1 en los bordes de la caja y del desplegable. Si cambias `--search-panel` o `--well`, vuelve a medir lo que va encima.
- El contenido de estudio (kanji, palabras, lecturas, significados) usa `--text`, `--reading`, `--meaning` o sus variantes, que en oscuro son blanco puro. Las traducciones que se adivinan van en amarillo (`--translation-*`).
- Toda superficie de estudio lleva `--card-shadow`.
- Colores de los kanji: verde, el propio; azul, otro de los 80; rojo, de apoyo. Los que no tienen ficha quedan en el color del texto y no se pulsan.
- El tema se aplica en un script en línea de `index.html`, mínimo y síncrono, y se cambia en `src/theme.ts`: los dos comparten clave y valores. `index.html` repite los dos valores de `--page`.
- La ficha de madera es la marca: solo el 八 (cabecera y ayuda) y el 見 (buscador), con el mismo peso y tamaño de trazo. El favicon, el `apple-touch-icon` y la portada del audio son planos.
- La casilla de papel cuadriculado es solo para kanji grandes: la presentación, el resultado elegido, la ventana y la pantalla completa. No la uses en listas.

## Interacción y accesibilidad

- **Foco:** los anillos son solo para el teclado (`src/input-modality.ts`). Un indicador que no sea un `outline` lleva `:where(:root:not([data-input='pointer']))` en su regla. Si redibujas algo que tenía el foco, dáselo a un elemento cercano.
- **Táctil:** con puntero táctil, toda zona pulsable mide al menos 44 px; si el botón es más pequeño a la vista, amplíala con `::after`. Los campos de texto usan 16 px o más, o iOS amplía la página.
- **Movimiento:** toda animación tiene su versión quieta con `prefers-reduced-motion`.
- **Lectores de pantalla:** el japonés lleva `lang="ja"`; lo decorativo y lo tapado, `aria-hidden`; lo que solo cambia a la vista se anuncia en un `role="status"`. Una tabla convertida en rejilla conserva sus roles ARIA explícitos.
- Dentro de un `summary` no pongas botones ni elementos de bloque.
- Mientras se compone texto en japonés (`isComposing`), ningún atajo responde.
- Las pestañas, el desplegable y la lista de resultados siguen los patrones de WAI-ARIA. Escape borra la búsqueda o cierra la ventana abierta.
- **Todo lo que va en una casilla se escribe trazo a trazo** al aparecer y al pulsarlo; con el teclado, la palabra entera. Usa `writtenKanji()` para un kanji y `writeWord()` para una palabra. Pulsar una casilla nunca abre otra cosa.
- Solo el 見 del buscador se hunde como un botón; el 八 de la cabecera, no.

## Texto japonés

- Las frases solo se parten en los espacios entre bloques: `word-break: keep-all`, y cada bloque con botones en un `.kanji-sentence-block`. No uses `overflow-wrap: anywhere` en las tablas de contadores.
- Un bloque de una forma verbal o de adjetivo mide como máximo 228 px a 320 px de ancho. Los adjetivos な se escriben `では ありません`, con espacio.
- Las cuatro formas van en el orden de clase: afirmativo arriba y negativo abajo, presente a la izquierda y pasado a la derecha.
- Una palabra escrita solo en hiragana no repite su lectura (`lexiconTerm()`).
- El japonés dentro de texto en DM Sans necesita `font-family: var(--japanese)` o `var(--japanese-reading)`; si no, sale con la fuente del sistema.

## Medidas que hay que conservar

- **Cabecera:** cabe entre 320 y 1000 px.
- **Menú:** dos líneas como mucho entre 320 y 430 px, con cualquier sección activa. Si cambia de alto, actualiza `.section-nav:empty`, que reserva su sitio.
- **Buscador:** está en el mismo sitio en todas las secciones. La caja y el desplegable comparten `--search-height`. El texto de ayuda más corto cabe en 124 px y todos empiezan por «Busca».
- **Portada:** la primera fila de kanji se ve sin desplazarse a 1280 × 800 y a 375 × 812.
- **Hoja del buscador:** mide lo mismo con cualquier búsqueda, así que nada salta al escribir. En escritorio, `--body-height` es 8 × `--row-height` y la cabecera del elegido mide 96 px. Compruébala con かい力, 高校／高等学校, 召し上がります e いえ de 320 a 1280 px.
- **Ventana de un kanji:** se ancla arriba, para que las pestañas no se muevan al cambiar de contenido. A 320 px ningún significado parte una palabra.

## Buscador

- La lista de la sección es exacta; solo la hoja perdona letras y erratas (`src/lib/fuzzy.ts`).
- En la hoja, una coincidencia peor nunca adelanta a una mejor (igual, empieza así, lo contiene, letras en orden). Los desempates solo ordenan dentro de cada clase.
- El foco se queda en la caja. Intro no hace nada hasta que se elige un resultado.
- Los tests de `related.ts` usan el contenido real: si cambias el orden, revisa qué búsquedas cambian antes de tocar un test.

## Significados tapados

- La arena es un filtro SVG (`#meaning-gravel`) que tiene que estar en la página antes que cualquier significado: llama a `setupMeaningFilter()`.
- La máscara `meaning-gravel-in` va sincronizada con `smokeStagger` y `smokeLetter` (`src/meaning-ui.ts`): si cambias uno, ajusta la otra.
- El texto tapado lleva `aria-hidden` y vuelve a taparse al cambiar de kanji.

## Cuenta

- Es una página aparte (`?view=account`), no una sección: se entra y se sale recargando. El estudio funciona igual sin ella.
- En producción está desactivada (`src/auth/public-config.json`). No la actives sin completar la lista de `docs/LOGIN.md`.
- Solo `src/auth/storage.ts` toca el almacenamiento: `80kanjis.auth.session` y `80kanjis.auth.epoch` en `localStorage`, y `80kanjis.auth.tx.*` en `sessionStorage`. Nada de cookies ni IndexedDB.
- Un parámetro nuevo en la dirección del estudio se añade también a `safeReturnTo()` (`src/auth/policy.ts`), o se pierde al volver.
- **Política de seguridad (CSP):** la web compilada prohíbe los estilos en línea, y en `npm run dev` no se nota. No escribas `style="…"` en HTML ni uses `setAttribute('style', …)`: usa `element.style.setProperty()`. Vite tampoco puede incrustar imágenes (`assetsInlineLimit: 0`).

## Audio

```sh
python3 -m pip install lameenc
npm run audio            # solo lo nuevo o cambiado
```

- Necesita macOS con Apple Silicon. El script descarga el motor AivisSpeech y la voz morioki en versiones fijas.
- La síntesis no es determinista: `--all` cambia todos los archivos. Úsalo solo para renovar todo el audio.
- Los nombres de los archivos se calculan en `src/lib/audio.ts` y en `scripts/generate-audio.py`: cambia los dos.
- **Si el motor lee mal algo,** corrígelo en el script, por este orden: `DICTIONARY` (palabras y frases), `WORD_SPELLINGS` (solo palabras, nunca un homófono) y `REPLACEMENTS` (solo frases, con el contexto justo para no tocar otras). Los números con contador se corrigen con cifras: 8本.
- El script comprueba la lectura, pero no el acento ni las pausas. Tras una corrección, compara el campo `kana` de los `generation.json` antes y después: solo debe cambiar lo que querías, y ningún grupo (`/`) debe empezar en mitad de un bloque.
- No uses `tempoDynamicsScale` ni `pitchScale`. La velocidad es 0,89.
- Toda la página usa un único elemento de audio, que conserva el último archivo: si se vacía, el botón de la pantalla de bloqueo del iPhone deja de funcionar. Por lo mismo, no registres manejadores de la Media Session: los botones se ponen al día con los eventos `play` y `pause` del elemento.
- Ningún nativo ha revisado el audio. Dudosos: きゅうふん en 「今 ごご 一時 九分です。」, ななにん, さんば, じゅっぱ, なんば y なんぞく.

## Trazos

```sh
python3 -m pip install fonttools brotli numpy
npm run strokes            # todos; npm run strokes -- 水火, solo esos
```

- La forma sale de Noto Serif JP 500 y el orden, de KanjiVG, en una versión fija. No edites los JSON de `public/strokes/` a mano.
- Hay un archivo por cada carácter que puede salir en una casilla, kanji o kana. `squareCharacters()` (`src/lib/site-vocabulary.ts`) y `written_characters()` (`scripts/build-strokes.py`) los reúnen: cambia los dos.
- Mira cómo se escribe cada carácter nuevo o cambiado: el script detecta tinta sin destapar y trazos en otra dirección, pero no si un trazo se lleva un contorno de otro. Si Noto dibuja un trazo lejos de su sitio en KanjiVG, corrígelo en `MOVED`.
- Los números de la portada llevan sus trazos en `src/home-intro.ts`, para no esperar a la red. Si cambias una máscara, comprueba que el kanji terminado queda entero.

## Fuentes

```sh
python3 -m pip install fonttools brotli
npm run fonts
```

- Cada fuente contiene solo los caracteres de `public/collection.json`, `public/content/*.json`, `index.html`, `src/style.css` y `src/**/*.ts` sin tests. Lo que falte sale con la fuente del sistema. `check:content` falla si falta alguno; no edites `characters.txt` a mano.
- El script no ve el texto generado al ejecutarse ni los escapes en TypeScript: escribe el carácter tal cual.
- `scripts/subset-fonts.py` y `scripts/check-content.ts` tienen que leer los mismos archivos.
- Si los `.woff2` cambian sin caracteres nuevos, han cambiado las fuentes o las herramientas: averigua por qué antes de confirmarlos.
- Pesos disponibles: DM Sans, de 400 a 700; Noto Sans JP, 400; Noto Serif JP, de 400 a 600. No hay cursivas. Para añadir un peso, cambia `FONTS` en el script y el `@font-face`; para una función OpenType, añádela a `options.layout_features`.
- Para mostrar japonés que no está en el contenido (texto del usuario o datos externos), añade otro `@font-face` con `unicode-range`: no amplíes las fuentes actuales.

## Créditos

Los exigen las licencias: KANJIDIC2 (CC BY-SA 4.0) y KanjiVG (CC BY-SA 3.0). No los quites de la ventana de ayuda ni de `public/data/CREDITS.txt`, `public/strokes/CREDITS.txt` y `public/audio/CREDITS.txt`.

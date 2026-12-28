# AGENTS.md

Reglas para modificar este repositorio. 80kanjis es una web estática (TypeScript y Vite, sin framework) publicada en GitHub Pages. Qué hace cada función está en [README.md](README.md); el formato del contenido, en [CONTENIDO.md](CONTENIDO.md). `CLAUDE.md` es un enlace a este archivo.

**Cómo se escribe este archivo.** Cada regla dice qué hacer, dónde y con qué valor, en una o dos frases. Aquí solo va lo que hay que cumplir y no se deduce del código: nada de fechas, historia, alternativas descartadas ni descripciones de funciones. Al cambiar algo, edita su regla en lugar de añadir otra, y borra la que ya no se aplique. Tamaño máximo: 16 KB.

## Antes de dar un cambio por terminado

```sh
npm run check:content
npm test
npm run build
npm run check:build
```

- Las cuatro tienen que pasar. Si una falla, corrige la causa, no la comprobación. Si no puedes ejecutar alguna, dilo.
- Si el cambio se ve, míralo en el navegador: escritorio y 320, 375 y 430 px con emulación táctil, en claro y en oscuro, con teclado y con movimiento reducido.
- Actualiza README.md si cambia una función, y la ventana de ayuda (`src/about-dialog.ts`) si la explica.

## Git y versión

- Trabaja en la rama actual y deja los cambios sin confirmar. No crees ramas ni hagas commit ni `push` por tu cuenta: lo que llega a `main` se publica.
- La versión del pie sale de `package.json`. Para cambiarla: `npm version X.Y.Z --no-git-tag-version`.

## Contenido

- **Nivel (lo pide la profesora):** frases y ejemplos solo usan estructuras de las lecciones 1 a 10 de *Minna no Nihongo*. Se permite además lo que ya trae el material importado, el pasado de adjetivos y nombres, には, にも, に de finalidad y de lugar, まだ con negativa y の sencillo. No uses あなた. La lista completa está en el punto 11 de «Editar o añadir entradas» de CONTENIDO.md. Ningún chequeo lo comprueba: revisa a mano cada frase nueva.
- **Dificultad de una frase:** nunca menor que la de su palabra más difícil (punto 12). Si cambias la de una palabra, revisa las que `check:content` rechaza o lista.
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
| `src/paper.ts`, `src/lib/furigana.ts` | Las palabras en papel cuadriculado y el reparto de su lectura |
| `src/lib/` | Lógica sin DOM, con sus tests al lado (añade los nuevos a `test` en `package.json`) |

- Usa lo que ya existe: un solo buscador, un desplegable de dificultad, un reproductor y una ventana de kanji para toda la web. No crees otros en una sección.
- Una sección no escucha eventos de `window` ni de `document`, y en `hide()` cancela sus temporizadores: si no, siguen vivos al salir de ella.
- Todo lo que cambia lo que se ve va en la dirección: `section`, `q`, `difficulty`, `group`, `mode`, `kanji`, `word`. Abrir una vista añade una entrada al historial; moverse dentro de ella la sustituye.
- El navegador solo guarda `80kanjis-theme`, `80kanjis-difficulty` y `80kanjis-flashcards`; `check:build` lo vigila. Guardar algo más es una decisión de producto: pregunta.

## Rendimiento

- **Sin dependencias en el navegador:** `package.json` solo tiene `devDependencies`.
- **Nada de terceros:** ni CDN, ni Google Fonts, ni `@import` en el CSS. Las fuentes viven en `src/fonts/` y los iconos en `src/icons/`, nunca en `public/`, para que lleven hash.
- **`index.html` precarga solo** `content/navigation.json`, `collection.json` y DM Sans. Si cambia una ruta, cámbiala también en `scripts/check-build.mjs`.
- **Cada `fetch` coincide con su preload:** URL relativa a `document.baseURI`, sin parámetros y sin opciones `cache`, `mode` ni `credentials`. Si no, se descarga dos veces.
- **Sin peticiones en cadena:** lo que hace falta al cargar se pide a la vez en `boot()`. Lo demás, al usarlo: una sección al señalarla, las frases y los trazos al abrir un kanji, la hoja del buscador al enfocar la caja y el audio al pulsarlo.
- Si un cambio aumenta de forma apreciable estos tamaños, dilo y justifícalo:

| Archivo | Tamaño |
| --- | --- |
| JS inicial (gzip) | 36 KB |
| CSS (gzip) | 20 KB |
| Hoja del buscador (gzip, aparte) | 14 KB |
| `dm-sans.woff2`, `noto-sans-jp.woff2`, `noto-serif-jp.woff2` | 21, 84 y 196 KB |

- GitHub Pages guarda los archivos 10 minutos: tras publicar, puede verse el contenido anterior ese tiempo.

## Colores y temas

- Usa variables de `src/style.css`, con valor claro y oscuro. Al retocar un tema, no cambies el otro. Solo `::selection`, `dialog::backdrop` y `prefers-contrast` llevan colores literales por tema.
- `--accent` es para texto; `--accent-fill`, para fondos con `--on-accent` encima.
- Contraste mínimo (`contrast.test.ts`; `--well`, a mano): 7:1 en lo que se estudia, 4,5:1 en el resto y 3:1 en foco, puntos de dificultad, caja y desplegable.
- Cuatro tonos: `--text`, `--reading` y `--meaning`, `--text-soft` (explicaciones y controles) y `--muted` (lo auxiliar, nunca sobre las olas). En oscuro, sin blanco puro. Las traducciones que se adivinan van en amarillo (`--translation-*`).
- Bordes: `--control-border` si se pulsa, `--line` si separa.
- Toda superficie de estudio lleva `--card-shadow`. La flashcard es una sola cartulina, sin fondos verdes.
- Colores de los kanji: verde, el propio; azul, otro de los 80; rojo, de apoyo. Sin ficha, el color del texto, y no se pulsan.
- El tema se aplica en un script en línea de `index.html`, mínimo y síncrono, y se cambia en `src/theme.ts`, con la misma clave y valores. `index.html` repite los dos valores de `--page`.
- La ficha de madera es la marca: solo el 八 (cabecera y ayuda) y el 見 (buscador), con el mismo peso y tamaño de trazo. El favicon, el `apple-touch-icon` y la portada del audio son planos.
- **Cuadrícula:** toda palabra y todo kana se escribe en papel cuadriculado, un carácter por casilla, con `squaredWord()` o `layPaper()` (`src/paper.ts`). Una frase se dibuja siempre con `renderSentence()` (`src/sentence-ui.ts`): una hoja con todas las casillas del ancho, sin huecos entre palabras, y debajo su lectura, siempre con espacios, y su significado. Van sin ella los 80 kanji de la portada, la lista de resultados del buscador, las notas y las lecturas. La guía discontinua es solo de las casillas grandes: en una pequeña, 二 parece 三.
- **Lectura sobre las casillas:** solo en las palabras; en las frases va debajo, seguida. La reparte `src/lib/furigana.ts` con las lecturas on y kun de `collection.json`; si no bastan, va sobre todo el grupo. No repartas ninguna a mano. Mide 11 px o más y nunca se pisa con la de al lado: si falta sitio, da a la palabra una línea propia antes que encoger la casilla.

## Interacción y accesibilidad

- **Foco:** los anillos son solo para el teclado (`src/input-modality.ts`). Un indicador que no sea un `outline` lleva `:where(:root:not([data-input='pointer']))` en su regla. Si redibujas algo que tenía el foco, dáselo a un elemento cercano.
- **Táctil:** con puntero táctil, toda zona pulsable mide al menos 44 px; si el botón es más pequeño a la vista, amplíala con `::after`. Los campos de texto usan 16 px o más, o iOS amplía la página.
- **Movimiento:** toda animación tiene su versión quieta con `prefers-reduced-motion`.
- **Lectores de pantalla:** el japonés lleva `lang="ja"`; lo decorativo y lo tapado, `aria-hidden`; lo que solo cambia a la vista se anuncia en un `role="status"`. Una tabla convertida en rejilla conserva sus roles ARIA explícitos.
- Dentro de un `summary` no pongas botones ni elementos de bloque.
- Mientras se compone texto en japonés (`isComposing`), ningún atajo responde.
- Las pestañas, el desplegable y la lista de resultados siguen los patrones de WAI-ARIA. Escape borra la búsqueda o cierra la ventana abierta.
- **Trazo a trazo solo se escriben** la presentación, el kanji grande de su ventana y de su pantalla completa, y el resultado elegido del buscador y su vista: al aparecer, en 3 segundos como mucho (la presentación, en uno); al pulsarlo, despacio y sin límite, para seguir el orden y la dirección (`strokeTimes(…, true)`). Con el teclado se repite la palabra entera. Usa `writtenKanji()` para un kanji y `writeWord()` para una palabra. Pulsar una de esas casillas nunca abre otra cosa. Las demás son fijas, y las de un kanji con ficha son el botón que la abre.
- **Botones de icono:** el ojo del significado y el altavoz del audio van sin texto, con su nombre en `title` y para lectores de pantalla.
- Solo el 見 del buscador se hunde como un botón; el 八 de la cabecera, no.

## Texto japonés

- Las frases solo se parten en los espacios entre bloques: en la hoja, cada bloque es un `.paper-piece`; en una nota con botones, un `.kanji-sentence-block`.
- Un bloque de una frase tiene como máximo 12 caracteres, con el punto: con más, sus casillas miden menos de 20 px a 320 px de ancho. Los adjetivos な se escriben `では ありません`, con espacio.
- Las cuatro formas van en el orden de clase: afirmativo arriba y negativo abajo, presente a la izquierda y pasado a la derecha.
- Una palabra escrita solo en hiragana no repite su lectura (`squaredWord()`).
- El japonés dentro de texto en DM Sans necesita `font-family: var(--japanese)` o `var(--japanese-reading)`; si no, sale con la fuente del sistema.

## Medidas que hay que conservar

- **Cabecera:** cabe entre 320 y 1000 px.
- **Menú:** dos líneas como mucho entre 320 y 430 px, con cualquier sección activa. Si cambia de alto, actualiza `.section-nav:empty`, que reserva su sitio.
- **Buscador:** está en el mismo sitio en todas las secciones. La caja y el desplegable comparten `--search-height`. El texto de ayuda más corto cabe en 124 px y todos empiezan por «Busca».
- **Portada:** la primera fila de kanji se ve sin desplazarse a 1280 × 800 y a 375 × 667. Hasta 720 px la presentación no se ve, y queda solo para los lectores de pantalla.
- **Hoja del buscador:** mide lo mismo con cualquier búsqueda, así que nada salta al escribir. En escritorio, `--body-height` es 6 × `--row-height`, con una frase a la vez, y la cabecera del elegido mide 96 px. Compruébala con かい力, 高校／高等学校, 召し上がります e いえ de 320 a 1280 px.
- **Ventana de un kanji:** se ancla arriba, para que las pestañas no se muevan al cambiar de contenido. A 320 px ningún significado parte una palabra.

## Buscador

- La lista de la sección es exacta; solo la hoja perdona letras y erratas (`src/lib/fuzzy.ts`).
- En la hoja, una coincidencia peor nunca adelanta a una mejor (igual, empieza así, lo contiene, letras en orden). Los desempates solo ordenan dentro de cada clase.
- El nivel elegido filtra toda la hoja y las frases de cada kanji, pero nunca separa los cuatro ejemplos de un verbo o adjetivo.
- El foco se queda en la caja. Intro no hace nada hasta que se elige un resultado.
- Los tests de `related.ts` usan el contenido real: si cambias el orden, revisa qué búsquedas cambian antes de tocar un test.

## Significados tapados

- La arena es un filtro SVG (`#meaning-gravel`) que tiene que estar en la página antes que cualquier significado: llama a `setupMeaningFilter()`.
- La máscara `meaning-gravel-in` va sincronizada con `smokeStagger` y `smokeLetter` (`src/meaning-ui.ts`): si cambias uno, ajusta la otra.
- El texto tapado lleva `aria-hidden` y vuelve a taparse al cambiar de kanji.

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
- Toda la página usa un único elemento de audio, que conserva el último archivo: si se vacía, el botón de la pantalla de bloqueo del iPhone deja de funcionar.
- Ningún nativo ha revisado el audio. Dudosos: きゅうふん en 「今 ごご 一時 九分です。」, ななにん, さんば, じゅっぱ, なんば y なんぞく.

## Trazos

```sh
python3 -m pip install fonttools brotli numpy
npm run strokes            # todos; npm run strokes -- 水火, solo esos
```

- La forma sale de Noto Serif JP 500 y el orden, de KanjiVG, en una versión fija. No edites los JSON de `public/strokes/` a mano.
- Hay un archivo por cada carácter que puede escribirse trazo a trazo, kanji o kana. `squareCharacters()` (`src/lib/site-vocabulary.ts`) y `written_characters()` (`scripts/build-strokes.py`) los reúnen: cambia los dos.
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

# AGENTS.md

Reglas para modificar 80kanjis, una web estática (TypeScript y Vite, sin framework) publicada en GitHub Pages. `CLAUDE.md` es un enlace a este archivo.

## Dónde se escribe cada cosa

| Qué | Dónde |
| --- | --- |
| Qué hace cada función | [README.md](README.md) |
| Formato, nivel y dificultad del contenido | [CONTENIDO.md](CONTENIDO.md) |
| De dónde salió el contenido y qué se decidió en cada revisión, con su fecha | [CONTENIDO-HISTORIAL.md](CONTENIDO-HISTORIAL.md) |
| Cómo se usa y se corrige un generador | La cabecera de su script, en `scripts/` |
| Por qué una línea es como es | Un comentario a su lado |
| Lo que se puede comprobar | Un test o `scripts/check-*` |
| Una decisión que hay que respetar y que nada de lo anterior recoge | Este archivo |

- Una regla dice qué hacer y con qué valor, en una o dos frases. Lleva el motivo solo si sin él parece un error. Sin fechas, historia ni descripciones.
- Al cambiar algo, edita su regla en lugar de añadir otra. Bórrala si ya no se aplica o si pasa a vigilarla una comprobación.
- Tamaño máximo: 12 KB. Si no cabe, lleva reglas a su sitio de la tabla; no aprietes las frases.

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

- **Frases y ejemplos:** solo estructuras de las lecciones 1 a 10 de *Minna no Nihongo*, con las excepciones del punto 11 de «Editar o añadir entradas» de CONTENIDO.md, y sin あなた. Lo pide la profesora y ningún chequeo lo comprueba: revisa a mano cada frase nueva.
- **Bloques:** 12 caracteres como máximo, con el punto; con más, las casillas miden menos de 20 px a 320 px de ancho. Los adjetivos な se escriben `では ありません`, con espacio.
- No inventes caracteres ni escribas de memoria un orden de trazos o una lectura.
- Entrega los archivos generados junto con lo que los cambia. Antes de usar o modificar un generador, lee la cabecera de su script:

| Si cambias | Ejecuta |
| --- | --- |
| Una palabra o frase con audio, su lectura, el `id` de su entrada o el `value` o `form` que le da nombre | `npm run audio` |
| Una palabra, un contador o un kana nuevo | `npm run strokes` |
| Los kanji de `collection.json` | `npm run strokes`; añade sus seis frases y revisa `total` en `src/home-intro.ts` |
| Texto con un carácter nuevo, en `public/` o en `src/` | `npm run fonts` |
| El sello, sus colores o las fuentes | `npm run icons` |

## Arquitectura

| Archivo | Qué contiene |
| --- | --- |
| `src/main.ts` | Lo que permanece toda la visita (cabecera, menú, buscador, dificultad, reproductor, ventanas de los kanji) y el cambio de sección |
| `src/view.ts` | El contrato que cumple cada sección: `src/kanji-page.ts` es la portada y `src/content-ui.ts`, las demás |
| `src/lib/related.ts`, `src/search-related.ts` | La hoja de resultados del buscador: qué sale y cómo se dibuja |
| `src/lib/sentence-words.ts` | Qué palabras usa una frase, leída con su lectura |
| `src/lib/word-guide.ts`, `src/word-card.ts` | La tarjeta de una palabra, al señalar sus casillas, y su ventana táctil: qué dice y cómo se dibuja |
| `src/paper.ts`, `src/sentence-ui.ts` | Cómo se dibujan una palabra y una frase en toda la web |
| `src/lib/validate.ts` | Las reglas del formato del contenido, solo para `check:content` y los tests |
| `src/drop-down.ts` | El desplegable: el de dificultad y el de categoría de cada sección |
| `src/view-bar.ts`, `src/view-stack.ts` | Las dos vistas a pantalla completa, la del kanji y la de la palabra: su barra, y cuál va sobre cuál |
| `src/lib/` | Lógica sin DOM, con sus tests al lado (añade los nuevos a `test` en `package.json`) |

- Hay un solo buscador, un desplegable de dificultad, un reproductor y una ventana de kanji para toda la web. No crees otros en una sección.
- `check:content`, el buscador y la tarjeta de una palabra leen las frases con la misma lógica, `readSentence()`. No busques una palabra en una frase por sus caracteres: 今 no está en 今日.
- Lo que distingue a una sección (su audio, su presentación) se declara en `navigation.json`, no con su `id` en el código.
- Una sección no escucha eventos de `window` ni de `document`, y en `hide()` cancela sus temporizadores.
- Todo lo que cambia lo que se ve va en la dirección: `section`, `q`, `difficulty`, `group`, `mode`, `kanji`, `word`. Abrir una vista añade una entrada al historial, también desde otra igual; pasar con sus flechas la sustituye. `kanji` y `word` van en el orden en que se abrieron, y «Volver a…» nombra siempre lo que hay debajo; el 八 de la barra va directo a la página.
- El navegador solo guarda `80kanjis-theme`, `80kanjis-difficulty`, `80kanjis-flashcards` y `80kanjis-help`. El tema y las ayudas no van en la dirección. Guardar algo más es una decisión de producto: pregunta.
- Los tests de `related.ts` usan el contenido real: si cambias el orden de los resultados, revisa qué búsquedas cambian antes de tocar un test.

## Rendimiento

- Sin dependencias en el navegador (`package.json` solo tiene `devDependencies`) y sin nada de terceros.
- Las fuentes van en `src/fonts/` y los iconos en `src/icons/`, nunca en `public/`, para que lleven hash.
- `index.html` precarga solo `content/navigation.json`, `collection.json` y DM Sans. El `fetch` de cada uno usa una URL relativa a `document.baseURI`, sin parámetros ni opciones `cache`, `mode` o `credentials`: si no coincide con su preload, se descarga dos veces.
- Lo que hace falta al cargar se pide a la vez en `boot()`. Lo demás, al usarlo: una sección y su código al señalarla, las frases y los trazos al abrir un kanji, la hoja del buscador al enfocar la caja, la tarjeta de una palabra al pararse en sus casillas y el audio al pulsarlo.
- Una fila se llena al abrirse (`fillOnOpen()`): cada letra del buscador las dibuja todas otra vez.
- Tamaños de referencia, con gzip: JS inicial, 33 KB; CSS, 24; secciones, 6; hoja del buscador, 17; tarjeta de una palabra, 9. Fuentes: 21, 87 y 202 KB. Si un cambio los aumenta de forma apreciable, dilo y justifícalo.

## Colores y temas

- Usa variables de `src/style.css`, con valor claro y oscuro. Al retocar un tema, no cambies el otro.
- **Texto, en cuatro tonos y sin más variantes:** `--text` para kanji y palabras; `--reading` y `--meaning` para lecturas y significados; `--text-soft` para explicaciones y controles; `--muted` para lo auxiliar, nunca sobre las olas del buscador. En oscuro no hay blanco puro.
- **Contraste mínimo:** 7:1 en lo que se estudia, 4,5:1 en el resto y 3:1 en foco, puntos de dificultad, caja y desplegable. `contrast.test.ts` mide los pares que conoce: añade los nuevos, y mide a mano lo que va sobre `--well`.
- **Acento:** `--accent` es para texto; `--accent-fill`, para fondos con `--on-accent` encima.
- **Bordes:** `--control-border` en lo que se pulsa; `--line` en lo que solo separa. Un listado nuevo va sobre `--list`, sin caja en cada fila: las separa `--list-line`, y `--list-lead` marca la primera columna. Toda superficie de estudio lleva `--card-shadow`.
- **Lo que se despliega en `--list`** no lleva caja, solo un fondo más claro, `--list-open`: la banda baja con las formas de un contador, y las frases de una palabra ocupan todo el ancho. Una línea entera separa las entradas; una más corta, sus partes.
- **Colores de los kanji:** verde, el propio; azul, otro de los 80; rojo, de apoyo. Los que no tienen ficha llevan el color del texto y no se pulsan. El amarillo es de los significados que se adivinan.
- **Marca:** solo el 八 y el 見 son fichas de madera, con el mismo peso y tamaño de trazo. El favicon, el `apple-touch-icon` y la portada del audio son planos. La flashcard es una sola cartulina, sin fondos verdes.

## Papel y texto japonés

- Toda palabra y todo kana va en papel cuadriculado, con `squaredWord()` o `layPaper()`; toda frase, con `renderSentence()`. Solo van sin él los 80 kanji de la portada, la lista de resultados del buscador, las líneas de la tarjeta de una palabra, las notas y las lecturas.
- La lectura de una palabra va sobre sus casillas y la reparte `src/lib/furigana.ts`: no repartas ninguna a mano. Mide 11 px o más; si falta sitio, da a la palabra una línea propia antes que encoger la casilla.
- Una frase solo se parte entre bloques. Su lectura va debajo, con espacios.
- La guía discontinua es solo de las casillas grandes: en una pequeña, 二 parece 三.
- **Trazo a trazo** solo se escriben la presentación, el kanji grande de su ventana, la palabra elegida en el buscador y la de la ventana táctil de una palabra, con `writtenKanji()`, `writeWord()` o `writtenWord()`. Al aparecer, en 3 segundos como mucho (la presentación, en uno); al pulsarlos, despacio. Pulsar una de esas casillas nunca abre otra cosa.
- El japonés dentro de texto en DM Sans necesita `font-family: var(--japanese)` o `var(--japanese-reading)`; si no, sale con la fuente del sistema.

## Interacción y accesibilidad

- **Foco:** los anillos son solo para el teclado. Un indicador que no sea un `outline` lleva `:where(:root:not([data-input='pointer']))` en su regla. Si redibujas algo que tenía el foco, dáselo a un elemento cercano.
- **Táctil:** toda zona pulsable mide al menos 44 px; si el botón es más pequeño a la vista, amplíala con `::after`. Los campos de texto usan 16 px o más, o iOS amplía la página.
- **Tarjeta de una palabra:** solo con «Mostrar ayudas», que empieza desactivado; sin él no se descarga nada y las casillas funcionan igual que si no existiera. Sale al parar el puntero o llegar con el teclado, y se va en cuanto se deja la palabra o la tarjeta. Con el dedo es una ventana. Un kanji con ventana propia abre siempre la suya. La palabra que encabeza un verbo, un adjetivo o un adverbio no la tiene.
- **Movimiento:** toda animación tiene su versión quieta con `prefers-reduced-motion`.
- **Lectores de pantalla:** el japonés lleva `lang="ja"`; lo decorativo y lo tapado, `aria-hidden`; un botón de icono, su nombre también en `title`; lo que solo cambia a la vista se anuncia en un `role="status"`. Una tabla convertida en rejilla conserva sus roles ARIA explícitos.
- **Teclado:** pestañas, desplegable y lista de resultados siguen los patrones de WAI-ARIA. Escape borra la búsqueda o cierra la ventana abierta. En el buscador el foco se queda en la caja, e Intro no hace nada hasta que se elige un resultado. Ningún atajo responde mientras se compone texto en japonés (`isComposing`).
- Dentro de un `summary` no pongas botones ni elementos de bloque.

## Medidas que hay que conservar

- **Cabecera:** cabe entre 320 y 1000 px.
- **Menú:** dos líneas como mucho entre 320 y 430 px, con cualquier sección activa. Si cambia de alto, actualiza `.section-nav:empty`, que reserva su sitio.
- **Buscador:** está en el mismo sitio en todas las secciones. El texto de ayuda más corto cabe en 124 px y todos empiezan por «Busca».
- **Portada:** la primera fila de kanji se ve sin desplazarse a 1280 × 800 y a 375 × 667.
- **Hoja del buscador:** mide lo mismo con cualquier búsqueda, para que nada salte al escribir. Compruébala con かい力, 高校／高等学校, 召し上がります e いえ de 320 a 1280 px.
- **Ventana de un kanji:** se ancla arriba, para que las pestañas no se muevan al cambiar de contenido. A 320 px ningún significado parte una palabra.

## Créditos

Los exigen las licencias de KANJIDIC2 (CC BY-SA 4.0) y KanjiVG (CC BY-SA 3.0). No los quites de la ventana de ayuda ni de los `CREDITS.txt` de `public/data/`, `public/strokes/` y `public/audio/`.

# Contenido de estudio

Los archivos de `public/` son la fuente de la verdad publicada. El navegador los lee directamente y Vite los copia a `dist/` sin transformarlos. No hace falta una base de datos ni acceder al vault desde el servidor de build.

## Archivos

| Sección | Fuente canónica | Qué contiene |
| --- | --- | --- |
| Kanjis | `public/collection.json` | Los 80 kanji y sus palabras, con lecturas, significados y dificultades |
| Menú | `public/content/navigation.json` | Orden, etiquetas, tipos, archivos y carpeta de audio de las secciones |
| Contadores | `public/content/counters.json` | Los contadores y los números; lecturas, variantes, preguntas, un ejemplo en japonés y una frase de uso diario por forma, y la dificultad de cada contador |
| Kana | `public/content/kana.json` | Los sonidos básicos, los que llevan marcas y las combinaciones, en hiragana y katakana |
| Verbos | `public/content/verbs.json` | Verbos y expresiones en forma ます, cada uno con cuatro ejemplos (presente y pasado, afirmativo y negativo): primero los 20 verbos esenciales, luego los del curso y las expresiones; la dificultad de cada verbo |
| Vocabulario | `public/content/vocabulary.json` | Palabras agrupadas por temas, cada una con su dificultad |
| Adjetivos y adverbios | `public/content/modifiers.json` | Adjetivos い y な, cada uno con cuatro ejemplos (presente y pasado, afirmativo y negativo), y adverbios con dos; la dificultad de cada entrada |
| Frases de los kanji | `public/content/kanji-sentences.json` | Seis frases para la ventana de cada uno de los 80 kanji: dos básicas y cuatro con adjetivos, adverbios y contadores |
| Esquema de edición | `public/content/study.schema.json` | Formato de los archivos nuevos para editores compatibles con JSON Schema |

`npm run check:content` imprime cuántas entradas y frases hay, en total y por dificultad.

Cada archivo nuevo declara `version`, `kind`, `title`, `description`, `sources`, `groups`, `guides` y `entries`. La página muestra `description` al abrir «Notas para estudiar», y `title` solo a los lectores de pantalla, porque el menú ya nombra la sección. Los textos de estudio y sus clasificaciones viven en esos archivos, no en los componentes TypeScript.

El menú conserva primero las secciones principales. `placement: "support"` coloca Vocabulario y Kana separados al final, a la derecha, en el orden del archivo; en móvil sigue visible mientras el menú principal permite desplazamiento horizontal.

Una sección léxica puede declarar `layout: "cards"` en el menú, como Vocabulario. Sus entradas se muestran como fichas compactas en tantas columnas como quepan y sin igualar alturas. Los filtros ocupan varias líneas en lugar de desplazarse. Con «Todo», las fichas aparecen en orden aleatorio en cada visita y cada una indica su grupo en el pie; con un grupo seleccionado, siguen el orden del archivo, que conviene que siga teniendo sentido, y no repiten el grupo. Las fichas no se despliegan, así que una sección en fichas no puede tener entradas con `examples`; los tests lo comprueban. Sin `layout`, la sección usa filas, como Verbos y Adjetivos y adverbios.

En Kana, los tres grupos comparten las mismas once columnas por familia de sonidos: vocales, k/g, s/z, t/d, n, h/b/p, m, y, r, w y ん, desde la derecha. Así, か・が・きゃ・ぎゃ quedan en la misma columna. `position.row` avanza hacia abajo dentro de cada grupo: los básicos y dakuten usan a・i・u・e・o; handakuten ocupa un segundo bloque de cinco filas en la columna h/b/p. Las combinaciones usan bloques ya・yu・yo, seguidos de las variantes con dakuten y handakuten en sus mismas columnas. Se admiten hasta quince filas y se conservan los huecos de や・ゆ・よ y わ・を. Se comprueba que no haya posiciones duplicadas dentro de un grupo. Los tres grupos comparten el desplazamiento horizontal, también al filtrar o buscar.

## La colección de los 80 kanji

`public/collection.json` guarda los 80 kanji en su orden, cada uno con sus tres palabras. Una palabra se define una sola vez, aunque salga en varias filas, así que todas comparten su lectura, su significado y su dificultad.

```json
{
  "version": 1,
  "kanji": [
    {
      "character": "一",
      "meanings": ["uno"],
      "onyomi": ["イチ", "イツ"],
      "kunyomi": ["ひと", "ひと.つ"],
      "difficulty": "easy",
      "vocabulary": ["一つ", "一ぴき", "一年生"],
      "sourceUrl": "https://www.edrdg.org/wiki/KANJIDIC_Project.html"
    }
  ],
  "vocabulary": [
    { "written": "一つ", "reading": "ひとつ", "meaning": "una cosa", "difficulty": "easy" }
  ]
}
```

- `difficulty` es obligatoria en cada kanji y cada palabra: `easy`, `medium`, `hard` o `null` (Sin marcar).
- Las lecturas on van en katakana y las kun, en hiragana. Un punto separa el okurigana (`み.る`). Uno de los dos grupos puede estar vacío, pero no los dos. Son una selección práctica: la lectura completa de cada palabra manda sobre ellas.
- `inflection` solo la llevan las palabras que se conjugan: `verb`, en forma de diccionario (見る), o `i-adjective` (大きい). Así, 円けい no se toma por un adjetivo ni 耳たぶ por un verbo. Si falta, `npm run check:content` rechaza la primera frase que la conjugue.
- `note`, en español, es opcional. `sourceUrl` es obligatoria y usa HTTPS.
- `supportingKanji` describe los kanji de apoyo, que salen en las palabras y no son de los 80 (個, 色, 庭, 時 y 前). No tienen fila ni dificultad. Todo kanji escrito en una palabra tiene que estar en `kanji` o en `supportingKanji`.
- `kanjiReview` registra la versión del diccionario con que se revisaron los significados y las lecturas.
- El archivo usa dos espacios de sangría, un campo por línea y un orden estable, para que `git diff` se lea bien.

## Procedencia y criterios

Cómo se llegó a cada decisión está en [CONTENIDO-HISTORIAL.md](CONTENIDO-HISTORIAL.md). Siguen vigentes:

- **Los 80 kanji y sus palabras** vienen de **80 kanjis x 3 palabras.pdf**, que no está en el repositorio. Se conservan su orden, su escritura y sus lecturas, salvo las excepciones del historial. Sus significados y lecturas se revisaron con KANJIDIC2 y KanjiPedia; los criterios y la forma de actualizarlos están en `public/data/CREDITS.txt`.
- **Las fuentes** se declaran en `sources`. Las del vault llevan el nombre, la ruta relativa de la nota y su SHA-256 al importarla. No hay sincronización automática: un cambio posterior en el vault se traslada a mano al JSON.
- **Significado y nota:** `meaning` es solo la traducción y `note`, el matiz de registro, uso o contexto (`cena` y `coloquial`, no `cena, coloquial`). La nota se entiende sola.
- **Grafía de las palabras nuevas,** la de clase: solo se escriben con kanji los 80, los de apoyo (個 色 庭 時 前), 何, 今 y 間 (時間). El resto va en kana, también dentro de una palabra (ち下てつ, 月よう日). Una palabra con lectura especial va entera en kana si alguno de sus kanji no está en esa lista (あした, けさ). Las entradas anteriores conservan la suya, así que conviven 晩ご飯 y あさごはん.
- **Lo que no se importa:** los demostrativos, las palabras interrogativas, las partículas, los conectores, las frases hechas, los préstamos en desuso y los nombres de ciudades.
- **Las frases se escriben para esta web.** Solo usan palabras de la web, con su lectura y su grafía: una entrada o una palabra de un kanji, no una parte de otra (答え, en 答え合わせ). Usan sobre todo el vocabulario de las hojas de clase y dicen algo que se diría de verdad. Los animales y objetos que no son palabras de la web van en kana (ねこ, つる). Ninguna repite otra.
- **Los negativos** usan 〜くないです y 〜くなかったです en los adjetivos い, y 〜では ありません y 〜では ありませんでした en los な, nunca じゃ.
- **Las dificultades revisadas a mano** mandan sobre el criterio: no las recalcules. El historial dice cuáles son.
- **El nivel del JLPT** sale de las listas de Jonathan Waller ([tanos.co.uk](https://www.tanos.co.uk/jlpt/)), en la versión de [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks). Son orientativas y tienen huecos: si una palabra falta, se estima por sus partes o por su frecuencia.
- **Los verbos esenciales** siguen el orden de su lista, que no es alfabético. **Los contadores** parten de la imagen de clase, y las celdas vacías de las centenas y los millares se dejan vacías.
- **Los kana** siguen la referencia de la Embajada de Japón y se muestran en Noto Sans JP, no en la fuente decorativa de los kanji.
- **La lectura** no se repite en las entradas escritas solo en hiragana (あさ), igual que en las frases sin kanji. Las de katakana la muestran en hiragana (バス, ばす).

## Editar o añadir entradas

1. Edita el archivo de la sección. Conserva el `id` de una entrada existente, aunque corrijas su grafía o significado: será su identidad al usarla en un quiz u otra vista.
2. Para una entrada nueva, elige un `id` único y estable, con letras latinas minúsculas, números y guiones.
3. Usa un `group` y un `sourceId` declarados en el mismo archivo. Añade la fuente si no existe.
4. Las lecturas léxicas se escriben en hiragana. Las variantes de contadores se guardan como lecturas distintas dentro de `readings`, nunca escondidas en un campo de texto.
5. Guarda las cantidades de un contador ordenadas y sin duplicados. Cada forma y pregunta incluye un `example` con un uso real en japonés (`written`), su lectura en kana (`reading`) y su traducción (`meaning`), que la tabla muestra en la columna «Ejemplo»: `一本の 鉛筆`, `いっぽんの えんぴつ`, `un lápiz`. Separa los bloques con espacios, como en los ejemplos léxicos; la lectura tiene los mismos bloques y los préstamos pueden quedarse en katakana. La validación comprueba que el ejemplo escriba la forma (一本, 何本) y que su lectura use una de las de la forma (いっぽん, no いちほん). Las formas usan «número の cosa» (`二枚の 写真`), en el mismo orden que el español; las fechas, mes y día (`七月 七日`); los números, un precio en yenes (`三百円`), y las preguntas, una frase completa (`卵は 何個 ありますか。`). Cada forma y pregunta lleva además una `sentence`, con los mismos campos y las mismas reglas: una frase completa de uso diario, en forma cortés, que termina en 。, ？ o ！ y que la tabla muestra en la columna «Frase» (`鉛筆を 一本 ください。`). En la frase el número con el contador va donde se dice, tras la cosa y su partícula, así que completa lo que muestra el ejemplo. La frase usa el mismo concepto que el ejemplo, en una situación de uso diario: el mismo objeto (一本の 鉛筆 → 鉛筆を 一本 ください。), la misma fecha (七月 七日 → 七月 七日は たなばたです。) o, en la pregunta, la misma cosa (鉛筆は 何本 ありますか。 → 鉛筆を 何本 買いましたか。). Lo comprueba un test. Siempre que se pueda, cada forma usa un ejemplo concreto y distinto de un uso real del contador, para que sus diez filas muestren todo lo que cuenta (〜本: un lápiz, dos botellas… siete películas, diez llamadas de teléfono), en vez de repetir una categoría genérica como «objetos alargados». En el contador general 〜つ, usa conceptos que no tengan un contador más adecuado (preguntas, ideas, razones), no objetos que ya tienen el suyo (una manzana se cuenta mejor con 〜個). Comprueba que cada objeto se cuenta así en el japonés actual; evita los usos tradicionales o dudosos, como 〜羽 con conejos. Los números (百, 千, 万) usan precios, el uso más habitual al empezar, y `value` conserva la cantidad numérica para ordenar y validar. `special` indica una lectura irregular o un cambio de sonido; no es una dificultad de estudio.
   Cada contador declara además su `difficulty` (`easy`, `medium` o `hard`): lo que cuesta aprender sus lecturas y su uso, no lo pronto que se necesita. Fácil, sin cambios de sonido o solo el patrón いっ・はっ・じゅっ (〜枚, 〜台, 〜個, 〜冊, 〜週間, 〜歳, 千, 万); medio, terminaciones que alternan o unas pocas lecturas irregulares (〜本, 〜匹, 〜杯, 〜足, 百, 〜人, 〜か月, que además se confunde con 一月); difícil, series que hay que aprender de memoria o un uso difícil de delimitar (〜つ, 〜日, 〜日間, 〜羽, 〜頭 frente a 〜匹). Las fechas son difíciles aunque se necesiten desde el principio: quien filtra por «Fácil» busca lo que menos esfuerzo cuesta. La cabecera la muestra con los puntos de las fichas de kanji, y la página filtra por ella en una segunda fila, sin título y con el tono de cada nivel, que se combina con la de grupos (fáciles de objetos: `?section=counters&group=objects&difficulty=easy`). Un contador nuevo necesita su dificultad; la validación rechaza uno sin ella.
6. Si el cambio necesita una explicación, usa `note`, `notes` o una guía en `guides`, según el tipo de entrada.
   Una entrada léxica puede llevar `examples`, con frases que usen la propia entrada y vocabulario que ya esté en la web. Con ejemplos, la fila se despliega para mostrarlos. Cada ejemplo tiene `written`, `reading` y `meaning`, como los de las guías. En `written` y `reading`, separa los bloques con espacios, como en los libros para principiantes (`休日は 遅く 起きます。`): la frase solo salta de línea en esos espacios. `reading` va en kana, sin kanji; los préstamos pueden quedarse en katakana (`コーヒーを のみます。`). Si la frase no tiene kanji, `reading` repite `written` y la lectura no se muestra (`テニスが できます。`). La validación rechaza un ejemplo que no contenga la entrada, aunque esté conjugada (起きました cuenta para 起きます).
   Un grupo léxico puede declarar `inflection`: `"i-adjective"`, `"na-adjective"` o `"verb"` (verbos en forma ます, como los tres grupos de Verbos). Cada ejemplo de sus entradas indica entonces su `form` (`present-affirmative`, `past-affirmative`, `present-negative` o `past-negative`), y la fila muestra los cuatro en una tabla de 2 × 2 (afirmativo arriba y negativo abajo; presente a la izquierda y pasado a la derecha), cada uno con el nombre de su forma. Tienen que ser los cuatro y en ese orden, y cada frase debe terminar con la forma cortés correspondiente, en la escritura y en la lectura: la validación rechaza `きれくないです`, `べんりではありません` o `起きません` en el lugar del pasado negativo. Los verbos terminan en 〜ます, 〜ました, 〜ません y 〜ませんでした, sin preguntas ni invitaciones, y además la frase contiene la entrada seguida: 写真を 撮りました, no 写真を 三枚 撮りました. Escribe `では ありません` con espacio, como `覚えて います`: ありません es otra palabra, y así el bloque más largo cabe en una línea a 320 px.
   Cada entrada léxica declara su `difficulty` (`easy`, `medium` o `hard`), con el mismo sentido que en los contadores: lo que cuesta aprenderla. La validación rechaza una entrada sin ella. La página la muestra con los puntos de las fichas de kanji y filtra por ella en una segunda fila, como en Contadores. Una entrada que también es una palabra de la colección conserva la dificultad que tiene allí (小学校, 青い, los meses), y un test lo comprueba. 早い／速い no es la misma entrada que 早い: hay que distinguir los dos kanji, y queda en medio. Una dificultad revisada a mano (ver «Procedencia y criterios») manda sobre el criterio. Para las demás, se decide en dos pasos, y queda el nivel más alto:
   - **Sus trampas.** Sin ninguna, fácil. Medio: un segundo sentido o un matiz (かれ: él; novio, ごはん), un préstamo acortado (パソコン, デパート), una pareja que se confunde (さむい/つめたい), una partícula propia (会います, すき) o una forma que engaña al conjugar (いい, かっこいい, きれい). Difícil: una lectura especial de kanji que se estudian (八百屋), un uso que depende de con quién se habla o de quién es (しゅじん, かない, 僕, くれます, 召し上がります) o un adjetivo な que parece い y además lleva が (きらい). Los kanji ajenos al curso no cuentan: 鸚鵡 se juzga como おうむ, porque la lectura siempre se ve.
   - **Su nivel del JLPT,** que solo puede subirla. N5 no cambia nada; N4 y N3 la suben al menos a medio; N2, N1 y las palabras demasiado raras para estar en las listas, a difícil. Las palabras de las hojas de clase de noviembre (`class-handouts`) cuentan como N5; las nuevas hojas de cálculo de diciembre (`course-spreadsheet`) sí usan el JLPT para subir la dificultad, por decisión expresa en la revisión del PR. Los préstamos que se reconocen al oírlos no suben. Que una palabra haya que memorizarla sin pista tampoco la sube, porque eso ya lo mide el JLPT: 宿題 y ぎゅうにゅう son N5, no tienen trampa y son fáciles.
   Una entrada léxica que es la misma palabra que una de la colección la enlaza con `sameAs` (`"word:げん気"` en 元気), aunque se escriba de otra forma. Comparten las frases y, si suenan igual, la grabación. Si además tienen la misma dificultad, el buscador las muestra una sola vez. `npm run check:content` exige el enlace cuando se escriben igual y lista las parejas con dos dificultades. 早い／速い no se enlaza, porque es otra entrada.
7. Cada contador lista en `endings` sus terminaciones en hiragana (por ejemplo `["ほん", "ぽん", "ぼん"]`), que se muestran en su cabecera. Van de más a menos frecuentes: una forma o la pregunta cuenta una vez si alguna de sus lecturas termina así. La validación rechaza una terminación que ninguna lectura use o un orden que no respete esa frecuencia. Las lecturas irregulares, como ひとり o ついたち, no necesitan terminación propia.
8. Si añades un kanji a la colección, añade también sus seis frases en `kanji-sentences.json`, en la misma posición. Cada frase tiene `written`, `reading` y `meaning`, con los bloques separados por espacios como en los ejemplos léxicos; `simple` lleva dos y `advanced`, cuatro. Cada frase tiene su audio en `public/audio/sentences/`: si cambias, añades o mueves una frase, ejecuta `npm run audio` (con `lameenc` instalado) e incluye los MP3 y `generation.json` en el commit. `npm run check:content` falla si el audio de alguna frase no corresponde a su texto y su lectura. Si el motor leyera mal una palabra, el script se detiene y lista las frases: corrígela como explica la cabecera de `scripts/generate-audio.py`.
9. Si el texto usa un carácter que no aparecía antes (un kanji, un kana o un símbolo nuevo), ejecuta `npm run fonts` e incluye en el commit los archivos regenerados de `src/fonts/`. Las fuentes solo contienen los caracteres del contenido; consulta las limitaciones en la cabecera de `scripts/subset-fonts.py`. Si añades un kanji a `collection.json`, ejecuta también `npm run strokes`, que genera sus trazos en `public/strokes/`.
10. Cada contexto usa palabras del nivel de lo que muestra o más fáciles. Los ejemplos de una entrada fácil, las frases de un kanji fácil y el ejemplo y la frase de cada forma de un contador fácil solo usan palabras fáciles; los de uno medio, fáciles y medias; los de uno difícil, cualquiera. Cuentan todas las palabras de la web: sustantivos, verbos, adjetivos, adverbios y contadores (las horas, como 七時, son medias). No cuentan la propia entrada, las formas del propio contador ni, en las frases de un kanji, la palabra que lo escribe: 川, 虫, 田, 雨 y 口 son fáciles, pero ninguna palabra con ellos lo es. Una palabra que está en dos listas cuenta con su nivel más fácil: 早い es fácil en la colección, aunque 早い／速い sea medio. Las guías no ilustran ninguna entrada y quedan fuera. Si cambias la dificultad de una palabra, `npm run check:content` dice qué frases dejan de cumplir la regla.
11. Las frases y los ejemplos solo usan estructuras de las lecciones 1 a 10 de *Minna no Nihongo*, el nivel de la clase. Lo propuso la profesora en noviembre de 2026. Lo que viene del material importado puede ignorar ese límite: los 80 kanji y sus palabras, los contadores y las entradas y guías de las notas y las hojas de clase. Así:
    - los contadores y las duraciones (三冊, 二つ, 二週間) valen en cualquier sección;
    - una palabra importada lleva su construcción propia: 入る, 座ります y 立てる con に, 歩きます y 出る con を, 見える, ノートに 書きます, スペインごに 訳します, y los verbos que son en sí una estructura posterior (くれます, 覚えています, できます, 心が折れます, 苦しみます, 召し上がります);
    - las guías de las notas explican lo que se trabaja en clase, aunque sea posterior (しずかで べんりです).

    Además, valen en toda la web, por indicación de la profesora:
    - el pasado de adjetivos y nombres de la lección 12 (面白かったです, 雨ふりでした);
    - には y にも (日本には 火山が たくさん あります, スペインにも 山が あります);
    - に de finalidad (お花見に 行きませんか, 準備に 八日間 かかりました) y に de lugar (コーヒーに さとうを いれました);
    - まだ con negativa (えいがは まだ 始まりません);
    - の en usos sencillos (日本までの ひこうき), pero no en oraciones de relativo (気もちの いい 休日).

    Lo que rodea a esas palabras sí se limita a las lecciones 1 a 10. Quedan fuera, entre otras estructuras:
    - el complemento con は en lugar de を (肉は 食べません → わたしは 肉を 食べません) y は en lugar de が (てん字は 分かりません → てん字が 分かりません);
    - では y とは (鉛筆では 書きません → 鉛筆で…);
    - el sujeto con が delante de un verbo (ともだちが 来ます → ともだちは 来ます) o de un adjetivo (足が 長いです → かれの 足は 長いです), salvo con あります, います, 分かります, できます y los adjetivos como すき o 上手;
    - la forma て (書いて ください), los adjetivos como adverbio (早く 起きます) y la forma de diccionario en una frase;
    - で de causa, de ocasión o de edad (雨の音で 起きました, 旅行で 撮りました, 六歳で), に con 買います (ははに 買いました) y あります para un acontecimiento (コンサートが あります);
    - と 言います y las oraciones de relativo.

    Sí valen la palabra de tiempo con は (きのうは, 日よう日は) y 〜が あります para horarios y obligaciones (授業が あります, しごとが ありました), como 約束が あります en la lección 9.

    Las frases no usan あなた: a la profesora no le gusta, y en japonés se evita si se sabe el nombre. La entrada de Vocabulario lo explica. `npm run check:content` no comprueba la gramática: revisa a mano cada frase nueva o cambiada.
12. Cada frase declara su `difficulty` (`easy`, `medium` o `hard`): lo que cuesta entenderla. La llevan las frases de los kanji, los ejemplos de las entradas y la `sentence` de cada forma de un contador; no la llevan los ejemplos de las guías ni el `example` de un contador, que no es una frase. Se decide así:
    - **Su palabra más difícil,** contando la propia entrada y el contador: 本を かします es difícil porque かします lo es. Una frase fácil solo tiene palabras fáciles.
    - **Un nivel más si pide mucho a la vez.** Una fácil de cinco bloques o más pasa a media. Una media pasa a difícil con cuatro palabras medias, o con tres si tiene cinco bloques o más. No cuentan como bloque この, その ni あの, y では ありません cuenta con la palabra anterior.
    - **Las palabras en kana que no son de la web** se juzgan a mano, con el criterio del punto 6: うさぎ es N3, y その うさぎは 四歳です es media.

    La gramática no cuenta, porque todas las frases son de las lecciones 1 a 10. `npm run check:content` rechaza una frase más fácil que una de sus palabras y dice qué nivel le corresponde. También lista las ajustadas a mano, que son las que no siguen el criterio. Si bajas la dificultad de una palabra, sus frases aparecen en esa lista: bájalas también si ya no hay otra razón.

Ejemplo de una entrada léxica:

```json
{
  "id": "verb-tabemasu",
  "written": "食べます",
  "reading": "たべます",
  "romaji": "tabemasu",
  "meaning": "comer",
  "group": "main",
  "difficulty": "easy",
  "sourceId": "verbs-note"
}
```

Las dificultades de los 80 kanji siguen asociadas a `collection.json` y sus identificadores originales. Tienen un audio generado cada palabra de `collection.json`, cada frase de los kanji y cada frase de las secciones que declaran `audio` en el menú: si cambias, añades o quitas una, ejecuta `npm run audio` (ver la cabecera de `scripts/generate-audio.py`). Vocabulario y Kana no tienen audio. Contadores, Verbos, Vocabulario y Adjetivos y adverbios guardan la dificultad de cada entrada en su propio archivo; Kana no tiene.

Para añadir otra sección léxica, crea un archivo con `kind: "lexicon"` y añádelo al menú (`navigation.json`). Si sus entradas llevan `examples`, declara en su línea del menú `audio`, el nombre de su carpeta en `public/audio/`, y ejecuta `npm run audio`. Un grupo de adverbios lleva `use: "adverb"`. No requiere tocar el código ni otro componente de presentación. Los tipos nuevos de contenido sí necesitan su definición y su vista.

## Validar un PR

```sh
npm run check:content
npm test
npm run build
npm run check:build
```

La validación comprueba versiones, campos obligatorios y desconocidos, IDs únicos, rutas seguras, fuentes, referencias de grupos, lecturas, correspondencias hiragana/katakana, cantidades ordenadas y que las fuentes incluyan todos los caracteres. Una frase se lee palabra a palabra, con su lectura, igual que en el buscador (`src/lib/sentence-words.ts`). La validación rechaza un kanji que no forme parte de una palabra de la web o una lectura distinta de la suya (川 solo, さんほん en lugar de さんぼん). Acepta las formas conjugadas (休みませんでした, 嬉しかった) y el verbo de una expresión aunque haya algo en medio (写真を 三枚 撮りました). También comprueba que haya frases para todos los kanji, en el orden de la colección, y que las cuatro avanzadas usen adjetivos, adverbios y contadores. Una palabra en kana que no es de la web pasa sin aviso: revísala a mano, igual que la naturalidad de la frase y su traducción.

El chequeo del build verifica que los JSON publicados son idénticos a los archivos canónicos.

`Validate pull request` ejecuta estas comprobaciones en cada PR, sin publicar. El workflow de Pages las repite antes de desplegar los cambios de `main`.

Revisa también los cambios de significado y pronunciación: una validación estructural no puede decidir si una traducción es correcta.

## URLs estáticas

La página de entrada sigue siendo la colección de 80 kanji. Las otras secciones usan `?section=counters`, `?section=kana`, `?section=verbs`, `?section=vocabulary` y `?section=modifiers`. `q` conserva la búsqueda, `group` el filtro de las secciones nuevas y `difficulty` el de dificultad (`?section=vocabulary&group=topic-5&difficulty=easy`). La dificultad es la misma en toda la web y el navegador la recuerda: una dirección con un nivel válido la cambia para todas las secciones.

Todas usan el mismo `index.html`. Se pueden abrir, compartir y recargar desde un subdirectorio de GitHub Pages o un CDN, sin rutas de servidor ni reglas de reescritura.

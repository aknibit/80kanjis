# Historial del contenido

De dónde salió cada parte del contenido y qué se decidió en cada revisión, por orden. Aquí no hay reglas: las vigentes están en [CONTENIDO.md](CONTENIDO.md), que manda si algo no coincide. Los totales son los del día en que se escribieron; los de hoy los imprime `npm run check:content`.

Los 80 kanji y sus palabras vienen de **80 kanjis x 3 palabras.pdf**, que no está en el repositorio. Se conservan su orden, su escritura y sus lecturas, con estas excepciones:
- Los siete huecos marcados `duplicado` se completan con la palabra que les corresponde en otra parte del PDF: 一年生, 小石, 左右, 右手, 女子, 名人 y 小学校.
- Se escriben con su kanji 月見, 川上, 川下, 木の上, 休日 y 力もち (en el PDF, con カ de katakana), y también 個, 色 en 音色 y 庭 en 庭木, 中庭 y 校庭.
- Se corrigieron la redacción, los acentos o las mayúsculas de 30 traducciones.

Los significados y las lecturas de los 80 kanji se revisaron con KANJIDIC2 y KanjiPedia. Los criterios y la forma de actualizarlos están en `public/data/CREDITS.txt`.

La importación inicial del 16 de noviembre de 2026 usa las notas temáticas de **日本語 / Primer curso organizado**, que ya documentan correcciones del archivo original. Se conservan sus lecturas, traducciones y distinciones de uso. Las redacciones personales y el archivo de apuntes sin corregir no se han importado.

En el vocabulario, `meaning` es solo la traducción y `note` recoge el matiz de registro, uso o contexto (`cena` y `coloquial`, en lugar de `cena, coloquial`). Las fichas muestran la nota más pequeña y en gris. El 16 de noviembre de 2026 se separaron así 29 significados importados, sin cambiar su contenido salvo para que la nota se entienda sola (`«viajar» se dice りょこうします`). Ese día también se escribieron con kanji tres entradas que estaban en kana, siguiendo el criterio del curso de usar kanji aunque sean poco frecuentes (林檎, 鸚鵡): うち como 家／内, くし como 櫛 y みかん como 蜜柑. Siguen en kana おかき, ひよこ y ものづくり, que se escriben así habitualmente, y los préstamos en katakana.

Las fuentes del vault se registran con el nombre, la ruta relativa de la nota y su SHA-256 en el momento de importación. La huella identifica esa revisión; el build no exige tener iCloud u Obsidian disponibles. El vault original no se modifica. Los cambios posteriores se trasladan al JSON y se revisan en el PR; no hay sincronización automática que pueda sobrescribir una edición.

Los contadores parten de la imagen proporcionada. Se distinguen duración en días y días del mes, y 百・千・万 se tipifican como números. El calendario se completa hasta el 31 con `new additions.md`. `editorialNotes` documenta la normalización de とお y las decisiones de transcripción. Las celdas vacías de las centenas y los millares no se rellenan automáticamente. Las referencias de consulta están en `sources`. Los ejemplos en japonés de cada forma y pregunta, y la dificultad de cada contador, se añadieron para esta web el 19 de noviembre de 2026; los ejemplos traducen los usos en español que ya tenía cada forma, salvo donde no había una frase natural: «cinco opciones» pasó a «cinco puntos clave» (五つの ポイント), «diez promesas» a «contar hasta diez» (十まで 数える, porque 十 solo se lee とお al contar), «cinco piezas de puzle» a «cinco botones», y las duraciones, edades, fechas y cantidades, que eran genéricas («tres días», «día tres del mes», «trescientos»), a usos concretos (三日間の 雨, 三月 三日, 三百円). Ese mismo día se añadió una frase de uso diario por forma y pregunta, escrita para esta web: en tiendas, en casa, en clase o al quedar (きっぷを 一枚 ください。, 十二日は ははの たん生日です。). Más tarde ese día se reescribieron con el vocabulario de clase (ver más abajo).

Los verbos empiezan por el grupo `essentials`: los 20 verbos esenciales, en el orden de la lista proporcionada (de 起きます a 寝ます), que no es alfabético. Diecisiete ya estaban en la nota del curso y conservan su `id` y su fuente; 飲みます, 写真を撮ります y テニスをします se añadieron desde esa lista. Todos los verbos de la sección, no solo los esenciales, llevan cuatro ejemplos escritos para esta web, no importados del vault, uno por forma cortés: frases cortas que solo usan palabras de la propia web (vocabulario, adjetivos, contadores y las palabras de los 80 kanji). たばこ, en dos ejemplos de 吸います, es la excepción: solo aparece en el significado del verbo. Revisa su traducción como cualquier otro contenido.

Los adjetivos y adverbios siguen el mismo criterio: sus ejemplos se escribieron para esta web el 16 de noviembre de 2026 y solo usan palabras de la propia web. Una palabra cuenta si es una entrada o una de las palabras de un kanji. No basta con que forme parte de otra (答え, en 答え合わせ) ni con que su kanji esté entre los 80 (川 o 水 solos): el 17 de noviembre se cambiaron tres frases por esos motivos. Cada lectura coincide con la que da la web para esa palabra. Cada adjetivo tiene cuatro, uno por forma cortés, en el orden en que se trabajan en clase: presente afirmativo, pasado afirmativo, presente negativo y pasado negativo. Las guías de conjugación siguen el mismo orden. Los negativos usan las formas del curso: 〜くないです y 〜くなかったです en los adjetivos い, y 〜では ありません y 〜では ありませんでした en los な, nunca じゃ. きれい y いい tienen ejemplos de sus formas negativas, que son las que más confunden (きれいでは ありません, よくないです). Los adverbios tienen dos ejemplos; las frases que tenían como nota (`とても おもしろいです。`) pasaron a ser ejemplos con traducción, y あまり y ぜんぜん conservan la nota de que se usan con una forma negativa. Ese día también se juntaron los adjetivos い: おいしい, まずい, あまい y いい estaban detrás de los な.

Las frases de los kanji se escribieron para esta web el 18 de noviembre de 2026, con el mismo criterio que los ejemplos de verbos y adjetivos: solo usan palabras de la web, con su lectura y su grafía (子ども, 火じ, でん車). Cada kanji tiene dos frases básicas y cuatro más elaboradas; cada una de esas cuatro usa un adjetivo, un adverbio o un contador, y entre las cuatro aparecen los tres. Una frase escribe su kanji como parte de una palabra. Por eso, hasta el 19 de noviembre, los únicos precios eran 百円 y 千円, y los meses, los de la colección (二月, 四月, 七月…). Ese día Vocabulario incorporó 円 y los doce meses. Las frases no se repiten entre kanji. Viven en un archivo aparte porque solo hacen falta al abrir una ventana: así la colección que se carga con la página sigue pesando lo mismo.

El 19 de noviembre de 2026 se incorporó el vocabulario de las hojas de clase de los temas 1 a 9 (fuente `class-handouts`):
- 210 entradas nuevas: 174 en Vocabulario, 6 en Verbos y 30 en Adjetivos y adverbios;
- un tema nuevo, «Tiempo y calendario»;
- los contadores 〜時 y 〜分.

«Lugares y edificios» pasó a llamarse «Lugares y transporte».

Las palabras nuevas siguen la grafía de clase:
- solo se escriben con kanji los 80, los de apoyo (個 色 庭 時 前), 何, 今 y 間 (時間);
- el resto va en kana, también dentro de una palabra (ち下てつ, 月よう日, 先しゅう, らい年);
- una palabra con lectura especial va entera en kana si alguno de sus kanji no está en esa lista (あした, けさ).

Las entradas anteriores conservan su grafía, así que conviven 晩ご飯 y あさごはん, o 難しい y あたらしい. 赤い, 白い, 青い, 大きい y 小さい ya eran palabras de los 80 kanji; se añadieron a Adjetivos para mostrar sus cuatro formas. Por la misma razón, Vocabulario tiene los doce meses, aunque seis ya estaban en la colección.

No se importaron:
- los demostrativos ni las palabras interrogativas (これ, どこ, いくら), que las frases usan en kana;
- las frases hechas (もしもし, いただきます);
- los préstamos en desuso (ワープロ, テレホンカード);
- los nombres de ciudades.

Desde ese día, los contextos (las frases de los kanji y los ejemplos de todas las secciones) usan sobre todo el vocabulario de esas hojas y solo la gramática de los temas 1 a 9:
- です y ます en presente y pasado, afirmativo y negativo;
- los adjetivos い y な;
- 好き, 上手, 分かります, あります e います;
- から para dar la causa;
- ませんか y ましょう;
- あげます y もらいます;
- もう y まだ.

No usan la forma て, salvo 〜て ください y la entrada 覚えて います. Tampoco usan 〜たい, 〜に なります ni la forma simple.

Ese día se reescribieron los ejemplos y las frases de los contadores que usaban otras palabras (理由, 友達, 紙, 映画) o gramática posterior (持って います, 住んで います, 一歳に なります). Los animales y objetos que no son palabras de la web se escriben en kana (ねこ, ぞう, つる, きって): así se ven sus usos sin añadir kanji que no se estudian. Más tarde, la frase de cada forma pasó a usar el mismo concepto que su ejemplo: 148 parejas hablaban de cosas distintas (二つの アイデア / パンを 二つ ください。).

También se reescribieron 99 ejemplos de verbos y de adjetivos y adverbios que usaban palabras del vault que no están en las hojas (弁護士, 怠け者, 王さま, 鸚鵡, 税金, 字幕, 満月, 年賀状). Ahora tratan situaciones de clase: horarios, transporte, compras, comida, aficiones y familia (まいあさ 七時に 起きます。, バスで 美術館へ 行きました。). Esas palabras siguen en Vocabulario. En los ejemplos de verbos y adjetivos ya no aparecen; en los contadores solo quedan donde muestran un uso que el vocabulario de clase no cubre (一羽の 鸚鵡, 七枚の 年賀状).

Ese mismo día se reescribieron 116 de las 480 frases de los kanji:
- las que usaban palabras del vault que no están en las hojas (弁護士, 喫茶店, 鸚鵡, 税金, 筆箱);
- las que usaban gramática posterior al tema 9 (寝て います, 入って います, より);
- las que repetían un ejemplo de otra sección (机の 上に 辞書が あります。);
- otras, para que todas las palabras nuevas aparezcan al menos en un contexto.

Las frases nuevas usan el vocabulario de clase alrededor de las palabras del kanji (日よう日に テニスを します。, 九時に えきで 会いましょう。). Las demás ya usaban palabras de los 80 kanji o de clase y se conservan. En las frases de los kanji quedan pocas palabras del vault, casi siempre porque llevan el kanji (お年玉, 花屋, 高校). Ningún contexto repite otro de la web.

También el 19 de noviembre de 2026 se clasificaron por dificultad las 437 entradas de Verbos, Vocabulario y Adjetivos y adverbios, con el criterio descrito en «Editar o añadir entradas», y después se revisaron a mano. Resultado actual:

| Sección | Fácil | Medio | Difícil |
| --- | --- | --- | --- |
| Vocabulario | 214 | 157 | 75 |
| Verbos | 25 | 22 | 15 |
| Adjetivos y adverbios | 37 | 46 | 10 |

El nivel del JLPT sale de las listas de Jonathan Waller ([tanos.co.uk](https://www.tanos.co.uk/jlpt/)), las de referencia desde que el examen dejó de publicar listas oficiales en 2010. Se consultaron en la versión de [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks). Esas listas tienen huecos y algunos niveles dudosos. Faltan いい, 高校, りんご y スーパー, y ponen エンジニア en N1, まあまあ y しんかんせん en N2 y ビール en N3. Por eso las palabras de las hojas de clase de noviembre (`class-handouts`) cuentan como N5 y los préstamos que se reconocen al oírlos no suben. 50 entradas no están en las listas, y su nivel se estimó: por sus partes si son compuestos (準備運動 = 準備 + 運動) y por su frecuencia si no (鯛, 鸚鵡, ひよこ). En esa primera clasificación, el JLPT subió 87 entradas.

Ese mismo día se reajustaron a mano 26 verbos, 62 palabras de Vocabulario y 14 adjetivos y adverbios, según lo que cuestan en clase.

Verbos:
- a difícil: dar y recibir (あげます, もらいます, como ya estaba くれます), prestar y tomar prestado (かします, かります), 修理します, 準備します, 答え合わせをします, おくります, 受けます, 比べます, 習います y 鳴きます／泣きます;
- a medio: 歩きます, 生まれます, おしえます, きります, 作ります, 録音します y 覚えています;
- a fácil: 休みます, 聞きます, 寝ます, 描きます, 分かります y, un poco más tarde, あります e います.

Vocabulario:
- a fácil: 家族, ちち, はは, 皆さん, みんな, 授業, 白板, 火, 今日, 今年 y きょ年;
- a medio: ご家族, おとうさん, おかあさん, おっと, つま, おくさん, 自分, 家／内, ほかの人, ぎんこういん, エンジニア, 書き取り, 日直, 郵便局, ち下, うけつけ, にもつ, ネクタイ, プレゼント, はさみ, おみやげ, めいし, 鯉, 縦, 横, お花見, ようじ, やきゅう, ひる休み, ごぜん, ごご y けさ;
- a difícil: 書き試験, 準備運動, 専門学校, 図書室, うりば, 近道, 坂, 旗, 笛, 機械, 虫眼鏡, 年賀状, 筆, お年玉, 貝, 髭, 税金, やくそく y 修理.

Adjetivos y adverbios:
- a fácil: 嬉しい;
- a medio: つまらない, 若い, ひくい, いい／よい, かっこいい, きれい, しんせつ, すてき, まあまあ y そろそろ;
- a difícil: 羨ましい, 得意 y だいたい.

Esa revisión manda sobre el criterio: no recalcules esas dificultades.

Más tarde, ese mismo día, los verbos pasaron a tener cuatro ejemplos, uno por forma cortés, como los adjetivos: se conservaron 81 de los anteriores y se escribieron 155. También se aplicó a todos los contextos la regla de nivel (punto 10 de «Editar o añadir entradas») y se reescribieron los que no la cumplían:
- 242 de las 480 frases de los kanji;
- 82 ejemplos y frases de los contadores;
- 49 ejemplos de adjetivos y adverbios.

En los contadores fáciles no había bastantes cosas fáciles en la web para cada forma de 〜枚, 〜冊, 〜歳 y 〜週間, así que algunas formas cuentan objetos y animales en kana (はがき, ピザ, うさぎ, ねこ).

Después, あります e います pasaron a fácil. Mientras fueron medios, una frase fácil no podía decir «hay» ni «tengo», y abundaban 「〜を 買いました」 y 「とても + adjetivo」. Con el cambio se recuperaron 30 frases anteriores que solo se habían reescrito por esos dos verbos (19 de los kanji y 11 de los contadores) y se reescribieron 38 de las más repetidas con «hay» y «tengo» (33 de los kanji y 5 de los contadores): 雑誌を 三冊 買いました。 → へやに 雑誌が 三冊 あります。

También ese día se unificaron las dos entradas de あつい: 暑い, del vault («calor ambiental»), y あつい, de las hojas de clase («caliente», de bebidas y cosas). Ahora son una sola, 暑い／熱い, como 早い／速い, con dos ejemplos de cada sentido. Conserva el `id`, la fuente y la dificultad de 暑い, y sigue la grafía del vault, con kanji: 熱 se añadió a las fuentes.

Las entradas escritas solo en hiragana no repiten la lectura en la página (あさ, でんわをかけます), igual que los ejemplos sin kanji. Las de katakana sí la muestran en hiragana (バス, ばす).

`npm run check:content` lee cada contexto con las palabras de la colección, de las secciones léxicas y de los contadores: las frases de los kanji, los ejemplos de las entradas y de las guías, y el ejemplo y la frase de cada forma de un contador. Rechaza un kanji que no forme parte de una de esas palabras o una lectura distinta de la de la web (川 o 森 solos, さんほん en lugar de さんぼん). Acepta las formas conjugadas de verbos y adjetivos い (休みませんでした, 嬉しかった) y el verbo de una expresión aunque haya algo en medio (写真を 三枚 撮りました). También comprueba que haya frases para todos los kanji, en el orden de la colección, y que las cuatro avanzadas usen adjetivos, adverbios y contadores. Las palabras en kana (とても, おかき, ひよこ) no se pueden comprobar así: revísalas a mano, igual que la naturalidad de la frase y su traducción.

Por último, comprueba el nivel de cada contexto (punto 10 de «Editar o añadir entradas»). Para eso también reconoce las palabras de la web escritas en kana, por el principio de cada bloque y con su terminación: えきで, ありませんでした, かして. Una palabra en kana que no es de la web sigue pasando sin aviso.

El 21 de noviembre de 2026 se revisaron las 1501 frases y ejemplos de la web con el nivel gramatical de la clase (punto 11 de «Editar o añadir entradas»), y se reescribieron 130:
- 47 frases de los kanji;
- 66 ejemplos de Verbos y de Adjetivos y adverbios;
- 17 frases de Contadores.

Los motivos más frecuentes eran el sujeto con が delante de un verbo, el complemento con は en las negativas (肉は 食べません) y la descripción con が (足が 長いです). Cuando el cambio quitaba un contador, se sustituyó por una edad, una hora, una fecha o un precio, para que las cuatro frases avanzadas de cada kanji sigan usando un adjetivo, un adverbio y un contador.

En diciembre de 2026 se incorporaron las hojas de cálculo propias de vocabulario, adjetivos い y な y conectores (fuente `course-spreadsheet`):
- 165 entradas nuevas: 140 en Vocabulario, 22 en Adjetivos y adverbios (16 い y 6 な) y 3 en Verbos;
- las palabras que ya estaban en la web no se repitieron, aunque la hoja las escribiera de otra forma (訳します, 同じ);
- los significados de las hojas en catalán se tradujeron al español, y algunos se precisaron (がっこう: «escuela», no «cole»);
- la grafía sigue la de las hojas de clase: kanji solo de los 80, los de apoyo, 何, 今 y 間, y kana para el resto (じどう車, でん気, 大せつ).

No se importaron, como en las hojas de clase, las frases hechas, los demostrativos y las palabras interrogativas, las partículas y los conectores (ですから, ところで, だから). ごうかく y ふごうかく vienen en la hoja como adjetivos な: se añadió ごうかくします como expresión verbal, pero ふごうかく como nombre en Vocabulario, sin enseñar ふごうかくします como el verbo habitual. びょう気 también pasó a Vocabulario: es un nombre y lleva の delante de otro nombre. Se conservaron los IDs de las dos entradas trasladadas. ほんとう conserva sus cuatro formas con です y aclara que delante de un nombre lleva の. Tampoco se importó おおい, que delante de un nombre no se usa como los demás adjetivos い.

Las frases de las entradas nuevas se escribieron para esta web: solo palabras de la web. En la revisión del PR del 22 de diciembre de 2026 se pidieron expresamente las lecciones 1–9, con las excepciones documentadas de la profesora, y usar también el JLPT para subir la dificultad de `course-spreadsheet`. La excepción histórica que trata `class-handouts` como N5 no se aplica a esta importación. Se contrastaron las 165 dificultades con las listas de [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks), distinguiendo los homófonos y estimando los compuestos que faltan por sus partes; estas listas son orientativas, no niveles oficiales.

La revisión cambió 18 dificultades respecto al PR original; las demás se conservaron, también las de ろくおん, ひろば y ゆうえんち, que siguen en medio aunque son N2. Las revisiones anteriores de las entradas ya publicadas siguen mandando.

| Cambio | Entradas nuevas | Motivo |
| --- | --- | --- |
| Fácil → Medio | こわい, そふ, そぼ, むすこ, むすめ, ゆび, うで, もうすぐ | N4 en la lista de referencia |
| Medio → Difícil | おじ, おば, 時こくひょう, たいこ, ほうき, ひるね, さきおととい | N2; 時こくひょう, N1 |
| Medio → Fácil | うるさい, 大せつ | N5 sin una trampa adicional en el sentido que enseña la ficha |
| Difícil → Medio | けんきゅうしゃ | Compuesto frecuente: 研究 es N4; no hay una trampa adicional que justifique difícil |

Se revisaron a mano las 108 frases añadidas por el PR contra el [programa de la editorial](https://www.3anet.co.jp/np/resrcs/230000/). Tras trasladar los dos nombres quedan 100: 12 de verbos y 88 de adjetivos. Las 44 formas de pasado de los adjetivos usan la excepción expresa de la lección 12; こたえます y ごうかくします conservan su complemento con に como construcción propia de la palabra importada. El resto usa estructuras de las lecciones 1–9, sin formas て, relativas, comparaciones ni あなた. Los ejemplos de 気もちわるい separan los bloques 気もち y わるい: el pasado negativo junto mediría 247 px y la columna a 320 px solo tiene 236 px. Se sustituyeron las cuatro frases de いたい sobre zapatos por frases de dolor en la mano, y se precisó じっくり como «detenidamente, con calma».

Al subir むすこ y むすめ a medio, los dos ejemplos y las dos frases del contador fácil 〜歳 se adaptaron a おとうと e いもうと. Los ejemplos de 音をたてます ya no necesitan たいこ, que pasó a difícil, y el de pasado de 大せつ usa 学校 en lugar de 時間. El audio se genera con `npm run audio`: 100 grabaciones nuevas y las dos frases cambiadas de 〜歳; las otras grabaciones se conservan. Se corrigió además la segmentación de las negativas de きたない en AivisSpeech mediante su grafía estándar 汚く, sin cambiar el texto visible. Esta comprobación de lecturas no sustituye una revisión de oído por un nativo.

El 25 de diciembre de 2026 se reescribieron esas 100 frases, porque muchas repetían el mismo molde y el mismo sujeto en afirmativo y en negativo (先生は きびしいです。 / 先生は きびしくないです。). Ahora las cuatro frases de cada entrada hablan de cosas distintas y sitúan la palabra con un lugar, un momento, una persona o un adverbio (文ぽうの 先生は とても きびしいです。, この かいしゃの 規則は きびしくないです。). Siguen usando solo palabras de la web, del nivel de la entrada o más fáciles, y las estructuras del punto 11. Los ejemplos de ほんとう ya no usan はなし, que no es una entrada, y los de いたい llevan が (右手が いたいです。), la construcción propia de esa palabra importada: con は sonaba a contraste. Con きびしい y ちかい, en cambio, se evitó el に de «con alguien» y «cerca de», que no se trabaja en clase: そふは いつも きびしかったです。, りょうしんの みせは こうえんから ちかかったです。 Después se revisó que cada frase dijera algo que se diría de verdad (日本の タクシーは きたなくなかったです。), y se cambiaron las que solo servían para mostrar la forma. Se regeneró el audio de las 100 y el de las dos frases de 〜歳, con correcciones nuevas en el script para palabras en hiragana que el motor cortaba mal o decía con otro acento (じどうはんばいき, おとうと, そふ, いえ, へん).

El vault no contiene una tabla completa de kana: esa sección se completa con la referencia de la Embajada de Japón indicada en su archivo. Los kana no usan la fuente de kanji decorativa: se presentan en Noto Sans JP para facilitar su reconocimiento.

El 28 de diciembre de 2026 se marcó la dificultad de las 1332 frases con el criterio del punto 12 de «Editar o añadir entradas»: 479 fáciles, 609 medias y 244 difíciles. Ocho se subieron a mano de fácil a medio por una palabra que no es de la web: ねがい, きょうかしょ, しょうせつ, うさぎ, かめ, おこさん, ひなまつり y おろします. Es una propuesta calculada a partir de las palabras: ni la profesora ni otra persona la ha revisado.

Ese mismo día, `check:content` y el buscador pasaron a leer las frases con la misma lógica (`src/lib/sentence-words.ts`). La anterior confundía algunas palabras (準備しました con 準備, 生みます con 生まれます), y por eso diez frases medias eran en realidad difíciles, como su verbo o su adjetivo: tres de 準備します, tres de 答え合わせをします, tres de 気もちわるい y さかなは 卵を たくさん 生みます。 Se subieron a difícil: 479 fáciles, 599 medias y 254 difíciles.

También se enlazaron con `sameAs` las 19 entradas que son una palabra de los 80 kanji. Seis tenían un nivel distinto en cada sitio, y los dos pasaron al más fácil: げん気, 本とう, 休む, 大変 y 火事, a fácil, y 満月, a medio. Con 大変 fácil, tres de sus ejemplos usaban palabras más difíciles (先生, 試験, 運動) y se reescribieron, con audio nuevo: ははの しごとは 大変です。, 先しゅうの 授業は 大変でした。 y 日本の 旅行は 大変では ありません。 En total, siete frases pasaron de medias a fáciles (las cuatro de 大変, dos de 気 y una de 本): 486 fáciles, 592 medias y 254 difíciles.

A finales de diciembre de 2026 se incorporó la versión ampliada de esa hoja de cálculo, con una pestaña nueva de katakana (misma fuente `course-spreadsheet`):
- 129 entradas nuevas: 113 en Vocabulario (79 de la pestaña de hiragana y 34 de la de katakana), 13 en Verbos y 3 en Adjetivos y adverbios (1 い y 2 な);
- como en la primera importación, no se añadieron los usos de palabras que ya estaban, las interrogativas, las frases hechas ni las palabras con erratas, vulgares o en desuso;
- las 129 dificultades se contrastaron con las mismas listas del JLPT y siguen el criterio de esta fuente: しんゆう y さっき suben a medio, y おぼうさん, ようちえん, もち, はじめに y マンション, a difícil; れんしゅうします, N5 y sin trampa, es fácil;
- los préstamos que se reconocen al oírlos son fáciles aunque no estén en las listas (クロワッサン, スムージー, ティールーム, チェックアウト, キリスト, ティオ); los acortados (アパート, エアコン, フォンダン), medios;
- か学しゃ queda en medio, como けんきゅうしゃ; もう一ど y もう一かい, que solo se distinguen por el registro, y けします, con dos sentidos, también;
- 出ます, 学びます y 見えます se enlazan con 出る, 学ぶ y 見える, y 出ます queda en fácil, como 出る;
- los ejemplos de れんしゅうします separan れんしゅう y します: el pasado negativo junto pasaría de 12 caracteres;
- los de よろしい hablan de personas ajenas a la familia, porque es una forma de respeto;
- la dificultad de sus 64 frases se calculó con el criterio del punto 12, como el resto;
- el audio son 64 grabaciones nuevas, 52 de verbos y 12 de adjetivos. Se regrabaron además la palabra ふじ山 y 52 frases ya publicadas, sin cambiar su texto, para corregir el acento de ふじ山, らい年, きょ年, けさ, ひこうき, かいしゃ, えいご, いしゃ, おさけ e いもうと, y la división de かいしゃいん, ひるごはん, 左がわに, 右がわに, あさの, こく王 y 火のこ.

El 31 de diciembre de 2026 se revisó todo el audio y las frases, antes de publicar la versión 2.2:
- **Acentos.** Se comparó el acento de cada palabra en todas sus frases con el de UniDic, un diccionario independiente del motor de voz. 83 grabaciones tenían el de otra palabra o ninguno, casi todas de palabras escritas en kana (えき, かみ, みせ, しんかんせん, しんせつ, あさ, ひる, よる, 休み), y se regrabaron. Desde entonces, `src/lib/accents.test.ts` comprueba que una palabra tenga siempre el mismo y que ninguna se corte por dentro.
- **Tomas poco claras.** Un reconocedor de voz (Whisper) no entendía 194 de las 1628 grabaciones, aunque su lectura y su acento eran correctos. Con `npm run audio:listen -- --fix` se probaron otras tomas y se cambiaron 157. De las 37 restantes, 16 son palabras sueltas, que sin contexto entiende mal, y varias las oye bien pero las escribe con otro kanji (生もの como 生物).
- **Relaciones.** El análisis de las 1396 frases con UniDic encontró dos errores: うち no enlazaba con 家／内, y 靴下, que no es una palabra de la web, enlazaba con 靴. El primero se corrigió en el lector de frases. 靴下 pasó a escribirse くつした, y la frase de 三歳 dejó de usar うち, que es media, para seguir siendo fácil.
- **Frases y traducciones.** Se leyeron todas y se corrigieron cuatro: las traducciones de 赤ちゃんは まだ 生まれません。 y むすめは 高校の 試験に ごうかくしました。, y las frases de 七週間 y 九週間, que daban la edad de un animal como no se dice. Ahora dicen cuánto lleva en casa. No es la revisión de un nativo.

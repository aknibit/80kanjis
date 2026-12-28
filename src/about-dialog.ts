/**
 * Help: what there is, how to search, what the colours and the dots mean, and where everything comes from. The logo of the
 * header opens it, in large. Its colours and dots are the ones of the pages, so what it explains looks as it does there.
 */
import { audioSource } from './lib/audio.ts';
import { difficultyIcon, difficultyLabels } from './lib/difficulty.ts';
import { closeIcon } from './search-bar.ts';
import type { Difficulty } from './types.ts';

const link = (address: string, text: string) => `<a href="${address}" target="_blank" rel="noopener">${text}</a>`;
const dots = (level: Difficulty | null) => `<li><span class="difficulty-badge" data-difficulty="${level ?? ''}">${difficultyIcon(level)}</span>${level ? difficultyLabels[level] : 'Sin marcar'}</li>`;
const kanji = (character: string, group: string, text: string) => `<li><span class="about-kanji about-kanji--${group}" lang="ja">${character}</span><span>${text}</span></li>`;
const topic = (title: string, content: string, className = '') => `<section class="about-topic${className}"><h3>${title}</h3><div>${content}</div></section>`;

const content = `
  <button class="clear-button" type="button" aria-label="Cerrar la ayuda">${closeIcon}</button>
  <div class="about-hero">
    <span class="brand-seal" lang="ja" aria-hidden="true">八</span>
    <div>
      <h2 id="about-title">80<span class="brand-light">kanjis</span><span class="brand-dot">.</span></h2>
      <p>Una pequeña colección, un gran comienzo.</p>
    </div>
  </div>
  <div class="about-body">
    ${topic('Qué hay', `
      <p>80 kanji, cada uno con sus lecturas, tres palabras y seis frases con audio. Y del primer curso: contadores, verbos, adjetivos, adverbios, vocabulario y kana. La lectura va siempre junto a cada palabra.</p>`)}
    ${topic('Buscar', `
      <p>En español, en japonés o en letras latinas (<i>mizu</i>), sin tildes si quieres. Perdona erratas, y con «comer» encuentra también «comí».</p>
      <p>La página muestra solo lo que coincide. Bajo la caja sale lo de toda la web, del nivel que elijas: <b>Ver en…</b> te lleva al resultado elegido y <b>Ver todo</b> reúne sus palabras y sus frases. También está al abrir un verbo, un adjetivo o un adverbio. La búsqueda se mantiene al cambiar de sección.</p>`)}
    ${topic('Kanji', `
      <ul class="about-legend" role="list">
        ${kanji('水', 'own', '<b>Verde:</b> el de la fila. Pulsa la fila en cualquier parte para verlo a pantalla completa y pasar al anterior o al siguiente.')}
        ${kanji('年', 'collection', '<b>Azul:</b> otro de los 80. Abre una ventana con su significado y ejemplos.')}
        ${kanji('個', 'advanced', '<b>Rojo:</b> avanzado, fuera de los 80. También abre su ventana.')}
      </ul>
      <p>Cada ventana se amplía a pantalla completa. Su kanji grande y la palabra elegida en el buscador se escriben trazo a trazo, en su orden: púlsalos para repetirlo. En las frases de las demás secciones, azul y rojo significan lo mismo.</p>`)}
    ${topic('Palabras', `
      <p>Marca <b>Mostrar ayudas</b> en el desplegable de dificultad y deja el puntero sobre una palabra, también dentro de una frase: verás todos sus significados, la forma en que está y sus kanji, con un enlace a todo lo demás. En una pantalla táctil, púlsala. Este navegador lo recuerda.</p>`)}
    ${topic('Dificultad', `
      <ul class="about-levels" role="list">${dots('easy')}${dots('medium')}${dots('hard')}${dots(null)}</ul>
      <p>El nivel que eliges junto al buscador vale para todas las secciones, y este navegador lo recuerda. También filtra las frases del buscador y las de cada kanji. Los cuatro ejemplos de un verbo o un adjetivo salen siempre.</p>
      <p>En Kanjis cuenta la entrada más difícil de la fila: para ser Fácil, las cuatro tienen que serlo. <b>Sin completar</b> son las filas a las que les falta alguna por marcar y no tienen ninguna media ni difícil.</p>
      <p>Cada frase lleva también sus puntos: son los de su palabra más difícil, o un nivel más si es larga o junta muchas palabras medias.</p>`)}
    ${topic('Practicar', `
      <p>Las traducciones de las frases están tapadas para que intentes adivinarlas: <b>el ojo</b> las descubre y <b>el altavoz</b> las lee en japonés.</p>
      <p>En Vocabulario, <b>Flashcards</b> pasa el significado al reverso: pulsa una ficha para darle la vuelta. También se recuerda.</p>`)}
    ${topic('Teclado', `
      <dl class="about-keys">
        <div><dt><kbd>/</kbd></dt><dd>Buscar</dd></div>
        <div><dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>Recorrer los resultados</dd></div>
        <div><dt><kbd>Intro</kbd></dt><dd>Ir al resultado elegido</dd></div>
        <div><dt><kbd>←</kbd><kbd>→</kbd></dt><dd>Anterior y siguiente, a pantalla completa</dd></div>
        <div><dt><kbd>Esc</kbd></dt><dd>Borrar la búsqueda o cerrar</dd></div>
      </dl>`, ' about-topic--keys')}
    ${topic('Fuentes', `
      <p><b>Contenido:</b> <cite>80 kanjis x 3 palabras.pdf</cite>, los apuntes del curso y las tablas que cita cada sección. Se conserva la escritura del documento, salvo palabras pasadas a kanji de la colección o de apoyo (<span lang="ja">個</span>, <span lang="ja">色</span> y <span lang="ja">庭</span>; <span lang="ja">時</span> y <span lang="ja">前</span> ya estaban), y los ejemplos repetidos se han completado.</p>
      <p><b>Kanji:</b> significados revisados y ampliados, y lecturas contrastadas con ${link('https://www.edrdg.org/wiki/KANJIDIC_Project.html', 'KANJIDIC2, de EDRDG y Jim Breen')}, y ${link('https://www.kanjipedia.jp/', 'KanjiPedia')}. Lo que viene de KANJIDIC2 se ofrece bajo ${link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}. ${link('data/CREDITS.txt', 'Fuentes y criterios')}.</p>
      <p><b>Trazos:</b> orden de ${link('https://kanjivg.tagaini.net/', 'KanjiVG')}, de Ulrich Apel, bajo la licencia ${link('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0')}. ${link('strokes/CREDITS.txt', 'Créditos de los trazos')}.</p>
      <p><b>Audio:</b> voz ${link(audioSource.voiceUrl, audioSource.voice)}, generada con ${link(audioSource.url, audioSource.name)} bajo la licencia ${link(audioSource.licenseUrl, audioSource.license)}. Aún no la ha revisado un hablante nativo. ${link('audio/CREDITS.txt', 'Créditos de los audios')}.</p>`, ' about-topic--sources')}
  </div>`;

/** The dialog, which `button` opens. It closes with its ×, Escape or a click outside. */
export function createAboutDialog(button: HTMLElement): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.id = 'about-dialog';
  dialog.className = 'about-dialog';
  dialog.setAttribute('aria-labelledby', 'about-title');
  dialog.innerHTML = content;
  button.addEventListener('click', () => {
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.querySelector('.clear-button')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  return dialog;
}

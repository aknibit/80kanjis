/**
 * The introduction of the home page, inside the search panel: 80 and 240 in kanji, on the squared paper to practise
 * writing (genkou youshi) that the search also uses for its words, each beside what it says in Spanish, and what every
 * kanji brings. It takes the place of the results while the box is empty (search-bar.ts).
 *
 * The kanji are glyphs of Noto Serif JP 500, as the 見 of the box: drawn, not text, so they can be written stroke by
 * stroke from the first paint, before the font arrives. The five are among the 80.
 */

/** A line that uncovers a stroke of the glyph: its width, its path, the seconds that it takes and whether it goes on
    with the one before, without lifting the pen. */
type Stroke = readonly [width: number, path: string, seconds: number, goesOn?: true];

/** Its strokes in writing order (the first of 十 in two pieces: its end is thicker), and its outline. */
const glyphs: Readonly<Record<string, { readonly strokes: readonly Stroke[]; readonly outline: string }>> = {
  八: {
    strokes: [[150, 'M380 285C365 560 270 800 30 945', .26], [156, 'M270 126H640C660 480 760 760 985 915', .36]],
    outline: 'M283 129H639V159H292ZM585 129H559L598 72L700 149Q689 160 667 167Q646 173 615 176Q631 279 657 379Q683 478 725 566Q767 654 827 726Q888 797 971 846L966 858Q937 864 915 885Q893 906 882 931Q784 848 725 733Q665 617 633 470Q601 323 585 145ZM313 292 443 317Q441 326 432 333Q423 340 406 341Q384 475 339 590Q293 705 222 794Q150 883 48 940L36 928Q117 865 175 769Q232 673 267 552Q301 431 313 292Z',
  },
  十: {
    strokes: [[44, 'M30 422H800', .17], [136, 'M795 380H975', .05, true], [156, 'M505 30V970', .26]],
    outline: 'M455 43 580 56Q578 67 570 75Q562 83 540 87V926Q540 931 530 939Q519 947 503 952Q488 958 471 958H455ZM41 408H795L854 330Q854 330 865 339Q876 348 893 362Q909 376 928 392Q946 407 962 421Q958 437 934 437H49Z',
  },
  二: {
    strokes: [[130, 'M130 200H870', .2], [140, 'M35 760H970', .26]],
    outline: 'M47 785H780L843 703Q843 703 854 712Q866 721 884 736Q902 750 922 767Q941 783 958 798Q954 814 930 814H56ZM142 226H686L746 148Q746 148 757 157Q768 165 786 179Q804 193 823 210Q842 226 858 240Q854 255 831 255H150Z',
  },
  百: {
    strokes: [[112, 'M45 106H955', .2], [130, 'M505 124L402 340', .1], [100, 'M235 280V970', .17], [142, 'M268 330H786V965', .28], [44, 'M270 592H745', .11], [44, 'M270 860H745', .11]],
    outline: 'M62 126H782L838 56Q838 56 849 64Q859 72 876 85Q892 97 910 112Q929 126 943 140Q939 156 916 156H70ZM731 331H721L763 283L854 355Q850 361 839 366Q828 372 813 375V926Q813 929 801 935Q790 942 774 947Q757 952 743 952H731ZM195 331V293L282 331H775V360H276V928Q276 933 267 940Q257 947 242 953Q227 958 208 958H195ZM231 845H771V874H231ZM231 577H771V606H231ZM437 126H547Q531 163 511 204Q490 245 469 282Q448 320 429 346H405Q411 319 417 280Q423 241 428 200Q434 159 437 126Z',
  },
  四: {
    strokes: [[100, 'M138 115V940', .17], [136, 'M172 165H878V935', .32], [116, 'M395 185C395 430 345 580 170 685', .17], [92, 'M583 180V540C583 580 600 588 640 588H740C785 588 785 540 766 405', .26], [44, 'M170 820H830', .12]],
    outline: 'M822 169H812L854 120L944 191Q939 197 928 203Q916 209 901 212V892Q901 896 890 902Q879 909 864 914Q848 919 834 919H822ZM97 169V130L183 169H861V197H175V897Q175 901 166 908Q157 916 142 921Q128 926 110 926H97ZM139 805H862V835H139ZM357 169H437Q434 249 427 321Q420 393 398 457Q375 522 327 576Q279 631 195 677L182 660Q246 612 282 557Q317 502 333 440Q348 378 352 310Q356 242 357 169ZM547 169H620Q620 178 620 186Q620 194 620 200V534Q620 544 623 548Q627 551 640 551H680Q694 551 704 551Q714 551 720 550Q725 549 728 548Q732 546 734 540Q738 533 742 514Q746 495 751 469Q756 444 761 419H774L777 543Q793 550 798 557Q802 565 802 576Q802 591 791 601Q781 612 753 616Q726 621 676 621H620Q589 621 573 615Q557 608 552 593Q547 578 547 554Z',
  },
};

/** When the page shows, they are written in about a second: faster than on their own (`pace`), each stroke before the last
    one ends (`overlap`) and each kanji soon after the one before, without waiting for it (`next`, in seconds). */
const flourish = { pace: .65, overlap: .7, next: .12 };

/** The two numbers: each kanji with how it reads in them, and what they count. `at` is when the first is written. */
const figures = [
  { written: [['八', 'はち'], ['十', 'じゅう']], number: 80, what: 'kanjis', at: .05 },
  { written: [['二', 'に'], ['百', 'ひゃく'], ['四', 'よん'], ['十', 'じゅう']], number: 240, what: 'palabras', at: .25 },
] as const;

/** A square of the paper and, over it, the narrow one for how the kanji reads. */
function cell(reading: string, kanji: string): string {
  return `<span class="intro-cell"><span class="intro-reading">${reading}</span><span class="intro-square">${kanji}</span></span>`;
}

function figureHtml({ written, number, what, at }: typeof figures[number]): string {
  const squares = written.map(([character, reading], place) => {
    const { strokes, outline } = glyphs[character];
    let time = at + place * flourish.next;
    const id = `intro-ink-${number}-${place}`;
    const lines = strokes.map(([width, path, seconds, goesOn]) => {
      const line = `<path pathLength="1" stroke-width="${width}" d="${path}" data-at="${time.toFixed(2)}" data-for="${seconds}"${goesOn ? ' data-goes-on' : ''}/>`;
      time += seconds * flourish.pace * flourish.overlap;
      return line;
    }).join('');
    return cell(reading, `<svg viewBox="0 0 1000 1000" focusable="false">
      <mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000"><g class="ink" fill="none" stroke="#fff">${lines}</g></mask>
      <path mask="url(#${id})" fill="currentColor" d="${outline}"/></svg>`);
  }).join('');
  return `<span class="intro-figure"><span class="intro-paper" lang="ja" aria-hidden="true">${squares}</span>
    <span class="intro-count"><strong>${number}</strong> ${what}<span class="visually-hidden">.</span></span></span>`;
}

/** Not as a style attribute, which the content security policy of the build forbids. */
function setTimes(line: SVGElement, at: number, seconds: number) {
  line.style.setProperty('--at', `${at.toFixed(2)}s`);
  line.style.setProperty('--for', `${seconds.toFixed(2)}s`);
}
/** In its turn in the number, when the home page shows. */
function inTurn(svg: SVGElement) {
  svg.classList.remove('is-slow');
  for (const line of svg.querySelectorAll<SVGElement>('.ink path')) setTimes(line, Number(line.dataset.at), Number(line.dataset.for) * flourish.pace);
}
/** On its own, at once and slowly, to follow the order and the direction of its strokes, as in kanji-writing.ts. */
function slowly(svg: SVGElement) {
  svg.classList.add('is-slow');
  let at = 0;
  for (const line of svg.querySelectorAll<SVGElement>('.ink path')) {
    // The pen lifts between two strokes.
    if (line.dataset.goesOn === undefined) at += .25;
    const seconds = Number(line.dataset.for) * 2.6;
    setTimes(line, at, seconds);
    at += seconds;
  }
}

export function createHomeIntro(): HTMLElement {
  const intro = document.createElement('section');
  intro.className = 'intro';
  intro.setAttribute('aria-labelledby', 'page-title');
  intro.innerHTML = `
    <h1 id="page-title">${figures.map(figureHtml).join(' ')}</h1>
    <div class="intro-text">
      <p class="intro-lead">Tres palabras y seis frases con audio por cada kanji.</p>
      <p>Pulsa uno de la lista para verlo entero o busca arriba, en español o en japonés.</p>
    </div>`;
  intro.querySelectorAll('svg').forEach(inTurn);
  // A pressed kanji is written again. Only for the pointer: with the keyboard, the same kanji are in the list below.
  intro.addEventListener('click', (event) => {
    const svg = event.target instanceof Element ? event.target.closest('.intro-square')?.querySelector('svg') : null;
    if (!svg) return;
    const again = svg.cloneNode(true) as SVGElement;
    slowly(again);
    svg.replaceWith(again);
  });
  // Out of the page, each one gets its turn back, for when the whole number is written again.
  new ResizeObserver(() => {
    if (intro.offsetWidth === 0) intro.querySelectorAll('svg').forEach(inTurn);
  }).observe(intro);
  return intro;
}

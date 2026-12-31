/**
 * Asks for the content. It was validated before publishing (validate.ts), so here it is only the right file, in a version
 * that this code knows: what can go wrong in the way is a network that answers with something else.
 */
import type { KanjiSentencesDocument, NavigationDocument, NavigationSection, StudyDocument } from '../content-types.ts';
import type { CollectionDocument } from '../types.ts';

export const kanjiSentencesFile = 'content/kanji-sentences.json';

export async function fetchFile(file: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    // Without options, so that it is the request of the preload of index.html.
    const response = await fetch(new URL(file, document.baseURI), { signal: controller.signal });
    if (!response.ok) throw new Error('No se pudo cargar el contenido.');
    return await response.text();
  } finally { clearTimeout(timeout); }
}

/** `kind` is the one that the file has to say it is, if it says it. */
async function load<T extends { readonly version: number }>(file: string, kind?: string): Promise<T> {
  const text = await fetchFile(file);
  let data: (T & { readonly kind?: string }) | null;
  try { data = JSON.parse(text); }
  catch { throw new Error('El archivo no contiene JSON válido.'); }
  if (data?.version !== 1 || data.kind !== kind) throw new Error('Este contenido no es de esta versión de la página. Vuelve a cargarla.');
  return data;
}

export const loadCollection = () => load<CollectionDocument>('collection.json');
export const loadNavigation = () => load<NavigationDocument>('content/navigation.json');
export const loadKanjiSentences = () => load<KanjiSentencesDocument>(kanjiSentencesFile, 'kanji-sentences');
export const loadStudyDocument = ({ file, kind }: NavigationSection) => load<StudyDocument>(file, kind);

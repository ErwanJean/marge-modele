// Lit le texte d'un PDF dans le navigateur. Le fichier ne quitte pas l'appareil. Chargé seulement quand on dépose un PDF.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import ouvrier from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { enLignes } from './moteur/pass.js';

GlobalWorkerOptions.workerSrc = ouvrier;
/** Le texte avec sa place exacte, page par page : nécessaire pour séparer les colonnes d'un relevé. */
export async function pagesPDF(octets) {
  const tache = getDocument({ data: octets, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await tache.promise;
  const P = [];
  for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
    const t = await (await doc.getPage(i)).getTextContent();
    P.push(
      t.items.filter((x) => x.str).map((x) => ({ t: x.str, x: x.transform[4], f: x.transform[4] + x.width, y: x.transform[5] })),
    );
  }
  await tache.destroy();
  return P;
}
export async function lignesPDF(octets) {
  const tache = getDocument({ data: octets, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await tache.promise;
  const L = [];
  for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
    const t = await (await doc.getPage(i)).getTextContent();
    L.push(...enLignes(t.items.filter((x) => x.str).map((x) => ({ t: x.str, x: x.transform[4], y: x.transform[5] }))));
  }
  await tache.destroy();
  return L;
}

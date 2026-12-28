// Fabrique les icônes des apps Windows et iPhone à partir de celles du site. À relancer quand le logo change :
// node scripts/icones.mjs [dossier des deux SVG, « public » par défaut]
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const racine = fileURLToPath(new URL('..', import.meta.url));
const site = process.argv[2] || `${racine}public`;
const dessins = `${racine}iphone/App/Assets.xcassets/`;
const clair = readFileSync(`${site}/icone.svg`, 'utf8');
// Les couleurs du site en mode sombre (public/onglet.svg).
const sombre = clair
  .replace('#fff', 'FOND')
  .replaceAll('#111113', '#fff')
  .replaceAll('#124de6', '#6f9eff')
  .replace('FOND', '#111113');

const b = await chromium.launch();
/** `fond` remplit les coins : l'iPhone arrondit lui-même l'icône et refuse la transparence. */
async function image(cote, svg = clair, fond = '') {
  const p = await b.newPage({ viewport: { width: cote, height: cote } });
  await p.setContent(
    `<style>*{margin:0}body{background:${fond || 'transparent'}}svg{display:block;width:100vw;height:100vh}</style>${svg}`,
  );
  const i = await p.screenshot({ omitBackground: !fond });
  await p.close();
  return i;
}
/** Un fichier .ico est une petite table, suivie des images PNG. */
async function ico(cotes) {
  const images = await Promise.all(cotes.map((c) => image(c)));
  const table = Buffer.alloc(6 + 16 * cotes.length);
  table.writeUInt16LE(1, 2);
  table.writeUInt16LE(cotes.length, 4);
  let debut = table.length;
  images.forEach((x, i) => {
    const o = 6 + 16 * i;
    table.writeUInt8(cotes[i] % 256, o); // 256 s'écrit 0
    table.writeUInt8(cotes[i] % 256, o + 1);
    table.writeUInt16LE(1, o + 4);
    table.writeUInt16LE(32, o + 6);
    table.writeUInt32LE(x.length, o + 8);
    table.writeUInt32LE(debut, o + 12);
    debut += x.length;
  });
  return Buffer.concat([table, ...images]);
}

const carre = /<rect[^>]*fill="(#[0-9a-f]+)"[^>]*>/i;
for (const [nom, svg] of [
  ['clair', clair],
  ['sombre', sombre],
]) {
  writeFileSync(`${dessins}AppIcon.appiconset/${nom}.png`, await image(1024, svg, svg.match(carre)[1]));
  // Dans l'app, le logo seul, sans son carré.
  writeFileSync(
    `${dessins}Logo.imageset/${nom}.svg`,
    svg.replace(carre, '').replace('viewBox="0 0 512 512"', 'width="72" height="72" viewBox="96 102 320 320"'),
  );
}
writeFileSync(`${racine}bureau/icons/32x32.png`, await image(32));
writeFileSync(`${racine}bureau/icons/128x128.png`, await image(128));
writeFileSync(`${racine}bureau/icons/icon.ico`, await ico([16, 24, 32, 48, 64, 256]));
await b.close();
copyFileSync(`${site}/onglet.svg`, `${racine}bureau/ecran/icone.svg`); // suit le thème de Windows
console.log('Icônes refaites.');

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// L'aperçu n'est pas installable : on retire ce qui sert à l'installation et on dit ce que c'est.
const entete = {
  name: 'entete-apercu',
  transformIndexHtml: {
    order: 'pre',
    handler: (h) =>
      h
        .replace(
          '<title>Marge</title>',
          '<title>Marge, aperçu</title>\n<meta name="claude:search" content="Aperçu cliquable de Marge, une app de finances personnelles en français : reste à dépenser du mois, opérations, budget par catégorie, prévisions sur deux ans, comptes, documents, conseiller et réglages. Toutes les données sont inventées et rien n’est enregistré. Fond uni, police simple, courbe des dépenses comparée au mois précédent. Autres noms : tableau de bord bancaire, gestion de budget.">',
        )
        .replace(/<(meta name="(theme-color|apple-|mobile-|robots)|link rel="(manifest|icon|apple))[^>]*>\n/g, ''),
  },
};

// « npm run build » fait la vraie app. « npm run apercu » fait un seul fichier avec des données inventées, sans serveur.
const version = Date.now().toString(36);
const ecrireVersion = {
  name: 'version',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
  },
};
export default defineConfig(({ mode }) => ({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [react(), ...(mode === 'apercu' ? [] : [ecrireVersion]), ...(mode === 'apercu' ? [entete, viteSingleFile()] : [])],
  publicDir: mode === 'apercu' ? false : 'public',
  build: {
    outDir: mode === 'apercu' ? 'apercu' : 'dist',
    emptyOutDir: true,
    target: 'safari16',
    assetsInlineLimit: mode === 'apercu' ? 1e8 : 2048,
  },
  server: { proxy: { '/api': 'http://localhost:8787', '/mcp': 'http://localhost:8787' } },
}));

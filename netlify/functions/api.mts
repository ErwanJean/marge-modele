import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';
import { creerApp } from '../../serveur/app.mjs';
import { stockageNetlify } from '../../serveur/stockage.mjs';

let app: ReturnType<typeof creerApp> | undefined;
const env = () => ({
  CLE_CHIFFREMENT: Netlify.env.get('CLE_CHIFFREMENT'),
  CODE_INSTALLATION: Netlify.env.get('CODE_INSTALLATION'),
});
export default async (req: Request, context: Context) => {
  if (!Netlify.env.get('CLE_CHIFFREMENT')) return Response.json({ erreur: 'configuration' }, { status: 503 });
  try {
    app ??= creerApp({ stockage: stockageNetlify(getStore), env: env() });
  } catch {
    return Response.json({ erreur: 'configuration' }, { status: 503 });
  } // clé illisible : l'app explique comment la refaire
  return app.traiter(req, { ip: context.ip });
};
export const config: Config = {
  path: [
    '/api/*',
    '/mcp',
    '/oauth/*',
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/*',
    '/.well-known/oauth-authorization-server',
  ],
};

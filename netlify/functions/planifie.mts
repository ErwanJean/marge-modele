// Chaque jour à 5 h et 16 h (heure universelle) : lit les banques et envoie les alertes.
import { getStore } from '@netlify/blobs';
import type { Config } from '@netlify/functions';
import { creerApp } from '../../serveur/app.mjs';
import { stockageNetlify } from '../../serveur/stockage.mjs';

export default async () => {
  const app = creerApp({ stockage: stockageNetlify(getStore), env: { CLE_CHIFFREMENT: Netlify.env.get('CLE_CHIFFREMENT') } });
  const r = await app.passagePlanifie();
  console.log(`Nouvelles opérations : ${r.nouvelles}, alertes : ${r.envois}`);
};
export const config: Config = { schedule: '0 5,16 * * *' };

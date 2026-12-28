// Une fausse API Enable Banking, avec les mêmes chemins et formats que la documentation. Elle vérifie vraiment la signature.
import { createVerify } from 'node:crypto';
export function fausseBanque({ appId, publique, operations, soldes, etat = {} }) {
  const appels = [];
  const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  const f = async (adresse, o = {}) => {
    const u = new URL(adresse);
    const corps = o.body ? JSON.parse(o.body) : null;
    appels.push({ chemin: u.pathname, q: Object.fromEntries(u.searchParams), corps, entetes: o.headers });
    const [h, p, s] = o.headers.authorization.replace('Bearer ', '').split('.');
    const tete = JSON.parse(Buffer.from(h, 'base64url'));
    const c = JSON.parse(Buffer.from(p, 'base64url'));
    if (
      tete.kid !== appId ||
      c.aud !== 'api.enablebanking.com' ||
      c.iss !== 'enablebanking.com' ||
      c.exp - c.iat > 86400 ||
      !createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publique, Buffer.from(s, 'base64url'))
    )
      return j({ code: 401, error: 'UNAUTHORIZED_ACCESS' }, 401);
    if (etat.panne) return j({ code: etat.statut || 400, error: etat.panne }, etat.statut || 400);
    if (u.pathname === '/application') return j({ name: 'Marge', active: true });
    if (u.pathname === '/aspsps')
      return j({
        aspsps: [
          { name: 'BNP Paribas', country: 'FR', beta: true, maximum_consent_validity: 15552000 },
          { name: 'Revolut', country: 'FR', maximum_consent_validity: 15552000 },
        ],
      });
    if (u.pathname === '/auth')
      return j({
        url: `https://banque.exemple/accord?state=${corps.state}&retour=${encodeURIComponent(corps.redirect_url)}`,
        authorization_id: 'a',
      });
    if (u.pathname === '/sessions')
      return corps.code === 'bon-code'
        ? j({
            session_id: 's1',
            access: { valid_until: etat.fin || '2027-06-20T10:00:00Z' },
            accounts: [
              {
                uid: `uid-${etat.n || 1}`,
                identification_hash: 'hash-1',
                currency: 'EUR',
                cash_account_type: 'CACC',
                name: 'NOM PRIVE',
                account_id: { iban: 'FR7600000000000000000001234' },
              },
            ],
            aspsp: { name: 'BNP Paribas', country: 'FR' },
          })
        : j({ error: 'WRONG_AUTHORIZATION_CODE' }, 400);
    if (/\/balances$/.test(u.pathname)) return j({ balances: soldes });
    if (/\/transactions$/.test(u.pathname))
      return u.searchParams.get('continuation_key')
        ? j({ transactions: operations.slice(2) })
        : j({ transactions: operations.slice(0, 2), continuation_key: operations.length > 2 ? 'suite' : null });
    return j({}, 404);
  };
  return { f, appels, etat };
}
export const op = (date, montant, nom, plus = {}) => ({
  transaction_amount: { currency: 'EUR', amount: Math.abs(montant).toFixed(2) },
  credit_debit_indicator: montant < 0 ? 'DBIT' : 'CRDT',
  status: 'BOOK',
  booking_date: date,
  [montant < 0 ? 'creditor' : 'debtor']: { name: nom },
  remittance_information: [`PAIEMENT ${nom}`],
  ...plus,
});

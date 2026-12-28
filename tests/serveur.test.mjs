import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { creerApp } from '../serveur/app.mjs';
import { chiffrer, dechiffrer } from '../serveur/securite.mjs';
import { stockageFichiers, stockageMemoire } from '../serveur/stockage.mjs';
import { fausseBanque, op } from './fausse-banque.mjs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const APP = 'cf589be3-3755-465b-a8df-a90a16a31403';
const BASE = 'https://palier.exemple';
const MDP = 'une phrase bien longue';
function monter(plus = {}) {
  const h = { t: Date.parse('2026-12-26T10:00:00Z') };
  const stockage = plus.stockage || stockageMemoire();
  const banque = fausseBanque({
    appId: APP,
    publique: publicKey,
    operations: [
      op('2026-12-20', -23.4, 'LIDL'),
      op('2026-12-22', 1100, 'EMPLOYEUR GRATIFICATION'),
      op('2026-12-24', -14.1, 'LE COMPTOIR'),
      op('2026-12-26', -5, 'EN ATTENTE', { status: 'PDNG' }),
    ],
    soldes: [
      { balance_type: 'ITAV', balance_amount: { currency: 'EUR', amount: '999' } },
      { balance_type: 'ITBD', balance_amount: { currency: 'EUR', amount: '640.20' } },
    ],
  });
  const envois = [];
  const app = creerApp({
    stockage,
    env: { CLE_CHIFFREMENT: randomBytes(32).toString('base64'), CODE_INSTALLATION: 'CODE-1234' },
    maintenant: () => h.t,
    fetch: banque.f,
    pousser: async (a, t) => {
      envois.push(JSON.parse(t));
      if (a.endpoint.includes('panne') && h.panne) throw Object.assign(new Error('x'), { statusCode: 503 });
      if (a.endpoint.includes('mort')) throw Object.assign(new Error('x'), { statusCode: 410 });
    },
  });
  let c = '';
  const r = async (methode, chemin, corps, entetes = {}) => {
    const x = await app.traiter(
      new Request(BASE + chemin, {
        method: methode,
        headers: { 'x-palier': '1', origin: BASE, cookie: c, 'user-agent': 'iPhone', ...entetes },
        body: corps ? JSON.stringify(corps) : undefined,
      }),
      { ip: '192.0.2.1' },
    );
    const sc = x.headers.get('set-cookie');
    if (sc) c = sc.split(';')[0];
    const t = await x.text();
    return { s: x.status, j: t ? JSON.parse(t) : null, h: x.headers };
  };
  return {
    app,
    r,
    h,
    stockage,
    banque,
    envois,
    oublierCookie: () => {
      c = '';
    },
  };
}
const entrer = async (m) => assert.equal((await m.r('POST', '/api/installer', { code: 'CODE-1234', motDePasse: MDP })).s, 200);

test('le chiffrement protège et détecte une modification', () => {
  const k = randomBytes(32);
  const t = chiffrer({ a: 'secret' }, k);
  assert.ok(!t.includes('secret'));
  assert.deepEqual(dechiffrer(t, k), { a: 'secret' });
  const p = t.split('.');
  const b = Buffer.from(p[3], 'base64');
  b[0] ^= 1;
  p[3] = b.toString('base64');
  assert.throws(() => dechiffrer(p.join('.'), k));
  assert.throws(() => dechiffrer(t, randomBytes(32)));
});
test('installation protégée par le code, une seule fois', async () => {
  const m = monter();
  assert.equal((await m.r('GET', '/api/coffre')).s, 401);
  assert.equal((await m.r('POST', '/api/installer', { code: 'faux', motDePasse: MDP })).s, 401);
  assert.equal((await m.r('POST', '/api/installer', { code: 'CODE-1234', motDePasse: 'court' })).j.erreur, 'mot-de-passe-court');
  await entrer(m);
  assert.equal((await m.r('GET', '/api/coffre')).s, 200);
  m.oublierCookie();
  assert.equal((await m.r('POST', '/api/installer', { code: 'CODE-1234', motDePasse: 'un autre mot de passe' })).s, 409);
  assert.equal((await m.r('GET', '/api/coffre')).s, 401);
  const c = await m.r('POST', '/api/connexion', { motDePasse: MDP });
  assert.equal(c.s, 200);
  assert.match(c.h.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  m.h.t += 31 * 86400e3;
  assert.equal((await m.r('GET', '/api/coffre')).s, 401);
});
test('les essais de mot de passe sont freinés', async () => {
  const m = monter();
  await entrer(m);
  m.oublierCookie();
  for (let i = 0; i < 5; i++) assert.equal((await m.r('POST', '/api/connexion', { motDePasse: 'mauvais mot de passe' })).s, 401);
  assert.equal((await m.r('POST', '/api/connexion', { motDePasse: MDP })).s, 429);
  m.h.t += 61e3;
  assert.equal((await m.r('POST', '/api/connexion', { motDePasse: MDP })).s, 200);
});
test('un autre site ne peut pas agir à ta place', async () => {
  const m = monter();
  await entrer(m);
  assert.equal((await m.r('POST', '/api/coffre', { commandes: [] }, { origin: 'https://pirate.exemple' })).s, 403);
  assert.equal((await m.r('POST', '/api/coffre', { commandes: [] }, { 'x-palier': '' })).s, 403);
});
test('tout ce qui est stocké est chiffré, et les écritures simultanées sont toutes gardées', async () => {
  for (const stockage of [stockageMemoire(), stockageFichiers(mkdtempSync(join(tmpdir(), 'palier-')))]) {
    const m = monter({ stockage });
    await entrer(m);
    const rs = await Promise.all(
      [1, 2, 3, 4].map((i) =>
        m.r('POST', '/api/coffre', {
          commandes: [{ t: 'poser', liste: 'comptes', valeur: { id: `c${i}`, nom: `Compte ${i}` } }],
        }),
      ),
    );
    assert.ok(
      rs.every((x) => x.s === 200),
      JSON.stringify(rs.map((x) => x.j)),
    );
    assert.equal((await m.r('GET', '/api/coffre')).j.etat.comptes.length, 4);
    for (const k of await stockage.lister('')) assert.ok(!(await stockage.lire(k))?.texte.includes('Compte'));
  }
});
test('une copie par jour, restaurable', async () => {
  const m = monter();
  await entrer(m);
  const poser = (id) => m.r('POST', '/api/coffre', { commandes: [{ t: 'poser', liste: 'comptes', valeur: { id } }] });
  await poser('a');
  for (let i = 0; i < 20; i++) {
    m.h.t += 86400e3;
    await poser(`x${i}`);
  }
  const c = (await m.r('GET', '/api/coffre')).j.serveur.copies;
  assert.equal(c.length, 14);
  const r = await m.r('POST', '/api/copies/restaurer', { date: c.at(-1) });
  assert.ok(r.j.etat.comptes.length < 21);
  assert.equal((await m.r('POST', '/api/copies/restaurer', { date: '../serrure' })).s, 400);
});
test('relier une banque, lire, relire sans doublon, expirer, reconnecter', async () => {
  const m = monter();
  await entrer(m);
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'bnp', nom: 'BNP Paribas', type: 'courant', solde: null } },
      {
        t: 'ajouterOps',
        lignes: [
          { id: 'csv1', date: '2026-12-21', montant: -23.4, libelle: 'Lidl', compte: 'bnp', source: 'fichier', choix: 'courses' },
        ],
      },
    ],
  });
  assert.equal((await m.r('POST', '/api/banques/configurer', { appId: 'nul', cle: privateKey })).j.erreur, 'identifiant-app');
  assert.equal((await m.r('POST', '/api/banques/configurer', { appId: APP, cle: 'nul' })).j.erreur, 'cle-pem');
  const cfg = await m.r('POST', '/api/banques/configurer', { appId: APP, cle: privateKey });
  assert.equal(cfg.s, 200);
  assert.ok(!JSON.stringify(cfg.j).includes('PRIVATE'));
  assert.deepEqual(
    (await m.r('GET', '/api/banques/liste')).j.banques.map((b) => b.nom),
    ['BNP Paribas', 'Revolut'],
  );
  const { url } = (await m.r('POST', '/api/banques/relier', { nom: 'BNP Paribas', pays: 'FR' })).j;
  const state = new URL(url).searchParams.get('state');
  assert.equal(new URL(url).searchParams.get('retour'), `${BASE}/retour-banque`);
  const demande = m.banque.appels.find((x) => x.chemin === '/auth').corps;
  assert.ok(new Date(demande.access.valid_until) <= new Date(m.h.t + 180 * 86400e3));
  assert.equal(demande.psu_type, 'personal');
  assert.equal((await m.r('POST', '/api/banques/finaliser', { code: 'bon-code', state: 'inventé' })).j.erreur, 'defi-perime');
  const f = await m.r('POST', '/api/banques/finaliser', { code: 'bon-code', state });
  assert.equal(f.s, 200, JSON.stringify(f.j));
  const e = f.j.etat;
  assert.equal(e.comptes.length, 1);
  assert.equal(e.comptes[0].solde, 640.2);
  assert.equal(e.comptes[0].fin4, '1234');
  assert.equal(e.operations.length, 3);
  assert.equal(e.operations.find((x) => x.id === 'csv1').choix, 'courses');
  assert.ok(!/NOM PRIVE|FR76|uid-|"s1"/.test(JSON.stringify(f.j)));
  assert.equal((await m.r('POST', '/api/banques/finaliser', { code: 'bon-code', state })).j.erreur, 'defi-perime');
  const lecture = m.banque.appels.find((x) => /transactions/.test(x.chemin));
  assert.equal(lecture.q.strategy, 'longest');
  assert.equal(lecture.entetes['psu-ip-address'], '192.0.2.1');
  m.h.t += 3600e3;
  const s2 = await m.r('POST', '/api/banques/synchroniser');
  assert.equal(s2.j.synchro.nouvelles, 0);
  assert.equal(s2.j.etat.operations.length, 3);
  assert.equal(m.banque.appels.at(-1).q.date_from || m.banque.appels.at(-2).q.date_from, '2026-12-16');
  m.banque.etat.panne = 'EXPIRED_SESSION';
  const s3 = await m.r('POST', '/api/banques/synchroniser');
  assert.equal(s3.j.etat.banques[0].erreur, 'expiree');
  assert.equal(s3.j.etat.operations.length, 3);
  m.banque.etat.panne = null;
  m.banque.etat.n = 2;
  const u2 = (await m.r('POST', '/api/banques/relier', { nom: 'BNP Paribas' })).j.url;
  const f2 = await m.r('POST', '/api/banques/finaliser', { code: 'bon-code', state: new URL(u2).searchParams.get('state') });
  assert.equal(f2.j.etat.comptes.length, 1);
  assert.equal(f2.j.etat.operations.length, 3);
  assert.equal(f2.j.etat.banques[0].erreur, null);
  m.banque.etat.panne = 'ASPSP_RATE_LIMIT_EXCEEDED';
  m.banque.etat.statut = 429;
  const s4 = await m.r('POST', '/api/banques/synchroniser');
  assert.equal(s4.s, 200);
  assert.equal(s4.j.synchro.resultats[0].erreur, 'trop-de-demandes');
});
test('Claude : clé obligatoire, lecture, scénario, écriture seulement si autorisée', async () => {
  const m = monter();
  await entrer(m);
  const q = (method, params, cle, id = 1) =>
    m.r(
      'POST',
      '/mcp',
      { jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params },
      { authorization: cle ? `Bearer ${cle}` : '', cookie: '', origin: 'https://claude.ai', 'x-palier': '' },
    );
  assert.equal((await q('initialize', {}, 'faux')).s, 401);
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'c', type: 'courant', solde: 500, dateSolde: '2026-12-20', nom: 'C' } },
      { t: 'fusionner', cle: 'profil', valeur: { revenu: 1000, typeRevenu: 'stage' } },
      { t: 'ajouterOps', lignes: [{ id: 'z', date: '2026-12-19', montant: -20, libelle: 'Boutique Zed', compte: 'c' }] },
    ],
  });
  const cle = (await m.r('POST', '/api/claude/cle')).j.cleClaude;
  assert.match(cle, /^palier_.{40,}/);
  const i = await q('initialize', { protocolVersion: '2025-06-18' }, cle);
  assert.equal(i.j.result.protocolVersion, '2025-06-18');
  assert.equal((await q('notifications/initialized', {}, cle, null)).s, 202);
  assert.equal((await q('tools/list', {}, cle)).j.result.tools.length, 25);
  const s = await q('tools/call', { name: 'situation_financiere' }, cle);
  assert.match(s.j.result.content[0].text, /RESTE À DÉPENSER/);
  assert.match(
    (await q('tools/call', { name: 'chercher_operations', arguments: { texte: 'zed' } }, cle)).j.result.content[0].text,
    /z \| 2026-12-19 \| -20/,
  );
  assert.match(
    (await q('tools/call', { name: 'tester_scenario', arguments: { loyer: 400, mois: 6 } }, cle)).j.result.content[0].text,
    /solde/,
  );
  const deux = (a) => q('tools/call', { name: 'tester_scenario', arguments: a }, cle);
  assert.equal((await deux({ sans_revenu: 'Alternance' })).j.result.isError, true);
  await m.r('POST', '/api/coffre', {
    commandes: [
      {
        t: 'poser',
        liste: 'revenus',
        valeur: { id: 'alt', nom: 'Alternance', revenu: 1000, debutContrat: '2027-09-01', finContrat: '2028-08-31', sur: false },
      },
    ],
  });
  const compare = (await deux({ sans_revenu: 'alternance', ecole: 40000, second_pret: 5000 })).j.result.content[0].text;
  assert.match(compare, /Avec Alternance : [\s\S]*Sans Alternance : il manque \d/);
  assert.match(compare, /école 40000 €[\s\S]*second prêt 5000 €/);
  await m.r('POST', '/api/coffre', { commandes: [{ t: 'retirer', liste: 'revenus', id: 'alt' }] });
  const ranger = () =>
    q(
      'tools/call',
      { name: 'classer_operations', arguments: { classements: [{ id: 'z', categorie: 'shopping', toutes: true }] } },
      cle,
    );
  assert.equal((await ranger()).j.result.isError, true);
  await m.r('POST', '/api/coffre', { commandes: [{ t: 'fusionner', cle: 'preferences', valeur: { claudeEcrit: true } }] });
  assert.ok(!(await ranger()).j.result.isError);
  const e = (await m.r('GET', '/api/coffre')).j;
  assert.equal(e.etat.operations[0].choix, 'shopping');
  assert.equal(e.etat.regles[0].categorie, 'shopping');
  await m.r('POST', '/api/claude/retirer');
  assert.equal((await q('ping', {}, cle)).s, 401);
});
test('les alertes partent une seule fois et oublient les appareils disparus', async () => {
  const m = monter();
  await entrer(m);
  await m.r('POST', '/api/alertes/preparer');
  assert.equal(
    (
      await m.r('POST', '/api/alertes/abonner', {
        abonnement: { endpoint: 'https://interne.exemple/x', keys: { p256dh: 'a', auth: 'b' } },
      })
    ).s,
    400,
  );
  for (const n of ['ok', 'mort'])
    assert.equal(
      (
        await m.r('POST', '/api/alertes/abonner', {
          abonnement: { endpoint: `https://web.push.apple.com/${n}`, keys: { p256dh: 'a', auth: 'b' } },
        })
      ).s,
      200,
    );
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'c', type: 'courant', solde: 12, dateSolde: '2026-12-26', nom: 'C' } },
    ],
  });
  await m.app.passagePlanifie();
  assert.equal(m.envois.length, 2);
  assert.match(m.envois[0].titre, /12/);
  await m.app.passagePlanifie();
  assert.equal(m.envois.length, 2);
  assert.equal((await m.r('GET', '/api/coffre')).j.serveur.notifications.appareils, 1);
});
test('documents et conseils : rangés chiffrés, lus par Claude, écrits seulement si autorisé', async () => {
  const m = monter();
  await entrer(m);
  const cle = (await m.r('POST', '/api/claude/cle')).j.cleClaude;
  const outil = async (name, args) =>
    (
      await m.r(
        'POST',
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
        { authorization: `Bearer ${cle}`, cookie: '', origin: 'https://claude.ai', 'x-palier': '' },
      )
    ).j.result;
  const lire = async () => (await m.r('GET', '/api/coffre')).j.etat;
  assert.equal((await m.r('POST', '/api/documents/texte', { id: '../x', texte: 'a' })).s, 400);
  assert.equal((await m.r('POST', '/api/documents/texte', { id: 'doc1', texte: `Clause secrète. ${'x'.repeat(13000)}` })).s, 200);
  await m.r('POST', '/api/coffre', {
    commandes: [
      {
        t: 'poser',
        liste: 'documents',
        valeur: { id: 'doc1', type: 'pret', titre: 'Offre', organisme: 'BNP', champs: [['Taux', '1,76 %']], texteComplet: true },
      },
    ],
  });
  assert.match((await m.r('POST', '/api/documents/lire', { id: 'doc1' })).j.texte, /Clause secrète/);
  assert.match((await outil('lister_documents', {})).content[0].text, /doc1 \| Crédit \| BNP \| Offre \| Taux : 1,76 %/);
  assert.match((await outil('lire_document', { id: 'doc1' })).content[0].text, /Suite avec depuis = 12000[\s\S]*Clause secrète/);
  assert.equal((await outil('lire_document', { id: 'serrure' })).isError, true);
  assert.match((await outil('situation_financiere', {})).content[0].text, /DOCUMENTS RANGÉS \(1\)/);
  const fiche = {
    titre: 'Contrat auto',
    type: 'assurance',
    organisme: 'Assureur',
    date: '2026-01-02',
    champs: { 'Par an': 612.5, Compte: 'FR76 3000 4000 0312 3456 7890 143' },
    resume: 'Franchise 300 €.',
    lien: 'javascript:alert(1)',
  };
  assert.equal((await outil('ajouter_document', fiche)).isError, true);
  assert.equal((await outil('noter_conseil', { titre: 'T', texte: 'x' })).isError, true);
  assert.equal((await lire()).documents.length, 1);
  await m.r('POST', '/api/coffre', { commandes: [{ t: 'fusionner', cle: 'preferences', valeur: { claudeEcrit: true } }] });
  assert.ok(!(await outil('ajouter_document', fiche)).isError);
  await outil('ajouter_document', { ...fiche, resume: 'Franchise 350 €.' });
  let e = await lire();
  assert.equal(e.documents.length, 2);
  const d = e.documents[1];
  assert.equal(d.champs[0][1], 612.5);
  assert.equal(d.champs[1][1], '[IBAN]');
  assert.equal(d.lien, null);
  assert.equal(d.resume, 'Franchise 350 €.');
  await outil('noter_conseil', { titre: 'Bilan', texte: 'Garde 50 €.' });
  e = await lire();
  assert.equal(e.conseils[0].titre, 'Bilan');
  await m.r('POST', '/api/documents/retirer', { id: 'doc1' });
  assert.equal((await lire()).documents.length, 1);
  assert.equal((await m.r('POST', '/api/documents/lire', { id: 'doc1' })).j.texte, null);
});
test('Claude : tableau mois par mois, sans les virements internes', async () => {
  const m = monter();
  await entrer(m);
  const cle = (await m.r('POST', '/api/claude/cle')).j.cleClaude;
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'c', type: 'courant', solde: 5, dateSolde: '2026-12-20', nom: 'C' } },
      {
        t: 'ajouterOps',
        lignes: [
          { id: 'a', date: '2026-11-19', montant: -20, libelle: 'Lidl', compte: 'c' },
          { id: 'b', date: '2026-12-02', montant: -12.5, libelle: 'Lidl', compte: 'c' },
          { id: 'v', date: '2026-12-03', montant: -99, libelle: 'Virement vers Revolut', compte: 'c' },
        ],
      },
    ],
  });
  const t = (
    await m.r(
      'POST',
      '/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'depenses_par_mois', arguments: {} } },
      { authorization: `Bearer ${cle}`, cookie: '', origin: 'https://claude.ai', 'x-palier': '' },
    )
  ).j.result.content[0].text;
  assert.match(t, /2026-12 \(en cours\) : Courses -12.5/);
  assert.match(t, /2026-11 : Courses -20/);
  assert.ok(!/99/.test(t));
});

test('Claude range tout seul, sans toucher à ce que la personne a rangé', async () => {
  const m = monter();
  await entrer(m);
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'c', type: 'courant', solde: 500, dateSolde: '2026-12-20', nom: 'C' } },
      { t: 'fusionner', cle: 'preferences', valeur: { claudeEcrit: true } },
      {
        t: 'ajouterOps',
        lignes: [
          { id: 'x1', date: '2026-12-19', montant: -20, libelle: 'Zorglub Shop', compte: 'c' },
          { id: 'x2', date: '2026-12-18', montant: -9, libelle: 'Zorglub Shop', compte: 'c' },
        ],
      },
      { t: 'modifierOp', id: 'x1', changement: { choix: 'restos' } },
      {
        t: 'poser',
        liste: 'conseils',
        valeur: { id: 'q1', date: '2026-12-20', quand: Date.now(), question: 'Je tiens ?', titre: 'Je tiens ?', texte: '' },
      },
    ],
  });
  const cle = (await m.r('POST', '/api/claude/cle')).j.cleClaude;
  const q = async (name, args = {}) =>
    (
      await m.r(
        'POST',
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
        { authorization: `Bearer ${cle}`, cookie: '', origin: 'https://claude.ai', 'x-palier': '' },
      )
    ).j.result;
  const etat = async () => (await m.r('GET', '/api/coffre')).j.etat;
  assert.match((await q('nouveautes', { jours: 30 })).content[0].text, /ZORGLUB SHOP \| Zorglub Shop/);
  await q('classer_operations', {
    classements: [
      { id: 'x1', categorie: 'shopping' },
      { id: 'x2', categorie: 'shopping' },
    ],
  });
  let e = await etat();
  assert.equal(e.operations.find((o) => o.id === 'x1').choix, 'restos');
  assert.equal(e.operations.find((o) => o.id === 'x2').choixPar, 'claude');
  await q('identifier_commercants', {
    commerces: [
      { cle: 'ZORGLUB SHOP', nom: 'Zorglub', categorie: 'shopping', domaine: 'https://www.zorglub.fr/x', certain: true },
      { cle: 'INCONNU', nom: 'Rien' },
    ],
  });
  e = await etat();
  assert.equal(e.commercants.length, 1);
  assert.equal(e.commercants[0].domaine, 'zorglub.fr');
  assert.doesNotMatch((await q('nouveautes', { jours: 30 })).content[0].text, /ZORGLUB SHOP \|/);
  await m.r('POST', '/api/coffre', {
    commandes: [{ t: 'ajouterOps', lignes: [{ id: 'x9', date: '2026-12-10', montant: -4, libelle: 'Qwxz Tri', compte: 'c' }] }],
  });
  assert.match((await q('nouveautes', { jours: 1 })).content[0].text, /QWXZ TRI \|/);
  await q('identifier_commercants', { commerces: [{ cle: 'QWXZ TRI', introuvable: true }] });
  assert.match((await q('nouveautes', { jours: 1 })).content[0].text, /NOMS À RECONNAÎTRE : 0[\s\S]*À CLASSER : 0/);
  await q('classer_operations', { classements: [{ id: 'x2', categorie: 'restos', certain: false, toutes: true }] });
  e = await etat();
  assert.equal(e.operations.find((o) => o.id === 'x2').doute, true);
  assert.ok(!e.regles.length, 'une supposition ne crée jamais de règle');
  await q('noter_conseil', { titre: 'Oui', texte: 'Tu tiens.', question: 'je tiens' });
  e = await etat();
  assert.equal(e.conseils.length, 1);
  assert.equal(e.conseils[0].question, 'Je tiens ?');
  assert.equal(e.conseils[0].texte, 'Tu tiens.');
});

test('se tromper de mot de passe bloque l’adresse fautive, pas la personne', async () => {
  const m = monter();
  await entrer(m);
  m.oublierCookie();
  const essai = (motDePasse, ip) =>
    m.app.traiter(
      new Request(`${BASE}/api/connexion`, {
        method: 'POST',
        headers: { 'x-palier': '1', origin: BASE },
        body: JSON.stringify({ motDePasse }),
      }),
      { ip },
    );
  for (let i = 0; i < 5; i++) assert.equal((await essai('faux faux faux', '203.0.113.9')).status, 401);
  assert.equal((await essai(MDP, '203.0.113.9')).status, 429, 'même le bon mot de passe attend');
  assert.equal((await essai(MDP, '192.0.2.1')).status, 200, 'la personne entre depuis chez elle');
  m.h.t += 61e3;
  assert.equal((await essai(MDP, '203.0.113.9')).status, 200);
});
test('lancer beaucoup d’essais en même temps ne contourne pas le blocage', async () => {
  const m = monter();
  await entrer(m);
  m.oublierCookie();
  const R = await Promise.all(Array.from({ length: 30 }, () => m.r('POST', '/api/connexion', { motDePasse: 'faux faux faux' })));
  assert.ok(R.filter((x) => x.s === 401).length <= 5, `${R.filter((x) => x.s === 401).length} vérifiés`);
  assert.ok(R.every((x) => [401, 409, 429].includes(x.s)));
});
test('un enregistrement ne renvoie tout l’historique que si un autre appareil est passé', async () => {
  const m = monter();
  await entrer(m);
  const poser = (id, rev) =>
    m.r('POST', '/api/coffre', { rev, commandes: [{ t: 'poser', liste: 'comptes', valeur: { id, type: 'courant' } }] });
  const premier = (await poser('a', null)).j;
  assert.equal(premier.etat.rev, 1);
  assert.deepEqual((await poser('b', 1)).j, { rev: 2 });
  const enRetard = (await poser('d', 1)).j;
  assert.equal(enRetard.etat.rev, 3);
  assert.equal(enRetard.etat.comptes.length, 3);
});

test('alertes : une notification qui n’est pas partie est renvoyée au passage suivant', async () => {
  const m = monter();
  await entrer(m);
  await m.r('POST', '/api/alertes/preparer', {});
  await m.r('POST', '/api/alertes/abonner', {
    abonnement: { endpoint: 'https://web.push.apple.com/panne', keys: { p256dh: 'a', auth: 'b' } },
  });
  await m.r('POST', '/api/coffre', {
    commandes: [
      { t: 'poser', liste: 'comptes', valeur: { id: 'c', type: 'courant', solde: 12, dateSolde: '2026-12-26', nom: 'C' } },
    ],
  });
  m.h.panne = true;
  await m.app.passagePlanifie();
  assert.equal(m.envois.length, 1);
  m.h.panne = false;
  await m.app.passagePlanifie();
  assert.equal(m.envois.length, 2);
  await m.app.passagePlanifie();
  assert.equal(m.envois.length, 2); // reçue : elle ne revient pas
});
test('changer le mot de passe coupe aussi l’accès de Claude', async () => {
  const m = monter();
  await entrer(m);
  const cle = (await m.r('POST', '/api/claude/cle')).j.cleClaude;
  const mcp = async () =>
    (
      await m.r(
        'POST',
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        { authorization: `Bearer ${cle}`, cookie: '', origin: 'https://claude.ai', 'x-palier': '' },
      )
    ).s;
  assert.equal(await mcp(), 200);
  assert.equal((await m.r('POST', '/api/mot-de-passe', { ancien: MDP, nouveau: 'une autre phrase longue' })).s, 200);
  assert.equal(await mcp(), 401);
  assert.equal((await m.r('GET', '/api/coffre')).s, 200); // l'appareil qui change le mot de passe reste connecté
});

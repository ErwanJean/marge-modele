import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { creerApp } from '../serveur/app.mjs';
import { stockageMemoire } from '../serveur/stockage.mjs';
import { annonce } from '../src/moteur/annonce.js';

const BASE = 'https://palier.exemple';
const SCRIPT = readFileSync(new URL('../iphone/widget.js', import.meta.url), 'utf8');

async function monter() {
  const app = creerApp({
    stockage: stockageMemoire(),
    env: { CLE_CHIFFREMENT: randomBytes(32).toString('base64'), CODE_INSTALLATION: 'CODE-1234' },
    maintenant: () => Date.parse('2026-12-26T10:00:00Z'),
  });
  let cookie = '';
  const r = async (methode, chemin, corps, entetes = {}) => {
    const x = await app.traiter(
      new Request(BASE + chemin, {
        method: methode,
        headers: { 'x-palier': '1', origin: BASE, cookie, ...entetes },
        body: corps ? JSON.stringify(corps) : undefined,
      }),
      { ip: '192.0.2.1' },
    );
    cookie = x.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { s: x.status, j: await x.json() };
  };
  await r('POST', '/api/installer', { code: 'CODE-1234', motDePasse: 'une phrase bien longue' });
  await r('POST', '/api/coffre', {
    commandes: [
      {
        t: 'poser',
        liste: 'comptes',
        valeur: { id: 'c', type: 'courant', solde: 500, dateSolde: '2026-12-20', nom: 'Compte Zorg' },
      },
      { t: 'fusionner', cle: 'profil', valeur: { revenu: 1000, typeRevenu: 'stage' } },
      { t: 'ajouterOps', lignes: [{ id: 'z', date: '2026-12-19', montant: -20, libelle: 'Boutique Zed', compte: 'c' }] },
    ],
  });
  const lire = (cle) => r('GET', '/api/widget', null, { cookie: '', authorization: cle ? `Bearer ${cle}` : '' });
  return { app, r, lire };
}

/** Une fausse app Scriptable : elle exécute le vrai script et rend les textes affichés. */
async function lancer({ trousseau, repondre, famille = 'small', parametre = null, saisie = null }) {
  const vu = { textes: [], widget: null, demandes: [] };
  const police = new Proxy({}, { get: () => () => ({}) });
  class ListWidget {
    addText(t) {
      vu.textes.push(t);
      return { centerAlignText() {} };
    }
    addSpacer() {}
    setPadding() {}
    async presentSmall() {}
  }
  class Requete {
    constructor(url) {
      this.url = url;
    }
    async loadJSON() {
      vu.demandes.push(this.url);
      const x = await repondre(this);
      this.response = { statusCode: x.s };
      return x.j;
    }
  }
  class Alerte {
    addSecureTextField() {}
    addAction() {}
    addCancelAction() {}
    async presentAlert() {
      return saisie ? 0 : -1;
    }
    textFieldValue() {
      return saisie;
    }
  }
  const Keychain = {
    contains: (k) => trousseau.has(k),
    get: (k) => trousseau.get(k),
    set: (k, v) => trousseau.set(k, v),
    remove: (k) => trousseau.delete(k),
  };
  const monde = {
    ListWidget,
    Keychain,
    Request: Requete,
    Alert: Alerte,
    Font: police,
    Color: class {
      static dynamic() {}
    },
    DateFormatter: class {
      string() {
        return '09:12';
      }
    },
    Script: { setWidget: (w) => (vu.widget = w), complete() {} },
    config: { widgetFamily: saisie === null ? famille : null, runsInApp: saisie !== null },
    args: { widgetParameter: parametre },
  };
  const Asynchrone = (async () => {}).constructor;
  await new Asynchrone(...Object.keys(monde), SCRIPT.replace('https://ton-adresse', BASE))(...Object.values(monde));
  return vu;
}

test('la clé du widget ne donne que le montant, et se coupe', async () => {
  const m = await monter();
  assert.equal((await m.lire()).s, 401);
  assert.equal((await m.lire('faux')).s, 401);
  assert.equal((await m.r('POST', '/api/widget/cle', {}, { cookie: '' })).s, 401);
  const k = (await m.r('POST', '/api/widget/cle')).j.cleWidget;
  assert.match(k, /^palier_widget_.{40,}/);
  const w = await m.lire(k);
  assert.equal(w.s, 200);
  assert.deepEqual(Object.keys(w.j).sort(), ['discret', 'montant', 'negatif', 'suite', 'titre']);
  assert.match(w.j.montant, /€$/);
  assert.doesNotMatch(JSON.stringify(w.j), /Zed|Zorg/);
  assert.doesNotMatch(w.j.discret, /\d/);
  // Elle n'ouvre ni les données, ni l'accès de Claude, et la clé de Claude n'ouvre pas le widget.
  const avec = (cle) => ({ cookie: '', authorization: `Bearer ${cle}` });
  assert.equal((await m.r('GET', '/api/coffre', null, avec(k))).s, 401);
  assert.equal((await m.r('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' }, avec(k))).s, 401);
  assert.equal((await m.lire((await m.r('POST', '/api/claude/cle')).j.cleClaude)).s, 401);
  const s = (await m.r('GET', '/api/coffre')).j.serveur.widget;
  assert.deepEqual(s, { depuis: '2026-12-26', dernier: '2026-12-26' });
  const k2 = (await m.r('POST', '/api/widget/cle')).j.cleWidget;
  assert.equal((await m.lire(k)).s, 401);
  assert.equal((await m.lire(k2)).s, 200);
  await m.r('POST', '/api/widget/retirer');
  assert.equal((await m.lire(k2)).s, 401);
});
test('changer le mot de passe coupe le widget', async () => {
  const m = await monter();
  const k = (await m.r('POST', '/api/widget/cle')).j.cleWidget;
  const r = await m.r('POST', '/api/mot-de-passe', { ancien: 'une phrase bien longue', nouveau: 'une autre phrase longue' });
  assert.equal(r.s, 200);
  assert.equal(r.j.serveur.widget, null);
  assert.equal((await m.lire(k)).s, 401);
});
test('une banque à reconnecter se dit sur le widget', async () => {
  const m = await monter();
  await m.r('POST', '/api/coffre', {
    commandes: [{ t: 'poser', liste: 'banques', valeur: { id: 'b', nom: 'B', pays: 'FR', erreur: 'expiree', comptes: [] } }],
  });
  const k = (await m.r('POST', '/api/widget/cle')).j.cleWidget;
  assert.equal((await m.lire(k)).j.suite, 'Banque à reconnecter');
});
test('les mots autour du montant', () => {
  const l = { montant: 300, resteBudget: 300, parJour: 50, limite: 'budget', jusqua: '2026-12-31' };
  const D = '2026-12-26';
  assert.deepEqual(annonce(l, D), { titre: 'À dépenser d’ici le\u00a031', suite: '50\u00a0€ par jour' });
  assert.equal(annonce({ ...l, jusqua: '2027-01-04' }, D).titre, 'À dépenser d’ici le\u00a04\u00a0janvier');
  assert.equal(annonce({ ...l, resteBudget: 0 }, D).suite, 'Ton budget est dépensé : c’est ta marge');
  assert.equal(annonce({ ...l, resteBudget: 100 }, D).suite, 'dont 100\u00a0€ dans ton budget');
  assert.equal(annonce({ ...l, resteBudget: null, parJour: 0.4 }, D).suite, 'moins de 1\u00a0€ par jour');
  assert.deepEqual(annonce({ ...l, montant: -20 }, D), { titre: 'De trop ce mois-ci', suite: '' });
  assert.equal(annonce({ ...l, montant: -20, limite: 'attente' }, D).titre, 'Il manque avant ta prochaine paie');
});
test('le script : clé collée une fois, montant affiché, caché sur l’écran verrouillé', async () => {
  const m = await monter();
  const cle = (await m.r('POST', '/api/widget/cle')).j.cleWidget;
  const trousseau = new Map();
  const repondre = (q) => m.r('GET', new URL(q.url).pathname, null, { ...q.headers, cookie: '' });
  assert.match((await lancer({ trousseau, repondre })).textes.join(' '), /coller ta clé/);
  const montant = (await m.lire(cle)).j.montant;
  const app = await lancer({ trousseau, repondre, saisie: ` ${cle} ` });
  assert.ok(app.textes.includes(montant));
  assert.deepEqual(app.demandes, [`${BASE}/api/widget`]);
  assert.equal(app.widget.url, BASE);
  for (const famille of ['accessoryInline', 'accessoryRectangular', 'accessoryCircular']) {
    assert.doesNotMatch((await lancer({ trousseau, repondre, famille })).textes.join(' '), /\d/, famille);
    const v = await lancer({ trousseau, repondre, famille, parametre: 'Montant' });
    assert.ok(v.textes.join(' ').includes(montant), famille);
  }
});
test('le script : sans réseau il date le montant, puis se tait ; accès coupé, il oublie la clé', async () => {
  const d = { montant: '120\u00a0€', titre: 'T', suite: 'S', negatif: false, discret: 'Rien à signaler' };
  const coffret = (heures) =>
    new Map([
      ['palier-widget-cle', 'k'],
      ['palier-widget-dernier', JSON.stringify({ ...d, lu: Date.now() - heures * 3600e3 })],
    ]);
  const panne = () => {
    throw new Error('réseau');
  };
  assert.deepEqual((await lancer({ trousseau: coffret(1), repondre: panne })).textes, ['T', d.montant, 'S']);
  assert.match(
    (await lancer({ trousseau: coffret(5), repondre: panne })).textes.join('|'),
    /^T\|120\u00a0€\|Vu (hier )?à 09:12$/,
  );
  assert.deepEqual((await lancer({ trousseau: coffret(30), repondre: panne })).textes, ['Marge', 'Marge ne répond pas']);
  assert.match((await lancer({ trousseau: coffret(5), repondre: () => ({ s: 500, j: {} }) })).textes[2], /^Vu /);
  const t = coffret(1);
  assert.match((await lancer({ trousseau: t, repondre: () => ({ s: 401, j: {} }) })).textes.join(' '), /Accès coupé/);
  assert.equal(t.size, 0);
});

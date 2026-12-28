// Fabrique les deux secrets d'une nouvelle installation : npm run secrets
import { randomBytes } from 'node:crypto';

console.log(`CLE_CHIFFREMENT=${randomBytes(32).toString('base64')}`);
console.log(`CODE_INSTALLATION=${randomBytes(8).toString('hex')}`);
console.log('\nGarde la clé dans un gestionnaire de mots de passe : sans elle, les données ne s’ouvrent plus.');

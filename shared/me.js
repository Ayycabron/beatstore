// Le producteur : « to.hml », « @to.hml », « theoo.hml », « theo hamel », « Théo Hamel »… = une seule personne.
// Toujours écrite « Théo Hamel », jamais comptée comme collab. Même règle que dans BeatPilot (src/shared/me.ts).
export const MY_NAME = 'Théo Hamel';

const ALIAS = String.raw`@?(?:th[eé]o+[\s._-]*hamel|t(?:h[eé])?o+[\s._-]*hml)`;
const L = String.raw`(?<![\p{L}\p{N}])`;
const R = String.raw`(?![\p{L}\p{N}])`;
const CONNECTOR = String.raw`(?:prod(?:uced)?\.?(?:\s*by)?|by|x|feat\.?|ft\.?|w\/|avec|&|\+)`;
const aliasRe = () => new RegExp(L + ALIAS + R, 'giu');
const creditRe = () => new RegExp(String.raw`\s*[([]?\s*(?:${CONNECTOR}\s*)?${L}${ALIAS}${R}\s*[)\]]?`, 'giu');

export const normalizeMe = (s) => String(s).replace(aliasRe(), MY_NAME).replace(/\s{2,}/g, ' ').trim();

/** Retire la signature du producteur d'un titre (il est déjà crédité « Prod. Théo Hamel »). */
export const stripMe = (s) => String(s)
  .replace(creditRe(), ' ')
  .replace(/ {2,}/g, ' ')
  .replace(/^[\s\-–—|·]+|[\s\-–—|·]+$/g, '')
  .trim();

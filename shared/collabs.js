// Collabs : détection dans le nom du fichier d'une prod + ligne de crédit.
// Utilisé par le serveur (catalogue, contrats, e-mails) et par le site.

const norm = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// « Freaky Joe » doit aussi trouver « freaky-joe », « freaky.joe », « freakyjoe »
const aliasPattern = (alias) => norm(alias).trim().split(/[\s._-]+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s._-]*');

// Mots de liaison retirés avec le nom : « x », « feat », « ft », « w/ », « avec », « prod (by) », « & », « + »
const LINK = String.raw`(?:\s*(?:\bx\b|\bfeat\.?|\bft\.?|\bw\/|\bavec\b|\bprod\.?(?:\s*by\b)?|&|\+|,)\s*)?`;
const EDGE = '[^a-z0-9\\u00c0-\\u024f]';

function matcher(list) {
  return (list || []).map((c) => {
    const names = [c.name, ...(c.aliases || [])].map(aliasPattern).join('|');
    return {
      name: c.name,
      re: new RegExp(`(?:^|${EDGE})(?:${names})(?=$|${EDGE})`, 'i'),
      strip: new RegExp(`[([]?${LINK}(?:${names})(?=$|${EDGE})\\s*[)\\]]?`, 'gi'),
    };
  });
}

/**
 * Cherche les collaborateurs dans un texte (titre, segment du nom de fichier).
 * Renvoie les noms trouvés (ordre d'apparition, alias → nom principal) et le texte nettoyé.
 */
export function detectCollabs(text, list) {
  const found = [];
  let rest = String(text);
  for (const m of matcher(list)) {
    const hit = rest.match(m.re);
    if (!hit) continue;
    found.push([hit.index, m.name]);
    rest = rest.replace(m.strip, ' ');
  }
  rest = rest.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s\-–,&+]+|[\s\-–,&+(]+$/g, '').trim();
  return { collabs: found.sort((x, y) => x[0] - y[0]).map((f) => f[1]), rest };
}

/** « Prod. Théo Hamel » + [Staruski] → « Prod. Théo Hamel x Staruski » */
export function creditFor(creditLine, collabs) {
  const base = creditLine || '';
  return collabs?.length ? `${base} x ${collabs.join(' x ')}` : base;
}

/**
 * Titre propre pour le site : retire les signatures restantes après la détection des collabs.
 *   « NUIT @bob » → « NUIT » · « NUIT (prod. bob) » → « NUIT » · « NUIT prod by bob » → « NUIT »
 *   « NUIT (1) » → « NUIT » · « NUIT - » → « NUIT ». Un titre qui ne serait plus que du vide reste tel quel.
 */
export function cleanTitle(text) {
  const raw = String(text || '');
  const out = raw
    .replace(/@[\w.\-]*/g, ' ') // @pseudo, et « prod@ » quand la signature collée a déjà été retirée
    .replace(/[([][^)\]]*\bprod(?:uced)?\b[^)\]]*[)\]]/gi, ' ') // (prod. X) / [prod by X]
    .replace(/(^|\s)(?:prod(?:uced)?\.?(?:\s*by\b)?)\s.*$/i, ' ') // « prod by X » jusqu'à la fin
    .replace(/(^|\s)prod(?:uced)?\.?\s*$/i, ' ') // « prod » tout seul à la fin
    .replace(/\(\s*\d{1,2}\s*\)|\(\s*\)|\[\s*\]/g, ' ') // (1), (), []
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|·,&+x]+(?=\s|$)|(?:\s+(?:x|feat\.?|ft\.?|w\/|avec|&|\+)|[\s\-–—|·,&+])+$/gi, '')
    .trim();
  return out || raw.trim();
}

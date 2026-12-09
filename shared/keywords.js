// Mots-clés des prods : styles (genres), ambiances (moods) et instruments.
// Ils viennent de BeatPilot (envoyés à la publication) ou du nom du fichier.
// Les valeurs sont gardées telles quelles ; l'affichage passe par ces libellés français.

export const MOODS = {
  dark: 'Sombre', warm: 'Chaleureux', bright: 'Lumineux', melodic: 'Mélodique', dreamy: 'Rêveur',
  mellow: 'Doux', hard: 'Hard', energetic: 'Énergique', groovy: 'Groovy', chill: 'Chill', sad: 'Triste',
  emotional: 'Émotionnel', epic: 'Épique', aggressive: 'Agressif', romantic: 'Romantique', happy: 'Joyeux',
  heavy: 'Lourd', nostalgic: 'Nostalgique', sombre: 'Sombre', triste: 'Triste', melancolique: 'Mélancolique', 'mélancolique': 'Mélancolique',
}

export const INSTRUMENTS = {
  guitare: 'Guitare', guitar: 'Guitare', piano: 'Piano', flute: 'Flûte', bells: 'Cloches', voice: 'Voix',
  keys: 'Claviers', brass: 'Cuivres', strings: 'Cordes', trompette: 'Trompette', trumpet: 'Trompette',
  rhodes: 'Rhodes', acoustic: 'Acoustique', horns: 'Cuivres', violon: 'Violon', violin: 'Violon', 'voice pad': 'Nappes vocales', drums: 'Batterie', '808': '808',
  synth: 'Synthé', bass: 'Basse', organ: 'Orgue', sax: 'Saxophone', choir: 'Chœurs', pluck: 'Pluck', pad: 'Nappes',
}

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1)

export const moodLabel = (m) => MOODS[norm(m)] || MOODS[String(m).toLowerCase()] || cap(m)
export const instrumentLabel = (i) => INSTRUMENTS[norm(i)] || cap(i)
export const isMood = (s) => norm(s) in MOODS

/** Liste propre : chaînes courtes, sans doublon (insensible à la casse). */
export function cleanList(v, max = 20) {
  const seen = new Set()
  const out = []
  for (const x of Array.isArray(v) ? v : []) {
    const s = String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
    if (!s || seen.has(norm(s))) continue
    seen.add(norm(s))
    out.push(s)
    if (out.length >= max) break
  }
  return out
}

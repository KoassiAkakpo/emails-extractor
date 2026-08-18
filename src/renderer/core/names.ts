/** Particules qui appartiennent au nom de famille et restent en minuscules. */
const PARTICLES = new Set([
  'de',
  'du',
  'des',
  'le',
  'la',
  'les',
  'van',
  'von',
  'der',
  'den',
  'ter',
  'di',
  'da',
  'dos',
  'das',
  'del',
  'della',
  'el',
  'al',
  'ben',
  'bin',
  'bint',
  'ould',
  'ag',
  'mac',
  'mc',
  'saint',
  'sainte',
  'ep',
  'née',
  'nee'
])

const isUpperToken = (token: string): boolean =>
  token.length > 1 && token === token.toLocaleUpperCase('fr') && /[A-ZÀ-Þ]/.test(token)

/**
 * Sépare un nom complet en prénom / nom de famille.
 *
 * Trois formes sont reconnues, dans cet ordre :
 * 1. « Nom, Prénom » (virgule explicite) ;
 * 2. « NOM Prénom » ou « Prénom Nom NOM » — les jetons en capitales forment le
 *    nom de famille, forme très courante dans les listes institutionnelles ;
 * 3. à défaut, premier jeton = prénom, le reste = nom, les particules
 *    rattachées au nom.
 */
export function splitName(full: string): { firstName: string; lastName: string } {
  const clean = full.replace(/\s+/g, ' ').trim()
  if (!clean) return { firstName: '', lastName: '' }

  const comma = clean.indexOf(',')
  if (comma > 0) {
    const lastName = clean.slice(0, comma).trim()
    const firstName = clean.slice(comma + 1).trim()
    if (lastName && firstName) return { firstName, lastName }
  }

  const tokens = clean.split(' ')
  if (tokens.length === 1) return { firstName: '', lastName: tokens[0] }

  const upper = tokens.filter(isUpperToken)
  if (upper.length > 0 && upper.length < tokens.length) {
    return {
      firstName: tokens.filter((token) => !isUpperToken(token)).join(' '),
      lastName: upper.join(' ')
    }
  }

  // Le nom de famille commence à la première particule rencontrée après le
  // premier jeton (« Jean de La Fontaine » → « de La Fontaine »). Une particule
  // en dernière position est ignorée : elle ne peut pas ouvrir un nom vide.
  let cut = 1
  for (let i = 1; i < tokens.length - 1; i++) {
    if (PARTICLES.has(tokens[i].toLowerCase())) {
      cut = i
      break
    }
  }
  return { firstName: tokens.slice(0, cut).join(' '), lastName: tokens.slice(cut).join(' ') }
}

const capitalizeWord = (word: string): string => {
  if (!word) return word
  if (PARTICLES.has(word.toLowerCase())) return word.toLowerCase()
  return word.charAt(0).toLocaleUpperCase('fr') + word.slice(1).toLocaleLowerCase('fr')
}

/**
 * Normalise la casse d'un nom tout en majuscules ou tout en minuscules :
 * « ABDOULAYE KANE » → « Abdoulaye Kane », « jean-pierre o'brien » →
 * « Jean-Pierre O'Brien ». Les traits d'union et apostrophes délimitent des mots.
 */
export function normalizeNameCase(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((token) =>
      token
        .split('-')
        .map((part) => part.split("'").map(capitalizeWord).join("'"))
        .join('-')
    )
    .join(' ')
}

/** Vrai si le nom est intégralement en capitales ou en minuscules. */
export function needsCaseNormalization(name: string): boolean {
  const letters = name.replace(/[^A-Za-zÀ-ÿ]/g, '')
  if (letters.length < 2) return false
  return letters === letters.toLocaleUpperCase('fr') || letters === letters.toLocaleLowerCase('fr')
}

/**
 * Déduit un nom depuis la partie locale : « prenom.nom@… » → « Prenom Nom ».
 * Renvoie une chaîne vide si le résultat n'a rien d'un nom (chiffres, jeton unique
 * illisible), pour ne pas inventer de contact.
 */
export function nameFromLocalPart(email: string): string {
  const local = email.slice(0, email.lastIndexOf('@')).split('+')[0]
  const parts = local
    .split(/[._-]+/)
    .map((part) => part.replace(/\d+/g, ''))
    .filter((part) => part.length > 1)
  if (parts.length < 2) return ''
  return parts.map(capitalizeWord).join(' ')
}

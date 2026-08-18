import type { ContactStatus, Issue } from '../../shared/types'

/**
 * Validation syntaxique volontairement plus stricte que la regex d'extraction :
 * partie locale et domaine sans point en bord ni point doublé, extension
 * alphabétique de 2 caractères minimum.
 */
const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const DOMAIN_LABEL = /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?$/

/** Extensions courantes, génériques et nationales. Liste hors ligne assumée. */
const KNOWN_TLDS = new Set([
  'com',
  'org',
  'net',
  'int',
  'edu',
  'gov',
  'mil',
  'info',
  'biz',
  'name',
  'pro',
  'coop',
  'aero',
  'museum',
  'io',
  'co',
  'me',
  'tv',
  'cc',
  'app',
  'dev',
  'online',
  'site',
  'shop',
  'store',
  'tech',
  'cloud',
  'email',
  'agency',
  'ngo',
  'ong',
  'africa',
  'world',
  'group',
  'team',
  'digital',
  'media',
  'news',
  'institute',
  'foundation',
  'solutions',
  'consulting',
  'company',
  'center',
  'network',
  'systems',
  'africa',
  'fr',
  'be',
  'ch',
  'ca',
  'lu',
  'mc',
  're',
  'yt',
  'pm',
  'wf',
  'tf',
  'nc',
  'pf',
  'gp',
  'mq',
  'gf',
  'sn',
  'ci',
  'ml',
  'bf',
  'ne',
  'tg',
  'bj',
  'gn',
  'gw',
  'cv',
  'mr',
  'gm',
  'sl',
  'lr',
  'gh',
  'ng',
  'cm',
  'td',
  'cf',
  'cg',
  'cd',
  'ga',
  'gq',
  'st',
  'ao',
  'mz',
  'zw',
  'zm',
  'mw',
  'tz',
  'ke',
  'ug',
  'rw',
  'bi',
  'et',
  'er',
  'dj',
  'so',
  'sd',
  'ss',
  'eg',
  'ly',
  'tn',
  'dz',
  'ma',
  'eh',
  'za',
  'na',
  'bw',
  'ls',
  'sz',
  'mg',
  'mu',
  'sc',
  'km',
  're',
  'uk',
  'ie',
  'de',
  'at',
  'it',
  'es',
  'pt',
  'nl',
  'dk',
  'se',
  'no',
  'fi',
  'is',
  'pl',
  'cz',
  'sk',
  'hu',
  'ro',
  'bg',
  'gr',
  'hr',
  'si',
  'rs',
  'ba',
  'mk',
  'al',
  'me',
  'ee',
  'lv',
  'lt',
  'ua',
  'by',
  'md',
  'ru',
  'tr',
  'cy',
  'mt',
  'us',
  'mx',
  'br',
  'ar',
  'cl',
  'co',
  'pe',
  've',
  'uy',
  'py',
  'bo',
  'ec',
  'cr',
  'pa',
  'do',
  'cu',
  'ht',
  'jm',
  'tt',
  'bs',
  'bb',
  'gy',
  'sr',
  'cn',
  'jp',
  'kr',
  'in',
  'pk',
  'bd',
  'lk',
  'np',
  'th',
  'vn',
  'ph',
  'id',
  'my',
  'sg',
  'hk',
  'tw',
  'mo',
  'mn',
  'kz',
  'uz',
  'az',
  'ge',
  'am',
  'il',
  'ps',
  'jo',
  'lb',
  'sy',
  'iq',
  'ir',
  'sa',
  'ae',
  'qa',
  'bh',
  'kw',
  'om',
  'ye',
  'af',
  'au',
  'nz',
  'fj',
  'pg',
  'sb',
  'vu',
  'ws',
  'to'
])

/** Domaines grand public de référence, pour la détection de fautes de frappe. */
const POPULAR_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.fr',
  'yahoo.co.uk',
  'hotmail.com',
  'hotmail.fr',
  'outlook.com',
  'outlook.fr',
  'live.fr',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
  'gmx.fr',
  'gmx.com',
  'orange.fr',
  'wanadoo.fr',
  'free.fr',
  'sfr.fr',
  'laposte.net',
  'bbox.fr',
  'numericable.fr',
  'neuf.fr',
  'club-internet.fr',
  'yandex.com'
]

/** Fautes fréquentes que la distance d'édition seule ne rattrape pas. */
const EXPLICIT_TYPOS: Record<string, string> = {
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.comm': 'gmail.com',
  'gmail.fr': 'gmail.com',
  'gmails.com': 'gmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yahoo.co': 'yahoo.com',
  'yaho.fr': 'yahoo.fr',
  'yahou.fr': 'yahoo.fr',
  'outlook.co': 'outlook.com',
  'oulook.com': 'outlook.com',
  'orange.f': 'orange.fr',
  'orang.fr': 'orange.fr',
  'wanadou.fr': 'wanadoo.fr'
}

/** Adresses de fonction : utiles à repérer, elles ne désignent pas une personne. */
const ROLE_LOCAL_PARTS = new Set([
  'info',
  'infos',
  'contact',
  'contacts',
  'noreply',
  'no-reply',
  'donotreply',
  'admin',
  'administrator',
  'support',
  'help',
  'sales',
  'commercial',
  'hello',
  'bonjour',
  'accueil',
  'secretariat',
  'secretaire',
  'direction',
  'service',
  'services',
  'webmaster',
  'postmaster',
  'hostmaster',
  'abuse',
  'office',
  'bureau',
  'team',
  'equipe',
  'marketing',
  'communication',
  'presse',
  'press',
  'media',
  'newsletter',
  'recrutement',
  'jobs',
  'emploi',
  'rh',
  'hr',
  'compta',
  'comptabilite',
  'facturation',
  'billing',
  'finance',
  'achats',
  'devis',
  'reservation',
  'reservations',
  'inscription',
  'inscriptions'
])

export function domainOf(email: string): string {
  const at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).toLowerCase()
}

export function localPartOf(email: string): string {
  const at = email.lastIndexOf('@')
  return at === -1 ? email : email.slice(0, at)
}

/** Distance de Damerau-Levenshtein bornée : les transpositions comptent pour 1. */
export function editDistance(a: string, b: string, limit = 2): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array<number>(b.length + 1).fill(0)
    row[0] = i
    return row
  })
  for (let j = 0; j <= b.length; j++) rows[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, rows[i - 2][j - 2] + 1)
      }
      rows[i][j] = value
    }
  }
  return rows[a.length][b.length]
}

export function isSyntaxValid(email: string): boolean {
  const at = email.lastIndexOf('@')
  if (at <= 0 || at === email.length - 1) return false
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (local.length > 64 || email.length > 254) return false
  if (!LOCAL.test(local)) return false
  const labels = domain.split('.')
  if (labels.length < 2) return false
  if (
    !labels.every((label) => label.length > 0 && label.length <= 63 && DOMAIN_LABEL.test(label))
  ) {
    return false
  }
  const tld = labels[labels.length - 1]
  return /^[A-Za-z]{2,}$/.test(tld)
}

export function tldOf(domain: string): string {
  const labels = domain.split('.')
  return labels[labels.length - 1] ?? ''
}

/** Domaine grand public probablement mal orthographié, ou `null`. */
export function suggestDomain(domain: string): string | null {
  const normalized = domain.toLowerCase()
  if (POPULAR_DOMAINS.includes(normalized)) return null
  const explicit = EXPLICIT_TYPOS[normalized]
  if (explicit) return explicit
  for (const candidate of POPULAR_DOMAINS) {
    // Distance 1 seulement : au-delà, le risque de fausse correction dépasse le gain.
    if (editDistance(normalized, candidate, 1) === 1) return candidate
  }
  return null
}

export function isRoleAddress(email: string): boolean {
  const local = localPartOf(email).toLowerCase().split('+')[0]
  return ROLE_LOCAL_PARTS.has(local)
}

/** Diagnostic complet d'une adresse : problèmes trouvés et état résultant. */
export function inspectEmail(email: string): { status: ContactStatus; issues: Issue[] } {
  const issues: Issue[] = []
  if (!isSyntaxValid(email)) {
    return { status: 'invalid', issues: [{ type: 'syntax' }] }
  }
  const domain = domainOf(email)
  const suggestion = suggestDomain(domain)
  if (suggestion) issues.push({ type: 'domain-typo', suggestion })
  if (!KNOWN_TLDS.has(tldOf(domain))) issues.push({ type: 'tld-unknown' })
  if (isRoleAddress(email)) issues.push({ type: 'role' })

  const doubtful = issues.some((issue) => issue.type !== 'role')
  return { status: doubtful ? 'doubtful' : 'valid', issues }
}

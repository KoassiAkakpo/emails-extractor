import type { Contact } from '../../../shared/types'

/** Déplie les lignes vCard repliées (continuation préfixée d'une espace). */
function unfold(text: string): string[] {
  const lines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    if (/^[ \t]/.test(raw) && lines.length > 0) lines[lines.length - 1] += raw.slice(1)
    else lines.push(raw)
  }
  return lines
}

const valueOf = (line: string): string => line.slice(line.indexOf(':') + 1).trim()

/** Relit un fichier vCard, y compris ceux exportés par cette application. */
export function parseVcf(text: string): Contact[] {
  const contacts: Contact[] = []
  let fullName = ''
  let structured = ''
  let emails: string[] = []

  const flush = () => {
    let name = fullName
    if (!name && structured) {
      const [last = '', first = ''] = structured.split(';')
      name = [first, last].filter(Boolean).join(' ').trim()
    }
    for (const email of emails) contacts.push({ name, email })
    fullName = ''
    structured = ''
    emails = []
  }

  for (const line of unfold(text)) {
    const upper = line.toUpperCase()
    if (upper.startsWith('BEGIN:VCARD')) {
      fullName = ''
      structured = ''
      emails = []
    } else if (upper.startsWith('FN')) fullName = valueOf(line)
    else if (upper.startsWith('N:') || upper.startsWith('N;')) structured = valueOf(line)
    else if (upper.startsWith('EMAIL')) {
      const value = valueOf(line)
      if (value) emails.push(value)
    } else if (upper.startsWith('END:VCARD')) flush()
  }
  // Fichier tronqué sans END:VCARD : on ne perd pas la dernière fiche.
  if (emails.length > 0) flush()

  return contacts
}

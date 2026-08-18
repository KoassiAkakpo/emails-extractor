import { describe, expect, it } from 'vitest'
import { parseCsv, detectDelimiter, parseDelimited } from '../src/renderer/core/parsers/csv'
import { parseEml } from '../src/renderer/core/parsers/eml'
import { parseHtml } from '../src/renderer/core/parsers/html'
import { extractStrings, parseMsg } from '../src/renderer/core/parsers/msg'
import { parseVcf } from '../src/renderer/core/parsers/vcf'
import { decodeEncodedWords, decodeQuotedPrintable } from '../src/renderer/core/parsers/mime'
import { extensionOf, isSupported, parseFile } from '../src/renderer/core/parsers'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

describe('decodeEncodedWords', () => {
  it('décode le base64 UTF-8', () => {
    expect(decodeEncodedWords('=?UTF-8?B?Sm9lbCBEdXBvbnQ=?=')).toBe('Joel Dupont')
  })

  it('décode le quoted-printable ISO-8859-1', () => {
    expect(decodeEncodedWords('=?ISO-8859-1?Q?Jo=EBl_Dupont?=')).toBe('Joël Dupont')
  })

  it('laisse intact un encoded-word malformé', () => {
    expect(decodeEncodedWords('=?UTF-8?B?!!!?=')).toContain('=?UTF-8?B?')
  })

  it('ne touche pas au texte ordinaire', () => {
    expect(decodeEncodedWords('Alice Martin')).toBe('Alice Martin')
  })
})

describe('decodeQuotedPrintable', () => {
  it('recolle les lignes coupées et décode les octets', () => {
    expect(decodeQuotedPrintable('Contactez Jo=\r\nel: jo=40x.fr')).toBe('Contactez Joel: jo@x.fr')
  })
})

describe('parseEml', () => {
  const eml = [
    'Received: from mx.example.com (mx.example.com [10.0.0.1])',
    'Message-ID: <CAF9x8y2QmZ@mail.gmail.com>',
    'From: =?UTF-8?Q?Jo=C3=ABl_Dupont?= <joel@example.org>',
    'To: Alice Martin <alice@example.org>,',
    ' Bob Diallo <bob@example.net>',
    'Cc: carol@example.fr',
    'Subject: Liste de diffusion',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    'Merci de joindre aussi dave@example.net.'
  ].join('\r\n')

  const contacts = parseEml(eml)

  it('décode les noms encodés', () => {
    expect(contacts[0]).toEqual({ name: 'Joël Dupont', email: 'joel@example.org' })
  })

  it('déplie les en-têtes sur plusieurs lignes', () => {
    expect(contacts.map((c) => c.email)).toContain('bob@example.net')
    expect(contacts.find((c) => c.email === 'bob@example.net')?.name).toBe('Bob Diallo')
  })

  it('lit aussi le corps du message', () => {
    expect(contacts.map((c) => c.email)).toContain('dave@example.net')
  })

  it('ignore Message-ID et Received', () => {
    const emails = contacts.map((c) => c.email)
    expect(emails).not.toContain('CAF9x8y2QmZ@mail.gmail.com')
    expect(emails.some((email) => email.includes('mx.example.com'))).toBe(false)
  })
})

describe('parseHtml', () => {
  it('apparie le texte du lien et l’adresse mailto', () => {
    const html = '<p>Écrire à <a href="mailto:alice@example.org">Alice Martin</a></p>'
    expect(parseHtml(html)[0]).toEqual({ name: 'Alice Martin', email: 'alice@example.org' })
  })

  it('ignore le contenu des balises script et style', () => {
    const html =
      '<style>a{color:red}</style><script>var x="hacker@evil.com"</script><p>bob@x.fr</p>'
    expect(parseHtml(html).map((c) => c.email)).toEqual(['bob@x.fr'])
  })

  it('aligne la table d’entités Latin-1 sur toute sa plage', () => {
    // Garde-fou : une entité mal placée décalerait toute la table.
    const cases: Array<[string, string]> = [
      ['&iexcl;', '¡'],
      ['&Ccedil;', 'Ç'],
      ['&eacute;', 'é'],
      ['&euml;', 'ë'],
      ['&yuml;', 'ÿ']
    ]
    for (const [entity, expected] of cases) {
      expect(parseHtml(`<p>${entity} <a href="mailto:a@x.fr">${entity}</a></p>`)[0].name).toBe(
        expected
      )
    }
  })

  it('décode les entités', () => {
    const html = '<p>Jo&euml;l &lt;joel@x.fr&gt;</p>'
    expect(parseHtml(html)[0]).toEqual({ name: 'Joël', email: 'joel@x.fr' })
  })
})

describe('parseCsv', () => {
  it('détecte le séparateur', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\tc')).toBe('\t')
    expect(detectDelimiter('a,b,c')).toBe(',')
  })

  it('respecte les guillemets et les séparateurs échappés', () => {
    expect(parseDelimited('"Martin, Jean";j@x.fr\n', ';')).toEqual([['Martin, Jean', 'j@x.fr']])
  })

  it('utilise la ligne d’en-tête quand elle existe', () => {
    const csv = 'Prénom;Nom;Email\nAlice;Martin;alice@example.org\nBob;Diallo;bob@x.fr'
    expect(parseCsv(csv)).toEqual([
      { name: 'Alice Martin', email: 'alice@example.org' },
      { name: 'Bob Diallo', email: 'bob@x.fr' }
    ])
  })

  it('relit un export de cette application', () => {
    const csv = '"Nom complet","Email"\n"Alice Martin","alice@example.org"'
    expect(parseCsv(csv)).toEqual([{ name: 'Alice Martin', email: 'alice@example.org' }])
  })

  it('se rabat sur une heuristique sans en-tête', () => {
    const csv = 'Alice Martin,alice@example.org\nBob Diallo,bob@x.fr'
    expect(parseCsv(csv)).toEqual([
      { name: 'Alice Martin', email: 'alice@example.org' },
      { name: 'Bob Diallo', email: 'bob@x.fr' }
    ])
  })

  it('gère une colonne unique au format « Nom <email> »', () => {
    expect(parseCsv('Alice Martin <alice@example.org>')).toEqual([
      { name: 'Alice Martin', email: 'alice@example.org' }
    ])
  })
})

describe('parseVcf', () => {
  it('lit FN et EMAIL', () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Alice Martin',
      'N:Martin;Alice;;;',
      'EMAIL;TYPE=INTERNET,PREF:alice@example.org',
      'END:VCARD'
    ].join('\r\n')
    expect(parseVcf(vcf)).toEqual([{ name: 'Alice Martin', email: 'alice@example.org' }])
  })

  it('reconstruit le nom depuis N quand FN manque', () => {
    const vcf = 'BEGIN:VCARD\r\nN:Diallo;Bob;;;\r\nEMAIL:bob@x.fr\r\nEND:VCARD'
    expect(parseVcf(vcf)).toEqual([{ name: 'Bob Diallo', email: 'bob@x.fr' }])
  })

  it('déplie les lignes repliées', () => {
    // RFC 6350 : le dépliage retire le CRLF ET l'espace de continuation, donc
    // le point de repli peut tomber au milieu d'un mot.
    const vcf = 'BEGIN:VCARD\r\nFN:Alice Mar\r\n tin\r\nEMAIL:alice@example.org\r\nEND:VCARD'
    expect(parseVcf(vcf)[0].name).toBe('Alice Martin')
  })

  it('récupère la dernière fiche même sans END:VCARD', () => {
    expect(parseVcf('BEGIN:VCARD\r\nFN:Alice\r\nEMAIL:alice@example.org')).toHaveLength(1)
  })

  it('gère plusieurs adresses dans une fiche', () => {
    const vcf = 'BEGIN:VCARD\r\nFN:Alice\r\nEMAIL:a@x.fr\r\nEMAIL;TYPE=WORK:b@x.fr\r\nEND:VCARD'
    expect(parseVcf(vcf).map((c) => c.email)).toEqual(['a@x.fr', 'b@x.fr'])
  })
})

describe('parseMsg', () => {
  /** Fabrique un pseudo-.msg : propriétés UTF-16LE entourées d'octets binaires. */
  const fakeMsg = (values: string[]): Uint8Array => {
    const parts: number[] = [0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]
    for (const value of values) {
      for (const char of value) {
        parts.push(char.charCodeAt(0), 0)
      }
      parts.push(0x00, 0x01, 0x00, 0x00)
    }
    return new Uint8Array(parts)
  }

  it('relève les chaînes UTF-16LE', () => {
    const runs = extractStrings(fakeMsg(['alice@example.org']))
    expect(runs.some((run) => run.includes('alice@example.org'))).toBe(true)
  })

  it('extrait les adresses d’un .msg', () => {
    const contacts = parseMsg(fakeMsg(['alice@example.org', 'bob@example.net']))
    expect(contacts.map((c) => c.email)).toEqual(['alice@example.org', 'bob@example.net'])
  })

  it('ignore les adresses internes Exchange', () => {
    const contacts = parseMsg(fakeMsg(['/O=EXCHANGE/CN=RECIPIENTS/CN=alice@example.org']))
    expect(contacts).toEqual([])
  })
})

describe('parseFile', () => {
  it('étiquette les contacts avec leur fichier d’origine', () => {
    const result = parseFile({ name: 'liste.txt', bytes: utf8('Alice <alice@example.org>') })
    expect(result.contacts).toEqual([
      { name: 'Alice', email: 'alice@example.org', source: 'liste.txt' }
    ])
  })

  it('refuse explicitement un format non pris en charge', () => {
    const result = parseFile({ name: 'contacts.pdf', bytes: utf8('alice@example.org') })
    expect(result.contacts).toEqual([])
    expect(result.warning).toContain('.pdf')
  })

  it('avertit quand un fichier reconnu ne contient aucune adresse', () => {
    const result = parseFile({ name: 'vide.txt', bytes: utf8('aucun contact ici') })
    expect(result.warning).toContain('aucune adresse')
  })

  it('mentionne le chiffrement pour un .msg illisible', () => {
    expect(parseFile({ name: 'x.msg', bytes: new Uint8Array([1, 2, 3]) }).warning).toContain(
      'chiffrés'
    )
  })

  it('décode le windows-1252 sans casser l’UTF-8', () => {
    const latin1 = new Uint8Array([
      0x4a, 0x6f, 0xeb, 0x6c, 0x20, 0x3c, 0x6a, 0x40, 0x78, 0x2e, 0x66, 0x72, 0x3e
    ])
    expect(parseFile({ name: 'a.txt', bytes: latin1 }).contacts[0].name).toBe('Joël')
    expect(parseFile({ name: 'b.txt', bytes: utf8('Joël <j@x.fr>') }).contacts[0].name).toBe('Joël')
  })

  it('reconnaît les extensions', () => {
    expect(extensionOf('Liste.Finale.CSV')).toBe('csv')
    expect(isSupported('a.eml')).toBe(true)
    expect(isSupported('a.exe')).toBe(false)
  })
})

# CLAUDE.md

Guide de travail pour Claude Code sur ce dépôt. À lire avant toute modification.

## 1. Le projet en une phrase

**Emails Extractor** est une application de bureau (macOS + Windows) qui extrait des
couples `nom / email` depuis du texte collé ou des fichiers déposés, puis les exporte
en CSV / XLSX / vCard. Elle fonctionne **100 % hors ligne** : aucune donnée ne quitte
la machine.

Le point de départ historique est `email-extractor.html` (page unique autonome,
conservée à la racine comme référence de design et de logique d'extraction). Toute la
logique de `<script>` de ce fichier est migrée dans `src/renderer/core/`, et son `<style>`
est repris quasi tel quel dans `src/renderer/styles/`.

## 2. Stack retenue (décisions actées — ne pas réouvrir sans demander)

| Domaine     | Choix                                       | Pourquoi                                                   |
| ----------- | ------------------------------------------- | ---------------------------------------------------------- |
| Runtime     | **Electron** (dernière stable)              | Besoin de fichiers natifs, menus, presse-papiers           |
| Build       | **electron-vite** + **TypeScript**          | HMR renderer, rebuild main/preload, config minimale        |
| UI          | **Vanilla HTML/CSS/TS**, aucun framework    | L'app est petite ; le design tokens CSS existant est bon   |
| Packaging   | **electron-builder**                        | DMG (arm64 + x64) et NSIS (x64) depuis une seule config    |
| Signature   | **Non signée en v1**, documentée pour la v2 | Nécessite un compte Apple Developer + cert Windows         |
| Tests       | **Vitest** (logique pure)                   | L'extraction est du texte → objets, testable sans Electron |
| Lint/format | ESLint + Prettier                           | Cohérence, zéro débat de style                             |

**Dépendances runtime : aucune.** L'application ne dépend que d'Electron. Le `.xlsx` est
écrit à la main (`core/xlsx.ts` + `core/zip.ts`) au lieu d'embarquer exceljs et ses 23 Mo
de dépendances transitives ; exceljs reste en `devDependencies` pour **relire** les
classeurs produits dans les tests, ce qui vérifie la sortie avec un vrai lecteur sans rien
livrer de plus.

**Interdits sans validation explicite de l'utilisateur :**

- ajouter React / Vue / Svelte / Tailwind ou tout framework UI ;
- ajouter une dépendance runtime lourde (une lib d'export XLSX est la seule prévue) ;
- introduire un appel réseau, de la télémétrie ou un crash reporter ;
- activer l'auto-update (impossible proprement sur macOS sans notarisation).

## 3. Arborescence

```
.
├── .github/workflows/release.yml # CI : vérifie, construit et signe sur tag
├── CLAUDE.md / FEATURE.md / README.md
├── email-extractor.html          # prototype d'origine, référence — ne pas supprimer
├── electron.vite.config.ts / electron-builder.yml / vitest.config.mts
├── tsconfig.json                 # projets : node (main+preload), web (renderer), test
├── build/                        # ressources electron-builder (entitlements, icônes à venir)
├── src/
│   ├── main/                     # I/O disque, dialogues, menus — jamais de logique métier
│   │   ├── index.ts              # fenêtre, cycle de vie, durcissement
│   │   ├── menu.ts               # menus natifs macOS / Windows
│   │   ├── about.ts              # panneau « À propos » et nom affiché
│   │   ├── ipc.ts                # handlers `files:open` et `export:save`
│   │   ├── files.ts              # dialogues ouvrir/enregistrer, lecture des octets
│   │   ├── write-file.ts         # écriture disque (sans Electron, donc testable)
│   │   └── store.ts              # préférences, historique, session (JSON, sans Electron)
│   ├── preload/index.ts          # contextBridge : la SEULE surface exposée
│   ├── shared/
│   │   ├── types.ts              # modèle commun aux trois process
│   │   ├── file-conventions.ts   # BOM UTF-8 et fins de ligne (pur)
│   │   ├── preferences.ts        # défauts, validation, ajustement de fenêtre (pur)
│   │   └── history.ts            # entrées d'historique, bornage, relecture (pur)
│   └── renderer/
│       ├── index.html            # marqueur `<!--%CSP%-->` remplacé au build
│       ├── styles/               # tokens.css + app.css
│       ├── main.ts               # câblage DOM et actions
│       ├── state.ts              # magasin : liste de travail, filtres, tri, sélection
│       ├── import.ts             # lecture des fichiers déposés, progression
│       ├── export.ts             # sérialisation puis appel du process principal
│       ├── preferences.ts        # cache local des préférences
│       ├── session.ts            # sauvegarde différée du travail en cours
│       ├── ui/
│       │   ├── table.ts          # tableau virtualisé, construit en DOM
│       │   ├── history.ts        # liste de l'historique
│       │   ├── toast.ts
│       │   └── html.ts           # échappement, pour les rares rendus par chaîne
│       └── core/                 # LOGIQUE PURE : ni DOM, ni Electron, ni fs
│           ├── extract.ts        # regex et extraction des paires nom/email
│           ├── clean.ts          # nettoyage des libellés
│           ├── dedupe.ts         # doublons exacts
│           ├── near-dupes.ts     # alias, même partie locale, même nom
│           ├── validate.ts       # syntaxe, TLD, fautes de frappe, adresses de fonction
│           ├── names.ts          # prénom/nom, casse, déduction depuis l'adresse
│           ├── annotate.ts       # enrichissement + identifiants de session
│           ├── serialize.ts      # CSV / TSV / vCard / liste d'adresses
│           ├── xlsx.ts           # classeur .xlsx, sans dépendance
│           ├── zip.ts            # archive ZIP minimale (support du .xlsx)
│           ├── decode.ts         # octets → texte (UTF-8, repli windows-1252)
│           ├── example.ts        # généré depuis le prototype — ne pas éditer
│           └── parsers/          # .eml, .msg, .html, .csv, .vcf, MIME
├── scripts/make-icon.mjs         # génère build/icon.png (Electron rastérise un SVG)
├── tests/                        # Vitest ; 15 fichiers, 200 tests
└── release/                      # sortie electron-builder (git-ignoré)
```

## 4. Commandes

```bash
npm install
npm run dev            # electron-vite dev — HMR renderer, reload main
npm run typecheck      # tsc --noEmit sur main/preload/renderer
npm run lint           # eslint + prettier --check
npm test               # vitest run
npm test -- --watch    # pendant le dev de la logique d'extraction
npm run build          # transpile → out/
npm run dist:mac       # DMG arm64 + x64  → release/
npm run dist:win       # NSIS + portable x64 → release/
npm run dist           # les deux (Windows depuis macOS = non signé, cross-build limité)
```

Avant de déclarer une tâche terminée : `npm run typecheck && npm run lint && npm test`.
Si un test échoue, le dire avec la sortie brute — ne jamais masquer un échec.

## 5. Règles d'architecture

### 5.1 Séparation stricte des trois process

- **`src/renderer/core/`** ne doit importer ni `electron`, ni `fs`, ni `path`, ni toucher au
  DOM. C'est du TypeScript pur, entrée `string`, sortie objets. C'est là que vivent les
  tests. Cette règle est la plus importante du dépôt.
- **`src/main/`** est le seul à faire des I/O disque et à ouvrir des dialogues. Il lit les
  octets et les transmet ; il n'analyse rien. L'analyse des `.eml`/`.msg`/`.csv`/`.html`/`.vcf`
  vit dans `renderer/core/parsers/` sous forme de fonctions pures (`Uint8Array` → contacts),
  donc entièrement testable. Un fichier déposé n'emprunte même pas le process principal :
  le renderer lit les octets via l'API `File`.
- **`src/renderer/`** ne fait jamais d'I/O directement : il appelle `window.api.*`.

### 5.2 Sécurité Electron — non négociable

```ts
webPreferences: {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  preload: join(__dirname, '../preload/index.js'),
}
```

- Jamais `nodeIntegration: true`, jamais `contextIsolation: false`, jamais `remote`.
- Le preload expose une API **nominative et étroite** via `contextBridge.exposeInMainWorld`
  (`window.api.exportCsv(...)`), jamais `ipcRenderer` brut ni une passerelle générique
  `invoke(channel, ...)`.
- CSP stricte dans `index.html` : `default-src 'self'`, pas de `unsafe-inline` en prod,
  pas de CDN. Toutes les polices/assets sont locaux ou des polices système.
- `shell.openExternal` : uniquement sur des URL `https:` validées ; bloquer
  `window.open` et la navigation sortante via `setWindowOpenHandler` et
  `will-navigate`.
- Le rendu du tableau échappe systématiquement le HTML (le prototype a déjà `escapeHtml`,
  le conserver) — les données viennent d'emails, donc d'entrées hostiles potentielles.

### 5.3 Données et vie privée

- Aucune requête réseau. Pas de validation MX/SMTP en ligne : la validation de domaine
  reste **hors ligne et heuristique** (TLD plausible, typos courantes type `gmial.com`).
- Les préférences, l'historique et la session vont dans `app.getPath('userData')`, jamais à
  côté du binaire. `PersistentStore` reçoit son chemin en paramètre plutôt que d'appeler
  `app.getPath` lui-même : c'est ce qui le rend testable sans Electron.
- **Tout ce qui est relu depuis le disque est validé champ par champ** (`mergePreferences`,
  `readHistory`). Un fichier corrompu, tronqué ou écrit par une version ultérieure ne doit
  jamais empêcher l'application de démarrer.
- L'historique et la session contiennent des adresses email : toute nouvelle donnée
  persistée doit pouvoir être effacée depuis l'interface (« Vider l'historique », case
  « Restaurer le travail en cours »).
- Ne jamais journaliser d'adresses email en clair dans la console de production.
- **Aucune donnée personnelle réelle dans le dépôt.** Exemples, fixtures et tests
  n'utilisent que des noms inventés et des domaines réservés (`example.org`, `example.com`,
  `example.net`). Ni adresse réelle, ni domaine d'organisation identifiable : le dépôt est
  destiné à être public.

## 6. Spécificités plateformes

| Sujet              | macOS                                                       | Windows                                      |
| ------------------ | ----------------------------------------------------------- | -------------------------------------------- |
| Fermeture fenêtre  | l'app reste vivante (`window-all-closed` ne quitte pas)     | quitter l'app                                |
| Menu               | menu applicatif complet (rôle `appMenu`, Services, Fenêtre) | menu Fichier/Édition/Aide, `Alt` accessible  |
| Raccourcis         | `Cmd+E` extraire, `Cmd+S` exporter, `Cmd+,` préférences     | `Ctrl+…`, préférences dans le menu Fichier   |
| Barre de titre     | `titleBarStyle: 'hiddenInset'` acceptable                   | barre système standard                       |
| Sauts de ligne CSV | `\n`                                                        | `\r\n` (utiliser `os.EOL` à l'écriture)      |
| Encodage CSV       | UTF-8                                                       | **UTF-8 avec BOM** obligatoire pour Excel FR |
| Chemins            | toujours `path.join`, jamais de `/` codé en dur             | idem                                         |
| Icône              | `build/icon.icns`                                           | `build/icon.ico` (256 px inclus)             |

Écrire le code multiplateforme par défaut : `process.platform === 'darwin'` uniquement
pour les différences réelles listées ci-dessus.

## 7. Conventions de code

- TypeScript `strict: true`. Pas de `any` : préférer `unknown` + affinage.
- Un type partagé unique pour le modèle métier, dans `src/shared/types.ts` :
  `type Contact = { name: string; email: string; source?: string; valid?: boolean }`.
  Main, preload et renderer importent ce même type.
- Nommage : fichiers en `kebab-case`, types en `PascalCase`, fonctions en `camelCase`.
- Les regex d'extraction restent regroupées et **commentées** dans `extract.ts` ; toute
  modification d'une regex exige un test qui couvre le cas ajouté.
- Fonctions pures pour tout ce qui transforme du texte ; effets de bord isolés en bord de
  module.
- Commentaires en français, comme la langue de l'UI. Densité faible : commenter le
  _pourquoi_, pas le _quoi_.
- UI : tous les libellés visibles sont en français ; centraliser les chaînes dans
  `src/renderer/ui/strings.ts` pour préparer une éventuelle i18n (non prioritaire).

## 8. Tests

- Vitest sur la logique pure : `renderer/core/`, `renderer/state.ts`, `shared/` et
  `main/write-file.ts` (qui n'importe pas Electron). Pas de test E2E Electron automatisé ;
  la vérification de l'application assemblée passe par CDP (§11).
- Suites en place : `extract`, `clean`, `dedupe`, `names`, `validate`, `near-dupes`,
  `parsers`, `serialize`, `export`, `xlsx`, `write-file`, `state`, `preferences`,
  `history`, `store`.
- `tests/state.test.ts` porte aussi le critère de performance du §3.4 de FEATURE.md
  (10 000 contacts filtrés et triés) ; mesuré à ~2 ms, plafond du test à 100 ms.
- Cas obligatoires à couvrir dans `tests/extract.test.ts` :
  - `Nom <email>` simple, multiple, avec virgules finales ;
  - en-têtes `From:` / `To:` / `Cc:` / `De:` / `À:` ;
  - noms parasités par `[ORG]`, `(service)`, guillemets ;
  - emails nus sans nom, emails collés à de la ponctuation ;
  - nom identique à l'email → nom vide ;
  - doublons avec casse différente, fusion du nom quand une occurrence l'a ;
  - faux positifs à ne pas capturer (versions `1.2@3`, chemins, `@mention`).
- L'exemple fictif (`EXAMPLE`, 70 contacts distincts) sert de fixture de non-régression :
  nombre de contacts, unicité des adresses, noms conservés et cas limites sont assertés.

## 9. Processus de travail attendu

1. `FEATURE.md` définit le périmètre. Une demande hors de ce fichier → le signaler et
   demander avant d'implémenter.
2. Travailler par lot cohérent : logique pure + tests d'abord, puis IPC, puis UI.
3. Ne pas refactorer le CSS du prototype « pour faire propre » : il est validé, on le
   déplace et on l'étend.
4. Le dépôt est un repo git, sur la branche `main`. Ne jamais commiter ni pousser sans
   demande explicite de l'utilisateur ; les messages de commit sont en français, à
   l'impératif, avec un corps qui explique le _pourquoi_ quand ce n'est pas évident.
   `node_modules/`, `out/`, `release/` et les `*.tsbuildinfo` sont ignorés : ne jamais les
   ajouter à l'index.
5. Pas de dépendance ajoutée sans le dire, avec justification en une ligne.

## 10. Pièges du build (constatés, ne pas les réintroduire)

- **`electron` doit rester externe au bundle.** Il est en `devDependencies`, donc
  `externalizeDepsPlugin()` ne le couvre pas : `electron.vite.config.ts` déclare
  explicitement `external: ['electron']` pour main et preload. Sans cela, c'est le wrapper
  npm du paquet (celui qui télécharge le binaire) qui est inliné, et `app` vaut `undefined`
  au démarrage.
- **Le preload doit être en CommonJS.** Un preload sandboxé (`sandbox: true`) ne peut pas
  être un module ESM. La config force donc `format: 'cjs'` et `entryFileNames: '[name].js'`
  pour main et preload — sinon electron-vite produit du `.mjs`.
- **Pas d'attribut `style="…"` dans le HTML ni dans les chaînes de rendu.** La CSP de
  production n'autorise pas `'unsafe-inline'` sur `style-src`, ce qui bloque aussi les
  styles inline. Utiliser des classes (`.is-hidden`, `.tight`, `.static`).
- **La CSP est injectée au build** par le plugin `inject-csp` (marqueur `<!--%CSP%-->` dans
  `index.html`) : version tolérante en dev (Vite injecte ses styles par JS et ouvre un
  WebSocket HMR), version stricte en production.
- **L'exemple de démonstration est FICTIF, et doit le rester.** `src/renderer/core/example.ts`
  et le bloc `EXAMPLE` de `email-extractor.html` portent le même jeu inventé, sur des domaines
  `example.org` / `example.com` / `example.net` réservés par la RFC 2606. Le prototype
  contenait initialement une vraie liste de diffusion ; elle a été retirée avant toute
  publication. Si l'exemple doit changer, garder les deux fichiers synchronisés et n'y
  introduire aucune donnée réelle.
- **Un `artifactName` global ne suffit pas pour Windows.** Les cibles `nsis` et `portable`
  produisent toutes deux un `.exe` : sans `artifactName` propre à chaque cible, la seconde
  écrase silencieusement la première (le build se termine en succès, avec un seul fichier).
  `electron-builder.yml` définit donc `nsis.artifactName` (`…-Setup-x64.exe`) et
  `portable.artifactName` (`…-Portable-x64.exe`).
- **`makensis` peut expirer sur macOS** (« timed out after 4 minutes ») en construction
  croisée, de façon intermittente : relancer `npm run dist:win`. Si l'échec se répète,
  construire sur Windows ou sur un runner CI Windows plutôt que d'augmenter le délai.
- **Le panneau « À propos » de macOS ne prend pas son icône dans le code.** `iconPath` de
  `setAboutPanelOptions` n'est honoré que par Windows et Linux ; macOS lit l'icône du bundle.
  En développement l'app tourne dans `Electron.app`, donc le panneau affiche le logo et le nom
  d'Electron quoi qu'on fasse — c'est normal, et correct dans le build packagé. Seul le
  _contenu_ (nom affiché, version, copyright, crédits) est réglable dans les deux cas, via
  `configureAboutPanel()`.
- **La géométrie de fenêtre n'est enregistrée que sur `resize`, `move` et `close`.** Une
  fenêtre jamais déplacée ne déclenchait rien : `before-quit` relève donc la géométrie de
  toutes les fenêtres avant d'écrire. Un processus tué par signal ne sauvegarde rien, ce
  qui est normal.
- **Trois projets TypeScript, pas deux.** `tsconfig.web.json` type le renderer _sans_
  `@types/node` : c'est ce qui empêche d'utiliser `Buffer` ou `fs` dans du code qui doit
  rester pur. Les tests ont leur propre `tsconfig.test.json` avec les types Node, puisqu'ils
  tournent dans Node. Ne pas ajouter `"types": ["node"]` à la configuration web pour faire
  taire une erreur : c'est le garde-fou qui saute.
- **electron-builder publie de lui-même sur un tag.** Dès qu'il détecte un tag et un jeton
  GitHub dans l'environnement, il crée ou complète une release. La CI passe donc
  `--publish never` : la release est créée explicitement, en brouillon, par la CLI `gh`.
  `npm run dist:mac -- --publish never` place bien le drapeau sur `electron-builder` et non
  sur `npm run build` : npm ajoute les arguments à la fin du script, donc à la dernière
  commande de la chaîne `&&`.
- **`secrets` n'est pas lisible depuis un `if:`** dans GitHub Actions, ni au niveau du job
  ni au niveau de l'étape. Pour brancher sur la présence d'un certificat, passer par une
  variable d'environnement du job (`SIGNE: ${{ secrets.X != '' }}`) puis tester
  `env.SIGNE == 'true'`. Sans secret, la CI construit non signé plutôt que d'échouer :
  un fork n'a accès à aucun secret.
- **Le log de signature Windows ment.** electron-builder écrit `signing with signtool.exe`
  même sans certificat, et produit malgré tout un binaire non signé (table de certificats
  du PE vide). Ne jamais conclure du log : la CI vérifie avec `Get-AuthenticodeSignature`,
  et localement en lisant l’entrée 4 du data directory du PE.
- **Les DMG sortent dans deux dossiers aux noms fixes** : `release/mac` contient le x64 et
  `release/mac-arm64` l'arm64, quelle que soit l'architecture de la machine de build.
  C'est ce que vérifie l'étape `codesign` de la CI.
- **`ELECTRON_RUN_AS_NODE`** : si cette variable est présente dans l'environnement (c'est le
  cas dans certains shells d'agent), le binaire Electron démarre comme un simple Node —
  aucune fenêtre, et `require('electron').app` vaut `undefined`. Lancer alors
  `env -u ELECTRON_RUN_AS_NODE npm run dev`. Ce n'est pas un bug de l'app.

## 11. Vérifier l'app sans la lancer à la main

`npm run dev` reste la vérification normale. Pour un contrôle automatisé du build de
production — notamment que la CSP stricte ne casse ni le CSS ni le JS en `file://` — piloter
le renderer par CDP :

```bash
npm run build
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron . --remote-debugging-port=9333
# puis, depuis Node : fetch http://127.0.0.1:9333/json/list, ouvrir le WebSocket du target
# et appeler Runtime.evaluate pour inspecter le DOM.
```

Points à contrôler après un changement de CSP, de config Vite ou de preload :
`getComputedStyle(document.body).backgroundColor` (le CSS est chargé),
`document.querySelector('#resultArea .empty-state')` (le bundle s'exécute),
`typeof window.api.onMenuAction` (le pont preload est en place),
`typeof window.require` (doit rester `undefined` : aucune fuite de Node).

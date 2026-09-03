# CLAUDE.md

Guide de travail pour Claude Code sur ce dépôt. À lire avant toute modification.

## 1. Le projet en une phrase

**Emails Extractor** est une **application web** qui extrait des couples `nom / email`
depuis du texte collé ou des fichiers déposés, puis les exporte en CSV / XLSX / vCard.
Elle fonctionne **100 % dans le navigateur** : pas de serveur, pas de requête réseau,
aucune donnée ne quitte l'appareil.

Le point de départ historique est `email-extractor.html` (page unique autonome,
conservée à la racine comme référence de design et de logique d'extraction). Toute la
logique de `<script>` de ce fichier vit dans `src/core/`, et son `<style>` est repris
quasi tel quel dans `src/styles/`.

> **Note d'historique.** Le projet a d'abord été porté en application de bureau Electron
> (macOS + Windows), puis ramené au web sur demande de l'utilisateur. Toute la logique
> métier a survécu au retour : elle était déjà pure et sans dépendance à Electron, ce qui
> est exactement ce que la §5.1 protège. Les seuls éléments perdus sont ceux qui n'ont
> pas de sens dans un navigateur, listés en §6.

## 2. Stack retenue (décisions actées — ne pas réouvrir sans demander)

| Domaine     | Choix                                    | Pourquoi                                                      |
| ----------- | ---------------------------------------- | ------------------------------------------------------------- |
| Cible       | **Application web statique**             | Rien à installer, une URL suffit                              |
| Build       | **Vite** + **TypeScript**                | HMR, config minimale, sortie statique portable                |
| UI          | **Vanilla HTML/CSS/TS**, aucun framework | L'app est petite ; le design tokens CSS existant est bon      |
| Hors ligne  | **Service worker écrit à la main**       | Cache complet sans dépendance ; l'app démarre sans réseau     |
| Persistance | **localStorage + IndexedDB**             | Préférences minuscules d'un côté, historique lourd de l'autre |
| Déploiement | **GitHub Pages** via Actions             | `base: './'`, donc portable partout ailleurs aussi            |
| Tests       | **Vitest** (logique pure)                | L'extraction est du texte → objets, testable sans navigateur  |
| Lint/format | ESLint + Prettier                        | Cohérence, zéro débat de style                                |

**Dépendances runtime : aucune.** L'application n'embarque rien. Le `.xlsx` est écrit à la
main (`core/xlsx.ts` + `core/zip.ts`) au lieu d'embarquer exceljs et ses 23 Mo de
dépendances transitives ; exceljs reste en `devDependencies` pour **relire** les classeurs
produits dans les tests, ce qui vérifie la sortie avec un vrai lecteur sans rien livrer de
plus.

**Interdits sans validation explicite de l'utilisateur :**

- ajouter React / Vue / Svelte / Tailwind ou tout framework UI ;
- ajouter une dépendance runtime, quelle qu'elle soit ;
- introduire un appel réseau, de la télémétrie ou un crash reporter ;
- introduire un backend, une API, ou un stockage distant.

## 3. Arborescence

```
.
├── .github/workflows/pages.yml   # CI : vérifie, contrôle l'artefact, publie sur Pages
├── CLAUDE.md / FEATURE.md / README.md
├── email-extractor.html          # prototype d'origine, référence — ne pas supprimer
├── index.html                    # racine Vite ; marqueur `<!--%CSP%-->` remplacé au build
├── vite.config.ts                # CSP injectée + génération de dist/sw.js
├── vitest.config.mts
├── tsconfig.json                 # projets : node (outillage), web (src), test
├── public/                        # copié tel quel dans dist/
│   ├── manifest.webmanifest
│   ├── icon.svg                  # source unique de l'identité visuelle
│   └── icon-512.png              # rastérisation, pour le manifeste et iOS
├── src/
│   ├── main.ts                   # câblage DOM et actions
│   ├── state.ts                  # magasin : liste de travail, filtres, tri, sélection
│   ├── import.ts                 # analyse des fichiers, progression
│   ├── export.ts                 # sérialisation puis enregistrement
│   ├── session.ts                # sauvegarde différée du travail en cours
│   ├── local-store.ts            # préférences, historique, session (navigateur)
│   ├── shortcuts.ts              # raccourcis clavier (ex-accélérateurs de menu natif)
│   ├── theme.ts                  # thème clair/sombre/système (ex-nativeTheme)
│   ├── service-worker.js         # gabarit du service worker (marqueurs remplacés au build)
│   ├── env.d.ts                  # `__APP_VERSION__` et le peu qu'on utilise du bundler
│   ├── platform/                 # SEULE couche qui touche aux API du navigateur
│   │   ├── pick-files.ts         # sélecteur de fichiers, lecture des octets
│   │   ├── save-file.ts          # File System Access API, repli téléchargement
│   │   ├── kv.ts                 # IndexedDB, dégradé en mémoire
│   │   └── app-install.ts        # enregistrement du SW, invite d'installation
│   ├── styles/                   # tokens.css + app.css
│   ├── ui/
│   │   ├── table.ts              # tableau virtualisé, construit en DOM
│   │   ├── menu.ts               # menu déroulant (ex-menu natif)
│   │   ├── history.ts            # liste de l'historique
│   │   ├── toast.ts
│   │   └── html.ts               # échappement, pour les rares rendus par chaîne
│   └── core/                     # LOGIQUE PURE : ni DOM, ni API navigateur, ni stockage
│       ├── types.ts              # modèle métier commun
│       ├── preferences.ts        # défauts et validation
│       ├── history.ts            # entrées d'historique, bornage, relecture
│       ├── session.ts            # bornage et relecture de la session
│       ├── file-conventions.ts   # BOM UTF-8, fins de ligne, encodage en octets
│       ├── extract.ts            # regex et extraction des paires nom/email
│       ├── clean.ts              # nettoyage des libellés
│       ├── dedupe.ts             # doublons exacts
│       ├── near-dupes.ts         # alias, même partie locale, même nom
│       ├── validate.ts           # syntaxe, TLD, fautes de frappe, adresses de fonction
│       ├── names.ts              # prénom/nom, casse, déduction depuis l'adresse
│       ├── annotate.ts           # enrichissement + identifiants de session
│       ├── serialize.ts          # CSV / TSV / vCard / liste d'adresses
│       ├── xlsx.ts               # classeur .xlsx, sans dépendance
│       ├── zip.ts                # archive ZIP minimale (support du .xlsx)
│       ├── decode.ts             # octets → texte (UTF-8, repli windows-1252)
│       ├── example.ts            # généré depuis le prototype — ne pas éditer
│       └── parsers/              # .eml, .msg, .html, .csv, .vcf, MIME
├── tests/                        # Vitest ; 16 fichiers, 209 tests
└── dist/                         # sortie de build (git-ignoré)
```

## 4. Commandes

```bash
npm install
npm run dev            # serveur Vite, HMR
npm run typecheck      # tsc --noEmit sur les trois projets
npm run lint           # eslint + prettier --check
npm test               # vitest run
npm test -- --watch    # pendant le dev de la logique d'extraction
npm run build          # → dist/ (bundle + sw.js + assets publics)
npm run preview        # sert dist/ comme en production
```

Avant de déclarer une tâche terminée : `npm run typecheck && npm run lint && npm test`.
Si un test échoue, le dire avec la sortie brute — ne jamais masquer un échec.

## 5. Règles d'architecture

### 5.1 Trois couches, dans cet ordre de dépendance

- **`src/core/`** ne doit toucher ni au DOM, ni à `window`, ni à aucune API du navigateur
  (pas de `localStorage`, pas de `fetch`, pas d'`indexedDB`). C'est du TypeScript pur,
  entrée `string` ou `Uint8Array`, sortie objets. C'est là que vivent les tests. **Cette
  règle est la plus importante du dépôt** : c'est elle qui a permis de passer d'Electron
  au web sans réécrire une ligne de logique métier.
- **`src/platform/`** est le seul endroit qui appelle des API du navigateur pour lire ou
  écrire hors de la page : sélecteur de fichiers, enregistrement, IndexedDB, service
  worker. Chaque module y expose une fonction nominative, et **dégrade proprement** quand
  l'API manque (Firefox sans File System Access, navigation privée sans IndexedDB).
- **`src/` et `src/ui/`** câblent le DOM. Ils passent par `platform/` pour tout accès
  extérieur, jamais directement.

`local-store.ts` illustre la règle : il reçoit son stockage en paramètre au lieu de lire
`window.localStorage` lui-même, et c'est ce qui le rend testable sans navigateur.

### 5.2 Sécurité — non négociable

- CSP stricte, injectée au build par le plugin `inject-csp` (marqueur `<!--%CSP%-->` dans
  `index.html`) : version tolérante en dev (Vite injecte ses styles par JS et ouvre un
  WebSocket HMR), version stricte en production. `connect-src 'self'` est le maximum
  autorisé — il sert au service worker, et n'ouvre aucune sortie vers un tiers.
- **Pas d'attribut `style="…"` dans le HTML ni dans les chaînes de rendu.** La CSP de
  production n'autorise pas `'unsafe-inline'` sur `style-src`, ce qui bloque aussi les
  styles inline. Utiliser des classes (`.is-hidden`, `.is-offscreen`, `.tight`, `.static`).
- Aucun CDN, aucune police distante : tout est local ou système.
- Le rendu du tableau échappe systématiquement le HTML (le prototype a déjà `escapeHtml`,
  le conserver) — les données viennent d'emails, donc d'entrées hostiles potentielles.
- Aucun lien sortant, aucun `target="_blank"` vers un tiers : la page ne parle à personne.

### 5.3 Données et vie privée

- Aucune requête réseau. Pas de validation MX/SMTP en ligne : la validation de domaine
  reste **hors ligne et heuristique** (TLD plausible, typos courantes type `gmial.com`).
- Les préférences vont dans `localStorage` ; l'historique et la session dans IndexedDB.
  Le choix est dicté par la taille : 20 extractions de 5 000 contacts dépassent largement
  le quota de `localStorage`, qui plafonne autour de 5 Mo pour toute l'origine.
- **Tout ce qui est relu depuis le stockage est validé champ par champ**
  (`mergePreferences`, `readHistory`, `readSession`). Une entrée corrompue, tronquée ou
  écrite par une version ultérieure ne doit jamais empêcher l'application de démarrer.
- **Le stockage peut être refusé** (navigation privée, données de site bloquées) : y
  accéder peut jeter. Toute lecture et toute écriture sont donc protégées, et l'application
  reste utilisable sans persistance.
- L'historique et la session contiennent des adresses email : toute nouvelle donnée
  persistée doit pouvoir être effacée depuis l'interface (« Effacer les données de ce
  navigateur », case « Restaurer le travail en cours »).
- Ne jamais journaliser d'adresses email en clair dans la console de production.
- **Aucune donnée personnelle réelle dans le dépôt.** Exemples, fixtures et tests
  n'utilisent que des noms inventés et des domaines réservés (`example.org`, `example.com`,
  `example.net`). Ni adresse réelle, ni domaine d'organisation identifiable : le dépôt est
  destiné à être public.

## 6. Ce que le web ne peut pas rendre (et ce qui le remplace)

| Sujet                          | Version de bureau              | Version web                                                   |
| ------------------------------ | ------------------------------ | ------------------------------------------------------------- |
| Dialogue d'enregistrement      | `dialog.showSaveDialog`        | File System Access API, repli `<a download>`                  |
| Dialogue d'ouverture           | `dialog.showOpenDialog`        | `<input type="file">` jetable                                 |
| Chemin du fichier enregistré   | connu, affiché                 | **jamais connu** : `SaveResult` ne porte plus de `path`       |
| Dernier dossier d'export       | mémorisé                       | **supprimé** : le navigateur s'en charge                      |
| Menus natifs                   | `Menu.buildFromTemplate`       | menu déroulant de la page (`ui/menu.ts`)                      |
| Géométrie de fenêtre mémorisée | `preferences.window`           | **supprimée** : sans objet dans un onglet                     |
| Fin de ligne CSV               | `os.EOL`                       | **toujours CRLF** (RFC 4180 + Excel ; macOS le lit très bien) |
| Panneau « À propos » natif     | `setAboutPanelOptions`         | panneau HTML `#aboutPanel`                                    |
| Dossier de données             | `app.getPath('userData')`      | stockage du navigateur + bouton d'effacement                  |
| Thème système                  | `nativeTheme.themeSource`      | `[data-theme]` + `color-scheme` dans `tokens.css`             |
| Raccourcis exclusifs           | accélérateurs réservés à l'app | `preventDefault` sur `keydown` — voir §10                     |

## 7. Conventions de code

- TypeScript `strict: true`. Pas de `any` : préférer `unknown` + affinage.
- Un type partagé unique pour le modèle métier, dans `src/core/types.ts` :
  `type Contact = { name: string; email: string; source?: string }`.
- Nommage : fichiers en `kebab-case`, types en `PascalCase`, fonctions en `camelCase`.
- Les regex d'extraction restent regroupées et **commentées** dans `extract.ts` ; toute
  modification d'une regex exige un test qui couvre le cas ajouté.
- Fonctions pures pour tout ce qui transforme du texte ; effets de bord isolés en bord de
  module, et dans `platform/` dès qu'ils sortent de la page.
- Commentaires en français, comme la langue de l'UI. Densité faible : commenter le
  _pourquoi_, pas le _quoi_.
- UI : tous les libellés visibles sont en français.
- Les commandes de l'application (menu **et** raccourcis) viennent de la même liste,
  `COMMANDS` dans `core/types.ts` : le menu et le clavier ne peuvent pas diverger.

## 8. Tests

- Vitest sur la logique pure : `core/`, `state.ts`, `local-store.ts` et `export.ts`
  (qui n'importent aucune API de navigateur au chargement). Pas de test E2E automatisé en
  intégration continue ; la vérification de l'application assemblée passe par CDP (§11).
- Suites en place : `extract`, `clean`, `dedupe`, `names`, `validate`, `near-dupes`,
  `parsers`, `serialize`, `export`, `file-conventions`, `xlsx`, `state`, `preferences`,
  `history`, `session`, `store`.
- `tests/store.test.ts` pilote `LocalStore` avec un faux `localStorage` et un `memoryKv()`,
  y compris un stockage **hostile** qui jette à chaque appel : c'est le cas de la navigation
  privée, et il ne doit jamais faire échouer une action de l'utilisateur.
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
2. Travailler par lot cohérent : logique pure + tests d'abord, puis couche `platform/`,
   puis UI.
3. Ne pas refactorer le CSS du prototype « pour faire propre » : il est validé, on le
   déplace et on l'étend.
4. Le dépôt est un repo git, sur la branche `main`. Ne jamais commiter ni pousser sans
   demande explicite de l'utilisateur ; les messages de commit sont en français, à
   l'impératif, avec un corps qui explique le _pourquoi_ quand ce n'est pas évident.
   `node_modules/`, `dist/` et les `*.tsbuildinfo` sont ignorés : ne jamais les ajouter à
   l'index.
5. Pas de dépendance ajoutée sans le dire, avec justification en une ligne.

## 10. Pièges du build et du navigateur (constatés, ne pas les réintroduire)

- **La CSP est injectée au build**, pas écrite dans `index.html`. Un `style-src 'self'`
  strict casse aussi bien les attributs `style=` que les `<style>` inline — d'où la règle
  §5.2. Les propriétés CSSOM (`el.style.x`) échappent à la CSP, mais on ne s'en sert pas
  pour autant : le thème passe par `[data-theme]` et le CSS.
- **`String.replace` avec une chaîne ne remplace que la première occurrence.** Le plugin
  du service worker s'y est fait prendre : les marqueurs `__CACHE_NAME__` et `__PRECACHE__`
  apparaissaient aussi dans le commentaire d'en-tête de `src/service-worker.js`, et c'est
  le commentaire qui était substitué. Le plugin utilise `replaceAll`, et le commentaire ne
  cite plus les marqueurs. La CI vérifie qu'aucun marqueur ne subsiste dans `dist/sw.js`.
- **Le service worker est généré après le bundle**, dans `closeBundle`, en parcourant
  `dist/`. Il doit connaître les noms **empreintés** des fichiers qu'il met en cache, donc
  ne peut pas être une entrée du bundle. Son nom de cache dérive d'une empreinte de tout
  `dist/` : un déploiement sans changement ne périme pas le cache des visiteurs.
- **`vite preview` n'écoute que sur `localhost`, pas sur `127.0.0.1`.** Un contrôle
  automatisé qui vise `http://127.0.0.1:4173/` échoue avec `chrome-error://chromewebdata`
  et donne l'illusion d'un bug de l'application.
- **`base: './'` est délibéré** et ne doit pas devenir `/`. C'est ce qui fait fonctionner
  le même artefact à la racine d'un domaine, sous `/emails-extractor/` sur GitHub Pages,
  et ouvert en `file://`. Le service worker enregistre `./sw.js` pour la même raison.
- **`"type": "module"` dans `package.json`** : `__dirname` n'existe pas dans
  `vite.config.ts`, utiliser `import.meta.dirname`.
- **Trois projets TypeScript, pas deux.** `tsconfig.web.json` type `src/` _sans_
  `@types/node` : c'est ce qui empêche d'utiliser `Buffer`, `process` ou `fs` dans du code
  de navigateur. `tsconfig.node.json` couvre l'outillage (`vite.config.ts`), et les tests
  ont leur propre `tsconfig.test.json` avec les types Node puisqu'ils tournent dans Node.
  Ne pas ajouter `"types": ["node"]` à la configuration web pour faire taire une erreur :
  c'est le garde-fou qui saute.
- **`Uint8Array<ArrayBufferLike>` n'est pas assignable à `FileSystemWriteChunkType`.**
  Passer les octets par un `Blob` (ce que fait `platform/save-file.ts`) règle le problème
  et sert aussi au chemin de repli.
- **Trois raccourcis sont disputés au navigateur** : `Cmd/Ctrl+O`, `+S` et `+F`.
  `preventDefault` les récupère dans Chrome, Edge et Firefox. `Cmd+,` reste pris par
  Safari et Firefox — c'est pourquoi **toute commande a une entrée de menu**, jamais un
  raccourci seul.
- **L'exemple de démonstration est FICTIF, et doit le rester.** `src/core/example.ts` et
  le bloc `EXAMPLE` de `email-extractor.html` portent le même jeu inventé, sur des domaines
  `example.org` / `example.com` / `example.net` réservés par la RFC 2606. Le prototype
  contenait initialement une vraie liste de diffusion ; elle a été retirée avant toute
  publication. Si l'exemple doit changer, garder les deux fichiers synchronisés et n'y
  introduire aucune donnée réelle.
- **`user-select: none` a été retiré du `body`.** Le portage Electron l'avait posé pour
  donner un ressenti d'application native ; dans un navigateur, on attend de pouvoir
  sélectionner n'importe quel texte. La règle ne s'applique plus qu'aux contrôles.

## 11. Vérifier l'app sans la lancer à la main

`npm run dev` reste la vérification normale. Pour un contrôle automatisé du build de
production — notamment que la CSP stricte ne casse ni le CSS ni le JS, et que le service
worker sert bien l'application hors ligne — piloter un Chrome par CDP :

```bash
npm run build
npx vite preview --port 4173 --strictPort &
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --remote-debugging-port=9333 --user-data-dir=/tmp/profil about:blank &
# puis, depuis Node : fetch http://127.0.0.1:9333/json/list, ouvrir le WebSocket du target,
# `Page.navigate` vers http://localhost:4173/ (pas 127.0.0.1, voir §10) et `Runtime.evaluate`.
```

Points à contrôler après un changement de CSP, de config Vite ou de service worker :
`getComputedStyle(document.body).backgroundColor` (le CSS est chargé),
`document.querySelector('#resultArea .empty-state')` (le bundle s'exécute),
`document.querySelectorAll('#menuPanel .menu-item').length` (le menu est construit),
`navigator.serviceWorker.getRegistrations()` (le SW est enregistré),
`typeof window.require` et `typeof window.api` (doivent rester `undefined` : aucun
résidu d'Electron).

Pour le hors ligne : `Network.emulateNetworkConditions` avec `offline: true`, puis
`Page.navigate` — la page, le CSS et le bundle doivent tous revenir du cache.

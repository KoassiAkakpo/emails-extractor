# Emails Extractor

Application **web** qui extrait des couples **nom / email** depuis du texte collé ou des
fichiers déposés, puis les copie ou les exporte. Tout est calculé dans le navigateur :
il n'y a pas de serveur, et **aucune donnée ne quitte l'appareil**.

Le périmètre fonctionnel est décrit dans [FEATURE.md](FEATURE.md), les règles de
développement dans [CLAUDE.md](CLAUDE.md).

## Fonctionnalités

**Extraction** — texte collé, extraction automatique à la frappe, dédoublonnage avec
compteur, tri par nom, adresse, domaine ou état.

**Import** — glisser-déposer ou sélecteur de fichiers : `.txt`, `.csv`, `.tsv`, `.eml`,
`.msg`, `.html`, `.vcf`. Lot de plusieurs fichiers, colonne indiquant le fichier d'origine,
dédoublonnage global, décodage des noms accentués des en-têtes d'email, récupération des
adresses d'un collage HTML depuis Outlook ou Gmail.

**Vérification** — validation syntaxique, extensions de domaine inconnues, fautes de frappe
courantes corrigeables en un clic, adresses de fonction (`contact@`) signalées, quasi-doublons
(alias Gmail, même partie locale, même nom) marqués sans être supprimés.

**Manipulation** — recherche instantanée, filtre par domaine et par état, édition d'une
cellule au double-clic, suppression d'une ligne, sélection pour n'exporter qu'une partie.
Le tableau reste fluide à plusieurs dizaines de milliers de lignes (affichage virtualisé).

**Sortie** — export CSV (BOM UTF-8, CRLF et point-virgule pour Excel FR), Excel `.xlsx`,
vCard `.vcf`, et copie dans le presse-papiers (adresses seules, tableau TSV, CSV).

**Confort** — menu de la page et raccourcis (`Cmd/Ctrl+E` extraire, `+S` exporter,
`+Maj+S` exporter sous, `+O` ouvrir, `+F` rechercher, `+Maj+C` copier les adresses,
`Cmd/Ctrl+,` préférences), thème clair/sombre/automatique, préférences mémorisées,
historique des 20 dernières extractions rechargeable, restauration du travail en cours.

**Hors ligne et installable** — un service worker met l'application en cache : après la
première visite elle démarre sans réseau. Les navigateurs Chromium proposent de
l'installer comme une application (entrée **Menu > Installer l'application**).

## Où sont stockées les données

Rien n'est envoyé. Tout reste dans le stockage de ce navigateur, sur cet appareil :

| Donnée                                   | Stockage       | Pourquoi                                      |
| ---------------------------------------- | -------------- | --------------------------------------------- |
| préférences (thème, séparateur, options) | `localStorage` | minuscules, et lues avant le premier rendu    |
| historique des extractions               | IndexedDB      | jusqu'à plusieurs Mo, hors quota localStorage |
| session en cours (texte + contacts)      | IndexedDB      | idem                                          |

L'historique et la session contiennent des adresses email. **Préférences > Effacer les
données de ce navigateur** supprime les trois d'un coup ; décocher « Restaurer le travail
en cours » empêche l'enregistrement de la session.

## Développement

```bash
npm install
npm run dev          # serveur de développement Vite, HMR
npm test             # tests de la logique d'extraction
npm run typecheck
npm run lint
npm run build        # → dist/
npm run preview      # sert dist/ comme en production
```

Avant de déclarer une tâche terminée : `npm run typecheck && npm run lint && npm test`.

## Compatibilité des navigateurs

L'application fonctionne partout, mais l'enregistrement de fichiers emprunte deux chemins
selon ce que le navigateur expose :

| Navigateur          | Enregistrement d'un export                               | Installation |
| ------------------- | -------------------------------------------------------- | ------------ |
| Chrome, Edge, Opera | vrai sélecteur d'emplacement (File System Access API)    | oui          |
| Firefox, Safari     | téléchargement direct dans le dossier de téléchargements | non          |

Le contenu du fichier est identique dans les deux cas. Seul le premier chemin sait
distinguer un abandon volontaire d'une erreur d'écriture.

## Déploiement

`.github/workflows/pages.yml` vérifie (types, lint, tests, build, conformité de
l'artefact) à chaque push et pull request, puis publie `dist/` sur **GitHub Pages** pour
les pushes sur `main`.

Le build utilise des chemins **relatifs** (`base: './'`), donc l'artefact fonctionne tel
quel à la racine d'un domaine, dans un sous-dossier, ou servi depuis n'importe quel
hébergement statique. Pour publier ailleurs, il suffit de copier le contenu de `dist/`.

Pour activer Pages la première fois : **Settings > Pages > Source : GitHub Actions**.

## Icône

`public/icon.svg` est la source unique de l'identité visuelle ; `public/icon-512.png` en
est la version rastérisée, utilisée par le manifeste PWA et par iOS, qui n'acceptent pas
toujours le SVG. Pour la regénérer après modification du dessin, n'importe quel
rastériseur SVG convient — par exemple, sur macOS :

```bash
qlmanage -t -s 512 -o . public/icon.svg && mv icon.svg.png public/icon-512.png
```

## Prototype d'origine

`email-extractor.html` est la page unique autonome dont ce projet est issu. Elle est
conservée comme référence de design et de logique d'extraction, et n'est pas construite.

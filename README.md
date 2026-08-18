# Emails Extractor

Application de bureau (macOS + Windows) qui extrait des couples **nom / email** depuis du
texte collé, puis les copie ou les exporte. Fonctionne **entièrement hors ligne** : aucune
donnée n'est envoyée sur le réseau.

Le périmètre fonctionnel est décrit dans [FEATURE.md](FEATURE.md), les règles de
développement dans [CLAUDE.md](CLAUDE.md).

## État : jalons 1, 2 et 3 terminés

**Extraction** — texte collé, extraction automatique à la frappe, dédoublonnage avec
compteur, tri par nom, adresse, domaine ou état.

**Import** — glisser-déposer ou menu Fichier : `.txt`, `.csv`, `.tsv`, `.eml`, `.msg`,
`.html`, `.vcf`. Lot de plusieurs fichiers, colonne indiquant le fichier d'origine,
dédoublonnage global, décodage des noms accentués des en-têtes d'email, récupération des
adresses d'un collage HTML depuis Outlook ou Gmail.

**Vérification** — validation syntaxique, extensions de domaine inconnues, fautes de frappe
courantes corrigeables en un clic, adresses de fonction (`contact@`) signalées, quasi-doublons
(alias Gmail, même partie locale, même nom) marqués sans être supprimés.

**Manipulation** — recherche instantanée, filtre par domaine et par état, édition d'une
cellule au double-clic, suppression d'une ligne, sélection pour n'exporter qu'une partie.
Le tableau reste fluide à plusieurs dizaines de milliers de lignes (affichage virtualisé).

**Sortie** — export CSV (BOM UTF-8 et point-virgule pour Excel FR), Excel `.xlsx`, vCard
`.vcf`, et copie dans le presse-papiers (adresses seules, tableau TSV, CSV).

**Confort** — menus natifs et raccourcis (`Cmd/Ctrl+E` extraire, `+S` exporter, `+Shift+S`
exporter sous, `+O` ouvrir, `+F` rechercher, `+Shift+C` copier les adresses, `Cmd+,`
préférences), thème clair/sombre/automatique, préférences et géométrie de fenêtre
mémorisées, historique des 20 dernières extractions rechargeable, restauration du travail
en cours après un redémarrage.

Tout est stocké localement, dans le dossier de données de l'application
(menu **Aide > Ouvrir le dossier des données**). Aucune connexion réseau n'est établie.

## Développement

```bash
npm install
npm run dev          # application en mode développement (HMR)
npm test             # tests de la logique d'extraction
npm run typecheck
npm run lint
```

> Si votre shell définit `ELECTRON_RUN_AS_NODE`, le binaire Electron démarre en simple Node
> et aucune fenêtre n'apparaît. Lancez alors `env -u ELECTRON_RUN_AS_NODE npm run dev`.

## Construire les installeurs

```bash
npm run dist:mac     # release/Emails Extractor-0.1.0-{arm64,x64}.dmg
npm run dist:win     # release/*.exe (installeur NSIS + version portable)
```

La construction croisée des cibles Windows depuis macOS fonctionne (aucune installation de
wine nécessaire avec electron-builder 26), mais `makensis` expire parfois au bout de
4 minutes : dans ce cas, relancer la commande. Pour des livraisons régulières, préférer un
runner CI Windows.

## Signature (optionnelle)

Les commandes ci-dessus produisent des binaires **non signés** et n'exigent aucun
certificat. Pour une version signée :

**macOS** — nécessite un compte Apple Developer et un certificat « Developer ID
Application ».

```bash
export APPLE_IDENTITY="Developer ID Application: Votre Nom (TEAMID)"
export APPLE_ID="votre@compte.apple"
export APPLE_APP_SPECIFIC_PASSWORD="mot-de-passe-application"
export APPLE_TEAM_ID="TEAMID"
npm run dist:mac:signed
```

**Windows** — nécessite un certificat de signature de code.

```bash
export CSC_LINK=/chemin/vers/certificat.pfx
export CSC_KEY_PASSWORD="mot de passe"
npm run dist:win:signed
```

Le hardened runtime et les entitlements (`build/entitlements.mac.plist`) sont déjà
configurés ; ils ne s'appliquent que lorsqu'une identité est fournie.

## Icône

`build/icon.png` (1024×1024) est la source unique : electron-builder en dérive le `.icns`
et le `.ico`. Pour la regénérer après modification du dessin :

```bash
npm run icon
```

C'est une icône de travail, alignée sur la palette de l'application — remplacez `icon.png`
par votre propre visuel si vous en avez un.

## Installer une version non signée

Les builds du jalon 1 ne sont ni signés ni notarisés. Au premier lancement :

- **macOS** — Gatekeeper bloque l'ouverture. Clic droit sur l'application > **Ouvrir**, ou
  Réglages Système > Confidentialité et sécurité > **Ouvrir quand même**.
- **Windows** — SmartScreen affiche « Éditeur inconnu ». **Informations complémentaires** >
  **Exécuter quand même**.

Ces avertissements disparaîtront au jalon 3, avec la signature Apple et Authenticode.

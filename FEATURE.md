# FEATURE.md — Emails Extractor

Spécification fonctionnelle. Ce fichier est la **source de vérité du périmètre** : ce qui
n'y figure pas n'est pas à implémenter sans validation.

- **Cible** : application web, navigateurs de bureau récents (Chrome, Edge, Firefox, Safari)
- **Contrainte transversale** : tout est calculé dans le navigateur, aucune donnée sortante
- **Langue de l'interface** : français

> **Historique.** Ce document a d'abord décrit une application de bureau Electron. Le projet
> est revenu au web ; les sections ci-dessous ont été mises à jour, et le §8 récapitule ce
> que ce retour a coûté et ce qu'il a apporté.

---

## 0. Acquis du prototype (à conserver sans régression)

Repris de `email-extractor.html`, ces comportements sont la base et doivent rester
identiques ou meilleurs :

- extraction des motifs `Nom <email>` et des emails nus ;
- nettoyage des noms : préfixes `From:`/`To:`/`Cc:`/`De:`/`À:`, crochets `[ORG]`,
  parenthèses, guillemets, ponctuation de bord ;
- nom ignoré s'il est identique à l'email ;
- dédoublonnage optionnel avec compteur de doublons retirés, et fusion : si un doublon
  porte un nom et l'original non, le nom est récupéré ;
- extraction automatique à la frappe (case à cocher) ;
- tri par colonne Nom / Email (locale `fr`, insensible à la casse et aux accents) ;
- copie presse-papiers en TSV et en CSV ;
- bouton « Charger un exemple » ;
- design : tokens CSS, thème clair/sombre automatique, `prefers-reduced-motion`,
  focus visible, en-têtes de table collants.

---

## 1. Export de fichiers réels _(priorité 1)_

Le prototype ne sait que copier dans le presse-papiers. L'app doit écrire de vrais
fichiers, par un sélecteur d'emplacement quand le navigateur en expose un, par un
téléchargement sinon.

### 1.1 CSV

- Nom par défaut `contacts-AAAA-MM-JJ.csv`, proposé au sélecteur d'enregistrement.
- **UTF-8 avec BOM** (`﻿`) : sans lui, Excel FR casse les accents.
- Séparateur : `;` par défaut pour Excel FR, `,` optionnel — choix mémorisé dans les
  préférences.
- Fin de ligne **CRLF**, toujours : c'est ce que demandent la RFC 4180 et Excel, et macOS
  le lit sans difficulté. Le navigateur n'expose aucun équivalent d'`os.EOL`.
- Échappement RFC 4180 : guillemets doublés, champ entre guillemets s'il contient
  séparateur, guillemet ou saut de ligne.
- Colonnes : `Nom complet`, `Prénom`, `Nom`, `Email`, `Domaine`, `Valide`.
  Les colonnes exportées sont sélectionnables dans le dialogue d'export.

### 1.2 XLSX

- Une feuille `Contacts`, ligne d'en-tête en gras et figée, largeurs de colonnes ajustées.
- Emails écrits en **texte brut**, jamais en lien hypertexte automatique.

### 1.3 vCard (.vcf)

- vCard 3.0, un `BEGIN:VCARD`/`END:VCARD` par contact dans un seul fichier.
- `FN` = nom complet, `N` = `Nom;Prénom;;;`, `EMAIL;TYPE=INTERNET,PREF`.
- Si aucun nom : `FN` = partie locale de l'email, pour rester importable.
- Objectif : import direct dans Contacts (macOS) et Outlook (Windows).

### 1.4 Presse-papiers (conservé, enrichi)

- Copier en TSV (collage direct dans Excel / Google Sheets).
- Copier en CSV.
- Copier **uniquement les emails**, séparés par `, ` ou `; ` — pour recoller dans un champ
  `À:` d'un client mail. C'est l'usage le plus fréquent, à mettre en avant.
- Copier la sélection courante si des lignes sont cochées, sinon tout.

### 1.5 Deux chemins d'enregistrement

| Navigateur          | Chemin                                                | Abandon détectable |
| ------------------- | ----------------------------------------------------- | ------------------ |
| Chrome, Edge, Opera | File System Access API : vrai sélecteur d'emplacement | oui                |
| Firefox, Safari     | téléchargement dans le dossier par défaut             | non                |

Le contenu du fichier est identique dans les deux cas. Le chemin choisi n'est jamais
révélé à l'application, ce qui supprime aussi la mémorisation du dernier dossier d'export.

**Critères d'acceptation**

- Un CSV exporté s'ouvre dans Excel FR avec accents corrects et colonnes séparées, sans
  manipulation.
- Un `.vcf` de 70 contacts s'importe sans erreur dans Contacts et dans Outlook.
- L'export échoue proprement (toast d'erreur explicite) quand l'écriture est refusée, et
  ne dit rien quand l'utilisateur a simplement fermé le sélecteur.

---

## 2. Import et glisser-déposer _(priorité 1)_

### 2.1 Sources acceptées

| Format                        | Traitement                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `.txt`, `.md`, `.csv`, `.tsv` | lecture texte, extraction sur le contenu brut                                         |
| `.eml`                        | parsing des en-têtes `From`/`To`/`Cc`/`Bcc` + corps texte                             |
| `.msg` (Outlook)              | extraction des destinataires ; si le parsing échoue, message clair plutôt que silence |
| `.html`, `.htm`               | conversion en texte avant extraction (lien `mailto:` inclus)                          |
| `.vcf`                        | relecture d'un export précédent                                                       |

### 2.2 Interaction

- Zone de dépôt sur toute la fenêtre, avec état visuel actif au survol du fichier.
- **Dépôt multiple** : plusieurs fichiers en une fois, extraction cumulée, dédoublonnage
  global entre fichiers.
- Colonne `Source` indiquant le fichier d'origine de chaque contact (affichable/masquable).
- Entrée de menu « Ouvrir des fichiers… » équivalente au dépôt.
- Coller depuis Outlook / Gmail : gérer le presse-papiers HTML autant que le texte brut
  (un copier d'en-tête Outlook arrive souvent en HTML).
- Barre de progression au-delà de ~5 fichiers ou ~5 Mo de texte ; l'UI ne doit jamais
  geler (analyse par lots, en rendant la main entre chaque fichier).
- Un fichier de plus de 64 Mo est refusé nommément plutôt que d'épuiser la mémoire de
  l'onglet.

**Critères d'acceptation**

- Déposer 10 `.eml` produit une liste dédoublonnée avec la bonne colonne `Source`.
- Un fichier non supporté produit un message nommant le fichier et l'extension refusée.
- Un fichier de 20 Mo ne bloque pas l'interface plus d'une frame perceptible.

---

## 3. Validation, nettoyage et détection avancée _(priorité 1)_

### 3.1 Validation

- Validation syntaxique stricte (au-delà de la regex actuelle) : partie locale, domaine,
  TLD ≥ 2 caractères, pas de double point, pas de point en bord.
- Heuristiques **hors ligne** de domaine : TLD dans une liste embarquée, détection de
  typos courantes (`gmial.com`, `hotmial.fr`, `yahho.fr`, `gmail.co`) avec suggestion de
  correction en un clic.
- Détection des adresses non nominatives (`info@`, `contact@`, `noreply@`) : marquées
  `Générique`, filtrables.
- Chaque ligne porte un état : **valide** / **douteuse** / **invalide**, avec pastille
  colorée et filtre associé.

### 3.2 Nettoyage des noms

- Séparation Prénom / Nom, y compris les formes `NOM Prénom` en majuscules fréquentes dans
  les listes institutionnelles (`BAKO-TANOH Aline`).
- Normalisation de la casse en option (`ABDOULAYE KANE` → `Abdoulaye Kane`), en préservant
  les particules (`de`, `van`) et les traits d'union.
- Si le nom est absent, proposition d'un nom déduit de la partie locale
  (`prenom.nom@` → `Prénom Nom`), appliquée seulement sur demande, jamais silencieusement.

### 3.3 Doublons

- Doublons exacts (casse ignorée) : comportement actuel conservé.
- **Doublons approchants** : même partie locale sur domaines différents, alias Gmail
  (`nom+tag@`, points ignorés), même nom sur deux emails. Regroupés visuellement, jamais
  supprimés automatiquement — l'utilisateur tranche.

### 3.4 Manipulation du tableau

- Recherche/filtre instantané sur nom, email et domaine.
- Filtre par domaine, avec compteur par domaine (utile pour un publipostage ciblé).
- Édition inline d'une cellule Nom ou Email (double-clic), avec revalidation.
- Suppression d'une ligne ; cases à cocher + « tout sélectionner » pour n'exporter qu'une
  sélection.
- Tri conservé et étendu à `Domaine` et `Valide`.
- Le tableau reste fluide à **10 000 lignes** (rendu par fenêtre / virtualisation légère).

**Critères d'acceptation**

- La fixture de 70 contacts du prototype donne le même total qu'avant, plus les états de
  validation.
- Une recherche sur 10 000 lignes réagit en moins de 100 ms.
- Aucune correction (typo, casse, nom déduit) n'est appliquée sans action de l'utilisateur.

---

## 4. Confort : menu, raccourcis, persistance, thème _(priorité 2)_

### 4.1 Menu de l'application

- Un menu déroulant unique, atteignable depuis l'en-tête, portant toutes les commandes :
  ouvrir, extraire, exemple, effacer, les trois exports, les trois copies, la recherche,
  l'historique, les préférences, l'installation et « À propos ».
- Rien n'y figure que le navigateur assure déjà lui-même (annuler, copier/coller, zoom,
  plein écran, rechargement) : ces commandes restent celles du navigateur.
- Entrées cohérentes avec l'UI : tout ce qui est dans le menu existe comme bouton ou
  panneau, et inversement. Le menu et les raccourcis viennent de la même liste de
  commandes, ils ne peuvent pas diverger.

### 4.2 Raccourcis

| Action                    | macOS           | Windows / Linux |
| ------------------------- | --------------- | --------------- |
| Extraire                  | `Cmd+E`         | `Ctrl+E`        |
| Exporter (dernier format) | `Cmd+S`         | `Ctrl+S`        |
| Exporter sous…            | `Cmd+Shift+S`   | `Ctrl+Shift+S`  |
| Copier les emails seuls   | `Cmd+Shift+C`   | `Ctrl+Shift+C`  |
| Copier le tableau (TSV)   | `Cmd+Shift+T`   | `Ctrl+Shift+T`  |
| Ouvrir un fichier         | `Cmd+O`         | `Ctrl+O`        |
| Effacer                   | `Cmd+Backspace` | `Ctrl+Suppr`    |
| Recherche dans le tableau | `Cmd+F`         | `Ctrl+F`        |
| Préférences               | `Cmd+,`         | `Ctrl+,`        |

`Cmd/Ctrl+O`, `+S` et `+F` sont pris par le navigateur et récupérés par
`preventDefault` — ce qui fonctionne dans Chrome, Edge et Firefox. `Cmd+,` reste capté
par Safari et Firefox. **Aucune commande n'est donc accessible par le seul clavier** :
chacune a son entrée de menu.

### 4.3 Persistance

- **Préférences** dans `localStorage` : thème, options (dédoublonnage, extraction auto,
  séparateur CSV, colonnes exportées), restauration de session. Minuscules, et lues avant
  le premier rendu — c'est ce qui évite un clignotement de thème au chargement.
- **Historique** des 20 dernières extractions dans IndexedDB : date, nombre de contacts,
  source. Rechargeable en un clic. Suppression individuelle et « vider l'historique »
  (obligatoire : ce sont des données personnelles).
- **Session en cours** dans IndexedDB (texte source + résultat), restaurée au
  rechargement, désactivable dans les préférences. Écriture différée, plus une écriture
  forcée sur `pagehide` : fermer l'onglet juste après une frappe ne doit pas perdre le
  travail.
- **Effacement complet** : un bouton des préférences supprime préférences, historique et
  session d'un coup. C'est le pendant obligatoire du stockage d'adresses email.
- Tout accès au stockage peut échouer (navigation privée, données de site bloquées) :
  l'application reste alors pleinement utilisable, sans persistance.

### 4.4 Hors ligne et installation

- Un service worker met en cache la page, le CSS, le bundle et les icônes : après la
  première visite, l'application démarre sans réseau.
- Un manifeste la rend installable : les navigateurs Chromium proposent alors une fenêtre
  autonome, avec icône, comme une application de bureau.
- Le nom du cache dérive du contenu construit : un déploiement qui change quelque chose
  périme l'ancien cache d'un bloc, sans mélange de versions.

### 4.5 Thème et accessibilité

- Bascule **Système / Clair / Sombre** explicite, en plus du `prefers-color-scheme`
  (attribut `[data-theme]` sur la racine, et `color-scheme` pour que les contrôles
  dessinés par le navigateur suivent).
- Navigation clavier complète, focus visible conservé, libellés ARIA sur les contrôles
  icônes, `prefers-reduced-motion` respecté. Le menu est navigable aux flèches.
- Le zoom est celui du navigateur.

**Critères d'acceptation**

- Recharger la page restitue le thème choisi, les options et le travail en cours.
- Toutes les commandes sont atteignables au clavier ou par le menu.
- Couper le réseau et recharger : l'application démarre et extrait normalement.
- Effacer les données locales laisse l'application dans l'état d'une première visite.

---

## 5. Hors périmètre (explicitement exclu)

- Toute connexion réseau : vérification MX/SMTP, enrichissement, API de validation.
- Tout backend : aucun serveur, aucune base de données distante, aucun compte.
- Connexion directe à un compte Gmail / Outlook / IMAP.
- Envoi d'emails, publipostage.
- Synchronisation ou stockage cloud de l'historique.
- Multi-langue de l'interface (structure prête, une seule langue livrée).
- Applications de bureau empaquetées (DMG, NSIS) : le sujet a été traité puis abandonné,
  voir §8.
- Mise en page spécifique aux petits écrans : la feuille de style a des surcharges
  responsives, mais l'usage cible reste un écran de bureau.

---

## 6. État de livraison

**Extraction, import, validation, manipulation — TERMINÉ**
Sections 0, 1, 2 et 3 : logique migrée du prototype dans `src/core/` avec sa suite de
tests, exports fichiers réels, parsers `.eml`/`.msg`/`.html`/`.csv`/`.vcf`, validation
hors ligne, filtres, édition inline, tableau virtualisé.

**Confort — TERMINÉ**
Section 4 : menu de la page, raccourcis, préférences, historique, session, thème manuel,
service worker et manifeste d'installation.

**Distribution — TERMINÉ**
Publication automatique sur GitHub Pages à chaque push sur `main`, après vérification des
types, du lint, des tests et de la conformité de l'artefact construit (CSP stricte,
marqueurs du service worker substitués).

---

## 7. Écarts assumés

Ces points diffèrent de la lettre des sections ci-dessus ; ils sont volontaires et
documentés plutôt que corrigés en silence.

- **`.msg` : extraction « au mieux ».** Aucun parseur CFB n'est embarqué ; les propriétés
  UTF-16 et ASCII du conteneur sont relevées et les adresses en sont extraites. Les adresses
  sont fiables, l'appariement nom/adresse est le plus souvent perdu (les deux vivent dans
  des propriétés distinctes), et un `.msg` protégé produit un message explicite.
- **Quasi-doublons : signalés, pas regroupés en blocs.** Le §3.3 parle de « regroupés
  visuellement » : l'implémentation les marque (soulignement pointillé) et offre un filtre
  dédié « Doublons proches », sans réordonner le tableau. Aucune suppression automatique,
  conformément à l'exigence.
- **Validation de domaine strictement hors ligne.** Liste de TLD embarquée + distance de
  Damerau-Levenshtein 1 sur une liste de domaines grand public. Un domaine institutionnel
  inconnu est donc marqué « extension ? » plutôt que corrigé.
- **Le sélecteur d'enregistrement n'est pas couvert par les tests automatisés.** Tout ce
  qui l'entoure l'est (sérialisation, BOM, fins de ligne, octets produits) ; le clic dans
  le sélecteur du navigateur reste une vérification manuelle, comme l'était le dialogue
  natif avant lui.
- **L'installation dépend du navigateur.** Chromium l'annonce par `beforeinstallprompt` et
  l'entrée de menu apparaît ; Safari et Firefox n'exposent rien, l'entrée reste masquée
  plutôt que de mener à une impasse.

---

## 8. Retour du bureau au web

Le projet a été porté en application de bureau Electron (macOS + Windows), livré jusqu'à
la signature et la notarisation, puis ramené au web. Ce que ce retour a changé :

**Conservé sans réécriture** — toute la logique métier : extraction, nettoyage, doublons,
quasi-doublons, validation, noms, sérialisation CSV/TSV/vCard, écriture XLSX et ZIP faite
à la main, parsers de fichiers, tableau virtualisé, magasin d'état, CSS et thème. C'est le
bénéfice direct de la règle qui interdit à `core/` de dépendre de la plateforme.

**Remplacé** — dialogues natifs par le sélecteur du navigateur et la File System Access
API, menus natifs par un menu de la page, `nativeTheme` par `[data-theme]`, fichier JSON
dans `userData` par `localStorage` + IndexedDB, notarisation et installeurs par un service
worker et un manifeste.

**Perdu** — le chemin du fichier enregistré, la mémorisation du dernier dossier d'export,
la géométrie de fenêtre mémorisée, le panneau « À propos » du système, l'accès exclusif à
trois raccourcis clavier (`Cmd+O`, `+S`, `+F`, disputés au navigateur), et l'ouverture du
dossier de données (remplacée par un bouton d'effacement).

**Gagné** — rien à installer ni à signer, une URL au lieu de deux installeurs, mise à jour
immédiate sans auto-update, et la même application sur Linux et sur mobile sans travail
supplémentaire.

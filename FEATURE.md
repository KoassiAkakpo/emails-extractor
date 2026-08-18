# FEATURE.md — Emails Extractor

Spécification fonctionnelle. Ce fichier est la **source de vérité du périmètre** : ce qui
n'y figure pas n'est pas à implémenter sans validation.

- **Cible** : macOS (Apple Silicon + Intel) et Windows 10/11 x64
- **Contrainte transversale** : 100 % hors ligne, aucune donnée sortante
- **Langue de l'interface** : français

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
fichiers via un dialogue natif.

### 1.1 CSV

- Dialogue `dialog.showSaveDialog` avec nom par défaut `contacts-AAAA-MM-JJ.csv`.
- **UTF-8 avec BOM** (`﻿`) : sans lui, Excel FR casse les accents.
- Séparateur : `;` par défaut sur Windows et pour Excel FR, `,` optionnel — choix
  mémorisé dans les préférences.
- Fin de ligne selon la plateforme (`os.EOL`).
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

**Critères d'acceptation**

- Un CSV exporté s'ouvre dans Excel FR avec accents corrects et colonnes séparées, sans
  manipulation.
- Un `.vcf` de 70 contacts s'importe sans erreur dans Contacts et dans Outlook.
- L'export échoue proprement (toast d'erreur explicite) si le fichier est verrouillé ou le
  dossier non inscriptible.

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
- Menu `Fichier > Ouvrir…` équivalent au dépôt.
- Coller depuis Outlook / Gmail : gérer le presse-papiers HTML autant que le texte brut
  (un copier d'en-tête Outlook arrive souvent en HTML).
- Barre de progression au-delà de ~5 fichiers ou ~5 Mo de texte ; l'UI ne doit jamais
  geler (parsing dans le process main ou par lots).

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

## 4. Confort natif : menus, raccourcis, persistance, thème _(priorité 2)_

### 4.1 Menus natifs

- **macOS** : menu applicatif complet (À propos, Préférences `Cmd+,`, Services, Masquer,
  Quitter), Fichier, Édition, Affichage, Fenêtre, Aide.
- **Windows** : Fichier (Ouvrir, Exporter, Quitter), Édition, Affichage, Aide.
- Entrées cohérentes avec l'UI : tout ce qui est dans un menu existe comme bouton, et
  inversement.

### 4.2 Raccourcis

| Action                    | macOS           | Windows          |
| ------------------------- | --------------- | ---------------- |
| Extraire                  | `Cmd+E`         | `Ctrl+E`         |
| Exporter (dernier format) | `Cmd+S`         | `Ctrl+S`         |
| Exporter sous…            | `Cmd+Shift+S`   | `Ctrl+Shift+S`   |
| Copier les emails seuls   | `Cmd+Shift+C`   | `Ctrl+Shift+C`   |
| Ouvrir un fichier         | `Cmd+O`         | `Ctrl+O`         |
| Effacer                   | `Cmd+Backspace` | `Ctrl+Del`       |
| Recherche dans le tableau | `Cmd+F`         | `Ctrl+F`         |
| Préférences               | `Cmd+,`         | via menu Fichier |

### 4.3 Persistance

- Fichier JSON dans `userData` : position et taille de fenêtre, thème, options
  (dédoublonnage, extraction auto, séparateur CSV, colonnes exportées), dernier dossier
  d'export.
- **Historique** des 20 dernières extractions : date, nombre de contacts, source.
  Rechargeable en un clic. Suppression individuelle et « vider l'historique »
  (obligatoire : ce sont des données personnelles).
- Restauration de la session en cours après un redémarrage inattendu (texte source +
  résultat), désactivable dans les préférences.

### 4.4 Thème et accessibilité

- Bascule **Système / Clair / Sombre** explicite, en plus du `prefers-color-scheme` actuel
  (`nativeTheme.themeSource` côté main pour rester cohérent avec l'OS).
- Navigation clavier complète, focus visible conservé, libellés ARIA sur les contrôles
  icônes, `prefers-reduced-motion` respecté.
- Zoom de l'interface `Cmd/Ctrl + +/-/0`.

**Critères d'acceptation**

- Fermer et relancer l'app restitue la fenêtre à sa taille/position et le thème choisi.
- Toutes les actions principales sont atteignables au clavier seul.
- Sur macOS, fermer la fenêtre ne quitte pas l'app ; sur Windows, si.

---

## 5. Hors périmètre v1 (explicitement exclu)

- Toute connexion réseau : vérification MX/SMTP, enrichissement, API de validation.
- Auto-update (dépend de la signature/notarisation — voir jalon 3).
- Connexion directe à un compte Gmail / Outlook / IMAP.
- Envoi d'emails, publipostage.
- Linux (`.AppImage`/`.deb`) : faisable plus tard, non testé en v1.
- Multi-langue de l'interface (structure prête, une seule langue livrée).
- Synchronisation ou stockage cloud de l'historique.

---

## 6. Jalons de livraison

**Jalon 1 — Portage (l'app existe) — TERMINÉ**
Squelette electron-vite + TypeScript, logique du prototype migrée dans
`renderer/core/` avec sa suite de tests, UI et CSS repris à l'identique, fenêtre
sécurisée (`contextIsolation`, `sandbox`), menus de base, packaging `dist:mac` et
`dist:win` non signés qui s'installent et se lancent sur les deux OS.
_Fin de jalon = un DMG et un .exe testés à la main._

**Jalon 2 — Valeur métier — TERMINÉ**
Sections 1 (exports fichiers), 2 (drag & drop et parsers) et 3 (validation, filtres,
édition, virtualisation). C'est le jalon qui rend l'app réellement supérieure au HTML
d'origine.

**Jalon 3 — Finition et distribution — TERMINÉ (hors signature réelle)**
Section 4 (persistance, historique, thème manuel, raccourcis complets), icônes et
identité visuelle, puis signature : notarisation Apple (`notarytool`, entitlements,
`APPLE_ID`/`APPLE_APP_SPECIFIC_PASSWORD`/`APPLE_TEAM_ID`) et Authenticode Windows
(`CSC_LINK`/`CSC_KEY_PASSWORD`). L'auto-update ne devient envisageable qu'après ce
jalon.

---

## 6 ter. État du jalon 3

- **Persistance** : `preferences.json` dans le dossier de données de l'application
  (écriture différée, fichier temporaire puis renommage, validation champ par champ à la
  relecture). Contient préférences, géométrie de fenêtre, historique et session.
- **Historique** : 20 entrées, rechargeables en un clic. Une extraction de plus de
  5 000 contacts est conservée comme trace mais marquée non rechargeable, plutôt que de
  faire grossir le fichier de préférences indéfiniment.
- **Thème** : `nativeTheme.themeSource` piloté depuis le menu Affichage > Apparence et
  depuis les préférences ; le CSS existant suit sans modification.
- **Icône** : `build/icon.png` généré par `npm run icon` (Electron rastérise un SVG),
  electron-builder en dérive `.icns` et `.ico`.
- **Signature** : entièrement configurée mais **non exécutée** — elle exige un compte Apple
  Developer et un certificat Windows dont je ne dispose pas. Les commandes et variables
  d'environnement sont documentées dans `README.md`.
- **Auto-update** : toujours hors périmètre. Il ne devient envisageable qu'une fois la
  signature et la notarisation réellement en place.

---

## 6 bis. Écarts assumés à la fin du jalon 2

Ces points diffèrent de la lettre des sections ci-dessus ; ils sont volontaires et
documentés plutôt que corrigés en silence.

- **Séparateur CSV et colonnes : choisis à chaque export, pas mémorisés.** Le §1.1 prévoit
  un choix « mémorisé dans les préférences » ; la persistance est un sujet du jalon 3 (§4.3).
  Le panneau d'export propose le point-virgule par défaut, adapté à Excel FR.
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
- **Le dialogue d'enregistrement natif n'est pas couvert par les tests automatisés.** Tout ce
  qui l'entoure l'est (sérialisation, BOM, fins de ligne, écriture disque réelle) ; le clic
  dans le dialogue système reste une vérification manuelle.

---

## 7. Notes de distribution non signée (jalon 1–2)

À documenter dans le README pour les testeurs :

- **macOS** : premier lancement bloqué par Gatekeeper → clic droit > Ouvrir, ou
  Réglages Système > Confidentialité et sécurité > « Ouvrir quand même ».
- **Windows** : SmartScreen affiche « Éditeur inconnu » → Informations complémentaires >
  Exécuter quand même.
- Ces frictions disparaissent avec le jalon 3 ; ne pas tenter de les contourner
  autrement.

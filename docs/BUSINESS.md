# Compréhension du métier — Mediatech

Ce document est la source de vérité pour le vocabulaire, les règles et les parcours de Mediatech. Il évolue avec le projet, dans la même PR que les changements concernés.

## 1. Vision

Mediatech est un carnet de lecture personnel. Il répond à trois questions simples :

- Qu'est-ce que je lis en ce moment ?
- Qu'est-ce que j'ai déjà lu ?
- Qu'est-ce que je veux lire ensuite ?

La v1 est volontairement centrée sur les livres et le statut de lecture, pour un usage personnel. L'objectif reste la simplicité : une vue, un statut, une fiche. À terme, l'outil pourra s'ouvrir à d'autres médias ou à des usages collectifs, sans jamais alourdir ce parcours de base.

## 2. Principes directeurs

- **Le statut de lecture au centre** : À lire, En cours, Lu. C'est l'information la plus visible et la plus rapide à changer.
- **Simplicité** : pas de prêts, d'achats, de reventes ni de gestion de stock.
- **Recherche globale** : un seul champ cherche dans toutes les informations d'un livre, y compris sa description et ses tags.
- **Sobriété** : une seule vue principale, une fiche, un formulaire. L'interface respire.
- **Données personnelles** : mono-utilisateur, aucune fonctionnalité sociale.

## 3. Concepts

### 3.1 Livre (Book)

Un livre est une entrée du carnet :

- **titre** (obligatoire) ;
- **auteur** (facultatif ; plusieurs auteurs peuvent être saisis dans la même chaîne) ;
- **ISBN** (facultatif, ISBN-10 ou ISBN-13) ;
- **type** : Roman, BD, Manga, Essai, Autre ;
- **statut de lecture** : À lire, En cours, Lu ;
- **tags** : étiquettes libres (catégorie, genre, envie, etc.) ;
- **description** : résumé libre, facultatif ;
- **couverture** : image ou référence d'image, facultative ;
- **note** : entier de 1 à 5, optionnel ;
- **avis** : texte libre, optionnel ;
- **dates** : date d'ajout, date de début de lecture, date de fin de lecture.

Chaque livre possède un identifiant stable.

### 3.2 Statut de lecture

Trois statuts : `to-read` (À lire), `reading` (En cours), `read` (Lu). Le statut peut être changé à tout moment.

### 3.3 Note et avis

La note est une valeur de 1 à 5 étoiles ou son absence. L'avis est un texte libre. Les deux sont facultatifs et indépendants du statut.

### 3.4 Tags

Les tags sont des étiquettes libres et sans hiérarchie qui précisent la catégorie, le genre, l'humeur ou l'usage : « science-fiction », « classique », « à relire », « coup de cœur »… Ils sont normalisés (Unicode NFC, minuscules, espaces réduits, sans doublons) et sont inclus dans la recherche globale.

### 3.5 Recherche globale

La recherche porte sur tous les champs textuels : titre, auteur, ISBN, type, description et tags. Elle est insensible à la casse et aux accents. Une requête de plusieurs mots exige que chaque mot apparaisse quelque part dans la fiche. Un ISBN est trouvé avec ou sans tirets.

### 3.6 Couverture

La couverture est optionnelle. Elle peut provenir d'une recherche de métadonnées ; lorsqu'elle est absente, l'interface affiche une couverture de repli sobre.

## 4. Règles métier

1. **Création** : la date d'ajout est la date du jour. Si le statut initial est En cours, la date de début est la date du jour. Si le statut initial est Lu, la date de fin est la date du jour (sans date de début).
2. **Passage à En cours** : la date de début devient la date du jour et la date de fin est effacée. Depuis Lu, cela démarre une relecture.
3. **Passage à Lu** : la date de fin devient la date du jour ; la date de début existante est conservée. Depuis À lire, aucune date de début n'est créée.
4. **Passage à À lire** : les dates de début et de fin sont effacées.
5. **Même statut** : rien ne change.
6. **Note et avis** : conservés lors des changements de statut.
7. **Note** : entier de 1 à 5 ou absente.
8. **Dates** : chaînes ISO `AAAA-MM-JJ` ; la date du jour est calculée par le serveur dans le fuseau configuré (`APP_TIMEZONE`, `Europe/Paris` par défaut).
9. **Suppression** : un livre retiré quitte le carnet ; pas de corbeille ni d'historique dans la v1.
10. **Résumé** : le total et le nombre de livres par statut sont calculés depuis la liste.
11. **Tags** : les tags sont normalisés (NFC, minuscules, espaces réduits) et dédupliqués avant enregistrement.
12. **Recherche** : la recherche globale parcourt titre, auteur, ISBN, type, description et tags ; elle est insensible aux accents et à la casse.
13. **Ajout par recherche** : le formulaire d'ajout propose une recherche par titre, auteur ou ISBN via l'API publique Open Library. Pour une requête ISBN sans résultat (ou si Open Library est indisponible), la BnF Catalogue général est interrogée en repli ; les résultats préremplissent le formulaire (titre, auteur, ISBN, type, tags et description quand ils sont disponibles). Une couverture peut être générée par l'interface lorsqu'aucune image n'est fournie. Si les services sont indisponibles, la saisie manuelle reste possible.

| Ancien statut → nouveau | Date de début | Date de fin |
| --- | --- | --- |
| → À lire | effacée | effacée |
| → En cours | date du jour | effacée |
| → Lu (depuis À lire) | absente | date du jour |
| → Lu (depuis En cours) | conservée | date du jour |

## 5. Parcours principaux

1. **Consulter** : voir tous ses livres en cartes, filtrer par statut (Tous, À lire, En cours, Lus) et lire les compteurs.
2. **Chercher** : une recherche globale sur le titre, l'auteur, l'ISBN, la description, le type et les tags.
3. **Ajouter manuellement** : titre, auteur, ISBN, type, statut initial, tags et description.
4. **Ajouter par recherche** : chercher un livre par titre, auteur ou ISBN et préremplir le formulaire depuis le résultat choisi.
5. **Ouvrir une fiche** : couverture, titre, auteur, type, ISBN, description, tags, statut, dates, note et avis.
6. **Changer de statut** : passer un livre de À lire à En cours puis à Lu, ou revenir en arrière.
7. **Noter et annoter** : attribuer une note de 1 à 5 et rédiger un avis.
8. **Modifier** : corriger le titre, l'auteur, l'ISBN, le type, les tags ou la description.
9. **Retirer** : supprimer un livre du carnet après confirmation.

## 6. Écrans attendus

- **Carnet** : en-tête, titre, synthèse, filtres de statut, recherche globale et grille de cartes ; c'est l'unique vue principale. Chaque carte montre la couverture, le titre, l'auteur, le type, le statut et un aperçu des tags.
- **Fiche d'un livre** : panneau latéral sur desktop, plein écran sur mobile : couverture, titre, auteur, type, ISBN, description, tags, statut, note, avis, dates et actions.
- **Formulaire d'ajout / de modification** : fenêtre modale sobre et accessible ; en ajout, un bloc de recherche par titre, auteur ou ISBN précède les champs manuels.
- **États vides** : filtre sans résultat, recherche sans résultat, carnet vide.

## 7. Hors périmètre de la v1

Prêts et emprunts, retards, achats, reventes, bénéfice, emplacements et positionnement dans le stock, amendes, réservations, comptes multiples, import/export, codes-barres, films, jeux et musique, fonctionnalités sociales.

## 8. Évolutions possibles

Ajouter d'autres fournisseurs de métadonnées (Google Books, autres bibliothèques nationales…), un repli BnF pour les recherches titre/auteur, ou un stockage local des couvertures, statut « abandonné », historique des relectures, tags hiérarchisés, objectifs de lecture, import/export, autres médias, usage partagé. Ces ajouts ne doivent pas remettre en cause la simplicité du parcours principal.

## 9. Hypothèses à confirmer

- v1 centrée sur les livres (romans, BD, mangas, essais) ;
- trois statuts de lecture, sans « abandonné » ;
- auteur, ISBN, tags, description et couverture facultatifs ;
- tags libres, normalisés en minuscules et sans doublons ;
- la recherche globale inclut la description et les tags ;
- l'ajout par ISBN/recherche utilise Open Library, avec un repli BnF pour les ISBN ; en cas d'indisponibilité des deux, la saisie manuelle reste le repli ;
- une seule date de début et de fin (pas d'historique de relecture) ;
- mono-utilisateur, pas de prêts ni de gestion de stock ;
- suppression définitive, sans corbeille.

## 10. Implémentation actuelle

- Types, constantes et libellés : `src/domain/types.ts`
- Règles pures : `src/domain/library.ts` (création, modification, statuts, note, avis, tags, recherche globale, résumé)
- Tests : `src/domain/library.test.ts`
- API HTTP : `src/server/` (Fastify, validation Zod, persistance SQLite, fournisseurs Open Library et BnF)
- Interface : `src/web/` (React + Vite)
- Maquette de référence : `design/carnet.html`
- Tests d'intégration : Vitest (domaine, API, composants) et Playwright (E2E)

# Compréhension du métier — Mediatech

Ce document est la source de vérité pour le vocabulaire, les règles et les parcours de Mediatech. Il évolue avec le projet, dans la même PR que les changements concernés.

## 1. Vision

Mediatech est un carnet de lecture personnel. Il répond à trois questions simples :

- Qu'est-ce que je lis en ce moment ?
- Qu'est-ce que j'ai déjà lu ?
- Qu'est-ce que je veux lire ensuite ?

La v1 est volontairement centrée sur les livres et le statut de lecture, pour un usage personnel. L'objectif est la simplicité : une liste, un statut, une fiche. À terme, l'outil pourra s'ouvrir à d'autres médias ou à des usages collectifs, sans jamais alourdir ce parcours de base.

## 2. Principes directeurs

- **Le statut de lecture au centre** : À lire, En cours, Lu. C'est l'information la plus visible et la plus rapide à changer.
- **Simplicité** : pas de prêts, d'achats, de reventes, de stock ni de tags dans la v1.
- **Sobriété** : une seule vue principale, une fiche, un formulaire. L'interface respire.
- **Données personnelles** : mono-utilisateur, aucune fonctionnalité sociale.

## 3. Concepts

### 3.1 Livre (Book)

Un livre est une entrée du carnet :

- **titre** (obligatoire) ;
- **auteur** (facultatif ; plusieurs auteurs peuvent être saisis dans la même chaîne) ;
- **type** : Roman, BD, Manga, Essai, Autre ;
- **statut de lecture** : À lire, En cours, Lu ;
- **note** : entier de 1 à 5, optionnel ;
- **avis** : texte libre, optionnel ;
- **dates** : date d'ajout, date de début de lecture, date de fin de lecture.

Chaque livre possède un identifiant stable.

### 3.2 Statut de lecture

Trois statuts : `to-read` (À lire), `reading` (En cours), `read` (Lu). Le statut peut être changé à tout moment.

### 3.3 Note et avis

La note est une valeur de 1 à 5 étoiles ou son absence. L'avis est un texte libre. Les deux sont facultatifs et indépendants du statut.

## 4. Règles métier

1. **Création** : la date d'ajout est la date du jour. Si le statut initial est En cours, la date de début est la date du jour. Si le statut initial est Lu, la date de fin est la date du jour (sans date de début).
2. **Passage à En cours** : la date de début devient la date du jour et la date de fin est effacée. Depuis Lu, cela démarre une relecture.
3. **Passage à Lu** : la date de fin devient la date du jour ; la date de début existante est conservée. Depuis À lire, aucune date de début n'est créée.
4. **Passage à À lire** : les dates de début et de fin sont effacées.
5. **Même statut** : rien ne change.
6. **Note et avis** : conservés lors des changements de statut.
7. **Note** : entier de 1 à 5 ou absente.
8. **Dates** : chaînes ISO `AAAA-MM-JJ` ; la date du jour est celle du navigateur.
9. **Suppression** : un livre retiré quitte le carnet ; pas de corbeille ni d'historique dans la v1.
10. **Résumé** : le total et le nombre de livres par statut sont calculés depuis la liste.

| Ancien statut → nouveau | Date de début | Date de fin |
| --- | --- | --- |
| → À lire | effacée | effacée |
| → En cours | date du jour | effacée |
| → Lu (depuis À lire) | absente | date du jour |
| → Lu (depuis En cours) | conservée | date du jour |

## 5. Parcours principaux

1. **Consulter** : voir tous ses livres, filtrer par statut (Tous, À lire, En cours, Lus) et lire les compteurs.
2. **Chercher** : filtrer par titre ou auteur.
3. **Ajouter** : créer un livre avec titre, auteur facultatif, type et statut initial.
4. **Ouvrir une fiche** : consulter les informations, les dates, la note et l'avis.
5. **Changer de statut** : passer un livre de À lire à En cours puis à Lu, ou revenir en arrière.
6. **Noter et annoter** : attribuer une note de 1 à 5 et rédiger un avis.
7. **Modifier** : corriger le titre, l'auteur ou le type.
8. **Retirer** : supprimer un livre du carnet après confirmation.
9. **Réinitialiser la démo** : restaurer les livres de démonstration dans la maquette.

## 6. Écrans attendus

- **Carnet** : en-tête, titre, synthèse, filtres de statut, recherche et liste des livres ; c'est l'unique vue principale.
- **Fiche d'un livre** : panneau latéral sur desktop, feuille sur mobile : statut, note, avis, dates, actions.
- **Formulaire d'ajout / de modification** : fenêtre modale sobre et accessible.
- **États vides** : filtrer sans résultat, recherche sans résultat, carnet vide.

## 7. Hors périmètre de la v1

Prêts et emprunts, retards, achats, reventes, bénéfice, emplacements et positionnement dans le stock, tags, amendes, réservations, comptes multiples, import/export, codes-barres, films, jeux et musique, fonctionnalités sociales.

## 8. Évolutions possibles

Statut « abandonné », historique des relectures, genres ou tags, objectifs de lecture, import/export, autres médias, usage partagé. Ces ajouts ne doivent pas remettre en cause la simplicité du parcours principal.

## 9. Hypothèses à confirmer

- v1 centrée sur les livres (romans, BD, mangas, essais) ;
- trois statuts de lecture, sans « abandonné » ;
- auteur facultatif ;
- note et avis facultatifs ;
- une seule date de début et de fin (pas d'historique de relecture) ;
- mono-utilisateur, pas de prêts ni de gestion de stock ;
- suppression définitive, sans corbeille.

## 10. Implémentation actuelle

- Types et constantes : `src/domain/types.ts`
- Règles pures : `src/domain/library.ts`
- Tests : `src/domain/library.test.ts`
- Maquette de référence : `design/carnet.html`

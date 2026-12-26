# Compréhension du métier — Mediatech

Ce document est la source de vérité pour le vocabulaire, les règles et les parcours de Mediatech. Il évolue avec le projet, dans la même PR que les changements concernés.

## 1. Vision

Mediatech est un carnet de lecture personnel, désormais ouvert à plusieurs comptes locaux. Chaque utilisateur possède ses propres bibliothèques et y range ses livres. Il répond toujours à trois questions simples :

- Qu'est-ce que je lis en ce moment ?
- Qu'est-ce que j'ai déjà lu ?
- Qu'est-ce que je veux lire ensuite ?

Les comptes permettent à plusieurs personnes d'utiliser la même installation sans jamais mélanger leurs livres : chaque utilisateur ne voit que ses bibliothèques et ne peut gérer que les siennes. L'objectif reste la simplicité : un compte, des bibliothèques personnelles, une vue par bibliothèque, un statut, une fiche.

## 2. Principes directeurs

- **Le statut de lecture au centre** : À lire, En cours, Lu. C'est l'information la plus visible et la plus rapide à changer.
- **Simplicité** : pas de prêts, d'achats, de reventes ni de gestion de stock.
- **Recherche globale** : un seul champ cherche dans toutes les informations d'un livre d'une bibliothèque, y compris sa description et ses tags.
- **Sobriété** : une seule vue principale par bibliothèque, une fiche, un formulaire. L'interface respire.
- **Données personnelles et cloisonnées** : comptes locaux, aucune fonctionnalité sociale, aucun partage. Une bibliothèque appartient à un seul utilisateur.
- **Bibliothèques multiples** : un utilisateur peut organiser ses lectures dans plusieurs bibliothèques (par exemple « Romans », « BD », « À lire cet été ») et les gérer librement.

## 3. Concepts

### 3.1 Utilisateur (User)

Un utilisateur est un compte local :

- **nom affiché** (obligatoire) ;
- **email** (obligatoire, unique, normalisé en minuscules ; il sert d'identifiant de connexion) ;
- **mot de passe** (obligatoire, 8 caractères minimum), jamais stocké en clair : seul un hachage scrypt est conservé ;
- **date de création** (horodatage) ;
- **identifiant stable**.

Un compte peut être créé depuis l'interface, puis ouvert et fermé par une connexion et une déconnexion. Il n'existe ni rôle administrateur ni gestion centralisée des comptes dans cette version : tous les utilisateurs sont propriétaires et gestionnaires de leurs propres bibliothèques.

Une session est ouverte à l'inscription ou à la connexion. Elle repose sur un cookie opaque stocké de façon sécurisée par le navigateur ; le jeton correspondant n'est conservé en base que sous forme de hachage. La session expire au bout de 30 jours ou à la déconnexion.

### 3.2 Bibliothèque (Library)

Une bibliothèque est un espace de rangement rattaché à un seul utilisateur :

- **nom** (obligatoire, 80 caractères maximum) ;
- **propriétaire** (l'utilisateur qui l'a créée) ;
- **date de création** ;
- **identifiant stable**.

Un utilisateur possède zéro, une ou plusieurs bibliothèques. Les noms sont uniques pour un même propriétaire, sans tenir compte de la casse ni des espaces superflus. Chaque utilisateur reçoit une bibliothèque par défaut, « Mon carnet », à la création de son compte.

Seul le propriétaire peut voir, renommer ou supprimer une bibliothèque. La suppression d'une bibliothèque supprime définitivement tous les livres qu'elle contient.

### 3.3 Livre (Book)

Un livre est une entrée rangée dans une bibliothèque :

- **bibliothèque** (obligatoire, une seule) ;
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

Chaque livre possède un identifiant stable et ne peut être consulté qu'à travers une bibliothèque appartenant à l'utilisateur connecté.

### 3.4 Statut de lecture

Trois statuts : `to-read` (À lire), `reading` (En cours), `read` (Lu). Le statut peut être changé à tout moment.

### 3.5 Note et avis

La note est une valeur de 1 à 5 étoiles ou son absence. L'avis est un texte libre. Les deux sont facultatifs et indépendants du statut.

### 3.6 Tags

Les tags sont des étiquettes libres et sans hiérarchie qui précisent la catégorie, le genre, l'humeur ou l'usage : « science-fiction », « classique », « à relire », « coup de cœur »… Ils sont normalisés (Unicode NFC, minuscules, espaces réduits, sans doublons) et sont inclus dans la recherche globale.

### 3.7 Recherche globale

La recherche porte sur tous les champs textuels d'un livre de la bibliothèque active : titre, auteur, ISBN, type, description et tags. Elle est insensible à la casse et aux accents. Une requête de plusieurs mots exige que chaque mot apparaisse quelque part dans la fiche. Un ISBN est trouvé avec ou sans tirets. La recherche ne sort jamais de la bibliothèque active.

### 3.8 Couverture

La couverture est optionnelle. Elle peut provenir d'une recherche de métadonnées ; lorsqu'elle est absente, l'interface affiche une couverture de repli sobre.

## 4. Règles métier

1. **Création d'un livre** : la date d'ajout est la date du jour. Si le statut initial est En cours, la date de début est la date du jour. Si le statut initial est Lu, la date de fin est la date du jour (sans date de début). Le livre est créé dans la bibliothèque demandée, qui doit appartenir à l'utilisateur connecté.
2. **Passage à En cours** : la date de début devient la date du jour et la date de fin est effacée. Depuis Lu, cela démarre une relecture.
3. **Passage à Lu** : la date de fin devient la date du jour ; la date de début existante est conservée. Depuis À lire, aucune date de début n'est créée.
4. **Passage à À lire** : les dates de début et de fin sont effacées.
5. **Même statut** : rien ne change.
6. **Note et avis** : conservés lors des changements de statut.
7. **Note** : entier de 1 à 5 ou absente.
8. **Dates** : chaînes ISO `AAAA-MM-JJ` ; la date du jour est calculée par le serveur dans le fuseau configuré (`APP_TIMEZONE`, `Europe/Paris` par défaut).
9. **Suppression d'un livre** : un livre retiré quitte sa bibliothèque ; pas de corbeille ni d'historique dans la v1.
10. **Résumé** : le total et le nombre de livres par statut sont calculés depuis la liste de la bibliothèque active.
11. **Tags** : les tags sont normalisés (NFC, minuscules, espaces réduits) et dédupliqués avant enregistrement.
12. **Recherche** : la recherche globale parcourt titre, auteur, ISBN, type, description et tags de la bibliothèque active ; elle est insensible aux accents et à la casse.
13. **Ajout par recherche** : le formulaire d'ajout propose une recherche par titre, auteur ou ISBN via l'API publique Open Library. Pour une requête ISBN sans résultat (ou si Open Library est indisponible), la BnF Catalogue général est interrogée en repli ; les résultats préremplissent le formulaire (titre, auteur, ISBN, type, tags et description quand ils sont disponibles). Une couverture peut être générée par l'interface lorsqu'aucune image n'est fournie. Si les services sont indisponibles, la saisie manuelle reste possible.
14. **Comptes locaux** : l'inscription demande un nom affiché, un email unique et un mot de passe d'au moins 8 caractères. L'email est normalisé en minuscules. Le mot de passe est haché avec scrypt et n'apparaît jamais en clair dans la base, les réponses ou les journaux. Une connexion échouée renvoie un message générique.
15. **Cloisonnement** : une fois connecté, un utilisateur ne peut lister, consulter, créer, modifier ou supprimer que ses propres bibliothèques et les livres qu'elles contiennent. Toute route API protégée exige une session valide. Tenter d'atteindre une bibliothèque ou un livre d'un autre utilisateur renvoie `404`, comme pour une ressource inexistante.
16. **Bibliothèques** : un utilisateur peut créer, renommer et supprimer ses bibliothèques. Le nom est obligatoire, limité à 80 caractères et nettoyé (NFC, espaces réduits). Deux bibliothèques d'un même utilisateur ne peuvent pas porter le même nom, à la casse et aux espaces près. Supprimer une bibliothèque supprime définitivement ses livres.
17. **Reprise des livres existants** : lors de la première inscription sur une base issue de la version mono-utilisateur, les livres qui n'ont pas encore de bibliothèque sont rattachés à la bibliothèque par défaut « Mon carnet » de ce premier compte. Les comptes suivants ne reprennent jamais de livres orphelins.
18. **Session** : le cookie de session est `HttpOnly`, `SameSite=Lax`, limité au chemin `/`, expirant après 30 jours, et marqué `Secure` en production. Un jeton absent, invalide ou expiré est refusé avec `401`. La déconnexion supprime la session côté serveur et efface le cookie.

| Ancien statut → nouveau | Date de début | Date de fin |
| --- | --- | --- |
| → À lire | effacée | effacée |
| → En cours | date du jour | effacée |
| → Lu (depuis À lire) | absente | date du jour |
| → Lu (depuis En cours) | conservée | date du jour |

## 5. Parcours principaux

1. **Créer un compte ou se connecter** : nom affiché, email et mot de passe ; la session est conservée au rechargement de la page.
2. **Consulter** : voir les livres de la bibliothèque active en cartes, filtrer par statut (Tous, À lire, En cours, Lus) et lire les compteurs.
3. **Gérer ses bibliothèques** : choisir la bibliothèque active, en créer une nouvelle, la renommer ou la supprimer après confirmation. Seules ses propres bibliothèques apparaissent.
4. **Chercher** : une recherche globale sur le titre, l'auteur, l'ISBN, la description, le type et les tags de la bibliothèque active.
5. **Ajouter manuellement** : titre, auteur, ISBN, type, statut initial, tags et description dans la bibliothèque active.
6. **Ajouter par recherche** : chercher un livre par titre, auteur ou ISBN et préremplir le formulaire depuis le résultat choisi.
7. **Ouvrir une fiche** : couverture, titre, auteur, type, ISBN, description, tags, statut, dates, note et avis.
8. **Changer de statut** : passer un livre de À lire à En cours puis à Lu, ou revenir en arrière.
9. **Noter et annoter** : attribuer une note de 1 à 5 et rédiger un avis.
10. **Modifier** : corriger le titre, l'auteur, l'ISBN, le type, les tags ou la description.
11. **Retirer** : supprimer un livre de sa bibliothèque après confirmation.
12. **Se déconnecter** : fermer la session et revenir à l'écran de connexion.

## 6. Écrans attendus

- **Connexion / inscription** : écran dédié, formulaire sobre et accessible. En création de compte, le nom affiché et la confirmation du mot de passe sont demandés.
- **Carnet — bibliothèque active** : en-tête avec la marque, le compte connecté et la déconnexion ; sélecteur de bibliothèque et actions « Nouvelle bibliothèque », « Renommer », « Supprimer » ; titre de la bibliothèque active, synthèse, filtres de statut, recherche globale et grille de cartes. Chaque carte montre la couverture, le titre, l'auteur, le type, le statut et un aperçu des tags.
- **Dialogue de bibliothèque** : fenêtre modale sobre pour créer ou renommer une bibliothèque, avec validation et message d'erreur si le nom existe déjà.
- **Fiche d'un livre** : panneau latéral sur desktop, plein écran sur mobile : couverture, titre, auteur, type, ISBN, description, tags, statut, note, avis, dates et actions.
- **Formulaire d'ajout / de modification** : fenêtre modale sobre et accessible ; en ajout, un bloc de recherche par titre, auteur ou ISBN précède les champs manuels.
- **États vides** : aucune bibliothèque, bibliothèque vide, filtre sans résultat, recherche sans résultat.

## 7. Hors périmètre de la v1

Prêts et emprunts, retards, achats, reventes, bénéfice, emplacements et positionnement dans le stock, amendes, réservations, partage de bibliothèques, rôles administrateur, gestion centralisée des comptes, invitations, vérification d'email, réinitialisation de mot de passe, authentification externe, import/export, codes-barres, films, jeux et musique, fonctionnalités sociales.

## 8. Évolutions possibles

Ajouter d'autres fournisseurs de métadonnées (Google Books, autres bibliothèques nationales…), un repli BnF pour les recherches titre/auteur, ou un stockage local des couvertures, statut « abandonné », historique des relectures, tags hiérarchisés, objectifs de lecture, import/export, autres médias, partage contrôlé de bibliothèques, rôles administrateur, gestion du profil et du mot de passe par l'utilisateur, invitations. Ces ajouts ne doivent pas remettre en cause la simplicité du parcours principal ni le cloisonnement des bibliothèques.

## 9. Hypothèses à confirmer

- v1 centrée sur les livres (romans, BD, mangas, essais) ;
- trois statuts de lecture, sans « abandonné » ;
- auteur, ISBN, tags, description et couverture facultatifs ;
- tags libres, normalisés en minuscules et sans doublons ;
- la recherche globale inclut la description et les tags, dans la limite de la bibliothèque active ;
- l'ajout par ISBN/recherche utilise Open Library, avec un repli BnF pour les ISBN ; en cas d'indisponibilité des deux, la saisie manuelle reste le repli ;
- une seule date de début et de fin (pas d'historique de relecture) ;
- comptes locaux avec inscription libre, sans vérification d'email ni réinitialisation de mot de passe dans cette version ;
- chaque bibliothèque appartient à un seul utilisateur ; aucun partage ni rôle administrateur ;
- tous les utilisateurs sont gestionnaires de leurs propres bibliothèques ;
- une bibliothèque par défaut « Mon carnet » est créée avec chaque compte ;
- les livres existants sans bibliothèque sont repris par le premier compte créé ;
- suppression définitive d'un livre, et suppression en cascade des livres d'une bibliothèque supprimée ;
- pas de prêts ni de gestion de stock.

## 10. Implémentation actuelle

- Types, constantes et libellés : `src/domain/types.ts`
- Règles de comptes et de bibliothèques : `src/domain/accounts.ts`
- Règles pures des livres : `src/domain/library.ts` (création, modification, statuts, note, avis, tags, recherche globale, résumé)
- Tests : `src/domain/library.test.ts`, `src/domain/accounts.test.ts`
- API HTTP : `src/server/` — Fastify, validation Zod, persistance SQLite, comptes locaux (`accounts/`), bibliothèques (`libraries/`), livres (`books/`), fournisseurs Open Library et BnF (`metadata/`)
- Sécurité : hachage scrypt des mots de passe, sessions opaques stockées hachées, cookie `HttpOnly`/`SameSite=Lax`/`Secure` en production
- Interface : `src/web/` (React + Vite), avec écran de connexion, sélecteur de bibliothèque et gestion des bibliothèques
- Maquette de référence : `design/carnet.html`
- Tests d'intégration : Vitest (domaine, API, composants) et Playwright (E2E, dont cloisonnement entre deux comptes)

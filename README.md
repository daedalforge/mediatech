# Mediatech

[![CI](https://github.com/daedalforge/mediatech/actions/workflows/ci.yml/badge.svg)](https://github.com/daedalforge/mediatech/actions/workflows/ci.yml)
[![Deploy production](https://github.com/daedalforge/mediatech/actions/workflows/deploy.yml/badge.svg)](https://github.com/daedalforge/mediatech/actions/workflows/deploy.yml)

Carnet de lecture multi-comptes : suivre ce que l'on lit, ce que l'on a lu et ce que l'on veut lire ensuite. Chaque utilisateur possède ses propres bibliothèques et peut en partager certaines avec d'autres comptes locaux. Le projet repart d'un socle neuf et reste volontairement simple.

## Vision

Mediatech répond à trois questions simples : **Qu'est-ce que je lis en ce moment ? Qu'est-ce que j'ai déjà lu ? Qu'est-ce que je veux lire ensuite ?**

La v1 est centrée sur les livres (romans, BD, mangas, essais) et sur le statut de lecture. L'objectif est un outil personnel, lisible et agréable, sans gestion d'achats, de reventes ou de stock, avec un suivi simple des prêts et des emprunts. Plusieurs comptes locaux peuvent cohabiter sur la même installation ; ils ne voient les bibliothèques d'un autre que si son propriétaire les y a invités.

## Périmètre de la v1

- **Comptes locaux** : inscription, connexion, déconnexion et session persistante (email + mot de passe haché, aucun fournisseur externe) ;
- **Bibliothèques** : plusieurs bibliothèques par utilisateur, avec création, renommage et suppression ; le propriétaire peut y inviter d'autres comptes locaux. Les membres voient et complètent les livres ; chacun conserve son statut, ses dates, sa note et son avis. La liste réunit les livres de toutes les bibliothèques accessibles ; chaque bibliothèque est la racine de ses emplacements et se gère via le dialogue Bibliothèques (desktop) ou Réglages (mobile), sans sélecteur de liste. Chaque compte choisit sa bibliothèque par défaut, y compris une bibliothèque partagée, présélectionnée à l'ajout d'un livre ;
- **Livres** : titre, auteur, ISBN, description et couverture optionnelles ;
- **Suggestions de saisie** : dans les formulaires d'ajout et de modification, les champs titre, auteur et ISBN proposent les valeurs déjà présentes dans la bibliothèque de destination quand la saisie correspond (casse, accents et ponctuation ignorés) ; la description ne propose pas de suggestion ;
- **Tags** : étiquettes libres (type, catégorie, genre, envie…), communes à toutes les bibliothèques accessibles au compte et normalisées, incluses dans la recherche ; les types de livres (roman, bd, manga, essai, autre) sont des tags comme les autres ; dans le formulaire, la saisie affiche les tags de toutes les bibliothèques accessibles, sélectionne celui qui correspond ou crée un nouveau tag ; depuis Réglages › Tags, les tags peuvent être renommés, fusionnés ou retirés sans supprimer de livre ;
- **Statut de lecture** : À lire, En cours, Lu, modifiable directement depuis la carte, la liste ou la fiche ;
- **Note et avis** : note de 1 à 5 et avis libre, optionnels ;
- **Dates** : ajout, début et fin de lecture, mises à jour automatiquement ;
- **Prêts et emprunts** : suivre les livres prêtés à quelqu'un (à récupérer) et les livres empruntés à quelqu'un (à rendre), avec le nom libre de la personne, la date du prêt, le retour prévu et le retour effectif ; un seul prêt en cours par livre, historique des prêts rendus conservé, état « en cours », « en retard » ou « rendu », section Prêt dans la fiche, badge sur les cartes et la liste, filtre par prêt et compteurs dans le résumé ; les personnes n'ont pas besoin de compte, leurs noms sont suggérés à partir de l'historique et des membres de la bibliothèque ;
- **Recherche globale** : titre, auteur, ISBN, description, tags, bibliothèque, emplacement et personne du prêt en cours, dans toutes les bibliothèques accessibles et combinable avec les filtres ;
- **Liste Épure & « En ce moment »** : bandeau compact « En ce moment » en tête de liste (carrousel horizontal sur mobile, bouton 1-clic « Terminé ✓ »), barre de contrôle unifiée (`LibraryControls`) réunissant recherche directe, bouton « Filtres » sans débordement horizontal et pilules 1-clic (`Tous`, `En cours`, `À lire`, `Lus`, `Prêts`), tiroir/feuille de filtres avancés et de tri (`FilterDialog`), vignettes compactes, fiche livre à deux onglets (*Ma lecture* avec sauvegarde automatique de l'avis, *Exemplaire & prêt* avec emplacement et prêt inline), et espace **Réglages** unifié à cinq onglets sans modales empilées (Bibliothèques avec fiche de statistiques détaillées, Emplacements en arborescence inline, Tags, Partage et Apparence) ;
- **Interface mobile — trois espaces et thèmes** : sous 640 px, un bandeau illustré du carnet au ratio 168 / 104, affiché en entier, défile avec la liste tandis que le titre, les compteurs « livres · bibliothèques », la recherche et l'ajout en icône + restent dans une couche fixe au-dessus, lisible et cliquable ; des cartes compactes sur une seule colonne, réutilisant la carte du web en plus petit, remettent les livres dans le premier écran ; la liste compacte reste disponible, tous les filtres (statut et emplacement compris), la recherche, le tri et la vue sont regroupés dans une feuille, une barre basse fixe donne Carnet · Bibliothécaire · Réglages, et les bibliothèques, le compte, les emplacements, les tags, les membres et invitations, l'installation et les thèmes (dans Apparence) passent par Réglages ;
- **Thèmes** : Carnet, Clair, Sombre et Hiver, avec une illustration d'en-tête propre à chacun et des tokens de couleur dédiés ; des thèmes personnels peuvent être créés depuis Clair ou Sombre avec un accent. Le thème se choisit dans Réglages › Apparence, s'applique à l'application (en-tête mobile, en-tête desktop et surfaces) et est mémorisé par compte côté serveur, avec un cache local ;
- **Fiche non bloquante** : sur desktop, cliquer sur un autre livre bascule la fiche sans la fermer ; un clic en dehors, Échap ou le bouton « Fermer la fiche » la referme ; plein écran sur mobile ;
- **Le bibliothécaire** : assistant conversationnel qui cherche dans toutes les bibliothèques accessibles au compte connecté, avec son propre suivi de lecture, et dans les catalogues externes (BnF, Open Library, Google Books) pour les livres absents ; les résultats externes sont marqués « Hors bibliothèque », sourcés et ajoutables via le formulaire prérempli, la bibliothèque par défaut étant présélectionnée. Il peut analyser un indice (personnage, intrigue, genre), proposer des titres candidats et ne montrer que les notices réellement vérifiées dans les catalogues. Questions au clavier ou à la voix via le navigateur, et sur iOS par enregistrement puis transcription serveur (Whisper configurable, sans stockage de l'audio) pour contourner la limite WebKit ; réponses sourcées par les livres réels, avis et notes personnelles jamais envoyés au fournisseur IA. Un fournisseur IA compatible OpenAI peut être configuré pour rédiger les réponses ; sans clé ou en cas de panne, une réponse locale reste disponible. Le réglage de déploiement `ASSISTANT_AI_ENABLED=false` coupe toute l'IA payante — rédaction, transcription iOS et photo de description — tout en conservant le bibliothécaire local (voir [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). Le panneau est latéral sur desktop et plein écran sur mobile, avec historique en mémoire et bouton « Effacer » ;
- **Ajout par recherche** : recherche par titre, auteur ou ISBN ; pour un ISBN, la BnF est interrogée en priorité pour toutes les informations (titre, auteur, tags, description, y compris les notices indexées seulement en ISBN-10), Open Library complétant les champs manquants et servant de repli ; quand la notice BnF d'une édition n'a pas de résumé, celui d'une autre édition du même tome de la même série est utilisé ; à défaut, Google Books est interrogé (API officielle avec `GOOGLE_BOOKS_API_KEY` si configurée, sinon ViewAPI puis page Google Books), puis son flux Atom public pour retrouver une autre édition du même ouvrage (notamment numérique) qui porte la description, y compris lorsque le prénom de l'auteur y est abrégé en initiales ; à défaut de description Google Books, la description d'une autre édition du même ouvrage dans Open Library est reprise, en préférant la même langue (elle peut donc être dans une autre langue) ; les recherches titre/auteur passent par Open Library, puis par la BnF en repli si Open Library échoue ou ne trouve rien ; préremplissage du formulaire (description quand elle est disponible, série et collection ajoutées aux tags, titre préfixé par la série pour un ISBN), saisie manuelle possible si les services sont indisponibles ;
- **Livre déjà présent à l'ajout** : le formulaire d'ajout compare le titre et l'ISBN saisis, scannés ou préremplis aux livres de la bibliothèque de destination ; un même ISBN valide (ISBN-10 et ISBN-13 équivalents) ou un même titre normalisé (casse, accents, ponctuation et espaces ignorés) déclenche un encart non bloquant qui liste au plus trois livres existants avec leur auteur, leur ISBN et le motif, puis disparaît dès que la saisie ne correspond plus ;
- **Informations manquantes à la demande** : dans les formulaires d'ajout et de modification, un seul bouton « Rechercher les informations manquantes » complète l'auteur, les tags, la description et la couverture à partir de l'ISBN, ou du titre et de l'auteur, sans jamais écraser les valeurs saisies ; la fiche propose le même bouton à côté de « Changer la couverture » quand l'auteur, les tags ou la description manque, et l'enregistre directement sans ouvrir le formulaire d'édition ; le bouton est masqué quand ces informations sont renseignées, dans les formulaires comme dans la fiche ; la couverture n'est recherchée que par ISBN ; un message indique les informations récupérées, l'absence de résultat ou une panne du fournisseur ;
- **Photo de description** : quand un modèle de vision est configuré (`ASSISTANT_VISION_MODEL`, même clé et URL de base que le fournisseur IA, par exemple `qwen3-vl-30b-a3b` sur OVHcloud) et que l'IA n'est pas coupée (`ASSISTANT_AI_ENABLED`), les formulaires d'ajout et de modification proposent « Photographier la description » (caméra arrière sur mobile) et « Choisir une photo » ; la photo est redimensionnée et recompressée dans le navigateur, le texte extrait remplit la description (tronquée à 700 caractères), que l'utilisateur relit et peut corriger ou rétablir ; l'image n'est ni stockée ni journalisée. Sans modèle de vision, ces actions n'apparaissent pas ;
- **Formulaires résilients** : les modales de saisie ne se ferment que par un bouton explicite (pas par Échap, le retour arrière ni le clic extérieur) et désactivent leurs boutons de fermeture pendant l'enregistrement ; le formulaire de livre conserve son brouillon dans la session du navigateur et rouvre la modale après un rechargement accidentel (retour de l'appareil photo) ; un nouveau scan d'ISBN en ajout efface les métadonnées du livre précédent avant la nouvelle recherche ;
- **Application sur téléphone** : Mediatech est une application web progressive (PWA) installable sur Android, iOS et ordinateur depuis le navigateur ; une fois installée, elle s'ouvre en mode autonome avec son icône sur l'écran d'accueil, et le service worker permet de lancer la coquille hors ligne sans mettre les données en cache ;
- **Scan de l'ISBN** : depuis l'ajout d'un livre, scanner le code-barres du livre avec la caméra arrière ; l'ISBN est validé (EAN-13 978/979), la caméra est arrêtée dès la détection, la recherche de métadonnées est lancée et le formulaire est prérempli. Si un seul résultat correspond, il est appliqué automatiquement ; un ISBN peut aussi être saisi à la main en repli ;
- **Couvertures** : récupération automatique par ISBN à l'ajout (dès qu'un ISBN valide est saisi) et rattrapage manuel, via le service Couvertures du Catalogue général de la BnF, puis Open Library Cover, puis Google Books (API officielle avec clé optionnelle `GOOGLE_BOOKS_API_KEY`, puis ViewAPI sans clé, puis flux Atom public pour la vignette d'une autre édition du même ouvrage) ; une source indisponible est ignorée et les suivantes sont essayées automatiquement ; téléchargement, validation et cache serveur dans SQLite avec provenance et date ; téléversement manuel d’une image (JPEG, PNG, WebP ou GIF, 2 Mo maximum) comme repli dans le formulaire et la fiche, y compris sans ISBN ; sur mobile, l'action « Prendre une photo » ouvre directement l'appareil photo (caméra arrière) à côté du choix d'une image existante ; une image de plus de 2 Mo est redimensionnée et recompressée dans le navigateur avant l'envoi ; crédit BnF dans la fiche ; couverture de repli si aucune image n’est disponible ; les livres antérieurs à la migration `v9` sont complétés une fois automatiquement (auteur, description, tags, couverture manquants) au démarrage ;
- **Emplacements physiques** : la bibliothèque est la racine de l'arborescence Bâtiment › Salle › Étagère, propre à chaque bibliothèque et partagée avec ses membres ; un livre peut être rangé à n'importe quel niveau dès son ajout ou sa modification, ou rester « Non rangé » ; filtre par bibliothèque, bâtiment, salle ou étagère (sous-niveaux inclus), recherche et tri par emplacement ; gestion de l'arbre avec ajout, renommage et suppression sans supprimer les livres.
- **Suppression** d'un livre.

Les achats, reventes, rôles administrateur et applications natives publiées sur l'App Store ou le Play Store ne font pas partie du périmètre actuel. Le partage se fait uniquement avec des comptes locaux existants, sans envoi d'e-mail ni rôle de lecture seule. Les règles, concepts et parcours sont décrits dans [docs/BUSINESS.md](docs/BUSINESS.md).

## Design

La direction retenue est un carnet de lecture calme et sobre. Elle est désormais implémentée dans l'application React (`src/web/`) : cartes, vraies couvertures, tags, recherche globale, fiche et ajout par recherche. La liste des livres adopte la direction **B — Rayonnage** : rail de filtres sombre et persistant, palettes sobres et collection au premier plan ; cette évolution reste fidèle à l'esprit du carnet. La liste réunit tous les livres des bibliothèques accessibles, sans sélecteur de bibliothèque, et chaque bibliothèque est la racine du filtre et de la gestion des emplacements. La maquette autonome [design/carnet.html](design/carnet.html) reste la référence pour le carnet ; [design/liste-livres.html](design/liste-livres.html) a guidé la direction B de la liste. Pour mobile, la coque de la direction **A — Liste d'abord** de [design/mobile.html](design/mobile.html) a d'abord posé les **cartes compactes sur une seule colonne par défaut** (la liste compacte reste disponible) ; la coque **Espaces et thèmes** de [design/espaces-themes.html](design/espaces-themes.html) la remplace désormais : en-tête du carnet illustré par le thème, recherche et ajout en icône +, barre basse Carnet · Bibliothécaire · Réglages, et thèmes choisis dans Réglages › Apparence. Les thèmes Carnet, Clair, Sombre et Hiver, les thèmes personnels et leurs illustrations sont implémentés ; les préférences sont enregistrées par compte. La direction **A — Le bibliothécaire** de [design/assistant.html](design/assistant.html) est retenue et implémentée : panneau de conversation, clavier et voix du navigateur, réponses sourcées, ouverture des fiches et recherche complémentaire dans les catalogues externes pour les livres absents. La recherche de métadonnées de ces maquettes est simulée localement. L'index, le mode d'emploi et les partis pris sont dans [design/index.html](design/index.html) et [design/README.md](design/README.md). Les explorations précédentes sont archivées dans `design/archive/`.

## Sur téléphone (Android et iOS)

Mediatech n'a pas besoin d'être publiée dans l'App Store ou le Play Store : elle s'installe directement depuis le navigateur du téléphone. Sur mobile, l'application ouvre la liste des livres en premier (direction A) ; l'action « Installer l'application » est dans Réglages. Sur desktop, elle est dans la barre d'actions. Elle utilise l'invite native du navigateur quand elle existe, sinon elle affiche les consignes d'ajout à l'écran d'accueil.

- **iPhone et iPad** : ouvrir Mediatech dans Safari, toucher le bouton **Partager**, puis **Sur l'écran d'accueil**.
- **Android** : ouvrir Mediatech dans Chrome, toucher le menu **⋮**, puis **Installer l'application** ou **Ajouter à l'écran d'accueil**.
- **Ordinateur** : dans Chrome ou Edge, utiliser l'icône d'installation de la barre d'adresse.

L'application installée se lance en mode autonome et se comporte comme une application. Le lancement hors ligne est possible pour la coquille ; les bibliothèques, les livres et les couvertures nécessitent toujours le réseau et la session. La caméra et le service worker demandent HTTPS : la production et `localhost` sont conformes.

Le scan d'ISBN se trouve dans **Ajouter un livre** : le bouton « Scanner l'ISBN avec la caméra », qui reçoit le focus initial à l'ouverture pour ne pas déclencher le clavier virtuel, ouvre la caméra arrière, lit le code-barres EAN-13 dans n'importe quel sens (horizontal, vertical ou à l'envers) et lance la recherche de métadonnées. Aucune image n'est envoyée au serveur ; si la caméra est indisponible, l'ISBN se saisit dans le même dialogue. Safari et les autres navigateurs iOS ne fournissant pas l'API `BarcodeDetector`, le décodage est assuré par le décodeur ZXing (`@zxing/browser` et `@zxing/library`), chargé uniquement à l'ouverture du scanner.

Un ISBN déjà présent dans la bibliothèque de destination est signalé dans le formulaire d'ajout dès que le scan aboutit, comme pour une saisie manuelle du titre ou de l'ISBN.

## État du projet

- [x] Reset du dépôt et socle TypeScript strict
- [x] Domaine recentré sur le suivi de lecture, testé (`src/domain/`)
- [x] CI GitHub Actions
- [x] Maquette sobre et interactive du carnet de lecture
- [x] Socle applicatif TypeScript (React/Vite, Fastify, SQLite, tests)
- [x] API livres, interface React, recherche de métadonnées et tests E2E
- [x] Comptes locaux, bibliothèques personnelles et isolation des données entre utilisateurs
- [x] Partage de bibliothèques : membres, invitations par e-mail et suivi de lecture personnel par membre
- [x] Bibliothèque par défaut propre au compte, y compris vers une bibliothèque partagée
- [x] Types de livres unifiés dans les tags (migration additive des données existantes)
- [x] Localisation physique des livres : arborescence Bâtiment › Salle › Étagère, filtre, recherche, tri et gestion partagée
- [x] Prêts et emprunts : personne sans compte, échéance, historique, filtre et état en retard
- [x] Couvertures fiables : récupération par ISBN, cache serveur, action de rattrapage et téléversement manuel de secours
- [x] Couverture automatique à l'ajout, emplacement dès le formulaire et reprise des informations des livres existants
- [x] Récupération du résumé à la demande depuis les formulaires d'ajout et de modification
- [x] Formulaire : suggestions des valeurs existantes, tags en puces, couverture redimensionnée sous 2 Mo, prise de photo Android/iOS et filtres unifiés dans le panneau dédié (desktop et mobile)
- [x] Google Books comme troisième source de résumé (API officielle ou ViewAPI/page)
- [x] Liste façon Rayonnage : filtres par facettes, tri, vues grille/liste et préférences locales
- [x] Application installable sur Android et iOS (PWA) et scan de l'ISBN à la caméra avec repli manuel
- [x] Le bibliothécaire : assistant conversationnel sur toutes les bibliothèques accessibles et les catalogues externes, voix du navigateur, réponses sourcées, ajout prérempli, fournisseur IA optionnel et repli local
- [x] Liste unifiée de toutes les bibliothèques accessibles : bibliothèques racines des emplacements, filtre et gestion par bibliothèque, choix de la bibliothèque de destination à l'ajout
- [x] Formulaires résilients : brouillon de livre conservé après rechargement, modales verrouillées pendant la saisie et nouveau scan d'ISBN reparti d'une fiche vierge
- [x] CI complète, image Docker, workflow de déploiement Fly.io et accès protégé optionnel
- [x] Production Fly.io active sur [`mediatech.daedalforge.fr`](https://mediatech.daedalforge.fr), avec CI de déploiement automatique

## Stack actuelle

- TypeScript strict, ESM, Node.js >= 22.22.2, npm.
- **Front** : React 19 + Vite + TypeScript (SPA).
- **Back** : Fastify 5 + TypeScript. En production, le même serveur sert le front compilé et l'API JSON.
- **Base** : SQLite locale (`better-sqlite3`), fichier persistant.
- **Tests** : Vitest + Testing Library (domaine, API, composants), Playwright (E2E) et axe-core ; l'image Docker est construite et testée en CI.
- **Application installable et scan** : manifeste, icônes et service worker dans `public/` ; le décodeur ZXing (`@zxing/browser` et `@zxing/library`) est chargé à la demande côté navigateur pour le scan, sans dépendance serveur supplémentaire.
- **Accès** : comptes locaux (email + mot de passe, session par cookie) ; Basic Auth optionnel en production via `APP_PASSWORD` comme protection externe.

```
src/domain/   règles métier pures et testables
src/server/   API Fastify, configuration, accès aux données
src/web/      interface React
src/test/     configuration de test partagée
e2e/          tests de bout en bout Playwright
docs/         compréhension du métier
design/       maquette du carnet et archives de design
public/       manifeste PWA, icônes, service worker et polices
Dockerfile    image de production
fly.toml      configuration Fly.io
```

## Commandes

```bash
npm ci                  # installe les dépendances (ou npm install)
npm run dev             # front Vite (5173) + API Fastify (3000)
npm run typecheck       # vérifie les types du serveur et du front
npm run build           # construit le front et le serveur vers dist/
npm start               # sert le build de production
npm test                # tests domaine, serveur et composants (Vitest)
npm run test:coverage   # tests avec couverture
npm run test:e2e        # tests navigateur Playwright (npx playwright install chromium au préalable)
```

Documentation utile : [règles métier](docs/BUSINESS.md), [API HTTP](docs/API.md), [déploiement](docs/DEPLOYMENT.md), [design](design/README.md) et [workflow](PLAYBOOK.md).

## Déploiement

Le déploiement **Fly.io** est actif : une seule Machine Node, un volume SQLite, image Docker, région `fra`, accès protégé par Basic Auth et comptes locaux. La production répond sur [mediatech.daedalforge.fr](https://mediatech.daedalforge.fr) (et [mediatech-daedalforge.fly.dev](https://mediatech-daedalforge.fly.dev)). La CI vérifie les types, les tests, la couverture, les E2E et l'image ; après une CI verte sur `main`, le workflow `Deploy production` déploie automatiquement. Les étapes de bootstrap, le coût et l'exploitation sont détaillés dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

> La carte bancaire Fly n'est pas encore enregistrée : l'hébergement repose sur le crédit de bienvenue. Pour le maintenir durablement, ajouter une carte dans Fly Billing (5 $/mois de crédit) ; sinon Fly peut arrêter la Machine. Voir [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Secrets et variables requis**

| Où | Nom | Rôle |
| --- | --- | --- |
| GitHub secret | `FLY_API_TOKEN` | Jeton de déploiement Fly, limité à l'app. |
| GitHub variable | `FLY_DEPLOY_ENABLED` | `true` sur ce dépôt ; active les déploiements automatiques. |
| GitHub variable | `FLY_APP_URL` | Fixée à `https://mediatech.daedalforge.fr` pour le smoke test ; optionnelle si l'app garde l'URL Fly. |
| GitHub variable (option) | `FLY_APP_NAME` | Utile si l'app Fly ne s'appelle pas `mediatech-daedalforge`. |
| Fly secrets | `APP_PASSWORD`, `APP_USERNAME` | Protection Basic Auth (obligatoire en production, en complément des comptes locaux) ; mot de passe d'au moins 8 caractères. |
| Fly resources | application `mediatech-daedalforge`, volume `mediatech_data` | `fly.toml` monte le volume sur `/data`. |

La production et l'automatisation sont déjà configurées pour ce dépôt. Pour recréer un environnement, le bootstrap complet (application, volume, secrets, jeton, variable) est décrit dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Les comptes locaux sont créés depuis l'écran d'inscription. Sur une base existante, le premier compte créé reprend les livres de l'ancien carnet unique dans sa bibliothèque « Mon carnet ». Garder `APP_PASSWORD` actif pendant cette transition empêche qu'un visiteur crée le premier compte à votre place. Le cookie de session est `Secure` en production ; `SESSION_COOKIE_SECURE=false` ne doit servir qu'aux tests HTTP locaux.

Pour partager une bibliothèque, son propriétaire ouvre le dialogue « Bibliothèques » (desktop) ou Réglages (mobile), puis « Partager » sur la bibliothèque concernée, et invite l'adresse e-mail d'un compte local existant. L'invitation apparaît dans le carnet de la personne invitée, qui peut l'accepter ou la refuser. Chaque membre a son propre suivi de lecture ; le propriétaire gère les membres, le nom et la suppression de la bibliothèque. Chaque compte peut désigner n'importe quelle bibliothèque accessible, y compris partagée, comme bibliothèque par défaut : c'est elle qui est présélectionnée à l'ajout d'un livre.

## Contribuer

Le processus (issues, branches, PR, tests, design) est décrit dans [PLAYBOOK.md](PLAYBOOK.md). Les agents qui travaillent sur le dépôt commencent par [AGENTS.md](AGENTS.md).

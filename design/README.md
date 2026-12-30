# Design — Mediatech

La direction retenue est **Carnet** : un carnet de lecture personnel, simple et sobre. Le périmètre métier (comptes locaux, bibliothèques personnelles, livres, statut À lire / En cours / Lu, note et avis, tags, recherche globale) est décrit dans [docs/BUSINESS.md](../docs/BUSINESS.md). La direction est désormais implémentée dans l'application React (`src/web/`), qui ajoute les écrans de connexion et de gestion des bibliothèques ; cette maquette autonome reste la référence visuelle du carnet.

## Ouvrir

- **Page d'entrée** : [index.html](index.html)
- **Maquette interactive** : [carnet.html](carnet.html)
- **Liste des livres** : [liste-livres.html](liste-livres.html) — trois directions comparées ; la direction **B — Rayonnage** est retenue et implémentée
- **Localisation des livres** : [emplacements.html](emplacements.html) — ranger un livre par bâtiment, salle et étagère ; maquette implémentée
- **Mobile** : [mobile.html](mobile.html) — trois directions pour remettre la liste des livres dans le premier écran ; la coque de la direction **A — Liste d'abord** a été retenue et implémentée, puis remplacée par la coque **Espaces et thèmes** ([espaces-themes.html](espaces-themes.html)) avec des cartes compactes sur une seule colonne par défaut
- **Le bibliothécaire à la voix** : [assistant.html](assistant.html) — assistant vocal et RAG sur les livres de la bibliothèque ; trois directions comparées, la direction **A — Le bibliothécaire** étant retenue et implémentée
- **Espaces, réglages et thèmes** : [espaces-themes.html](espaces-themes.html) — navigation mobile en trois espaces, réglages par sujet et thèmes par compte ; Carnet, Clair, Sombre et Hiver
- **En-tête mobile fixe** : [header-fixe.html](header-fixe.html) — maquette de référence : le titre et les actions restent fixes au-dessus du bandeau illustré, qui défile avec la liste
- **Refonte UI/UX — Épure (+ En ce moment)** : [refonte-ux.html](refonte-ux.html) compare trois directions (**A — Épure** : [refonte-a-epure.html](refonte-a-epure.html), **B — Salon** : [refonte-b-salon.html](refonte-b-salon.html), **C — Studio** : [refonte-c-studio.html](refonte-c-studio.html)) ; la direction **A — Épure** enrichie du bandeau compact « En ce moment » et de la gestion fine dans Réglages est retenue et implémentée dans `src/web/`
- **Archives** : [archive/](archive/) — anciennes explorations (prêts, achats, reventes, stock), conservées pour l'historique mais abandonnées.

`carnet.html` est un fichier autonome : CSS, JavaScript, polices et couvertures de démonstration sont intégrés, aucune installation, aucun serveur et aucune requête réseau. Il s'ouvre directement dans un navigateur récent. Les données de démonstration vivent en mémoire : un rechargement de la page restaure l'état initial, comme le bouton « Réinitialiser la démo ». Les évolutions retenues pour la liste, la localisation et le mobile sont, elles, implémentées dans l'application React (`src/web/`).

## Ce que couvre la maquette

- **Une seule vue** : en-tête, titre, synthèse dynamique, onglets de statut (Tous, À lire, En cours, Lus) avec compteurs, recherche globale et grille de cartes ;
- **Cartes** : chaque livre a sa carte (couverture, titre, auteur, type, tags et statut), entièrement cliquable au clavier ; la grille passe de 4 à 3 puis 2 colonnes selon la largeur ;
- **Recherche globale** : titre, auteur, ISBN, type, description et tags ; insensible à la casse et aux accents ; les ISBN sont trouvés avec ou sans tirets ;
- **Tags** : étiquettes libres (catégorie, genre, envie…), normalisées (minuscules, sans doublons), visibles sur les cartes et la fiche, éditables dans le formulaire et incluses dans la recherche ;
- **Fiche d'un livre** : panneau latéral sur desktop, plein écran sur mobile : couverture, titre, auteur, type, ISBN, description, tags, statut à trois options, note de 1 à 5, avis, dates et actions ;
- **Formulaire d'ajout / de modification** : titre obligatoire ; auteur, ISBN, tags et description facultatifs ; type (Roman, BD, Manga, Essai, Autre) ; statut initial ; validation accessible ;
- **Ajout par recherche** : en mode ajout, un bloc « Rechercher un livre » cherche par titre, auteur ou ISBN dans un petit catalogue local de démonstration (1984, Fahrenheit 451, La Peste, La Servante écarlate, Le Hobbit) et préremplit le formulaire. La récupération réelle auprès d'un service externe n'est pas branchée ;
- **Actions** : ajouter, modifier, changer de statut, noter, effacer la note, écrire un avis, retirer un livre, rechercher, filtrer, réinitialiser la démo ;
- **États vides** : filtre sans résultat, recherche sans résultat, carnet vide ;
- **Règles de statut** : le passage à « En cours » date le début, « Lu » date la fin, « À lire » efface les dates, et une relecture depuis « Lu » redémarre la date de début. La note et l'avis sont conservés.

La démonstration contient 12 livres : **4 à lire, 2 en cours, 6 lus**. Les livres sans couverture ajoutés manuellement reçoivent une couverture de repli générée en CSS.

## La liste des livres — direction B retenue

[liste-livres.html](liste-livres.html) compare trois directions pour la liste des livres à partir du même jeu de données : 13 livres dans une bibliothèque partagée avec Camille et 4 livres dans un carnet privé. La direction **B — Rayonnage** a été retenue et implémentée dans `src/web/` (rail de filtres, facettes, tri, vues et préférences locales). La maquette reste la référence visuelle et couvre :

- le sélecteur de bibliothèques (privée ou partagée) et l’entrée « Partager » avec membres, invitation par e-mail et retrait d’un membre ;
- les filtres par statut, type, tags et note, avec compteurs, puces de filtres actifs et états vides ;
- le tri (ajout, titre, auteur, type, note, lecture récente) et le choix entre grille et liste à en-têtes triables ;
- la recherche globale, la fiche d’un livre et le repli de couverture lorsqu’elle manque.

| Direction | Parti pris |
| --- | --- |
| **A — Carnet** | L’évolution la plus fidèle : même typographie et même papier, hiérarchie plus calme, filtres plus lisibles et couvertures plus grandes. |
| **B — Rayonnage** | Les facettes s’installent dans un rail sombre et persistent à l’écran ; la collection prend le premier rôle. La direction la plus affirmée. |
| **C — Index** | La liste dense et les en-têtes triables passent devant, avec une vue grille en complément. Pensée pour les bibliothèques qui grandissent. |

Les décisions produit couvertes par la maquette — suivi personnel par membre, rôles, invitations et cache des couvertures — ont été traitées dans les issues #41, #42 et #44. La présente maquette reste un artefact de conception ; l’implémentation vit dans `src/web/`.

Le fichier est autonome : polices, couvertures, styles et script sont intégrés, sans aucune requête réseau. Le tri et la vue choisis sont mémorisés dans `localStorage` ; les données de démonstration restent en mémoire. Vérifications effectuées : de 320 à 1440 px sans débordement horizontal, captures desktop et mobile, audit axe sans violation, et parcours rejoués (filtres, combinaisons, effacement, recherche, tri d'en-tête, vues, changement de bibliothèque, invitation, retrait d'un membre, fiche, notes).

## La liste d'abord — maquette mobile

[mobile.html](mobile.html) est une maquette autonome du carnet sur mobile, cadrée à 390 × 844 px. Elle part d'une mesure de l'application actuelle avec 13 livres : à cette taille, la liste commence à 811 px, le premier livre à 817 px et la première carte mesure 431 px. Dans un navigateur mobile, rien de la liste n'est visible au premier écran.

La maquette compare trois directions interactives :

| Direction | Parti pris | Ce qu'elle change |
| --- | --- | --- |
| **A — Liste d'abord** | En-tête compact, onglets de statut collants, recherche et filtres dans une feuille, ajout en pastille flottante, lignes compactes. | La liste commence à 101 px ; le premier livre est visible sans défiler. Direction recommandée. |
| **B — Carnet de poche** | Barre du bas Livres / Ajouter / Réglages, grille de couvertures par défaut. | L'ajout et les réglages sont au pouce ; la liste reste dans le premier écran. |
| **C — Recherche d'abord** | Champ de recherche toujours visible, liste en lignes compactes. | La recherche reste disponible en permanence ; la liste commence à 157 px. |

La coque de la direction **A — Liste d'abord** a été retenue et implémentée dans l'application React : barre compacte, feuille unique Rechercher et filtrer, ajout en pastille flottante et feuilles Bibliothèques et Réglages. Elle est désormais remplacée par la coque **Espaces et thèmes** de [espaces-themes.html](espaces-themes.html) : en-tête illustré par le thème, ajout en icône +, barre basse Carnet · Bibliothécaire · Réglages et thèmes dans Réglages › Apparence. Dans l'application, les livres s'affichent désormais par défaut en **cartes compactes sur une seule colonne**, réutilisant la carte du web en plus petit ; la liste en lignes compactes reste disponible. Évolution ultérieure : tous les filtres — statut, emplacement, tags, note, informations et prêt — sont réunis dans le panneau de filtres à gauche sur desktop et dans la feuille mobile ; les onglets de statut collants et la barre d'emplacements de la maquette ne sont plus rendus au-dessus de la liste. Le desktop conserve son en-tête et son rail de filtres ; l'API et les règles métier ne changent pas ; la vue mobile est mémorisée séparément. La maquette reste la référence visuelle et le document de comparaison des trois directions.

Les trois directions de la maquette conservent les onglets de statut, la recherche, les filtres, le tri, le choix grille/liste, la fiche, le changement de statut depuis la liste et la réinitialisation des filtres au changement de bibliothèque. La gestion de la bibliothèque passe par son nom (choix et gestion) et par Réglages (compte, emplacements, installation). Le formulaire d'ajout et les écrans de partage et d'emplacements sont simplifiés dans la maquette ; les formulaires complets et les actions de retrait restent ceux de l'application. Aucune règle métier ni route API n'est modifiée. L'évolution implémentée depuis ne remplace plus la liste par la bibliothèque choisie et est décrite plus bas.

Le fichier est autonome : polices, couvertures, styles, script et capture de l'application actuelle sont intégrés, sans aucune requête réseau. Le tri et la vue sont mémorisés dans `localStorage` ; les données de démonstration restent en mémoire. Vérifications effectuées : de 320 à 1440 px sans débordement horizontal, audit axe (WCAG A et AA) sans violation sur la page et les feuilles principales, focus piégé dans les feuilles et rendu au déclencheur, et 57 vérifications de parcours (onglets, recherche, filtres, tri, vues, fiche, statut, note, ajout, bibliothèques, réglages, connexion).

## Le bibliothécaire à la voix

[assistant.html](assistant.html) explore un assistant nourri par les livres de la bibliothèque : on décrit une envie à la voix ou au clavier, il retrouve les livres concernés, explique pourquoi il les propose et cite leur fiche, leur statut et leur emplacement. L’idée est traitée dans l’issue #114, l’implémentation dans l’issue #120 et la recherche hors bibliothèque dans l’issue #122 ; aucune API, aucun schéma et aucune dépendance ne sont modifiés par cette maquette.

Elle compare trois directions :

| Direction | Parti pris | Ce qu'elle change |
| --- | --- | --- |
| **A — Le bibliothécaire** | Panneau de conversation à côté de la bibliothèque, voix et réponses sourcées. | Le plus complet pour chercher, expliquer et préciser ; sur mobile, le panneau devient une feuille plein écran. |
| **B — Dans la recherche** | Champ de recherche naturelle avec micro, résultats dans la liste existante. | Changement minimal et familier, sans historique de conversation. |
| **C — Pistes de lecture** | Page de chemins proposés à partir du fonds : court ce soir, pile À lire, autour d’un auteur. | Fait découvrir et redécouvrir ce que l’on possède sans attendre une question. |

La direction **A — Le bibliothécaire** est retenue et implémentée dans l’application React (`src/web/`) : panneau latéral sur desktop, plein écran sur mobile, dictée et lecture par les API vocales du navigateur, et sur iOS enregistrement puis transcription serveur lorsque le modèle est configuré, réponses sourcées et ouverture des fiches. L’implémentation étend la portée à **toutes les bibliothèques accessibles** au compte connecté, avec son propre suivi de lecture, et aux **catalogues externes** (BnF, Open Library, Google Books) pour les livres absents ; la maquette autonome reste la référence visuelle.

Le prototype :

- met en scène 14 livres de démonstration, avec statut, note, tags, emplacement, prêt en cours et note personnelle ;
- recherche localement dans ces livres avec des critères (auteur, statut, genre, longueur, ambiance, lieu, mots-clés) puis compose une réponse à partir des seuls titres retenus ;
- simule la dictée : un clic sur « Parler » saisit une requête d’exemple, l’écrit dans le champ et lance la recherche. La lecture « Écouter la réponse » utilise les voix du navigateur quand elles sont disponibles ;
- ouvre la fiche de démonstration d’un livre depuis une carte ou depuis la bibliothèque ;
- inclut un bouton « Effacer » pour réinitialiser la conversation et un rappel permanent du périmètre (« Cherche dans Mon carnet · 14 livres »).

Ce que la maquette ne promet pas : elle n’héberge pas de modèle de langage (la Machine Fly de 512 Mo ne le permettrait pas), n’envoie rien à un fournisseur externe et ne propose aucun livre hors de la bibliothèque. L’implémentation ajoute un fournisseur IA **optionnel** (`ASSISTANT_API_KEY`, `ASSISTANT_MODEL`, `ASSISTANT_API_BASE_URL`), jamais activé sans configuration, ainsi qu’un repli local, et une recherche hors bibliothèque dans les catalogues publics pour les livres absents ; les avis et notes personnelles ne sont jamais envoyés.

Le fichier est autonome : polices, styles et script sont intégrés, sans ressource externe chargée ; la dictée est simulée et les données restent en mémoire. Vérifications effectuées : 320–1440 px sans débordement horizontal, audit axe (WCAG A et AA) sans violation sur les trois directions, parcours rejoués (requêtes d’exemple, dictée simulée, effacement, fiche, recherche naturelle, pistes) et absence d’erreur JavaScript.

## Espaces, réglages et thèmes

[espaces-themes.html](espaces-themes.html) propose une nouvelle coque pour le carnet, d’abord sur mobile, puis dans un aperçu web. La proposition est traitée dans l’issue #142, puis implémentée dans l’application React par l’issue #154 : thèmes et illustrations d’en-tête (issues #146 et #150), navigation en trois espaces, réglages réorganisés et préférences de thème stockées par compte dans SQLite (`user_theme_preferences`, migration `v11`). Les règles métier des livres, bibliothèques et emplacements ne changent pas ; l’API gagne les routes `GET` et `PUT /api/preferences/theme`.

Elle compare trois modèles de navigation :

| Direction | Parti pris | Ce qu'elle change |
| --- | --- | --- |
| **A — Trois espaces** | Barre basse Carnet · Bibliothécaire · Réglages, thème choisi dans Réglages › Apparence. | La liste reste centrale ; le bibliothécaire et les réglages deviennent des destinations visibles et accessibles au pouce. Direction retenue et implémentée. |
| **B — Tiroir latéral** | Un bouton menu ouvre Bibliothécaire et Réglages dans un tiroir. | La liste est très dégagée, mais les deux espaces sont moins découvrables. |
| **C — Onglets en haut** | Onglets Carnet et Bibliothécaire, réglages dans une feuille. | Plus visible qu’un tiroir, mais les onglets prennent le premier écran et quittent la zone du pouce. |

La direction **A** est retenue et implémentée. Le bibliothécaire quitte l’en-tête de la liste et gagne son propre écran. Réglages regroupe les bibliothèques, les emplacements, les tags et les membres et invitations. La gestion des utilisateurs reste celle du produit : des membres et des invitations par bibliothèque, sans annuaire global. Le bouton flottant « Ajouter » disparaît : l’ajout devient une icône seule avec un plus, placée dans l’en-tête juste après la recherche. Le web reprend ce principe avec le plus à côté du champ de recherche du rail.

Les thèmes sont liés au compte, pas à l’appareil. Le sélecteur de compte de la démo permet de vérifier ce lien : Camille et Alex retrouvent chacun leur thème et leurs thèmes personnels. **Carnet** reste le thème actuel. **Clair** et **Sombre** sont les deux bases, l’une claire et l’autre sombre. **Hiver** est une proposition saisonnière. Chaque thème porte sa propre illustration : un fauteuil de lecture pour Carnet, une fenêtre lumineuse pour Clair, un livre sous une lampe pour Sombre et un paysage de sapins enneigés pour Hiver. Sur mobile, cette illustration remplit un bandeau au ratio 168 / 104, sur toute la largeur, qui défile avec la liste ; le titre, les compteurs et les actions sont dans une couche fixe au-dessus, hors du flux, transparente sur l’image au repos et protégée par un fond flou au défilement. La barre basse reste fixe. Le web la garde en vignette dans l’en-tête de page. Les thèmes personnels reprennent l’image de leur base. Le choix du thème vit dans Réglages › Apparence, sans bouton permanent dans le header ; l’écran permet de choisir, de créer un thème personnel à partir de Clair ou de Sombre, de le modifier, de le supprimer et d’annuler la suppression. Le web reprend la navigation, les réglages par sujet et la sélection des thèmes du compte ; le créateur de thème y est renvoyé à la maquette mobile.

Le fichier est autonome : polices, styles, script et illustrations SVG des thèmes sont intégrés, sans requête réseau. Le thème actif et les thèmes personnels de la démo sont conservés dans `localStorage` pour survivre à un rechargement ; dans l’application, ils sont stockés côté serveur par compte. Vérifications effectuées : 320–1440 px sans débordement horizontal, ajout en icône dans l’en-tête mobile et près de la recherche web, aucun bouton flottant et aucun bouton de thème dans le header, en-tête mobile sans débordement à 320, 360 et 390 px avec illustration en fond sur toute la largeur et toute la hauteur, quatre illustrations distinctes reprises par les thèmes personnels, audit axe (WCAG A et AA) sans violation sur les quatre thèmes, des thèmes personnels et les écrans principaux, choix du thème depuis Réglages › Apparence, création et suppression d’un thème avec annulation, persistance par compte, absence d’erreur JavaScript.

Ce que la maquette ne simule pas : la recherche, les filtres, la fiche d’un livre, le formulaire d’ajout et les actions détaillées de gestion (créer un emplacement, renommer un tag, inviter un membre, installer l’application). Ces écrans restent représentés pour valider l’organisation ; leurs actions ne sont pas branchées. Les données de gestion sont illustratives, tandis que le sélecteur de compte sert à montrer que le thème suit l’utilisateur.

## En-tête mobile fixe

[header-fixe.html](header-fixe.html) est la maquette de référence de l’issue #164, validée puis implémentée dans l’application React par l’issue #166. Elle montre un carnet mobile à 390 × 844 px : le bandeau illustré et la liste défilent ensemble, tandis que le titre « Mon carnet », les compteurs, la recherche et l’ajout restent dans une couche fixe au-dessus de l’image. Au repos, cette couche est transparente sur l’illustration ; au défilement, un fond protecteur apparaît pour garder le texte lisible et les boutons cliquables. La barre basse reste fixe. La maquette permet de comparer Carnet et Hiver, de faire défiler le contenu et de vérifier que les actions restent cliquables.

## La localisation des livres

[emplacements.html](emplacements.html) montre comment ranger physiquement un livre et le retrouver : une arborescence **Bâtiment › Salle › Étagère**, partagée avec les membres de la bibliothèque. La maquette a été implémentée dans `src/web/` et reste la référence visuelle. Un livre peut être placé sur une étagère, dans une salle, dans un bâtiment, ou rester « Non rangé ». La maquette couvre :

- l’affichage de l’emplacement sur les cartes et la fiche d’un livre, avec un état « Non rangé » ;
- le filtre par emplacement (un bâtiment inclut ses salles et étagères, une salle inclut ses étagères), le raccourci « Non rangés », la recherche par lieu et le tri par emplacement ;
- le dialogue « Déplacer » qui permet de choisir n’importe quel niveau ou « Non rangé » ;
- la gestion de l’arbre : créer, renommer et supprimer bâtiments, salles et étagères ; supprimer un emplacement détache les livres sans les supprimer.

Le fichier est autonome : polices, couvertures, styles et script sont intégrés, sans requête réseau. Vérifications effectuées : 320–1440 px sans débordement, contexte tactile, audit axe sans violation, et parcours rejoués (filtre par niveau, recherche par lieu, tri, déplacement vers une étagère ou « Non rangé », création/renommage/suppression, validation des doublons, fermeture de dialogues empilés).

Évolution implémentée dans l'application : les bibliothèques accessibles ne sont plus un sélecteur qui change la liste. Une seule liste réunit tous leurs livres ; la bibliothèque est la racine du filtre d'emplacement et du dialogue de gestion (bibliothèque › bâtiment › salle › étagère), les chemins des livres commencent par leur bibliothèque, et le formulaire d'ajout choisit la bibliothèque de destination. La maquette `emplacements.html` conserve l'arborescence historique à trois niveaux et le sélecteur de bibliothèque ; l'application React fait foi pour cette évolution.

Les décisions de localisation — plan par bibliothèque, affectation à un bâtiment ou à une salle, vocabulaire « Salle », droits des membres, suppression et recherche par lieu — ont été traitées dans les issues #46 et #47. La maquette reste un artefact de conception ; l’implémentation vit dans `src/web/`.

## Direction visuelle

- **Calme et éditoriale** : fond papier clair, surfaces blanches, encre profonde et une seule couleur d'accent. La direction B — Rayonnage, retenue pour la liste, déploie un rail sombre vert forêt, un accent vert et des touches de laiton dans l'espace de travail ; les statuts restent des touches discrètes (neutre pour À lire, ambre pour En cours, vert pour Lu), toujours accompagnées d'une icône et d'un libellé.
- **Typographie** : Instrument Serif pour le titre de page, les titres de livres et les grands nombres ; Instrument Sans pour l'interface et les formulaires. Deux familles seulement.
- **Couvertures** : vraies couvertures pour les livres de démonstration et le catalogue de recherche ; repli procédural (palette sourde, initiale en serif) pour les livres sans couverture. Aucune requête réseau.
- **Mise en page** : colonne centrale d'environ 1000 px, beaucoup de blanc, hairlines discrètes, aucune ombre lourde, aucun verre, aucun dégradé, aucune forme décorative.
- **Mouvement** : transitions discrètes (ouverture de la fiche, dialogues, retours visuels), neutralisées par `prefers-reduced-motion`.
- **Responsive** : grille de cartes et filtres lisibles de 320 px à 1440 px ; fiche plein écran et dialogue adapté sur mobile.
- **Accessibilité** : lien d'évitement, hiérarchie de titres, onglets et panneaux ARIA, labels explicites, focus visible, dialogues avec focus piégé et fermeture par Échap, retours au focus, annonces `aria-live`.

## Ce qui a été abandonné

Les prêts et emprunts, achats, reventes, emplacements de stockage, le tableau de bord multi-vues et les thèmes visuels précédents, remplacés par la proposition [Espaces et thèmes](espaces-themes.html). Les tags ne sont plus hors périmètre : ils reviennent sous une forme simple et libre. Les explorations correspondantes dans [archive/](archive/) ne décrivent plus le produit.

## Vérifications effectuées

- 29 parcours fonctionnels existants rejoués dans Chrome headless, plus 46 vérifications dédiées aux couvertures réelles, aux tags, à la recherche globale (description, tag, ISBN, type), à l'ajout par recherche et à l'ajout manuel.
- Audit automatisé axe (WCAG A et AA) sans violation en desktop et en mobile, y compris avec la fiche, le formulaire d'ajout, les résultats de recherche et le formulaire de modification ouverts.
- Aucun débordement horizontal de 320 px à 1440 px ; grille vérifiée en 4, 3 puis 2 colonnes.
- Aucune requête réseau externe ; polices et couvertures intégrées et chargées.
- Captures relues en desktop et en mobile, y compris la fiche et les formulaires.

## Couvertures de démonstration

Les couvertures de démonstration sont issues d'Open Library (`covers.openlibrary.org`) et les ISBN associés proviennent de ses notices. Elles sont intégrées dans la maquette uniquement pour juger du rendu ; en production, elles seront remplacées par les visuels fournis par l'API de métadonnées ou par l'utilisateur.

## Polices et licences

Polices de la maquette actuelle : Instrument Serif et Instrument Sans. Elles sont intégrées dans les fichiers HTML et distribuées sous SIL Open Font License. Les licences des polices de la maquette et des archives sont dans [licenses/](licenses/).

## Suite

`carnet.html` reste un artefact de conception autonome, pas le code de production. L'application réelle (React/Vite, Fastify, SQLite, recherche Open Library avec repli BnF pour les ISBN, tests) vit dans `src/` ; les évolutions produit (déploiement, sécurité, nouveaux fournisseurs de métadonnées) suivent le workflow du dépôt.

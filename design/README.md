# Design — Mediatech

La direction retenue est **Carnet** : un carnet de lecture personnel, simple et sobre. Le périmètre métier (comptes locaux, bibliothèques personnelles, livres, statut À lire / En cours / Lu, note et avis, tags, recherche globale) est décrit dans [docs/BUSINESS.md](../docs/BUSINESS.md). La direction est désormais implémentée dans l'application React (`src/web/`), qui ajoute les écrans de connexion et de gestion des bibliothèques ; cette maquette autonome reste la référence visuelle du carnet.

## Ouvrir

- **Page d'entrée** : [index.html](index.html)
- **Maquette interactive** : [carnet.html](carnet.html)
- **Archives** : [archive/](archive/) — anciennes explorations (prêts, achats, reventes, stock), conservées pour l'historique mais abandonnées.

`carnet.html` est un fichier autonome : CSS, JavaScript, polices et couvertures de démonstration sont intégrés, aucune installation, aucun serveur et aucune requête réseau. Il s'ouvre directement dans un navigateur récent. Les données de démonstration vivent en mémoire : un rechargement de la page restaure l'état initial, comme le bouton « Réinitialiser la démo ».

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

## Direction visuelle

- **Calme et éditoriale** : fond papier clair `#F6F5F1`, surface blanche, encre `#1D1F1B`, une seule couleur d'accent bleu encre `#2F4A63` ; les statuts sont des touches discrètes (neutre pour À lire, ambre pour En cours, vert pour Lu), toujours accompagnées d'une icône et d'un libellé.
- **Typographie** : Instrument Serif pour le titre de page, les titres de livres et les grands nombres ; Instrument Sans pour l'interface et les formulaires. Deux familles seulement.
- **Couvertures** : vraies couvertures pour les livres de démonstration et le catalogue de recherche ; repli procédural (palette sourde, initiale en serif) pour les livres sans couverture. Aucune requête réseau.
- **Mise en page** : colonne centrale d'environ 1000 px, beaucoup de blanc, hairlines discrètes, aucune ombre lourde, aucun verre, aucun dégradé, aucune forme décorative.
- **Mouvement** : transitions discrètes (ouverture de la fiche, dialogues, retours visuels), neutralisées par `prefers-reduced-motion`.
- **Responsive** : grille de cartes et filtres lisibles de 320 px à 1440 px ; fiche plein écran et dialogue adapté sur mobile.
- **Accessibilité** : lien d'évitement, hiérarchie de titres, onglets et panneaux ARIA, labels explicites, focus visible, dialogues avec focus piégé et fermeture par Échap, retours au focus, annonces `aria-live`.

## Ce qui a été abandonné

Les prêts et emprunts, achats, reventes, emplacements de stockage, le tableau de bord multi-vues et les thèmes visuels précédents. Les tags ne sont plus hors périmètre : ils reviennent sous une forme simple et libre. Les explorations correspondantes dans [archive/](archive/) ne décrivent plus le produit.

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

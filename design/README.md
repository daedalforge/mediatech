# Design — Mediatech

La direction retenue est **Carnet** : un carnet de lecture personnel, simple et sobre. Le périmètre métier (livres, statut À lire / En cours / Lu, note et avis) est décrit dans [docs/BUSINESS.md](../docs/BUSINESS.md).

## Ouvrir

- **Page d'entrée** : [index.html](index.html)
- **Maquette interactive** : [carnet.html](carnet.html)
- **Archives** : [archive/](archive/) — anciennes explorations (prêts, achats, reventes, stock, tags), conservées pour l'historique mais abandonnées.

`carnet.html` est un fichier autonome : CSS, JavaScript et polices sont intégrés, aucune installation, aucun serveur et aucune requête réseau. Il s'ouvre directement dans un navigateur récent. Les données de démonstration vivent en mémoire : un rechargement de la page restaure l'état initial, comme le bouton « Réinitialiser la démo ».

## Ce que couvre la maquette

- **Une seule vue** : en-tête, titre, synthèse dynamique, onglets de statut (Tous, À lire, En cours, Lus) avec compteurs, recherche par titre ou auteur et grille de cartes ;
- **Cartes** : chaque livre a sa carte (couverture procédurale, titre, auteur, type et statut), entièrement cliquable au clavier ; la grille passe de 4 à 3 puis 2 colonnes selon la largeur ;
- **Fiche d'un livre** : panneau latéral sur desktop, plein écran sur mobile : statut à trois options, note de 1 à 5, avis, dates et actions ;
- **Formulaire d'ajout / de modification** : titre obligatoire, auteur facultatif, type (Roman, BD, Manga, Essai, Autre) et statut initial ; validation accessible ;
- **Actions** : ajouter, modifier, changer de statut, noter, effacer la note, écrire un avis, retirer un livre, rechercher, filtrer, réinitialiser la démo ;
- **États vides** : filtre sans résultat, recherche sans résultat, carnet vide ;
- **Règles de statut** : le passage à « En cours » date le début, « Lu » date la fin, « À lire » efface les dates, et une relecture depuis « Lu » redémarre la date de début. La note et l'avis sont conservés.

La démonstration contient 12 livres : **4 à lire, 2 en cours, 6 lus**.

## Direction visuelle

- **Calme et éditoriale** : fond papier clair `#F6F5F1`, surface blanche, encre `#1D1F1B`, une seule couleur d'accent bleu encre `#2F4A63` ; les statuts sont des touches discrètes (neutre pour À lire, ambre pour En cours, vert pour Lu), toujours accompagnées d'une icône et d'un libellé.
- **Typographie** : Instrument Serif pour le titre de page, les titres de livres et les grands nombres ; Instrument Sans pour l'interface et les formulaires. Deux familles seulement.
- **Couvertures procédurales** : chaque livre reçoit une couverture de carte générée en CSS (palette sourde, initiale en serif), sans image externe.
- **Mise en page** : colonne centrale d'environ 1000 px, beaucoup de blanc, hairlines discrètes, aucune ombre lourde, aucun verre, aucun dégradé, aucune forme décorative.
- **Mouvement** : transitions discrètes (ouverture de la fiche, dialogues, retours visuels), neutralisées par `prefers-reduced-motion`.
- **Responsive** : grille de cartes et filtres lisibles de 320 px à 1440 px ; fiche plein écran et dialogue adapté sur mobile.
- **Accessibilité** : lien d'évitement, hiérarchie de titres, onglets et panneaux ARIA, labels explicites, focus visible, dialogues avec focus piégé et fermeture par Échap, retours au focus, annonces `aria-live`.

## Ce qui a été abandonné

Les prêts et emprunts, achats, reventes, emplacements de stockage et tags, ainsi que le tableau de bord multi-vues et les thèmes visuels précédents. Les explorations correspondantes sont dans [archive/](archive/) et ne décrivent plus le produit.

## Vérifications effectuées

- Parcours complets rejoués dans Chrome headless : ajout avec validation, ajout sans auteur, recherche, filtres, changement de statut et dates, note, effacement de note, avis, modification, suppression, réinitialisation ; aucune erreur JavaScript ni erreur console.
- Audit automatisé axe (WCAG A et AA) sans violation en desktop et en mobile, y compris avec la fiche et le formulaire d'ajout ouverts.
- Aucun débordement horizontal de 320 px à 1440 px.
- Aucune requête réseau externe ; polices intégrées et chargées.
- Captures relues en desktop et en mobile, y compris la fiche et les formulaires.

## Polices et licences

Polices de la maquette actuelle : Instrument Serif et Instrument Sans. Elles sont intégrées dans les fichiers HTML et distribuées sous SIL Open Font License. Les licences des polices de la maquette et des archives sont dans [licenses/](licenses/).

## Suite

`carnet.html` est un artefact de conception, pas le code de production. Une fois la direction validée, l'implémentation (stack, design system partagé, persistance, tests) fera l'objet d'une nouvelle issue.

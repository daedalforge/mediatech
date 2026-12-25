# Explorations de design — Mediatech (archive)

> **Archive** — Ces explorations correspondent à un ancien périmètre de Mediatech (prêts et emprunts, achats, reventes, emplacements, tags), abandonné depuis. Elles ne sont plus la direction du projet. La maquette actuelle est décrite dans [../README.md](../README.md).

Trois propositions pour l'interface de Mediatech. La direction **B — Registre** avait été retenue et refondue en 2026–2027 (édition **Prisme**) ; les options A et C restent disponibles pour comparaison. Toutes couvrent le périmètre métier de l'époque (voir [docs/BUSINESS.md](../../docs/BUSINESS.md)).

## Ouvrir les maquettes

- **Comparateur** : [index.html](index.html)
- **A — Rayonnage** : [a-rayonnage.html](a-rayonnage.html)
- **B — Registre, édition Prisme 2026–2027 (direction retenue)** : [b-registre.html](b-registre.html)
- **C — Nocturne** : [c-nocturne.html](c-nocturne.html)

Chaque fichier est autonome : CSS, JavaScript et polices sont intégrés, aucune installation, aucun serveur et aucune requête réseau. Ouvrir directement le fichier dans un navigateur récent (Chrome, Firefox, Edge, Safari). Les données de démonstration vivent en mémoire : un rechargement de la page restaure l'état initial, de même que le bouton « Réinitialiser la démo » présent dans chaque interface. Sur la maquette B, le thème clair/sombre choisi est mémorisé dans `localStorage` (clé `mediatech-prisme-theme`) avec un repli silencieux si le stockage est indisponible.

## Refonte « Prisme » de B (2026–2027)

La structure de registre est conservée (en-tête, rail de filtres, tableau central, fiche de notice, raccourcis clavier), mais l'habillage et la mise en page ont été entièrement repensés.

- **Verre et profondeur** : panneaux translucides à flou d'arrière-plan, bords lumineux et ombres colorées, posés sur un fond papier pointillé lavande traversé de formes géométriques vives (beurre, indigo, corail, lime).
- **Typographie expressive** : Bricolage Grotesque pour les titres et les grands chiffres, Instrument Sans pour l'interface, Instrument Serif pour les titres d'œuvres et les accents éditoriaux, Geist Mono pour les références, dates et montants.
- **Couleurs dopamine** : indigo électrique pour l'action, corail pour les alertes et retards, lime pour le disponible, beurre pour la mise en vente, lilas pour les tags et les prêts.
- **Composition cadrée** : tableau de bord en tuiles colorées aux champs variés, panneaux encadrés, tableaux à en-têtes collants et totaux alignés en pied ; le langage « registre » reste lisible.
- **Couvertures procédurales** : chaque exemplaire reçoit une mini-couverture CSS/SVG générée à partir de son type et de son titre, dans le tableau comme dans la fiche ; aucune image externe.
- **Thème clair et thème sombre** : bascule accessible dans l'en-tête (rôle `switch`, `aria-checked`), contrastes vérifiés dans les deux thèmes ; le thème sombre est une variante complète, pas une inversion automatique.
- **Navigation adaptative** : en-tête flottant et onglets en pilules sur desktop, barre de navigation flottante en bas sur mobile, filtres en tiroir, fiche en feuille.
- **Mouvement** : transitions de vue, indicateur d'onglet animé, survols et pressions, dialogues et notifications animés ; tout est neutralisé par `prefers-reduced-motion`.

### Sources de veille

- [Figma — Top Web design trends for 2026](https://www.figma.com/resource-library/web-design-trends/) : typographie expressive, palettes vives, dark mode, mouvement ;
- [Squarespace Circle — The Top Design Trends in 2027](https://pros.squarespace.com/blog/design-trends) : composition « Framed », maximalisme organisé, textures et récit visuel ;
- [Google Material — Material 2026 Wrapped](https://m3.material.io/blog/2026-wrapped) : composants expressifs, formes et contrastes, mise en page adaptative.

## Périmètre fonctionnel couvert

Les trois maquettes partagent les mêmes 14 exemplaires de démonstration et le même périmètre :

- **Tableau de bord** : indicateurs calculés en direct (exemplaires, disponibles, prêts, retards, achats, ventes, bénéfice) et activités récentes ;
- **Catalogue** : recherche (titre, créateur, tag, emplacement), filtres par type, statut, tag et emplacement, tri, état vide ;
- **Fiche** : notice, tags, emplacement, statut, achat, emprunt en cours et historique, mise en vente, vente et bénéfice ;
- **Emprunts** : prêts en cours (retards en premier), historique, action Rendre ;
- **Achats** : liste des achats, total dépensé, exemplaires sans achat signalés ;
- **Reventes** : mises en vente, ventes passées, totaux encaissés et bénéfice ;
- **Rangement** : zones, étagères, cases et tags avec compteurs, cliquables pour filtrer le catalogue ;
- **Actions** : ajouter un ouvrage, prêter, rendre, mettre en vente, retirer de la vente, vendre, réinitialiser la démo ;
- **Règles métier** : statuts dérivés des données, un seul emprunt actif par exemplaire, actions impossibles désactivées avec leur raison, bénéfice = montant encaissé − frais − achat (achat inconnu compté 0 et signalé comme estimation) ;
- **Qualité** : interface française, données réalistes, focus visible, navigation clavier, modales piégées et refermables avec Échap, messages accessibles, `prefers-reduced-motion`, mise en page de 320 px à 1440 px sans débordement horizontal ;
- **Raccourcis** : `/` (recherche), `n` (ajouter), `?` (aide), neutralisés pendant la saisie.

Contrôle de cohérence commun au chargement : **14 exemplaires**, 8 disponibles, 3 empruntés dont 1 en retard, 1 en vente, 2 vendus ; achats **282,97 €**, ventes encaissées **57,00 €**, bénéfice global **−16,48 €**.

## Les trois directions

| | A — Rayonnage | B — Registre, édition Prisme | C — Nocturne |
| --- | --- | --- | --- |
| Promesse | La bibliothèque comme un lieu | Le registre de bibliothèque réinventé | Une cinémathèque à l'écran |
| Navigation | Barre latérale fixe | En-tête de verre, onglets en pilules, barre mobile | Rail d'icônes et palette de commandes |
| Catalogue | Dos de livres sur étagères, bascule en index | Registre en verre, mini-couvertures procédurales | Mur de couvertures générées en CSS/SVG |
| Fiche | Tiroir latéral, esprit fiche de catalogue | Panneau de verre permanent à partir de 1320 px | Aperçu rapide glissant |
| Ambiance | Claire, tactile, cobalt et papier froid | Lavande, indigo, corail, lime, verre dépoli | Sombre, immersive, nuit et abricot |
| Typographie | Fraunces, Work Sans, JetBrains Mono | Bricolage Grotesque, Instrument Sans, Instrument Serif, Geist Mono | Syne, Manrope |

### A — Rayonnage

Le catalogue se lit d'abord comme un rangement : les exemplaires sont regroupés par zone et étagère, représentés par des dos colorés cliquables. Un bascule vers l'index (cartes) offre une lecture plus classique. La fiche s'ouvre dans un tiroir latéral (feuille sur mobile) avec les actions contextuelles. Le tableau de bord associe le grand total de la collection, une étagère de répartition par type, les prêts en cours et les comptes.

### B — Registre, édition Prisme 2026–2027 (direction retenue)

En-tête de verre flottant, rail de filtres et d'emplacements, registre central et fiche de notice à droite sur grand écran ; tableau de bord en tuiles colorées ; barre de navigation mobile et filtres en tiroir. Les tableaux Emprunts, Achats et Reventes alignent leurs colonnes et calculent leurs totaux en pied. La fiche de notice est l'élément signature : couverture procédurale, titre en Instrument Serif, statut, sections courtes et actions contextuelles. Les modes clair et sombre sont accessibles depuis l'en-tête. Sur mobile, la fiche devient une feuille.

### C — Nocturne

Un rail latéral minimal, un mur de couvertures et un aperçu rapide qui glisse pour montrer la fiche et ses actions. La palette de commandes (`Ctrl K` / `⌘ K`, bouton visible, `/`) retrouve une œuvre, une vue ou une action au clavier. Le tableau de bord est éditorial : un grand bloc « En ce moment » pour les prêts et les retards, puis les chiffres de la collection.

## Vérifications effectuées

- Parcours complets rejoués dans Chrome headless sur les trois maquettes, dont la refonte Prisme : ajouter, prêter, rendre, mettre en vente, retirer, vendre, rechercher, filtrer, basculer le thème, réinitialiser ;
- aucun message d'erreur JavaScript ni erreur console au chargement et pendant les parcours ;
- audit automatisé axe (WCAG A et AA) sans violation sur les vues initiales desktop et mobile ; B a été contrôlée en clair et en sombre ;
- aucun débordement horizontal à 320, 360, 390, 1024 et 1440 px ;
- aucun appel réseau externe au chargement ; polices intégrées ;
- captures relues en desktop et mobile pour chaque option.

## Polices et licences

Polices utilisées : Fraunces, Work Sans et JetBrains Mono (A et comparateur) ; Bricolage Grotesque, Instrument Sans, Instrument Serif et Geist Mono (B, édition Prisme) ; Syne et Manrope (C). Elles sont intégrées dans les fichiers HTML et distribuées sous SIL Open Font License ; les textes de licence sont dans [../licenses/](../licenses/).

## Suite

Ces fichiers sont des artefacts de conception, pas le code de production. Une fois la refonte B validée, l'implémentation (stack, système de design partagé, backend, tests) fera l'objet d'une nouvelle issue.

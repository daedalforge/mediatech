# Explorations de design — Mediatech

Trois propositions pour l'interface de Mediatech, le gestionnaire de bibliothèque personnelle. Elles couvrent le même périmètre métier (voir [docs/BUSINESS.md](../docs/BUSINESS.md)) et sont conçues pour être comparées avant de lancer l'implémentation.

## Ouvrir les maquettes

- **Comparateur** : [index.html](index.html)
- **A — Rayonnage** : [a-rayonnage.html](a-rayonnage.html)
- **B — Registre** : [b-registre.html](b-registre.html)
- **C — Nocturne** : [c-nocturne.html](c-nocturne.html)

Chaque fichier est autonome : CSS, JavaScript et polices sont intégrés, aucune installation, aucun serveur et aucune requête réseau. Ouvrir directement le fichier dans un navigateur récent (Chrome, Firefox, Edge, Safari). Les données de démonstration vivent en mémoire : un rechargement de la page restaure l'état initial, de même que le bouton « Réinitialiser la démo » présent dans chaque interface.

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
- **Qualité** : interface française, données réalistes, focus visible, navigation clavier, modales piégées et refermables avec Échap, messages accessibles, `prefers-reduced-motion`, mise en page de 320 px à 1440 px sans débordement horizontal.

Contrôle de cohérence commun au chargement : **14 exemplaires**, 8 disponibles, 3 empruntés dont 1 en retard, 1 en vente, 2 vendus ; achats **282,97 €**, ventes encaissées **57,00 €**, bénéfice global **−16,48 €**.

## Les trois directions

| | A — Rayonnage | B — Registre | C — Nocturne |
| --- | --- | --- | --- |
| Promesse | La bibliothèque comme un lieu | Le carnet de bord d'une collection | Une cinémathèque à l'écran |
| Navigation | Barre latérale fixe | Bandeau et onglets | Rail d'icônes et palette de commandes |
| Catalogue | Dos de livres sur étagères, bascule en index | Registre tabulaire dense | Mur de couvertures générées en CSS/SVG |
| Fiche | Tiroir latéral, esprit fiche de catalogue | Panneau latéral permanent à partir de 1320 px | Aperçu rapide glissant |
| Ambiance | Claire, tactile, cobalt et papier froid | Sage, dense, encre verte et filets assumés | Sombre, immersive, nuit et abricot |
| Typographie | Fraunces, Work Sans, JetBrains Mono | Archivo, Newsreader, JetBrains Mono | Syne, Manrope |

### A — Rayonnage

Le catalogue se lit d'abord comme un rangement : les exemplaires sont regroupés par zone et étagère, représentés par des dos colorés cliquables. Un bascule vers l'index (cartes) offre une lecture plus classique. La fiche s'ouvre dans un tiroir latéral (feuille sur mobile) avec les actions contextuelles. Le tableau de bord associe le grand total de la collection, une étagère de répartition par type, les prêts en cours et les comptes.

### B — Registre

Un bandeau supérieur, un rail de filtres et d'emplacements, un registre central et une fiche de notice à droite sur grand écran. Les tableaux Emprunts, Achats et Reventes alignent leurs colonnes et calculent leurs totaux en pied. Les raccourcis `/` (recherche), `n` (ajouter) et `?` (aide) sont disponibles hors saisie. Sur mobile, la fiche devient une feuille et les filtres un tiroir.

### C — Nocturne

Un rail latéral minimal, un mur de couvertures et un aperçu rapide qui glisse pour montrer la fiche et ses actions. La palette de commandes (`Ctrl K` / `⌘ K`, bouton visible, `/`) retrouve une œuvre, une vue ou une action au clavier. Le tableau de bord est éditorial : un grand bloc « En ce moment » pour les prêts et les retards, puis les chiffres de la collection.

## Vérifications effectuées

- Parcours complets rejoués dans Chrome headless sur les trois maquettes : ajouter, prêter, rendre, mettre en vente, retirer, vendre, rechercher, filtrer, réinitialiser ;
- aucun message d'erreur JavaScript ni erreur console au chargement et pendant les parcours ;
- audit automatisé axe (WCAG A et AA) sans violation sur les vues initiales, en 1440 × 1000 et 390 × 844 ;
- aucun débordement horizontal à 320, 360, 390 et 1440 px ;
- captures relues en desktop et mobile pour chaque option.

## Polices et licences

Les polices utilisées sont : Fraunces, Work Sans, JetBrains Mono, Archivo, Newsreader, Syne et Manrope. Elles sont intégrées dans les fichiers HTML et distribuées sous SIL Open Font License ; les textes de licence sont dans [licenses/](licenses/).

## Suite

Ces fichiers sont des artefacts de conception, pas le code de production. Une fois la direction retenue, l'implémentation (stack, système de design partagé, backend, tests) fera l'objet d'une nouvelle issue.

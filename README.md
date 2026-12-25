# Mediatech

Carnet de lecture personnel : suivre ce que l'on lit, ce que l'on a lu et ce que l'on veut lire ensuite. Le projet repart d'un socle neuf et reste volontairement simple.

## Vision

Mediatech répond à trois questions simples : **Qu'est-ce que je lis en ce moment ? Qu'est-ce que j'ai déjà lu ? Qu'est-ce que je veux lire ensuite ?**

La v1 est centrée sur les livres (romans, BD, mangas, essais) et sur le statut de lecture. L'objectif est un outil personnel, lisible et agréable, sans gestion de prêts, d'achats, de reventes ou de stock.

## Périmètre de la v1

- **Livres** : titre, auteur, ISBN, type (Roman, BD, Manga, Essai, Autre), description et couverture optionnelles ;
- **Tags** : étiquettes libres (catégorie, genre, envie…), normalisées et incluses dans la recherche ;
- **Statut de lecture** : À lire, En cours, Lu ;
- **Note et avis** : note de 1 à 5 et avis libre, optionnels ;
- **Dates** : ajout, début et fin de lecture, mises à jour automatiquement ;
- **Recherche globale** : titre, auteur, ISBN, type, description et tags, avec filtres par statut ;
- **Ajout par recherche** : recherche par titre, auteur ou ISBN avec préremplissage du formulaire (interface de démonstration ; la récupération externe n'est pas encore branchée) ;
- **Suppression** d'un livre.

Les prêts, achats, reventes et emplacements ne font plus partie du périmètre. Les règles, concepts et parcours sont décrits dans [docs/BUSINESS.md](docs/BUSINESS.md).

## Design

La direction retenue est un carnet de lecture calme et sobre : [design/carnet.html](design/carnet.html). La maquette montre désormais de vraies couvertures, des tags, une recherche globale et un ajout par recherche (titre, auteur ou ISBN, simulé localement). L'index, le mode d'emploi et les partis pris sont dans [design/index.html](design/index.html) et [design/README.md](design/README.md). Les explorations précédentes sont archivées dans `design/archive/`.

## État du projet

- [x] Reset du dépôt et socle TypeScript strict
- [x] Domaine recentré sur le suivi de lecture, testé (`src/domain/`)
- [x] CI GitHub Actions
- [x] Maquette sobre et interactive du carnet de lecture
- [ ] Implémentation de l'application (stack à décider après validation du design)

## Stack actuelle

- TypeScript strict, ESM, Node.js >= 22, npm.
- Aucune dépendance d'exécution pour l'instant.
- Tests avec le lanceur intégré de Node (`node:test`).

```
src/domain/   règles métier pures et testables
docs/         compréhension du métier
design/       maquette du carnet et archives de design
```

## Commandes

```bash
npm ci            # installe les dépendances (ou npm install)
npm run typecheck # vérifie les types
npm run build     # compile vers dist/
npm test          # compile puis exécute les tests
```

## Contribuer

Le processus (issues, branches, PR, tests, design) est décrit dans [PLAYBOOK.md](PLAYBOOK.md). Les agents qui travaillent sur le dépôt commencent par [AGENTS.md](AGENTS.md).

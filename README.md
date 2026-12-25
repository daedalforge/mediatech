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
- [x] Socle applicatif TypeScript (React/Vite, Fastify, SQLite, tests)
- [ ] API livres, interface complète et déploiement

## Stack actuelle

- TypeScript strict, ESM, Node.js >= 22.22.2, npm.
- **Front** : React 19 + Vite + TypeScript (SPA).
- **Back** : Fastify 5 + TypeScript. En production, le même serveur sert le front compilé et l'API JSON.
- **Base** : SQLite locale (`better-sqlite3`), fichier persistant.
- **Tests** : Vitest + Testing Library (domaine, API, composants) et Playwright (E2E).

```
src/domain/   règles métier pures et testables
src/server/   API Fastify, configuration, accès aux données
src/web/      interface React
src/test/     configuration de test partagée
e2e/          tests de bout en bout Playwright
docs/         compréhension du métier
design/       maquette du carnet et archives de design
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
npm run test:e2e        # tests navigateur Playwright
```

## Contribuer

Le processus (issues, branches, PR, tests, design) est décrit dans [PLAYBOOK.md](PLAYBOOK.md). Les agents qui travaillent sur le dépôt commencent par [AGENTS.md](AGENTS.md).

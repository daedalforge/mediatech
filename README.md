# Mediatech

[![CI](https://github.com/daedalforge/mediatech/actions/workflows/ci.yml/badge.svg)](https://github.com/daedalforge/mediatech/actions/workflows/ci.yml)
[![Deploy production](https://github.com/daedalforge/mediatech/actions/workflows/deploy.yml/badge.svg)](https://github.com/daedalforge/mediatech/actions/workflows/deploy.yml)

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
- **Ajout par recherche** : recherche par titre, auteur ou ISBN via Open Library, avec repli BnF pour les ISBN introuvables ; préremplissage du formulaire, saisie manuelle possible si les services sont indisponibles ;
- **Suppression** d'un livre.

Les prêts, achats, reventes et emplacements ne font plus partie du périmètre. Les règles, concepts et parcours sont décrits dans [docs/BUSINESS.md](docs/BUSINESS.md).

## Design

La direction retenue est un carnet de lecture calme et sobre. Elle est désormais implémentée dans l'application React (`src/web/`) : cartes, vraies couvertures, tags, recherche globale, fiche et ajout par recherche. La maquette autonome [design/carnet.html](design/carnet.html) reste la référence visuelle ; sa recherche de métadonnées est simulée localement. L'index, le mode d'emploi et les partis pris sont dans [design/index.html](design/index.html) et [design/README.md](design/README.md). Les explorations précédentes sont archivées dans `design/archive/`.

## État du projet

- [x] Reset du dépôt et socle TypeScript strict
- [x] Domaine recentré sur le suivi de lecture, testé (`src/domain/`)
- [x] CI GitHub Actions
- [x] Maquette sobre et interactive du carnet de lecture
- [x] Socle applicatif TypeScript (React/Vite, Fastify, SQLite, tests)
- [x] API livres, interface React, recherche de métadonnées et tests E2E
- [x] CI complète, image Docker, workflow de déploiement Fly.io et accès protégé optionnel
- [x] Production Fly.io active sur [`mediatech.daedalforge.fr`](https://mediatech.daedalforge.fr), avec CI de déploiement automatique

## Stack actuelle

- TypeScript strict, ESM, Node.js >= 22.22.2, npm.
- **Front** : React 19 + Vite + TypeScript (SPA).
- **Back** : Fastify 5 + TypeScript. En production, le même serveur sert le front compilé et l'API JSON.
- **Base** : SQLite locale (`better-sqlite3`), fichier persistant.
- **Tests** : Vitest + Testing Library (domaine, API, composants), Playwright (E2E) et axe-core ; l'image Docker est construite et testée en CI.
- **Accès** : public par défaut ; Basic Auth optionnel en production via `APP_PASSWORD`.

```
src/domain/   règles métier pures et testables
src/server/   API Fastify, configuration, accès aux données
src/web/      interface React
src/test/     configuration de test partagée
e2e/          tests de bout en bout Playwright
docs/         compréhension du métier
design/       maquette du carnet et archives de design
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

Le déploiement **Fly.io** est actif : une seule Machine Node, un volume SQLite, image Docker, région `fra`, accès protégé par Basic Auth. La production répond sur [mediatech.daedalforge.fr](https://mediatech.daedalforge.fr) (et [mediatech-daedalforge.fly.dev](https://mediatech-daedalforge.fly.dev)). La CI vérifie les types, les tests, la couverture, les E2E et l'image ; après une CI verte sur `main`, le workflow `Deploy production` déploie automatiquement. Les étapes de bootstrap, le coût et l'exploitation sont détaillés dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

> La carte bancaire Fly n'est pas encore enregistrée : l'hébergement repose sur le crédit de bienvenue. Pour le maintenir durablement, ajouter une carte dans Fly Billing (5 $/mois de crédit) ; sinon Fly peut arrêter la Machine. Voir [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Secrets et variables requis**

| Où | Nom | Rôle |
| --- | --- | --- |
| GitHub secret | `FLY_API_TOKEN` | Jeton de déploiement Fly, limité à l'app. |
| GitHub variable | `FLY_DEPLOY_ENABLED` | `true` sur ce dépôt ; active les déploiements automatiques. |
| GitHub variable | `FLY_APP_URL` | Fixée à `https://mediatech.daedalforge.fr` pour le smoke test ; optionnelle si l'app garde l'URL Fly. |
| GitHub variable (option) | `FLY_APP_NAME` | Utile si l'app Fly ne s'appelle pas `mediatech-daedalforge`. |
| Fly secrets | `APP_PASSWORD`, `APP_USERNAME` | Protection Basic Auth (optionnelle mais recommandée) ; mot de passe d'au moins 8 caractères. |
| Fly resources | application `mediatech-daedalforge`, volume `mediatech_data` | `fly.toml` monte le volume sur `/data`. |

La production et l'automatisation sont déjà configurées pour ce dépôt. Pour recréer un environnement, le bootstrap complet (application, volume, secrets, jeton, variable) est décrit dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Contribuer

Le processus (issues, branches, PR, tests, design) est décrit dans [PLAYBOOK.md](PLAYBOOK.md). Les agents qui travaillent sur le dépôt commencent par [AGENTS.md](AGENTS.md).

# Mediatech

Gestionnaire de bibliothèque personnelle : cataloguer, ranger, prêter, acheter et revendre ses livres et médias. Le projet repart d'un socle neuf ; l'ancienne application a été retirée.

## Vision

Mediatech répond à une question simple : **qu'est-ce que je possède, où est-ce rangé, à qui est-ce prêté, combien cela m'a-t-il coûté et combien cela m'a-t-il rapporté ?**

À terme, l'outil doit pouvoir servir une médiathèque (plusieurs collections, plusieurs usagers). La première version reste volontairement centrée sur une bibliothèque personnelle.

## Périmètre de la v1

- **Catalogue** : livres, BD/mangas, films, jeux, magazines, musique ; recherche et filtres.
- **Rangement** : emplacement structuré (zone › étagère › case) et tags libres.
- **Emprunts** : prêts en cours, retards, retours, historique.
- **Achats** : date, prix, provenance ; total dépensé.
- **Reventes** : mise en vente, vente, frais, bénéfice.
- **Tableau de bord** : synthèse de la collection et des prêts.

Les règles, concepts et parcours sont décrits dans [docs/BUSINESS.md](docs/BUSINESS.md).

## État du projet

- [x] Reset du dépôt et socle TypeScript strict
- [x] Modèle de domaine initial testé (`src/domain/`)
- [x] CI GitHub Actions
- [ ] Choix du design (trois propositions interactives à venir dans `design/`)
- [ ] Implémentation de l'application (stack à décider après le choix du design)

## Stack actuelle

- TypeScript strict, ESM, Node.js >= 22, npm.
- Aucune dépendance d'exécution pour l'instant.
- Tests avec le lanceur intégré de Node (`node:test`).

```
src/domain/   règles métier pures et testables
docs/         compréhension du métier
design/       maquettes interactives (à venir)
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

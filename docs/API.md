# API HTTP — Mediatech

L'API est servie par Fastify sous `/api`. En production, le même serveur sert aussi l'interface React compilée.

## Accès protégé (optionnel)

Si la variable d'environnement `APP_PASSWORD` est définie (8 caractères minimum), toutes les routes — API et fichiers statiques — exigent un HTTP Basic Auth, avec `APP_USERNAME` comme utilisateur (défaut : `mediatech`). Seul `/api/health` reste public pour les healthchecks. Une requête non authentifiée reçoit `401` avec `WWW-Authenticate` et `{ "error": "Authentification requise." }`. Sans `APP_PASSWORD`, l'accès reste public (par défaut en développement et en CI). Voir [DEPLOYMENT.md](DEPLOYMENT.md).

## Format des erreurs

Toutes les erreurs API ont la forme `{ "error": "message lisible" }` et un code HTTP adapté : `400` (données invalides), `401` (authentification requise quand elle est activée), `404` (livre ou route introuvable), `500` (erreur interne masquée), `502` (fournisseur de métadonnées indisponible).

## Livre

```json
{
  "id": "uuid",
  "title": "Dune",
  "author": "Frank Herbert",
  "isbn": "9782266307307",
  "type": "novel",
  "status": "read",
  "rating": 5,
  "review": "Relu avec plaisir.",
  "description": "Un désert.",
  "tags": ["science-fiction", "classique"],
  "cover": "https://covers.openlibrary.org/b/id/123-L.jpg",
  "addedOn": "2026-12-25",
  "startedOn": "2026-12-01",
  "finishedOn": "2026-12-24"
}
```

- `type` : `novel`, `comic`, `manga`, `essay`, `other`.
- `status` : `to-read`, `reading`, `read`.
- `rating` : entier 1 à 5 ou `null`.
- Les champs facultatifs (`author`, `isbn`, `review`, `description`, `tags`, `cover`) sont normalisés par le domaine ou le schéma.
- Les dates sont calculées côté serveur dans le fuseau `APP_TIMEZONE` (Europe/Paris par défaut).

## Endpoints

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Healthcheck public, `{ "status": "ok" }`. |
| `GET` | `/api/books` | Liste tous les livres, du plus récent au plus ancien. |
| `GET` | `/api/books/:id` | Détail d'un livre. |
| `POST` | `/api/books` | Crée un livre. `title` obligatoire ; `author`, `isbn`, `type` (défaut `novel`), `status` (défaut `to-read`), `rating`, `review`, `description`, `tags`, `cover` facultatifs. Réponse `201`. |
| `PATCH` | `/api/books/:id` | Modifie partiellement un livre. Au moins un champ attendu. Les changements de statut appliquent les règles de dates du domaine. |
| `DELETE` | `/api/books/:id` | Supprime un livre. Réponse `204`. |
| `GET` | `/api/metadata/search?q=...` | Recherche par titre, auteur ou ISBN via Open Library, avec repli BnF pour les ISBN sans résultat. Réponse : tableau de candidats `{ title, author, isbn, type, description, tags, cover }`. |

Le corps des `POST`/`PATCH` est strict : un champ inconnu est refusé (`400`).

## Recherche de métadonnées

- fournisseur principal : Open Library (`https://openlibrary.org`), avec timeout de 5 s, User-Agent et cache mémoire de 5 minutes ;
- repli : pour une requête ISBN-10/ISBN-13 (avec ou sans tirets) sans résultat Open Library, ou si Open Library échoue, l'API interroge la BnF Catalogue général (SRU, `https://catalogue.bnf.fr`), même timeout et même cache ;
- la recherche accepte un titre, un auteur ou un ISBN ; les recherches titre/auteur ne sont pas envoyées à la BnF ;
- les résultats Open Library proposent le type `novel` par défaut ; la BnF déduit le type des genres/sujets (`Manga`, `Bandes dessinées`, `Romans`, `Essais`, sinon `other`) et fournit une couverture nulle (l'interface génère alors sa couverture de repli) ;
- les tags viennent des sujets Open Library ou des genres/sujets BnF, limités à trois ;
- si les fournisseurs nécessaires sont indisponibles, l'API renvoie `502` et l'interface permet la saisie manuelle.

## Persistance

SQLite (`src/server/db/`) avec migrations additives appliquées au démarrage. Le fichier est configurable via `DATABASE_PATH` et doit vivre sur un volume persistant en production.

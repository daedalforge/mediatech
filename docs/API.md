# API HTTP — Mediatech

L'API est servie par Fastify sous `/api`. En production, le même serveur sert aussi l'interface React compilée.

## Comptes locaux et session

L'application utilise des comptes locaux (email + mot de passe). Toute route API protégée exige le cookie de session `mediatech_session`, posé par `POST /api/auth/register` ou `POST /api/auth/login`.

- le mot de passe est haché avec scrypt et n'est jamais renvoyé ni journalisé ;
- le cookie est `HttpOnly`, `SameSite=Lax`, limité au chemin `/`, avec une durée de vie de 30 jours ; il est marqué `Secure` en production (`SESSION_COOKIE_SECURE` peut forcer `true`/`false`) ;
- seul le hash SHA-256 du jeton de session est stocké en base ;
- les routes publiques sont `/api/health`, `/api/auth/register`, `/api/auth/login` et `/api/auth/logout` ;
- toute autre route `/api/*` sans session valide répond `401 { "error": "Authentification requise." }` ;
- un compte ne voit que ses propres bibliothèques et les livres qu'elles contiennent. Toute ressource appartenant à un autre utilisateur répond `404`, sans révéler son existence.

### Protection externe optionnelle (Basic Auth)

Si la variable d'environnement `APP_PASSWORD` est définie (8 caractères minimum), toutes les routes — API et fichiers statiques — exigent en plus un HTTP Basic Auth, avec `APP_USERNAME` comme utilisateur (défaut : `mediatech`). Seul `/api/health` reste public pour les healthchecks. Cette protection est une couche d'accès externe optionnelle, complémentaire des comptes locaux ; sans `APP_PASSWORD`, seuls les comptes locaux protègent les données. Voir [DEPLOYMENT.md](DEPLOYMENT.md).

Une requête bloquée par Basic Auth reçoit `401` avec `WWW-Authenticate` et `{ "error": "Authentification requise." }`.

## Format des erreurs

Toutes les erreurs API ont la forme `{ "error": "message lisible" }` et un code HTTP adapté : `400` (données invalides), `401` (session ou authentification requise), `404` (bibliothèque, livre ou route introuvable), `409` (email ou nom de bibliothèque déjà utilisé), `500` (erreur interne masquée), `502` (fournisseur de métadonnées indisponible).

## Comptes

### Utilisateur

```json
{
  "id": "uuid",
  "displayName": "Albert Camus",
  "email": "albert@exemple.fr",
  "createdAt": "2026-12-26T10:00:00.000Z"
}
```

### Endpoints

| Méthode | Chemin | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Crée un compte et sa bibliothèque par défaut « Mon carnet », ouvre une session. Corps : `displayName`, `email`, `password` (8 caractères minimum). Réponse `201 { "user": ... }` et cookie de session. `409` si l'email est déjà utilisé. |
| `POST` | `/api/auth/login` | Ouvre une session. Corps : `email`, `password`. Réponse `200 { "user": ... }` et cookie de session. `401` avec un message générique en cas de mauvais identifiants. |
| `POST` | `/api/auth/logout` | Supprime la session et efface le cookie. Réponse `204`, même sans session. |
| `GET` | `/api/auth/me` | Retourne `{ "user": ... }` pour la session courante. |

Le corps des `POST`/`PATCH` est strict : un champ inconnu est refusé (`400`). L'email est nettoyé et normalisé en minuscules.

## Bibliothèques

```json
{
  "id": "uuid",
  "ownerId": "uuid-utilisateur",
  "name": "Mes classiques",
  "createdAt": "2026-12-26T10:05:00.000Z"
}
```

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries` | Liste les bibliothèques de l'utilisateur connecté, de la plus ancienne à la plus récente. |
| `GET` | `/api/libraries/:libraryId` | Détail d'une bibliothèque possédée. |
| `POST` | `/api/libraries` | Crée une bibliothèque. Corps : `{ "name": "..." }`. Réponse `201`. `409` si le nom existe déjà pour cet utilisateur (casse et espaces ignorés). |
| `PATCH` | `/api/libraries/:libraryId` | Renomme une bibliothèque possédée. Corps : `{ "name": "..." }`. Réponse `200`. |
| `DELETE` | `/api/libraries/:libraryId` | Supprime la bibliothèque possédée et tous ses livres. Réponse `204`. |

Le nom est obligatoire, nettoyé (NFC, espaces réduits) et limité à 80 caractères. Une ressource d'un autre utilisateur répond `404` (`Bibliothèque introuvable : <id>.`).

## Livres

Un livre appartient à une seule bibliothèque. Toutes les routes livres sont donc préfixées par la bibliothèque possédée.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries/:libraryId/books` | Liste les livres de la bibliothèque, du plus récent au plus ancien. |
| `GET` | `/api/libraries/:libraryId/books/:id` | Détail d'un livre de la bibliothèque. |
| `POST` | `/api/libraries/:libraryId/books` | Crée un livre. `title` obligatoire ; `author`, `isbn`, `type` (défaut `novel`), `status` (défaut `to-read`), `rating`, `review`, `description`, `tags`, `cover` facultatifs. Réponse `201`. |
| `PATCH` | `/api/libraries/:libraryId/books/:id` | Modifie partiellement un livre. Au moins un champ attendu. Les changements de statut appliquent les règles de dates du domaine. |
| `DELETE` | `/api/libraries/:libraryId/books/:id` | Supprime un livre. Réponse `204`. |

```json
{
  "id": "uuid",
  "libraryId": "uuid-bibliothèque",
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
- Une bibliothèque ou un livre d'un autre utilisateur répond `404` ; un livre demandé dans une autre bibliothèque du même utilisateur répond également `404`.

## Recherche de métadonnées

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/metadata/search?q=...` | Recherche par titre, auteur ou ISBN via Open Library, avec repli BnF pour les ISBN sans résultat. Réponse : tableau de candidats `{ title, author, isbn, type, description, tags, cover }`. Exige une session. |

- fournisseur principal : Open Library (`https://openlibrary.org`), avec timeout de 5 s, User-Agent et cache mémoire de 5 minutes ;
- repli : pour une requête ISBN-10/ISBN-13 (avec ou sans tirets) sans résultat Open Library, ou si Open Library échoue, l'API interroge la BnF Catalogue général (SRU, `https://catalogue.bnf.fr`), même timeout et même cache ;
- la recherche accepte un titre, un auteur ou un ISBN ; les recherches titre/auteur ne sont pas envoyées à la BnF ;
- les résultats Open Library proposent le type `novel` par défaut ; la BnF déduit le type des genres/sujets (`Manga`, `Bandes dessinées`, `Romans`, `Essais`, sinon `other`) et fournit une couverture nulle (l'interface génère alors sa couverture de repli) ;
- les tags viennent des sujets Open Library ou des genres/sujets BnF, limités à trois ;
- si les fournisseurs nécessaires sont indisponibles, l'API renvoie `502` et l'interface permet la saisie manuelle.

## Persistance et migration

SQLite (`src/server/db/`) avec migrations additives appliquées au démarrage. Le fichier est configurable via `DATABASE_PATH` et doit vivre sur un volume persistant en production.

La migration `v2` ajoute les tables `users`, `sessions` et `libraries`, puis la colonne `books.library_id` (nullable pour les livres existants). Lors de la création du premier compte sur une base existante, les livres sans bibliothèque sont rattachés à sa bibliothèque par défaut « Mon carnet ». Les comptes suivants ne reprennent aucun livre orphelin.

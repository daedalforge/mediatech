# API HTTP — Mediatech

L'API est servie par Fastify sous `/api`. En production, le même serveur sert aussi l'interface React compilée.

## Comptes locaux et session

L'application utilise des comptes locaux (email + mot de passe). Toute route API protégée exige le cookie de session `mediatech_session`, posé par `POST /api/auth/register` ou `POST /api/auth/login`.

- le mot de passe est haché avec scrypt et n'est jamais renvoyé ni journalisé ;
- le cookie est `HttpOnly`, `SameSite=Lax`, limité au chemin `/`, avec une durée de vie de 30 jours ; il est marqué `Secure` en production (`SESSION_COOKIE_SECURE` peut forcer `true`/`false`) ;
- seul le hash SHA-256 du jeton de session est stocké en base ;
- les routes publiques sont `/api/health`, `/api/auth/register`, `/api/auth/login` et `/api/auth/logout` ;
- toute autre route `/api/*` sans session valide répond `401 { "error": "Authentification requise." }` ;
- un compte n'accède qu'aux bibliothèques dont il est propriétaire ou membre, et aux livres qu'elles contiennent. Une ressource sans accès répond `404`, sans révéler son existence ; une action réservée au propriétaire depuis une bibliothèque partagée répond `403`.

### Protection externe optionnelle (Basic Auth)

Si la variable d'environnement `APP_PASSWORD` est définie (8 caractères minimum), toutes les routes — API et fichiers statiques — exigent en plus un HTTP Basic Auth, avec `APP_USERNAME` comme utilisateur (défaut : `mediatech`). Seul `/api/health` reste public pour les healthchecks. Cette protection est une couche d'accès externe optionnelle, complémentaire des comptes locaux ; sans `APP_PASSWORD`, seuls les comptes locaux protègent les données. Voir [DEPLOYMENT.md](DEPLOYMENT.md).

Une requête bloquée par Basic Auth reçoit `401` avec `WWW-Authenticate` et `{ "error": "Authentification requise." }`.

## Format des erreurs

Toutes les erreurs API ont la forme `{ "error": "message lisible" }` et un code HTTP adapté : `400` (données invalides), `401` (session ou authentification requise), `403` (action réservée au propriétaire), `404` (bibliothèque, emplacement, livre, prêt, membre, invitation, couverture, image ou route introuvable), `409` (email, nom de bibliothèque, emplacement, membre ou invitation déjà présent, prêt déjà en cours ou déjà rendu), `413` (image de couverture trop volumineuse), `500` (erreur interne masquée), `502` (fournisseur de métadonnées ou de couvertures indisponible).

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

## Préférences de thème

Les thèmes sont une préférence du compte, stockée dans la table `user_theme_preferences` (migration `v11`). Le serveur ne stocke que l'identifiant du thème actif et la définition des thèmes personnels ; les tokens visuels et les illustrations restent dans l'interface.

```json
{
  "activeThemeId": "custom-1",
  "customThemes": [
    {
      "id": "custom-1",
      "name": "Veillée",
      "baseId": "sombre",
      "accentId": "baie"
    }
  ]
}
```

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/preferences/theme` | Préférences de thème du compte connecté. Sans enregistrement, renvoie `{ "activeThemeId": "carnet", "customThemes": [] }`. |
| `PUT` | `/api/preferences/theme` | Remplace les préférences du compte. Corps identique à la réponse. `400` si le thème actif n'existe pas, si une base ou un accent est inconnu, si un thème personnel dépasse 20 entrées ou si un nom ou un identifiant est vide, dupliqué ou identique à un thème intégré. |

`activeThemeId` accepte les thèmes intégrés `carnet`, `clair`, `sombre` et `hiver`, ou l'identifiant d'un thème personnel. `baseId` vaut `clair` ou `sombre` ; `accentId` vaut `encre`, `foret`, `glacier`, `baie`, `ambre`, `prune`, `olive` ou `graphite`. Les espaces de début et de fin sont nettoyés. Les préférences sont isolées par compte.

## Bibliothèques

Une bibliothèque a un propriétaire et des membres invités. Chaque réponse contient le rôle de l'utilisateur connecté et le nom du propriétaire.

```json
{
  "id": "uuid",
  "ownerId": "uuid-utilisateur",
  "name": "Mes classiques",
  "createdAt": "2026-12-26T10:05:00.000Z",
  "role": "owner",
  "ownerName": "Albert Camus",
  "isDefault": true
}
```

`role` vaut `owner` ou `member`. `isDefault` indique la bibliothèque présélectionnée par défaut à l'ajout pour l'utilisateur connecté. La liste renvoie d'abord les bibliothèques dont l'utilisateur est propriétaire, puis celles partagées avec lui, par date de création.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries` | Liste les bibliothèques possédées et partagées avec l'utilisateur. |
| `GET` | `/api/libraries/:libraryId` | Détail d'une bibliothèque accessible. |
| `POST` | `/api/libraries` | Crée une bibliothèque dont l'utilisateur est propriétaire. Corps : `{ "name": "..." }`. Réponse `201`. `409` si le nom existe déjà pour cet utilisateur (casse et espaces ignorés). |
| `PATCH` | `/api/libraries/:libraryId` | Renomme une bibliothèque. Réservé au propriétaire. Corps : `{ "name": "..." }`. Réponse `200` ; `403` pour un membre. |
| `DELETE` | `/api/libraries/:libraryId` | Supprime la bibliothèque, ses emplacements, ses livres, ses invitations et les suivis de ses membres. Réservé au propriétaire. Réponse `204`. |
| `PUT` | `/api/libraries/:libraryId/default` | Désigne cette bibliothèque comme bibliothèque présélectionnée à l'ajout pour l'utilisateur connecté. Accessible à tout membre, propriétaire ou invité. Réponse `204` ; `404` si la bibliothèque n'est pas accessible. |
| `GET` | `/api/libraries/:libraryId/members` | Liste les membres. Le propriétaire reçoit aussi les invitations en attente ; un membre reçoit une liste d'invitations vide. |
| `DELETE` | `/api/libraries/:libraryId/members/:userId` | Retire un membre (jamais le propriétaire) et supprime son suivi de lecture dans cette bibliothèque. Réservé au propriétaire. Réponse `204`. |
| `POST` | `/api/libraries/:libraryId/leave` | Permet à un membre de quitter la bibliothèque ; supprime son suivi. `403` pour le propriétaire, `404` hors de la bibliothèque. Réponse `204`. |

Le nom est obligatoire, nettoyé (NFC, espaces réduits) et limité à 80 caractères. Deux bibliothèques d'un même propriétaire ne peuvent pas porter le même nom ; un membre peut voir une bibliothèque partagée portant le même nom qu'une des siennes. Une bibliothèque sans accès répond `404` (`Bibliothèque introuvable : <id>.`), et une action de gestion par un membre répond `403` (`Action réservée au propriétaire.`).

### Membres

```json
{
  "members": [
    {
      "userId": "uuid-utilisateur",
      "displayName": "Albert Camus",
      "role": "owner",
      "joinedAt": "2026-12-26T10:05:00.000Z"
    }
  ],
  "invitations": [
    {
      "id": "uuid-invitation",
      "libraryId": "uuid-bibliotheque",
      "email": "camille@exemple.fr",
      "createdAt": "2026-12-26T10:10:00.000Z"
    }
  ]
}
```

### Invitations

Le propriétaire invite l'adresse d'un compte local existant ; aucun e-mail n'est envoyé. L'invitation apparaît dans le carnet de la personne invitée et ne donne aucun accès avant acceptation.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `POST` | `/api/libraries/:libraryId/invitations` | Invite un compte. Corps : `{ "email": "..." }`. Réponse `201` avec l'invitation. `404` si aucun compte n'utilise cette adresse, `409` si la personne est déjà membre ou déjà invitée, `403` pour un membre. |
| `DELETE` | `/api/libraries/:libraryId/invitations/:invitationId` | Annule une invitation en attente. Réservé au propriétaire. Réponse `204`. |
| `GET` | `/api/invitations` | Liste les invitations en attente pour l'adresse du compte connecté. |
| `POST` | `/api/invitations/:invitationId/accept` | Accepte une invitation et ajoute le compte comme membre. Réponse `204`. |
| `POST` | `/api/invitations/:invitationId/decline` | Refuse et supprime une invitation. Réponse `204`. |

Une invitation n'est visible et acceptable que par le compte dont l'adresse correspond. Toute autre tentative répond `404` (`Invitation introuvable : <id>.`). Il n'existe ni expiration automatique, ni lien partageable, ni rôle lecture seule.

## Emplacements

Un emplacement physique appartient à une bibliothèque et est partagé avec ses membres. L'arborescence comporte trois niveaux : `building` (bâtiment), `room` (salle) et `shelf` (étagère). Tous les membres peuvent créer, renommer et supprimer des emplacements et déplacer des livres.

```json
{
  "id": "uuid-emplacement",
  "libraryId": "uuid-bibliotheque",
  "parentId": null,
  "level": "building",
  "name": "Maison",
  "createdAt": "2026-12-26T10:20:00.000Z"
}
```

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries/:libraryId/locations` | Liste les emplacements de la bibliothèque, dans l'ordre de création. |
| `POST` | `/api/libraries/:libraryId/locations` | Crée un emplacement. Corps : `{ "name": "...", "parentId": null \| "uuid" }`. Sans parent : bâtiment ; dans un bâtiment : salle ; dans une salle : étagère. Réponse `201`. |
| `PATCH` | `/api/libraries/:libraryId/locations/:locationId` | Renomme un emplacement. Corps : `{ "name": "..." }`. Réponse `200`. |
| `DELETE` | `/api/libraries/:libraryId/locations/:locationId` | Supprime l'emplacement et ses sous-emplacements ; les livres concernés deviennent `locationId: null`. Réponse `204`. |

- Le nom est obligatoire, nettoyé (NFC, espaces réduits), limité à 80 caractères et unique entre frères à la casse près (`409` sinon).
- Un parent doit appartenir à la même bibliothèque (`404` sinon) et une étagère ne peut pas contenir de sous-emplacement (`400`).
- Une bibliothèque ou un emplacement sans accès répond `404` ; toute route exige une session valide.
- La suppression est en cascade sur les sous-emplacements et ne supprime jamais de livre. La réponse ne contient pas de compte de livres : l'interface le calcule depuis la liste de la bibliothèque.

## Couvertures

Les couvertures sont récupérées par le serveur à partir de l'ISBN, jamais à partir d'une URL fournie par l'utilisateur. Le service interroge d'abord le service Couvertures du Catalogue général de la BnF par ISBN (`https://openapi.bnf.fr/couverture/image/image/recupererImage`), puis Open Library Cover, puis Google Books en repli : l'API officielle avec la clé optionnelle `GOOGLE_BOOKS_API_KEY`, et l'API publique ViewAPI Google Books sans clé si l'API officielle échoue ou n'est pas configurée. Si la notice Google Books exacte ne fournit pas de vignette, le flux Atom public de Google Books (`https://books.google.com/books/feeds/volumes`) est interrogé par ISBN puis pour une autre édition du même ouvrage (titre et auteur dérivés de la notice exacte) ; les vignettes ne sont téléchargées que depuis les hôtes Google Books autorisés et passent en HTTPS. Une source indisponible est ignorée et les sources suivantes sont essayées automatiquement. Les images sont limitées à 2 Mo et acceptées uniquement en JPEG, PNG, WebP ou GIF ; les requêtes ont un délai maximal et un User-Agent. Une image trouvée est mise en cache dans SQLite avec sa provenance et sa date de récupération ; une absence confirmée par au moins une source joignable ou une image invalide est conservée en cache négatif pendant 24 heures ; une panne de toutes les sources n'est pas mise en cache. L'API BnF renvoie `500` quand la notice n'a pas de couverture : cette réponse est interprétée comme une absence.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/covers/isbn/:isbn` | Renvoie l'image (`Content-Type` image) depuis le cache ou après récupération. `404` si aucune couverture n'existe (ou si toutes les sources répondent qu'il n'y en a pas), `400` si l'ISBN est invalide, `502` si les fournisseurs sont indisponibles. |
| `POST` | `/api/covers/isbn/:isbn/resolve` | Résout et met en cache la couverture, puis renvoie `{ "cover": "/api/covers/isbn/<isbn>" }`. Mêmes erreurs que `GET`. |
| `GET` | `/api/covers/isbn/:isbn/meta` | Renvoie la provenance et la date de récupération de la couverture en cache : `{ "source": "openlibrary" \| "google-books" \| "bnf", "fetchedAt": "..." }`. `404` si aucune couverture n'est en cache, `400` si l'ISBN est invalide. |
| `POST` | `/api/libraries/:libraryId/covers` | Téléverse une image pour la bibliothèque. Corps binaire brut (`Content-Type: image/jpeg`, `image/png`, `image/webp`, `image/gif` ou `application/octet-stream`), 2 Mo maximum ; l'interface redimensionne et recompresse une image de plus de 2 Mo avant l'envoi, mais l'API applique toujours sa propre limite. Le serveur détecte le format par signature binaire. Réponse `201 { "cover": "/api/covers/uploads/<id>" }`. `400` si l'image est absente, vide, invalide ou trop volumineuse, `404` si la bibliothèque n'est pas accessible, `413` au-delà de la limite. |
| `GET` | `/api/covers/uploads/:id` | Sert une image téléversée (`Content-Type` image, `X-Content-Type-Options: nosniff`) aux membres de sa bibliothèque. `404` si l'image n'existe pas ou n'est pas accessible. |

Les routes exigent une session. L'ISBN accepte les tirets et espaces, mais l'URL locale utilise l'ISBN compact. Le téléversement est disponible pour les propriétaires et les membres d'une bibliothèque ; l'image est partagée par toute la bibliothèque et supprimée avec elle. Il n'existe pas de route acceptant ou téléchargeant une URL d'image arbitraire : les images sont reçues directement et validées côté serveur. Une couverture téléversée référencée par un livre doit appartenir à la bibliothèque de ce livre (`400` sinon). Pour les images issues de la BnF, l'interface affiche la provenance « Bibliothèque nationale de France (Catalogue général) » et la date de récupération dans la fiche du livre.

## Liste, filtres et vues

La liste des livres réunit toutes les bibliothèques accessibles et est calculée côté client : l'API livres n'ajoute aucun paramètre de filtre, de tri, de vue ou de regroupement. Le filtre par prêt s'appuie sur la route `GET /api/libraries/:libraryId/loans` décrite ci-dessous. Les préférences de tri et de vue sont mémorisées localement dans le navigateur (`localStorage`, clé `mediatech-list-preferences`), sans synchronisation entre appareils. Les filtres (dont le prêt et l'emplacement) et la recherche ne sont pas persistés.

## Livres

Un livre appartient à une seule bibliothèque. Toutes les routes livres sont préfixées par cette bibliothèque, accessible à l'utilisateur (propriétaire ou membre).

Les informations bibliographiques (titre, auteur, ISBN, tags, description, couverture, emplacement, date d'ajout) sont communes à tous les membres. L'interface Réglages › Tags regroupe les tags par bibliothèque ; renommer ou retirer un tag met à jour chaque livre concerné par `PATCH /api/libraries/:libraryId/books/:id`, sans route dédiée. Les types de livres sont des tags normalisés (`roman`, `bd`, `manga`, `essai`, `autre`), sans champ `type` distinct. Le statut, les dates de début et de fin, la note et l'avis renvoyés par l'API sont ceux du membre connecté ; les autres membres ne les voient pas. Si un membre n'a pas encore ouvert un livre, son statut vaut `to-read`, sans date, note ni avis.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries/:libraryId/books` | Liste les livres de la bibliothèque, du plus récent au plus ancien, avec le suivi du membre connecté. |
| `GET` | `/api/libraries/:libraryId/books/:id` | Détail d'un livre de la bibliothèque. |
| `POST` | `/api/libraries/:libraryId/books` | Crée un livre. `title` obligatoire ; `author`, `isbn`, `status` (défaut `to-read`), `rating`, `review`, `description`, `tags`, `cover`, `locationId` facultatifs. Le créateur obtient son propre suivi ; les autres membres le voient en `to-read`. Réponse `201`. |
| `PATCH` | `/api/libraries/:libraryId/books/:id` | Modifie partiellement un livre. Au moins un champ attendu. Les changements de statut, note, avis et dates n'affectent que le suivi du membre connecté ; les champs bibliographiques, dont `locationId`, sont communs. Les changements de statut appliquent les règles de dates du domaine. |
| `DELETE` | `/api/libraries/:libraryId/books/:id` | Supprime un livre, ses suivis et son accès pour tous les membres. Réponse `204`. |

```json
{
  "id": "uuid",
  "libraryId": "uuid-bibliothèque",
  "title": "Dune",
  "author": "Frank Herbert",
  "isbn": "9782266307307",
  "status": "read",
  "rating": 5,
  "review": "Relu avec plaisir.",
  "description": "Un désert.",
  "tags": ["roman", "science-fiction", "classique"],
  "cover": "https://covers.openlibrary.org/b/id/123-L.jpg",
  "locationId": "uuid-emplacement",
  "addedOn": "2026-12-25",
  "startedOn": "2026-12-01",
  "finishedOn": "2026-12-24"
}
```

- `tags` : étiquettes normalisées (NFC, minuscules, sans doublons) ; les types sont portés par les tags `roman`, `bd`, `manga`, `essai` et `autre`.
- `status` : `to-read`, `reading`, `read`.
- `rating` : entier 1 à 5 ou `null`.
- `locationId` : identifiant d'un emplacement de la même bibliothèque, ou `null` si le livre est non rangé. Un emplacement d'une autre bibliothèque est refusé (`400`).
- `cover` : URL `http(s)`, chemin local `/api/covers/isbn/<isbn>` produit par le service de couvertures ou couverture téléversée `/api/covers/uploads/<id>` appartenant à la même bibliothèque. Une chaîne vide, un chemin local invalide ou une couverture téléversée d'une autre bibliothèque est refusé (`400`). Les URL d'image Google Books utilisées par les fournisseurs restent limitées aux hôtes `books.google.com`, `books.google.fr` et `*.googleusercontent.com`.
- Les champs facultatifs (`author`, `isbn`, `review`, `description`, `tags`, `cover`, `locationId`) sont normalisés par le domaine ou le schéma. Une couverture locale passe par `/api/covers/isbn/<isbn>` ou `/api/covers/uploads/<id>` ; les couvertures déjà enregistrées sous forme d'URL externe restent affichables.
- Les dates sont calculées côté serveur dans le fuseau `APP_TIMEZONE` (Europe/Paris par défaut).
- Une bibliothèque ou un livre auquel l'utilisateur n'a pas accès répond `404` ; un livre demandé dans une autre bibliothèque répond également `404`.
- La détection d'un livre déjà présent à l'ajout (même ISBN valide ou même titre normalisé) est calculée côté client à partir des livres de la bibliothèque de destination : l'API n'ajoute ni route ni paramètre. La liste unifiée, les filtres (dont l'emplacement avec les bibliothèques racines) et la répartition par bibliothèque sont également calculés côté client à partir des routes existantes ; l'API n'ajoute ni route ni paramètre.
- Un membre peut créer, modifier et retirer des livres. Les actions de gestion de la bibliothèque restent réservées au propriétaire.
- L'emplacement est une information partagée : la création, la modification et la suppression d'un emplacement, comme le déplacement d'un livre, sont accessibles à tous les membres.

## Prêts

Un prêt décrit qui a un livre physique, dans quel sens et jusqu'à quand. Il appartient au livre et est partagé avec les membres de sa bibliothèque : tous les membres le voient et peuvent le créer, le modifier, le clore ou le supprimer. La personne concernée est un nom libre (`counterparty`) et n'a pas besoin de compte local.

```json
{
  "id": "uuid-pret",
  "bookId": "uuid-livre",
  "direction": "lent",
  "counterparty": "Marie",
  "loanedOn": "2026-12-25",
  "dueOn": "2027-01-10",
  "returnedOn": null,
  "state": "active"
}
```

- `direction` : `lent` (le livre est prêté à quelqu'un) ou `borrowed` (le livre est emprunté à quelqu'un et doit être rendu) ;
- `counterparty` : nom libre obligatoire, 120 caractères maximum, sans lien vers un compte local ;
- `loanedOn` : date du prêt (`AAAA-MM-JJ`) ; par défaut la date du jour du serveur ;
- `dueOn` : retour prévu facultatif (`AAAA-MM-JJ` ou `null`) ; il ne peut pas précéder `loanedOn` ;
- `returnedOn` : date de retour effective (`AAAA-MM-JJ` ou `null`) ; `null` tant que le prêt est en cours ;
- `state` : `active`, `overdue` (retour prévu dépassé et prêt non clôturé) ou `returned`, calculé par le serveur avec la date du jour configurée. `returnedOn` n'est jamais modifié par `PATCH` : il faut utiliser la route de retour.

Un livre ne peut avoir qu'un seul prêt en cours (index unique partiel `book_loans_active_idx`) ; un second prêt actif est refusé en `409`. Les prêts rendus restent dans l'historique et un nouveau prêt peut ensuite être créé. Supprimer un livre ou une bibliothèque supprime ses prêts ; aucun prêt ne supprime de livre.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/libraries/:libraryId/loans` | Liste tous les prêts de la bibliothèque, du plus récent au plus ancien, avec leur état et la date du jour du serveur : `{ "today": "AAAA-MM-JJ", "loans": [...] }`. |
| `POST` | `/api/libraries/:libraryId/books/:id/loans` | Crée un prêt en cours. Corps : `direction`, `counterparty`, `loanedOn` (facultatif, date du jour par défaut), `dueOn` (facultatif, `null` par défaut). Réponse `201` avec le prêt et son état. `409` si un prêt est déjà en cours pour ce livre. |
| `PATCH` | `/api/libraries/:libraryId/books/:id/loans/:loanId` | Modifie partiellement `direction`, `counterparty`, `loanedOn` et `dueOn`. Au moins un champ attendu. Réponse `200`. Les dates incohérentes sont refusées en `400`. |
| `POST` | `/api/libraries/:libraryId/books/:id/loans/:loanId/return` | Clôt le prêt à la date du jour du serveur : `returnedOn` reçoit cette date et `state` vaut `returned`. Réponse `200`. `409` si le prêt est déjà rendu, `400` si la date du jour précède la date du prêt. |
| `DELETE` | `/api/libraries/:libraryId/books/:id/loans/:loanId` | Supprime un prêt (actif ou historique) sans supprimer le livre. Réponse `204`. |

- Toutes les routes exigent une session et une bibliothèque accessible ; un prêt, un livre ou une bibliothèque sans accès répond `404`, comme pour une ressource inexistante.
- Le corps des `POST`/`PATCH` est strict : un champ inconnu est refusé (`400`). Une direction inconnue, un nom vide ou trop long et une date invalide sont également refusés.
- Les dates sont fournies par l'adaptateur serveur dans le fuseau `APP_TIMEZONE` (`Europe/Paris` par défaut) ; l'interface utilise le `today` renvoyé par la liste pour la date par défaut d'un nouveau prêt.
- Aucune restriction au propriétaire : comme pour les emplacements, tous les membres gèrent les prêts.

## Recherche de métadonnées

| Méthode | Chemin | Description |
| --- | --- | --- |
| `GET` | `/api/metadata/search?q=...` | Recherche par titre, auteur ou ISBN : pour un ISBN, la BnF est interrogée en priorité, puis Open Library, Google Books (API, ViewAPI/page et flux Atom public pour une autre édition) pour la description et enfin les autres éditions Open Library ; pour un titre ou un auteur, Open Library puis la BnF en repli. Réponse : tableau de candidats `{ title, author, isbn, description, tags, cover, source }`. Exige une session. |

- fournisseur principal pour un ISBN : la BnF Catalogue général (SRU, `https://catalogue.bnf.fr`), avec timeout de 5 s, User-Agent et cache mémoire de 5 minutes ; si la BnF ne renvoie rien pour l'ISBN fourni, la requête est réessayée avec l'ISBN équivalent (10 ou 13) lorsqu'il existe (978 uniquement pour l'ISBN-10) ;
- chaque candidat porte une source quand elle est connue : `BnF`, `Open Library` ou `Google Books` ; ce champ est facultatif pour les fournisseurs qui ne l'indiquent pas ;
- fournisseur pour les titres/auteurs et repli des ISBN : Open Library (`https://openlibrary.org`), même timeout, User-Agent et cache ; pour un ISBN, Open Library est interrogée si la BnF échoue, ne trouve rien ou ne fournit pas toutes les informations (auteur, tags, description) ;
- repli titre/auteur : si Open Library échoue ou ne renvoie rien, la BnF Catalogue général est interrogée sur ses index titre et auteur (jusqu'à 20 notices par index, délai de 10 s), puis les résultats sont classés et limités à cinq ; le type de recherche le plus plausible est privilégié d'après le nombre de notices ; les ISBN sont extraits de la zone UNIMARC 010 ;
- pour les ISBN, les champs déjà fournis par la source prioritaire (auteur, description, tags) ne sont jamais remplacés : le repli complète seulement ceux qui manquent ; si une source échoue alors que l'autre a renvoyé au moins un résultat, ces résultats sont conservés, sinon l'erreur est propagée (sans aucun résultat des sources, l'API renvoie `502`) ;
- lorsqu'une notice BnF d'ISBN n'a pas de résumé, une seconde recherche BnF cible une autre édition de la même série et du même tome (même titre principal, sous-titre, langue et auteur) pour compléter le résumé sans modifier les autres champs ; l'échec de cette seconde recherche est ignoré ;
- troisième source de description pour un ISBN : Google Books, interrogé si la BnF et Open Library n'ont pas fourni de description ; l'API officielle avec `GOOGLE_BOOKS_API_KEY` si elle est configurée, sinon (ou en cas d'échec) résolution de l'ISBN par ViewAPI puis lecture de la page Google Books (hôte `books.google.com` ou `books.google.fr` uniquement) pour extraire le titre et la description ; si la notice exacte n'a toujours pas de description, le flux Atom public de Google Books est interrogé par ISBN puis pour une autre édition du même ouvrage (même titre et auteur, langue préférée) ; la description est nettoyée et tronquée, une description existante n'est jamais remplacée et l'échec est ignoré ; Google Books peut fournir titre/auteur si aucun autre fournisseur n'a de résultat ;
- à défaut de description Google Books pour un ISBN, les autres éditions du même work Open Library sont consultées ; une description dans la langue de l'édition demandée est préférée, sinon la première disponible (éventuellement dans une autre langue) ; l'échec de cette recherche complémentaire est ignoré ;
- la recherche accepte un titre, un auteur ou un ISBN ; les recherches titre/auteur saisies par l'utilisateur ne sont pas envoyées à la BnF ni à Google Books ; seul le flux Atom public de Google Books est interrogé pour une autre édition à partir de l'ISBN et de ses métadonnées exactes ;
- la BnF ajoute aux tags le type déduit des genres/sujets (`manga`, `bd`, `roman` ou `essai`) et fournit une couverture nulle (l'interface peut ensuite récupérer une couverture par ISBN ou afficher la couverture de repli) ; les résultats Open Library ne proposent pas de type ;
- les tags viennent de la série et de la collection fournies par le fournisseur, puis des sujets Open Library ou des genres/sujets BnF, limités à trois ; le tag de type déduit par la BnF, la série et la collection sont inclus en priorité ;
- pour une recherche par ISBN, le titre renvoyé est préfixé par la série (`Série : Titre`) quand elle est connue, sans répéter une série déjà présente au début du titre ; les recherches par titre/auteur gardent leur titre d'origine ;
- Open Library fournit la série (`series` de la notice et de l'édition) ; la BnF fournit la série (461$t) et la collection (225$a ou 410$t) ;
- si les fournisseurs nécessaires sont indisponibles, l'API renvoie `502` et l'interface permet la saisie manuelle.

## Assistant bibliothécaire

La route cherche dans **toutes les bibliothèques accessibles** au compte connecté (possédées ou partagées), avec son propre suivi de lecture. Pour les livres absents, elle interroge aussi les catalogues externes déjà utilisés pour l'ajout (BnF, Open Library, Google Books). Elle ne renvoie jamais un livre d'une bibliothèque inaccessible et n'utilise pas les avis personnels.

| Méthode | Chemin | Description |
| --- | --- | --- |
| `POST` | `/api/assistant` | Corps strict : `{ "question": "..." }` (1 à 500 caractères). Renvoie une réponse sourcée ; `400` si la question est vide, trop longue ou si le corps contient un champ inconnu. |
| `GET` | `/api/assistant/transcription` | Indique si la transcription serveur de la dictée est configurée : `{ "available": boolean }`. Exige une session. |
| `POST` | `/api/assistant/transcription` | Corps audio brut : `Content-Type` parmi `audio/mp4`, `audio/webm`, `audio/ogg`, 2 Mo maximum, session obligatoire. Renvoie `{ "text": "..." }`, tronqué à 500 caractères. `400` sans audio, `413` trop volumineux, `415` format refusé, `503` service non configuré, `502` échec du fournisseur. L'audio n'est ni stocké ni journalisé. |
| `GET` | `/api/assistant/vision` | Indique si la lecture d'une photo de description est configurée : `{ "available": boolean }`. Exige une session. |
| `POST` | `/api/assistant/vision` | Corps image brut : `Content-Type` parmi `image/jpeg`, `image/png`, `image/webp`, `image/gif`, 2 Mo maximum, session obligatoire. L'image est validée par signature binaire. Renvoie `{ "text": "..." }`, tronqué à 700 caractères. `400` sans photo, `413` trop volumineuse, `415` format refusé, `503` service non configuré, `502` échec du fournisseur. La photo n'est ni stockée ni journalisée. |

Exemple de réponse :

```json
{
  "answer": "Le Dahlia noir est votre seul polar dans vos bibliothèques.",
  "books": [
    {
      "id": "uuid-livre",
      "libraryId": "uuid-bibliotheque",
      "libraryName": "Romans",
      "title": "Le Dahlia noir",
      "author": "James Ellroy",
      "status": "to-read",
      "rating": null,
      "locationLabel": "Chambre › Étagère basse",
      "loan": null,
      "reason": "polar"
    }
  ],
  "externalBooks": [
    {
      "id": "external-1",
      "title": "Les Fourmis",
      "author": "Bernard Werber",
      "isbn": "9782253067377",
      "description": "Un roman où les fourmis ont une civilisation.",
      "tags": ["roman", "science-fiction"],
      "cover": null,
      "source": "Open Library",
      "reason": "Hors bibliothèque"
    }
  ],
  "generatedBy": "local",
  "scope": { "libraryCount": 2, "bookCount": 5 }
}
```

- `books` ne contient que des livres réels de la portée accessible, avec leur raison de sélection ; l'interface les rattache à leur bibliothèque et ouvre leur fiche dans la liste unifiée, sans changer de sélection de bibliothèque.
- `externalBooks` contient les notices hors bibliothèque, avec leur `source` ; il est vide quand aucune recherche externe n'a été demandée ou qu'elle n'a rien trouvé. L'interface les affiche à part, marquées « Hors bibliothèque », et propose de les ajouter via le formulaire d'ajout prérempli. Aucun ajout n'est automatique.
- La recherche externe est déclenchée quand aucun livre local ne correspond et que la question contient un titre, un auteur, un ISBN ou un thème exploitable, ou quand la demande est explicite (« hors bibliothèque », « que je n'ai pas »). Elle envoie uniquement les mots utiles de la question aux catalogues ; quand la question ne cite qu'un auteur présent dans le carnet, son nom complet est utilisé. Les notices déjà possédées (ISBN canonique ou titre et auteur) sont écartées et les résultats sont limités à trois.
- Analyse d'indice : quand la question décrit un personnage, une intrigue ou un univers, ou quand la recherche locale et la recherche externe directe ne trouvent rien (ou seulement des résultats proches), et qu'un fournisseur IA est configuré, la question seule est renvoyée au fournisseur pour proposer jusqu'à trois titres candidats, même si des livres locaux correspondent à un mot générique comme « shonen ». Chaque titre est recherché dans les catalogues ; seules les notices réellement trouvées sont renvoyées, dédupliquées et limitées à trois, les titres issus de l'analyse passant avant les résultats directs. Une proposition non vérifiée n'est jamais affichée. Les questions d'ISBN et les pannes de catalogues ne déclenchent pas cette analyse ; sans fournisseur IA, la recherche directe reste seule.
- Le mode local compose une réponse vérifiable à partir des notices externes ; si les catalogues sont indisponibles, la réponse l'indique sans casser les résultats locaux. Le mode IA reçoit les notices externes avec leur source et ne peut citer que les identifiants fournis. La recherche web, les avis et les critiques ne font pas partie de ce niveau.
- Toute requête exige une session valide ; une session absente ou expirée répond `401`. Aucune bibliothèque n'est passée dans l'URL : la portée est toujours l'ensemble des bibliothèques accessibles au compte connecté.
- `scope` compte les bibliothèques et livres locaux ; les notices externes ne sont pas comptées dans `bookCount`.
- `generatedBy` vaut `model` quand une réponse a été rédigée par le fournisseur IA configuré, et `local` sinon (aucune clé, réponse invalide ou fournisseur indisponible). Le repli local reste toujours disponible.
- Le contexte transmis au fournisseur contient, pour les livres locaux, le titre, l'auteur, la bibliothèque, les tags, la description, le statut de lecture, l'emplacement et le prêt en cours éventuel ; pour les notices externes, le titre, l'auteur, l'ISBN, les tags, la description et la source, sans statut, emplacement ni prêt locaux. Il ne contient jamais l'avis ni la note personnelle (étoiles), ni le suivi d'un autre membre. Le nombre de pages n'est pas stocké et ne doit pas être inventé.
- Configuration facultative : `ASSISTANT_API_KEY`, `ASSISTANT_MODEL` et, si le fournisseur n'est pas OpenAI, `ASSISTANT_API_BASE_URL`. La clé et le modèle doivent être fournis ensemble. L'API appelée est compatible avec `/chat/completions` d'OpenAI et le mode JSON ; les messages et la clé ne sont jamais journalisés. L'analyse d'indice ajoute un appel au fournisseur (question seule) uniquement quand la question décrit un indice ou quand la recherche directe est vide.
- Coupure de l'IA : `ASSISTANT_AI_ENABLED=false` (défaut `true`) n'instancie aucun fournisseur, même si les clés et modèles restent définis. Le bibliothécaire répond en mode local, `generatedBy` reste `local`, `GET /api/assistant/transcription` et `GET /api/assistant/vision` renvoient `available: false`, et leurs `POST` répondent `503`. Une configuration IA incomplète n'empêche pas le démarrage quand l'IA est coupée.
- Transcription iOS facultative : `ASSISTANT_TRANSCRIPTION_MODEL` (même clé et URL de base que le fournisseur IA, par exemple `whisper-large-v3` chez OVHcloud) active `GET/POST /api/assistant/transcription`. Sur iOS, la dictée enregistre l'audio avec `MediaRecorder`, l'envoie une fois au serveur puis envoie le texte à `POST /api/assistant`. Hors iOS, ou sans modèle de transcription, la dictée reste l'API vocale du navigateur. Le service de transcription peut être facturé séparément.
- Lecture de photo facultative : `ASSISTANT_VISION_MODEL` (même clé et URL de base que le fournisseur IA, par exemple `qwen3-vl-30b-a3b` chez OVHcloud) active `GET/POST /api/assistant/vision`. Le formulaire d'ajout et de modification propose « Photographier la description » et « Choisir une photo » quand ce modèle est configuré ; l'image est redimensionnée dans le navigateur puis le texte extrait remplit le champ Description, que l'utilisateur relit et peut corriger ou rétablir. La photo n'est pas conservée. Le service de vision peut être facturé séparément.
- Aucune migration ni persistance de conversation : l'historique reste dans la mémoire du navigateur et peut être effacé.

## Application installable et scan d'ISBN

Ces fonctionnalités n'ajoutent aucune route API ni aucun champ au schéma :

- `GET /manifest.webmanifest`, les icônes sous `/icons/` et le service worker `/sw.js` sont servis comme fichiers statiques par le même serveur que l'interface ;
- le service worker ne met jamais en cache les requêtes `/api/*` : sessions, bibliothèques, livres et couvertures restent soumis au réseau et au contrôle d'accès ;
- le scan d'ISBN utilise la route existante `GET /api/metadata/search?q=<isbn>` après validation locale du code EAN-13 ; la caméra reste dans le navigateur et aucune image n'est téléversée ;
- un ISBN-10 ou ISBN-13 saisi manuellement est envoyé à la même route de recherche de métadonnées.

## Persistance et migration

SQLite (`src/server/db/`) avec migrations additives appliquées au démarrage. Le fichier est configurable via `DATABASE_PATH` et doit vivre sur un volume persistant en production.

La migration `v2` ajoute les tables `users`, `sessions` et `libraries`, puis la colonne `books.library_id` (nullable pour les livres existants). Lors de la création du premier compte sur une base existante, les livres sans bibliothèque sont rattachés à sa bibliothèque par défaut « Mon carnet ». Les comptes suivants ne reprennent aucun livre orphelin.

La migration `v3` ajoute le partage et le suivi par membre :

- `library_members` : appartenance d'un compte à une bibliothèque (`owner` ou `member`) ; chaque bibliothèque existante reçoit une appartenance de son propriétaire ;
- `library_invitations` : invitations en attente, uniques par bibliothèque et adresse e-mail ;
- `book_reads` : statut, dates, note et avis d'un membre pour un livre, avec clé primaire `(book_id, user_id)` ; les valeurs existantes des livres sont recopiées pour le propriétaire de leur bibliothèque.

Les colonnes historiques de suivi de `books` sont conservées pour la compatibilité mais ne servent plus de source de vérité au profit de `book_reads`. La migration reste additive et n'efface aucune donnée.

La migration `v4` ajoute les emplacements physiques :

- `locations` : arborescence de la bibliothèque (`parent_id`, `level`, `name`), avec des index uniques sur les noms frères ;
- `books.location_id` : référence facultative vers un emplacement, avec `ON DELETE SET NULL` pour que supprimer un emplacement ne supprime jamais de livre.

Les livres existants ont un `location_id` null et sont donc « Non rangés ». La suppression d'une bibliothèque supprime ses emplacements par cascade, comme ses livres. La migration est additive et n'efface aucune donnée existante.

La migration `v5` ajoute `cover_cache` :

- `isbn` (clé primaire), `status` (`found` ou `missing`), `content_type`, `data` (BLOB), `source`, `fetched_at`.

Les couvertures existantes stockées en base ne sont pas modifiées par la migration. Les images récupérées par le service portent une URL locale `/api/covers/isbn/<isbn>`.

La migration `v6` ajoute `cover_uploads` pour les téléversements manuels :

- `id` (clé primaire), `library_id` (référence à la bibliothèque, suppression en cascade), `content_type`, `data` (BLOB), `created_at`.

Les images téléversées portent l'URL locale `/api/covers/uploads/<id>`. La migration est additive et ne modifie pas les livres existants.

La migration `v7` recopie le type de chaque livre dans ses tags :

- `novel` → `roman`, `comic` → `bd`, `manga` → `manga`, `essay` → `essai`, `other` → `autre` ;
- le tag n'est ajouté que s'il n'est pas déjà présent (comparaison insensible à la casse et aux espaces), sans retirer les tags existants ;
- la colonne historique `books.type` est conservée pour la compatibilité ; elle n'est plus lue par l'application et les nouveaux livres y reçoivent la valeur technique `other`.

La migration `v8` ajoute la préférence de bibliothèque par défaut :

- `users.default_library_id` : référence facultative vers une bibliothèque, avec `ON DELETE SET NULL` ;
- chaque compte existant reçoit la première bibliothèque à laquelle il a accès (possédées puis partagées, de la plus ancienne à la plus récente), ou aucune s'il n'en a pas.

Quand une bibliothèque par défaut est supprimée ou qu'un membre perd l'accès à une bibliothèque partagée, la préférence est réaffectée à la première bibliothèque accessible restante, ou vidée s'il n'en reste aucune. La migration est additive et ne modifie ni les bibliothèques ni les autres données.

La migration `v9` ajoute la reprise des informations des livres existants :

- `books.enrichment_checked_at` : date de la reprise des métadonnées, `NULL` pour les livres antérieurs à la migration ;
- au démarrage, les livres avec ISBN dont la reprise n'est pas marquée sont complétés une fois (auteur, description, tags, couverture) à partir des fournisseurs existants, sans écraser les champs déjà renseignés ; un ISBN invalide est marqué sans appel externe et une panne de fournisseur laisse la reprise à refaire ;
- les livres créés ensuite sont marqués dès leur insertion et ne sont pas repris automatiquement.

La migration est additive et ne modifie aucune valeur métier des livres existants.

La migration `v10` ajoute les prêts :

- `book_loans` : `id`, `book_id` (référence au livre, suppression en cascade), `direction` (`lent` ou `borrowed`), `counterparty`, `loaned_on`, `due_on`, `returned_on` ;
- un index sur `book_id` et un index unique partiel sur `book_id` où `returned_on IS NULL`, qui garantit au plus un prêt en cours par livre.

La table ne modifie pas les livres existants et aucun prêt n'est créé par la migration. Supprimer un livre ou une bibliothèque supprime ses prêts par cascade.

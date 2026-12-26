# Mediatech Playbook

Workflow and rules for developing this project. **All rules live here — AGENTS.md only links to this file.** Business vocabulary and rules live in [docs/BUSINESS.md](docs/BUSINESS.md). Keep this file short and current.

## Meta

- Every new rule, convention or workflow decision must be written into this playbook (and get a GitHub issue).
- Every feature and every code path must be tested: happy paths, edge cases, invalid input and boundaries. No untested code lands on main; refactor untestable code rather than skipping tests.

## Project shape

- TypeScript strict ESM, Node >= 22.22.2, npm only.
- Stack validée : **front** React 19 + Vite + TypeScript (`src/web/`), **back** Fastify 5 + TypeScript (`src/server/`), **stockage** SQLite via `better-sqlite3` derrière une couche de persistance.
- Tests : Vitest + Testing Library pour le domaine, l'API et les composants ; Playwright pour les E2E. Les tests unitaires/intégration vivent à côté du code (`src/**/*.test.ts[x]`), les E2E dans `e2e/`.
- No runtime dependencies unless genuinely needed and justified in an issue. Prefer Node built-ins and existing dependencies. Dépendances runtime justifiées par les issues #25–#28 : React/Vite, Fastify, better-sqlite3, zod. `@zxing/browser` et `@zxing/library` sont justifiées par les issues #68 et #70 pour lire les codes-barres sur iOS, où `BarcodeDetector` n'est pas disponible, et pour les indices de décodage ZXing.
- Domaine métier : `src/domain/` reste pur (types, fonctions, aucune dépendance HTTP/DB/UI). Les adaptateurs (stockage, HTTP, UI) restent fins ; aucune règle métier dans `src/server/` ou `src/web/`.
- L'accès aux données passe par une couche de persistance testable ; l'interface React ne parle qu'à l'API, jamais directement au stockage.
- L'interface est installable comme PWA (manifeste, icônes et service worker dans `public/`) et peut scanner un ISBN avec la caméra ; le scan reste local au navigateur et n'ajoute aucune route API.
- Les comptes locaux vivent dans `src/server/accounts/` (mots de passe, sessions, garde d'authentification), les bibliothèques dans `src/server/libraries/` et les livres dans `src/server/books/`. Chaque livre est rattaché à une bibliothèque, elle-même rattachée à un seul utilisateur.
- Business source of truth: [docs/BUSINESS.md](docs/BUSINESS.md). Update it with any domain change.
- UI components are built once in a shared module and reused across all views; never redevelop per view.
- Design proposals are standalone interactive HTML pages in `design/`; la direction « Carnet » est validée et sert de référence visuelle à l'application.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev | `npm run dev` (front Vite 5173 + API Fastify 3000) |
| Typecheck | `npm run typecheck` (serveur puis front) |
| Build | `npm run build` (front + serveur dans `dist/`) |
| Start | `npm start` (sert le build de production) |
| Test | `npm test` (Vitest : domaine, API, composants) |
| Coverage | `npm run test:coverage` |
| E2E | `npm run test:e2e` (Playwright contre le build de production ; `npx playwright install chromium` une fois) |

CI runs `npm ci` → `npm run typecheck` → `npm run build` → `npm test` on Node 22 and 24, `npm run test:coverage` (seuils bloquants) sur Node 24, les tests E2E Chromium, puis construit l'image Docker et teste le conteneur. Le workflow `Deploy production` se déclenche après une CI verte sur `main` et déploie sur Fly.io si `FLY_DEPLOY_ENABLED=true`. CI must be green before merging.

## Rules

1. Never weaken compiler flags (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `noUnused*`, etc.) to make code pass; fix the code.
2. No `any`. Use `unknown` and narrow it; external input is validated at boundaries.
3. ESM relative imports use the `.js` extension even for `.ts` sources.
4. Domain rules live in pure functions in `src/domain/`; no HTTP, database or UI imports there.
5. External input (HTTP, files, env, forms) is validated; return typed errors, never raw exceptions.
6. Secrets come from environment variables. Never hardcode or commit secrets, and never log tokens, passwords, cookies or personal data.
7. Database changes, when introduced, are additive and backward-compatible; never drop or rename in place.
8. New runtime dependencies require an issue explaining why built-ins or existing dependencies cannot cover the need.
9. Keep functions small and single-purpose.
10. Behaviour changes update docs (`README.md`, `docs/BUSINESS.md`, this playbook) in the same PR.
11. API errors use one consistent JSON shape (`{ error: string }`) with the right status code; never leak stack traces.
12. Components are built once globally and reused across views; extract shared UI/logic instead of duplicating per view.
13. Design artifacts are delivered as standalone HTML pages saved in `design/` on the local system; always give the user the local path/link. Propose several alternatives and let the user choose before implementation.
14. Money is integer cents; dates are ISO strings (`AAAA-MM-JJ`). Keep business calculations in pure domain functions.
15. Tests cover happy paths, edge cases, invalid input and boundaries; test the domain without I/O.
16. La date du jour est fournie par l'adaptateur serveur (fuseau `APP_TIMEZONE`, `Europe/Paris` par défaut) ; le domaine reçoit toujours `today` en paramètre et reste déterministe.
17. Les appels externes (Open Library, BnF, Google Books pour les couvertures) passent par des fournisseurs isolés, avec timeout, User-Agent, cache et tests à `fetch` mocké. Les couvertures téléversées ne déclenchent aucun appel externe. La BnF est appelée en repli des recherches ISBN (format 10/13) sans résultat ou en erreur côté Open Library, et en dernier repli des couvertures via son service Couvertures par ISBN. Le repli Google Books utilise l'API officielle si `GOOGLE_BOOKS_API_KEY` est définie, sinon ViewAPI sans clé ; l'échec de l'API officielle bascule sur ViewAPI. Une réponse `500` du service Couvertures BnF signifie « pas d'image » et n'est pas une panne. Une panne des sources renvoie `502 { error }` et n'empêche pas la saisie manuelle.
18. La production tourne sur un seul processus Node et un seul volume SQLite. Ne pas passer à plusieurs réplicas sans revoir la persistance. Le déploiement se fait uniquement depuis `main` via le workflow GitHub, après CI verte. Les secrets et le jeton Fly ne sont jamais commités.
19. Toute URL de production doit être protégée par `APP_PASSWORD` (Basic Auth) ; `/api/health` reste public. Secrets requis : GitHub `FLY_API_TOKEN` ; variables GitHub `FLY_DEPLOY_ENABLED` (false par défaut) et, si besoin, `FLY_APP_NAME`/`FLY_APP_URL` ; secrets Fly `APP_PASSWORD`/`APP_USERNAME` ; fichiers Fly `Dockerfile`, `fly.toml`, volume `mediatech_data`. `SESSION_COOKIE_SECURE` (facultatif) force le drapeau `Secure` du cookie de session ; il vaut `true` par défaut en production et ne se désactive que pour un test HTTP local. Les instructions de bootstrap et de coût sont dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
20. Auth locale et cloisonnement : toute route API hors `/api/health`, inscription, connexion et déconnexion exige une session locale valide. Un utilisateur ne peut lister, lire ou gérer que les bibliothèques dont il est propriétaire ou membre, et les livres qu'elles contiennent ; une ressource sans accès répond `404`, et une action de gestion réservée au propriétaire par un membre répond `403`. Les livres appartiennent toujours à une bibliothèque. Le propriétaire invite l'adresse d'un compte local existant ; l'invitation ne donne accès qu'après acceptation. Les informations bibliographiques sont communes, le statut, les dates, la note et l'avis sont propres à chaque membre. Un retrait ou un départ supprime son suivi dans la bibliothèque, pas les livres. L'inscription est publique ; sur une base existante, le premier compte créé reprend les livres sans bibliothèque dans sa bibliothèque « Mon carnet ». Garder `APP_PASSWORD` en production pour empêcher un tiers de créer ce premier compte. Chaque utilisateur peut désigner sa bibliothèque par défaut parmi toutes celles auxquelles il a accès, y compris une bibliothèque partagée ; la préférence est propre au compte, stockée côté serveur, et la modifier ne change aucun droit. Si elle est supprimée ou devient inaccessible, la première bibliothèque accessible restante devient la bibliothèque par défaut.
21. Mots de passe et sessions : hachage scrypt avec sel (crypto natif, aucune dépendance runtime supplémentaire), jamais de mot de passe en clair ; jeton de session opaque stocké uniquement sous forme de hash ; cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production, 30 jours maximum. Ne jamais journaliser mots de passe, jetons, cookies ni données de compte sensibles. Les tests couvrent l'inscription, la connexion, la déconnexion, l'expiration, l'isolation entre deux comptes sans partage et l'accès des membres à une bibliothèque partagée.
22. Emplacements physiques : une bibliothèque possède son arbre propre Bâtiment › Salle › Étagère ; un livre a au plus un emplacement facultatif, à n'importe quel niveau. L'emplacement est partagé et tous les membres peuvent gérer l'arbre. Les noms sont nettoyés et uniques entre frères ; une étagère ne contient pas de sous-emplacement. Supprimer un emplacement retire ses descendants et rend les livres concernés « Non rangés » sans jamais les supprimer. Un emplacement d'une autre bibliothèque n'est jamais utilisable. La recherche inclut le chemin des emplacements ; un filtre sur un bâtiment ou une salle inclut ses sous-niveaux.
23. Couvertures : le serveur récupère une couverture uniquement par ISBN (Open Library Cover, puis Google Books API officielle si clé configurée sinon ViewAPI sans clé, puis service Couvertures de la BnF), avec timeout, User-Agent, limite de taille, validation du type image et cache SQLite positif/négatif. La provenance et la date de récupération sont conservées ; une couverture BnF est créditée dans la fiche. Une absence confirmée par une source joignable renvoie `404` et invite au téléversement ; seule une panne de toutes les sources renvoie `502`. Aucune URL d'image fournie par l'utilisateur n'est téléchargée côté serveur. Les membres peuvent aussi téléverser une image (JPEG, PNG, WebP ou GIF, 2 Mo maximum) : le serveur la valide par signature binaire, la stocke dans SQLite sous une URL locale `/api/covers/uploads/<id>` protégée par la session et le cloisonnement de la bibliothèque, et le téléversement reste disponible sans ISBN comme repli d'une récupération indisponible. Sans ISBN, aucune recherche titre/auteur n'est faite. Le cache négatif expire après 24 h ; une panne fournisseur renvoie `502` sans être mise en cache. Chaque changement de ce comportement met à jour `docs/BUSINESS.md` et `docs/API.md`.
24. Liste : les filtres, compteurs, tris et vues sont des helpers front purs et testés (`src/web/list-query.ts`), sans changement d'API ni migration serveur. Les facettes sont les tags (types compris), la note et le statut ; les filtres de tags, compteurs et tris s'appliquent selon les mêmes règles que les autres facettes. OU dans une facette, ET entre facettes ; les compteurs ignorent leur propre facette mais appliquent recherche, statut, emplacement et autres facettes. Les valeurs absentes passent en dernier. Tri et vue sont mémorisés dans `localStorage` ; la vue mobile possède sa propre préférence (`mediatech-mobile-view-v2`), en cartes compactes sur une seule colonne par défaut, sans modifier la vue desktop. Filtres, recherche et emplacement sont réinitialisés au changement de bibliothèque. Toute nouvelle facette, tout nouveau tri ou toute nouvelle vue met à jour `docs/BUSINESS.md`, les tests UI/E2E et la documentation de la liste.
25. Fiche et statut : la fiche d'un livre est un panneau latéral non modal (`src/web/components/Drawer.tsx`) ; un clic sur un autre livre la bascule directement, un clic en dehors, Échap ou le bouton de fermeture la referme. Les autres dialogues restent des `Modal` modaux. Le statut de lecture se change aussi depuis chaque carte et chaque ligne de la liste, sans ouvrir la fiche. Maintenir `docs/BUSINESS.md` et les tests UI/E2E à jour.
26. Fusion et déploiement automatiques : lorsque tous les contrôles CI requis d'une PR sont verts (Node 22 et 24, couverture, E2E Chromium, image Docker et smoke test), fusionner la PR automatiquement (squash), sans attendre de validation humaine supplémentaire, puis suivre la CI de `main` et le workflow `Deploy production`. Ne jamais fusionner si un contrôle est rouge, en attente ou si la PR est en conflit ; ne jamais pousser directement sur `main` ni déployer à la main. Le déploiement reste déclenché par le workflow après CI verte sur `main` (`FLY_DEPLOY_ENABLED=true`) ; signaler tout échec de déploiement.
27. Types en tags : les types de livres (`Roman`, `BD`, `Manga`, `Essai`, `Autre`) ne sont plus un champ distinct ; ils sont stockés et filtrés comme des tags normalisés (`roman`, `bd`, `manga`, `essai`, `autre`). Toute migration qui convertit un type existant le recopie dans les tags sans doublon et sans supprimer la colonne historique ; l'API, le formulaire, les cartes, la fiche, les facettes et les tris ne proposent plus de champ type séparé. Les métadonnées peuvent fournir un type sous forme de tag.
28. Application installable (PWA) : `public/manifest.webmanifest`, les icônes, les métadonnées Apple et `public/sw.js` rendent l'application installable sur Android, iOS et ordinateur sans boutique. Le service worker met en cache la coquille et les fichiers statiques, jamais `/api/*` ; il sert un lancement hors ligne sans garantir les données. L'action « Installer l'application » utilise l'invite native si elle existe, sinon les consignes d'installation, et disparaît en mode installé. Toute évolution de ces fichiers ou de la stratégie de cache met à jour la documentation et les tests E2E (manifeste, service worker, hors ligne, installation).
29. Scan de l'ISBN : la validation ISBN-10/ISBN-13 et EAN-13 est pure dans `src/domain/isbn.ts` ; l'accès caméra et le décodage sont isolés dans `src/web/isbn-scan.ts`, avec le décodeur ZXing (`@zxing/browser` et `@zxing/library`) chargé à la demande. Cette dépendance runtime est justifiée par l'absence de `BarcodeDetector` sur iOS ; le hint `TRY_HARDER`, une résolution élevée et le correctif de rotation ciblé permettent de lire les codes pivotés, avec un test E2E dédié. La caméra n'est ouverte qu'après une action explicite, s'arrête à la détection ou à la fermeture et aucune image n'est envoyée au serveur. Le repli manuel, les erreurs de caméra, le préremplissage automatique à résultat unique et les cas sans résultat ou en panne sont testés ; `docs/BUSINESS.md`, `README.md` et `docs/API.md` restent à jour.
30. Interface mobile — cartes d'abord : sous 640 px, la coque mobile remplace l'en-tête de site, le grand titre et le rail de filtres par une barre compacte (bibliothèque, recherche, réglages), des onglets de statut collants, une feuille unique Rechercher et filtrer, une pastille flottante d'ajout et des cartes compactes sur une seule colonne par défaut, réutilisant la carte du web en plus petit, avec la couverture sur toute la hauteur et un sélecteur de statut compact ; la liste compacte reste disponible. Les bibliothèques, le compte, les emplacements, les invitations et l'installation passent par les feuilles Bibliothèques et Réglages. Les composants partagés (`SearchBox`, `SortField`, `ViewSwitch`, `FilterChip`, `BookCard`) et les règles métier restent uniques ; le desktop, l'API et le schéma ne changent pas. Toute modification de cette structure mobile met à jour `docs/BUSINESS.md`, les tests Vitest/E2E mobiles et la documentation de design.

## Git workflow

- Every task/request gets a GitHub issue first (`gh issue create`). Reference it in the branch, commits and PR (`Closes #N`).
- All work happens on a task branch; never commit or push directly to `main`. Commit and push the branch, then open a PR; the PR is the only way changes reach `main`.
- Branch per change: `feat/...`, `fix/...`, `chore/...`, `test/...`, `design/...`, `ci/...`; include the issue number (e.g. `feat/14-add-loans`).
- Conventional commits (`feat:`, `fix:`, `chore:`, `test:`, `ci:`, `docs:`). One logical change per commit.
- Run `npm run typecheck && npm run build && npm run test:coverage` before pushing (plus `npm run test:e2e` for UI or server flow changes). CI must be green before merging; never bypass it.
- Open the PR against `main`; put `Closes #N` in the body.
- When all required CI checks on the PR are green, merge it automatically (squash) and watch the resulting CI on `main` then `Deploy production`; never merge with red, pending or conflicting checks (rule 26).

## Adding a feature (checklist)

1. Read `docs/BUSINESS.md`; update it with the rule or flow.
2. Branch off `main`.
3. Add/extend pure domain functions in `src/domain/` with tests in `*.test.ts`.
4. Wire the adapter (HTTP/storage/UI) once the stack is chosen, with tests for happy paths and errors.
5. Run `npm run typecheck && npm run build && npm run test:coverage` (and `npm run test:e2e` for UI/server flows).
6. Commit with a conventional message; open a PR with `Closes #N`. Once the PR CI is green, merge it automatically and watch the production deployment (rule 26).

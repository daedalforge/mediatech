# Déploiement production

L'application est conçue pour tourner sur **un seul processus Node** : Fastify sert l'API et le build React, SQLite vit sur un volume persistant. Le déploiement cible est **Fly.io**, avec un workflow GitHub Actions automatique après chaque CI verte sur `main`.

> **État du dépôt :** l'application est déployée sur Fly (`mediatech-daedalforge.fly.dev` et `mediatech.daedalforge.fr`), avec volume SQLite, accès protégé et déploiement automatique après CI verte. La variable `FLY_DEPLOY_ENABLED` est à `true`. La carte bancaire n'est pas encore enregistrée : l'hébergement repose sur le crédit de bienvenue et doit être maintenu en ajoutant une carte dans Fly Billing (5 $/mois de crédit).

## Architecture de production

- image Docker multi-étapes (`Dockerfile`) : build React + serveur TypeScript, puis image d'exécution sans outils de build ;
- une seule Machine Fly (`shared-cpu-1x`, 512 Mo) dans la région `fra` (Francfort), avec `--ha=false` ; `cdg` (Paris) est annoncée en fermeture en 2027, d'où le choix de Francfort pour un nouveau déploiement ;
- volume Fly `mediatech_data` monté sur `/data` ; base SQLite `/data/mediatech.db`, migrations appliquées au démarrage ;
- `tini` sert d'init (récolte des processus enfants et transmission des signaux) ; le script d'entrée corrige les droits du volume puis abandonne root pour exécuter Node avec l'utilisateur `node` ;
- healthcheck Fly et Docker sur `/api/health`, qui reste public ;
- comptes locaux dans la même base SQLite : mots de passe hachés avec scrypt, sessions opaques (hash SHA-256 stocké), cookie `HttpOnly`/`SameSite=Lax`/`Secure` en production ;
- au premier démarrage sur une base existante, le premier compte créé reprend les livres de l'ancien carnet unique dans sa bibliothèque « Mon carnet » ; ensuite chaque compte reste cloisonné à ses propres bibliothèques ;
- HTTPS forcé, aucune autre exposition réseau ;
- sauvegardes automatiques quotidiennes du volume par Fly (rétention configurée à 14 jours, 10 Go de snapshots couverts par le plan Free).

## Choisir le fournisseur

| Option | Coût indicatif (décembre 2026) | Tenue d'une app SQLite | Remarques |
| --- | --- | --- | --- |
| **Fly.io, plan Free** | 5 $/mois de crédit d'usage avec carte ; ~4,40 $/mois pour cette app à Francfort (machine 512 Mo + volume 1 Go, hors trafic/snapshots) | Oui, volume persistant | Recommandé ici. Sans carte : 1 $ de crédit unique (7 jours) et machines arrêtées après 5 min ; pas adapté à une production durable. |
| Railway, plan Hobby | ~5 $/mois incluant un crédit d'usage | Oui, volume inclus | Alternative simple si un compte Railway est déjà ouvert ; vérifier les tarifs. |
| Render, web service gratuit | 0 $ | Non : pas de disque persistant et mise en veille | À éviter pour cette app ; il faut un service payant + disque. |
| VPS (Hetzner, OVH…) | ~4–6 €/mois | Oui, mais à administrer | Docker + sauvegardes + TLS à gérer ; pas d'automatisation GitHub fournie. |

Les prix évoluent : vérifier le [calculateur Fly](https://fly.io/calculator) et la [page tarifs](https://docs.fly.io/about/pricing.md).

## Mise en service (bootstrap unique, déjà effectué pour cette instance)

Prérequis : un compte Fly.io avec une carte (plan Free), [flyctl](https://fly.io/docs/flyctl/install/), et `gh` authentifié sur le dépôt GitHub.

```bash
# 1. Créer l'application et son volume, région Francfort (fra)
fly apps create mediatech-daedalforge
fly volumes create mediatech_data --region fra --size 1 --app mediatech-daedalforge

# 2. Obligatoire en production : protéger l'accès (Basic Auth), en complément des comptes locaux
fly secrets set APP_USERNAME=mediatech APP_PASSWORD='un-mot-de-passe-solide' --app mediatech-daedalforge

# 3. Créer un jeton de déploiement limité à cette app (validité 1 an ici)
fly tokens create deploy --app mediatech-daedalforge --expiry 8760h
```

Copier le jeton complet affiché (il commence par `FlyV1 `), puis :

```bash
gh secret set FLY_API_TOKEN --repo daedalforge/mediatech
# coller le jeton au prompt, sans le mettre dans l'historique du shell

gh variable set FLY_DEPLOY_ENABLED --repo daedalforge/mediatech --body true
```

Si l'application porte un autre nom ou une autre URL, créer le volume avec ce nom puis définir aussi :

```bash
gh variable set FLY_APP_NAME --repo daedalforge/mediatech --body 'mon-nom-fly'
gh variable set FLY_APP_URL --repo daedalforge/mediatech --body 'https://mon-nom-fly.fly.dev'
```

Adapter `fly.toml` (`app`, `primary_region`, `[mounts] source`) et le nom dans les commandes ci-dessus. Le nom `mediatech-daedalforge` est un choix par défaut, pas une réservation de disponibilité.

### Activer le déploiement

1. Vérifier que `FLY_API_TOKEN` et `FLY_DEPLOY_ENABLED` sont bien définis.
2. Ouvrir une PR ou pousser sur `main`. La CI (types, tests, couverture, E2E, image Docker) doit réussir.
3. Le workflow **Deploy production** se déclenche après le succès de la CI sur `main` (`workflow_run`). Il construit et déploie avec `flyctl deploy --remote-only --ha=false`, puis teste `GET /api/health` sur l'URL publique.

Pour déclencher un déploiement manuel après l'activation :

```bash
gh workflow run 'Deploy production' --repo daedalforge/mediatech
gh run list --repo daedalforge/mediatech --workflow 'Deploy production'
```

Le workflow est limité par une protection d'environnement GitHub (`production`) et par la variable `FLY_DEPLOY_ENABLED`.

## Accès protégé

L'application combine deux couches :

1. une protection externe optionnelle **Basic Auth** si `APP_PASSWORD` est défini ;
2. des **comptes locaux** (email + mot de passe) qui cloisonnent les bibliothèques de chaque utilisateur.

Sans `APP_PASSWORD`, l'écran de connexion reste exposé et l'inscription est ouverte : n'importe qui peut créer un compte. En production, poser un secret Fly :

```bash
fly secrets set APP_USERNAME=mediatech APP_PASSWORD='au-moins-8-caracteres' --app mediatech-daedalforge
fly secrets list --app mediatech-daedalforge
```

- Toutes les routes, statique et API, demandent un Basic Auth lorsque `APP_PASSWORD` est défini ; `/api/health` reste public pour les healthchecks.
- Le nom d'utilisateur vaut `mediatech` par défaut ; surchargeable avec `APP_USERNAME`. Le mot de passe doit faire au moins 8 caractères. Utiliser un mot de passe long et unique (gestionnaire de mots de passe).
- Les échecs renvoient `401 { "error": "Authentification requise." }` avec le challenge `WWW-Authenticate`. Le navigateur affiche sa boîte de dialogue et mémorise les identifiants pour l'origine.
- Les secrets Fly ne sont pas versionnés et ne doivent jamais être commités. Le jeton Fly est stocké uniquement comme secret GitHub, limité à l'app.

### Comptes locaux

- Les comptes se créent depuis l'écran « Créer un compte » de l'application. Il n'y a ni rôle administrateur, ni invitation, ni vérification d'email.
- Garder `APP_PASSWORD` actif est fortement recommandé, en particulier lors de la mise à niveau : le **premier compte créé** sur une base existante reprend les livres de l'ancien carnet unique dans sa bibliothèque « Mon carnet ». Sans protection externe, un visiteur pourrait créer ce premier compte.
- Les mots de passe sont hachés avec scrypt ; les sessions durent 30 jours et sont invalidées à la déconnexion. Le cookie de session est `HttpOnly`, `SameSite=Lax` et `Secure` (par défaut en production). Pour un test HTTP local uniquement, définir `SESSION_COOKIE_SECURE=false` ; ne jamais désactiver cette option sur une URL publique.
- Les accès aux bibliothèques et aux livres d'un autre compte renvoient `404`. L'interface ne liste que les bibliothèques de l'utilisateur connecté.

## Application installable et caméra

- L'application est une PWA : `manifest.webmanifest`, les icônes et `sw.js` sont copiés dans le build et servis par Fastify comme les autres fichiers statiques ; aucune route API ni configuration Fly supplémentaire n'est nécessaire.
- La caméra et le service worker exigent un contexte sécurisé. Fly fournit HTTPS en production ; en local, utiliser `http://127.0.0.1` ou `http://localhost`, pas une adresse IP distante en HTTP.
- Le service worker met en cache la coquille de l'application et les fichiers statiques, jamais `/api/*`. Après un déploiement, le navigateur recharge la page depuis le réseau et récupère les nouveaux fichiers ; aucune migration n'est nécessaire.
- L'action « Installer l'application » et le scan d'ISBN n'ajoutent aucun secret ni variable d'environnement. La caméra reste dans le navigateur et aucune image n'est téléversée.

## Google Books (couvertures et résumés, optionnel)

Open Library et la BnF ne demandent aucune clé. Google Books utilise par défaut l'API publique ViewAPI, sans clé, pour les couvertures et pour résoudre l'ISBN des résumés ; la description du résumé est ensuite lue sur la page Google Books correspondante. Pour utiliser l'API Google Books officielle (recommandé si disponible) pour les couvertures et les résumés, créer une clé API Google Books dans Google Cloud, puis la poser comme secret Fly :

```bash
fly secrets set GOOGLE_BOOKS_API_KEY='la-cle-google-books' --app mediatech-daedalforge
fly secrets list --app mediatech-daedalforge
```

- `GOOGLE_BOOKS_API_KEY` est facultative ; sans elle, l'application continue d'interroger ViewAPI et la page Google Books pour les résumés.
- Si l'API officielle échoue malgré la clé, ViewAPI prend le relais pour les couvertures et les résumés (puis la page Google Books pour les résumés).
- Les clés ne sont jamais commitées ni affichées dans les journaux.

## Assistant IA (optionnel)

Sans configuration, « Le bibliothécaire » fonctionne avec la recherche et la rédaction locales : aucune donnée n'est envoyée à un fournisseur de langage. La recherche hors bibliothèque (niveau A) interroge les catalogues publics (BnF, Open Library, Google Books) avec les mots utiles de la question, sans le suivi de lecture, les avis ou les notes. Pour les titres et auteurs, Open Library est interrogée en premier et la BnF prend le relais si Open Library échoue ou ne trouve rien. Google Books n'intervient pas dans la recherche texte et peut renvoyer un quota anonyme épuisé sans bloquer ce repli. Pour activer la rédaction par un modèle de langage, créer une clé chez un fournisseur compatible avec l'API Chat Completions d'OpenAI (OpenAI, Mistral, OVHcloud, etc.), puis poser la clé et le modèle ensemble :

```bash
fly secrets set ASSISTANT_API_KEY='la-cle-du-fournisseur' ASSISTANT_MODEL='le-modele' --app mediatech-daedalforge
# Exemple avec Mistral :
fly secrets set ASSISTANT_API_KEY='la-cle-mistral' ASSISTANT_MODEL='mistral-small-latest' ASSISTANT_API_BASE_URL='https://api.mistral.ai/v1' --app mediatech-daedalforge
# Exemple avec OVHcloud (gpt-oss-20b, moins cher que le 120b) :
fly secrets set ASSISTANT_API_KEY='la-cle-ovh' ASSISTANT_MODEL='gpt-oss-20b' ASSISTANT_API_BASE_URL='https://oai.endpoints.kepler.ai.cloud.ovh.net/v1' --app mediatech-daedalforge
# Transcription de la dictée iOS (même clé et URL de base que le fournisseur IA) :
fly secrets set ASSISTANT_TRANSCRIPTION_MODEL='whisper-large-v3' --app mediatech-daedalforge
fly secrets list --app mediatech-daedalforge
```

- Pour couper toute l'IA payante (rédaction, transcription iOS et photo de description) sans retirer les secrets ni désactiver le bibliothécaire local, poser le secret `ASSISTANT_AI_ENABLED=false` ; Fly redémarre la Machine et l'assistant répond en mode local :

  ```bash
  fly secrets set ASSISTANT_AI_ENABLED=false --app mediatech-daedalforge
  # Réactiver l'IA :
  fly secrets set ASSISTANT_AI_ENABLED=true --app mediatech-daedalforge
  ```

  La variable est aussi présente dans `fly.toml` (`[env]`, `ASSISTANT_AI_ENABLED = "true"`). Un secret Fly homonyme l'emporte sur cette valeur ; après avoir modifié `fly.toml`, redéployer, ou retirer le secret (`fly secrets unset ASSISTANT_AI_ENABLED --app mediatech-daedalforge`) pour que la valeur du dépôt s'applique. Avec `false`, aucun fournisseur IA n'est instancié : les routes de transcription et de vision répondent indisponible, les actions « Parler » (transcription serveur) et « Photographier la description » disparaissent, et le bibliothécaire conserve la recherche, les catalogues externes et la réponse locale. Les clés et modèles IA peuvent rester en place.
- `ASSISTANT_API_BASE_URL` est facultative et vaut `https://api.openai.com/v1` par défaut. `ASSISTANT_API_KEY` et `ASSISTANT_MODEL` doivent être définis ensemble ; une configuration incomplète empêche le démarrage. `ASSISTANT_TRANSCRIPTION_MODEL` est facultative, nécessite `ASSISTANT_API_KEY` et réutilise `ASSISTANT_API_BASE_URL` ; sur OVHcloud, `whisper-large-v3` et `whisper-large-v3-turbo` sont disponibles. `ASSISTANT_VISION_MODEL` suit la même règle pour la lecture d'une photo de description (voir ci-dessous).
- Le fournisseur reçoit, pour les livres locaux, le titre, l'auteur, la bibliothèque, les tags, la description, le statut de lecture, l'emplacement et le prêt en cours sélectionnés ; pour les notices externes, le titre, l'auteur, l'ISBN, les tags, la description et la source. Il ne reçoit jamais les avis ni les notes personnelles (étoiles), ni le suivi d'un autre membre. La conversation n'est pas stockée côté serveur.
- Si la question décrit un personnage, une intrigue ou un univers, ou si la recherche locale et la recherche directe dans les catalogues ne trouvent rien, le fournisseur IA reçoit une seconde fois la question seule pour proposer jusqu'à trois titres candidats, même si des livres locaux correspondent à un mot générique comme « shonen » ; chaque titre est ensuite vérifié dans les catalogues et seules les notices réellement trouvées sont affichées, les titres analysés passant avant les résultats directs. Cette analyse ajoute un appel (et un coût potentiel) uniquement dans ce cas ; elle ne s'applique pas aux questions d'ISBN ni aux pannes de catalogues.
- En cas de panne, de délai dépassé ou de réponse invalide du fournisseur, l'assistant retombe sur la réponse locale ; l'interface indique « Réponse locale » au lieu de « Réponse IA ».
- La lecture de la réponse utilise l'API vocale du navigateur (Chrome, Edge, Safari selon les cas). La dictée utilise cette API hors iOS ; sur iOS, où WebKit peut ne fournir l'audio qu'à la première session vocale d'un onglet (bug WebKit connu, voir [WebKit #84786](https://github.com/WebKit/WebKit/pull/84786)), le panneau enregistre l'audio avec `MediaRecorder` (bouton Parler / Arrêter) puis le fait transcrire par `POST /api/assistant/transcription`. L'audio est envoyé au fournisseur configuré (par exemple Whisper via OVHcloud), limité à 2 Mo et à 60 secondes, et n'est ni stocké ni journalisé par Mediatech ; la synthèse reste dans le navigateur. Sans `ASSISTANT_TRANSCRIPTION_MODEL`, la dictée navigateur reste le comportement, avec le clavier en repli. Les navigateurs sans dictée gardent la saisie clavier. La session de reconnaissance est arrêtée après chaque transcription et la dictée et la lecture ne démarrent pas simultanément.
- Aucune migration n'est nécessaire. Facturer et surveiller l'usage du fournisseur ; la Machine Fly n'héberge aucun modèle.
- La recherche dans les catalogues externes n'ajoute aucun nouveau service payant ni clé supplémentaire ; l'analyse d'indice utilise le fournisseur IA déjà configuré et la clé Google Books existante reste facultative. La transcription audio utilise le fournisseur configuré et peut être facturée séparément. Aucun site n'est aspiré : seules les API publiques de catalogues sont interrogées.

### Photo de description (OCR, optionnel)

Le champ Description du formulaire de livre peut être rempli depuis une photo de la 4e de couverture lorsqu'un modèle de vision est configuré, avec la même clé et la même URL de base que le fournisseur IA :

```bash
fly secrets set ASSISTANT_VISION_MODEL='qwen3-vl-30b-a3b' --app mediatech-daedalforge
```

- `ASSISTANT_VISION_MODEL` est facultatif et nécessite le fournisseur IA (`ASSISTANT_API_KEY` et `ASSISTANT_MODEL`). Exemple OVHcloud AI Endpoints : `qwen3-vl-30b-a3b`.
- La photo est redimensionnée et recompressée dans le navigateur (JPEG, plus grand côté 1600 px, 2 Mo maximum), envoyée une fois au serveur puis au fournisseur ; elle n'est ni stockée ni journalisée par Mediatech.
- Le texte extrait est tronqué à 700 caractères et renvoyé à l'utilisateur, qui le relit et peut le corriger ou rétablir la description précédente avant d'enregistrer.
- Sans modèle de vision, l'action « Photographier la description » n'apparaît pas et aucun appel n'est fait.
- Le service peut être facturé à l'usage ; une photo de résumé coûte une fraction de centime sur un modèle de vision OVHcloud.

## Exploitation

```bash
fly status --app mediatech-daedalforge
fly logs --app mediatech-daedalforge
fly ssh console --app mediatech-daedalforge
fly volumes snapshots list --app mediatech-daedalforge
```

- **Sauvegardes** : snapshots automatiques Fly (rétention 14 jours). Restaurer un snapshot remplace le volume ; à faire avec précaution, idéalement en créant d'abord un volume de restauration (voir la [documentation Fly](https://docs.fly.io/volumes/snapshots.md)).
- **Déploiements** : une seule Machine, donc une courte interruption pendant le redémarrage. `auto_stop_machines` est désactivé pour éviter les démarrages à froid et rester dans un usage prévisible.
- **Rollback applicatif** : revenir à un commit antérieur par PR et laisser la CI redéployer. Les migrations SQLite sont additives ; ne pas rétrograder une base sans sauvegarde.
- **Migrations** : les migrations de `src/server/db/migrations.ts` sont appliquées automatiquement au démarrage ; sauvegarder le volume avant de déployer une migration importante.

## Vérifier localement

```bash
npm ci
npm run typecheck && npm run build
npm run test:coverage
npm run test:e2e
npm run start            # http://127.0.0.1:3000

docker build -t mediatech .
docker run --rm -p 3000:3000 -e SESSION_COOKIE_SECURE=false -v mediatech_data:/data mediatech
```

Le build local et la CI produisent le même type d'image. L'image force `NODE_ENV=production` ; le cookie de session y est donc `Secure` par défaut. Le test HTTP du conteneur en CI désactive explicitement ce drapeau. La CI construit l'image et teste le conteneur : healthcheck, création d'un compte, session, création d'une bibliothèque et d'un livre, puis relecture via l'API authentifiée.

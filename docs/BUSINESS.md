# Compréhension du métier — Mediatech

Ce document est la source de vérité pour le vocabulaire, les règles et les parcours de Mediatech. Il évolue avec le projet, dans la même PR que les changements concernés.

## 1. Vision

Mediatech est un carnet de lecture multi-comptes. Chaque utilisateur possède ses propres bibliothèques et peut en partager certaines avec d'autres comptes locaux. Il répond toujours à trois questions simples :

- Qu'est-ce que je lis en ce moment ?
- Qu'est-ce que j'ai déjà lu ?
- Qu'est-ce que je veux lire ensuite ?

Les comptes permettent à plusieurs personnes d'utiliser la même installation sans mélanger leurs bibliothèques : chacun possède les siennes et ne voit une bibliothèque partagée que s'il y a été invité. Un livre partagé conserve ses informations bibliographiques communes, tandis que le statut de lecture, les dates, la note et l'avis restent propres à chaque membre. L'objectif reste la simplicité : une vue par bibliothèque, un statut personnel, une fiche.

## 2. Principes directeurs

- **Le statut de lecture au centre** : À lire, En cours, Lu. C'est l'information la plus visible et la plus rapide à changer.
- **Simplicité** : pas de prêts, d'achats, de reventes ni de gestion de stock.
- **Recherche globale** : un seul champ cherche dans toutes les informations d'un livre d'une bibliothèque, y compris sa description, ses tags et son emplacement.
- **Sobriété** : une seule vue principale par bibliothèque, une fiche, un formulaire. L'interface respire.
- **Données cloisonnées et partage choisi** : comptes locaux, aucune fonctionnalité sociale ouverte. Une bibliothèque n'est visible que par son propriétaire et les membres invités ; le suivi de lecture reste propre à chaque membre.
- **Bibliothèques multiples** : un utilisateur peut organiser ses lectures dans plusieurs bibliothèques (par exemple « Romans », « BD », « À lire cet été ») et les gérer librement.

## 3. Concepts

### 3.1 Utilisateur (User)

Un utilisateur est un compte local :

- **nom affiché** (obligatoire) ;
- **email** (obligatoire, unique, normalisé en minuscules ; il sert d'identifiant de connexion) ;
- **mot de passe** (obligatoire, 8 caractères minimum), jamais stocké en clair : seul un hachage scrypt est conservé ;
- **date de création** (horodatage) ;
- **identifiant stable**.

Un compte peut être créé depuis l'interface, puis ouvert et fermé par une connexion et une déconnexion. Il n'existe ni rôle administrateur ni gestion centralisée des comptes dans cette version : chaque utilisateur gère ses propres bibliothèques et peut être membre de celles d'autres utilisateurs.

Une session est ouverte à l'inscription ou à la connexion. Elle repose sur un cookie opaque stocké de façon sécurisée par le navigateur ; le jeton correspondant n'est conservé en base que sous forme de hachage. La session expire au bout de 30 jours ou à la déconnexion.

### 3.2 Bibliothèque (Library)

Une bibliothèque est un espace de rangement partagé par un propriétaire et des membres invités :

- **nom** (obligatoire, 80 caractères maximum) ;
- **propriétaire** (l'utilisateur qui l'a créée et qui gère la bibliothèque) ;
- **membres** (comptes locaux invités et ayant accepté l'invitation) ;
- **invitations en attente** (adresses e-mail de comptes locaux existants) ;
- **date de création** ;
- **identifiant stable**.

Un utilisateur possède zéro, une ou plusieurs bibliothèques et peut être membre d'autres bibliothèques. Les noms sont uniques pour un même propriétaire, sans tenir compte de la casse ni des espaces superflus ; un membre peut donc voir une bibliothèque partagée portant le même nom qu'une des siennes. Chaque utilisateur reçoit une bibliothèque par défaut, « Mon carnet », à la création de son compte. Il peut ensuite désigner comme bibliothèque par défaut n'importe quelle bibliothèque à laquelle il a accès, y compris une bibliothèque partagée : c'est celle qui s'ouvre à la connexion et au rechargement, sur tous ses appareils. Ce choix est personnel et ne change ni les droits ni la bibliothèque par défaut des autres membres. Si la bibliothèque désignée est supprimée ou n'est plus accessible, la première bibliothèque accessible dans l'ordre de la liste (possédées puis partagées, de la plus ancienne à la plus récente) devient la bibliothèque par défaut.

Le propriétaire peut renommer, supprimer et gérer les membres. Les membres peuvent consulter la bibliothèque, y ajouter, modifier et retirer des livres. Tous les membres peuvent gérer les emplacements physiques de la bibliothèque. Un membre peut quitter la bibliothèque ; le propriétaire ne peut pas la quitter ni être retiré. La suppression d'une bibliothèque supprime définitivement ses livres, ses emplacements, ses invitations et les suivis de lecture de ses membres.

**Invitations.** Le propriétaire invite l'adresse e-mail d'un compte local existant. L'invitation apparaît dans le carnet de la personne invitée, qui peut l'accepter ou la refuser ; elle ne donne aucun accès avant acceptation. Le propriétaire peut annuler une invitation en attente. Il n'y a ni envoi d'e-mail, ni lien ou code d'invitation, ni expiration automatique, ni rôle « lecture seule ». Un retrait ou un départ supprime le suivi de lecture du membre pour les livres de cette bibliothèque ; les livres eux-mêmes restent.

### 3.3 Livre (Book)

Un livre est une entrée rangée dans une bibliothèque. Ses informations bibliographiques sont communes à tous les membres ; son suivi de lecture est personnel :

- **bibliothèque** (obligatoire, une seule) ;
- **titre** (obligatoire) ;
- **auteur** (facultatif ; plusieurs auteurs peuvent être saisis dans la même chaîne) ;
- **ISBN** (facultatif, ISBN-10 ou ISBN-13 ; il peut être saisi, trouvé par recherche ou lu par la caméra) ;
- **tags** : étiquettes libres (type, catégorie, genre, envie, etc.) ; les types de livres
  (roman, bd, manga, essai, autre) sont des tags parmi les autres ;
- **description** : résumé libre, facultatif ; il peut être récupéré depuis les catalogues à la demande dans le formulaire d'ajout ou de modification ;
- **couverture** : image ou référence d'image, facultative ;
- **emplacement** : bâtiment, salle ou étagère de la bibliothèque, facultatif ; sans emplacement, le livre est « Non rangé » ;
- **date d'ajout** de l'entrée dans la bibliothèque ;
- pour chaque membre : **statut de lecture** (À lire, En cours, Lu), **date de début**, **date de fin**, **note** (1 à 5 ou absente) et **avis** (texte libre).

Chaque livre possède un identifiant stable et ne peut être consulté qu'à travers une bibliothèque accessible à l'utilisateur connecté, c'est-à-dire dont il est propriétaire ou membre.

### 3.4 Statut de lecture

Trois statuts : `to-read` (À lire), `reading` (En cours), `read` (Lu). Chaque membre possède son propre statut pour un livre partagé ; il peut le changer à tout moment sans modifier celui des autres membres.

### 3.5 Note et avis

La note est une valeur de 1 à 5 étoiles ou son absence. L'avis est un texte libre. Les deux sont propres à chaque membre, facultatifs et indépendants du statut.

### 3.6 Tags

Les tags sont des étiquettes libres et sans hiérarchie qui précisent le type, la catégorie, le genre, l'humeur ou l'usage : « roman », « bd », « manga », « essai », « autre », « science-fiction », « classique », « à relire », « coup de cœur »… Les types de livres ne sont plus un champ séparé : ce sont des tags normalisés comme les autres. Ils sont normalisés (Unicode NFC, minuscules, espaces réduits, sans doublons) et sont inclus dans la recherche globale.

### 3.7 Recherche globale

La recherche porte sur tous les champs textuels d'un livre de la bibliothèque active : titre, auteur, ISBN, description, tags et chemin de son emplacement (bâtiment, salle, étagère). Elle est insensible à la casse et aux accents. Une requête de plusieurs mots exige que chaque mot apparaisse quelque part dans la fiche ou son emplacement. Un ISBN est trouvé avec ou sans tirets. La recherche ne sort jamais de la bibliothèque active.

### 3.8 Couverture

La couverture est optionnelle et partagée comme les autres informations bibliographiques. Pour un livre avec ISBN, l'application peut récupérer une image par ISBN : le service Couvertures du Catalogue général de la BnF est interrogé en premier, puis Open Library Cover, puis Google Books en repli. Le repli Google Books utilise l'API officielle lorsqu'une clé `GOOGLE_BOOKS_API_KEY` est configurée, puis l'API publique ViewAPI de Google Books, qui ne demande pas de clé, pour éviter qu'un quota anonyme épuisé bloque la récupération. Si une source est indisponible, les sources suivantes sont essayées automatiquement. L'image est téléchargée par le serveur, contrôlée (type image, taille maximale), puis stockée dans le cache local SQLite ; une absence confirmée par au moins une source joignable est mise en cache négativement pendant 24 heures. Une réponse « couverture introuvable » (`404`) invite à téléverser une image ; une indisponibilité de service (`502`) est réservée à une panne de toutes les sources. Le serveur ne télécharge jamais une URL d'image fournie par l'utilisateur : il ne connaît que l'ISBN. La provenance (Open Library, Google Books ou BnF) et la date de récupération sont conservées avec chaque couverture en cache ; une couverture issue de la BnF est créditée « Bibliothèque nationale de France (Catalogue général) » avec sa date de récupération dans la fiche du livre.

La couverture récupérée est servie par l'application sous `/api/covers/isbn/<isbn>`. À l'ajout d'un livre, dès qu'un ISBN valide est saisi, la couverture est récupérée automatiquement sans que l'utilisateur ait à cliquer ; le bouton « Récupérer la couverture » reste disponible pour relancer une récupération, et le téléversement manuel reste possible. En édition, on peut récupérer, remplacer, téléverser ou retirer la couverture ; la fiche affiche un état « Couverture manquante » avec les actions « Récupérer la couverture » et « Téléverser une couverture ». Un livre sans ISBN utilise sa couverture existante ou la couverture de repli ; aucune recherche par titre ou auteur n'est faite, mais une image peut être téléversée manuellement.

Le téléversement manuel est le repli lorsque la récupération par ISBN est indisponible ou introuvable, et il fonctionne aussi sans ISBN. Le membre choisit une image JPEG, PNG, WebP ou GIF de 2 Mo maximum ; le serveur contrôle le format par signature binaire, la taille, puis la stocke en SQLite derrière l'URL locale `/api/covers/uploads/<identifiant>`, accessible uniquement aux membres de la bibliothèque. La couverture téléversée est une information bibliographique partagée : tous les membres la voient, peuvent la remplacer ou la retirer. Un fichier invalide ou trop volumineux est refusé avec un message explicite.

### 3.9 Emplacement (Location)

Un emplacement est un lieu physique de rangement, propre à une bibliothèque et partagé avec ses membres. L'arborescence comporte trois niveaux : **Bâtiment › Salle › Étagère**. Une étagère appartient à une salle, une salle à un bâtiment, et un bâtiment n'a pas de parent.

- **nom** (obligatoire, 80 caractères maximum, nettoyé et unique entre emplacements frères) ;
- **niveau** : bâtiment, salle ou étagère ;
- **parent** (facultatif pour un bâtiment, obligatoire pour une salle ou une étagère) ;
- **identifiant stable** et bibliothèque de rattachement.

Un livre possède au plus un emplacement, à n'importe quel niveau de l'arbre : sur une étagère, dans une salle, dans un bâtiment, ou aucun emplacement (« Non rangé »). L'emplacement peut être choisi directement dans le formulaire de création ou de modification du livre, en plus de l'action « Ranger le livre » de la fiche. L'emplacement est une information partagée : tous les membres le voient et peuvent le modifier. Un emplacement supprimé retire aussi ses sous-emplacements et laisse les livres concernés « Non rangés » ; il ne supprime jamais de livre.

### 3.10 Liste, filtres, tri et vues

La liste des livres peut être parcourue en **vue grille** (couvertures) ou en **vue liste dense**. Elle se filtre par **statut**, **tags** (types compris) et **note**, avec le filtre d'**emplacement**. À l'intérieur d'une facette, les valeurs se cumulent (OU) ; entre facettes, elles se cumulent aussi (ET). La recherche globale et le filtre d'emplacement restent combinables avec ces facettes.

Sur mobile, les livres s'ouvrent par défaut en **cartes compactes sur une seule colonne** ; la vue liste compacte reste disponible.

Les compteurs des facettes et des onglets de statut tiennent compte des autres filtres actifs, sans tenir compte de la facette qu'ils décrivent. Les filtres actifs sont visibles sous forme de **puces retirables** ; « Effacer les filtres » remet le statut, les facettes et l'emplacement à zéro sans effacer la recherche. La vue liste propose des en-têtes triables sur le titre, la note, l'emplacement et la date d'ajout ; le menu de tri ajoute l'auteur, la note et les dates de lecture. Les valeurs absentes (note, date, auteur, emplacement) sont placées en dernier.

Le tri est mémorisé dans le stockage local du navigateur. La vue desktop et la vue mobile ont chacune leur préférence : la vue mobile s'ouvre par défaut en cartes compactes sur une seule colonne et peut passer en liste compacte, tandis que la vue desktop reste la grille ou la liste dense. Les filtres, la recherche et le filtre d'emplacement ne sont pas mémorisés et repartent à zéro au changement de bibliothèque. Aucun changement d'API ni migration serveur n'est nécessaire pour cette liste : filtres, tri et vues sont calculés côté client.

### 3.11 Application installable (PWA)

Mediatech est une application web progressive : elle peut s'installer sur un téléphone Android ou iOS depuis le navigateur, sans passer par les boutiques d'applications, et aussi sur ordinateur. Une fois installée, elle s'ouvre en mode autonome, avec son icône sur l'écran d'accueil et sans barre d'adresse.

Le manifeste fournit le nom, les icônes 192 px et 512 px, une icône maskable et la couleur de thème. Le service worker met en cache uniquement la coquille de l'application (page, scripts, styles, polices et icônes) pour permettre son lancement hors ligne ; les requêtes `/api/*` ne sont jamais mises en cache et restent soumises au réseau et à la session. Les données affichées hors ligne ne sont donc pas garanties.

L'action « Installer l'application » utilise l'invite native du navigateur lorsqu'elle est disponible. Sinon, elle affiche les consignes d'ajout à l'écran d'accueil propres à iOS, Android et ordinateur. Elle disparaît quand l'application est lancée en mode installé.

### 3.12 Scan de l'ISBN

Depuis l'ajout d'un livre, l'utilisateur peut scanner le code-barres du livre avec la caméra arrière de son téléphone. Le code-barres peut être présenté horizontalement, verticalement ou à l'envers : le lecteur adapte la rotation. Le code lu doit être un EAN-13 commençant par 978 ou 979 et dont la clé de contrôle est valide. Un ISBN-10 ou ISBN-13 saisi ou collé à la main est également accepté par la validation.

Le scan se fait entièrement dans le navigateur : aucune image n'est envoyée au serveur. La caméra n'est ouverte qu'après une action explicite et elle est arrêtée dès qu'un ISBN valide est reconnu ou que le dialogue est fermé. Si la caméra est refusée, absente, occupée ou si le code n'est pas lisible, la saisie manuelle reste disponible dans le même dialogue. Un conseil invite à éloigner légèrement le téléphone lorsque l'image est floue.

Un ISBN reconnu est inscrit dans le champ ISBN et déclenche la recherche de métadonnées existante. Quand un seul résultat correspond, le formulaire est prérempli ; quand plusieurs résultats correspondent, ils sont proposés ; quand aucun résultat n'est trouvé ou que la recherche est indisponible, l'ISBN reste saisi et la fiche peut être complétée manuellement.

## 4. Règles métier

1. **Création d'un livre** : la date d'ajout est la date du jour. Le livre est créé dans la bibliothèque demandée, qui doit être accessible à l'utilisateur connecté (propriétaire ou membre). Le créateur est le premier membre à disposer d'un suivi de lecture pour ce livre ; les autres membres le voient par défaut « À lire », sans note ni avis. Un emplacement facultatif peut être choisi dès la création ; sans emplacement, le livre est « Non rangé ». Si le statut initial est En cours, la date de début est la date du jour. Si le statut initial est Lu, la date de fin est la date du jour (sans date de début).
2. **Passage à En cours** : la date de début devient la date du jour et la date de fin est effacée. Depuis Lu, cela démarre une relecture.
3. **Passage à Lu** : la date de fin devient la date du jour ; la date de début existante est conservée. Depuis À lire, aucune date de début n'est créée.
4. **Passage à À lire** : les dates de début et de fin sont effacées.
5. **Même statut** : rien ne change.
6. **Note et avis** : conservés lors des changements de statut.
7. **Note** : entier de 1 à 5 ou absente.
8. **Dates** : chaînes ISO `AAAA-MM-JJ` ; la date du jour est calculée par le serveur dans le fuseau configuré (`APP_TIMEZONE`, `Europe/Paris` par défaut).
9. **Suppression d'un livre** : un livre retiré quitte la bibliothèque et disparaît pour tous ses membres, avec les suivis de lecture associés ; pas de corbeille ni d'historique dans la version actuelle.
10. **Résumé** : le total et le nombre de livres par statut sont calculés depuis la liste de la bibliothèque active.
11. **Tags** : les tags sont normalisés (NFC, minuscules, espaces réduits) et dédupliqués avant enregistrement.
12. **Recherche** : la recherche globale parcourt titre, auteur, ISBN, description, tags et chemin d'emplacement de la bibliothèque active ; elle est insensible aux accents et à la casse.
13. **Ajout par recherche** : le formulaire d'ajout propose une recherche par titre, auteur ou ISBN. Pour une recherche par ISBN, la BnF Catalogue général est interrogée en premier pour l'ensemble des informations bibliographiques (titre, auteur, tags et description) ; Open Library n'est consultée qu'en repli si la BnF échoue, ne trouve rien ou ne fournit pas toutes les informations attendues (auteur, tags, description). Les recherches par titre ou auteur passent par l'API publique Open Library. Si la recherche BnF par ISBN ne renvoie rien, elle est réessayée avec l'ISBN équivalent (10 ou 13) lorsqu'il existe (préfixe 978 uniquement pour l'ISBN-10). Les résultats préremplissent le formulaire (titre, auteur, ISBN, tags et description quand ils sont disponibles). Les champs manquants d'un résultat BnF (auteur, tags, description) sont complétés par Open Library (réponse de recherche, détail de la notice ou édition) sans écraser les valeurs BnF ; une description existante n'est jamais remplacée. Quand la notice BnF d'une édition ne comporte pas de résumé, une autre édition de la même série et du même tome (même titre principal, sous-titre, langue et auteur) est recherchée dans la BnF pour emprunter son résumé ; l'échec de cette recherche ne bloque pas le résultat initial. Quand la description reste absente pour un ISBN après la BnF et Open Library, Google Books est interrogé (règle 48) ; à défaut de description Google Books, les autres éditions du même ouvrage dans Open Library sont consultées et leur description est utilisée, en préférant la langue de l'édition demandée ; à défaut, une description dans une autre langue peut être reprise. Les métadonnées distinguent la **série** (la saga dont le livre est un tome, ex. « Le Seigneur des Anneaux ») de la **collection** (la collection de l'édition, ex. « Milady » ou « Poche ») : les tags reçoivent la série et la collection en priorité, puis les sujets, dans la limite de trois tags. Open Library fournit la série (`series` de la notice et de l'édition par ISBN) mais pas de collection distincte ; la BnF fournit la série (zone UNIMARC 461$t) et la collection (225$a ou 410$t), ainsi que le type déduit des genres et sujets lorsqu'il est identifiable (`manga`, `bd`, `roman` ou `essai`). Pour une recherche par ISBN, le titre prérempli devient « Série : Titre » quand une série est connue, sans répéter la série si le titre commence déjà par elle ; une recherche par titre ou auteur laisse le titre tel quel. Une couverture récupérée par ISBN peut être liée au livre ; sinon la couverture de repli est affichée. Si les services sont indisponibles, la saisie manuelle reste possible.
14. **Comptes locaux** : l'inscription demande un nom affiché, un email unique et un mot de passe d'au moins 8 caractères. L'email est normalisé en minuscules. Le mot de passe est haché avec scrypt et n'apparaît jamais en clair dans la base, les réponses ou les journaux. Une connexion échouée renvoie un message générique. Un utilisateur peut être propriétaire de ses bibliothèques et membre de celles partagées avec lui.
15. **Cloisonnement** : une fois connecté, un utilisateur ne peut lister, consulter, créer, modifier ou supprimer que les bibliothèques auxquelles il a accès et les livres qu'elles contiennent. Toute route API protégée exige une session valide. Tenter d'atteindre une bibliothèque ou un livre sans en être propriétaire ou membre renvoie `404`, comme pour une ressource inexistante. Un membre qui tente une action réservée au propriétaire (renommer, supprimer, gérer les membres) reçoit `403`.
16. **Bibliothèques** : un utilisateur peut créer, renommer et supprimer les bibliothèques dont il est propriétaire. Le nom est obligatoire, limité à 80 caractères et nettoyé (NFC, espaces réduits). Deux bibliothèques d'un même utilisateur ne peuvent pas porter le même nom, à la casse et aux espaces près. Supprimer une bibliothèque supprime définitivement ses livres, ses emplacements, ses invitations en attente et les suivis de lecture de ses membres.
17. **Reprise des livres existants** : lors de la première inscription sur une base issue de la version mono-utilisateur, les livres qui n'ont pas encore de bibliothèque sont rattachés à la bibliothèque par défaut « Mon carnet » de ce premier compte. Les comptes suivants ne reprennent jamais de livres orphelins.
18. **Session** : le cookie de session est `HttpOnly`, `SameSite=Lax`, limité au chemin `/`, expirant après 30 jours, et marqué `Secure` en production. Un jeton absent, invalide ou expiré est refusé avec `401`. La déconnexion supprime la session côté serveur et efface le cookie.
19. **Rôles dans une bibliothèque** : le propriétaire gère le nom, la suppression et les membres. Un membre peut consulter et compléter les livres ; il ne peut ni renommer ni supprimer la bibliothèque, ni inviter ou retirer des membres. Un membre peut quitter la bibliothèque. Le propriétaire ne peut pas quitter sa propre bibliothèque ni en être retiré.
20. **Invitations** : seul le propriétaire invite, à partir de l'adresse e-mail d'un compte local existant. Une invitation en attente ne donne pas accès à la bibliothèque. La personne invitée peut l'accepter (elle devient membre), la refuser, ou le propriétaire peut l'annuler. Une invitation vers un membre existant ou déjà en attente est refusée. Les invitations d'une bibliothèque supprimée disparaissent.
21. **Suivi de lecture par membre** : le statut, les dates de début et de fin, la note et l'avis sont propres à chaque membre actif de la bibliothèque et ne sont pas visibles ni modifiables par les autres membres. Les informations bibliographiques (titre, auteur, ISBN, tags, description, couverture, date d'ajout, emplacement) sont communes ; modifier un tag ou une autre information partagée ne change le suivi d'aucun membre.
22. **Retrait et départ** : retirer un membre ou quitter une bibliothèque supprime son appartenance et son suivi de lecture pour les livres de cette bibliothèque ; les livres et le suivi des autres membres restent. Un membre retiré perd immédiatement l'accès (`404` sur la bibliothèque).
23. **Création de bibliothèque** : le créateur en devient propriétaire. La bibliothèque par défaut « Mon carnet » créée à l'inscription a son propriétaire comme seul membre.
24. **Reprise des données existantes** : la migration qui introduit le partage crée une appartenance de propriétaire pour chaque bibliothèque existante et copie, pour chaque livre, le statut, les dates, la note et l'avis existants dans le suivi de son propriétaire. Les livres sans bibliothèque restent en attente et sont repris par le premier compte créé, comme avant.
25. **Arborescence des emplacements** : chaque bibliothèque possède son propre arbre Bâtiment › Salle › Étagère. Les noms sont uniques entre frères à la casse près, nettoyés (NFC, espaces réduits) et limités à 80 caractères. Une étagère ne peut pas contenir de sous-emplacement. Un emplacement d'une autre bibliothèque n'est jamais utilisable.
26. **Affectation d'un livre** : un livre a au plus un emplacement, facultatif, à n'importe quel niveau. L'emplacement est partagé avec les membres de la bibliothèque ; les membres le voient et peuvent le déplacer. Un nouveau livre est « Non rangé » par défaut.
27. **Gestion des emplacements** : tous les membres d'une bibliothèque peuvent créer, renommer et supprimer ses emplacements. Aucune action de gestion d'emplacement n'est réservée au propriétaire.
28. **Suppression d'un emplacement** : supprimer un bâtiment ou une salle retire aussi ses sous-emplacements. Les livres qui y étaient rangés ne sont jamais supprimés : ils deviennent « Non rangés ». La confirmation indique le nombre de livres concernés. Les livres de cet emplacement affichent « Non rangé ».
29. **Filtre, recherche et tri par emplacement** : sélectionner un bâtiment inclut ses salles et ses étagères ; sélectionner une salle inclut ses étagères ; un filtre « Non rangés » isole les livres sans emplacement. La recherche inclut le chemin des emplacements. Le tri par emplacement ordonne les chemins et place les livres non rangés en dernier.
30. **Migration des emplacements** : la migration additive crée la table des emplacements et une référence facultative `location_id` sur les livres. Les livres existants restent « Non rangés ».
31. **Couvertures par ISBN** : pour un livre avec ISBN, le serveur cherche la couverture auprès du service Couvertures du Catalogue général de la BnF par ISBN, puis chez Open Library Cover, puis chez Google Books. Une source indisponible est ignorée et les sources suivantes sont essayées automatiquement. Le repli Google Books utilise l'API officielle si `GOOGLE_BOOKS_API_KEY` est définie, sinon l'API publique ViewAPI sans clé ; l'échec de l'API officielle bascule sur ViewAPI. Les requêtes ont un délai maximal, un User-Agent et une limite de taille ; seuls les contenus `image/jpeg`, `image/png`, `image/webp` et `image/gif` sont acceptés. Une image trouvée est conservée en cache avec sa provenance et sa date de récupération ; une absence confirmée par au moins une source joignable est mise en cache négativement pendant 24 heures et renvoie `404`. Une panne réseau de toutes les sources n'est pas mise en cache et renvoie `502`. L'API BnF répond `500` lorsque la notice ne contient pas d'image : cette réponse est traitée comme une absence de couverture, pas comme une panne. La date de récupération et la mention « Bibliothèque nationale de France (Catalogue général) » sont affichées dans la fiche pour les couvertures issues de la BnF.
32. **Sécurité des couvertures** : l'application ne télécharge jamais une URL fournie par un utilisateur. Le serveur ne construit ses requêtes qu'à partir de l'ISBN et des fournisseurs autorisés ; la couverture locale est servie par `/api/covers/isbn/<isbn>`. Une image téléversée est reçue directement, validée par sa signature binaire (jamais par le type déclaré), limitée à 2 Mo et servie par `/api/covers/uploads/<identifiant>` avec `X-Content-Type-Options: nosniff`. Les types actifs (SVG, HTML) et les URL arbitraires sont refusés ou ignorés.
33. **Actions sur la couverture** : le formulaire d'ajout et d'édition et la fiche d'un livre peuvent récupérer ou remplacer une couverture par ISBN, téléverser une image de remplacement et retirer la couverture. À l'ajout, dès qu'un ISBN valide est saisi, la couverture est récupérée automatiquement sans clic ; le bouton « Récupérer la couverture » reste un rattrapage, et un retrait explicite peut empêcher cette récupération. Une couverture manquante affiche un état explicite et les actions « Récupérer la couverture » (si un ISBN est présent) et « Téléverser une couverture ». Le téléversement est toujours proposé, y compris sans ISBN et lorsque la récupération renvoie une erreur ou une absence d'image. Un livre sans ISBN n'a pas de récupération automatique par titre/auteur.
34. **Migration des couvertures** : la migration additive crée la table `cover_cache` (statut, type, données, source, date) ; elle ne modifie pas les livres existants.
35. **Facettes de la liste** : le statut, les tags (types compris) et la note sont des facettes combinables avec la recherche et l'emplacement. À l'intérieur d'une facette, les choix sont en OU ; entre facettes, ils sont en ET. Les compteurs d'une facette ignorent cette facette mais tiennent compte des autres filtres, de la recherche et de l'emplacement ; les compteurs de statut appliquent recherche, emplacement et facettes. Les filtres actifs sont visibles en puces retirables. « Effacer les filtres » remet statut, facettes et emplacement à zéro sans effacer la recherche.
36. **Tri de la liste** : ajout récent/ancien, lecture la plus récente/ancienne, titre A–Z/Z–A, auteur A–Z/Z–A, note croissante/décroissante, emplacement A–Z/Z–A. Les notes, dates de lecture, auteurs vides et livres non rangés sont placés en dernier.
37. **Vues et préférences** : la grille et la liste dense sont disponibles ; la liste propose des en-têtes triables. Le tri et la vue sont mémorisés dans `localStorage` ; la vue mobile possède sa propre préférence (`mediatech-mobile-view-v2`) et s'ouvre par défaut en cartes compactes sur une seule colonne, sans modifier la vue desktop. Ils survivent à la fermeture du navigateur et ne sont pas synchronisés entre appareils. Les filtres et la recherche ne sont pas mémorisés et sont réinitialisés au changement de bibliothèque.
38. **Liste côté client** : les filtres, compteurs, tris et vues sont calculés dans des helpers front purs et testés ; l'API et le schéma serveur ne changent pas. Aucune migration serveur n'est ajoutée pour cette évolution. Une recherche et des filtres sans résultat affichent un état vide et les actions pour les effacer.
39. **Fiche non bloquante et statut direct** : sur desktop, la fiche d'un livre est un panneau non bloquant. Cliquer sur un autre livre bascule directement la fiche sur celui-ci ; un clic en dehors la referme, comme Échap ou le bouton « Fermer la fiche ». Le statut de lecture se change aussi directement depuis chaque carte et chaque ligne de la liste, sans ouvrir la fiche ; les règles de dates et le suivi par membre restent inchangés.

| Ancien statut → nouveau | Date de début | Date de fin |
| --- | --- | --- |
| → À lire | effacée | effacée |
| → En cours | date du jour | effacée |
| → Lu (depuis À lire) | absente | date du jour |
| → Lu (depuis En cours) | conservée | date du jour |

40. **Migration des couvertures téléversées** : la migration additive crée la table `cover_uploads` (identifiant, bibliothèque, type, données, date) avec suppression en cascade avec la bibliothèque ; elle ne modifie pas les livres existants. Une couverture téléversée référencée par un livre appartient obligatoirement à la bibliothèque de ce livre.
41. **Types en tags et migration** : les types de livres `novel`, `comic`, `manga`, `essay` et `other` sont retirés du modèle et deviennent les tags normalisés `roman`, `bd`, `manga`, `essai` et `autre`. La migration additive recopie le type de chaque livre existant dans ses tags, sans doublon, et conserve la colonne historique `books.type` sans plus l'utiliser. Le formulaire, les cartes, la fiche, les filtres et les tris n'exposent plus de champ type distinct : les tags portent le type comme les autres étiquettes.
42. **Bibliothèque par défaut** : chaque utilisateur désigne, parmi toutes les bibliothèques auxquelles il a accès (possédées ou partagées), celle qui s'ouvre à la connexion et au rechargement. La préférence est propre au compte et stockée côté serveur ; la modifier ne change ni les droits ni le choix des autres membres. À la création du compte, « Mon carnet » est la bibliothèque par défaut. Si la bibliothèque par défaut est supprimée ou n'est plus accessible, la première bibliothèque accessible restante (possédées puis partagées, de la plus ancienne à la plus récente) devient la bibliothèque par défaut ; s'il n'en reste aucune, la préférence est vide et la prochaine bibliothèque créée devient la bibliothèque par défaut.
43. **Application installable** : Mediatech est installable depuis le navigateur sur Android, iOS et ordinateur, sans publication dans les boutiques. Le manifeste fournit le nom, les icônes 192/512/maskable et l'icône Apple ; le service worker met en cache la coquille de l'application et ses fichiers statiques, jamais les requêtes `/api/*`. L'action « Installer l'application » utilise l'invite native si le navigateur l'expose, sinon affiche les consignes d'installation. Elle est masquée quand l'application est déjà lancée en mode installé. Sur mobile, l'action est dans la feuille Réglages ; sur desktop, dans la barre d'actions. L'installation n'ajoute aucune donnée utilisateur et ne modifie pas les comptes ni les bibliothèques.
44. **Scan de l'ISBN** : le code-barres lu par la caméra est un EAN-13 978/979 à la clé de contrôle valide, converti en ISBN-13 compact. La caméra n'est ouverte qu'après une action explicite, s'arrête après la détection d'un ISBN valide ou à la fermeture du dialogue, et aucune image n'est envoyée au serveur. Le lecteur doit lire le code-barres dans n'importe quel sens, y compris vertical ou à l'envers, et demande une résolution de caméra suffisante pour les codes de livre. L'ISBN détecté est validé, écrit dans le champ ISBN et lance la recherche de métadonnées existante ; avec un seul résultat le formulaire est prérempli, avec plusieurs résultats ils sont proposés, sans résultat ou en cas de panne la saisie manuelle reste possible. Un ISBN-10 ou ISBN-13 saisi manuellement est accepté comme repli. Le scan ne contourne ni le cloisonnement des bibliothèques ni les règles de création et de modification d'un livre.
45. **Interface mobile — cartes d'abord** : sous 640 px, l'en-tête de site, le grand titre et le rail de filtres ne sont pas rendus ; la barre compacte affiche le nom de la bibliothèque (feuille Bibliothèques), la recherche et Réglages, suivie des onglets de statut collants et des livres en cartes compactes sur une seule colonne. Chaque carte reprend le composant de carte du web avec couverture, titre, auteur, emplacement, tags, statut et note, en plus petit. La feuille Rechercher et filtrer regroupe recherche, facettes, emplacement, tri et vue ; la pastille flottante ajoute un livre ; les bibliothèques, le compte, les emplacements, les invitations et l'installation passent par les feuilles Bibliothèques et Réglages. La vue mobile est en cartes par défaut et mémorisée séparément ; la vue desktop, les règles de filtres, de tri, de statut et de fiche, l'API et le schéma restent inchangés.
46. **Reprise des informations des livres existants** : la migration additive `v9` ajoute `books.enrichment_checked_at`. Au démarrage du serveur, les livres existants avec un ISBN dont la reprise n'est pas marquée sont complétés une seule fois à partir des fournisseurs de métadonnées et de couvertures : auteur s'il est vide, description si elle est absente, tags récupérés ajoutés sans doublon dans la limite de 30, couverture si elle est absente. Les valeurs déjà saisies (titre, auteur, description, tags, couverture, emplacement, suivi de lecture) ne sont jamais écrasées. Un ISBN invalide est marqué sans appel externe ; une panne d'un fournisseur laisse la reprise non marquée pour une nouvelle tentative au prochain démarrage. Les livres créés après la migration sont marqués à l'enregistrement et ne sont pas repris.
47. **Récupération du résumé** : les formulaires d'ajout et de modification d'un livre proposent l'action « Récupérer le résumé ». Elle interroge les fournisseurs de métadonnées en utilisant l'ISBN lorsqu'il est valide, sinon le titre et l'auteur : pour un ISBN, la BnF est prioritaire, Open Library complète les champs manquants puis Google Books peut fournir la description (règle 48) ; pour un titre ou un auteur, Open Library est interrogée. Le premier résultat disposant d'une description remplit le champ Description et remplace la saisie existante, sur action explicite. Si aucun résumé n'est trouvé ou si les fournisseurs sont indisponibles, la description saisie est conservée et un message explicite est affiché. Aucun changement d'API ni de schéma n'est nécessaire.
48. **Troisième source de résumé (Google Books)** : pour un ISBN, si la BnF puis Open Library n'ont pas fourni de description, Google Books est interrogé comme troisième source, avant le repli Open Library « autre édition ». L'API officielle Google Books (Volumes) est utilisée lorsqu'une clé `GOOGLE_BOOKS_API_KEY` est configurée ; sinon, ou en cas d'échec ou d'absence, l'ISBN est résolu par l'API publique ViewAPI puis la page Google Books correspondante est lue (hôte Google Books contrôlé) pour extraire le titre et la description. La description est nettoyée (entités HTML, balisage), tronquée à 700 caractères ; une description existante n'est jamais remplacée ; l'échec de Google Books est ignoré lorsque la BnF ou Open Library ont déjà répondu. Google Books peut aussi fournir le titre et l'auteur en dernier repli quand aucun autre fournisseur n'a de résultat. Les recherches titre/auteur ne sont pas envoyées à Google Books. Aucune nouvelle route API ni migration.

## 5. Parcours principaux

1. **Créer un compte ou se connecter** : nom affiché, email et mot de passe ; la session est conservée au rechargement de la page.
2. **Consulter** : voir les livres de la bibliothèque active en grille ou en liste, filtrer par statut, tags (types compris), note et emplacement, trier et lire les compteurs. Sur mobile, les livres s'ouvrent par défaut en cartes compactes sur une seule colonne ; la vue liste reste accessible. Chaque carte montre son statut, sa note quand elle existe et son emplacement ou « Non rangé ».
3. **Gérer ses bibliothèques** : choisir la bibliothèque active, en créer une nouvelle, la renommer ou la supprimer après confirmation. Le sélecteur distingue les bibliothèques possédées des bibliothèques partagées avec l'utilisateur. Sur mobile, le nom de la bibliothèque ouvre une feuille de choix et de gestion. La bibliothèque active, possédée ou partagée, peut être désignée comme bibliothèque par défaut ; elle s'ouvre alors à la connexion et au rechargement.
4. **Chercher** : une recherche globale sur le titre, l'auteur, l'ISBN, la description, les tags et le chemin d'un emplacement de la bibliothèque active. Sur mobile, le champ est dans la feuille Rechercher et filtrer.
5. **Ajouter manuellement** : titre, auteur, ISBN, statut initial, tags (type compris), description et emplacement dans la bibliothèque active. Si un ISBN est saisi, la couverture est récupérée automatiquement ; elle peut aussi être téléversée ou retirée. Le résumé peut être récupéré depuis le catalogue avec le bouton « Récupérer le résumé ». Sur mobile, l'ajout est accessible par la pastille flottante.
6. **Ajouter par recherche** : chercher un livre par titre, auteur ou ISBN et préremplir le formulaire depuis le résultat choisi. Pour un ISBN, les informations viennent de la BnF en priorité, Open Library servant de repli.
7. **Ouvrir une fiche** : couverture (ou état « Couverture manquante » avec action de récupération si un ISBN est présent et action de téléversement), titre, auteur, ISBN, description, tags, statut, dates, note, avis et emplacement avec une action « Ranger le livre » ou « Déplacer ». Sur desktop, cliquer sur un autre livre bascule la fiche sur ce livre sans la fermer ; un clic en dehors la referme.
8. **Changer de statut** : passer un livre de À lire à En cours puis à Lu, ou revenir en arrière. Le statut peut aussi être changé directement depuis la carte ou la ligne du livre, sans ouvrir la fiche.
9. **Noter et annoter** : attribuer une note de 1 à 5 et rédiger un avis.
10. **Modifier** : corriger le titre, l'auteur, l'ISBN, les tags (type compris) ou la description, récupérer le résumé depuis le catalogue, et récupérer, remplacer, téléverser ou retirer la couverture.
11. **Retirer** : supprimer un livre de sa bibliothèque après confirmation.
12. **Partager** : un propriétaire ouvre « Partager », consulte les membres, invite un compte local existant, annule une invitation en attente ou retire un membre. La personne invitée voit l'invitation dans son carnet et peut l'accepter ou la refuser ; sur mobile, les invitations sont dans la feuille Réglages. Un membre peut consulter les membres et quitter la bibliothèque.
13. **Ranger un livre** : depuis sa fiche, « Ranger le livre » ouvre le choix d'un bâtiment, d'une salle, d'une étagère ou « Non rangé ». Le nouvel emplacement est immédiatement partagé avec les membres.
14. **Gérer les emplacements** : ouvrir « Gérer les emplacements », créer un bâtiment, une salle ou une étagère, renommer ou supprimer. Sur mobile, l'entrée est dans la feuille Réglages. La suppression d'un emplacement habité est confirmée avec le nombre de livres qui deviendront « Non rangés ».
15. **Filtrer, rechercher et trier par emplacement** : choisir un emplacement ou « Non rangés » depuis la barre de la bibliothèque, rechercher un nom de lieu, trier par « Emplacement ».
16. **Récupérer ou téléverser une couverture** : à l'ajout, la couverture est demandée automatiquement dès qu'un ISBN valide est saisi ; depuis la fiche ou le formulaire, l'action « Récupérer la couverture » permet de relancer la récupération. L'image est téléchargée, validée et mise en cache par le serveur. Si la récupération est indisponible ou sans résultat, ou pour un livre sans ISBN, téléverser une image JPEG, PNG, WebP ou GIF de 2 Mo maximum ; le serveur la valide par sa signature binaire et la stocke pour la bibliothèque.
17. **Filtrer, trier et changer de vue** : depuis le rail de filtres, le bandeau de recherche et les contrôles de la liste sur desktop, ou depuis la feuille Rechercher et filtrer sur mobile, combiner tags (types compris), note, statut et emplacement ; retirer une puce ; trier par date, titre, auteur, note ou emplacement ; passer de la grille à la liste. Le tri et la vue restent mémorisés, avec une préférence mobile distincte ; les filtres repartent à zéro au changement de bibliothèque.
18. **Se déconnecter** : fermer la session et revenir à l'écran de connexion.
19. **Installer l'application** : depuis la barre d'actions du carnet sur desktop ou la feuille Réglages sur mobile, utiliser l'invite native du navigateur ou suivre les consignes affichées pour ajouter Mediatech à l'écran d'accueil sur iPhone, iPad, Android ou ordinateur. L'action est masquée quand l'application est déjà lancée en mode installé.
20. **Ajouter un livre en scannant l'ISBN** : dans le formulaire d'ajout, ouvrir « Scanner l'ISBN avec la caméra », cadrer le code-barres du livre et laisser la caméra lire le code. Si la caméra est indisponible ou si le code résiste, saisir l'ISBN dans le même dialogue. L'ISBN est ensuite validé, la recherche de métadonnées est lancée et le formulaire est prérempli ou complété à la main.

## 6. Écrans attendus

- **Connexion / inscription** : écran dédié, formulaire sobre et accessible. En création de compte, le nom affiché et la confirmation du mot de passe sont demandés.
- **Carnet — bibliothèque active (desktop)** : en-tête avec la marque, le compte connecté et la déconnexion ; sélecteur groupé des bibliothèques possédées et partagées, où la bibliothèque par défaut porte la mention « par défaut » ; badge « Par défaut » ou action « Définir par défaut » pour la bibliothèque active ; actions « Nouvelle bibliothèque », « Renommer », « Partager », « Supprimer » pour le propriétaire, ou « Membres » pour un membre ; titre de la bibliothèque active, mention « Partagée par … », synthèse, filtres de statut, recherche globale, rail de filtres et choix de vue. Chaque carte montre la couverture, le titre, l'auteur, le statut, la note quand elle existe, l'emplacement (ou « Non rangé »), un aperçu des tags (type compris) et le suivi personnel du membre connecté. Le statut de chaque carte est modifiable directement. Une barre d'emplacements propose le filtre, le raccourci « Non rangés », le tri et l'affichage en grille ou en liste. La barre d'actions propose aussi « Installer l'application » quand l'application n'est pas installée.
- **Carnet mobile (≤ 640 px)** : barre compacte avec le nom de la bibliothèque (feuille Bibliothèques), la recherche (feuille Rechercher et filtrer) et Réglages ; onglets de statut collants ; cartes compactes par défaut sur une seule colonne (couverture, titre, auteur, emplacement, tags, note, statut modifiable) avec passage possible en liste compacte ; résumé des critères actifs ; pastille flottante « Ajouter ». Les feuilles Bibliothèques et Réglages donnent accès au choix et à la gestion des bibliothèques, au compte, aux emplacements, aux invitations, à l'installation et à la déconnexion.
- **Rail de filtres et contrôles de liste** : sur desktop, rail sombre persistant avec facettes tags (types compris) et note, réinitialisation, compteurs et puces de filtres actifs. Sur mobile, la feuille Rechercher et filtrer réunit recherche, facettes, emplacement, tri et vue ; les onglets de statut restent sous la barre compacte. La liste propose tri, vue et compteur de résultats.
- **Vue liste dense** : tableau avec en-têtes triables, mini-couvertures, titre, auteur, tags, statut modifiable, note, emplacement et date d'ajout.
- **Cartes mobiles (défaut)** : cartes compactes pleine largeur sur une seule colonne, avec couverture étirée sur toute la hauteur de la carte, titre, auteur, emplacement, tags, note et statut compact modifiable ; la fiche s'ouvre au toucher sur la carte.
- **Liste mobile compacte (option)** : lignes pleine largeur avec mini-couverture, titre, auteur, note et statut modifiable ; la fiche s'ouvre au toucher sur la ligne.
- **Dialogue de bibliothèque** : fenêtre modale sobre pour créer ou renommer une bibliothèque, avec validation et message d'erreur si le nom existe déjà.
- **Formulaire de livre** : champs texte, bouton « Récupérer le résumé » pour remplir la description, choix de l'emplacement (bâtiment, salle, étagère ou « Non rangé »), couverture avec aperçu et actions « Récupérer la couverture », « Téléverser une couverture » / « Retirer la couverture », état de couverture manquante, message d'erreur invitant à téléverser une image si la récupération échoue. En ajout, la couverture est récupérée automatiquement dès qu'un ISBN valide est saisi.
- **Invitations reçues** : bandeau listant les bibliothèques partagées en attente, avec « Accepter » et « Refuser » ; sur mobile, le bandeau est dans la feuille Réglages.
- **Dialogue Partager / Membres** : liste des membres avec leur rôle, invitations en attente à annuler, formulaire d'invitation par e-mail pour le propriétaire ; pour un membre, liste des membres et action « Quitter la bibliothèque » après confirmation.
- **Fiche d'un livre** : panneau latéral non bloquant sur desktop, plein écran sur mobile : couverture (ou état « Couverture manquante » avec « Récupérer la couverture » et « Téléverser une couverture », ou « Changer la couverture » quand une image est présente), mention de provenance BnF et date de récupération le cas échéant, titre, auteur, ISBN, emplacement partagé avec l'action « Ranger le livre » ou « Déplacer », description, tags (type compris), statut, note, avis, dates et actions. Un clic sur un autre livre bascule la fiche ; un clic en dehors, Échap ou « Fermer la fiche » la referme.
- **Dialogue Ranger / Déplacer** : arbre à choix unique Bâtiment › Salle › Étagère avec un choix « Non rangé » et le nombre de livres par emplacement.
- **Dialogue Gérer les emplacements** : arborescence avec compteurs, « Nouveau bâtiment », actions ajouter/renommer/supprimer par ligne, total des livres non rangés et accès « Voir les livres ».
- **Dialogue Filtrer par emplacement (desktop)** : « Tous les emplacements », « Non rangés », arbre avec compteurs et sous-niveaux inclus, bouton « Gérer les emplacements » et confirmation du nombre de résultats. Sur mobile, le filtre d'emplacement est un sélecteur dans la feuille Rechercher et filtrer.
- **Formulaire d'ajout / de modification** : fenêtre modale sobre et accessible ; en ajout, un bloc de recherche par titre, auteur ou ISBN précède les champs manuels, avec un bouton « Scanner l'ISBN avec la caméra » ; le champ Description propose l'action « Récupérer le résumé » dans les deux modes.
- **Dialogue Scanner l'ISBN** : aperçu caméra avec cadre de visée, état de la caméra, conseil de mise au point si l'image est floue, message d'erreur explicite si la caméra est indisponible, et champ de saisie manuelle d'un ISBN-10 ou ISBN-13 dans le même dialogue.
- **Dialogue Installer Mediatech** : consignes d'ajout à l'écran d'accueil pour iPhone/iPad, Android et ordinateur, avec un bouton de fermeture ; l'action est remplacée par le dialogue quand le navigateur n'expose pas d'invite native.
- **États vides** : aucune bibliothèque, bibliothèque vide, filtre sans résultat, recherche sans résultat, emplacement sans livre, aucun livre non rangé.
- **Erreurs** : chargement des bibliothèques, chargement des livres, chargement des emplacements, chargement des membres, couverture introuvable, fournisseur indisponible, image téléversée invalide ou trop volumineuse, caméra refusée, absente ou occupée, ISBN scanné ou saisi invalide, invitation refusée ou introuvable, action réservée au propriétaire ; les messages sont affichés dans la langue de l'interface.

## 7. Hors périmètre actuel

Prêts et emprunts, retards, achats, reventes, bénéfice, positionnement dans le stock, amendes, réservations, rôles administrateur ou lecture seule, gestion centralisée des comptes, partage par lien ou code, envoi d'e-mails, invitations envers des comptes inexistants, transfert de propriété, expiration automatique des invitations, vérification d'email, réinitialisation de mot de passe, authentification externe, import/export, applications natives publiées sur l'App Store ou le Play Store, scan d'autres formats de codes-barres, films, jeux et musique, recherche de couverture par titre/auteur sans ISBN, fonctionnalités sociales ouvertes.

## 8. Évolutions possibles

Ajouter d'autres fournisseurs de métadonnées (Google Books pour les notices, autres bibliothèques nationales…), un repli BnF pour les recherches titre/auteur, une recherche de couverture par titre/auteur sans ISBN, statut « abandonné », historique des relectures, tags hiérarchisés, objectifs de lecture, import/export, autres médias, rôle lecture seule, transfert de propriété, plan visuel par étagère, notifications, gestion du profil et du mot de passe par l'utilisateur. Ces ajouts ne doivent pas remettre en cause la simplicité du parcours principal ni le cloisonnement des bibliothèques.

## 9. Hypothèses à confirmer

- v1 centrée sur les livres (romans, BD, mangas, essais) ;
- trois statuts de lecture, sans « abandonné » ;
- auteur, ISBN, tags, description et couverture facultatifs ;
- couvertures récupérées par ISBN chez Open Library, Google Books ou la BnF et mises en cache côté serveur avec provenance et date, ou téléversées manuellement (JPEG, PNG, WebP ou GIF, 2 Mo maximum) et stockées en SQLite ; sans ISBN, couverture existante, couverture téléversée ou couverture de repli, pas de recherche titre/auteur ;
- tags libres, normalisés en minuscules et sans doublons, portant aussi les types de livres (roman, bd, manga, essai, autre) ;
- la recherche globale inclut la description, les tags et le chemin d'emplacement, dans la limite de la bibliothèque active ;
- l'ajout par ISBN/recherche utilise Open Library, avec un repli BnF pour les ISBN ; en cas d'indisponibilité des deux, la saisie manuelle reste le repli ;
- une seule date de début et de fin (pas d'historique de relecture) ;
- comptes locaux avec inscription libre, sans vérification d'email ni réinitialisation de mot de passe dans cette version ;
- chaque bibliothèque a un propriétaire et des membres invités ; il n'y a ni rôle administrateur ni rôle lecture seule ;
- le suivi de lecture (statut, dates, note, avis) est propre à chaque membre ;
- les propriétaires gèrent leurs bibliothèques ; les membres complètent les livres des bibliothèques partagées ;
- une arborescence d'emplacements propre à chaque bibliothèque, partagée avec ses membres ;
- une liste filtrable et triable côté client, avec vues grille/liste et préférences de tri/vue locales au navigateur ;
- un emplacement facultatif à n'importe quel niveau (bâtiment, salle ou étagère), avec le libellé « Salle » ;
- tous les membres gèrent les emplacements ; un emplacement supprimé rend ses livres « Non rangés » ;
- une bibliothèque par défaut « Mon carnet » est créée avec chaque compte, et chaque utilisateur peut ensuite choisir n'importe quelle bibliothèque accessible, y compris partagée, comme bibliothèque par défaut (préférence propre au compte) ;
- application installable comme PWA sur Android, iOS et ordinateur, sans publication dans les boutiques ; la coquille peut se lancer hors ligne, mais les données restent en ligne ;
- scan de l'ISBN par la caméra du téléphone avec validation du code, repli manuel et aucune image envoyée au serveur ;
- les livres existants sans bibliothèque sont repris par le premier compte créé ;
- suppression définitive d'un livre, et suppression en cascade des livres et des suivis d'une bibliothèque supprimée ;
- le retrait d'un membre ou son départ supprime son suivi de lecture dans cette bibliothèque sans supprimer les livres ;
- la suppression d'une bibliothèque supprime ses emplacements, ses livres et les suivis associés ;
- pas de prêts ni de gestion de stock.

## 10. Implémentation actuelle

- Types, constantes et libellés : `src/domain/types.ts`
- Validation ISBN-10/ISBN-13 et lecture des EAN-13 : `src/domain/isbn.ts`
- Appartenance, rôles et invitations : `src/server/libraries/`, API `/api/libraries/:id/members`, `/api/libraries/:id/invitations`, `/api/invitations`
- Bibliothèque par défaut : préférence `users.default_library_id` (migration `v8`), API `PUT /api/libraries/:libraryId/default`, sélection à l'ouverture et marqueur dans `LibraryBar`
- Règles de comptes et de bibliothèques : `src/domain/accounts.ts` (dont le choix de la bibliothèque par défaut)
- Règles pures des livres : `src/domain/library.ts` (création, modification, statuts, note, avis, tags, recherche globale, résumé)
- Règles des emplacements : `src/domain/locations.ts` (noms, niveaux, arborescence, chemins, sous-arbres, filtre, comptages)
- Reprise des livres existants : `src/domain/enrichment.ts` (complétion sans écrasement) et `src/server/books/enrichment.ts` (fournisseurs, lots bornés, marqueur de reprise), migration `v9` (`books.enrichment_checked_at`), lancée au démarrage par `src/server/index.ts`
- Liste : `src/web/list-query.ts` (facettes, compteurs, tri, préférences locales) et composants `FacetFilters`, `FilterRail`, `FilterDialog`, `ListControls`, `BookTable` ; sur mobile, `SearchBox`, `SortField`, `ViewSwitch`, `FilterChip` et `BookCard` sont partagés avec le desktop, tandis que `MobileAppBar`, `MobileBookList`, `MobileControlsDialog`, `MobileLibrariesDialog`, `MobileSettingsDialog`, `MobileListSummary` et `LocationSelect` portent l'interface mobile (cartes par défaut, liste compacte optionnelle)
- Fiche et statut : `src/web/components/Drawer.tsx` (panneau non modal), `BookPanel`, `StatusSelect` (cartes et liste), pilotés par `src/web/Workspace.tsx`
- Formulaire de livre : `src/web/components/BookFormDialog.tsx` (couverture automatique par ISBN, inscription), `LocationPicker` (choix de l'emplacement à la création et à la modification)
- Couvertures : `src/server/covers/` (cache SQLite, fournisseurs service Couvertures de la BnF, Open Library Cover et Google Books API/ViewAPI, téléversement validé par signature dans `cover_uploads`, routes `/api/covers/isbn/:isbn`, `/resolve`, `/meta`, `/api/libraries/:libraryId/covers` et `/api/covers/uploads/:id`)
- Application installable : `public/manifest.webmanifest`, `public/icons/`, `public/sw.js`, enregistrement dans `src/web/main.tsx`, helpers `src/web/pwa.ts`, composant `InstallAppButton`
- Scan de l'ISBN : `src/web/isbn-scan.ts` (décodeur ZXing `@zxing/browser` / `@zxing/library` chargé à la demande, hint `TRY_HARDER`, résolution élevée et correctif de rotation ciblé), `src/web/components/ScanIsbnDialog.tsx`, intégration dans `src/web/components/BookFormDialog.tsx`
- Tests : `src/domain/library.test.ts`, `src/domain/accounts.test.ts`, `src/domain/isbn.test.ts`, `src/web/isbn-scan.test.ts`, `src/web/pwa.test.ts`
- API HTTP : `src/server/` — Fastify, validation Zod, persistance SQLite, comptes locaux (`accounts/`), bibliothèques (`libraries/`), emplacements (`locations/`), couvertures (`covers/`), livres (`books/`), fournisseurs Open Library et BnF (`metadata/`)
- Sécurité : hachage scrypt des mots de passe, sessions opaques stockées hachées, cookie `HttpOnly`/`SameSite=Lax`/`Secure` en production, contrôle d'accès par appartenance (propriétaire ou membre), ressources non accessibles en `404`
- Interface : `src/web/` (React + Vite), avec écran de connexion, sélecteur de bibliothèque, gestion des bibliothèques, invitations, filtre et gestion des emplacements, action d'installation PWA, scanner d'ISBN et coque mobile dédiée sous 640 px (barre compacte, onglets collants, feuilles, cartes compactes et pastille d'ajout)
- Maquettes de référence : `design/carnet.html` ; `design/mobile.html` pour la coque mobile, la vue cartes compactes étant désormais la vue par défaut
- Tests d'intégration : Vitest (domaine, API, composants, helpers de liste, ISBN, scanner simulé, PWA, interface mobile), Playwright (E2E, dont cloisonnement entre deux comptes, partage entre deux comptes, rangement physique, couverture par ISBN, téléversement de couverture, filtres, tri, vues, persistance locale, installation, mode hors ligne, scan réel horizontal et pivoté avec caméra factice, repli manuel, et parcours mobile avec audit axe) et tests du suivi de lecture par membre

# Compréhension du métier — Mediatech

Ce document est la source de vérité pour le vocabulaire, les règles et les parcours de Mediatech. Il évolue avec le projet, toujours dans la même PR que les changements concernés.

## 1. Vision

Mediatech est un outil de gestion de **bibliothèque personnelle** : lire, voir, jouer et écouter, puis savoir ce que l'on possède, où c'est rangé, à qui on l'a prêté, ce que cela a coûté et ce que cela a rapporté.

L'objectif à terme est d'en faire un outil utilisable par des **médiathèques** (plusieurs collections, plusieurs usagers). La v1 se concentre sur un usage personnel, mono-utilisateur.

## 2. Problèmes à résoudre

| Question de l'utilisateur | Réponse attendue dans Mediatech |
| --- | --- |
| Qu'est-ce que je possède ? | Catalogue consultable, filtrable par type, tag, statut. |
| Où est rangé cet exemplaire ? | Emplacement de stockage lisible (zone › étagère › case). |
| À qui l'ai-je prêté ? Depuis quand ? En retard ? | Suivi des emprunts, échéances, retards, retours. |
| Combien ai-je dépensé ? | Historique d'achats et total dépensé. |
| Qu'est-ce que j'ai revendu et combien ai-je gagné ? | Mises en vente, ventes, frais, bénéfice par exemplaire et global. |

## 3. Concepts du domaine

### 3.1 Notice (Work)

Une **notice** porte les métadonnées bibliographiques : titre, créateurs (auteur, réalisateur, etc.), type, année, ISBN, éditeur, tags libres. Plusieurs exemplaires peuvent partager la même notice.

### 3.2 Exemplaire (Copy)

Un **exemplaire** est un objet physique : état, emplacement, achat, mise en vente et revente éventuels. Un exemplaire appartient à une seule notice. Un exemplaire vendu reste dans les données pour l'historique et les statistiques.

### 3.3 Emplacement de stockage

Le positionnement dans le stock est un **emplacement structuré** : zone › étagère › case. Dans l'interface, il est présenté comme un tag d'emplacement, filtrable et cliquable. Ce choix garde le rangement fiable et exploitable par les filtres, contrairement à un texte libre.

### 3.4 Tags

Les **tags libres** servent à qualifier la notice : thèmes, genres, humeur, statut de lecture (« à lire », « coup de cœur »). Ils sont normalisés (Unicode NFC, minuscules, espaces réduits) et dédupliqués. L'emplacement de l'exemplaire reste distinct des tags libres.

### 3.5 Emprunt (Loan)

Un **emprunt** relie un exemplaire à un emprunteur (nom libre en v1) : date de prêt, échéance optionnelle, date de retour éventuelle, note. Un exemplaire ne peut avoir qu'un seul emprunt actif. Un emprunt clôturé reste dans l'historique. Un exemplaire vendu ne peut plus être prêté.

### 3.6 Achat (Purchase)

L'**achat** d'un exemplaire est décrit par une date, un montant en centimes, une provenance et une note. Un don est représenté par un achat de 0 centime. Le prix d'achat sert au calcul du bénéfice de revente.

### 3.7 Mise en vente et revente

La **mise en vente** fixe un prix demandé et une date optionnelle ; elle rend un exemplaire « en vente ». La **revente** enregistre la date, le montant encaissé, les frais éventuels, le canal, l'acheteur et une note. Un exemplaire vendu passe au statut « vendu ».

Bénéfice = montant de la vente − frais − prix d'achat. Si le prix d'achat est inconnu, il compte pour 0 et le bénéfice affiché est une estimation.

### 3.8 Statut d'un exemplaire

Le statut est dérivé, jamais saisi : `sold` > `on-loan` > `for-sale` > `available`.

| Statut | Signification |
| --- | --- |
| `available` | Disponible, non prêté, non en vente, non vendu. |
| `on-loan` | Prêt en cours. |
| `for-sale` | En vente. |
| `sold` | Vendu. |

## 4. Règles métier (invariants)

1. Un exemplaire appartient à une seule notice.
2. Un exemplaire a au plus un emprunt actif à la fois.
3. Un exemplaire vendu ne peut plus être prêté ni vendu une seconde fois.
4. Un exemplaire en cours d'emprunt ne peut pas être mis en vente ni vendu.
5. Un exemplaire en vente ne peut pas être prêté.
6. Un emprunt actif est en retard si son échéance est strictement antérieure à la date du jour.
7. Les montants sont des entiers en centimes ; les dates sont des chaînes ISO `AAAA-MM-JJ` (comparaison lexicographique fiable).
8. Les tags sont normalisés (NFC, minuscules, espaces réduits, dédupliqués).
9. Un exemplaire vendu reste dans les données (historique et statistiques).
10. Le propriétaire peut prêter un exemplaire sans échéance.

## 5. Parcours principaux

1. **Ajouter** un ouvrage : notice + exemplaire + achat en un parcours si possible, avec un minimum de champs obligatoires (titre, type).
2. **Ranger** : renseigner un emplacement et des tags.
3. **Prêter** : depuis une fiche, choisir un emprunteur, une date et une échéance optionnelle.
4. **Rendre** : clôturer l'emprunt ; l'historique est conservé.
5. **Mettre en vente** : fixer un prix demandé ; retirer la mise en vente possible.
6. **Vendre** : enregistrer la vente, les frais et le canal ; afficher le bénéfice.
7. **Consulter** : tableau de bord, catalogue, emprunts, achats, reventes, puis filtrer/rechercher.

## 6. Écrans attendus en v1

- **Tableau de bord** : nombre d'exemplaires, disponibles, prêts en cours et en retard, valeur d'achat, ventes et bénéfice ; activité récente ; accès rapides.
- **Catalogue** : recherche plein texte, filtres par type, statut, tag et emplacement, tri ; fiche détail avec actions rapides (prêter, rendre, mettre en vente).
- **Emprunts** : prêts actifs, retards, historique, bouton rendre.
- **Achats** : liste des achats, dépenses totales, provenance.
- **Reventes** : exemplaires en vente, exemplaires vendus, bénéfice.
- **Emplacements et tags** : vision synthétique et gestion.

## 7. Hors périmètre de la v1

Comptes multiples, réservations, amendes, inscriptions d'usagers, import/export, scan de codes-barres, notifications, prêts entre bibliothèques, recherche fédérée. À réévaluer pour l'ouverture aux médiathèques.

## 8. Préparer l'évolution médiathèque

- séparer dès maintenant **notice** et **exemplaire** ;
- garder des identifiants stables ;
- isoler les règles métier dans `src/domain/` (aucune dépendance HTTP, base de données ou UI) ;
- prévoir plus tard multi-collection, comptes et rôles, usagers, réservations et plusieurs exemplaires par notice.

## 9. Hypothèses à confirmer

- mono-utilisateur pour la v1 ;
- devise en euros ;
- un emprunt actif maximum par exemplaire ;
- l'emplacement est structuré (zone › étagère › case) et les tags libres restent thématiques ;
- un exemplaire vendu est conservé pour l'historique.

## 10. Implémentation actuelle

- Types : `src/domain/types.ts`
- Règles pures : `src/domain/library.ts`
- Tests : `src/domain/library.test.ts`

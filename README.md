# Sama Dahira

Application mobile du Dahira : annonces, calendrier avec réponses de présence, projets avec totaux transparents, cotisations déclarées et confirmées par le trésorier, annuaire des membres, archives et documents.

Technologies : React 18, Vite, TypeScript, PWA (installable, fonctionne hors ligne), Supabase (base de données, connexion, stockage des reçus).

## Lancer l'application

```bash
npm install
npm run dev        # http://localhost:5173
```

Sans accès Supabase, l'application démarre en **mode démonstration** avec des données fictives. L'écran de connexion propose alors quatre profils : Membre, Dirigeant 🎩, Secrétaire général et Trésorier.

## Brancher Supabase

1. Créez un projet sur supabase.com.
2. Ouvrez **SQL Editor**, collez le contenu de `supabase/migrations/001_schema.sql` et exécutez-le.
   Faites de même avec `supabase/migrations/002_droits.sql` (droits d'accès aux tables, indispensable sur les projets récents),
   puis `supabase/migrations/003_organisation.sql` (postes, commissions, règles de cotisation).
   puis `supabase/migrations/004_caisse.sql` (caisse, bons de décaissement, reçus),
   puis `supabase/migrations/005_lieux_paiement.sql` (lieux du Dahira avec leur position, liens de paiement),
   puis `supabase/migrations/006_affiches.sql` (affiches des événements),
   puis `supabase/migrations/007_affiches_projets.sql` (affiches des projets),
   puis `supabase/migrations/008_notifications.sql` (notifications ; voir la section « Notifications » plus bas),
   puis `supabase/migrations/009_documents_fichiers.sql` (documents et archives lus dans l'application),
   puis `supabase/migrations/010_organisateur_position.sql` (Dahira chez un membre, qui partage sa position exacte),
   puis `supabase/migrations/011_annonces_images.sql` (image des annonces, modification des annonces),
   puis `supabase/migrations/012_notification_essai.sql` (bouton « notification d'essai » dans Plus › Notifications).
3. Facultatif : exécutez `supabase/seed.sql` après avoir remplacé les numéros par ceux des comptes officiels.
4. Dans **Authentication > Sign In / Providers**, désactivez « Allow new users to sign up ». Seul le bureau crée les comptes.
5. Copiez `.env.example` en `.env.local` et collez l'URL du projet, la clé `anon` et la clé `service_role` (Project Settings > API).
6. Relancez `npm run dev`. Le bandeau « Mode démonstration » disparaît.

> La clé `service_role` sert uniquement au script d'import. Elle ne doit jamais être publiée ni envoyée sur GitHub.

## Ajouter les membres depuis l'application

Le bureau ajoute les membres dans **Plus > Espace bureau > Membres** : création du compte, rôle, nouveau code, désactivation, envoi du code par WhatsApp.

Cet onglet utilise la fonction serveur `supabase/functions/gerer-membres` (elle seule détient la clé secrète). Pour l'installer :

1. Supabase > **Edge Functions** > **Deploy a new function** > **Via Editor**.
2. Nommez-la exactement `gerer-membres`, remplacez le code d'exemple par le contenu de `supabase/functions/gerer-membres/index.ts`, puis **Deploy function**.

Règles appliquées par le serveur : voir « Postes et droits » ci-dessous. Personne ne change son propre poste ni ne se désactive, et il reste toujours au moins un membre avec le droit « Paramètres ».

**Démarrer à partir de zéro** : sur une base vide, l'écran de connexion propose « Première utilisation : installer l'application ». La personne qui l'utilise devient administrateur et règle ensuite tout dans **Espace bureau > Paramètres** (un guide « Mise en route » la conduit étape par étape). Ce bouton est refusé dès qu'un membre existe.

## Ajouter les membres en masse (fichier CSV)

Remplissez un fichier CSV sur le modèle de `scripts/modele-membres.csv`. Vous pouvez l'exporter depuis Excel ou Google Sheets.

```bash
npm run import-membres -- scripts/membres.csv
```

Le script crée un compte par membre avec un code à 6 chiffres. Il produit le fichier `membres-codes-AAAA-MM-JJ.csv` avec un lien WhatsApp prêt à envoyer pour chaque membre. Supprimez ce fichier après la distribution des codes.

Pour un membre qui a perdu son code :

```bash
npm run import-membres -- --nouveau-code 771234567
```

Le membre se connecte ensuite avec son numéro et son code. Aucun e-mail ni SMS n'est nécessaire.

## Postes et droits

L'organisation se règle dans l'application (**Espace bureau > Paramètres**), sans toucher au code :

- **Postes** : Président, Secrétaire général, Trésorier… On les crée, on les renomme, et on coche leurs droits. Pour changer de bureau, on nomme les nouveaux responsables ; l'historique garde la trace des anciens.
- **Commissions** : liste libre. Sur la fiche d'un membre, on choisit sa commission et s'il en est le dirigeant 🎩 ou l'adjoint.
- **Cotisations** : montant, fréquence (chaque semaine, chaque mois, chaque année, ou une fois à l'adhésion) et date de départ. Le montant peut changer selon la catégorie du membre (homme, femme, enfant…). L'application calcule qui est à jour et qui est en retard.

| Droit | Permet |
|---|---|
| Membres | Ajouter, modifier, désactiver les membres sans poste ; choisir dirigeants et adjoints |
| Publication | Annonces, événements, projets, documents, archives |
| Voir les finances | Voir toutes les cotisations et la situation de chaque membre, sans rien modifier |
| Trésorerie | Confirmer ou rejeter les cotisations, enregistrer un paiement en espèces, numéros officiels |
| Paramètres | Postes, commissions, règles de cotisation, nominations ; comprend le droit « Membres » |

Un **dirigeant ou adjoint** de commission, même sans poste, peut ajouter et modifier les membres simples de sa commission et voir leur situation de cotisation. Tout membre peut consulter, déclarer ses cotisations, voir sa propre situation et répondre aux réunions.

Les droits sont vérifiés dans la base de données et dans la fonction serveur, pas seulement dans l'application.

## Caisse, bons et reçus

**Espace bureau > Caisse** (droit « Voir les finances ») affiche le solde : cotisations confirmées + autres entrées + reliquats rendus − décaissements.

- **Décaisser** (trésorerie) crée un bon numéroté `BD-AAAA-0001` : bénéficiaire (membre ou personne extérieure), commission, projet ou événement, motif, personne qui a autorisé.
- Le bénéficiaire **confirme la réception depuis son compte** (une alerte s'affiche sur son accueil), puis ajoute les **photos des factures** dans Plus > Mes bons de décaissement.
- La trésorerie **clôture** le bon en indiquant le reliquat rendu. Un bon ne se supprime pas : il s'**annule**, avec un motif, et reste visible.
- Chaque cotisation confirmée reçoit un **reçu** numéroté `RC-AAAA-0001`, que le membre ouvre depuis la page Cotiser.
- Bons et reçus s'impriment ou s'enregistrent en PDF (logo, montant en lettres, validations datées, cadre pour le cachet). Leur **code QR** ouvre une page de vérification : un document modifié ou inventé est repéré.
- Les photos (reçus et factures) sont réduites avant l'envoi pour économiser l'espace de stockage.

## Notifications

Les membres activent les notifications dans **Plus › Notifications** (sur iPhone, l'application doit d'abord être ajoutée à l'écran d'accueil).
La base remplit une file d'attente (annonce, événement, paiement confirmé ou rejeté, bon remis) et la fonction `notifier` l'envoie.
Les rappels (veille d'un événement, Dahira de la semaine, cotisations à régler) se règlent dans **Bureau › Paramètres › Rappels**.

Mise en place, une seule fois :

1. Exécutez `supabase/migrations/008_notifications.sql`.
2. Créez la fonction **notifier** (Edge Functions › Deploy a new function › Via Editor) avec le contenu de
   `supabase/functions/notifier/index.ts`, puis désactivez **Verify JWT** dans ses réglages.
3. Dans **Edge Functions › Secrets**, ajoutez `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (fichier local `cles-notifications.txt`,
   jamais publié) et, si vous voulez, `VAPID_SUBJECT` (adresse du site). La clé publique doit être la même que dans `src/config.ts`.
4. Exécutez `supabase/cron_notifications.sql` après y avoir remplacé `VOTRE-PROJET`.

Après une mise à jour de `supabase/functions/notifier/index.ts`, recollez son contenu dans la fonction **notifier** et redéployez-la.

En cas de problème, **Plus › Notifications** affiche la raison exacte de l'échec, et deux essais : « Essai sur ce téléphone »
(affichage seul) et « Essai depuis le serveur » (toute la chaîne, avec le compte rendu de l'envoi : un « HTTP 403 » signale
une clé `VAPID_PUBLIC_KEY` différente de celle de `src/config.ts`).

Les notifications ne fonctionnent pas avec `npm run dev` (pas de service worker) : testez sur le site en ligne.

## Mettre en ligne

```bash
npm run build      # produit le dossier dist/
```

Déployez `dist/` sur Vercel ou Netlify. Les fichiers `vercel.json` et `public/_redirects` sont déjà prêts. Ajoutez les variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans les réglages de l'hébergeur.

## Générer l'APK avec PWABuilder

1. Ouvrez pwabuilder.com et collez l'adresse HTTPS de l'application en ligne.
2. Le manifeste, les icônes et le service worker sont déjà configurés.
3. Choisissez **Android**, puis téléchargez le paquet. Gardez précieusement le fichier de clé de signature fourni : il est nécessaire pour chaque mise à jour.
4. Pour supprimer la barre d'adresse dans l'APK, publiez le fichier `assetlinks.json` fourni par PWABuilder dans `public/.well-known/`, puis redéployez.

## Personnaliser

- Nom, sous-titre et ville : `src/config.ts`
- Couleurs : variables en haut de `src/styles/app.css`
- Logo : remplacez `scripts/logo-source.jpg` (logo rond sur fond noir), puis `npm run icons` pour regénérer le logo et les icônes
- Nom affiché sur le téléphone : `name` et `short_name` dans `vite.config.ts`

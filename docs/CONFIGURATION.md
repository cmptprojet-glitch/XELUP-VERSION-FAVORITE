# Brancher les services de XELUP

Chaque service s'allume tout seul dès que ses clés existent. Tant qu'une clé manque, le bouton correspondant reste caché.

**Où mettre les clés :** Cloudflare → Workers et Pages → `xelup` → Paramètres → Variables et secrets → Ajouter → type « Secret ».
Ne mets jamais une clé dans le code ni dans une conversation.

Dans les adresses ci-dessous, remplace `https://xelup.xelup.workers.dev` par ton nom de domaine quand tu l'auras, et ajoute la nouvelle adresse dans chaque service.

## Avant la première mise en ligne de cette version

La base de données reçoit de nouvelles tables. Cette commande passe **avant** la mise en ligne :

```
npx wrangler d1 migrations apply xelup-db --remote
```

## E-mails (Resend)

| Secret | Où le trouver |
|---|---|
| `RESEND_API_KEY` | resend.com → API Keys, droit « Sending access » |

Une fois ton domaine vérifié chez Resend, change `EMAIL_FROM` dans `wrangler.jsonc`, par exemple `XELUP <bonjour@tondomaine.fr>`. Avant cela, Resend n'écrit qu'à ta propre adresse. Le code de connexion par e-mail s'active alors tout seul.

## Google : connexion, Agenda, Drive

1. console.cloud.google.com → nouveau projet.
2. Active « Google Calendar API », « Google Drive API » et « Google Picker API ».
3. Écran de consentement : type « Externe », autorisations `drive.file` et `calendar.events`.
4. Identifiants → ID client OAuth → Application Web.
   - Origine : `https://xelup.xelup.workers.dev`
   - Adresse de retour : `https://xelup.xelup.workers.dev/api/auth/callback/google`
5. Identifiants → Clé API, limitée à ton site et à « Google Picker API ».

Secrets : `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_PICKER_KEY`.

L'accès à l'agenda est une autorisation dite sensible : Google doit vérifier l'application avant une ouverture au public. En attendant, ajoute les testeurs un par un dans l'écran de consentement.

## Microsoft : connexion, Outlook, OneDrive

1. entra.microsoft.com → Inscriptions d'applications → Nouvelle inscription, comptes « professionnels, scolaires et personnels ».
2. Adresse de retour (Web) : `https://xelup.xelup.workers.dev/api/auth/callback/microsoft`
3. Autorisations Microsoft Graph déléguées : `User.Read`, `Files.Read`, `Calendars.ReadWrite`, `offline_access`.
4. Certificats et secrets → Nouveau secret.

Secrets : `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`.

## Notion

1. notion.so/my-integrations → Nouvelle intégration → type « Public ».
2. Adresse de retour : `https://xelup.xelup.workers.dev/api/auth/callback/notion`
3. Capacités : lire le contenu, et lire les informations de l'utilisateur avec son e-mail.

Secrets : `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET`.

## Apple

Il faut un compte Apple Developer payant.

1. Identifiers → « Services ID » avec « Sign in with Apple ».
2. Adresse de retour : `https://xelup.xelup.workers.dev/api/auth/callback/apple`
3. Keys → clé « Sign in with Apple », puis génère le jeton secret (JWT). Il dure six mois au plus : note la date pour le renouveler.

Secrets : `APPLE_CLIENT_ID` (le Services ID), `APPLE_CLIENT_SECRET` (le jeton).

## Abonnement (Stripe)

1. dashboard.stripe.com → Produits → un abonnement, avec un prix mensuel et, si tu veux, un prix annuel.
2. Développeurs → Webhooks → `https://xelup.xelup.workers.dev/api/billing/webhook`, événements `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
3. Paramètres → Portail client : active-le pour que chacun puisse changer de carte ou arrêter.

Secrets : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY` (facultatif).

Commence avec les clés de test de Stripe.

## Assistant

Rien à ajouter : il utilise Workers AI, compris dans Cloudflare. Dans `wrangler.jsonc` :

- `AI_ENABLED` : `"false"` l'arrête pour tout le monde.
- `AI_DAILY_NEURONS` : plafond quotidien pour toute l'application. `9000` reste sous les 10 000 offerts chaque jour.

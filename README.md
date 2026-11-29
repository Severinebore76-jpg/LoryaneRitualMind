# Loryane Ritual Mind

[Développer, tester et alimenter les rituels personnalisés](docs/RITUELS_PERSONNALISES.md)

Application mobile Expo / React Native et API Node.js. La branche de durcissement
1.0.8 part exactement du binaire App Store 1.0.7 (build iOS 19, commit `bf00d5e`).

## Architecture

- `App.tsx`, `navigation/`, `screens/`, `components/` : application mobile.
- `services/` : session sécurisée, API et identité RevenueCat.
- `backend/` : API Express, comptes MongoDB et contenus quotidiens.
- `backend/data/` : messages et rituels éditoriaux.

Le message du jour reste public. Depuis le correctif 1.0.10, l’achat, la restauration
et l’accès à Loryane+ fonctionnent sans compte. Les douze mois de rituels sont
embarqués dans l’app, comme les méditations, et accessibles hors connexion une fois
le droit RevenueCat reconnu. L’API authentifiée reste disponible pour les anciens
binaires. Le compte Loryane est facultatif. Les favoris et
l’historique restent exclusivement sur l’appareil.

## Configuration locale

Prérequis : Node.js 20 ou plus récent et npm.

```bash
npm install
cp .env.example .env.local
npm --prefix backend install
cp backend/.env.example backend/.env
```

Variables mobiles :

- `EXPO_PUBLIC_API_URL` : URL de l’API, suffixée par `/api`.
- `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` : clé publique SDK iOS.
- `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` : clé publique Android si cette version est distribuée.

Variables serveur :

- `MONGO_URI` : connexion MongoDB.
- `JWT_SECRET` : secret aléatoire d’au moins 32 caractères.
- `REVENUECAT_SECRET_API_KEY` : clé secrète RevenueCat utilisée uniquement côté serveur.
- `CORS_ORIGINS` : origines web autorisées, séparées par des virgules.

Ne jamais placer la clé secrète RevenueCat ou la connexion MongoDB dans une variable
`EXPO_PUBLIC_*`, dans `app.json` ou dans Git.

## Développement et contrôles

```bash
npm start
npm run verify
npx expo-doctor
npx expo export --platform ios
```

`npm run verify` enchaîne le typage strict, le lint sans avertissement, la détection
des fichiers/exports/dépendances inutilisés, la validation des douze mois de contenus,
la recherche de médias strictement dupliqués et les tests de l’API. L’API locale se
lance séparément :

```bash
npm --prefix backend run dev
```

Les tests d’intégration serveur ouvrent brièvement un port local. Ils couvrent
notamment l’inscription, la connexion, le rejet d’un mauvais mot de passe, le profil,
le rôle fondatrice, la protection du contenu premium, la suppression de compte et
le blocage de l’ancienne traversée de répertoires.

## Surveillance

- `/api/health` renvoie un statut sain uniquement si l’API et MongoDB sont disponibles.
- Chaque réponse possède un identifiant `X-Request-Id` permettant de retrouver son
  erreur dans les journaux Render.
- Les journaux de production sont structurés pour permettre les alertes et les recherches.
- `.github/workflows/production-monitor.yml` contrôle la production toutes les quinze
  minutes : santé de l’API, message du jour, authentification premium et non-régression
  de la faille de lecture de fichiers.

Une exécution en échec doit rester visible dans GitHub Actions et déclencher les
notifications GitHub du propriétaire du dépôt.

## Ordre de mise en production 1.0.8

1. Ajouter `REVENUECAT_SECRET_API_KEY`, le nouveau `JWT_SECRET` long et la liste
   `CORS_ORIGINS` dans l’environnement Render.
2. Déployer le backend. La route `/api/rituals/today` est conservée temporairement
   pour ne pas casser la 1.0.7 déjà installée ; toutes les anciennes routes permettant
   de choisir un fichier ou un mois ont été supprimées.
3. Dans le shell Render, accorder une seule fois le rôle créatrice au compte concerné :
   définir temporairement `FOUNDER_EMAIL`, puis exécuter `npm run grant-founder`.
4. Construire la 1.0.8 avec EAS et la tester sur TestFlight : création de compte,
   connexion, achat bac à sable, restauration, suppression de compte, rappel et audio.
5. Publier la 1.0.8, surveiller les erreurs et l’adoption.
6. Après la période de transition, supprimer la route publique `/api/rituals/today`.
   La route 1.0.8 `/api/rituals/today/premium` restera la seule route du rituel.

## Comptes et abonnements

Le correctif 1.0.10 et sa procédure de livraison sont décrits dans
[`docs/ACHAT_SANS_COMPTE_1.0.10.md`](docs/ACHAT_SANS_COMPTE_1.0.10.md).

- Les mots de passe sont hachés avec bcrypt et ne sont jamais renvoyés par l’API.
- Le jeton de session est conservé dans le trousseau sécurisé iOS/Android.
- RevenueCat reçoit l’identifiant aléatoire `loryaneId`, pas l’e-mail comme identité durable.
- Une migration unique relie l’ancienne identité RevenueCat par e-mail à `loryaneId`,
  afin de préserver les abonnements des utilisatrices de la 1.0.7.
- La suppression de compte efface réellement le document MongoDB. Elle n’annule pas
  automatiquement un abonnement Apple, ce qui est expliqué avant confirmation.

## Publication

La version applicative est déclarée dans `app.json` et `package.json`. EAS gère le
numéro de build iOS à distance avec `autoIncrement`. Aucun secret ne doit être ajouté
au dépôt avant une construction ou une publication.

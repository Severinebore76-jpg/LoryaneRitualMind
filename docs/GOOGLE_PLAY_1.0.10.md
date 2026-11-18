# Google Play — préparation de la version 1.0.10

## Sources et périmètre

- Sources mobiles du build iOS 25 : `12b8b4e02b0062ccdbc02aeb38cb7ad1797c1c5c`.
- Base GitHub : `8bc6b9dcedb5d797472004e4cac0c152825d33dc` ; les fonctions du backend de cette base sont conservées. La version des paquets et les corrections de lint déjà présentes dans les sources iOS sont reprises. Aucun déploiement du backend.
- Branche locale de publication dédiée : `publish/android-1.0.10` ; non envoyée sur GitHub.
- Version affichée : 1.0.10 ; identifiant Android : `com.loryane.ritualmind`.
- EAS gère le code de version distant et son incrément automatique. Le code produit doit être supérieur au code 5 déjà chargé dans Google Play.

## Adaptations Android

La lecture des méditations utilise `useAudioPlayer` sans lecture en arrière-plan ni contrôles sur écran verrouillé. Le mode natif `staysActiveInBackground` est désactivé par défaut. L'application ne propose pas d'enregistrement.

- Suppression, lors de la fusion du manifeste, des autorisations d'enregistrement et de service de premier plan ajoutées par `expo-audio`.
- Suppression des deux services inutilisés `AudioControlsService` et `AudioRecordingService` du manifeste fusionné.
- Déclaration de `android.hardware.screen.portrait` comme optionnelle ; l'interface conserve son orientation portrait.
- Image Android explicite dans le profil de production pour permettre une compilation depuis GitHub.
- Le plugin ne modifie que le manifeste Android.

## État Google Play constaté le 18 novembre 2026

- Canal fermé Alpha configuré pour la France ; version 5 (1.0.9) pas encore envoyée pour examen.
- Un second brouillon existe et ne contient aucun app bundle.
- Liste de 15 testeurs sélectionnée ; 0 participant inscrit au test fermé.
- Abonnement `loryane_plus` : forfaits `mensuel` et `annuel`, et offres `essai-7-jours` actifs.
- 14 modifications non envoyées pour examen.
- Déclaration de service de premier plan signalée comme manquante pour les anciens bundles. Réexaminer cette exigence après remplacement de la version par le nouveau bundle sans ces autorisations.
- Nouvelle classification du contenu incomplète ; une classification antérieure existe.
- Déclaration de statut professionnel demandée d'ici février 2027.

## Étapes avant diffusion

1. Compiler le profil Android production avec la clé de signature existante.
2. Vérifier le manifeste fusionné du véritable AAB, sa version et son code.
3. Installer une version de test sur Android et vérifier la connexion facultative, les offres Google Play, achat/restauration de test, rituel et lecture/pause/arrêt des méditations.
4. Finaliser la classification et vérifier les déclarations et instructions de connexion par rapport à cette version.
5. Charger le nouvel AAB dans Alpha, remplacer la release 1.0.9 en attente et soumettre à l'examen Google.
6. Laisser Séverine gérer les adresses des testeurs. Ne pas confondre liste d'adresses et inscription effective au test.
7. Après disponibilité, recueillir de vrais retours et maintenir au moins 12 testeurs inscrits pendant 14 jours consécutifs avant de demander l'accès en production.

Les vérifications de code ne constituent pas une recette native Android ni une validation de paiement Google Play.

## Contrôles réalisés

- TypeScript, ESLint sans avertissement, Knip et validation des contenus : réussis.
- 15 vérifications des offres et de l'écran d'abonnement réussies ; 11 tests d'identité/restauration/calendrier réussis.
- Suite backend complète : 35 tests réussis ; 6 tests HTTP empêchés par l'interdiction d'ouvrir un port local (`listen EPERM 127.0.0.1`). Aucun échec fonctionnel n'est conclu pour ces 6 cas.
- Configuration Android introspectée : version 1.0.10, identifiant conservé, portrait optionnel, règles de suppression des 4 autorisations et des 2 services vérifiées.
- Export Android JavaScript/Hermes : réussi. Les dépendances locales existantes ont été utilisées via un réglage Metro temporaire limité à cette vérification ; le fichier Metro original a été restauré.
- La compilation Android native et le contrôle du manifeste réellement fusionné dans l'AAB restent à effectuer.
- L'accès réseau à `api.expo.dev` depuis le terminal de l'agent est indisponible. L'alternative Web nécessite de connecter GitHub à Expo ; aucune autorisation GitHub supplémentaire n'a été acceptée.
- L'intégration GitHub autorise la lecture mais refuse la création d'un arbre Git (`403 Resource not accessible by integration`). Aucun arbre, commit ni branche de publication n'a été créé sur GitHub par cette tentative. Le code reste disponible dans le clone local.
- Classification : adresse professionnelle et catégorie renseignées ; conditions IARC non acceptées, questionnaire non soumis.
- Liste des testeurs inchangée, conformément à la consigne de Séverine.

## Lancement depuis le Terminal de Séverine

```sh
cd /Users/severinebore/Documents/Codex/2026-11-18/new-chat-4/loryane-android-1.0.10
eas build --platform android --profile production
```

Cette commande compile le code local avec le projet Expo existant. Réutiliser la signature Android existante ; ne pas créer une nouvelle clé ni déclencher un build iOS. Conserver l'URL du build et vérifier son code de version avant import dans Google Play.

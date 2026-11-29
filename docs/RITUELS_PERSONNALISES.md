# Rituels personnalisés de LORYANE Ritual Mind

## Ouvrir le projet dans VS Code

Ouvre `LoryaneRitualMind.code-workspace` avec **Fichier → Ouvrir l’espace de travail à partir d’un fichier**. Cette copie de travail part du code iOS et Android 1.0.10, sur la branche `feature/rituels-personnalises-mobile`. Le point d’entrée est **Accueil → Mon rituel personnalisé**. La page d’abonnement existante s’affiche si l’accès Loryane+ est inactif. La fondatrice et l’abonnée qui a acheté sans créer de compte passent par le contrôle d’accès habituel de l’app.

Si ton VS Code est déjà ouvert sur une autre copie du dépôt et que tu veux y retrouver la branche, enregistre d’abord tes modifications. Depuis cette autre copie sur ce Mac, les commandes suivantes importent la branche locale et l’ouvrent. Git conserve la branche de départ.

```sh
git fetch "/Users/severinebore/Documents/Codex/2026-11-28/new-chat/LoryaneRitualMind" feature/rituels-personnalises-mobile
git switch -c feature/rituels-personnalises-mobile FETCH_HEAD
```

## Relire un cycle

Depuis le terminal intégré, à la racine du projet, exécute les deux commandes suivantes. Sur Mac, la seconde ouvre le fichier généré dans ton navigateur.

```sh
npm run rituels:atelier -- C01
open atelier-rituels.html
```

Réponds aux quinze questions d’affilée dans cet atelier. Sur la page du résultat, **Comparer deux réponses** permet de changer une seule réponse et de lire les deux rituels côte à côte. L’atelier et le téléphone composent le texte avec le même moteur. Pour relire les guides par famille, utilise **Lire les rituels du cycle**. Le menu **Terminal → Exécuter la tâche** de VS Code propose aussi les tâches **LORYANE**.

## Ce que tu modifies au fil du temps

Les textes utilisés par l’application se trouvent dans `content/personalized/`. Chaque cycle possède son propre fichier, de `C01.json` à `C73.json`. Le classeur historique reste une référence de conception. L’app et l’atelier lisent les fichiers JSON du projet.

| Ce que tu veux changer | Où intervenir |
| --- | --- |
| Le thème du cycle | `title` à la racine de son fichier |
| Une question ou un choix affiché | `questions[].text` ou `questions[].options[].label` |
| L’effet concret d’une réponse sur le rituel | `practiceCue` dans le même choix. Relis la phrase complète dans l’atelier |
| Le titre ou le texte d’un guide | Dans `rituals[]`, retrouve la famille, puis modifie `title` ou `guide` |
| Le geste lié à une situation précise | Dans le guide, retrouve `situations` puis l’identifiant de la réponse. `actions` contient les variantes d’écriture, de silence ou de mouvement. `opening` introduit la situation |
| Les autres exercices possibles pour cette situation | `approaches` contient trois paires de textes, chaque fois un titre et une consigne complète |
| Les autres exercices d’une famille pour l’ensemble des cycles | Dans `pratiques.json`, modifie les trois paires de la famille, par exemple `CLARTÉ`. Un guide ou une situation peut avoir son propre `approaches` qui prend priorité |

**Exemple.** Pour revoir ce qui est proposé à une personne qui se sent souvent interrompue, ouvre `C01.json` et cherche `C01-Q05-A`. Tu trouveras d’abord le choix « Des sollicitations successives » avec sa consigne, puis la situation « Retrouver le fil » dans le guide de clarté. Pour retravailler la version écrite de ce geste, modifie `actions → ÉCRITURE`. Pour changer un exercice alternatif comme « Les mots pour reprendre le fil », modifie sa paire dans `approaches`.

Conserve les identifiants, les quatre choix et leur ordre lorsque tu corriges un cycle existant. Si tu changes le sens d’un choix, relis aussi sa consigne et son association à la famille. Les 15 réponses composent les étapes. La variation du geste principal entre quatre exercices assure qu’un seul choix différent modifie aussi le cœur du rituel.

## Ajouter le cycle suivant

1. Crée un brouillon à partir d’un cycle dont la structure te convient.

   ```sh
   npm run rituels -- nouveau C74 C01
   ```

2. Ouvre `content/personalized/brouillons/C74.json`. Donne-lui un titre, écris les questions, les réponses, leurs consignes et les guides. Relis aussi les situations héritées du modèle. Le brouillon est exclu du catalogue mobile.
3. Génère un atelier qui s’ouvre sur ce brouillon.

   ```sh
   npm run rituels:atelier -- C74
   open atelier-rituels.html
   ```

4. Quand le cycle te convient, intègre-le au catalogue du projet puis vérifie-le.

   ```sh
   npm run rituels -- integrer C74
   npm run rituels -- verifier
   npm run rituels:test
   ```

La commande d’intégration vérifie les 5 jours de 3 questions, les 4 choix, les familles, les durées, les consignes et la variation du geste. Elle signale les guides copiés mot pour mot d’un cycle existant. Elle déplace le brouillon dans le catalogue et met à jour l’index du téléphone. Après une simple correction d’un cycle existant, lance directement la vérification et régénère l’atelier. Si une écriture de l’index a été interrompue, `npm run rituels -- preparer` le reconstruit à partir des fichiers du catalogue.

## Du projet au téléphone

Pour lancer le client de développement déjà installé sur un téléphone ou un simulateur compatible, exécute `npx expo start --dev-client` à la racine. Dans une nouvelle copie du dépôt, installe d’abord les dépendances avec `npm ci` et `npm --prefix backend ci`. Le contrôle d’accès utilise la configuration RevenueCat du projet, y compris la clé publique Android pour une session de développement Android. Pour le premier essai natif, utilise un accès fondatrice ou un achat de test Loryane+.

Vérifie le premier achat anonyme, la restauration, le profil fondatrice, la fermeture et la réouverture du questionnaire, l’effacement et la réception du rappel sur appareil. Le test automatique simule les cinq dates, y compris le passage à l’heure d’été. L’atelier HTML accélère les jours pour la relecture.

Le catalogue est **embarqué**. Un changement se voit en local dès que l’atelier est régénéré ou que le client de développement recharge le projet. Pour le rendre disponible aux abonnées, il faut distribuer une version mobile contenant les changements. Commence par une version de test sur TestFlight et le canal de test Google Play. Une action Git ou l’intégration d’un brouillon au catalogue local ne publie rien dans les stores.

## Progression et conservation

- Le cycle démarre sur demande. Trois choix sont ouverts par date du calendrier de Paris. Une journée terminée ouvre la suivante le lendemain. Une journée manquée permet de repartir avec un autre thème.
- Le quinzième choix enregistre d’un seul coup le rituel final et la fin du cycle. Une nouvelle ouverture retrouve le texte conservé. Le cycle suivant peut commencer dès le lendemain.
- Le téléphone conserve une copie du contenu au démarrage du cycle. Une correction éditoriale s’applique aux prochains cycles. Le rituel sauvegardé conserve le texte reçu.
- Chaque profil possède son espace local. L’achat sans compte utilise un espace propre à l’appareil. Les réponses restent sur le téléphone et sont remplacées par le rituel à la fin du cycle. Il n’y a pas de transfert automatique entre appareils ou entre l’espace sans compte et un compte.
- Le rappel du cycle est facultatif. Après les trois réponses d’une journée, il peut annoncer la suivante à 9 h, heure de Paris. L’app conserve le réglage séparément du rappel du message quotidien.
- L’utilisatrice peut effacer un rituel ou toutes ses données de cycles. L’effacement complet est aussi accessible depuis **Profil**, même après la fin d’un abonnement. Après les 73 thèmes, le téléphone attend l’ajout d’un nouveau cycle.

## Repères pour le développement

| Élément | Fichier |
| --- | --- |
| Écran mobile, questions et relecture | `screens/PersonalizedScreen.tsx` |
| Règles des cinq jours et progression | `services/personalized/cycleRules.mjs` et `journey.mjs` |
| Choix de la famille et composition commune à l’atelier | `services/personalized/personalizedRitualComposition.mjs` et `personalizedEditorialPreview.mjs` |
| Sauvegarde locale par profil et rappels | `services/personalized/storage.ts` et `reminder.ts` |
| Commandes éditoriales | `scripts/personalizedContent.mjs` |
| Contrôle du résultat et du parcours | `npm run rituels:test` |

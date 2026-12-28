# LIVE CONNEX

Connecter. Communiquer. Partager. — Next.js (App Router), TypeScript, Tailwind CSS, Supabase.

## État

**Écrit :** inscription, connexion, confirmation et réinitialisation ; profils et avatars ; recherche,
demandes de contact, blocage, signalement ; conversations privées (temps réel, réponse, modification
15 min, suppression, « vu », « écrit… », présence, pièces jointes, recherche, renvoi après coupure) ;
notifications ; paramètres (thème, confidentialité, déconnexion globale, suppression de compte).

**Interface :** barre d'icônes (ordinateur), menu coulissant et barre inférieure (mobile), galerie des
fichiers partagés, installation sur Android. Favoris et Corbeille sont annoncés « bientôt ».

**Testé sur le projet Supabase :** connexion, demande de contact, messages en direct, présence, « vu ».

**Testé sans Supabase réel :** règles SQL/RLS sur un Postgres embarqué avec les schémas Supabase simulés,
validations, fusion des messages, pages publiques et redirections (desktop et mobile).
**Pas encore testé :** e-mails, envoi de fichiers, blocage, suppression de compte, vrai téléphone Android.

**Fil d'actualité :** publications (texte, photo), réactions, commentaires — nécessite
`supabase/migrations/20261228000004_posts.sql`.

**Stories (24 h, contacts) :** nécessitent `supabase/migrations/20261228000005_stories.sql`.

**Langues :** français, anglais, malgache (`lib/i18n/dictionary.ts`). Les e-mails envoyés par Supabase ne
sont pas traduits.

**Reste à faire :** groupes, vidéos et modification dans les publications, administration et modération
(les signalements se consultent dans la table `reports`), notifications push, appels audio/vidéo.

## Mise en route

1. `npm install`
2. Copier `.env.example` en `.env.local` et remplir les valeurs (Supabase > Project Settings > API keys).
3. Vérifier dans le projet Supabase qu'aucune table ou bucket ne porte déjà les noms utilisés par
   `supabase/migrations/`.
4. Dans Supabase > SQL Editor, exécuter dans l'ordre les fichiers de `supabase/migrations/`,
   chacun en une seule fois (le 3e fichier autorise les fichiers audio).
5. Authentication > URL Configuration : Site URL `http://localhost:3000`, Redirect URL
   `http://localhost:3000/**`.
6. `npm run dev`, puis tester avec deux comptes dans deux navigateurs différents.

## Vérifications

```bash
npm run typecheck
npm run lint
npm test
npm run build && npm run test:e2e   # Google Chrome requis
```

## Déploiement Vercel

1. Pousser le code sur GitHub (les fichiers `.env*` sont ignorés).
2. Importer le dépôt dans Vercel (framework Next.js).
3. Ajouter les 4 variables de `.env.example` ; `NEXT_PUBLIC_APP_URL` = URL Vercel.
4. Ajouter `https://<domaine>/**` aux Redirect URLs de Supabase et mettre à jour le Site URL.
5. Tester en preview (inscription, messagerie, uploads), puis promouvoir en production.

## Limites connues

- L'envoi d'e-mails intégré à Supabase est très limité : configurer un SMTP avant d'ouvrir au public.
- Le lien de confirmation s'ouvre dans le navigateur qui a servi à l'inscription (flux PKCE).
- La signature des fichiers est contrôlée côté navigateur ; le serveur impose taille et type déclaré,
  sans analyse antivirus.
- Avatars publics par URL. Pas de chiffrement de bout en bout.
- Offres gratuites Supabase et Vercel : quotas à vérifier avant la production.
- Textes de confidentialité et conditions : projets à faire valider.
- Composants d'interface écrits à la main (sans shadcn/ui) et formulaires sans React Hook Form.

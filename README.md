# 🏆 Boîte à idées IA — Mario Kart Edition

Application interne pour collecter et voter les idées d'usage de l'IA dans l'entreprise. Design inspiré du classement de **Mario Kart 8**.

## Stack

- **React 18** + **Vite**
- **Tailwind CSS** (configuration custom Mario Kart)
- **React Router v6**
- **Supabase** (Postgres + auth lite via prénom/nom)
- **lucide-react** pour les icônes

## Démarrage rapide

```bash
# 1. Installer les dépendances
npm install

# 2. Créer le projet Supabase et exécuter le schéma
#    → ouvrir l'éditeur SQL Supabase et coller supabase/schema.sql

# 3. Configurer les variables d'environnement
cp .env.example .env
# puis renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY

# 4. Lancer le dev server
npm run dev
```

Sans `.env`, l'app démarre quand même en **mode démo** sur le tableau de bord (idées d'exemple), mais l'auth, le vote et la soumission ne fonctionneront pas.

## Pages

| Route       | Accès               | Description |
|-------------|---------------------|-------------|
| `/`         | Public              | Classement style Mario Kart 8 (rang, avatar, idée, tendance, score) |
| `/vote`     | Connecté            | Podium drag & drop (desktop) ou tap (mobile) |
| `/submit`   | Connecté            | Formulaire de soumission d'idée |
| `/admin`    | `is_admin = true`   | Console admin : idées + votes de la semaine |

## Auth lite

Pas de mot de passe. Un utilisateur entre **prénom + nom**. S'il existe déjà en base (clé unique), on récupère son profil. Sinon on le crée. La session est persistée dans `localStorage` (`mk_user`).

Pour passer un utilisateur admin, exécuter dans l'éditeur SQL Supabase :
```sql
update users set is_admin = true where first_name = 'Marie' and last_name = 'Dupont';
```

## Scoring & semaines

- **Rang 1 = 3 pts**, Rang 2 = 2 pts, Rang 3 = 1 pt
- `week_start` = lundi de la semaine en cours (calculé côté client)
- La tendance ↑ ↓ — compare le score de la semaine courante au champ `prev_score` de l'idée
- Le score de la semaine précédente est figé via la fonction Postgres `snapshot_prev_scores()`. À appeler chaque jeudi à 9h via une **Edge Function Supabase** ou un cron externe :
  ```sql
  select snapshot_prev_scores();
  ```

## Personnalisation visuelle

Le dégradé de fond est défini dans [src/index.css](src/index.css) (variables `body`). Les couleurs Mario Kart (or/argent/bronze) sont des classes utilitaires Tailwind (`mk-gold`, `mk-silver`, `mk-bronze`) définies dans [tailwind.config.js](tailwind.config.js) et instanciées comme classes CSS dans [src/index.css](src/index.css).

Les avatars sont des emojis colorés ([src/lib/avatars.js](src/lib/avatars.js)). Pour passer à des PNG, remplacer `emoji` par `image` dans la liste et adapter `AvatarBubble` dans [src/components/AvatarPicker.jsx](src/components/AvatarPicker.jsx).

## Structure

```
src/
  pages/
    Leaderboard.jsx     # Classement public
    Vote.jsx            # Podium 3 slots
    Submit.jsx          # Formulaire d'idée
    Admin.jsx           # Console admin
  components/
    NavBar.jsx
    LoginModal.jsx
    AvatarPicker.jsx    # exporte aussi AvatarBubble
  lib/
    supabase.js
    user.js             # localStorage helpers
    avatars.js
    scoring.js          # week_start, deadline, scoring
  App.jsx
  main.jsx
supabase/
  schema.sql
```

## RLS

Le schéma fourni active RLS avec des politiques **permissives** (lecture/écriture publiques) pour permettre l'auth lite via la clé anon. À durcir en production si besoin (par exemple en passant à une vraie auth Supabase).

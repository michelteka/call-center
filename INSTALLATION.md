# Installation pas à pas (de zéro)

Durée : environ 30 minutes. Préparez un bloc-notes pour y coller 4 informations :
**Project URL**, **clé publique**, **clé secrète**, **adresse Vercel**.

---

## A. Supabase (la base de données)

1. Allez sur **supabase.com**, puis **New project**.
   - Name : `mon-crm` · Region : **Central EU (Frankfurt)** · Database password : **Generate**, puis copiez-le dans le bloc-notes.
   - **Create new project**, puis attendez environ 2 minutes.
2. **SQL Editor** → **New query**.
   Ouvrez `supabase/schema.sql` avec le Bloc-notes, puis **Ctrl+A** et **Ctrl+C**. Collez dans Supabase.
   Avec **Ctrl+F**, remplacez `votre_email@exemple.com` par **votre e-mail** (gardez les apostrophes) et `'Admin'` par votre prénom.
   Cliquez **Run**. Le message attendu est « Success ».
3. *(Facultatif)* **New query** → collez **un seul** de ces fichiers → **Run** :
   - `examples/demo-seed.sql` : 150 leads fictifs pour une démonstration ;
   - ou votre fichier de vrais leads (ex. `kolo-voice-leads.sql`) ;
   - ou rien : vous importerez vos leads depuis le CRM (onglet Import / Export).
4. **Votre compte administrateur** : **Authentication** → **Users** → **Add user** → **Create new user**.
   Même e-mail qu'à l'étape 2, un mot de passe, **Auto Confirm User** coché, puis **Create user**.
5. **Fermer les inscriptions libres** : **Authentication** → **Sign In / Providers** (ou *Providers → Email*).
   Désactivez **Allow new users to sign up**, puis **Save**.
6. **Copier les clés** : ⚙️ **Project Settings** → **Data API** (ou **API**) → copiez la **Project URL** (`https://xxxx.supabase.co`).
   Puis ⚙️ **Project Settings** → **API Keys** :
   - **clé publique** : `anon` (`eyJ…`, onglet *Legacy API Keys*) ou `sb_publishable_…`
   - **clé secrète** : `service_role` (`eyJ…`, onglet *Legacy API Keys*) ou `sb_secret_…` (bouton *Reveal*)
   Utilisez toujours le bouton **Copier** 📋.

---

## B. Préparer config.js (sur votre ordinateur)

1. Ouvrez `config.js` avec le Bloc-notes.
2. Remplacez :
   - `https://VOTRE-PROJET.supabase.co` par votre **Project URL** ;
   - `VOTRE_CLE_ANON_PUBLIQUE` par votre **clé publique**.
   Gardez les guillemets `" "` et les virgules. **Ne mettez jamais la clé secrète ici.**
3. *(Facultatif)* Dans `BRAND`, mettez le nom et la couleur du client.
4. Enregistrez (**Ctrl+S**).

---

## C. GitHub (stocker le code)

1. **github.com** → **+** → **New repository** → nom `mon-crm` → **Private** → **Create repository**.
2. Cliquez sur **uploading an existing file**.
3. Ouvrez le dossier `crm-marque-blanche`, sélectionnez **tout son contenu** (fichiers ET dossiers `api`, `supabase`, `examples`),
   puis faites-le glisser dans la page. `index.html` doit être à la racine du dépôt, pas dans un sous-dossier.
4. **Commit changes**.
5. Vérifiez la liste : vous devez voir `api`, `examples`, `supabase`, `app.js`, `config.js`, `index.html`, `vercel.json`…

---

## D. Vercel (mise en ligne)

1. **vercel.com** → connexion **avec GitHub** → **Add New…** → **Project** → `mon-crm` → **Import**.
2. Framework Preset : **Other**. Ne touchez pas à Build ni à Output.
3. Ouvrez **Environment Variables** et ajoutez exactement :
   - Name `SUPABASE_URL`, Value votre **Project URL** (la même que dans config.js, sans guillemets) ;
   - Name `SUPABASE_SERVICE_KEY`, Value votre **clé secrète**.
4. **Deploy**, puis notez votre adresse (ex. `https://mon-crm-abc.vercel.app`).

---

## E. Relier Supabase à l'adresse Vercel

Supabase → **Authentication** → **URL Configuration** :
- **Site URL** : votre adresse Vercel, puis **Save** ;
- **Redirect URLs** → **Add URL** : votre adresse suivie de `/**`, puis **Save**.

---

## F. Vérifier

1. Ouvrez `https://votre-adresse.vercel.app/api/users` (page de diagnostic). Vous devez voir :
   - `"url_ok": true`
   - `"cle_ok": true`
   - `"test_admin": "OK"`
   - `"test_table_team": "OK (… admins : votre e-mail)"`
   - `"conseil": "Configuration correcte."`
   Sinon, la ligne `conseil` dit quoi corriger. Après chaque changement dans Vercel :
   **Deployments → ⋯ → Redeploy**.
2. Ouvrez `https://votre-adresse.vercel.app`, puis connectez-vous avec le compte créé à l'étape A4.
   En haut à droite, vous devez voir « Votre prénom · Administrateur ».

---

## G. Créer l'équipe

**Réglages** → **Comptes de l'équipe** → nom, e-mail, mot de passe (« Générer »), rôle → **Créer le compte** → **Copier**,
puis envoyez les identifiants à l'agent.
- **Agent** : appelle, mais ne voit pas les Réglages.
- **Superviseur** : peut aussi créer des comptes agents et changer les réglages.

Ne créez plus jamais de compte depuis Supabase : passez toujours par le CRM.

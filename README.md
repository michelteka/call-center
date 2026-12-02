# CRM centre d'appels — édition marque blanche

CRM web pour traiter les leads des formulaires Facebook / Instagram (Meta Lead Ads) par une équipe d'agents :
file d'appels automatique, fiches leads, rappels, statistiques par agent et rapports complets de centre d'appels.

**Marque blanche :** nom, logo, couleur, entreprise et pays se règlent sans toucher au code
(fichier `config.js`, puis directement dans l'onglet **Réglages** du CRM). Chaque client a son propre
déploiement et sa propre base de données : ses leads ne sont jamais mélangés avec ceux d'un autre client.

- **Hébergement des pages :** Vercel (gratuit)
- **Base de données, connexion et temps réel :** Supabase (gratuit)
- **Connexion des agents :** e-mail + mot de passe. Les comptes sont créés **dans le CRM**, uniquement par l'administrateur
  ou par les superviseurs qu'il désigne. Chaque compte créé est automatiquement un agent.

Aucune compilation : ce sont des fichiers HTML/JS statiques.

---

## 1. Contenu du dossier

```
index.html            page du CRM (interface + styles)
app.js                toute la logique (file d'appels, rapports, import/export…)
config.js             configuration du client : clés Supabase, marque, pays
api/users.js          fonction serveur Vercel : création et gestion des comptes (garde la clé secrète)
vercel.json           réglages Vercel
supabase/schema.sql   création des tables, sécurité, temps réel
examples/demo-seed.sql  150 leads fictifs + appels, pour les démonstrations commerciales
```

---

## 2. Créer la base de données Supabase (10 min)

1. Allez sur **https://supabase.com**, créez un compte puis **New project**.
   - Nom : `mon-crm`, mot de passe de base de données : notez-le.
   - Région : **West EU (Ireland)** ou **Central EU (Frankfurt)**, les plus proches du Cameroun.
2. Ouvrez **SQL Editor → New query**.
3. Ouvrez `supabase/schema.sql`, **remplacez `votre_email@exemple.com`** par votre propre adresse (vous serez l'administrateur), collez tout le fichier et cliquez **Run**.
   *Déjà installé une ancienne version ?* Relancez simplement le nouveau `schema.sql` : il met la base à jour sans rien effacer.
4. *(Facultatif, pour une démo)* nouvelle requête : collez `examples/demo-seed.sql`, puis **Run**.
   Pour un vrai client, ne faites rien : il importera ses propres leads depuis l'onglet Import / Export.
5. **Créez VOTRE compte (une seule fois)** : **Authentication → Users → Add user → Create new user**, avec la même adresse
   qu'à l'étape 3, un mot de passe et « Auto Confirm User » coché. Tous les autres comptes se créeront ensuite depuis le CRM.
6. **Fermez les inscriptions libres** : **Authentication → Sign In / Providers** (ou *Providers → Email*) et désactivez
   **« Allow new users to sign up »**. Plus personne ne peut se créer un compte seul.
7. Allez dans **Project Settings → API** (ou **API Keys**) et copiez :
   - **Project URL** (ex. `https://abcd1234.supabase.co`)
   - la clé publique **anon** (`eyJ…`) ou **publishable** (`sb_publishable_…`) → pour `config.js`
   - la clé **service_role** (`eyJ…`, onglet *Legacy API Keys*) ou **secret** (`sb_secret_…`) → pour Vercel uniquement (partie 3)
8. Collez l'URL et la clé publique dans `config.js`. **Ne mettez JAMAIS la clé service_role/secret dans `config.js`.**

> La clé publique est faite pour être visible. Les données sont protégées par la table `team` :
> une personne absente de cette liste, ou désactivée, ne voit **rien** et ne peut **rien** modifier.

---

## 3. Mettre en ligne sur Vercel (5 min)

**Option A : avec GitHub (recommandé)**
1. Créez un dépôt GitHub (privé de préférence) et envoyez-y ce dossier.
2. Sur **https://vercel.com → Add New → Project**, importez le dépôt.
3. Réglages :
   - Framework Preset : **Other**
   - Build Command : *(vide)*
   - Output Directory : *(vide, ou `.`)*
4. Ouvrez **Environment Variables** et ajoutez ces 2 variables (indispensables pour créer des comptes) :
   - `SUPABASE_URL` = votre Project URL
   - `SUPABASE_SERVICE_KEY` = votre clé **service_role** ou **secret**
5. **Deploy**. Vous obtenez une adresse du type `https://mon-crm.vercel.app`.
   (Variables ajoutées après coup ? Deployments → ⋯ → **Redeploy**.)

**Option B : avec la ligne de commande**
```bash
npm i -g vercel
cd dossier-du-crm
vercel --prod
```

Ensuite, dans Supabase → **Authentication → URL Configuration** :
- **Site URL** : `https://mon-crm.vercel.app` (votre adresse Vercel)
- **Redirect URLs** : ajoutez `https://mon-crm.vercel.app/**`

---

## 4. Créer les comptes de votre équipe

Connectez-vous au CRM avec votre compte administrateur, puis onglet **Réglages → Comptes de l'équipe** :

1. Remplissez **Nom affiché**, **E-mail**, **Mot de passe** (bouton « Générer » pour en créer un) et **Rôle**.
2. Cliquez sur **Créer le compte**. Le CRM affiche les identifiants, avec un bouton **Copier** pour les envoyer à l'agent (par WhatsApp, par exemple).
3. L'agent se connecte avec cet e-mail et ce mot de passe. Son nom apparaît en haut, et **tous ses appels sont enregistrés à son nom** :
   pas de liste d'agents à tenir à part, le compte *est* l'agent.

**Les rôles :**

| Rôle | Appeler, voir les rapports | Créer des comptes agents | Créer des superviseurs, changer les rôles | Réglages et marque |
|---|---|---|---|---|
| **Agent** | ✔ | ✘ | ✘ | ✘ (onglet caché) |
| **Superviseur** | ✔ | ✔ (agents uniquement) | ✘ | ✔ |
| **Administrateur** | ✔ | ✔ | ✔ | ✔ |

Pour donner à quelqu'un le droit de créer des comptes, l'administrateur lui attribue le rôle **Superviseur**.

**Gérer un compte existant** (même tableau) : **Mot de passe** pour lui en donner un nouveau, **Désactiver** pour bloquer immédiatement
la connexion (son historique d'appels est conservé), **Réactiver** pour le rétablir.
Un superviseur ne peut gérer que des agents, et personne ne peut modifier son propre compte depuis ce tableau.

> Sécurité : la création de comptes passe par `api/users.js`, qui s'exécute sur les serveurs de Vercel avec la clé secrète.
> Le navigateur ne reçoit jamais cette clé, et la base refuse toute modification de l'équipe venant du navigateur.

---

## 5. Utilisation au quotidien

| Qui | Où | Quoi |
|---|---|---|
| Agent | **File d'appels** | « Lancer la session », appeler le numéro, cliquer le résultat, « Enregistrer et lead suivant » |
| Agent | **Rappels** | rappels programmés, en retard en rouge |
| Superviseur | **Tableau de bord** | tous les indicateurs, filtrables par période et par agent ; « Copier le rapport » pour WhatsApp |
| Superviseur | **Agents** | classement, productivité, appels par heure |
| Superviseur | **Leads** | recherche, filtres, attribution en masse |
| Superviseur | **Import / Export** | import hebdomadaire du fichier Meta, liste des doublons, exports CSV |

**Sur téléphone :** le bouton devient **« Appeler et démarrer »**. Il lance le chronomètre et ouvre l'appli Téléphone
avec le numéro déjà composé. Après l'appel, l'agent revient dans le navigateur : le chronomètre a continué (il est
calculé depuis l'heure de début), le bouton **« Fin d'appel »** clignote, puis il choisit le résultat. Si le navigateur a
rechargé la page entre-temps, l'appel en cours est retrouvé automatiquement.
La durée mesurée inclut la sonnerie : l'agent peut la corriger dans le champ « Durée » avant d'enregistrer.

**Ordre de la file d'appels :** rappels échus → nouveaux leads (les plus récents d'abord) → relances des non-joints
(après le délai réglé, 2 h par défaut) → intéressés à relancer après 24 h.
Un lead ouvert est **réservé 5 minutes** à l'agent pour éviter les doubles appels.
Après 4 tentatives sans réponse (réglable), le lead passe en « Injoignable ».

**Import hebdomadaire :** dans Meta Ads Manager, téléchargez les leads (CSV), puis dans le CRM
**Import / Export → choisir le fichier**. Le format UTF-16 de Meta est reconnu. Les numéros sont mis au format
`+237…`, les villes corrigées, et les doublons (même ID Meta ou même numéro) sont **listés puis ignorés**.

---

## 6. Indicateurs calculés

| Indicateur | Calcul |
|---|---|
| Taux de traitement | leads reçus appelés au moins une fois ÷ leads reçus |
| Taux de décroché | appels aboutis ÷ appels passés |
| Leads joints | leads avec au moins un appel abouti ÷ leads appelés |
| Taux de conversion | ventes ÷ leads joints (et ÷ leads reçus) |
| DMT (durée moyenne de traitement) | durée moyenne des appels aboutis |
| Délai du 1er appel | médiane entre la réception du lead et son premier appel |
| Productivité | appels ÷ heures pendant lesquelles l'agent a appelé |
| Tentatives / lead | appels ÷ leads appelés |

« Appel abouti » = Vente, Intéressé, Rappeler plus tard, Pas intéressé, Déjà client, A raccroché, Faux lead.

---

## 7. Sauvegardes et limites

- **Exportez régulièrement** (Import / Export → les 3 boutons CSV) : c'est votre sauvegarde simple.
- Supabase gratuit : 500 Mo de base, largement assez pour des centaines de milliers de leads.
- **Attention :** un projet Supabase gratuit est **mis en pause après 7 jours sans aucune activité**.
  Une utilisation quotidienne l'évite ; sinon, relancez-le d'un clic depuis le tableau de bord Supabase.

---

## 8. Dépannage

| Problème | Solution |
|---|---|
| « Configuration manquante » | `config.js` n'est pas rempli, ou n'a pas été redéployé sur Vercel |
| « Le compte … n'est pas autorisé » | ce compte n'a pas été créé depuis Réglages → Comptes de l'équipe (ou l'adresse admin du `schema.sql` est différente) |
| « Serveur non configuré » en créant un compte | ajoutez `SUPABASE_URL` et `SUPABASE_SERVICE_KEY` dans Vercel → Settings → Environment Variables, puis **Redeploy** |
| « Création refusée par Supabase » | vérifiez que `SUPABASE_SERVICE_KEY` est bien la clé service_role / secret (pas la clé publique) |
| « Cet e-mail a déjà un compte de connexion » | l'utilisateur existe dans Authentication → Users sans être dans l'équipe : supprimez-le là, puis recréez-le depuis le CRM |
| Les autres agents ne voient pas les changements en direct | relancez `schema.sql` (section temps réel) puis rechargez la page |
| Aucun lead affiché | normal au départ : importez un fichier Meta (Import / Export), ou chargez `examples/demo-seed.sql` |

---

## 9. Marque blanche : déployer pour un nouveau client

Chaque client = **1 projet Supabase + 1 projet Vercel**. Comptez environ 30 minutes.

1. **Copiez le dossier** (ou créez une branche ou un dépôt GitHub par client).
2. **Supabase :** nouveau projet au nom du client ; exécutez `supabase/schema.sql` avec l'e-mail de l'administrateur du client, créez son compte
   (Authentication → Add user) et fermez les inscriptions libres.
3. **`config.js` :**
   - `SUPABASE_URL` et `SUPABASE_ANON_KEY` du projet du client ;
   - `BRAND` : nom, entreprise, couleur, logo par défaut ;
   - `PHONE` : indicatif du pays du client (exemples dans le fichier) ;
   - `CITIES` : villes supplémentaires à reconnaître (hors Cameroun).
4. **Vercel :** nouveau projet, puis ajoutez si besoin un **domaine personnalisé** (Settings → Domains),
   par ex. `crm.client.com`. Reportez cette adresse dans Supabase (URL Configuration).
5. **Vercel → Environment Variables :** `SUPABASE_URL` et `SUPABASE_SERVICE_KEY` du projet du client.
6. **Remise au client :** l'administrateur se connecte, puis :
   - **Réglages → Personnalisation de la marque :** il ajuste le nom, la couleur et le logo (téléversé, redimensionné automatiquement) ;
   - **Réglages → Comptes de l'équipe :** il crée les comptes de ses agents et superviseurs.

**Ce qui change selon le client :** nom, logo, favicon, couleur, page de connexion, titre de l'onglet, en-tête des rapports
copiés et nom des fichiers exportés.
**Ce qui reste identique pour tous :** le code. Une correction ou une nouvelle fonction se déploie chez tous vos clients
en mettant à jour `index.html` et `app.js`, sans toucher à `config.js` ni à leurs données.

**Pour vendre :**
- Montrez le CRM avec `examples/demo-seed.sql` : le tableau de bord est rempli de données fictives réalistes.
- Les comptes Supabase et Vercel peuvent être ouverts **au nom du client** (il est propriétaire de ses données
  et paie s'il dépasse l'offre gratuite) ou **au vôtre** (vous facturez un abonnement d'hébergement).
- Prévoyez vos conditions de vente : licence, maintenance, support. Ce code ne contient aucune mention d'auteur à retirer.

---

## 10. Personnaliser plus loin

- **Résultats d'appel** : objet `OUT` en haut de `app.js` (libellé, couleur, compte comme abouti ou non, statut obtenu).
- **Statuts** : objet `STATUS` dans `app.js`.
- **Villes reconnues** : objet `CITY` dans `app.js`.
- **Règles d'appel** (tentatives max, délai entre tentatives, objectifs) : onglet **Réglages** du CRM, sans toucher au code.
- **Couleurs secondaires** (bleu, vert, orange des graphiques) : variables CSS en haut de `index.html`.

# Dentiste de garde — Souss

Application web du **Syndicat des Médecins Dentistes du Souss** pour gérer et afficher le dentiste de garde (samedi, dimanche et jours fériés, 10h–17h) à Agadir, Inezgane et Ben Sergao.

## Ce que fait l'application

**Page publique** (français / arabe, adaptée au téléphone)
- Dentiste de garde en ce moment ou prochain, avec les boutons : appeler le numéro d'urgence du syndicat, appeler le cabinet, itinéraire Google Maps, partager sur WhatsApp
- Calendrier des prochaines gardes
- Conseils : que faire en attendant, hygiène et prévention, mise en garde contre les charlatans
- **Vérifier un dentiste** : recherche dans la liste des dentistes inscrits
- **Signaler un faux dentiste** : formulaire transmis au bureau
- **Je suis dentiste** : formulaire pour proposer ses week-ends de garde
- Bannière des sponsors en bas de chaque page, qui défile, avec comptage des affichages et des clics

**Espace bureau** (`#admin`)
- Tableau de bord : garde en cours, périodes sans dentiste, nouveaux messages
- Planning annuel : un ou plusieurs dentistes par garde (bouton « +1 »), choix par jour, permutation en un clic, export Excel, impression, rappel WhatsApp prérempli au dentiste
- **Affiche automatique** au format publication (4:5) ou statut / story (9:16), à partager directement vers WhatsApp, Facebook ou Instagram, avec un texte de publication prêt à copier
- **Affichette QR** à imprimer (A6) et à distribuer aux cliniques et aux pharmacies, qui la collent en vue : le code mène au site. Elle utilise l'adresse saisie dans *Paramètres → Adresse du site*. À imprimer seulement une fois le domaine définitif en ligne.
- Gestion des dentistes, des sponsors (logo, période du contrat, statistiques), des messages, de la liste de l'Ordre (import CSV ou Excel), des jours fériés, des paramètres et des sauvegardes

## Les deux modes

| Mode | Quand | Données |
|---|---|---|
| Démo | `js/config.js` vide (par défaut) | Enregistrées dans le navigateur. Code d'accès `1234` |
| Production | URL et clé Supabase renseignées | Base partagée en ligne. Comptes du bureau par e-mail et mot de passe |

## Mise en production (environ 30 minutes, gratuit)

1. **Base de données** : créer un compte sur [supabase.com](https://supabase.com), puis un projet (région *Europe*). Dans *SQL Editor*, coller et exécuter `supabase/schema.sql`.
2. **Comptes du bureau** : dans Supabase, *Authentication → Users → Add user*. Créer un compte (e-mail et mot de passe) par membre du bureau autorisé. Dans *Authentication → Sign In / Providers*, désactiver « Allow new users to sign up » pour que personne d'autre ne puisse créer de compte.
3. **Configuration** : copier dans `js/config.js` l'URL du projet et la clé `anon public` (*Project Settings → API*).
4. **Hébergement** : publier le dossier `garde-dentaire/` sur Cloudflare Pages, Netlify ou GitHub Pages (gratuit). Relier ensuite le nom de domaine du syndicat.
5. **Données de départ** : se connecter à `votre-site/#admin`, puis saisir les dentistes, le planning, la liste de l'Ordre et les sponsors. Les dentistes « Exemple » n'existent qu'en mode démo.

> Les projets Supabase gratuits sont mis en pause après 7 jours sans aucune activité. Une page consultée chaque week-end suffit à l'éviter. Par précaution, un service gratuit de surveillance (UptimeRobot, cron-job.org…) peut ouvrir la page une fois par jour.

## Sécurité
- Le public peut **lire** le planning, les dentistes, les sponsors et la liste, et **envoyer** des formulaires. Il ne peut ni lire les messages, ni rien modifier (règles RLS dans `schema.sql`).
- Les mobiles WhatsApp des dentistes sont stockés dans une table `contacts` réservée au bureau.
- Pensez à télécharger régulièrement une sauvegarde (*Paramètres → Sauvegarde*).

## Fichiers
```
index.html            page publique + espace bureau
css/style.css         styles
js/config.js          configuration Supabase
js/store.js           accès aux données (démo / Supabase)
js/public.js          page publique
js/admin.js           espace bureau
js/poster.js          générateur d'affiche
js/vendor/qrcode.js   générateur de codes QR (Kazuhiko Arase, licence MIT)
js/dates.js           jours de garde, périodes, dates FR/AR
js/i18n.js            textes FR/AR et conseils
js/seed.js            données de démonstration
supabase/schema.sql   base de données
tools/build-single.py génère une version en un seul fichier (démo)
```

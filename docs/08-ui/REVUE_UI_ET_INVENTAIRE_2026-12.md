# Revue UI complète et inventaire des fonctionnalités — décembre 2026

Revue faite après l'adoption de l'identité « Le Registre » de la page de vente (PR #397).

**Méthode** : application lancée en local sur une base de démonstration (`scripts/dev/demo-data.sql`) avec un compte membre actif et un compte admin. Chaque écran a été parcouru au navigateur, en mobile (390 px) et sur bureau (1366 px), avec relevé des erreurs de console.

**Pas couvert** :
- Parcours d'onboarding et d'inscription, faute de comptes prospects avec mot de passe.
- Envoi réel de push et d'e-mails.
- Serveur temps réel (socket), non lancé en local.

---

## 1. Inventaire des fonctionnalités

Légende : ✅ vu à l'écran pendant la revue · 🧩 présent dans le code (routes, modèles, tests), non exercé ici.

### Espace membre

| Domaine | Fonctionnalités | État |
| --- | --- | --- |
| Compte | Inscription en plusieurs étapes avec choix de l'offre, connexion, mot de passe oublié et réinitialisation, captcha, sessions persistantes, codes de secours 2FA (modèle) | ✅ connexion · 🧩 reste |
| Onboarding | Profil, OTP téléphone, KYC (pièce d'identité), vérification broker, sélection du plan | 🧩 |
| Signaux | Flux en temps réel, filtres (non lus, tradés, favoris, archivés, période, offre), recherche, détail, images, versions, « J'ai tradé », son d'alerte | ✅ |
| Tracking | Jours tradés, couverture, courbes « tradés / reçus » sur 14, 30 ou 60 jours | ✅ |
| Journal | Trades, sessions, réflexions du jour, missions, bilan « Coach IA » sur 30 jours, discipline et série, psychologie, rappel quotidien, rapport hebdomadaire | ✅ écran · 🧩 rappels |
| Calculateur de lot | Solde, risque, entrée, SL, TP, sens → lot suggéré, perte max, R:R | ✅ |
| Redpills d'Emerson | Pilules texte, image, audio ou vidéo, en séries, avec suivi de lecture | ✅ (vide) |
| Messagerie | Conversations avec l'équipe, réactions, signalement, recherche, non lus | ✅ |
| Support | Ticket (sujet et message) avec brouillon sauvegardé | ✅ |
| Notifications | In-app, push PWA (abonnement, test, appareils, relance d'abonnement), e-mail, préférences, heures de silence, 17 sonneries, badge d'icône, guide de réglage du téléphone | ✅ |
| Appareils | Appareils connectés, vérification d'un nouvel appareil par code, limite par plan | ✅ |
| Abonnement | Plan, date d'approbation, expiration, jours restants | ✅ |
| Vérification | Statut global, progression, dépôt KYC guidé | ✅ |
| Profil | Nom, téléphone, WhatsApp, pays, langue, avatar, changement d'e-mail ou de mot de passe, suppression du compte, export des données | ✅ |
| Légal | CGU, confidentialité, cookies, avertissement sur les risques | 🧩 |

### Console admin

| Domaine | Fonctionnalités | État |
| --- | --- | --- |
| Pilotage | Vue d'ensemble (KPI, inscriptions, signaux publiés), tableau personnalisable, salle de contrôle, palette de commandes, recherche globale | ✅ |
| À traiter | Demandes d'accès, KYC, broker, bugs, support | ✅ |
| Membres | Membres, comptes, rôles et permissions, plans, export Excel | 🧩 |
| Contenu | Signaux (rédaction guidée, audience par plan, versions), redpills, notifications, e-mails, messagerie et modération, message groupé avec aperçu | ✅ |
| Délivrabilité | Tracker par signal (push, e-mail, in-app, ouvertures), joignables en push, réputation e-mail, webhooks Resend | ✅ |
| Coaching | Journaux des membres | ✅ (vide) |
| Sécurité | Centre d'audit (chronologie, CSV, PDF, contrôle d'intégrité, purge), anti-fraude (doublons, IPQS, suspension, playbooks, IP bloquées), événements de sécurité | ✅ |
| Exploitation | Cache et services, files BullMQ (relance des échecs), DLQ des webhooks, crons, mode développeur, circuit breaker | ✅ |
| Business | Revenus et MRR, analytics | 🧩 |

### Socle technique

- **Next.js 16** et **Prisma 7** sur Postgres, avec Redis et BullMQ pour trois files : nettoyage, distribution des signaux, notifications.
- **Serveur temps réel** : socket.io.
- **PWA** : service worker v2.7, push VAPID, mode hors ligne, icônes `maskable`.
- **Sécurité** : CSP avec nonce, Better Auth, empreinte d'appareil, journal d'audit.
- **API** : 163 routes, documentation OpenAPI (`/api/docs`).
- **Tâches planifiées** : 17 scripts (expiration des accès, digests et réputation e-mail, rappels du journal, nettoyages, sauvegarde, healthcheck).
- **CI** : qualité, build, validation Prisma, scan Trivy et SBOM. Déploiement automatique à chaque fusion sur `main`.

---

## 2. Défauts constatés

### Corrigés dans la PR #397

| # | Défaut | Correction |
| --- | --- | --- |
| C1 | En-tête admin : la carte « Alertes bloquées » est affichée en plus de la puce et déborde sur le contenu de **toutes** les pages admin | Carte retirée : la puce l'ouvre déjà |
| C2 | Le badge « Nouveau » et la flèche des cartes de signal rebondissent en continu | Filet vert à gauche et mention « Nouveau » en mono, sans animation |
| C3 | Barre mobile : « Tableau de bord » coupé sur deux lignes | « Accueil » |
| C4 | « Cliquez pour voir le détail » vouvoie, alors que l'application tutoie | « Voir le détail » |
| C5 | Chiffres du tableau de bord en vert et en ambre clairs sur papier : contraste insuffisant | Couleurs `success` / `destructive` / ambre foncé |
| C6 | « Win rate » en anglais | « Taux de réussite » |

### À corriger (par priorité)

| Priorité | # | Défaut | Détail |
| --- | --- | --- | --- |
| **P1** | D1 | **Migrations Prisma incomplètes** | `prisma migrate deploy` sur une base vide ne recrée pas le schéma. Une dizaine de tables manquent (`trades`, `journal_sessions`, `daily_reflections`, `streaks`, `redpills`, `security_events`, `login_attempts`…), ainsi que des colonnes (`subscription_plans.max_sessions`, `max_devices`…). Une restauration ou un nouvel environnement depuis les migrations échouerait. Il faut une migration de rattrapage générée par `prisma migrate diff`, à valider sur une copie de la production. |
| P2 | D2 | Erreur d'hydratation sur `/admin/tracker` | Texte serveur ≠ client, probablement une date ou heure formatée au rendu. |
| P2 | D3 | La permission `admin.webhooks.dlq` n'est pas dans `scripts/seed.ts` | Elle n'existe que dans une migration : sur un environnement neuf, la page DLQ renvoie 403 à l'admin. |
| P2 | D4 | Statut « Connexion… » affiché indéfiniment sur Signaux quand le temps réel est coupé | Afficher « Hors ligne, actualisation manuelle » après quelques secondes. |
| P3 | D5 | FingerprintJS appelle `openfpcdn.io` (monitoring), bloqué par la CSP | Bruit en console. Désactiver le monitoring de la librairie. |
| P3 | D6 | `/dashboard/devices` : avertissement Base UI `nativeButton` | Un bouton rendu sans `<button>`, ce qui pose un problème d'accessibilité clavier. |
| P3 | D7 | Filtres de signaux : la dernière puce est coupée sans indice de défilement | Ajouter un dégradé de bord ou passer à la ligne. |
| P3 | D8 | Support : bouton « Envoyer » désactivé très pâle, placeholder du sujet tronqué en mobile | |

---

## 3. Revue UX et design

### Cohérence de marque (décisions à prendre)

1. **Trois noms coexistent** :
   - **NeverBrokeAgain** : application, e-mails, mentions légales ;
   - **Signals X Forex** : nom des plans ;
   - **Le Cercle Signaux X** : page de vente, logo.

   Un membre qui achète « Le Cercle » arrive dans « NeverBrokeAgain ». Il faut choisir un nom pour l'application. Changer le nom visible ne touche pas aux URL.
2. **Devise** : le PnL est affiché en **€**, l'offre est en **FCFA/XOF**. Afficher le PnL dans la devise du compte de trading, ou au moins la rendre réglable dans le profil.
3. **Tutoiement** : la charte tutoie. Les cartes d'alertes push vouvoient (« Autorisez », « Recevez », « Installez »). À harmoniser.

### Hiérarchie et lisibilité

- **Signal = ticket** : c'est le cœur du produit. La carte affiche désormais sens, actif et entrée en tête, et le détail (SL/TP, commentaire) en police mono. Prochaine étape : un format de saisie structuré côté admin (champs sens, actif, entrée, SL, TP1/TP2) au lieu du texte libre. Cela fiabiliserait l'affichage, le tracking et le calcul du PnL. Lié à la décision D-1 (#372).
- **Tableau de bord** : la bannière « Alertes bloquées » occupe le premier écran mobile, avant les chiffres. La réduire à une ligne quand l'alerte a déjà été vue.
- **Visites guidées** : elles s'ouvrent page par page par-dessus le contenu, avec une clé différente pour le journal. Proposer une seule visite, une fois, à la première connexion.
- **Vérification** : un membre **actif** voit « Vérification requise, 0 % ». Le message contredit son statut. Afficher « Compte actif, pièce d'identité à fournir avant le … » si le KYC est encore attendu.
- **Barre mobile** : 6 entrées, c'est le maximum lisible. « Redpills » pourrait passer dans « Plus » au profit d'« Alertes », plus utile au quotidien.

### Système visuel « Le Registre » : reste à faire

- Ce qui est fait :
  - jetons de couleur, polices, rayons et ombres ;
  - palettes Tailwind recolorées : les ~600 classes `emerald-*`, `rose-*`, `amber-*`, `blue-*` suivent la marque sans réécrire les écrans ;
  - couleurs des graphiques ;
  - logo et icônes.
- Reste :
  - numéroter les sections des pages longues (§ 01, § 02…) comme dans la charte ;
  - remplacer les cartes empilées par des filets sur les listes (journal, audit, membres) ;
  - modèles d'e-mails (`src/lib/email.ts`) encore aux anciennes couleurs ;
  - page de maintenance et pages 401/403 à passer à la charte.
- Contraste : `text-emerald-500` / `text-emerald-400` sont encore utilisés en texte à quelques endroits. Le vert Signal en texte sur papier est sous 4,5:1. À remplacer par `text-success` au fil des écrans.

---

## 4. Suite proposée

1. Migration de rattrapage Prisma (D1), validée sur une copie de la production.
2. Corrections D2 à D8 (une PR).
3. Décisions du client : nom de l'application, devise du PnL, format de signal structuré (#372).
4. Deuxième passe design : sections numérotées, listes en filets, e-mails et pages système.

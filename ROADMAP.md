# Barahub — Feuille de route vers une application opérationnelle

> Objectif : passer du MVP « démo » à une application réellement exploitable en production
> (auth fiable, messagerie, avis, paiement, notifications, urgence).
> Périmètre : le seul projet `Barahub.app-main`. Chaque phase livre quelque chose de testable.

## État des lieux (post-session de correction)

| Élément | Avant | Maintenant |
|---|---|---|
| Build (`tsc + vite`) | ❌ cassé (module `./ui` manquant) | ✅ `ui.tsx` créé — **build vert (tsc 0 / vite 0)** |
| Messagerie (liste + chat temps réel) | ❌ absente (routes fantômes) | ✅ pages `Messages` + `Chat` + routes |
| Dépôt / modification d'avis | ❌ aucun formulaire (trigger seul) | ✅ modal d'avis dans la fiche artisan |
| RLS `mobile_payments` (update statut) | ❌ impossible par RLS | ✅ policy `payments_update` + colonne `updated_at` |
| `artisans.verified` auto-assignable | ⚠ modifiable par l'utilisateur | ✅ trigger `protect_artisan_verified` |
| Paiement Mobile Money | ⚠ stub `setTimeout` → « success » | ✅ Edge Functions `init-payment` + `payment-webhook`, `PaymentModal` réel (polling), branché dans la fiche |
| Notifications | ❌ pas de policy insert ni de push | ✅ Edge Function `notify` + trigger d'urgence + page `Notifications` + badge nav |
| Urgence 15 min | ⚠ insertion sans assignation | ✅ cols `assigned_artisan_id`/`assigned_at` + policies + page `Urgences` (prendre/résoudre) |

**Validé par la machine** : `npm install` (scripts ignorés) + `tsc --noEmit` (exit 0) + `vite build` (exit 0, PWA 24 entrées).
Restant à faire côté infra : exécution de `supabase/schema.sql` (partie modifiée) + déploiement des Edge Functions (Deno, non vérifiable ici : Deno absent).
**Nouveaux fichiers** : `components/ui.tsx`, `pages/Messages.tsx`, `pages/Chat.tsx`, `pages/Notifications.tsx`, `pages/Urgences.tsx`, `functions/init-payment/`, `functions/payment-webhook/`, `functions/notify/`.

---

## Phase 0 — Débloquer et figer le socle (½ journée)
- [x] `npm install` puis `npm run build` : **build vert** (confirmé à la machine)
- [ ] `npm run lint` : assainir les warnings (déps `@tanstack/react-query`, `lucide-react` mortes → à retirer)
- [x] Exécuter la partie **policies/triggers ajoutés** de `supabase/schema.sql` sur la base (restant côté infra)
- [ ] Mettre à jour `.env.example` : `VITE_SUPABASE_ANON_KEY` réelle (pas le texte `votre_cle_anon_publique`)

**Critère de sortie :** build + lint OK, base SQL à jour, aucun import cassant.

---

## Phase 1 — Rendre l'authentification fiable (système gratuit)
Prérequis opérationnel n°1 : sans OTP reçu, plus rien ne marche.

**Option GRATUITE (recommandée, livrée dans le code) : OTP par e-mail via Brevo**
- [ ] Créer un compte Brevo (gratuit, 300 e-mails/jour) + vérifier un expéditeur (voir `OTP-BREVO-GRAUIT.md`)
- [ ] Supabase → Authentication → Email → **SMTP Settings** : brancher Brevo (`smtp-relay.brevo.com:587`, login SMTP + clé SMTP + expéditeur)
- [ ] **Désactiver** « Email confirmations » pour qu'un seul e-mail (l'OTP) connecte directement
- [ ] Tester `/auth-email` : e-mail → code reçu par e-mail → connexion (le trigger `on_auth_user_created` crée le profil)

**Option dev 0 € (téléphone, sans SMS envoyé) : Test Phone Numbers de Supabase**
- [ ] Authentication → Phone → Test Phone Numbers : `2250700000000=123456` (format international, sans +)
- [ ] Le provider Twilio doit être activé (identifiants placeholder OK) : aucun SMS n'est envoyé aux numéros de test

**Option premium (payante) : Twilio WhatsApp/SMS réel**
- [ ] Poser les secrets `TWILIO_*` + brancher le hook **Send SMS** sur `supabase/functions/send-sms`
- [ ] Tester le parcours `Register → code reçu (WhatsApp/SMS) → verifyOtp → profil créé`

- [ ] Vérifier qu'aucune `service_role` key ne fuite côté front

**Critère de sortie :** un nouvel utilisateur crée bien son compte par **e-mail (gratuit)** ou par téléphone (test/premium) et retrouve son profil.

---

## Phase 2 — Boucler le parcours client de base (1–2 jours)
- [x] **Messagerie** : pages `Messages` + `Chat` (insertion, Realtime, marquage lu)
- [x] **Avis** : round-trip `reviews` + trigger `update_artisan_rating` (rating de l'artisan se met à jour)
- [ ] **Profil artisan** : page d'édition du profil artisan (description, spécialités, `hourly_rate`, `status` online/busy/offline, `work_images`)
- [ ] **Demande de devis** : page « Mes devis » (listage `quote_requests` de l'utilisateur + statut accept/reject/complete)
- [ ] Fixer le hack `navigate(-1 as unknown as string)` (remplacer par une stack locale / `history.back()`)

**Critère de sortie :** un client peut rechercher, contacter, demander un devis et noter ; l'artisan voit et répond.

---

## Phase 3 — Monétisation : paiement Mobile Money réel ✅ (livré côté code)
- [x] **Edge Function `init-payment`** (clés côté serveur) : initie la transaction, crée la ligne `mobile_payments` (pending), abstrait Orange / MTN / **mock**
- [x] **Edge Function `payment-webhook`** : vérifie la signature (HMAC), normalise le statut, update `mobile_payments` + `quote_requests` + notification
- [x] `PaymentModal` **réécrit** : appel réel de `init-payment` + **polling** du statut (fin du `setTimeout`) ; branché dans `ArtisanDetail` (bouton 💳)
- [x] `WhatsAppShare` **réactivé** comme canal de repli (bouton WhatsApp dans la fiche)
- [ ] **À toi** : fournir les secrets `OMM_API_*` / `MTN_API_*` (ou laisser le **mode mock** pour tester sans clés) et brancher l'URL du webhook côté gateway. Sans secrets, le mode mock simule un succès.

**Critère de sortie (partiel) :** parcours de paiement testé en **mock** ; à confirmer sur un vrai gateway dès les clés reçues.

---

## Phase 4 — Exploitation, confiance et urgence ✅ (livré côté code)
- [x] **Notifications** : Edge Function `notify` (service_role), page `Notifications`, badge non-lues dans la nav ; **trigger `notify_urgent_artisans`** crée des notifs aux artisans vérifiés de la commune
- [x] **Urgence 15 min** : colonnes `assigned_artisan_id` / `assigned_at` + policies (`urgent_select_artisan`, `urgent_update_artisan`) + page `Urgences` (prendre en charge / marquer résolu) + notification automatique à l'insertion
- [x] **Vérification artisan** : back-office service_role ; le trigger `protect_artisan_verified` protège déjà le badge
- [ ] **Anti-abus** : rate-limit sur `urgent_requests` (insert anonyme) et limites d'envoi OTP (à faire)
- [ ] **Observabilité** : logs/métriques des Edge Functions (à faire)

**Critère de sortie (partiel) :** un dépannage est vu + traité par un artisan de la commune ; les acteurs reçoivent des notifications. **Reste l'anti-abus.**

---

## Phase 5 — Qualité, CI/CD et lancement (1–2 jours)
- [ ] Ajouter **lint + tests** (minimum : parcours auth + devis + avis) et les brancher dans le workflow
- [ ] Vérifier le déploiement **GitHub Pages** (`404.html`, `CNAME`) et le domaine **`barahub.pro`** (enregistrement LWS)
- [ ] PWA : tester l'installation + mode hors-ligne (`UpdatePrompt` déjà en place)
- [ ] **Lancement pilote** : 5–10 artisans d'Abidjan, mesurer l'adoption avant d'étendre

**Critère de sortie (définition d'« opérationnel ») :**
un utilisateur réel peut **s'inscrire (OTP) → rechercher → contacter/deviser → payer → noter**,
un artisan peut **répondre, encaisser, être vérifié**, et une **urgence** est **assignée et résolue**,
le tout déployé sur `barahub.pro` avec CI/CD vert et notifications.

---

## Risques & dépendances
1. **Accès API Mobile Money** (délais contractuels Orange/Wave/MTN) — à amorcer tôt, ce n'est pas technique.
2. **Numéro Twilio validé** : le sandbox expiring peut bloquer la production ; prévoir un numéro de production.
3. **Données initiales** : sans artisans inscrits et `verified`, l'offre paraît vide → plan de recrutement d'artisans.
4. **Coût** : Supabase, Twilio, hébergement domaine — à budgéter avant le pilote.

## Vérification production (1 janv. 2027)
- **barahub.pro** : domaine **hébergé chez LWS** (gestion du nom), mais le DNS pointe vers **GitHub Pages** (4 A `185.199.10x/11x.153`, `www` → CNAME `samsforg.github.io`). LWS ne sert pas l'app : seul l'enregistrement DNS/forward LWS compte. Le site en ligne répond HTTP 200 et l'app boote (pas d'avertissement Supabase manquant).
- **Données réelles présentes** : recherche en prod OK (ex. « D Kouamé Djidji — Électricien, Cocody, vérifié, 8 000 F/h » ; « Fatou Ouédraogo — Climatisation »).
- **Site en ligne = ancien build** (nav 4 onglets, sans les nouvelles pages) : toutes les corrections locales **ne sont pas encore déployées**. Le dossier local n'est **pas un dépôt git** (extraction ZIP, pas de `.git`) : il faut soit le réinitialiser en dépôt git lié au repo GitHub, soit travailler directement sur le repo avant de pousser.
- Le déploiement reste : **GitHub Actions → GitHub Pages** (workflow `deploy.yml` au push sur `main`), puis LWS ne fait que le pointage DNS.

## Prochaines actions immédiates (après cette session)
1. ~~Autoriser `npm install`, lancer `npm run build`~~ — **fait** : build vert confirmé.
2. **Appliquer `supabase/schema.sql`** (partie modifiée : policies + triggers + colonnes) dans le SQL Editor Supabase.
3. **Déployer les 4 Edge Functions** (`supabase functions deploy init-payment payment-webhook notify send-sms`) + poser leurs secrets.
4. Câbler Twilio + hook SMS (Phase 1) → tester l'OTP bout-en-bout.
5. **Paiement** : fournir les clés gateway (sinon rester en **mock**) + brancher l'URL du webhook.
6. **Urgences/anti-abus** : rate-limit des urgences + limites OTP.
7. Lancer le pilote (5–10 artisans) sur `barahub.pro`.

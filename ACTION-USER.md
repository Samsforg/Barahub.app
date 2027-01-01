# Barahub — Ce qu'il reste à faire à la main (dashboard par dashboard)

> Tout ce qui ne peut PAS être fait par du code : Supabase, Brevo, LWS, Twilio (optionnel), données.
> À faire **dans cet ordre**. Chaque bloc indique : où cliquer, quoi coller, comment vérifier.

---

## 1. BASE SUPABASE (10 min) — le bloc SQL à exécuter

**Où :** https://supabase.com/dashboard/project/dtysfooyvviadcsxovrd → **SQL Editor** → **New query**

- **Si tu n'as JAMAIS exécuté le schéma** : colle tout le contenu de `supabase/schema.sql` et **Run**.
- **Si les tables existent déjà** (cas normal) : colle **uniquement** ce bloc, puis **Run** :

Ce bloc est **idempotent** : tu peux le recoller autant de fois que voulu.

```sql
-- 1) Paiements : autoriser la mise à jour du statut par le propriétaire
alter table public.mobile_payments add column if not exists updated_at timestamptz not null default now();
drop policy if exists "payments_update" on public.mobile_payments;
create policy "payments_update" on public.mobile_payments
  for update using (user_id = auth.uid());

-- 2) Badge "Vérifié" non auto-assignable
create or replace function public.protect_artisan_verified()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and new.verified is distinct from old.verified then
    new.verified := old.verified;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_artisan_verified on public.artisans;
create trigger protect_artisan_verified
  before update on public.artisans
  for each row execute function public.protect_artisan_verified();

-- 3) Urgences : assignation par un artisan
alter table public.urgent_requests add column if not exists assigned_artisan_id bigint references public.artisans(id) on delete set null;
alter table public.urgent_requests add column if not exists assigned_at timestamptz;

create or replace function public.notify_urgent_artisans()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, title, body, type, data)
  select a.user_id,
    'Dépannage urgent',
    'Un client dans ' || new.commune || ' demande : ' || new.problem_type || ' — Tél. : ' || new.phone || '.',
    'urgent',
    jsonb_build_object('urgent_request_id', new.id, 'commune', new.commune, 'problem_type', new.problem_type, 'phone', new.phone)
  from public.artisans a
  where a.commune = new.commune and a.status = 'online' and a.verified = true and a.user_id is not null;
  return new;
end;
$$;
drop trigger if exists on_urgent_created_notify on public.urgent_requests;
create trigger on_urgent_created_notify
  after insert on public.urgent_requests
  for each row execute function public.notify_urgent_artisans();

drop policy if exists "urgent_select_artisan" on public.urgent_requests;
create policy "urgent_select_artisan" on public.urgent_requests
  for select using (
    (user_id = auth.uid() or user_id is null)
    or exists (select 1 from public.artisans a
      where a.user_id = auth.uid() and (a.commune = urgent_requests.commune or a.id = urgent_requests.assigned_artisan_id))
  );
drop policy if exists "urgent_update_artisan" on public.urgent_requests;
create policy "urgent_update_artisan" on public.urgent_requests
  for update using (
    exists (select 1 from public.artisans a
      where a.user_id = auth.uid() and (a.commune = urgent_requests.commune or a.id = urgent_requests.assigned_artisan_id))
  );
```

**Résultat attendu : « Success. N rows »** (pas d'erreur). Puis vérifie avec le bloc ci-dessous (3+2+3).

**Vérification** : aucune ligne rouge. Si « already exists » apparaît sur une policy → c'est déjà appliqué, ignore et passe au point suivant.
Pour **mettre un artisan à `verified = true`** : SQL Editor →
`update public.artisans set verified = true where user_id = '<uuid>';`

---

## 2. BREVO — OTP e-mail GRATUIT (30 min)

**Pourquoi :** aucun SMS n'est gratuit vers +225 ; l'e-mail Brevo est gratuit (300 e-mails/jour).

### 2.1 Créer le compte Brevo
1. https://www.brevo.com → compte gratuit → 300 e-mails/jour inclus.
2. **Senders** → ajouter `no-reply@barahub.pro` (expéditeur) → **vérifier** (un e-mail de validation arrive sur cette adresse ; si le domaine n'est pas authentifié, Brevo enverra depuis `@brevosend.com` — ça marche, mais voir §4 pour l'authentifier).
3. **Settings → SMTP & API** :
   - *API keys* → **Generate** → copie la clé `xkeysib-…` (une seule fois).
   - *SMTP login* → note le **login** (fini par `@smtp-brevo.com`) et sa **clé SMTP** (c'est le mot de passe SMTP, PAS la clé API).

### 2.2 Brancher dans Supabase
**Supabase → Authentication → Email → SMTP Settings** :

| Champ | Valeur |
|---|---|
| Enable custom SMTP | **ON** |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | le login SMTP Brevo (`…@smtp-brevo.com`) |
| Password | la **clé SMTP** Brevo |
| Sender email | `no-reply@barahub.pro` (ton expéditeur vérifié) |
| Sender name | `Barahub` |

Puis **Authentication → Email** : « **Confirm email** » → **désactiver** (un seul e-mail-OTP doit créer la session directement ; si une inscription reste « en attente de confirmation », c'est qu'il faut le désactiver).

**Test immédiat** : https://barahub.pro/auth-email → saisir ton e-mail → « Recevoir mon code » → tu reçois un e-mail Brevo avec un code à 6 chiffres → tu te connectes. Répète avec un **nouvel** e-mail (test de l'inscription auto).

> ⚠ L'authentification du domaine (SPF/DKIM) prend 24-48 h avant de passer du spam à l'inbox garanti (point 4). Le code de test marche **dès maintenant**, que le domaine soit authentifié ou non.

---

## 3. EDGE FUNCTIONS (20 min) — paiement, notifications, SMS

**Où :** Supabase → **Functions** → *New function* (coller le contenu du fichier correspondant, nom exact, puis **Deploy**) :

| Nom de fonction | Fichier à coller |
|---|---|
| `init-payment` | `supabase/functions/init-payment/index.ts` |
| `payment-webhook` | `supabase/functions/payment-webhook/index.ts` |
| `notify` | `supabase/functions/notify/index.ts` |
| `send-sms` (si pas déjà fait) | `supabase/functions/send-sms/index.ts` |

**Secrets** (Functions → *Manage secrets*) — seulement ce qui est nécessaire :
- `CORS_ORIGIN` = `https://barahub.pro`
- Paiement **mock** (déjà actif si tu ne mets RIEN) → pas de secret à ajouter pour tester le parcours 💳.
- Paiement **réel** : `OMM_API_CLIENT_KEY`, `OMM_API_USER_ID`, `OMM_API_SID` (Orange) ou `MTN_API_*` (MTN) + `WEBHOOK_HMAC_SECRET` (n'importe quelle longue chaîne aléatoire).
- `send-sms` : `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`, `TWILIO_SMS_NUMBER`, `SEND_SMS_HOOK_SECRET` (voir §5).

**Test mock** : sur barahub.pro → fiche d'un artisan → « Demander un devis » (envoyer) → bouton 💳 → « Payer maintenant » → paiement marqué réussi (mode mock) et le devis passe à `completed` (vérifiable dans *Table Editor → quote_requests*).

**Hook d'urgence (optionnel, recommandé)** : Supabase → *Database → Triggers* : le trigger `on_urgent_created_notify` est créé par le SQL du §1 — rien d'autre à faire, les artisans vérifiés de la commune reçoivent une notification à chaque demande urgente.

---

## 4. LWS — DNS pour Brevo (5 min, efficacité différée)

**Où :** espace client LWS → **barahub.pro → Zone de nommage (DNS)** → ajouter les enregistrements **fournis par Brevo** (Brevo → *Senders* → ton expéditeur → « Authentification ») :
- 1 enregistrement **TXT (SPF)** : `v=spf1 include:spf.brevo.com ~all`
- 1 enregistrement **TXT (DKIM)** : la clé longue donnée par Brevo.

Le reste du DNS est déjà bon : `barahub.pro` (4 A `185.199.10x.153` = GitHub Pages) et `www` (CNAME `samsforg.github.io`). **Ne pas toucher** ces 5 enregistrements.
Résultat : 24-48 h, les e-mails passent de « spam possible » à « inbox garantie ».

---

## 5. TWILIO — téléphone (optionnel, PAYANT) (1 h)

À ne faire que si tu veux le parcours téléphone en production (l'e-mail gratuit couvre le lancement).
1. https://twilio.com → compte + **numéro** (ou WhatsApp Business API).
2. **Supabase → Authentication → Sign In / Providers → Phone → Test Phone Numbers** :
   `2250700000000=123456` ← **test 0 €** : aucun SMS envoyé, code fixe. Le provider Twilio doit être activé (placeholders OK).
3. En production réelle : Secrets (Functions) → `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`, `TWILIO_SMS_NUMBER`, `SEND_SMS_HOOK_SECRET` (le **webhook secret** s'obtient dans Authentication → **Hooks → Send SMS** après activation, format `v1,whsec_…`, retirer le préfixe `v1,whsec_`).

---

## 6. DONNÉES — remplir la vitrine (30 min)

L'app est en ligne mais une marketplace vide ne convertit pas.
1. Sur barahub.pro : **/register** ou **/auth-email** → cocher « Je suis un artisan » → répéter pour 5-10 artisans (amis, vrais).
2. Chaque artisan : créer sa fiche (SQL Editor pour l'instant) :
   ```sql
   insert into public.artisans (user_id, category_id, description, commune, status, verified, hourly_rate, years_experience, specialties)
   values ('<uuid de l''artisan>', 1, 'Description…', 'Cocody', 'online', true, 8000, 5, array['installation','dépannage']);
   ```
   (`verified = true` en SQL = back-office, le trigger le protège côté app.)
3. **Avis** : le trigger met à jour le rating automatiquement dès qu'un avis est déposé (bouton ⭐ de la fiche).

---

## 7. TESTS FINAUX DU PARCOURS COMPLET

| # | Test | Attendu |
|---|---|---|
| 1 | `barahub.pro` | nav 5 onglets (Accueil/Rechercher/🔔 Alertes/Messages/Profil) |
| 2 | `/auth-email` avec un e-mail neuf | e-mail Brevo reçu, code 6 chiffres, session créée, profil dans *profiles* |
| 3 | `/search` | artisans vérifiés listés, filtre commune OK |
| 4 | Fiche artisan → 💬 puis `/messages` + `/chat/…` | 2 e-mails/navigateurs = temps réel, compteur non-lus |
| 5 | Fiche → ⭐ « Laisser un avis » | rating de la fiche se met à jour |
| 6 | Fiche → devis → 💳 Payer (mock) | « Paiement réussi », devis `completed` dans *quote_requests*, `mobile_payments` en `success` |
| 7 | Home → 🚨 urgence | notification « Dépannage urgent » chez les artisans vérifiés en ligne de la commune ; l'artisan voit la demande dans `/urgences` → « Prendre en charge » → « Résolu » |
| 8 | PWA sur le téléphone | « Installer l'application » (pwa manifest Barahub) |

## Ordre de priorité
1 → 2 → 3 → 6 (le socle est exploitable dès que c'est fait) · 4 en parallèle · 5 et le passage en paiement réel (quand budget/contrats sont prêts).

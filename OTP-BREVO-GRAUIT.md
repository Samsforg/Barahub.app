# Barahub — OTP gratuit : configuration Brevo (e-mail)

> **Objectif :** faire marcher l'authentification **sans payer de SMS**.
> Le système retenu est **gratuit** sur deux plans :
> - **Dév/test = 0 €** : les *Test Phone Numbers* de Supabase (code fixe, aucun SMS envoyé).
> - **Production = 0 €/jour (plafonné)** : l'**OTP par e-mail via Brevo** (SMTP gratuit, **300 e-mails/jour**).
>
> Le SMS (Twilio) reste disponible comme option payante via `supabase/functions/send-sms`.

## Pourquoi l'e-mail et pas le SMS ?
Aucun fournisseur SMS n'est gratuit vers +225 (Twilio : ~1-2 SMS test puis payant).
L'e-mail, lui, l'est : **Brevo (ex-Sendinblue)** offre **300 e-mails transactionnels/jour**
gratuitement + une clé API complète. C'est le seul canal OTP vraiment gratuit et scalable.

---

## A. Côté Brevo (gratuit)
1. Créer un compte sur **brevo.com** (gratuit, 300 e-mails/jour).
2. Générer une **clé API** : *Settings → SMTP & API → API keys → Generate*.
   - La clé commence par `xkeysib-` et n'est montrée qu'une fois → la copier.
3. **Vérifier un expéditeur** (*Senders*) : ex. `no-reply@barahub.pro`.
   - Si le domaine n'est pas authentifié (SPF/DKIM/DMARC), Brevo envoie depuis
     `@brevosend.com` au lieu du tien — ça marche quand même, on recommande de
     l'authentifier (2 entrées DNS SPF + DKIM fournies par Brevo).

## B. Côté Supabase (brancher Brevo comme SMTP d'Auth)
Dashboard → **Authentication → Email → SMTP Settings** :

| Champ | Valeur |
|---|---|
| Enable custom SMTP | **ON** |
| Host | `smtp-relay.brevo.com` |
| Port | `587` (STARTTLS) ou `465` (SSL) |
| Username | login SMTP Brevo (fini par `@smtp-brevo.com`) |
| Password | **clé SMTP Brevo** (pas la clé API) |
| Sender email | l'expéditeur vérifié (ex. `no-reply@barahub.pro`) |
| Sender name | `Barahub` |

Puis, toujours dans **Authentication → Email** :
- **Enable email confirmations** : à **désactiver** si tu veux qu'un seul e-mail
  (l'OTP) connecte directement l'utilisateur. (Le flow `AuthEmail` en envoie un seul.)
- Garder **rate limit** par défaut (60 s / utilisateur).

> ⚠ La clé SMTP Brevo va vivre **côté Supabase**, jamais dans le bundle front.

## C. Côté projet (déjà fait)
- `client/src/pages/AuthEmail.tsx` — écran OTP e-mail (route `/auth-email`).
- `client/src/hooks/use-auth.ts` — `signInWithEmail` + `verifyOtpEmail`.
- Liens « Se connecter par e-mail (gratuit) » dans `/login` et `/register`.

## D. Tester
1. `npm run dev`.
2. Ouvrir `/auth-email`, saisir un e-mail, **Recevoir mon code**.
3. Récupérer le code (Brevo l'envoie par e-mail) → le saisir → **connexion réussie**.
4. Vérifier la présence du code dans la boîte mail (pas de SMS).

## E. Option : OTP téléphone en dev (0 €, sans Twilio)
- **Authentication → Sign In / Providers → Phone → Test Phone Numbers** :
  `2250700000000=123456` (format international, sans `+`).
- Le provider Phone (Twilio) doit être **activé** mais peut rester avec des
  identifiants *placeholder* : Supabase n'envoie **aucun SMS** aux numéros de test.
- Idéal pour tester `/login` et `/register` (parcours téléphone) **sans aucune dépense**.

## F. Passer au SMS réel (quand tu as un budget)
- Remplacer les placeholders Twilio par de vrais identifiants, brancher le hook
  **Send SMS** sur `supabase/functions/send-sms` (WhatsApp-first, repli SMS).
- Poser les secrets : `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_WHATSAPP_NUMBER`, `TWILIO_SMS_NUMBER`, `SEND_SMS_HOOK_SECRET`.

---

## Récap coût
| Canal | Coût | Usage |
|---|---|---|
| **Brevo e-mail OTP** | **0 €** (300/j) | **production** — recommandé |
| **Test numbers (Supabase)** | **0 €** | dev/test téléphone |
| **Twilio SMS** | payant (après ~2 SMS test) | production téléphone (option) |

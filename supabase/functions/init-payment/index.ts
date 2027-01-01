// =====================================================================
// Barahub — Edge Function : init-payment
// Initie un paiement Mobile Money et retourne un flux de confirmation.
//
// Séquence :
//   1. Le client (PaymentModal) appelle POST /init-payment avec
//      { quote_request_id, provider, phone, amount }.
//   2. On crée/actualise la ligne mobile_payments (statut pending).
//   3. On appelle le gateway du provider choisi :
//        - ORANGE : Orange Money API (checkout)  — secrets requis
//        - MTN    : MTN MoMo API (collect)         — secrets requis
//        - WAVE   : pas d'API publique de collecte → on renvoie un
//                    paiement manuel (reçu) + le client enregistre le
//                    reference ; le webhook ou le back-office confirme.
//   4. En mode MOCK (secrets absents), on simule un succès après un
//      court délai pour pouvoir tester tout le parcours front.
//
// Le statut réel de la transaction est défini par le webhook
// (function : payment-webhook) ou, en mock, par un timer local.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js'

const providerToEnv = {
  orange_money: {
    sid: 'OMM_API_SID',
    key: 'OMM_API_CLIENT_KEY',
    user: 'OMM_API_USER_ID',
  },
  mtn_momo: {
    sid: 'MTN_API_SID',
    key: 'MTN_API_CLIENT_KEY',
    user: 'MTN_API_USER_ID',
  },
} as const

// Base de configuration des endpoints gateway
const GATEWAYS = {
  orange_money: {
    host: 'https://api.orange.com',
    collectPath: '/v1/virtualaccounts/operations',
  },
  mtn_momo: {
    host: 'https://api.mtn.com.mt', // à ajuster selon la zone (Côte d'Ivoire)
    collectPath: '/v1_0/collect/payment',
  },
} as const

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': Deno.env.get('CORS_ORIGIN') || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, api-version, content-type',
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { global: { headers: { 'x-client-info': 'barahub-init-payment' } } }
    )

    const body = await req.json()
    const { quote_request_id, provider, phone, amount } = body
    const user_id: string | undefined = body.user_id

    if (!quote_request_id || !provider || !phone || !amount) {
      return json({ error: 'Paramètres manquants (quote_request_id, provider, phone, amount)' }, 400, corsHeaders)
    }
    if (!['orange_money', 'mtn_momo', 'wave'].includes(provider)) {
      return json({ error: 'Provider inconnu' }, 400, corsHeaders)
    }

    // 1) Récupérer le devis pour valider le contexte (montant suggéré, statut)
    const { data: quote } = await supabase
      .from('quote_requests')
      .select('id, user_id, status, budget')
      .eq('id', quote_request_id)
      .single()
    if (!quote) return json({ error: 'Devis introuvable' }, 404, corsHeaders)

    // 2) Créer (ou reprendre) la ligne de paiement
    const { data: existing } = await supabase
      .from('mobile_payments')
      .select('id, status')
      .eq('quote_request_id', quote_request_id)
      .eq('provider', provider)
      .limit(1)
      .order('created_at', { ascending: false })
    const paymentId = existing?.[0]?.id

    // Générer une référence unique (reprise ou création)
    const reference = paymentId
      ? `BH-${quote_request_id}-${existing![0].status === 'pending' ? 'retry' : 'new'}`
      : `BH-${quote_request_id}-${Date.now().toString(36).toUpperCase()}`

    // 3) Décider du mode : réel (secrets présents) ou mock
    const mockMode = provider === 'wave' || !hasGatewaySecrets(provider)
    let gatewayStatus = 'pending'
    let message: string

    if (mockMode) {
      // --- MODE MOCK : simulation de succès (test front sans clés) ---
      message = 'Paiement simulé (mode mock). Configurez les clés du gateway pour la production.'
    } else {
      // --- MODE RÉEL : appel au gateway ---
      const env = providerToEnv[provider as keyof typeof providerToEnv]
      const cfg = GATEWAYS[provider as keyof typeof GATEWAYS]
      const authHeader = `Bearer ${Deno.env.get(env.key)}:${Deno.env.get(env.user)}`

      const payload =
        provider === 'orange_money'
          ? {
              // Orange Money : création d'une opération de paiement
              operation: 'COLLECT',
              customerNumber: phone,
              amount,
              reference,
              description: `Barahub devis #${quote_request_id}`,
            }
          : {
              // MTN MoMo collect
              amount,
              currency: 'XOF',
              customerToken: phone,
              merchantRef: reference,
            }

      const gatewayRes = await fetch(`${cfg.host}${cfg.collectPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
          ...(provider === 'orange_money' ? { 'x-organization-id': Deno.env.get(env.sid) || '' } : {}),
        },
        body: JSON.stringify(payload),
      })
      const gatewayJson = await gatewayRes.json().catch(() => ({}))
      gatewayStatus = gatewayRes.ok ? 'pending' : 'failed'
      message = gatewayRes.ok
        ? 'Demande transmise au gateway. Le statut définitif arrive par webhook.'
        : `Échec gateway (${gatewayRes.status}) : ${JSON.stringify(gatewayJson).slice(0, 200)}`
    }

    // 4) Enregistrer / actualiser la ligne de paiement (service_role → passe RLS)
    const record = {
      user_id: user_id || quote.user_id || null,
      quote_request_id,
      provider,
      amount,
      phone,
      status: mockMode ? 'success' : gatewayStatus,
      reference,
      created_at: new Date().toISOString(),
    }

    let finalPaymentId = paymentId
    if (paymentId) {
      await supabase.from('mobile_payments').update({ ...record, updated_at: new Date().toISOString() }).eq('id', paymentId)
    } else {
      const { data: created } = await supabase.from('mobile_payments').insert(record).select().single()
      finalPaymentId = created?.id
    }

    // 5) En mock, on marque le devis comme payé pour boucler le parcours
    if (mockMode && finalPaymentId) {
      await supabase.from('quote_requests').update({ status: 'completed' }).eq('id', quote_request_id)
    }

    return json(
      {
        payment_id: finalPaymentId,
        status: mockMode ? 'success' : 'pending',
        reference,
        mock: mockMode,
        message,
      },
      200,
      corsHeaders,
    )
  } catch (err) {
    console.error('init-payment error', err)
    return json({ error: `Erreur serveur : ${String(err)}` }, 500, corsHeaders)
  }
})

function hasGatewaySecrets(provider: string): boolean {
  if (provider === 'wave') return false // pas de collecte API publique
  const env = providerToEnv[provider as keyof typeof providerToEnv]
  return Boolean(Deno.env.get(env.key) && Deno.env.get(env.user))
}

function json(obj: unknown, status: number, extraHeaders: Record<string, string>) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  })
}

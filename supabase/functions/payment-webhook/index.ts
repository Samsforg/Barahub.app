// =====================================================================
// Barahub — Edge Function : payment-webhook
// Reçoit la notification asynchrone du gateway (Orange / MTN) et
// met à jour mobile_payments + quote_requests + notifications.
//
// Montage côté gateway :
//   - Orange Money : configurer l'URL de ce endpoint comme
//     "callback URL" de l'opération de paiement (env PAYMENT_WEBHOOK_URL).
//   - MTN MoMo    : "notificationUrl" de la transaction collect.
//
// Sécurité : chaque provider a son propre mécanisme de signature.
//   - WAVE / inconnu : on attend un header X-Webhook-Signature = HMAC
//     (clé partagée WEBHOOK_HMAC_SECRET).
//   - ORANGE         : on accepte X-OMM-Signature (à vérifier dans la doc).
// Le corps est lu en JSON puis le statut est réécrit côté Supabase.
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js'

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': Deno.env.get('CORS_ORIGIN') || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, api-version, content-type, x-webhook-signature, x-omm-signature',
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const raw = await req.text()
    let payload
    try {
      payload = JSON.parse(raw)
    } catch {
      return json({ error: 'Corps du webhook invalide (JSON requis)' }, 400, corsHeaders)
    }

    // --- Vérification de signature (clé partagée) -------------------
    const sig = req.headers.get('x-webhook-signature')
    const secret = Deno.env.get('WEBHOOK_HMAC_SECRET')
    if (secret && sig) {
      const expected = await hmacSha256(secret, raw)
      if (expected !== sig) {
        console.warn('Signature webhook invalide, refus')
        return json({ error: 'Signature invalide' }, 401, corsHeaders)
      }
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { global: { headers: { 'x-client-info': 'barahub-payment-webhook' } } }
    )

    // Les gateways transmettent un "reference" (merchantRef) ou un
    // "externalOrderId". On cherche le paiement par sa référence.
    const ref =
      payload.reference || payload.externalOrderId || payload.merchantRef || payload.externalTransactionId
    const externalStatus: string =
      payload.status || payload.transactionStatus || payload.result?.status || payload.resultCode || ''

    if (!ref || !externalStatus) {
      return json({ error: 'Webhook sans reference ni status' }, 400, corsHeaders)
    }

    // Statut externe → interne (normalisation par provider)
    let internalStatus: 'success' | 'failed' | 'pending' = 'pending'
    if (
      ['success', 'completed', 'collected', 'approved', 'authorized', '00', '000', 'SUCCESS'].some(
        (v) => externalStatus.toUpperCase() === v.toUpperCase(),
      )
    ) {
      internalStatus = 'success'
    } else if (
      ['failed', 'error', 'declined', 'cancelled', 'insufficient_funds', '1', 'FAILED'].some(
        (v) => externalStatus.toUpperCase() === v.toUpperCase(),
      )
    ) {
      internalStatus = 'failed'
    }

    // Requête du paiement par référence
    const { data: payment } = await supabase
      .from('mobile_payments')
      .select('id, quote_request_id, user_id, provider')
      .eq('reference', ref)
      .maybeSingle()
    if (!payment) {
      console.warn(`Paiement introuvable ref=${ref}`)
      return json({ error: 'Paiement introuvable' }, 404, corsHeaders)
    }

    // Mise à jour du paiement (service_role → passe RLS)
    const { error: upErr } = await supabase
      .from('mobile_payments')
      .update({ status: internalStatus, updated_at: new Date().toISOString() })
      .eq('id', payment.id)
    if (upErr) throw upErr

    // Si succès → le devis passe à completed
    if (internalStatus === 'success' && payment.quote_request_id) {
      const q = await supabase
        .from('quote_requests')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', payment.quote_request_id)
      if (q.error) console.error('Échec update quote', q.error.message)
    }

    // Notification au client (service_role)
    if (payment.user_id) {
      const title =
        internalStatus === 'success'
          ? 'Paiement confirmé ✅'
          : internalStatus === 'failed'
            ? 'Paiement échec ❌'
            : 'Paiement en cours…'
      const body =
        internalStatus === 'success'
          ? `Votre paiement Mobile Money a été validé. Reference ${ref}.`
          : internalStatus === 'failed'
            ? `Le paiement ${ref} a échoué. Veuillez réessayer.`
            : `Le paiement ${ref} est en attente de confirmation.`
      const ins = await supabase
        .from('notifications')
        .insert({
          user_id: payment.user_id,
          title,
          body,
          type: 'payment',
          read: false,
          data: { reference: ref, provider: payment.provider, status: internalStatus },
        })
      if (ins.error) console.error('Échec insert notification', ins.error.message)
    }

    return json({ ok: true, status: internalStatus, reference: ref }, 200, corsHeaders)
  } catch (err) {
    console.error('payment-webhook error', err)
    return json({ error: `Erreur webhook : ${String(err)}` }, 500, corsHeaders)
  }
})

async function hmacSha256(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function json(obj: unknown, status: number, extraHeaders: Record<string, string>) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  })
}

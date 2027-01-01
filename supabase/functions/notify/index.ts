// =====================================================================
// Barahub — Edge Function : notify
// Crée une notification dans public.notifications (service_role,
// donc le bypass RLS est nécessaire : seules les fonctions peuvent
// écrire des notifications pour autrui).
//
// Usage (côté client, depuis Supabase JS) :
//   supabase.functions.invoke('notify', {
//     body: { user_id, title, body, type, data }
//   })
//
// type : 'info' | 'quote' | 'message' | 'payment' | 'urgent'
// Les secrets restent côté serveur ; le client ne fait que demander.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js'

const VALID_TYPES = ['info', 'quote', 'message', 'payment', 'urgent']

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
      { global: { headers: { 'x-client-info': 'barahub-notify' } } },
    )

    const body = await req.json()
    const { user_id, title, message, type = 'info', data = {} } = body

    if (!user_id || !title || typeof message !== 'string') {
      return json({ error: 'Paramètres manquants (user_id, title, message)' }, 400, corsHeaders)
    }
    if (!VALID_TYPES.includes(type)) {
      return json({ error: `Type invalide (${type})` }, 400, corsHeaders)
    }

    // Vérifier que le destinataire existe (évite les notifications orphelines)
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user_id)
      .maybeSingle()
    if (profErr) throw profErr
    if (!profile) return json({ error: 'Destinataire inconnu' }, 404, corsHeaders)

    const { error: insErr } = await supabase.from('notifications').insert({
      user_id,
      title,
      body: message,
      type,
      read: false,
      data,
    })
    if (insErr) throw insErr

    return json({ ok: true }, 200, corsHeaders)
  } catch (err) {
    console.error('notify error', err)
    return json({ error: `Erreur serveur : ${String(err)}` }, 500, corsHeaders)
  }
})

function json(obj: unknown, status: number, extraHeaders: Record<string, string>) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  })
}

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/use-auth'
import type { UrgentRequest, Artisan } from '../lib/types'

const STATUS_LABEL: Record<UrgentRequest['status'], { label: string; cls: string }> = {
  pending: { label: 'En attente', cls: 'bg-amber-50 text-amber-700' },
  assigned: { label: 'En cours', cls: 'bg-blue-50 text-blue-700' },
  resolved: { label: 'Résolu', cls: 'bg-green-50 text-green-700' },
}

export default function Urgences() {
  const { user, loading: authLoading, profile } = useAuth()
  const [myArtisan, setMyArtisan] = useState<Artisan | null>(null)
  const [items, setItems] = useState<UrgentRequest[]>([])
  const [loading, setLoading] = useState(true)

  // Charger le profil artisan courant (s'il est artisan)
  useEffect(() => {
    if (!user) return
    ;(async () => {
      const { data } = await supabase
        .from('artisans')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      setMyArtisan(data as Artisan | null)
    })()
  }, [user?.id])

  // Charger les urgences de sa commune (ou assignées à lui)
  useEffect(() => {
    if (!user || !myArtisan) return
    ;(async () => {
      setLoading(true)
      // Récupère les urgences de la commune de l'artisan, triées du plus récent
      let q = supabase
        .from('urgent_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      const { data } = await q
      const list = (data || []).filter(
        (u) => u.commune === myArtisan.commune || u.assigned_artisan_id === myArtisan.id,
      )
      setItems(list)
      setLoading(false)
    })()
  }, [user?.id, myArtisan?.id, myArtisan?.commune])

  async function takeRequest(u: UrgentRequest) {
    if (!myArtisan) return
    const { error } = await supabase
      .from('urgent_requests')
      .update({
        status: 'assigned',
        assigned_artisan_id: myArtisan.id,
        assigned_at: new Date().toISOString(),
      })
      .eq('id', u.id)
    if (!error) setItems((prev) => prev.map((x) => (x.id === u.id ? { ...x, status: 'assigned', assigned_artisan_id: myArtisan.id } : x)))
  }

  async function resolveRequest(u: UrgentRequest) {
    const { error } = await supabase
      .from('urgent_requests')
      .update({ status: 'resolved' })
      .eq('id', u.id)
    if (!error) setItems((prev) => prev.map((x) => (x.id === u.id ? { ...x, status: 'resolved' } : x)))
  }

  if (authLoading) return null

  if (!user) {
    // sans auth, pas de table de bord artisan
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-500 text-sm">
        Connectez-vous pour voir les urgences
      </div>
    )
  }

  if (!myArtisan) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-3 sticky top-0 z-10">
          <h1 className="text-base font-semibold text-gray-900">🚨 Urgences</h1>
        </div>
        <div className="p-4 text-center py-16 text-gray-500">
          <div className="text-4xl mb-2">🧰</div>
          <p className="text-sm">Vous n'avez pas encore de profil artisan.</p>
          <p className="text-xs mt-1">Créez votre fiche artisan pour recevoir les dépannages de votre commune.</p>
        </div>
      </div>
    )
  }

  const pending = items.filter((u) => u.status === 'pending').length
  const mine = items.filter((u) => u.assigned_artisan_id === myArtisan.id && u.status !== 'resolved')

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-3 sticky top-0 z-10">
        <h1 className="text-base font-semibold text-gray-900">🚨 Urgences</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Commune : <span className="font-medium text-gray-700">{myArtisan.commune || 'Non définie'}</span>
        </p>
      </div>

      <div className="p-4 space-y-4">
        {myArtisan.status !== 'online' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700">
            Vous êtes <span className="font-medium">{myArtisan.status}</span>. Passez en
            <span className="font-medium"> ligne </span> pour recevoir les nouvelles urgences.
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <div className="text-4xl mb-2">✅</div>
            <p className="text-sm">Aucune urgence dans votre commune</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((u) => {
              const s = STATUS_LABEL[u.status]
              const isMine = u.assigned_artisan_id === myArtisan.id
              return (
                <div key={u.id} className="bg-white border border-gray-100 rounded-xl p-3.5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-900">{u.problem_type}</div>
                      <div className="text-xs text-gray-500 mt-0.5">📍 {u.commune}</div>
                      {u.description && <p className="text-xs text-gray-500 mt-1.5">{u.description}</p>}
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span className="text-gray-600">📞 {u.phone}</span>
                        <span className="text-gray-400">
                          {new Date(u.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full flex-shrink-0 ${s.cls}`}>{s.label}</span>
                  </div>

                  {u.status === 'pending' && (
                    <button
                      onClick={() => takeRequest(u)}
                      className="w-full mt-3 bg-brand-600 text-white rounded-lg py-2.5 text-sm font-medium"
                    >
                      🛠 Prendre en charge
                    </button>
                  )}
                  {isMine && u.status === 'assigned' && (
                    <button
                      onClick={() => resolveRequest(u)}
                      className="w-full mt-3 bg-green-600 text-white rounded-lg py-2.5 text-sm font-medium"
                    >
                      ✓ Marquer comme résolu
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {!loading && (pending > 0 || mine.length > 0) && (
          <div className="text-xs text-gray-400 text-center">
            {pending} en attente · {mine.length} prises en charge
          </div>
        )}
      </div>
    </div>
  )
}

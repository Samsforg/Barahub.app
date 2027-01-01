import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/use-auth'

interface Conversation {
  peerId: string
  lastMessage: string
  lastAt: string
  unread: number
  name: string | null
  phone: string | null
}

export default function Messages() {
  const { user, loading: authLoading } = useAuth()
  const [, navigate] = useLocation()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    setLoading(true)
    ;(async () => {
      const { data: msgs } = await supabase
        .from('messages')
        .select('id, from_user_id, to_user_id, content, read, created_at')
        .or(`from_user_id.eq.${user.id},to_user_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .limit(200)

      const map = new Map<
        string,
        { peerId: string; lastMessage: string; lastAt: string; unread: number }
      >()
      for (const m of msgs || []) {
        const peerId = m.from_user_id === user.id ? m.to_user_id : m.from_user_id
        const existing = map.get(peerId)
        if (existing) {
          if (m.to_user_id === user.id && !m.read) existing.unread += 1
        } else {
          map.set(peerId, {
            peerId,
            lastMessage: m.content,
            lastAt: m.created_at,
            unread: m.to_user_id === user.id && !m.read ? 1 : 0,
          })
        }
      }

      const peerIds = [...map.keys()]
      type ProfileRow = { id: string; full_name: string | null; phone: string | null }
      const profilesRes =
        peerIds.length > 0
          ? await supabase
              .from('profiles')
              .select('id, full_name, phone')
              .in('id', peerIds)
          : { data: [] as ProfileRow[] }
      const profiles = (profilesRes.data || []) as ProfileRow[]

      const profileById = new Map(profiles.map((p) => [p.id, p]))
      const list: Conversation[] = peerIds.map((peerId) => {
        const entry = map.get(peerId)!
        const prof = profileById.get(peerId)
        return {
          peerId,
          lastMessage: entry.lastMessage,
          lastAt: entry.lastAt,
          unread: entry.unread,
          name: prof?.full_name || null,
          phone: prof?.phone || null,
        }
      })
      setConversations(list)
      setLoading(false)
    })()
  }, [user?.id])

  if (authLoading) return null

  if (!user) {
    navigate('/login')
    return null
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-3 sticky top-0 z-10">
        <h1 className="text-base font-semibold text-gray-900">💬 Messages</h1>
        <p className="text-xs text-gray-500 mt-0.5">Vos conversations avec les artisans</p>
      </div>

      <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <div className="text-4xl mb-2">💬</div>
            <p className="text-sm">Aucune conversation pour l'instant</p>
            <p className="text-xs mt-1">Écrivez à un artisan pour démarrer.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {conversations.map((c) => (
              <button
                key={c.peerId}
                onClick={() => navigate(`/chat/${c.peerId}`)}
                className="w-full bg-white border border-gray-100 rounded-xl p-3 flex items-center gap-3 text-left shadow-sm"
              >
                <div className="w-11 h-11 bg-brand-50 rounded-full flex items-center justify-center text-brand-800 font-medium text-sm flex-shrink-0">
                  {(c.name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-900 truncate">
                      {c.name || 'Utilisateur'}
                    </span>
                    <span className="text-[10px] text-gray-400 flex-shrink-0">
                      {new Date(c.lastAt).toLocaleDateString('fr-FR')}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate mt-0.5">{c.lastMessage}</p>
                </div>
                {c.unread > 0 && (
                  <span className="bg-brand-600 text-white text-[10px] font-semibold min-w-5 h-5 px-1.5 rounded-full flex items-center justify-center flex-shrink-0">
                    {c.unread}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

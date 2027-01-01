import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/use-auth'
import type { Notification } from '../lib/types'

const TYPE_META: Record<Notification['type'], { icon: string; color: string }> = {
  info: { icon: 'ℹ️', color: 'text-gray-600' },
  quote: { icon: '📋', color: 'text-brand-600' },
  message: { icon: '💬', color: 'text-blue-600' },
  payment: { icon: '💳', color: 'text-amber-600' },
  urgent: { icon: '🚨', color: 'text-red-600' },
}

export default function Notifications() {
  const { user, loading: authLoading } = useAuth()
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    ;(async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)
      setItems(data || [])
      setLoading(false)
    })()
  }, [user?.id])

  async function markRead(id: number) {
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
  }

  async function markAllRead() {
    await supabase.from('notifications').update({ read: true }).eq('user_id', user!.id).eq('read', false)
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  if (authLoading) return null

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-3 sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-gray-900">🔔 Notifications</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {items.filter((n) => !n.read).length} non lues
            </p>
          </div>
          {items.some((n) => !n.read) && (
            <button onClick={markAllRead} className="text-xs text-brand-600 font-medium">
              Tout marquer lu
            </button>
          )}
        </div>
      </div>

      <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <div className="text-4xl mb-2">🔕</div>
            <p className="text-sm">Aucune notification</p>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((n) => {
              const meta = TYPE_META[n.type] || TYPE_META.info
              return (
                <button
                  key={n.id}
                  onClick={() => !n.read && markRead(n.id)}
                  className={`w-full bg-white border rounded-xl p-3 flex gap-3 text-left ${
                    n.read ? 'border-gray-100' : 'border-brand-200 bg-brand-50/40'
                  }`}
                >
                  <div className={`text-xl flex-shrink-0 ${meta.color}`}>{meta.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-medium ${n.read ? 'text-gray-700' : 'text-gray-900'}`}>
                        {n.title}
                      </span>
                      <span className="text-[10px] text-gray-400 flex-shrink-0">
                        {new Date(n.created_at).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 ${n.read ? 'text-gray-400' : 'text-gray-600'}`}>{n.body}</p>
                  </div>
                  {!n.read && <span className="w-2 h-2 bg-brand-600 rounded-full mt-1.5 flex-shrink-0" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

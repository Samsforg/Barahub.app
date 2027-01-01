import { useEffect, useRef, useState } from 'react'
import { useLocation, useRoute } from 'wouter'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/use-auth'

interface ChatMessage {
  id: number
  from_user_id: string
  to_user_id: string
  content: string
  created_at: string
}

export default function Chat() {
  const [, params] = useRoute('/chat/:id')
  const peerId = params?.id as string | undefined
  const { user, loading: authLoading } = useAuth()
  const [, navigate] = useLocation()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [peer, setPeer] = useState<{ name: string; phone: string | null } | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const chanRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

  useEffect(() => {
    if (!user || !peerId) return

    let active = true

    ;(async () => {
      const { data: msgs } = await supabase
        .from('messages')
        .select('*')
        .or(`and(from_user_id.eq.${user.id},to_user_id.eq.${peerId}),and(from_user_id.eq.${peerId},to_user_id.eq.${user.id})`)
        .order('created_at', { ascending: true })
      if (!active || !msgs) return
      setMessages(msgs as ChatMessage[])

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', peerId)
        .single()
      if (active && profile) setPeer({ name: profile.full_name || 'Utilisateur', phone: profile.phone })
    })()

    // Marquer les messages reçus comme lus
    const markRead = async () => {
      await supabase
        .from('messages')
        .update({ read: true })
        .eq('from_user_id', peerId)
        .eq('to_user_id', user.id)
        .eq('read', false)
    }
    markRead()

    // Abonnement en temps réel
    const chan = supabase
      .channel(`messages:${user.id}:${peerId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const m = payload.new as ChatMessage
          if (m.from_user_id === peerId || m.to_user_id === user.id) {
            setMessages((prev) => [...prev, m])
            if (m.to_user_id === user.id) markRead()
          }
        }
      )
      .subscribe()
    chanRef.current = chan

    return () => {
      active = false
      chan.unsubscribe()
    }
  }, [user?.id, peerId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  if (authLoading) return null
  if (!user) {
    navigate('/login')
    return null
  }

  async function send() {
    if (!text.trim() || !peerId || !user) return
    setSending(true)
    const { error } = await supabase.from('messages').insert({
      from_user_id: user.id,
      to_user_id: peerId,
      content: text.trim(),
      read: false,
    })
    if (!error) setText('')
    setSending(false)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-20">
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-3 sticky top-0 z-10 flex items-center gap-3">
        <button onClick={() => navigate('/messages')} className="text-brand-600 text-sm">
          ←
        </button>
        <div className="w-9 h-9 bg-brand-50 rounded-full flex items-center justify-center text-brand-800 font-medium text-xs">
          {(peer?.name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-gray-900 truncate">{peer?.name || 'Conversation'}</div>
          {peer?.phone && <div className="text-xs text-gray-400">{peer.phone}</div>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center py-10 text-gray-400 text-sm">
            Démarrez la conversation. 👋
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.from_user_id === user.id
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                    mine
                      ? 'bg-brand-600 text-white rounded-br-sm'
                      : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  <div
                    className={`text-[10px] mt-1 ${mine ? 'text-white/70' : 'text-gray-400'}`}
                  >
                    {new Date(m.created_at).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="fixed bottom-14 left-0 right-0 bg-white border-t border-gray-100 px-4 py-2.5 flex gap-2 max-w-lg mx-auto">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Écrire un message…"
          className="flex-1 bg-gray-100 rounded-xl px-4 py-2.5 text-sm outline-none"
        />
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          className="w-11 h-11 bg-brand-600 disabled:opacity-40 text-white rounded-xl flex items-center justify-center flex-shrink-0"
        >
          ➤
        </button>
      </div>
    </div>
  )
}

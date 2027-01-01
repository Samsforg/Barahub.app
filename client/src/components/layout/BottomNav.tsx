import { useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/use-auth'

const navItems = [
  { href: '/', icon: '🏠', label: 'Accueil' },
  { href: '/search', icon: '🔍', label: 'Rechercher' },
  { href: '/notifications', icon: '🔔', label: 'Alertes' },
  { href: '/messages', icon: '💬', label: 'Messages' },
  { href: '/profile', icon: '👤', label: 'Profil' },
]

export default function BottomNav() {
  const [location] = useLocation()
  const { user } = useAuth()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) return
    let active = true
    const load = () =>
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('read', false)
        .then(({ count }) => active && setUnread(count || 0))
    load()
    // Réactualise le compteur à chaque retour de page
    const id = setInterval(load, 60_000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [user?.id])

  // Réinitialise le compteur quand on est déjà sur la page notifications
  useEffect(() => {
    if (location === '/notifications') setUnread(0)
  }, [location])

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 z-40 safe-area-pb">
      <div className="flex max-w-lg mx-auto">
        {navItems.map((item) => {
          const active =
            location === item.href || (item.href !== '/' && location.startsWith(item.href))
          const showBadge = item.href === '/notifications' && unread > 0
          return (
            <Link key={item.href} href={item.href} className="flex-1">
              <div
                className={`relative flex flex-col items-center py-2.5 gap-0.5 ${
                  active ? 'text-brand-600' : 'text-gray-500'
                }`}
              >
                <span className="text-xl">{item.icon}</span>
                {showBadge && (
                  <span className="absolute -top-1 left-1/2 -translate-x-2 min-w-4 h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
                <span className="text-[11px] leading-tight">{item.label}</span>
              </div>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

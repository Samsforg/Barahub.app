import { useEffect, useState } from 'react'
import { useLocation, useRoute } from 'wouter'
import { supabase } from '../lib/supabase'
import type { Artisan, Review } from '../lib/types'
import { useAuth } from '../hooks/use-auth'
import { PaymentModal } from '../components/PaymentModal'
import { WhatsAppShare } from '../components/WhatsAppShare'

export default function ArtisanDetail() {
  const [, params] = useRoute('/artisan/:id')
  const [artisan, setArtisan] = useState<Artisan | null>(null)
  const [loading, setLoading] = useState(true)
  const [showQuote, setShowQuote] = useState(false)
  const [quoteForm, setQuoteForm] = useState({ service_type: '', description: '', address: '', budget: '' })
  const [quoteSent, setQuoteSent] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' })
  const [reviewSent, setReviewSent] = useState(false)
  const [myReview, setMyReview] = useState<{ rating: number; comment: string | null } | null>(null)
  const [showPayment, setShowPayment] = useState(false)
  const [showWhatsApp, setShowWhatsApp] = useState(false)
  const [lastQuote, setLastQuote] = useState<{ id: number; service: string; desc: string; budget: number | null } | null>(null)
  const { user } = useAuth()
  const [, navigate] = useLocation()

  useEffect(() => {
    if (!params?.id) return
    supabase
      .from('artisans')
      .select('*, profiles(*), categories(*), reviews(*, profiles(full_name))')
      .eq('id', params.id)
      .single()
      .then(({ data }) => {
        const a = data as Artisan | null
        setArtisan(a)
        setLoading(false)
        if (user && a?.reviews) {
          const mine = a.reviews.find((r: Review) => r.user_id === user.id)
          setMyReview(mine ? { rating: mine.rating, comment: mine.comment } : null)
        }
      })
  }, [params?.id])

  async function sendQuote() {
    if (!user) { navigate('/login'); return }
    const { data } = await supabase.from('quote_requests').insert({
      user_id: user.id,
      artisan_id: artisan!.id,
      service_type: quoteForm.service_type,
      description: quoteForm.description,
      address: quoteForm.address || null,
      budget: quoteForm.budget ? parseInt(quoteForm.budget) : null,
      status: 'pending',
    }).select().single()
    if (data) {
      setLastQuote({ id: data.id, service: quoteForm.service_type, desc: quoteForm.description, budget: quoteForm.budget ? parseInt(quoteForm.budget) : null })
    }
    setQuoteSent(true)
    setTimeout(() => { setShowQuote(false); setQuoteSent(false) }, 2000)
  }

  async function sendReview() {
    if (!user || !artisan) return
    const { data } = await supabase
      .from('reviews')
      .upsert(
        { user_id: user.id, artisan_id: artisan.id, rating: reviewForm.rating, comment: reviewForm.comment.trim() || null },
        { onConflict: 'user_id,artisan_id' }
      )
      .select()
    if (data) setMyReview({ rating: reviewForm.rating, comment: reviewForm.comment.trim() || null })
    setReviewSent(true)
    setTimeout(() => { setShowReview(false); setReviewSent(false) }, 2000)
  }

  function initials(name: string) {
    return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  }

  if (loading) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!artisan) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-600">
      <div className="text-center"><div className="text-4xl mb-2">😕</div><p>Artisan introuvable</p></div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header */}
      <div className="bg-brand-50 px-4 pt-12 pb-5">
        <button onClick={() => navigate(-1 as unknown as string)} className="text-brand-800 text-sm mb-4 flex items-center gap-1">
          ← Retour
        </button>
        <div className="flex gap-3">
          <div className="w-16 h-16 bg-brand-100 rounded-full flex items-center justify-center text-brand-800 font-semibold text-xl flex-shrink-0">
            {initials(artisan.profiles?.full_name || 'AR')}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900">{artisan.profiles?.full_name}</h1>
            <div className="text-sm text-brand-600">{artisan.categories?.icon} {artisan.categories?.name}</div>
            <div className="text-xs text-gray-500 mt-0.5">📍 {artisan.commune} · {artisan.years_experience} ans d'exp.</div>
            <div className="flex gap-2 mt-1.5">
              {artisan.verified && <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full">Vérifié</span>}
              <span className={`text-xs px-2 py-0.5 rounded-full ${artisan.status === 'online' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
                {artisan.status === 'online' ? 'En ligne' : 'Hors ligne'}
              </span>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="flex mt-4 border border-brand-100 rounded-xl overflow-hidden bg-white/60">
          {[
            { val: artisan.rating.toFixed(1), lbl: 'Note' },
            { val: artisan.review_count, lbl: 'Avis' },
            { val: `${(artisan.hourly_rate || 0).toLocaleString()}F`, lbl: 'FCFA/h' },
          ].map((s, i) => (
            <div key={i} className={`flex-1 text-center py-3 ${i < 2 ? 'border-r border-brand-100' : ''}`}>
              <div className="text-base font-semibold text-gray-900">{s.val}</div>
              <div className="text-xs text-gray-500">{s.lbl}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bio */}
      <div className="px-4 py-4 border-b border-gray-100 bg-white">
        <h2 className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">À propos</h2>
        <p className="text-sm text-gray-600 leading-relaxed">{artisan.description || 'Artisan professionnel disponible pour vos travaux.'}</p>
      </div>

      {/* Spécialités */}
      {artisan.specialties?.length > 0 && (
        <div className="px-4 py-4 border-b border-gray-100 bg-white">
          <h2 className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">Spécialités</h2>
          <div className="flex flex-wrap gap-2">
            {artisan.specialties.map((s, i) => (
              <span key={i} className="bg-gray-100 text-gray-600 text-xs px-3 py-1 rounded-full">{s}</span>
            ))}
          </div>
        </div>
      )}

      {/* Avis */}
      <div className="px-4 py-4 bg-white">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-medium text-gray-600 uppercase tracking-wide">Avis clients ({artisan.review_count})</h2>
          {user && (
            <button onClick={() => setShowReview(true)} className="text-xs text-brand-600 font-medium">
              {myReview ? 'Modifier mon avis' : 'Laisser un avis'}
            </button>
          )}
        </div>
        {!user && <p className="text-xs text-gray-400 mb-3">Connectez-vous pour laisser un avis.</p>}
        {artisan.reviews && artisan.reviews.length > 0 ? artisan.reviews.slice(0, 3).map((r, i) => (
          <div key={i} className="mb-4 pb-4 border-b border-gray-50 last:border-0">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-7 h-7 bg-gray-100 rounded-full flex items-center justify-center text-xs font-medium text-gray-600">
                {initials(r.profiles?.full_name || 'U')}
              </div>
              <div>
                <div className="text-xs font-medium">{r.profiles?.full_name || 'Utilisateur'}</div>
                <div className="text-amber-500 text-xs">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</div>
              </div>
            </div>
            {r.comment && <p className="text-xs text-gray-500 leading-relaxed">{r.comment}</p>}
          </div>
        )) : (
          <p className="text-sm text-gray-600">Pas encore d'avis. Soyez le premier !</p>
        )}
      </div>

      {/* CTA fixe */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 py-3 flex gap-2.5 max-w-lg mx-auto z-30">
        <button
          onClick={() => user ? setShowWhatsApp(true) : navigate('/login')}
          className="w-12 h-12 border border-gray-200 rounded-xl flex items-center justify-center text-gray-500 flex-shrink-0"
          title="Contacter sur WhatsApp"
        >
          <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M18.5 13.5c-.3-.2-.7-.3-1.1-.3-1.1 0-2 .9-2 2v2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2h2c.3 0 .7.1 1.1.3s.8-.3 1.1-.3c.4 0 1.1.7 1.1 1.6v2c0 .6.4 1 1 1s1-.4 1-1v-2c0-.9-1-1.6-1.1-1.6s-1 .7-1.1 1.6v2h-2c-.6 0-1-.4-1-1s.4-1 1-1h2v-2c0-.6-.4-1-1-1s-1 .4-1 1v2h-2c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h-2c-.6 0-1-.4-1-1s.4-1 1-1h2v-2C17.4 12 18 11.5 18.5 13.5zM7.5 19c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2zm0-4c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2z"/></svg>
        </button>
        <button
          onClick={() => user ? setShowPayment(true) : navigate('/login')}
          className="w-12 h-12 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-center text-amber-600 flex-shrink-0"
          title="Payer par Mobile Money"
        >
          💳
        </button>
        <button
          onClick={() => setShowQuote(true)}
          className="flex-1 bg-brand-600 text-white rounded-xl py-3 text-sm font-medium"
        >
          Demander un devis
        </button>
      </div>

      {/* Modal devis */}
      {showQuote && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={() => setShowQuote(false)}>
          <div className="bg-white rounded-t-2xl w-full p-5 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="w-9 h-1 bg-gray-300 rounded mx-auto mb-4" />
            {quoteSent ? (
              <div className="text-center py-6">
                <div className="text-4xl mb-2">✅</div>
                <p className="font-medium">Demande envoyée !</p>
                <p className="text-sm text-gray-500 mt-1">L'artisan vous répondra bientôt.</p>
              </div>
            ) : (
              <>
                <h3 className="text-base font-semibold mb-4">Demande de devis</h3>
                <div className="space-y-3">
                  <input
                    placeholder="Type de service (ex: installation électrique)"
                    value={quoteForm.service_type}
                    onChange={e => setQuoteForm(f => ({ ...f, service_type: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
                  />
                  <textarea
                    placeholder="Décrivez votre besoin en détail…"
                    value={quoteForm.description}
                    onChange={e => setQuoteForm(f => ({ ...f, description: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none"
                    rows={3}
                  />
                  <input
                    placeholder="Adresse d'intervention"
                    value={quoteForm.address}
                    onChange={e => setQuoteForm(f => ({ ...f, address: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Budget estimé (FCFA)"
                    value={quoteForm.budget}
                    onChange={e => setQuoteForm(f => ({ ...f, budget: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
                  />
                  <button
                    onClick={sendQuote}
                    disabled={!quoteForm.service_type || !quoteForm.description}
                    className="w-full bg-brand-600 text-white rounded-xl py-3 text-sm font-medium disabled:opacity-50"
                  >
                    Envoyer la demande
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal avis */}
      {showReview && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={() => setShowReview(false)}>
          <div className="bg-white rounded-t-2xl w-full p-5" onClick={e => e.stopPropagation()}>
            <div className="w-9 h-1 bg-gray-300 rounded mx-auto mb-4" />
            {reviewSent ? (
              <div className="text-center py-6">
                <div className="text-4xl mb-2">⭐</div>
                <p className="font-medium">Merci pour votre avis !</p>
              </div>
            ) : (
              <>
                <h3 className="text-base font-semibold mb-1">Noter {artisan.profiles?.full_name}</h3>
                <p className="text-xs text-gray-500 mb-4">Aidez les autres clients à faire leur choix.</p>
                <div className="flex justify-center gap-2 mb-4">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => setReviewForm((f) => ({ ...f, rating: n }))}
                      className={`text-3xl transition-transform ${n <= reviewForm.rating ? 'text-amber-400 scale-110' : 'text-gray-200'}`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  placeholder="Partagez votre expérience… (optionnel)"
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                  rows={3}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none"
                />
                <button
                  onClick={sendReview}
                  disabled={!user}
                  className="w-full bg-brand-600 text-white rounded-xl py-3 text-sm font-medium disabled:opacity-50 mt-3"
                >
                  Publier mon avis
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal paiement Mobile Money */}
      {showPayment && lastQuote && (
        <PaymentModal
          quoteRequestId={lastQuote.id}
          quoteBudget={lastQuote.budget}
          isOpen={showPayment}
          onClose={() => setShowPayment(false)}
          onPaymentSuccess={() => {}}
        />
      )}

      {/* Modale partage WhatsApp */}
      {showWhatsApp && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center px-4" onClick={() => setShowWhatsApp(false)}>
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold mb-2">Contacter {artisan.profiles?.full_name} sur WhatsApp</h3>
            <p className="text-xs text-gray-500 mb-4">
              Une conversation pré-remplie va s'ouvrir avec un message de demande de rendez-vous.
            </p>
            <WhatsAppShare
              artisanPhone={artisan.profiles?.phone || null}
              quoteService={quoteForm.service_type || lastQuote?.service || 'service'}
              quoteDescription={quoteForm.description || lastQuote?.desc || ''}
              quoteBudget={quoteForm.budget ? parseInt(quoteForm.budget) : lastQuote?.budget ?? null}
              onClose={() => setShowWhatsApp(false)}
            />
            <button onClick={() => setShowWhatsApp(false)} className="w-full text-xs text-gray-500 mt-3">
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

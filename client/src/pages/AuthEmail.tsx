import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../hooks/use-auth'

/**
 * Auth par e-mail — OTP gratuit via Brevo (SMTP, 300 e-mails/jour).
 *
 * Supabase `signInWithOtp(email)` fait les deux :
 *   - si l'e-mail existe déjà → session créée après vérification du code
 *   - si l'e-mail est inconnu  → l'utilisateur est créé puis connecté
 *
 * Donc on n'a qu'un seul écran pour "se connecter" et "s'inscrire".
 *
 * Prérequis Supabase (voir OTP-BREVO-GRAUIT.md) :
 *   - Authentication → Email → "Enable email confirmations" OFF
 *     (sinon un 2e e-mail de confirmation bloque le flow)
 *   - Authentication → Email → SMTP Settings → Brevo (smtp-relay.brevo.com:587)
 */
export default function AuthEmail() {
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [isArtisan, setIsArtisan] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { signInWithEmail, verifyOtpEmail } = useAuth()
  const [, navigate] = useLocation()

  const isLikelyNew = !email

  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const trimmed = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Adresse e-mail invalide')
      return
    }
    setLoading(true)
    try {
      await signInWithEmail(trimmed, fullName.trim() || undefined, isArtisan)
      setEmail(trimmed)
      setStep('code')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi du code")
    } finally {
      setLoading(false)
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await verifyOtpEmail(email, code.replace(/\D/g, ''))
      setStep('done')
      setTimeout(() => navigate('/'), 2000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Code invalide ou expiré')
    } finally {
      setLoading(false)
    }
  }

  if (step === 'done') {
    return (
      <div className="min-h-screen bg-brand-50 flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl p-6 text-center shadow-sm">
          <div className="text-4xl mb-3">✅</div>
          <h2 className="text-lg font-semibold text-brand-900">Bienvenue sur Barahub !</h2>
          <p className="text-sm text-gray-500 mt-1">
            {isLikelyNew ? "Votre compte est créé." : 'Connexion réussie.'} Redirection...
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-brand-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold text-brand-900">Barahub</h1>
          <p className="text-sm text-gray-500 mt-1">
            {step === 'email'
              ? 'Connectez-vous ou créez votre compte par e-mail (gratuit)'
              : `Code envoyé à ${email}`}
          </p>
        </div>

        {step === 'email' ? (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">Adresse e-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.com"
                required
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-600"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-600 mb-1">
                Nom complet (requis si vous êtes nouveau)
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mariam Koné"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-brand-600"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isArtisan}
                onChange={(e) => setIsArtisan(e.target.checked)}
                className="w-4 h-4 accent-brand-600"
              />
              <span className="text-sm text-gray-600">Je suis un artisan / prestataire</span>
            </label>

            {error && (
              <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-600 text-white rounded-lg py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {loading ? 'Envoi...' : 'Recevoir mon code par e-mail'}
            </button>
            <p className="text-xs text-gray-500 text-center">
              📧 Un code de vérification arrive par e-mail (gratuit)
            </p>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">Code de vérification</label>
              <input
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-lg tracking-[0.4em] text-center focus:outline-none focus:border-brand-600"
                placeholder="000000"
                required
              />
            </div>

            {error && (
              <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading || code.length < 6}
              className="w-full bg-brand-600 text-white rounded-lg py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {loading ? 'Vérification...' : 'Vérifier et me connecter'}
            </button>
            <button
              type="button"
              onClick={() => { setStep('email'); setCode(''); setError('') }}
              className="w-full text-xs text-brand-600"
            >
              ← Modifier l'e-mail / Renvoyer le code
            </button>
          </form>
        )}

        <p className="text-center text-sm text-gray-500 mt-4">
          Préférez le téléphone ?{' '}
          <Link href="/login" className="text-brand-600 font-medium">
            Se connecter par SMS
          </Link>
        </p>
      </div>
    </div>
  )
}

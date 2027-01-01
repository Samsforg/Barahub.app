import { useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Spinner,
} from './ui'

type PaymentProvider = 'orange_money' | 'mtn_momo' | 'wave'

export interface PaymentModalProps {
  quoteRequestId: number
  quoteBudget: number | null
  isOpen: boolean
  onClose: () => void
  onPaymentSuccess: () => void
}

export function PaymentModal({
  quoteRequestId,
  quoteBudget,
  isOpen,
  onClose,
  onPaymentSuccess,
}: PaymentModalProps) {
  const [provider, setProvider] = useState<PaymentProvider>('orange_money')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [pending, setPending] = useState(false) // en attente de confirmation webhook
  const [showSuccess, setShowSuccess] = useState(false)

  const providers: Array<{ value: PaymentProvider; label: string; icon: string }> = [
    { value: 'orange_money', label: 'Orange Money', icon: '🟠' },
    { value: 'mtn_momo', label: 'MTN MoMo', icon: '🟡' },
    { value: 'wave', label: 'Wave', icon: '🟢' },
  ]

  const suggested = quoteBudget || 0

  // Appelle l'Edge Function init-payment, puis le statut est résolu
  // immédiatement (mock / wave) ou par polling (gateway réel + webhook).
  const handlePay = async () => {
    if (!phone || !amount) {
      setError('Veuillez remplir tous les champs')
      return
    }

    setLoading(true)
    setError(null)
    setInfo(null)
    setPending(false)

    try {
      const { data: userData } = await supabase.auth.getUser()

      // 1) Initiation du paiement (Edge Function)
      const { data, error: invokeErr } = await supabase.functions.invoke('init-payment', {
        body: {
          quote_request_id: quoteRequestId,
          provider,
          phone,
          amount,
          user_id: userData?.user?.id,
        },
      })

      if (invokeErr) {
        setError(`Impossible de contacter le service de paiement : ${invokeErr.message}`)
        setLoading(false)
        return
      }

      const res = data as
        | { payment_id: number; status: string; reference: string; mock: boolean; message: string }

      // 2a) Mode mock / wave → statut déjà résolu côté fonction
      if (res.status === 'success') {
        setShowSuccess(true)
        onPaymentSuccess()
        setLoading(false)
        return
      }

      // 2b) Gateway réel → polling du statut jusqu'à success/failed
      setPending(true)
      setInfo(res.message)
      const status = await pollPayment(res.payment_id)
      setLoading(false)
      setPending(false)

      if (status === 'success') {
        setShowSuccess(true)
        onPaymentSuccess()
      } else if (status === 'failed') {
        setError('Le paiement a échoué. Veuillez réessayer ou contacter l\'artisan.')
      } else {
        // Resté en attente (webhook pas encore reçu)
        setInfo(
          'Paiement transmis au gateway. Le statut se mettra à jour automatiquement ; vous pouvez fermer cet écran.',
        )
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors du paiement')
      setLoading(false)
      setPending(false)
    }
  }

  // Polling : lit mobile_payments par id jusqu'à un statut terminal (12s max)
  async function pollPayment(paymentId: number): Promise<string> {
    const started = Date.now()
    const timeout = 12_000
    while (Date.now() - started < timeout) {
      const { data } = await supabase
        .from('mobile_payments')
        .select('status')
        .eq('id', paymentId)
        .maybeSingle()
      const st = data?.status
      if (st === 'success' || st === 'failed') return st as string
      await new Promise((r) => setTimeout(r, 2000))
    }
    const { data } = await supabase
      .from('mobile_payments')
      .select('status')
      .eq('id', paymentId)
      .maybeSingle()
    return (data?.status as string) || 'pending'
  }

  if (!isOpen && !showSuccess) return null

  if (showSuccess) {
    return (
      <Modal>
        <ModalHeader>Paiement réussi ✅</ModalHeader>
        <ModalBody>
          <p className="text-sm text-gray-600">Votre paiement a été enregistré avec succès.</p>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>Fermer</Button>
        </ModalFooter>
      </Modal>
    )
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalHeader>Paiement Mobile Money</ModalHeader>
      <ModalBody>
        <div className="space-y-4">
          {/* Sélection provider */}
          <div>
            <label className="block text-sm font-medium mb-2">Méthode de paiement</label>
            <div className="space-y-2">
              {providers.map((p) => (
                <label key={p.value} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="provider"
                    value={p.value}
                    checked={provider === p.value}
                    onChange={() => setProvider(p.value)}
                    className="rounded border-gray-300 focus:ring-brand-600"
                  />
                  <span className="text-sm">
                    {p.label} {p.icon}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Montant */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Montant ({suggested ? `${suggested.toLocaleString()} FCFA suggéré` : 'FCFA'})
            </label>
            <input
              type="number"
              value={amount || ''}
              onChange={(e) => setAmount(Number(e.target.value))}
              placeholder="Montant en FCFA"
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"
              min={0}
            />
          </div>

          {/* Téléphone */}
          <div>
            <label className="block text-sm font-medium mb-2">Numéro de téléphone</label>
            <div className="flex items-stretch border border-gray-200 rounded-lg overflow-hidden focus-within:border-brand-600">
              <span className="bg-gray-50 border-r border-gray-200 px-3 py-2.5 text-sm text-gray-600 flex items-center">
                🇨🇮 +225
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07 00 00 00 00"
                className="flex-1 px-3 py-2.5 text-sm focus:outline-none"
                maxLength={15}
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Le numéro Mobile Money utilisé pour valider le paiement
            </p>
          </div>

          {/* Erreur */}
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Info (webhook / mock) */}
          {info && !error && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-100 text-sm text-blue-700">
              {info}
            </div>
          )}

          {/* Loading */}
          {(loading || pending) && (
            <div className="p-3 rounded-lg bg-brand-50 text-sm text-brand-800 flex items-center gap-2">
              <Spinner className="h-4 w-4 border-brand-600 border-t-transparent" />
              {pending ? 'En attente de confirmation du gateway…' : 'Enregistrement…'}
            </div>
          )}

          {/* Bouton payer */}
          <div className="pt-1">
            <Button
              onClick={handlePay}
              disabled={!phone || !amount || loading || pending}
              className="w-full"
            >
              {loading || pending ? 'Traitement…' : 'Payer maintenant'}
            </Button>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button onClick={onClose} disabled={loading}>
          Annuler
        </Button>
      </ModalFooter>
    </Modal>
  )
}

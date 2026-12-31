import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { 
  Modal, 
  ModalHeader, 
  ModalBody, 
  ModalFooter, 
  Button, 
  Spinner 
} from './ui'

export interface PaymentModalProps {
  quoteRequestId: number
  isOpen: boolean
  onClose: () => void
  onPaymentSuccess: () => void
}

export function PaymentModal({ 
  quoteRequestId, 
  isOpen, 
  onClose, 
  onPaymentSuccess 
}: PaymentModalProps) {
  const [provider, setProvider] = useState<'orange_money' | 'mtn_momo' | 'wave'>('orange_money')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSuccess, setShowSuccess] = useState(false)

  // Récupérer les infos du devis (à remplacer par vrai fetch)
  const quote = {
    service_type: 'Plomberie',
    description: 'Réparation fuite d\'eau',
    budget: 15000,
  } as any

  const providers = [
    { value: 'orange_money', label: 'Orange Money', icon: '🟠' },
    { value: 'mtn_momo', label: 'MTN MoMo', icon: '🟡' },
    { value: 'wave', label: 'Wave', icon: '🟢' }
  ]

  const handlePay = async () => {
    if (!phone || !amount) {
      setError('Veuillez remplir tous les champs')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const { data, error } = await supabase
        .from('mobile_payments')
        .insert({
          user_id: (await supabase.auth.getUser()).data.user?.id,
          provider,
          amount,
          phone,
          status: 'pending',
          quote_request_id: quoteRequestId
        })
        .select()
      
      if (error) throw error
      
      // TODO: Dans un vrai projet, ici on appelleraient les APIs Orange Money / MTN / Wave
      // Pour l'instant, on marque comme "success" après un court délai
      await new Promise(resolve => setTimeout(resolve, 1500))
      
      // Mise à jour statut
      await supabase
        .from('mobile_payments')
        .update({ status: 'success' })
        .eq('id', data?.[0]?.id)
      
      setShowSuccess(true)
      onPaymentSuccess()
    } catch (err: any) {
      setError(err.message)
      setLoading(false)
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen && !showSuccess) return null
  
  if (showSuccess) {
    return (
      <Modal>
        <ModalHeader>Paiement réussi ✅</ModalHeader>
        <ModalBody>
          Votre paiement a été enregistré avec succès.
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
            {providers.map((p) => (
              <div key={p.value} className="flex items-center space-x-2">
                <input
                  type="radio"
                  name="provider"
                  value={p.value}
                  checked={provider === p.value}
                  onChange={() => setProvider(p.value)}
                  className="rounded border-gray-300 focus:ring-blue-500"
                />
                <span>{p.label} {p.icon}</span>
              </div>
            ))}
          </div>

          {/* Montant */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Montant ({quote.budget || 0} CFA suggéré)
            </label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              placeholder="Montant en CFA"
              className="w-full padding border rounded"
              min={0}
            />
          </div>

          {/* Téléphone */}
          <div>
            <label className="block text-sm font-medium mb-2">Numéro de téléphone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+225 XX XX XX XX"
              className="w-full padding border rounded"
              maxLength="20"
            />
            <p className="text-xs text-gray-500">
              Doit commencer par +225 (Côte d'Ivoire)
            </p>
          </div>

          {/* Erreur */}
          {error && (
            <div className="p-3 rounded bg-red-100 text-red-800">
              {error}
            </div>
          )}

          {/* Statut loading */}
          {loading && (
            <div className="p-3 rounded bg-blue-100">
              <Spinner className="mr-2 h-4 w-4" /> Enregistrement...
            </div>
          )}

          {/* Bouton payer */}
          <Button
            onClick={handlePay}
            disabled={!phone || !amount || loading}
            className="w-full"
          >
            {loading ? 'Enregistrement...' : 'Payer maintenant'}
          </Button>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button onClick={onClose}>Annuler</Button>
        <Button 
          onClick={handlePay} 
          disabled={!phone || !amount || loading}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {loading ? 'Enregistrement...' : 'Payer maintenant'}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

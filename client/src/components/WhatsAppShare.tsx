import { useState } from 'react'

export interface WhatsAppShareProps {
  artisanPhone: string | null
  quoteService: string
  quoteDescription: string
  quoteBudget: number | null
  onClose: () => void
}

export function WhatsAppShare({
  artisanPhone,
  quoteService,
  quoteDescription,
  quoteBudget,
  onClose
}: WhatsAppShareProps) {
  const [isSharing, setIsSharing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // wa.me exige le format international sans le + (ex: 2250700000000)
  const cleanPhone = (phone: string | null) => {
    if (!phone) return ''
    let digits = phone.replace(/[^0-9]/g, '')
    if (digits.startsWith('0')) digits = '225' + digits.slice(1) // 07... -> 22507...
    return digits
  }

  const handleShare = async () => {
    const phone = cleanPhone(artisanPhone)
    
    if (!phone) {
      setError('Numéro d\'artisan non disponible')
      return
    }

    const budgetText = quoteBudget 
      ? `Budget : ${quoteBudget} CFA `
      : ''

    const message = `Bonjour, je suis intéressé par votre service : ${quoteService}. ${quoteDescription || ''}${budgetText}Je souhaite prendre rendez-vous. Merci !`

    setIsSharing(true)
    setError(null)

    try {
      const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      
      const win = window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
      
      if (win) {
        setIsSharing(false)
        onClose()
      } else {
        setError('Impossible d\'ouvrir WhatsApp. Vérifiez vos pop-up blockers.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSharing(false)
    }
  }

  return (
    <div className="whatsapp-share-container" 
         onClick={handleShare}
         role="button"
         tabIndex={0}
         aria-label="Partager sur WhatsApp">
      {isSharing && (
        <div className="share-loading">
          <span>Ouverture WhatsApp...</span>
        </div>
      )}
      
      <div className="share-button">
        <svg 
          width={24} 
          height={24} 
          viewBox="0 0 24 24" 
          fill="currentColor"
          className="mr-2"
        >
          <path d="M18.5 13.5c-.3-.2-.7-.3-1.1-.3-1.1 0-2 .9-2 2v2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2h2c.3 0 .7.1 1.1.3s.8-.3 1.1-.3c.4 0 1.1.7 1.1 1.6v2c0 .6.4 1 1 1s1-.4 1-1v-2c0-.9-1-1.6-1.1-1.6s-1 .7-1.1 1.6v2h-2c-.6 0-1-.4-1-1s.4-1 1-1h2v-2c0-.6-.4-1-1-1s-1 .4-1 1v2h-2c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h-2c-.6 0-1-.4-1-1s.4-1 1-1h2v-2C17.4 12 18 11.5 18.5 13.5zM7.5 19c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2zm0-4c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2zm0-4c-.3.2-.7.3-1.1.3-1.1 0-2-.9-2-2v-2h2c.6 0 1 .4 1 1s-.4 1-1 1h-2v2c0 .6.4 1 1 1s1-.4 1-1v-2z"/>
        </svg>
        Partager WhatsApp
      </div>
      
      {error && (
        <div className="share-error text-red-600 text-sm mt-2">
          {error}
        </div>
      )}
    </div>
  )
}

import { type ReactNode } from 'react'

/* ------------------------------------------------------------------ */
/*  Barahub — Composants UI de base                                    */
/*  Utilisés par PaymentModal et réutilisables par les autres pages.  */
/* ------------------------------------------------------------------ */

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-block w-5 h-5 border-2 border-gray-300 border-t-transparent rounded-full animate-spin ${className}`}
      aria-hidden
    />
  )
}

export function Button({
  children,
  onClick,
  disabled,
  type = 'button',
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`bg-brand-600 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${className}`}
    >
      {children}
    </button>
  )
}

export function Modal({
  children,
  isOpen,
  onClose,
}: {
  children: ReactNode
  isOpen?: boolean
  onClose?: () => void
}) {
  if (isOpen === false) return null
  return (
    <div
      className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function ModalHeader({ children }: { children: ReactNode }) {
  return (
    <div className="px-5 pt-5 pb-3 border-b border-gray-100">
      <h3 className="text-base font-semibold text-gray-900">{children}</h3>
    </div>
  )
}

export function ModalBody({ children }: { children: ReactNode }) {
  return <div className="px-5 py-4">{children}</div>
}

export function ModalFooter({ children }: { children: ReactNode }) {
  return (
    <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
      {children}
    </div>
  )
}

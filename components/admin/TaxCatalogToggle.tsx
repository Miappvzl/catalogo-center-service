'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Receipt, Loader2, ChevronDown } from 'lucide-react'
import { toggleCatalogTaxVisibility } from '@/app/admin/actions'
import Swal from 'sweetalert2'

interface TaxCatalogToggleProps {
  storeId: string;
  initialState: boolean;
  fiscalProfile: string;
}

export default function TaxCatalogToggle({ storeId, initialState, fiscalProfile }: TaxCatalogToggleProps) {
  const [isShowing, setIsShowing] = useState(initialState)
  const [isLoading, setIsLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  if (fiscalProfile === 'informal') return null;

  const handleToggle = async () => {
    setIsLoading(true)
    const newState = !isShowing

    // Optimistic UI update
    setIsShowing(newState)

    try {
      const result = await toggleCatalogTaxVisibility(storeId, newState)

      if (!result.success) throw new Error(result.message)

      const Toast = Swal.mixin({
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000,
        customClass: { popup: 'bg-neutral-950 text-white rounded-xl text-xs font-medium' }
      })
      Toast.fire({ icon: 'success', title: result.message })
    } catch (error: any) {
      // Revert on error
      setIsShowing(!newState)
      Swal.fire('Error', error.message || 'No se pudo actualizar la configuración.', 'error')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="border-b border-neutral-200/70 pb-3.5">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-3 py-1 text-left group cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Receipt size={14} strokeWidth={1.65} className="text-neutral-400 group-hover:text-neutral-950 transition-colors shrink-0" />
          <span className="text-xs font-medium text-neutral-800 group-hover:text-neutral-950 transition-colors truncate">
            IVA en catálogo
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-400 shrink-0">
            <span className={`w-1.5 h-1.5 rounded-full transition-colors ${isShowing ? 'bg-emerald-600' : 'bg-neutral-300'}`} />
            <span>{isShowing ? 'Visible' : 'Oculto'}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 group-hover:text-neutral-950 transition-colors shrink-0">
          <span className="hidden sm:inline">{isOpen ? 'Cerrar' : 'Ajustar'}</span>
          <ChevronDown
            size={13}
            strokeWidth={1.75}
            className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-neutral-950' : ''}`}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-3.5 pb-1 flex items-center justify-between gap-4">
              <p className="text-xs text-neutral-500 leading-relaxed max-w-lg">
                Muestra el monto exacto del impuesto debajo del precio base en tu tienda pública.
              </p>

              <button
                type="button"
                role="switch"
                aria-checked={isShowing}
                onClick={handleToggle}
                disabled={isLoading}
                className={`w-10 h-5.5 rounded-full flex items-center px-0.5 shrink-0 transition-colors duration-200 focus:outline-none cursor-pointer disabled:opacity-60 ${
                  isShowing ? 'bg-neutral-950 justify-end' : 'bg-neutral-200/90 justify-start'
                }`}
              >
                <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 550, damping: 32 }}
                  className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)] flex items-center justify-center"
                >
                  {isLoading && <Loader2 size={9} className="animate-spin text-neutral-950" />}
                </motion.div>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
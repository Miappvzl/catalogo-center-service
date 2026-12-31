'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import {
  X,
  ArrowRight,
  Link2,
  Layers,
  SlidersHorizontal,
  Check,
} from 'lucide-react'

const STORAGE_KEY = 'preziso_wholesale_portal_launch_v1_seen'

interface WholesaleLaunchModalProps {
  storeType?: string | null
  storeSlug?: string | null
  /** Opcional: fuerza la apertura manual (ej. desde un banner o botón "¿Qué hay de nuevo?") */
  isOpenOverride?: boolean
  onCloseOverride?: () => void
}

const HIGHLIGHTS = [
  {
    icon: Link2,
    title: 'Enlace directo /mayorista',
    description:
      'Comparte tu catálogo al mayor por WhatsApp para que tus revendedores vean sus precios al instante.',
  },
  {
    icon: Layers,
    title: 'Precios exactos, un solo stock',
    description:
      'Fija precios redondos o descuentos por volumen sin duplicar productos ni descuadrar tu inventario.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Pedido rápido por cantidades',
    description:
      'Tus clientes eligen varias tallas y colores en un solo paso y ven en vivo su progreso hacia el mínimo.',
  },
]

export default function WholesaleLaunchModal({
  storeType = 'retail',
  storeSlug = null,
  isOpenOverride,
  onCloseOverride,
}: WholesaleLaunchModalProps) {
  const router = useRouter()
  const [internalOpen, setInternalOpen] = useState(false)
  const [previewMode, setPreviewMode] = useState<'retail' | 'wholesale'>('wholesale')

  const isControlled = isOpenOverride !== undefined
  const isOpen = isControlled ? isOpenOverride : internalOpen

  // Bloqueo estricto para restaurantes
  const isRestaurant = storeType === 'restaurant'

  // Apertura automática 1 sola vez con retardo para proteger el primer render del Dashboard
  useEffect(() => {
    if (isRestaurant || isControlled) return
    if (typeof window === 'undefined') return

    try {
      const alreadySeen = window.localStorage.getItem(STORAGE_KEY)
      if (alreadySeen) return
    } catch {
      return
    }

    const timer = setTimeout(() => {
      setInternalOpen(true)
    }, 650)

    return () => clearTimeout(timer)
  }, [isRestaurant, isControlled])

  const markAsSeen = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1')
    } catch {}
  }, [])

  const handleClose = useCallback(() => {
    markAsSeen()
    if (isControlled) {
      onCloseOverride?.()
    } else {
      setInternalOpen(false)
    }
  }, [isControlled, onCloseOverride, markAsSeen])

  const handleGoToWholesale = () => {
    markAsSeen()
    if (isControlled) {
      onCloseOverride?.()
    } else {
      setInternalOpen(false)
    }
    router.push('/admin/wholesale')
  }

  // Cierre con Escape + bloqueo limpio de scroll mientras está visible
  useEffect(() => {
    if (!isOpen) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, handleClose])

  if (isRestaurant) return null

  const displaySlug = storeSlug ? `${storeSlug}.preziso.shop/mayorista` : 'tutienda.preziso.shop/mayorista'

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wholesale-launch-title"
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 font-sans antialiased"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
            className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
          />

          {/* Contenedor Principal */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.985 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-[490px] bg-white rounded-t-3xl sm:rounded-2xl border border-neutral-200/80 shadow-[0_28px_72px_-18px_rgba(0,0,0,0.22)] overflow-hidden flex flex-col max-h-[92dvh]"
          >
            {/* Botón Cerrar Flotante */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Cerrar anuncio"
              className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-neutral-200/90 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <X size={14} strokeWidth={1.75} />
            </button>

            {/* 1. ESCENARIO VISUAL INTERACTIVO (Mini Showroom en Vivo) */}
            <div className="px-6 pt-6 pb-5 bg-[#FAFAFB] border-b border-neutral-200/70 shrink-0">
              <div className="flex items-center justify-between gap-2 pr-9 mb-4">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-neutral-950" />
                  <span>Novedad · Portal B2B</span>
                </span>
                <span className="text-[10px] font-mono text-neutral-400 truncate max-w-[190px]">
                  {displaySlug}
                </span>
              </div>

              {/* Mini-Simulación Táctil del Selector + Tarifas */}
              <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                <div className="flex items-center justify-between gap-2">
                  {/* Switcher interactivo de demostración */}
                  <div className="inline-flex p-0.5 rounded-full bg-neutral-100/90 border border-neutral-200/60">
                    {(['retail', 'wholesale'] as const).map((m) => {
                      const active = previewMode === m
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPreviewMode(m)}
                          className={`relative px-3 py-1 rounded-full text-[11px] transition-colors cursor-pointer ${
                            active ? 'text-white font-medium' : 'text-neutral-500 hover:text-neutral-900'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="launch-modal-demo-pill"
                              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                              className="absolute inset-0 bg-neutral-950 rounded-full"
                            />
                          )}
                          <span className="relative z-10">
                            {m === 'retail' ? 'Detal' : 'Mayorista'}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Mini Progress Pill */}
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-500">
                    {previewMode === 'wholesale' ? (
                      <>
                        <Check size={11} strokeWidth={2.5} className="text-neutral-950" />
                        <span className="text-neutral-950 font-medium">6/6 pzas</span>
                        <span className="text-neutral-400 hidden sm:inline">· Activo</span>
                      </>
                    ) : (
                      <span>Precio unitario</span>
                    )}
                  </div>
                </div>

                {/* Mini Tarjetas Comparativas */}
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { name: 'Franela Oversize', retail: '$24,00', wholesale: '$15,00', tag: '-37%' },
                    { name: 'Calzado Runner', retail: '$48,00', wholesale: '$32,00', tag: '-33%' },
                  ].map((demo) => (
                    <div
                      key={demo.name}
                      className="p-2.5 rounded-xl bg-[#FAFAFB] border border-neutral-200/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-neutral-900 truncate">
                          {demo.name}
                        </p>
                        <div className="flex items-baseline gap-1.5 mt-1">
                          <span className="font-mono text-xs font-semibold text-neutral-950 tabular-nums">
                            {previewMode === 'wholesale' ? demo.wholesale : demo.retail}
                          </span>
                          {previewMode === 'wholesale' && (
                            <span className="font-mono text-[10px] text-neutral-400 line-through tabular-nums">
                              {demo.retail}
                            </span>
                          )}
                        </div>
                      </div>
                      {previewMode === 'wholesale' && (
                        <span className="text-[9px] font-mono font-medium px-1.5 py-0.5 rounded-md bg-neutral-200/70 text-neutral-800 shrink-0">
                          {demo.tag}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. CUERPO EDITORIAL */}
            <div className="px-6 py-5 space-y-5 overflow-y-auto no-scrollbar">
              <div className="space-y-1.5">
                <h2
                  id="wholesale-launch-title"
                  className="text-2xl font-medium tracking-[-0.03em] text-neutral-950 leading-tight"
                >
                  Nuevo Catálogo Mayorista
                </h2>
                <p className="text-xs sm:text-[13px] text-neutral-500 leading-relaxed">
                  Ahora tu tienda cuenta con un apartado dedicado para ventas al mayor, con precios publicados y listo para compartir.
                </p>
              </div>

              {/* 3 Pilares Separados por Líneas Capilares (Sin Cajas Anidadas) */}
              <div className="divide-y divide-neutral-100 border-t border-neutral-100">
                {HIGHLIGHTS.map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.title} className="py-3.5 first:pt-3.5 last:pb-1 flex items-start gap-3.5">
                      <div className="w-8 h-8 rounded-full bg-[#FAFAFB] border border-neutral-200/80 flex items-center justify-center shrink-0 text-neutral-700 mt-0.5">
                        <Icon size={14} strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-[13px] font-medium text-neutral-950 tracking-[-0.01em] leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 3. FOOTER ESCULTÓRICO */}
            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
              <button
                type="button"
                onClick={handleClose}
                className="h-10 px-4 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 transition-colors cursor-pointer"
              >
                Ahora no
              </button>

              <button
                type="button"
                onClick={handleGoToWholesale}
                className="h-11 px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer"
              >
                <span>Configurar catálogo mayorista</span>
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
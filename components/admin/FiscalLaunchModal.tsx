'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ShieldCheck, FileCheck2, QrCode, BookOpenCheck, ArrowUpRight, X } from 'lucide-react'
import { PREZISO_FISCAL_ADDON } from '@/lib/config/billing'

const STORAGE_KEY = 'preziso_fiscal_launch_seen_v1'

export default function FiscalLaunchModal({
  digitalInvoicingActive,
}: {
  digitalInvoicingActive?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (digitalInvoicingActive) return
    try {
      const seen = localStorage.getItem(STORAGE_KEY)
      if (!seen) {
        const timer = setTimeout(() => setIsOpen(true), 1200)
        return () => clearTimeout(timer)
      }
    } catch {}
  }, [digitalInvoicingActive])

  const dismiss = () => {
    setIsOpen(false)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {}
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={dismiss}
            className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-neutral-200/80 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.18)] overflow-hidden"
          >
            {/* Cabecera Editorial */}
            <div className="px-6 pt-6 pb-5 border-b border-neutral-100 relative">
              <button
                type="button"
                onClick={dismiss}
                className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-neutral-400 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Cerrar"
              >
                <X size={15} />
              </button>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[9px] font-mono font-bold uppercase tracking-widest mb-3">
                <ShieldCheck size={11} />
                Nuevo Add-on · Homologado SENIAT
              </span>

              <h2 className="text-xl font-black tracking-tight text-neutral-950 leading-tight">
                Facturación Digital sin máquina fiscal.
              </h2>
              <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">
                Emite facturas fiscales y notas de crédito válidas ante el SENIAT vía{' '}
                <strong className="text-neutral-900 font-semibold">ABC Digital Printing</strong>{' '}
                directamente desde tus pedidos y POS.
              </p>
            </div>

            {/* 3 Pilares de Valor */}
            <div className="px-6 py-5 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-neutral-50 border border-neutral-200/70 flex items-center justify-center shrink-0 text-neutral-800">
                  <FileCheck2 size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-950">Cero hardware de $1.200</p>
                  <p className="text-[11px] text-neutral-500 leading-snug">
                    Sin impresoras fiscales, sin rollos térmicos ni mantenimiento anual. Desde ${PREZISO_FISCAL_ADDON.priceUSD}/mes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-neutral-50 border border-neutral-200/70 flex items-center justify-center shrink-0 text-neutral-800">
                  <QrCode size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-950">PDF oficial y QR en 2 segundos</p>
                  <p className="text-[11px] text-neutral-500 leading-snug">
                    Envíalo por WhatsApp en 1 clic o déjalo disponible en el Pasaporte de tu cliente.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-neutral-50 border border-neutral-200/70 flex items-center justify-center shrink-0 text-neutral-800">
                  <BookOpenCheck size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-950">IVA, Exento, IGTF y Libro de Ventas</p>
                  <p className="text-[11px] text-neutral-500 leading-snug">
                    Cálculo BCV cuadrado al céntimo y exportación CSV lista para tu contador.
                  </p>
                </div>
              </div>
            </div>

            {/* Acciones */}
            <div className="px-6 py-4 bg-neutral-50/70 border-t border-neutral-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={dismiss}
                className="px-3.5 py-2.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer"
              >
                Ahora no
              </button>

              <Link
                href="/admin/fiscal"
                onClick={dismiss}
                className="px-5 py-2.5 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
              >
                <span>Ver mi Factura Demo</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  FileCheck2,
  ShieldCheck,
  Loader2,
  Download,
  QrCode,
  AlertTriangle,
  CheckCircle2,
  X,
  RotateCcw,
  Ban,
  RefreshCw,
} from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase-client'
import { formatUSD, formatVES } from '@/utils/currency'
import WhatsAppIcon from '@/components/icons/WhatsAppIcon'
import type {
  AbcIdentificationType,
  FiscalCalculationSummary,
  FiscalDocumentRow,
} from '@/lib/fiscal/types'

interface FiscalOrderPanelProps {
  storeId: string
  storeName: string
  digitalInvoicingActive: boolean
  order: {
    id: string
    order_number: number
    status: string
    customer_name: string
    customer_phone: string | null
    customer_dni?: string | null
    customer_address?: string | null
    customer_email?: string | null
    fiscal_status?: string | null
  }
  onFiscalStatusChange?: (newStatus: string) => void
}

const ID_TYPES: Array<{ code: AbcIdentificationType; label: string }> = [

  { code: 'V', label: 'V' },
  { code: 'J', label: 'J' },
  { code: 'E', label: 'E' },
  { code: 'G', label: 'G' },
  { code: 'P', label: 'P' },
  { code: 'C', label: 'C' },
]
// ABC Digital deshabilitó /anular en API demo; SENIAT prioriza Nota de Crédito (02)
const ENABLE_DIRECT_VOID = false

function parseInitialBuyerId(raw?: string | null): {
  idType: AbcIdentificationType
  idNumber: string
} {
  const clean = String(raw || '').toUpperCase().trim()
  const match = clean.match(/^([VJEGPC])[-.]?(\d+)/)
  if (match) {
    return {
      idType: match[1] as AbcIdentificationType,
      idNumber: match[2].slice(0, 12),
    }
  }
  return {
    idType: 'V',
    idNumber: clean.replace(/\D/g, '').slice(0, 12),
  }
}

export default function FiscalOrderPanel({
  storeId,
  storeName,
  digitalInvoicingActive,
  order,
  onFiscalStatusChange,
}: FiscalOrderPanelProps) {
  const supabase = getSupabase()
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [docs, setDocs] = useState<FiscalDocumentRow[]>([])

  // Modal Pre-Emisión Factura (01)
  const [emitModalOpen, setEmitModalOpen] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [emitting, setEmitting] = useState(false)
  const [previewSummary, setPreviewSummary] = useState<FiscalCalculationSummary | null>(null)
  const [previewErrors, setPreviewErrors] = useState<string[]>([])

  const initialParsedId = parseInitialBuyerId(order.customer_dni)
  const [buyerForm, setBuyerForm] = useState({
    idType: initialParsedId.idType,
    idNumber: initialParsedId.idNumber,
    name: order.customer_name || '',
    address: order.customer_address || '',
    email: order.customer_email || '',
    notifyByEmail: true,
  })

  // Modal Nota de Crédito (02)
  const [ncModalOpen, setNcModalOpen] = useState(false)
  const [ncMode, setNcMode] = useState<'full' | 'partial'>('full')
  const [ncReason, setNcReason] = useState('DEVOLUCION DE MERCANCIA')
  const [ncSelectedQty, setNcSelectedQty] = useState<Record<string, number>>({})
  const [emittingNc, setEmittingNc] = useState(false)

  // Modal Anulación (/anular)
  const [voidModalOpen, setVoidModalOpen] = useState(false)
  const [voidReason, setVoidReason] = useState('ERROR EN EMISION')
  const [voiding, setVoiding] = useState(false)

  const loadOrderFiscalDocs = useCallback(async () => {
    if (!storeId || !order?.id || !digitalInvoicingActive) {
      setLoadingDocs(false)
      return
    }
    setLoadingDocs(true)
    const { data } = await supabase
      .from('fiscal_documents')
      .select('*')
      .eq('store_id', storeId)
      .eq('order_id', order.id)
      .order('created_at', { ascending: false })

    setDocs((data as FiscalDocumentRow[]) || [])
    setLoadingDocs(false)
  }, [supabase, storeId, order?.id, digitalInvoicingActive])

  useEffect(() => {
    loadOrderFiscalDocs()
    const parsed = parseInitialBuyerId(order.customer_dni)
    setBuyerForm({
      idType: parsed.idType,
      idNumber: parsed.idNumber,
      name: order.customer_name || '',
      address: order.customer_address || '',
      email: order.customer_email || '',
      notifyByEmail: true,
    })
  }, [loadOrderFiscalDocs, order.id, order.customer_dni, order.customer_name, order.customer_address, order.customer_email])

  const activeInvoice = docs.find((d) => d.document_type === '01' && d.status === 'issued') || null
  const voidedInvoice = docs.find((d) => d.document_type === '01' && d.status === 'voided') || null
  const lastFailedInvoice = docs.find((d) => d.document_type === '01' && d.status === 'failed') || null
  const creditNotes = docs.filter((d) => d.document_type === '02' && d.status === 'issued')

  if (!digitalInvoicingActive) return null
  if ((order.status === 'quote' || order.status === 'cancelled') && !activeInvoice && !voidedInvoice) {
    return null
  }

  const fetchPreview = async (override = buyerForm) => {
    setPreviewLoading(true)
    setPreviewErrors([])
    try {
      const res = await fetch('/api/admin/fiscal/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId,
          orderId: order.id,
          buyerOverride: {
            idType: override.idType,
            idNumber: override.idNumber,
            name: override.name,
            address: override.address,
            email: override.email,
            phone: order.customer_phone,
            notifyByEmail: override.notifyByEmail,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setPreviewErrors([data.error || 'No se pudo generar la vista previa fiscal.'])
        setPreviewSummary(null)
        return
      }
      setPreviewSummary(data.summary)
      setPreviewErrors(data.validation?.errors || [])
    } catch {
      setPreviewErrors(['Error de red calculando el documento fiscal.'])
    } finally {
      setPreviewLoading(false)
    }
  }

  const openEmitModal = () => {
    setEmitModalOpen(true)
    fetchPreview(buyerForm)
  }

  const handleEmitInvoice = async () => {
    setEmitting(true)
    try {
      const res = await fetch('/api/admin/fiscal/emit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId,
          orderId: order.id,
          buyerOverride: {
            idType: buyerForm.idType,
            idNumber: buyerForm.idNumber,
            name: buyerForm.name,
            address: buyerForm.address,
            email: buyerForm.email,
            phone: order.customer_phone,
            notifyByEmail: buyerForm.notifyByEmail,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        const errList: string[] = Array.isArray(data.validationErrors) && data.validationErrors.length > 0
          ? data.validationErrors
          : [data.error || 'No se pudo timbrar la factura.']
        setPreviewErrors(errList)
        toast.error(errList[0])
        await loadOrderFiscalDocs()
        return
      }

      toast.success(
        `Factura emitida · Control ${data.document?.numero_control_dig || ''}`
      )
      setEmitModalOpen(false)
      await loadOrderFiscalDocs()
      onFiscalStatusChange?.('issued')
    } catch {
      toast.error('Error de comunicación al emitir la factura.')
    } finally {
      setEmitting(false)
    }
  }

  const openCreditNoteModal = () => {
    if (!activeInvoice) return
    const items = (activeInvoice.items_snapshot || []) as Array<Record<string, any>>
    const initialMap: Record<string, number> = {}
    for (const it of items) {
      initialMap[String(it.numero_linea)] = Number(it.cantidad || 1)
    }
    setNcSelectedQty(initialMap)
    setNcMode('full')
    setNcReason('DEVOLUCION DE MERCANCIA')
    setNcModalOpen(true)
  }

  const handleEmitCreditNote = async () => {
    if (!activeInvoice) return
    if (ncReason.trim().length < 3) {
      toast.warning('Indica el motivo fiscal de la Nota de Crédito.')
      return
    }

    let partialItems: Array<{ numero_linea: string; quantity: number }> | undefined
    if (ncMode === 'partial') {
      partialItems = Object.entries(ncSelectedQty)
        .filter(([, qty]) => qty > 0)
        .map(([numero_linea, quantity]) => ({ numero_linea, quantity }))
      if (partialItems.length === 0) {
        toast.warning('Selecciona al menos un artículo con cantidad mayor a 0.')
        return
      }
    }

    setEmittingNc(true)
    try {
      const res = await fetch('/api/admin/fiscal/credit-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId,
          originalDocumentId: activeInvoice.id,
          reason: ncReason.trim(),
          partialItems,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        toast.error(data.error || 'ABC Digital rechazó la Nota de Crédito.')
        return
      }

      toast.success(`Nota de Crédito emitida · Control ${data.document?.numero_control_dig || ''}`)
      setNcModalOpen(false)
      await loadOrderFiscalDocs()
      onFiscalStatusChange?.(ncMode === 'full' ? 'credit_note_full' : 'credit_note_partial')
    } catch {
      toast.error('Error de red al emitir la Nota de Crédito.')
    } finally {
      setEmittingNc(false)
    }
  }

  const handleVoidInvoice = async () => {
    if (!activeInvoice) return
    if (voidReason.trim().length < 3) {
      toast.warning('Indica el motivo de anulación (máx. 50 caracteres).')
      return
    }
    setVoiding(true)
    try {
      const res = await fetch('/api/admin/fiscal/void', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId,
          fiscalDocumentId: activeInvoice.id,
          reason: voidReason.trim().slice(0, 50),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        toast.error(data.error || 'No se pudo anular el documento. Emite una Nota de Crédito.')
        return
      }
      toast.success('Documento fiscal anulado correctamente')
      setVoidModalOpen(false)
      await loadOrderFiscalDocs()
      onFiscalStatusChange?.('voided')
    } catch {
      toast.error('Error al anular el documento.')
    } finally {
      setVoiding(false)
    }
  }

  const buildWhatsAppInvoiceUrl = (doc: FiscalDocumentRow) => {
    const cleanPhone = (order.customer_phone || '').replace(/\D/g, '')
    const msg =
      `¡Hola ${order.customer_name}! Aquí tienes tu *Factura Fiscal Digital* de *${storeName}* por tu pedido #${order.order_number}.\n\n` +
      `• *N° de Control SENIAT:* ${doc.numero_control_dig}\n` +
      `• *N° de Factura:* ${doc.numero_documento_dig || doc.numero_documento}\n` +
      `• *Total Facturado:* ${formatVES(doc.total_ves)} (${formatUSD(doc.total_usd)})\n\n` +
      (doc.url_documento ? `Consulta y descarga tu factura oficial aquí:\n${doc.url_documento}` : '')
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
  }

  return (
    <>
      {/* TARJETA FISCAL INTEGRADA EN EL DRAWER DEL PEDIDO */}
      <div className="bg-white rounded-xl p-4 border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${activeInvoice
                  ? 'bg-emerald-50 border-emerald-200/70 text-emerald-700'
                  : 'bg-neutral-50 border-neutral-200/60 text-neutral-700'
                }`}
            >
              <FileCheck2 size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-400 leading-none">
                Facturación Digital · SENIAT
              </p>
              <p className="text-xs font-bold text-neutral-950 mt-1 truncate">
                {activeInvoice
                  ? `Control ${activeInvoice.numero_control_dig}`
                  : voidedInvoice
                    ? `Factura Anulada (${voidedInvoice.numero_control_dig})`
                    : 'Factura Fiscal Pendiente'}
              </p>
            </div>
          </div>

          {loadingDocs ? (
            <Loader2 size={13} className="animate-spin text-neutral-400 shrink-0 mt-1" />
          ) : activeInvoice ? (
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0">
              {activeInvoice.environment === 'production' ? 'Emitida' : 'Demo OK'}
            </span>
          ) : lastFailedInvoice ? (
            <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200/60 text-rose-700 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0">
              Reintentar
            </span>
          ) : null}
        </div>

        {/* CASO 1: SIN FACTURA ACTIVA -> BOTÓN DE PRE-EMISIÓN */}
        {!activeInvoice && !loadingDocs && (
          <div className="space-y-2.5">
            {lastFailedInvoice && (
              <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200/60 text-[11px] text-rose-800 leading-snug">
                <span className="font-bold block text-[10px] uppercase font-mono mb-0.5">
                  Último rechazo ABC Digital (Cód. {lastFailedInvoice.error_code || '203'}):
                </span>
                {(lastFailedInvoice.error_messages || [])[0] || 'Revisa los datos fiscales del comprador.'}
              </div>
            )}

            <button
              type="button"
              onClick={openEmitModal}
              className="w-full h-9.5 px-3.5 bg-neutral-950 hover:bg-black text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <ShieldCheck size={14} />
              <span>Emitir Factura Fiscal Digital</span>
            </button>
          </div>
        )}

        {/* CASO 2: FACTURA EMITIDA -> PDF, QR, WHATSAPP, NC Y ANULACIÓN */}
        {activeInvoice && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-neutral-50/80 border border-neutral-200/50 text-[10px] font-mono">
              <div>
                <span className="text-neutral-400 block uppercase">Doc. Fiscal</span>
                <span className="font-bold text-neutral-900">
                  {activeInvoice.numero_documento_dig || activeInvoice.numero_documento}
                </span>
              </div>
              <div className="text-right">
                <span className="text-neutral-400 block uppercase">Total Fiscal</span>
                <span className="font-bold text-neutral-900">
                  {formatVES(activeInvoice.total_ves)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`/api/admin/fiscal/pdf?id=${activeInvoice.id}&download=1`}
                download
                className="h-9 px-3 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <Download size={12} />
                <span>PDF Oficial</span>
              </a>

              {activeInvoice.url_documento ? (
                <a
                  href={activeInvoice.url_documento}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  <QrCode size={12} />
                  <span>Ver QR</span>
                </a>
              ) : (
                <div />
              )}
            </div>

            {order.customer_phone && (
              <a
                href={buildWhatsAppInvoiceUrl(activeInvoice)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-9 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/70 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <WhatsAppIcon size={13} className="fill-current shrink-0" />
                <span>Enviar Factura al Cliente por WhatsApp</span>
              </a>
            )}

            <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={openCreditNoteModal}
                className="text-[10px] font-semibold text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={11} />
                <span>Emitir Nota de Crédito (02)</span>
              </button>

           {ENABLE_DIRECT_VOID && (
                <button
                  type="button"
                  onClick={() => setVoidModalOpen(true)}
                  className="text-[10px] font-semibold text-rose-600 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Ban size={11} />
                  <span>Anular</span>
                </button>
              )}
           
            </div>
          </div>
        )}

        {/* NOTAS DE CRÉDITO VINCULADAS */}
        {creditNotes.length > 0 && (
          <div className="pt-2.5 border-t border-neutral-100 space-y-1.5">
            <p className="text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-400">
              Notas de Crédito Emitidas ({creditNotes.length})
            </p>
            {creditNotes.map((nc) => (
              <div
                key={nc.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-amber-50/60 border border-amber-200/60 text-[10px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-amber-900 block">
                    NC {nc.numero_control_dig}
                  </span>
                  <span className="font-mono text-amber-700">-{formatVES(nc.total_ves)}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`/api/admin/fiscal/pdf?id=${nc.id}&download=1`}
                    download
                    className="px-2 py-1 rounded bg-white border border-amber-200 text-amber-900 font-semibold hover:bg-amber-50"
                  >
                    PDF
                  </a>
                  {nc.url_documento && (
                    <a
                      href={nc.url_documento}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded bg-white border border-amber-200 text-amber-900 font-semibold hover:bg-amber-50"
                    >
                      QR
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: PRE-EMISIÓN Y CORRECCIÓN RÁPIDA DE DATOS DEL COMPRADOR   */}
      {/* ================================================================= */}
      <AnimatePresence>
        {emitModalOpen && (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !emitting && setEmitModalOpen(false)}
              className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 bg-white w-full max-w-lg rounded-2xl border border-neutral-200/80 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col max-h-[90dvh]"
            >
              <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-sm text-neutral-950 tracking-tight">
                    Previsualización Fiscal · Pedido #{order.order_number}
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Verifica los datos del comprador antes de timbrar ante ABC Digital.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !emitting && setEmitModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 flex items-center justify-center text-neutral-500 cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="p-6 space-y-5 overflow-y-auto no-scrollbar">
                {/* DATOS DEL COMPRADOR EDITABLES */}
                <div className="space-y-3.5">
                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-3">
                      <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                        Tipo
                      </label>
                      <select
                        value={buyerForm.idType}
                        onChange={(e) =>
                          setBuyerForm((prev) => ({
                            ...prev,
                            idType: e.target.value as AbcIdentificationType,
                          }))
                        }
                        className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                      >
                        {ID_TYPES.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-9">
                      <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                        Cédula o RIF *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        value={buyerForm.idNumber}
                        onChange={(e) =>
                          setBuyerForm((prev) => ({
                            ...prev,
                            idNumber: e.target.value.replace(/\D/g, '').slice(0, 12),
                          }))
                        }
                        placeholder="Ej: 12345678"
                        className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                      Nombre o Razón Social *
                    </label>
                    <input
                      type="text"
                      maxLength={255}
                      value={buyerForm.name}
                      onChange={(e) => setBuyerForm((prev) => ({ ...prev, name: e.target.value }))}
                      className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                      Dirección Fiscal *
                    </label>
                    <input
                      type="text"
                      maxLength={255}
                      value={buyerForm.address}
                      onChange={(e) =>
                        setBuyerForm((prev) => ({ ...prev, address: e.target.value }))
                      }
                      placeholder="Ej: Av. Bolívar, Valencia, Carabobo"
                      className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-medium text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                      Correo del Comprador (Opcional · Envío automático)
                    </label>
                    <input
                      type="email"
                      value={buyerForm.email}
                      onChange={(e) => setBuyerForm((prev) => ({ ...prev, email: e.target.value }))}
                      placeholder="cliente@correo.com"
                      className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-medium text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                    />
                  </div>
                </div>

                {/* RESUMEN MATEMÁTICO BCV */}
                <div className="p-4 rounded-xl bg-neutral-50/80 border border-neutral-200/70 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-200/60">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                      Desglose Fiscal Calculado
                    </span>
                    <button
                      type="button"
                      disabled={previewLoading}
                      onClick={() => fetchPreview(buyerForm)}
                      className="text-[10px] font-semibold text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={11} className={previewLoading ? 'animate-spin' : ''} />
                      <span>Recalcular</span>
                    </button>
                  </div>

                  {previewLoading ? (
                    <div className="py-6 flex items-center justify-center">
                      <Loader2 size={18} className="animate-spin text-neutral-400" />
                    </div>
                  ) : previewSummary ? (
                    <div className="space-y-1.5 font-mono text-[11px]">
                      <div className="flex justify-between text-neutral-500">
                        <span>Tasa BCV Aplicada:</span>
                        <span>Bs. {previewSummary.exchangeRate.toFixed(4)}</span>
                      </div>
                      <div className="flex justify-between text-neutral-600">
                        <span>Base Imponible:</span>
                        <span>{formatVES(previewSummary.taxableVes)}</span>
                      </div>
                      {previewSummary.exemptVes > 0 && (
                        <div className="flex justify-between text-neutral-600">
                          <span>Monto Exento:</span>
                          <span>{formatVES(previewSummary.exemptVes)}</span>
                        </div>
                      )}
                      {previewSummary.discountVes > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Descuento Global:</span>
                          <span>-{formatVES(previewSummary.discountVes)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-neutral-600">
                        <span>I.V.A.:</span>
                        <span>{formatVES(previewSummary.ivaVes)}</span>
                      </div>
                      {previewSummary.igtfVes > 0 && (
                        <div className="flex justify-between text-amber-700 font-semibold">
                          <span>IGTF (3% Divisas):</span>
                          <span>{formatVES(previewSummary.igtfVes)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-black text-neutral-950 pt-2 border-t border-neutral-200/70">
                        <span>TOTAL FISCAL:</span>
                        <span>{formatVES(previewSummary.totalVes)}</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-neutral-400">
                        <span>Equivalente USD:</span>
                        <span>{formatUSD(previewSummary.totalUsd)}</span>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* ALERTAS PRE-VUELO */}
                {previewErrors.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200/70 space-y-1">
                    {previewErrors.map((err, i) => (
                      <p key={i} className="text-[11px] text-rose-800 flex items-start gap-1.5">
                        <AlertTriangle size={12} className="shrink-0 mt-0.5 text-rose-600" />
                        <span>{err}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-neutral-50/70 border-t border-neutral-100 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  disabled={emitting}
                  onClick={() => setEmitModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={emitting || previewLoading}
                  onClick={handleEmitInvoice}
                  className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-semibold flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {emitting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={14} />
                  )}
                  <span>{emitting ? 'Timbrando...' : 'Timbrar Factura SENIAT'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 2: EMITIR NOTA DE CRÉDITO (02) TOTAL O PARCIAL              */}
      {/* ================================================================= */}
      <AnimatePresence>
        {ncModalOpen && activeInvoice && (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !emittingNc && setNcModalOpen(false)}
              className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 bg-white w-full max-w-md rounded-2xl border border-neutral-200/80 shadow-xl overflow-hidden flex flex-col max-h-[90dvh]"
            >
              <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-neutral-950">
                    Emitir Nota de Crédito (02)
                  </h3>
                  <p className="text-[11px] font-mono text-neutral-500 mt-0.5">
                    Factura afectada: {activeInvoice.numero_control_dig}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !emittingNc && setNcModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 flex items-center justify-center text-neutral-500 cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto no-scrollbar">
                <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setNcMode('full')}
                    className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${ncMode === 'full' ? 'bg-white text-neutral-950 shadow-2xs' : 'text-neutral-500'
                      }`}
                  >
                    Total (100%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNcMode('partial')}
                    className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${ncMode === 'partial' ? 'bg-white text-neutral-950 shadow-2xs' : 'text-neutral-500'
                      }`}
                  >
                    Devolución Parcial
                  </button>
                </div>

                {ncMode === 'partial' && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {((activeInvoice.items_snapshot || []) as Array<Record<string, any>>).map((it) => {
                      const lineNo = String(it.numero_linea)
                      const maxQty = Number(it.cantidad || 1)
                      const currentQty = ncSelectedQty[lineNo] ?? 0
                      return (
                        <div
                          key={lineNo}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200/60 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-neutral-900 truncate">
                              {it.descripcion}
                            </p>
                            <p className="text-[10px] font-mono text-neutral-400">
                              Facturado: {maxQty} · {it.precio_unitario}
                            </p>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={maxQty}
                            step={1}
                            value={currentQty}
                            onChange={(e) =>
                              setNcSelectedQty((prev) => ({
                                ...prev,
                                [lineNo]: Math.max(0, Math.min(maxQty, Number(e.target.value))),
                              }))
                            }
                            className="w-16 bg-white border border-neutral-200 rounded-md px-2 py-1 text-center font-mono font-bold text-xs outline-none focus:border-neutral-950"
                          />
                        </div>
                      )
                    })}
                  </div>
                )}

                <div>
                  <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1.5">
                    Motivo Fiscal Obligatorio *
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={ncReason}
                    onChange={(e) => setNcReason(e.target.value)}
                    placeholder="Ej: DEVOLUCION DE MERCANCIA"
                    className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2.5 text-xs font-medium text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                  />
                </div>
              </div>

              <div className="px-6 py-4 bg-neutral-50/70 border-t border-neutral-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={emittingNc}
                  onClick={() => setNcModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={emittingNc}
                  onClick={handleEmitCreditNote}
                  className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {emittingNc && <Loader2 size={13} className="animate-spin" />}
                  <span>Emitir Nota de Crédito</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 3: ANULACIÓN TÉCNICA (/anular)                              */}
      {/* ================================================================= */}
      <AnimatePresence>
        {voidModalOpen && activeInvoice && (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !voiding && setVoidModalOpen(false)}
              className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 bg-white w-full max-w-sm rounded-2xl border border-neutral-200/80 shadow-xl p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-950">
                    Anular Factura {activeInvoice.numero_control_dig}
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                    La anulación directa solo aplica si la imprenta lo permite para el día en curso. Si ya fue entregada al cliente, emite una <strong>Nota de Crédito (02)</strong>.
                  </p>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                  Motivo de Anulación (Máx. 50 caracteres) *
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs text-neutral-950 outline-none focus:bg-white focus:border-neutral-950"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => setVoidModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 cursor-pointer"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={voiding}
                  onClick={handleVoidInvoice}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {voiding && <Loader2 size={13} className="animate-spin" />}
                  <span>Anular</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
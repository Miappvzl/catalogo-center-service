'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  FileCheck2,
  Loader2,
  Download,
  Search,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  QrCode,
  FileText,
  SlidersHorizontal,
  ArrowUpRight,
  Check,
  X,
  ShieldCheck,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase-client'
import DigitalInvoicingSetupCard from '@/components/admin/DigitalInvoicingSetupCard'
import { PREZISO_BILLING, PREZISO_FISCAL_ADDON } from '@/lib/config/billing'
import { formatUSD, formatVES } from '@/utils/currency'
import { getOptimizedUrl } from '@/utils/cdn'
import type { FiscalDocumentRow } from '@/lib/fiscal/types'
import WhatsAppIcon from '@/components/icons/WhatsAppIcon'

type FiscalTab = 'documents' | 'settings'
type DocFilter = 'all' | '01' | '02' | 'issues'

function getCurrentMonthCaracas(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value || '2026'
  const m = parts.find((p) => p.type === 'month')?.value || '01'
  return `${y}-${m}`
}

/** Patrón QR editorial minimalista de alta precisión para la vista previa */
function EditorialQrGlyph() {
  return (
    <svg
      viewBox="0 0 42 42"
      className="w-14 h-14 text-neutral-900 shrink-0"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2 2h12v12H2V2zm3 3v6h6V5H5zm2 2h2v2H7V7zm21-5h12v12H28V2zm3 3v6h6V5h-6zm2 2h2v2h-2V7zM2 28h12v12H2V28zm3 3v6h6v-6H5zm2 2h2v2H7v-2z" />
      <rect x="17" y="3" width="3" height="3" />
      <rect x="22" y="3" width="3" height="3" />
      <rect x="17" y="9" width="3" height="5" />
      <rect x="22" y="11" width="3" height="3" />
      <rect x="3" y="17" width="4" height="3" />
      <rect x="10" y="17" width="5" height="3" />
      <rect x="18" y="17" width="6" height="3" />
      <rect x="27" y="17" width="4" height="3" />
      <rect x="34" y="17" width="6" height="3" />
      <rect x="6" y="22" width="3" height="3" />
      <rect x="13" y="22" width="4" height="3" />
      <rect x="20" y="22" width="3" height="6" />
      <rect x="26" y="22" width="5" height="3" />
      <rect x="35" y="22" width="4" height="5" />
      <rect x="17" y="30" width="5" height="3" />
      <rect x="25" y="28" width="4" height="4" />
      <rect x="32" y="30" width="3" height="4" />
      <rect x="37" y="30" width="3" height="3" />
      <rect x="18" y="36" width="3" height="4" />
      <rect x="24" y="35" width="6" height="4" />
      <rect x="33" y="36" width="7" height="4" />
    </svg>
  )
}

export default function FiscalCenterPage() {
  const supabase = getSupabase()
  const [loading, setLoading] = useState(true)
  const [store, setStore] = useState<any>(null)
  const [fiscalConfig, setFiscalConfig] = useState<any>(null)
  const [documents, setDocuments] = useState<FiscalDocumentRow[]>([])

  const [activeTab, setActiveTab] = useState<FiscalTab>('documents')
  const [docFilter, setDocFilter] = useState<DocFilter>('all')
  const [monthFilter, setMonthFilter] = useState<string>(getCurrentMonthCaracas())
  const [search, setSearch] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/fiscal/config', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok || !data.store) {
        setLoading(false)
        return
      }

      setStore(data.store)
      setFiscalConfig(data.config)

      if (data.config?.is_addon_operational) {
        const { data: docs } = await supabase
          .from('fiscal_documents')
          .select('*')
          .eq('store_id', data.store.id)
          .order('created_at', { ascending: false })
          .limit(300)

        setDocuments((docs as FiscalDocumentRow[]) || [])

        if (!data.config.has_credentials) {
          setActiveTab('settings')
        }
      }
    } catch {
      toast.error('No se pudo cargar la sección de Facturación Digital.')
    } finally {
      setLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredDocuments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return documents.filter((doc) => {
      if (monthFilter !== 'all') {
        const docMonth = (doc.created_at || '').slice(0, 7)
        if (docMonth !== monthFilter) return false
      }

      if (docFilter === 'all' && doc.status === 'failed') return false
      if (docFilter === '01' && (doc.document_type !== '01' || doc.status === 'failed')) return false
      if (docFilter === '02' && (doc.document_type !== '02' || doc.status === 'failed')) return false
      if (docFilter === 'issues' && doc.status !== 'failed' && doc.status !== 'voided') return false

      if (q) {
        const buyer = (doc.buyer_snapshot || {}) as Record<string, any>
        const haystack = [
          doc.numero_control_dig,
          doc.numero_documento_dig,
          doc.numero_documento,
          doc.transaccion_id,
          buyer.razon_social,
          buyer.numero_identificacion,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }

      return true
    })
  }, [documents, monthFilter, docFilter, search])

  const kpis = useMemo(() => {
    let invoicesCount = 0
    let creditNotesCount = 0
    let netTotalVes = 0
    let netTotalUsd = 0
    let netIvaVes = 0
    let netIgtfVes = 0
    let netExemptVes = 0

    for (const doc of filteredDocuments) {
      if (doc.status !== 'issued') continue
      const sign = doc.document_type === '02' ? -1 : 1
      if (doc.document_type === '01') invoicesCount++
      if (doc.document_type === '02') creditNotesCount++

      netTotalVes += sign * Number(doc.total_ves || 0)
      netTotalUsd += sign * Number(doc.total_usd || 0)
      netIvaVes += sign * Number(doc.iva_ves || 0)
      netIgtfVes += sign * Number(doc.igtf_ves || 0)
      netExemptVes += sign * Number(doc.exempt_ves || 0)
    }

    return {
      invoicesCount,
      creditNotesCount,
      netTotalVes,
      netTotalUsd,
      netIvaVes,
      netIgtfVes,
      netExemptVes,
    }
  }, [filteredDocuments])

  const handleExportCsv = () => {
    const officialDocs = filteredDocuments.filter(
      (doc) => doc.status === 'issued' || doc.status === 'voided'
    )
    if (officialDocs.length === 0) {
      toast.info('No hay documentos emitidos en este período para exportar.')
      return
    }

    const headers = [
      'Fecha Emision',
      'Hora',
      'Tipo Doc',
      'Estado',
      'Entorno',
      'Nro Control Digital',
      'Nro Documento',
      'RIF/CI Comprador',
      'Razon Social',
      'Moneda',
      'Tasa BCV',
      'Exento (Bs)',
      'Base Imponible (Bs)',
      'IVA (Bs)',
      'IGTF (Bs)',
      'Total (Bs)',
      'Total (USD)',
      'URL QR SENIAT',
    ]

    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`

    const rows = officialDocs.map((doc) => {
      const buyer = (doc.buyer_snapshot || {}) as Record<string, any>
      const buyerId = buyer.numero_identificacion
        ? `${buyer.tipo_identificacion || 'V'}-${buyer.numero_identificacion}`
        : ''
      const tipoLabel =
        doc.document_type === '01'
          ? 'Factura (01)'
          : doc.document_type === '02'
            ? 'Nota de Credito (02)'
            : doc.document_type

      return [
        doc.fecha_emision || '',
        doc.hora_emision || '',
        tipoLabel,
        doc.status,
        doc.environment,
        doc.numero_control_dig || '',
        doc.numero_documento_dig || doc.numero_documento || '',
        buyerId,
        buyer.razon_social || '',
        doc.currency,
        Number(doc.exchange_rate || 0).toFixed(4),
        Number(doc.exempt_ves || 0).toFixed(2),
        Number(doc.taxable_ves || 0).toFixed(2),
        Number(doc.iva_ves || 0).toFixed(2),
        Number(doc.igtf_ves || 0).toFixed(2),
        Number(doc.total_ves || 0).toFixed(2),
        Number(doc.total_usd || 0).toFixed(2),
        doc.url_documento || '',
      ]
        .map(escapeCell)
        .join(',')
    })

    const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Libro_Ventas_${store?.slug || 'preziso'}_${monthFilter}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    toast.success('Libro de Ventas descargado')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFC] flex items-center justify-center">
        <Loader2 className="animate-spin text-neutral-300" size={24} />
      </div>
    )
  }

  // =========================================================================
  // VISTA A: SHOWCASE EDITORIAL DE LUJO (AWWWARDS / LINEAR / APPLE)
  // =========================================================================
  if (!fiscalConfig?.is_addon_operational) {
    const isComingSoon = PREZISO_FISCAL_ADDON.isComingSoon
    const waMessage = isComingSoon
      ? PREZISO_FISCAL_ADDON.generateWaitlistMessage(
          store?.name || 'Mi Tienda',
          store?.slug || '',
          store?.id || '',
          store?.legal_id
        )
      : PREZISO_FISCAL_ADDON.generateActivationMessage(
          store?.name || 'Mi Tienda',
          store?.slug || '',
          store?.id || '',
          store?.legal_id
        )
    const waActionUrl = `https://wa.me/${PREZISO_BILLING.whatsappContact}?text=${encodeURIComponent(
      waMessage
    )}`

    const displayLegalName = store?.legal_name || store?.name || 'Tu Comercio'
    const hasRealRif = Boolean(store?.legal_id && String(store.legal_id).trim())
    const displayRif = hasRealRif ? store.legal_id : 'J-00000000-0'
    const displayAddress = store?.fiscal_address || 'Domicilio fiscal pendiente'

    return (
      <div className="min-h-screen bg-[#FAFAFC] pb-28 font-sans text-neutral-950 antialiased">
      

        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 pt-8 pb-12 md:pt-14 md:pb-16 space-y-16 md:space-y-20">
          {/* =============================================================== */}
          {/* HERO EDITORIAL: ESCANEO NATURAL EN Z (IZQUIERDA → ARTEFACTO)    */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* COLUMNA IZQUIERDA: JERARQUÍA LIGERA, SIN RUIDO, UN SOLO PRECIO */}
            <div className="lg:col-span-6 space-y-8">
              {/* Micro-estado exclusivo */}
              <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white border border-neutral-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${
                      isComingSoon ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isComingSoon ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                </span>
                <span className="text-[10px] font-mono font-medium uppercase tracking-[0.16em] text-neutral-600">
                  {isComingSoon
                    ? 'Acceso anticipado · Próximamente'
                    : 'Homologado SENIAT · Disponible ahora'}
                </span>
              </div>

              {/* Titular editorial ligero de alto contraste */}
              <div className="space-y-4">
                <h1 className="text-[36px] sm:text-[46px] lg:text-[50px] font-normal tracking-[-0.04em] leading-[1.05] text-neutral-950">
                  Facturación fiscal,
                  <span className="block text-neutral-400">sin máquina fiscal.</span>
                </h1>
                <p className="text-[15px] text-neutral-500 font-normal leading-relaxed max-w-md">
                  Emite facturas digitales y notas de crédito válidas ante el SENIAT directo desde tus pedidos y tu caja POS.
                </p>
              </div>

              {/* PRECIO ÚNICO LIMPIO (CERO FATIGA DE DOBLE PRECIO) */}
              <div className="pt-1 space-y-2">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-light font-mono tracking-[-0.04em] text-neutral-950 tabular-nums">
                    ${PREZISO_FISCAL_ADDON.priceUSD.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">
                    / mes · conexión Preziso
                  </span>
                </div>
                <p className="text-xs text-neutral-500 leading-relaxed max-w-md">
                  Incluye emisión ilimitada desde tu tienda, envío por WhatsApp y libro de ventas.{' '}
                  <span className="text-neutral-400">
                    Números de control en lotes sin vencimiento desde ${PREZISO_FISCAL_ADDON.abcPackPriceUSD} ({PREZISO_FISCAL_ADDON.abcPackDocsCount} docs) vía {PREZISO_FISCAL_ADDON.providerName}.
                  </span>
                </p>
              </div>

              {/* CTA MONUMENTAL ESTILO AWWWARDS / LINEAR */}
              <div className="space-y-3.5 pt-1">
                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  href={waActionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative w-full sm:w-auto sm:min-w-[330px] h-14 px-7 rounded-2xl bg-neutral-950 hover:bg-black text-white flex items-center justify-between gap-4 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-[0_12px_30px_-10px_rgba(0,0,0,0.28)]"
                >
                  {/* Filo superior de luz sutil (efecto cristal obsidiana) */}
                  <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />

                  <div className="flex items-center gap-3 min-w-0">
                    <WhatsAppIcon size={17} className="fill-current text-white/90 shrink-0" />
                    <div className="text-left min-w-0">
                      <span className="block text-[13px] font-medium tracking-tight text-white leading-none">
                        {isComingSoon
                          ? 'Solicitar acceso prioritario'
                          : 'Activar Facturación Digital'}
                      </span>
                      <span className="block text-[10px] font-mono text-neutral-400 mt-1 leading-none">
                        {isComingSoon
                          ? 'Cupos iniciales de lanzamiento · Sin compromiso'
                          : `Aprobación oficial en ${PREZISO_FISCAL_ADDON.estimatedActivationTime}`}
                      </span>
                    </div>
                  </div>

                  <span className="w-8 h-8 rounded-xl bg-white/10 group-hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors">
                    <ArrowUpRight
                      size={15}
                      strokeWidth={1.75}
                      className="text-white transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </span>
                </motion.a>

                <div className="flex items-center gap-4 flex-wrap text-[11px] text-neutral-400 pl-1">
                  <span>Sin impresora de $1.200</span>
                  <span className="w-1 h-1 rounded-full bg-neutral-300" />
                  <span>Sin papel térmico</span>
                  {!hasRealRif && (
                    <>
                      <span className="w-1 h-1 rounded-full bg-neutral-300" />
                      <Link
                        href="/admin/settings"
                        className="text-neutral-700 hover:text-neutral-950 font-medium underline underline-offset-4 transition-colors"
                      >
                        Registrar mi RIF
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA: ARTEFACTO EDITORIAL DE FACTURA CON LOGO PNG LIBRE */}
            <div className="lg:col-span-6">
              <div className="relative rounded-[28px] bg-neutral-100/80 border border-neutral-200/70 p-5 sm:p-8 overflow-hidden">
                {/* Textura arquitectónica ultra-sutil de puntos */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-[0.35]"
                  style={{
                    backgroundImage: 'radial-gradient(#a3a3a3 0.75px, transparent 0.75px)',
                    backgroundSize: '18px 18px',
                  }}
                />

                {/* Hoja secundaria apilada (profundidad minimalista sin sombras pesadas) */}
                <div className="pointer-events-none absolute inset-x-10 bottom-3 top-10 rounded-2xl bg-white/60 border border-neutral-200/60" />

                {/* HOJA PRINCIPAL DE LA FACTURA PERSONALIZADA */}
                <div className="relative bg-white rounded-2xl border border-neutral-200/80 shadow-[0_8px_30px_rgba(0,0,0,0.03)] p-6 sm:p-8 space-y-6">
                  {/* Cabecera con LOGO PNG SIN RECUADRO ni recorte */}
                  <div className="flex items-start justify-between gap-4 pb-5 border-b border-neutral-100">
                    <div className="space-y-2.5 min-w-0">
                      {store?.logo_url ? (
                        <img
                          src={getOptimizedUrl(store.logo_url)}
                          alt={displayLegalName}
                          className="h-9 sm:h-10 w-auto max-w-[165px] object-contain object-left select-none"
                        />
                      ) : (
                        <span className="text-base font-medium tracking-tight text-neutral-950 block">
                          {displayLegalName}
                        </span>
                      )}

                      <div className="space-y-0.5">
                        {store?.logo_url && (
                          <p className="text-xs font-medium text-neutral-900 truncate">
                            {displayLegalName}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-neutral-500">{displayRif}</p>
                        <p className="text-[10px] text-neutral-400 line-clamp-1 max-w-[230px]">
                          {displayAddress}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/60 text-[9px] font-mono font-semibold uppercase tracking-widest text-emerald-700">
                        <ShieldCheck size={10} />
                        SENIAT
                      </span>
                      <p className="text-[10px] font-mono text-neutral-400 pt-1">CONTROL DIGITAL</p>
                      <p className="text-xs font-mono font-semibold text-neutral-950 tabular-nums">
                        00-00000001
                      </p>
                    </div>
                  </div>

                  {/* Líneas de detalle limpias */}
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between text-[9px] font-mono uppercase tracking-[0.16em] text-neutral-400 pb-1">
                      <span>Detalle</span>
                      <span>Importe</span>
                    </div>
                    <div className="flex justify-between items-baseline gap-3">
                      <span className="text-neutral-800 font-normal truncate">
                        1 × Artículo de tu catálogo
                      </span>
                      <span className="font-mono text-neutral-900 shrink-0 tabular-nums">
                        Bs. 5.200,00
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline text-neutral-400 text-[11px]">
                      <span>I.V.A. (16%)</span>
                      <span className="font-mono tabular-nums">Bs. 832,00</span>
                    </div>
                  </div>

                  {/* Total y QR Editorial */}
                  <div className="pt-5 border-t border-neutral-100 flex items-end justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[9px] font-mono uppercase tracking-[0.16em] text-neutral-400 block">
                        Total factura
                      </span>
                      <p className="text-2xl font-light font-mono tracking-[-0.03em] text-neutral-950 tabular-nums leading-none">
                        Bs. 6.032,00
                      </p>
                      <p className="text-[10px] font-mono text-neutral-400 tabular-nums">
                        Ref. BCV · $116,00 USD
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <EditorialQrGlyph />
                      <span className="text-[8px] font-mono uppercase tracking-[0.18em] text-neutral-400">
                        Verificable QR
                      </span>
                    </div>
                  </div>
                </div>

                {/* Pie discreto dentro del pedestal */}
                <div className="relative mt-4 flex items-center justify-between text-[10px] font-mono text-neutral-500 px-1">
                  <span>Imprenta · {PREZISO_FISCAL_ADDON.providerName}</span>
                  <span>PDF + Correo automático</span>
                </div>
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* PROCESO EN 3 PASOS: ARQUITECTURA DE RIEL LIMPIO (SIN CAJAS)     */}
          {/* =============================================================== */}
          <section className="pt-12 border-t border-neutral-200/70 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400 block">
                  Activación simple
                </span>
                <h2 className="text-xl sm:text-2xl font-normal tracking-[-0.03em] text-neutral-950">
                  Operativo en {PREZISO_FISCAL_ADDON.estimatedActivationTime}.
                </h2>
              </div>
              <p className="text-xs text-neutral-400 max-w-xs">
                Solo necesitas tu RIF en PDF, razón social, dirección fiscal y datos de contacto.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-neutral-200/70 border-y border-neutral-200/70">
              {PREZISO_FISCAL_ADDON.activationSteps.map((item) => (
                <div key={item.step} className="py-6 md:py-7 md:px-7 first:md:pl-0 last:md:pr-0 space-y-2">
                  <span className="text-[10px] font-mono text-neutral-400 tracking-widest block">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-medium text-neutral-950 tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    )
  }

  // =========================================================================
  // VISTA B: CENTRO OPERATIVO FISCAL (ADD-ON ACTIVO + SALDO DE CONTROL)
  // =========================================================================
  const controlTotal = Number(fiscalConfig?.control_numbers_total || 0)
  const controlUsed = Number(fiscalConfig?.control_numbers_used || 0)
  const controlRemaining = Math.max(0, controlTotal - controlUsed)
  const controlPct = controlTotal > 0 ? Math.min(100, Math.round((controlRemaining / controlTotal) * 100)) : 0
  const isLowControlBalance = controlTotal > 0 && controlRemaining <= 20

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-28 font-sans text-neutral-950 antialiased">
   
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        {/* CABECERA Y PESTAÑAS */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-medium tracking-[-0.03em] text-neutral-950">
                Facturación Digital
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-medium uppercase tracking-widest border ${
                  fiscalConfig.environment === 'production'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                    : 'bg-amber-50 text-amber-700 border-amber-200/60'
                }`}
              >
                {fiscalConfig.environment === 'production' ? 'Producción' : 'Modo Pruebas'}
              </span>
              {fiscalConfig.is_enabled && fiscalConfig.has_credentials ? (
                <span className="px-2 py-0.5 rounded-full bg-neutral-950 text-white text-[9px] font-mono font-medium uppercase tracking-widest">
                  Conectado
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/60 text-[9px] font-mono font-medium uppercase tracking-widest">
                  Falta conectar
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500">
              Tus facturas emitidas, saldo de números de control y libro de ventas.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-neutral-100/80 border border-neutral-200/70 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'documents'
                  ? 'bg-white text-neutral-950 shadow-2xs border border-neutral-200/60'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              <FileText size={13} />
              <span>Documentos y libro</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-white text-neutral-950 shadow-2xs border border-neutral-200/60'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>Conexión y ajustes</span>
            </button>
          </div>
        </div>

        {activeTab === 'settings' ? (
          <DigitalInvoicingSetupCard store={store} embeddedInFiscalPage />
        ) : (
          <div className="space-y-6">
            {/* MEDIDOR DE SALDO DE NÚMEROS DE CONTROL */}
            {controlTotal > 0 && (
              <div className="bg-white rounded-2xl border border-neutral-200/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-400 block">
                    Números de control disponibles
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-light font-mono tracking-tight tabular-nums ${
                        isLowControlBalance ? 'text-amber-700' : 'text-neutral-950'
                      }`}
                    >
                      {controlRemaining}
                    </span>
                    <span className="text-xs font-mono text-neutral-400">
                      de {controlTotal} ({controlUsed} usados)
                    </span>
                  </div>
                </div>

                <div className="w-full sm:w-64 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isLowControlBalance ? 'bg-amber-500' : 'bg-neutral-950'
                      }`}
                      style={{ width: `${controlPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                    <span>{controlPct}% disponible</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="text-neutral-700 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                    >
                      Ajustar lote
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* KPI CARDS RESPONSIVAS (CERO TRUNCAMIENTO A 375px) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/60 space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                  Documentos del mes
                </span>
                <p className="text-lg sm:text-2xl font-medium font-mono tabular-nums text-neutral-950">
                  {kpis.invoicesCount}
                  <span className="text-[11px] font-normal text-neutral-400 ml-1.5">
                    FAC · {kpis.creditNotesCount} NC
                  </span>
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/60 space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                  Total facturado
                </span>
                <p className="text-base sm:text-xl font-medium font-mono tabular-nums tracking-tight text-neutral-950">
                  {formatVES(kpis.netTotalVes)}
                </p>
                <p className="text-[10px] font-mono text-neutral-400">
                  Ref: {formatUSD(kpis.netTotalUsd)}
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/60 space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                  IVA facturado
                </span>
                <p className="text-base sm:text-xl font-medium font-mono tabular-nums tracking-tight text-neutral-950">
                  {formatVES(kpis.netIvaVes)}
                </p>
                <p className="text-[10px] font-mono text-neutral-400">
                  Exento: {formatVES(kpis.netExemptVes)}
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/60 space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                  IGTF (3% divisas)
                </span>
                <p className="text-base sm:text-xl font-medium font-mono tabular-nums tracking-tight text-neutral-950">
                  {formatVES(kpis.netIgtfVes)}
                </p>
                <p className="text-[10px] font-mono text-neutral-400">Sobre pagos en USD</p>
              </div>
            </div>

            {/* BARRA DE FILTROS + EXPORTAR LIBRO CSV */}
            <div className="flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex bg-neutral-100/80 p-1 rounded-lg border border-neutral-200/60 overflow-x-auto no-scrollbar max-w-full">
                  {[
                    { id: 'all', label: 'Todos' },
                    { id: '01', label: 'Facturas' },
                    { id: '02', label: 'Notas de crédito' },
                    { id: 'issues', label: 'Anulados / Error' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDocFilter(tab.id as DocFilter)}
                      className={`px-3 py-1.5 rounded-md text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                        docFilter === tab.id
                          ? 'bg-white text-neutral-950 shadow-2xs'
                          : 'text-neutral-500 hover:text-neutral-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <input
                  type="month"
                  value={monthFilter === 'all' ? '' : monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value || 'all')}
                  className="bg-white border border-neutral-200/80 rounded-lg px-3 py-1.5 text-xs font-mono font-medium text-neutral-800 outline-none focus:border-neutral-950"
                />
                {monthFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setMonthFilter('all')}
                    className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950 underline cursor-pointer"
                  >
                    Ver todos
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 lg:w-64">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por control, RIF o cliente..."
                    className="w-full bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-9 pr-8 py-2 text-xs text-neutral-900 outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 transition-all active:scale-95 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Libro CSV</span>
                </button>
              </div>
            </div>

            {/* LISTADO DE DOCUMENTOS FISCALES */}
            {filteredDocuments.length === 0 ? (
              <div className="bg-white rounded-xl border border-neutral-200/60 py-16 px-4 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-neutral-50 border border-neutral-200/60 flex items-center justify-center mx-auto text-neutral-400">
                  <FileCheck2 size={18} />
                </div>
                <p className="text-xs font-medium text-neutral-800">
                  No hay documentos fiscales en este período.
                </p>
                <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                  Emite tu primera factura fiscal directamente desde{' '}
                  <Link href="/admin/orders" className="text-neutral-950 font-medium underline">
                    Pedidos
                  </Link>{' '}
                  o desde tu caja{' '}
                  <Link href="/admin/pos" className="text-neutral-950 font-medium underline">
                    POS
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <>
                {/* VISTA MÓVIL 375px */}
                <div className="md:hidden space-y-2.5">
                  {filteredDocuments.map((doc) => {
                    const buyer = (doc.buyer_snapshot || {}) as Record<string, any>
                    const isCreditNote = doc.document_type === '02'
                    return (
                      <div
                        key={doc.id}
                        className="bg-white rounded-xl border border-neutral-200/60 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase ${
                                  isCreditNote
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                                    : 'bg-neutral-100 text-neutral-800 border border-neutral-200/60'
                                }`}
                              >
                                {isCreditNote ? 'NC 02' : 'FAC 01'}
                              </span>
                              <span className="font-mono font-medium text-xs text-neutral-950">
                                {doc.numero_control_dig || 'Sin control'}
                              </span>
                            </div>
                            <p className="text-[10px] font-mono text-neutral-400 mt-1">
                              {doc.fecha_emision || '—'} · {doc.hora_emision || ''}
                            </p>
                          </div>

                          <div className="text-right shrink-0 font-mono">
                            <p
                              className={`text-xs font-medium ${
                                isCreditNote ? 'text-amber-700' : 'text-neutral-950'
                              }`}
                            >
                              {isCreditNote ? '-' : ''}
                              {formatVES(doc.total_ves)}
                            </p>
                            <p className="text-[10px] text-neutral-400">
                              {formatUSD(doc.total_usd)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-neutral-900 truncate">
                              {buyer.razon_social || 'Consumidor Final'}
                            </p>
                            <p className="text-[10px] font-mono text-neutral-400">
                              {buyer.tipo_identificacion || 'V'}-{buyer.numero_identificacion || '—'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {doc.status === 'issued' && doc.numero_control_dig && (
                              <a
                                href={`/api/admin/fiscal/pdf?id=${doc.id}&download=1`}
                                download
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-950 text-white text-[10px] font-medium inline-flex items-center gap-1"
                              >
                                <Download size={11} />
                                <span>PDF</span>
                              </a>
                            )}
                            {doc.url_documento && (
                              <a
                                href={doc.url_documento}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-700 text-[10px] font-medium inline-flex items-center gap-1"
                              >
                                <QrCode size={11} />
                                <span>QR</span>
                              </a>
                            )}
                            {doc.order_id && (
                              <Link
                                href={`/admin/orders?drawer=${doc.order_id}`}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-700 text-[10px] font-medium inline-flex items-center gap-1"
                                title="Ver pedido"
                              >
                                <ExternalLink size={11} />
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* VISTA DESKTOP */}
                <div className="hidden md:block bg-white rounded-xl border border-neutral-200/60 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50/70 border-b border-neutral-200/60 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                        <tr>
                          <th className="px-5 py-3">Documento / Control</th>
                          <th className="px-5 py-3">Fecha</th>
                          <th className="px-5 py-3">Cliente</th>
                          <th className="px-5 py-3">Estado</th>
                          <th className="px-5 py-3 text-right">Total Fiscal</th>
                          <th className="px-5 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredDocuments.map((doc) => {
                          const buyer = (doc.buyer_snapshot || {}) as Record<string, any>
                          const isCreditNote = doc.document_type === '02'
                          return (
                            <tr key={doc.id} className="hover:bg-neutral-50/50 transition-colors">
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase ${
                                      isCreditNote
                                        ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                                        : 'bg-neutral-100 text-neutral-800 border border-neutral-200/60'
                                    }`}
                                  >
                                    {isCreditNote ? 'NC 02' : 'FAC 01'}
                                  </span>
                                  <span className="font-mono font-medium text-neutral-950">
                                    {doc.numero_control_dig || 'Sin control'}
                                  </span>
                                </div>
                                <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                                  Doc: {doc.numero_documento_dig || doc.numero_documento || '—'} ·{' '}
                                  {doc.environment === 'production' ? 'PROD' : 'DEMO'}
                                </p>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap font-mono text-[11px] text-neutral-500">
                                <div>{doc.fecha_emision || '—'}</div>
                                <div className="text-[10px] text-neutral-400">
                                  {doc.hora_emision || ''}
                                </div>
                              </td>

                              <td className="px-5 py-3.5 min-w-[180px]">
                                <p className="font-medium text-neutral-900 truncate max-w-[220px]">
                                  {buyer.razon_social || 'Consumidor Final'}
                                </p>
                                <p className="text-[10px] font-mono text-neutral-400">
                                  {buyer.tipo_identificacion || 'V'}-
                                  {buyer.numero_identificacion || '—'}
                                </p>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap">
                                {doc.status === 'issued' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[10px] font-medium">
                                    <CheckCircle2 size={11} /> Emitida
                                  </span>
                                ) : doc.status === 'voided' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200 text-[10px] font-medium">
                                    <XCircle size={11} /> Anulada
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/60 text-[10px] font-medium"
                                    title={(doc.error_messages || []).join(' | ')}
                                  >
                                    <AlertTriangle size={11} /> Error
                                  </span>
                                )}
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap text-right font-mono">
                                <p
                                  className={`font-medium ${
                                    isCreditNote ? 'text-amber-700' : 'text-neutral-950'
                                  }`}
                                >
                                  {isCreditNote ? '-' : ''}
                                  {formatVES(doc.total_ves)}
                                </p>
                                <p className="text-[10px] text-neutral-400">
                                  {formatUSD(doc.total_usd)}
                                  {Number(doc.igtf_ves || 0) > 0 ? ' · +IGTF' : ''}
                                </p>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {doc.status === 'issued' && doc.numero_control_dig && (
                                    <a
                                      href={`/api/admin/fiscal/pdf?id=${doc.id}&download=1`}
                                      download
                                      className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-medium inline-flex items-center gap-1"
                                    >
                                      <Download size={11} />
                                      <span>PDF</span>
                                    </a>
                                  )}
                                  {doc.url_documento && (
                                    <a
                                      href={doc.url_documento}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/70 text-[10px] font-medium text-neutral-700 inline-flex items-center gap-1"
                                    >
                                      <QrCode size={11} />
                                      <span>QR</span>
                                    </a>
                                  )}
                                  {doc.order_id && (
                                    <Link
                                      href={`/admin/orders?drawer=${doc.order_id}`}
                                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/70 text-[10px] font-medium text-neutral-700 inline-flex items-center gap-1"
                                    >
                                      <span>Pedido</span>
                                      <ExternalLink size={10} />
                                    </Link>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
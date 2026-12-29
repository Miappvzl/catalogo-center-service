'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  FileCheck2,
  ShieldCheck,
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
  Receipt,
  Check,
  X,
  Clock,
  Sparkles,
} from 'lucide-react'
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
  // VISTA A: SHOWCASE EDITORIAL (PRÓXIMAMENTE / ACTIVACIÓN DEL ADD-ON)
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

    const displayLegalName = store?.legal_name || store?.name || 'TU COMERCIO C.A.'
    const hasRealRif = Boolean(store?.legal_id && String(store.legal_id).trim())
    const displayRif = hasRealRif ? store.legal_id : 'J-00000000-0'
    const displayAddress =
      store?.fiscal_address || 'Registra tu dirección fiscal en Ajustes → Finanzas'

    return (
      <div className="min-h-screen bg-[#FAFAFC] pb-28 font-sans text-neutral-950 antialiased">


        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 md:py-12 space-y-8 md:space-y-10">
          {/* AVISO EDITORIAL DE PRÓXIMO LANZAMIENTO (SOLO CUANDO isComingSoon === true) */}
          {isComingSoon && (
            <div className="rounded-2xl bg-white border border-neutral-200/70 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                  <Clock size={15} />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-950 tracking-tight">
                    Próximamente disponible en Preziso
                  </p>
                  <p className="text-[11px] text-neutral-500 leading-relaxed mt-0.5">
                    Estamos en la recta final de certificación oficial. Ya puedes ver cómo lucirá tu factura y reservar acceso prioritario.
                  </p>
                </div>
              </div>
              <a
                href={waActionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all active:scale-95"
              >
                <Sparkles size={12} />
                <span>Anotarme primero</span>
              </a>
            </div>
          )}

          {/* GRID PRINCIPAL: LECTURA NATURAL A LA IZQUIERDA · PRUEBA VISUAL A LA DERECHA */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* COLUMNA IZQUIERDA: HISTORIA CLARA, PRECIOS TRANSPARENTES Y PASOS */}
            <div className="lg:col-span-7 space-y-7">
              {/* 1. TITULAR HUMANO Y DIRECTO */}
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-neutral-200/80 text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-600">
                  <ShieldCheck size={12} className="text-emerald-600" />
                  Respaldado ante el SENIAT · {PREZISO_FISCAL_ADDON.providerName}
                </span>

                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-neutral-950 leading-[1.12]">
                  Factura ante el SENIAT sin comprar impresora fiscal.
                </h1>

                <p className="text-sm text-neutral-500 leading-relaxed max-w-xl">
                  Emite facturas fiscales digitales y notas de crédito válidas directamente desde tus pedidos web y tu caja POS. Sin hardware costoso, sin papel térmico y con respaldo automático en la nube.
                </p>
              </div>

              {/* 2. TRANSPARENCIA TOTAL DE INVERSIÓN (2 COMPONENTES CLAROS) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-400">
                    Inversión clara y sin sorpresas
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    En vez de una máquina fiscal de{' '}
                    <span className="line-through font-mono text-neutral-500">$800 – $1.500</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Tarjeta 1: Add-on Preziso */}
                  <div className="p-5 rounded-2xl bg-neutral-950 text-white border border-neutral-900 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                          1. Conexión en Preziso
                        </span>
                        {isComingSoon && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-neutral-300">
                            Referencial
                          </span>
                        )}
                      </div>
                      <p className="text-2xl font-black font-mono tabular-nums text-white leading-none pt-0.5">
                        ${PREZISO_FISCAL_ADDON.priceUSD.toFixed(2)}
                        <span className="text-xs font-sans font-normal text-neutral-400">/mes</span>
                      </p>
                    </div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Conecta tus pedidos web y tu POS para facturar en 1 clic, enviar por WhatsApp y exportar tu libro de ventas.
                    </p>
                  </div>

                  {/* Tarjeta 2: Lotes de Números de Control ABC Digital */}
                  <div className="p-5 rounded-2xl bg-white border border-neutral-200/70 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                          2. Números de Control
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-[9px] font-mono font-semibold text-emerald-700">
                          No vencen
                        </span>
                      </div>
                      <p className="text-2xl font-black font-mono tabular-nums text-neutral-950 leading-none pt-0.5">
                        ${PREZISO_FISCAL_ADDON.abcPackPriceUSD.toFixed(2)}
                        <span className="text-xs font-sans font-normal text-neutral-400">
                          {' '}
                          / {PREZISO_FISCAL_ADDON.abcPackDocsCount} docs
                        </span>
                      </p>
                    </div>
                    <p className="text-xs text-neutral-500 leading-relaxed">
                      Pago único directo con ABC Digital (${PREZISO_FISCAL_ADDON.abcDocUnitPriceUSD.toFixed(2)} c/u) hasta agotar tu lote. Integración y correo gratis.
                    </p>
                  </div>
                </div>
              </div>

              {/* 3. ACCIÓN PRINCIPAL (CTA LIMPIO) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <a
                  href={waActionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3.5 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                >
                  <WhatsAppIcon size={15} className="fill-current shrink-0" />
                  <span>
                    {isComingSoon
                      ? 'Reservar acceso prioritario por WhatsApp'
                      : 'Activar Facturación Digital por WhatsApp'}
                  </span>
                  <ArrowUpRight size={14} className="shrink-0" />
                </a>

                <Link
                  href="/admin/settings"
                  className="px-5 py-3.5 bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                >
                  <span>{hasRealRif ? 'Revisar mis datos fiscales' : 'Registrar mi RIF primero'}</span>
                </Link>
              </div>

              {/* 4. CÓMO FUNCIONA LA ACTIVACIÓN (3 PASOS REALES) */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-neutral-200/60 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-xs font-bold text-neutral-950 tracking-tight">
                    ¿Cómo se activa en tu negocio?
                  </h2>
                  <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest">
                    Aprox. {PREZISO_FISCAL_ADDON.estimatedActivationTime}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {PREZISO_FISCAL_ADDON.activationSteps.map((item) => (
                    <div
                      key={item.step}
                      className="p-3.5 rounded-xl bg-neutral-50/70 border border-neutral-200/50 space-y-1.5"
                    >
                      <span className="text-[10px] font-mono font-bold text-neutral-400 block">
                        PASO {item.step}
                      </span>
                      <p className="text-xs font-bold text-neutral-950 leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. REQUISITOS CLAROS EN LENGUAJE SIMPLE */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-neutral-200/60 space-y-3.5">
                <p className="text-xs font-bold text-neutral-950 tracking-tight">
                  ¿Qué necesitas tener a mano para empezar?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PREZISO_FISCAL_ADDON.abcOnboardingRequirements.map((req, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 text-xs text-neutral-600 leading-snug"
                    >
                      <span className="w-4 h-4 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={10} strokeWidth={3} />
                      </span>
                      <span>{req}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA: VISTA PREVIA PERSONALIZADA DE LA FACTURA (STICKY EN DESKTOP) */}
            <div className="lg:col-span-5 lg:sticky lg:top-8 space-y-3">
              <div className="bg-white rounded-2xl border border-neutral-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.02)] overflow-hidden">
                <div className="px-5 py-3.5 bg-neutral-50/80 border-b border-neutral-200/60 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                    Así se verá tu factura digital
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[9px] font-mono font-bold uppercase">
                    Válida SENIAT
                  </span>
                </div>

                <div className="p-5 sm:p-6 space-y-5 text-xs">
                  {/* Identidad real de la tienda */}
                  <div className="flex items-start gap-3 pb-4 border-b border-neutral-100">
                    <div className="w-11 h-11 rounded-xl bg-neutral-50 border border-neutral-200/70 overflow-hidden flex items-center justify-center shrink-0">
                      {store?.logo_url ? (
                        <Image
                          src={getOptimizedUrl(store.logo_url)}
                          alt={displayLegalName}
                          width={44}
                          height={44}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Receipt size={18} className="text-neutral-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black text-sm text-neutral-950 truncate">
                        {displayLegalName}
                      </p>
                      <p className="text-[11px] font-mono font-semibold text-neutral-600 mt-0.5">
                        RIF: {displayRif}
                      </p>
                      <p className="text-[10px] text-neutral-400 line-clamp-2 mt-0.5 leading-snug">
                        {displayAddress}
                      </p>
                    </div>
                  </div>

                  {/* Números Oficiales */}
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-neutral-50/80 border border-neutral-200/50 font-mono">
                    <div>
                      <span className="text-[9px] uppercase tracking-widest text-neutral-400 block">
                        N° Factura
                      </span>
                      <span className="text-xs font-bold text-neutral-950">00000001</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase tracking-widest text-neutral-400 block">
                        N° de Control
                      </span>
                      <span className="text-xs font-bold text-emerald-700">00-00000001</span>
                    </div>
                  </div>

                  {/* Detalle limpio */}
                  <div className="space-y-2.5 pb-4 border-b border-neutral-100">
                    <div className="flex justify-between text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                      <span>Concepto</span>
                      <span>Monto</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-neutral-800 font-medium truncate">
                        1x Producto de tu catálogo
                      </span>
                      <span className="font-mono font-semibold text-neutral-900 shrink-0">
                        Bs. 5.200,00
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-neutral-500">
                      <span>Base imponible (16%)</span>
                      <span className="font-mono">Bs. 5.200,00</span>
                    </div>
                    <div className="flex justify-between items-center text-neutral-500">
                      <span>I.V.A. (16%)</span>
                      <span className="font-mono">Bs. 832,00</span>
                    </div>
                  </div>

                  {/* Total y QR */}
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                        Total a pagar
                      </span>
                      <p className="text-xl font-black font-mono text-neutral-950 leading-tight mt-0.5 tabular-nums">
                        Bs. 6.032,00
                      </p>
                      <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                        Equivalente BCV: $116,00
                      </p>
                    </div>

                    <div className="w-16 h-16 rounded-xl bg-neutral-950 text-white flex flex-col items-center justify-center shrink-0">
                      <QrCode size={28} strokeWidth={1.75} />
                      <span className="text-[7px] font-mono uppercase tracking-widest mt-0.5 opacity-80">
                        QR Oficial
                      </span>
                    </div>
                  </div>

                  <p className="pt-3 border-t border-neutral-100 text-[10px] text-neutral-400 text-center leading-relaxed">
                    Imprenta Digital Autorizada: {PREZISO_FISCAL_ADDON.providerName} · Respaldo automático en PDF y correo.
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-neutral-400 text-center px-2 leading-relaxed">
                Tus clientes recibirán su factura oficial en PDF por correo, por WhatsApp y en su perfil de compras.
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // =========================================================================
  // VISTA B: CENTRO OPERATIVO FISCAL (ADD-ON ACTIVO EN LA TIENDA)
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-28 font-sans text-neutral-950 antialiased">


      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        {/* CABECERA Y PESTAÑAS */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
        
              <h1 className="text-lg font-bold tracking-tight text-neutral-950">
                Centro de Facturación
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest border ${fiscalConfig.environment === 'production'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                    : 'bg-amber-50 text-amber-700 border-amber-200/60'
                  }`}
              >
                {fiscalConfig.environment === 'production' ? 'Producción' : 'Modo Pruebas'}
              </span>
              {fiscalConfig.is_enabled && fiscalConfig.has_credentials ? (
                <span className="px-2 py-0.5 rounded-full bg-neutral-950 text-white text-[9px] font-mono font-bold uppercase tracking-widest">
                  Conectado
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/60 text-[9px] font-mono font-bold uppercase tracking-widest">
                  Falta conectar
                </span>
              )}
         
            <p className="text-xs text-neutral-500">
              Consulta tus facturas emitidas, notas de crédito y descarga tu libro de ventas para tu contador.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-neutral-100/80 border border-neutral-200/70 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${activeTab === 'documents'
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
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${activeTab === 'settings'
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
            {/* KPI CARDS RESPONSIVAS (CERO TRUNCAMIENTO A 375px) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/60 space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                  Documentos del mes
                </span>
                <p className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-neutral-950">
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
                <p className="text-base sm:text-xl font-bold font-mono tabular-nums tracking-tight text-neutral-950">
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
                <p className="text-base sm:text-xl font-bold font-mono tabular-nums tracking-tight text-neutral-950">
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
                <p className="text-base sm:text-xl font-bold font-mono tabular-nums tracking-tight text-neutral-950">
                  {formatVES(kpis.netIgtfVes)}
                </p>
                <p className="text-[10px] font-mono text-neutral-400">
                  Sobre pagos en USD
                </p>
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
                      className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${docFilter === tab.id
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
                  className="bg-white border border-neutral-200/80 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-neutral-800 outline-none focus:border-neutral-950"
                />
                {monthFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setMonthFilter('all')}
                    className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-950 underline cursor-pointer"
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
                  className="px-3.5 py-2 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all active:scale-95 cursor-pointer"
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
                <p className="text-xs font-semibold text-neutral-800">
                  No hay documentos fiscales en este período.
                </p>
                <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                  Emite tu primera factura fiscal directamente desde cualquier pedido en{' '}
                  <Link href="/admin/orders" className="text-neutral-950 font-semibold underline">
                    Pedidos
                  </Link>{' '}
                  o desde tu caja{' '}
                  <Link href="/admin/pos" className="text-neutral-950 font-semibold underline">
                    POS
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <>
                {/* VISTA MÓVIL 375px (TARJETAS LIMPIAS SIN SCROLL HORIZONTAL) */}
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
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${isCreditNote
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                                    : 'bg-neutral-100 text-neutral-800 border border-neutral-200/60'
                                  }`}
                              >
                                {isCreditNote ? 'NC 02' : 'FAC 01'}
                              </span>
                              <span className="font-mono font-bold text-xs text-neutral-950">
                                {doc.numero_control_dig || 'Sin control'}
                              </span>
                            </div>
                            <p className="text-[10px] font-mono text-neutral-400 mt-1">
                              {doc.fecha_emision || '—'} · {doc.hora_emision || ''}
                            </p>
                          </div>

                          <div className="text-right shrink-0 font-mono">
                            <p
                              className={`text-xs font-bold ${isCreditNote ? 'text-amber-700' : 'text-neutral-950'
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
                            <p className="text-xs font-semibold text-neutral-900 truncate">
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
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-950 text-white text-[10px] font-semibold inline-flex items-center gap-1"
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
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-700 text-[10px] font-semibold inline-flex items-center gap-1"
                              >
                                <QrCode size={11} />
                                <span>QR</span>
                              </a>
                            )}
                            {doc.order_id && (
                              <Link
                                href={`/admin/orders?drawer=${doc.order_id}`}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-700 text-[10px] font-semibold inline-flex items-center gap-1"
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
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${isCreditNote
                                        ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                                        : 'bg-neutral-100 text-neutral-800 border border-neutral-200/60'
                                      }`}
                                  >
                                    {isCreditNote ? 'NC 02' : 'FAC 01'}
                                  </span>
                                  <span className="font-mono font-bold text-neutral-950">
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
                                <p className="font-semibold text-neutral-900 truncate max-w-[220px]">
                                  {buyer.razon_social || 'Consumidor Final'}
                                </p>
                                <p className="text-[10px] font-mono text-neutral-400">
                                  {buyer.tipo_identificacion || 'V'}-
                                  {buyer.numero_identificacion || '—'}
                                </p>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap">
                                {doc.status === 'issued' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[10px] font-semibold">
                                    <CheckCircle2 size={11} /> Emitida
                                  </span>
                                ) : doc.status === 'voided' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200 text-[10px] font-semibold">
                                    <XCircle size={11} /> Anulada
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/60 text-[10px] font-semibold"
                                    title={(doc.error_messages || []).join(' | ')}
                                  >
                                    <AlertTriangle size={11} /> Error
                                  </span>
                                )}
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap text-right font-mono">
                                <p
                                  className={`font-bold ${isCreditNote ? 'text-amber-700' : 'text-neutral-950'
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
                                      className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-semibold inline-flex items-center gap-1"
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
                                      className="px-2.5 py-1.5 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/70 text-[10px] font-semibold text-neutral-700 inline-flex items-center gap-1"
                                    >
                                      <QrCode size={11} />
                                      <span>QR</span>
                                    </a>
                                  )}
                                  {doc.order_id && (
                                    <Link
                                      href={`/admin/orders?drawer=${doc.order_id}`}
                                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/70 text-[10px] font-semibold text-neutral-700 inline-flex items-center gap-1"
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
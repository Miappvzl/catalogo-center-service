'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Copy,
  Check,
  ArrowUpRight,
  Loader2,
  Share2,
  ArrowRight,
  RotateCcw
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { getSupabase } from '@/lib/supabase-client'
import AdminHeader from '@/components/admin/AdminHeader'
import { NumberInput } from '@/components/NumberInput'
import WholesaleBulkMatrix, {
  type WholesaleMatrixProduct
} from '@/components/admin/WholesaleBulkMatrix'
import { saveWholesaleConfigAction } from '@/app/admin/actions'
import {
  normalizeCatalogVisibility,
  normalizeWholesaleConfig,
  toPositiveNumberOrNull,
  type NormalizedWholesaleConfig
} from '@/utils/wholesale'
import { toast } from 'sonner'

type WorkspaceTab = 'pricing' | 'rules'

const MinimalSwitch = ({
  active,
  disabled = false,
}: {
  active: boolean
  disabled?: boolean
}) => (
  <div
    className={`w-10 h-5.5 rounded-full flex items-center px-0.5 shrink-0 transition-colors duration-200 ${
      disabled ? 'opacity-50' : 'cursor-pointer'
    } ${
      active
        ? 'bg-neutral-950 justify-end'
        : 'bg-neutral-200/90 justify-start'
    }`}
  >
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 550, damping: 32 }}
      className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
    />
  </div>
)

export default function WholesaleAdminPage() {
  const supabase = getSupabase()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [savingConfig, setSavingConfig] = useState(false)
  const [togglingPortal, setTogglingPortal] = useState(false)
  const [store, setStore] = useState<any>(null)
  const [products, setProducts] = useState<WholesaleMatrixProduct[]>([])
  const [config, setConfig] = useState<NormalizedWholesaleConfig>(() =>
    normalizeWholesaleConfig(null)
  )
  const [savedSnapshot, setSavedSnapshot] = useState<NormalizedWholesaleConfig>(() =>
    normalizeWholesaleConfig(null)
  )
  const [configDirty, setConfigDirty] = useState(false)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('pricing')
  const [copiedLink, setCopiedLink] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        const { data: storeData } = await supabase
          .from('stores')
          .select('*')
          .eq('user_id', user.id)
          .single()

        if (!storeData) {
          router.push('/admin')
          return
        }

        if (storeData.store_type === 'restaurant') {
          router.replace('/admin')
          return
        }

        setStore(storeData)
        const norm = normalizeWholesaleConfig(storeData.wholesale_config, storeData.store_type)
        setConfig(norm)
        setSavedSnapshot(norm)

        const { data: prodData } = await supabase
          .from('products')
          .select(
            'id, name, category, image_url, usd_cash_price, cost_usd, wholesale_active, wholesale_min_qty, wholesale_discount_pct, wholesale_price_usd, catalog_visibility'
          )
          .eq('user_id', user.id)
          .eq('status', 'active')
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: false })

        const normalizedProducts: WholesaleMatrixProduct[] = (prodData || []).map((p: any) => ({
          id: Number(p.id),
          name: p.name,
          category: p.category || '',
          image_url: p.image_url || null,
          usd_cash_price: Number(p.usd_cash_price || 0),
          cost_usd: p.cost_usd !== null && p.cost_usd !== undefined ? Number(p.cost_usd) : null,
          wholesale_active: Boolean(p.wholesale_active),
          wholesale_min_qty: Number(p.wholesale_min_qty || 6),
          wholesale_discount_pct: Number(p.wholesale_discount_pct || 0),
          wholesale_price_usd: toPositiveNumberOrNull(p.wholesale_price_usd),
          catalog_visibility: normalizeCatalogVisibility(p.catalog_visibility),
        }))

        setProducts(normalizedProducts)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [supabase, router])

  const wholesaleUrl = useMemo(() => {
    if (!store?.slug || typeof window === 'undefined') return ''
    const host = window.location.host.replace('www.', '')
    const isLocal = host.includes('localhost') || host.includes('127.0.0.1')
    return isLocal
      ? `${window.location.protocol}//${host}/${store.slug}/mayorista`
      : `https://${store.slug}.${host}/mayorista`
  }, [store?.slug])

  const displayHostUrl = useMemo(() => {
    return wholesaleUrl.replace(/^https?:\/\//, '')
  }, [wholesaleUrl])

  const metrics = useMemo(() => {
    let eligible = 0
    let fixed = 0
    let wholesaleOnly = 0
    products.forEach((p) => {
      if (p.catalog_visibility !== 'retail_only') eligible++
      if (p.wholesale_price_usd !== null && p.wholesale_price_usd > 0) fixed++
      if (p.catalog_visibility === 'wholesale_only') wholesaleOnly++
    })
    return { eligible, fixed, wholesaleOnly, total: products.length }
  }, [products])

  const updateConfig = <K extends keyof NormalizedWholesaleConfig>(
    field: K,
    value: NormalizedWholesaleConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [field]: value }))
    setConfigDirty(true)
  }

  // Toggle instantáneo optimista desde la cabecera (estilo Stripe / Linear)
  const handleInstantPortalToggle = async () => {
    if (!store?.id || togglingPortal) return
    const nextEnabled = !config.portal_enabled
    const nextConfig = { ...config, portal_enabled: nextEnabled }

    setConfig(nextConfig)
    setTogglingPortal(true)
    const res = await saveWholesaleConfigAction(store.id, nextConfig)
    setTogglingPortal(false)

    if (res.success) {
      setSavedSnapshot(nextConfig)
      toast.success(nextEnabled ? 'Catálogo Mayorista publicado' : 'Catálogo Mayorista pausado')
    } else {
      setConfig(config)
      toast.error(res.message)
    }
  }

  const handleSaveConfig = async () => {
    if (!store?.id) return
    setSavingConfig(true)
    const res = await saveWholesaleConfigAction(store.id, config)
    setSavingConfig(false)

    if (res.success) {
      setSavedSnapshot(config)
      setConfigDirty(false)
      toast.success('Reglas mayoristas actualizadas')
    } else {
      toast.error(res.message)
    }
  }

  const handleDiscardConfig = () => {
    setConfig(savedSnapshot)
    setConfigDirty(false)
  }

  const handleCopyLink = () => {
    if (!wholesaleUrl) return
    navigator.clipboard.writeText(wholesaleUrl)
    setCopiedLink(true)
    toast.success('Enlace mayorista copiado')
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const handleShareWhatsApp = () => {
    if (!wholesaleUrl || !store?.name) return
    const ruleSummary = config.active
      ? config.requirement_type === 'min_amount_usd'
        ? `Compra mínima de $${config.min_amount_usd} USD.`
        : `Mínimo ${config.min_items} piezas surtidas.`
      : 'Precios al mayor ya publicados.'

    const msg = `Hola 👋 Te comparto el *${config.headline}* de *${store.name}* con precios al mayor actualizados.\n\n${ruleSummary}\n${wholesaleUrl}`
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAFB] gap-3">
        <Loader2 className="animate-spin text-neutral-400" size={20} strokeWidth={1.5} />
        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
          Cargando catálogo mayorista
        </span>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAFAFB] pb-32 text-neutral-950 antialiased">
      <AdminHeader store={store} title="Mayorista" />

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 space-y-8">
        {/* 1. CABECERA EDITORIAL + COMANDO PRINCIPAL (SIN CAJA ENVOLVENTE) */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={handleInstantPortalToggle}
                disabled={togglingPortal}
                className="inline-flex items-center gap-2 h-7 px-3 rounded-full bg-white border border-neutral-200/80 hover:border-neutral-400 transition-colors cursor-pointer"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    config.portal_enabled ? 'bg-emerald-600' : 'bg-neutral-300'
                  }`}
                />
                <span className="text-[11px] font-medium text-neutral-700">
                  {config.portal_enabled ? 'Publicado' : 'Pausado'}
                </span>
              </button>

              {displayHostUrl && (
                <a
                  href={wholesaleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-neutral-400 hover:text-neutral-950 transition-colors truncate max-w-[260px] sm:max-w-md inline-flex items-center gap-1"
                >
                  <span className="truncate">{displayHostUrl}</span>
                  <ArrowUpRight size={13} className="shrink-0" />
                </a>
              )}
            </div>

            <h1 className="text-3xl sm:text-[34px] font-medium tracking-[-0.035em] text-neutral-950 leading-none">
              {config.headline || 'Catálogo Mayorista'}
            </h1>
          </div>

          {/* Botones Escultóricos de Alta Jerarquía (Estándar Framer / Linear) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="group h-11 px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] shadow-[0_1px_2px_rgba(0,0,0,0.08)] cursor-pointer flex-1 sm:flex-none"
            >
              {copiedLink ? (
                <>
                  <Check size={15} strokeWidth={2} />
                  <span>Enlace copiado</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.75} className="opacity-80 group-hover:opacity-100" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="h-11 px-5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-900 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer flex-1 sm:flex-none"
            >
              <Share2 size={14} strokeWidth={1.75} className="text-neutral-500" />
              <span>WhatsApp</span>
            </button>

            {wholesaleUrl && (
              <a
                href={wholesaleUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir vitrina mayorista"
                className="h-11 w-11 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-700 hover:text-neutral-950 inline-flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.95] shrink-0"
              >
                <ArrowUpRight size={16} strokeWidth={1.75} />
              </a>
            )}
          </div>
        </header>

        {/* 2. CINTA DE TELEMETRÍA ABIERTA (SIN CAJAS — LÍNEAS CAPILARES) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-neutral-200/70 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/70">
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className="py-5 pr-6 text-left group cursor-pointer"
          >
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
              Meta de Compra
            </span>
            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
              {config.active
                ? config.requirement_type === 'min_amount_usd'
                  ? `$${config.min_amount_usd}`
                  : `${config.min_items} piezas`
                : 'Sin mínimo'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className="py-5 pl-4 lg:px-6 text-left group cursor-pointer"
          >
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
              Tarifa Base Global
            </span>
            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
              {config.active && config.discount_percentage > 0
                ? `-${config.discount_percentage}%`
                : 'Por producto'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className="py-5 pr-6 lg:px-6 text-left group cursor-pointer"
          >
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
              En Catálogo Mayor
            </span>
            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums">
              {metrics.eligible}
              <span className="text-sm font-normal text-neutral-400 ml-1">/ {metrics.total}</span>
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className="py-5 pl-4 lg:pl-6 text-left group cursor-pointer"
          >
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
              Precios Fijos
            </span>
            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums">
              {metrics.fixed}
              {metrics.wholesaleOnly > 0 && (
                <span className="text-xs font-normal text-neutral-400 ml-2">
                  · {metrics.wholesaleOnly} exclusivos
                </span>
              )}
            </p>
          </button>
        </section>

        {/* 3. NAVEGACIÓN DE ESPACIO DE TRABAJO (SPRING UNDERLINE) */}
        <div className="space-y-6">
          <div className="flex items-center gap-7 border-b border-neutral-200/70">
            {(
              [
                { id: 'pricing', label: 'Tarifario de precios' },
                { id: 'rules', label: 'Reglas del portal' },
              ] as Array<{ id: WorkspaceTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative pb-3.5 text-sm transition-colors cursor-pointer ${
                    active
                      ? 'text-neutral-950 font-medium'
                      : 'text-neutral-400 hover:text-neutral-700 font-normal'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>{tab.label}</span>
                    {tab.id === 'rules' && configDirty && (
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-950" />
                    )}
                  </span>
                  {active && (
                    <motion.div
                      layoutId="wholesale-workspace-underline"
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-neutral-950"
                    />
                  )}
                </button>
              )
            })}
          </div>

          {/* VISTA A: TARIFARIO DE PRECIOS (PRIMER PLANO) */}
          {activeTab === 'pricing' && store?.id && (
            <WholesaleBulkMatrix
              storeId={store.id}
              initialProducts={products}
              config={config}
              onProductsSaved={(updated) => setProducts(updated)}
            />
          )}

          {/* VISTA B: REGLAS DEL PORTAL (LAYOUT EDITORIAL 2 COLUMNAS — CERO CAJAS ANIDADAS) */}
          {activeTab === 'rules' && (
            <div className="divide-y divide-neutral-200/70">
              {/* Bloque 1: Condición de Desbloqueo */}
              <div className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                <div className="lg:col-span-4 space-y-1">
                  <h2 className="text-sm font-medium text-neutral-950">Condición de compra</h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Define cuánto debe llevar el cliente para activar la tarifa mayorista.
                  </p>
                </div>

                <div className="lg:col-span-8 space-y-6">
                  <div
                    onClick={() => updateConfig('active', !config.active)}
                    className="flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-[13px] font-medium text-neutral-950">
                        Exigir mínimo surtido
                      </p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Aplica en todo el catálogo elegible.
                      </p>
                    </div>
                    <MinimalSwitch active={config.active} />
                  </div>

                  {config.active && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
                      <div>
                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-2">
                          Modalidad
                        </label>
                        <select
                          value={config.requirement_type}
                          onChange={(e) => updateConfig('requirement_type', e.target.value as any)}
                          className="w-full h-10 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-medium text-neutral-950 outline-none transition-colors"
                        >
                          <option value="min_items">Piezas surtidas</option>
                          <option value="min_amount_usd">Monto mínimo (USD)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-2">
                          {config.requirement_type === 'min_amount_usd' ? 'Mínimo USD' : 'Mínimo Piezas'}
                        </label>
                        <NumberInput
                          min={config.requirement_type === 'min_amount_usd' ? 1 : 2}
                          value={
                            config.requirement_type === 'min_amount_usd'
                              ? config.min_amount_usd
                              : config.min_items
                          }
                          onChangeValue={(val) =>
                            updateConfig(
                              config.requirement_type === 'min_amount_usd'
                                ? 'min_amount_usd'
                                : 'min_items',
                              Number(val) || (config.requirement_type === 'min_amount_usd' ? 100 : 6)
                            )
                          }
                          className="w-full h-10 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-2">
                          Descuento base (%)
                        </label>
                        <div className="relative">
                          <NumberInput
                            min={0}
                            max={95}
                            value={config.discount_percentage}
                            onChangeValue={(val) =>
                              updateConfig('discount_percentage', Number(val) || 0)
                            }
                            className="w-full h-10 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-3.5 pr-8 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors tabular-nums"
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-neutral-400">
                            %
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bloque 2: Presentación en Vitrina */}
              <div className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                <div className="lg:col-span-4 space-y-1">
                  <h2 className="text-sm font-medium text-neutral-950">Presentación</h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Encabezado y condiciones visibles en tu vitrina mayorista.
                  </p>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-2">
                      Título
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={config.headline}
                      onChange={(e) => updateConfig('headline', e.target.value)}
                      placeholder="Catálogo Mayorista"
                      className="w-full h-10 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-medium text-neutral-950 outline-none transition-colors"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-2">
                      Nota breve (Opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={config.conditions_note}
                      onChange={(e) => updateConfig('conditions_note', e.target.value)}
                      placeholder="Envíos nacionales por Zoom y MRW"
                      className="w-full h-10 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-normal text-neutral-950 placeholder:text-neutral-400 outline-none transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Bloque 3: Comportamiento en Checkout */}
              <div className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                <div className="lg:col-span-4 space-y-1">
                  <h2 className="text-sm font-medium text-neutral-950">Experiencia de cierre</h2>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Controla la comparativa de precios y el comportamiento si no se alcanza el mínimo.
                  </p>
                </div>

                <div className="lg:col-span-8 divide-y divide-neutral-200/60">
                  <div
                    onClick={() =>
                      updateConfig('show_retail_comparison', !config.show_retail_comparison)
                    }
                    className="pb-5 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-[13px] font-medium text-neutral-950">
                        Comparativa contra detal
                      </p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Muestra el precio al detal tachado junto al ahorro.
                      </p>
                    </div>
                    <MinimalSwitch active={config.show_retail_comparison} />
                  </div>

                  <div
                    onClick={() =>
                      updateConfig(
                        'allow_retail_fallback_at_checkout',
                        !config.allow_retail_fallback_at_checkout
                      )
                    }
                    className="pt-5 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-[13px] font-medium text-neutral-950">
                        Permitir pago al detal como alternativa
                      </p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Si no alcanza el mínimo mayorista, ofrece continuar a tarifa detal.
                      </p>
                    </div>
                    <MinimalSwitch active={config.allow_retail_fallback_at_checkout} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dock Flotante Escultórico para Guardar Reglas */}
      <AnimatePresence>
        {configDirty && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed bottom-20 lg:bottom-7 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md"
          >
            <div className="bg-neutral-950/95 backdrop-blur-md text-white pl-4 pr-2 py-2 rounded-full border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.22)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-white shrink-0" />
                <span className="text-xs font-normal text-neutral-200 truncate">
                  Reglas modificadas
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardConfig}
                  disabled={savingConfig}
                  className="h-9 px-3 rounded-full text-xs text-neutral-400 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span className="hidden sm:inline">Descartar</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  disabled={savingConfig}
                  className="h-9 px-4.5 rounded-full bg-white hover:bg-neutral-100 text-neutral-950 text-xs font-medium inline-flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  {savingConfig ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <>
                      <span>Guardar cambios</span>
                      <ArrowRight size={13} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
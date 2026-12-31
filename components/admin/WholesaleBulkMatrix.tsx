'use client'

import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import Image from 'next/image'
import {
  Search,
  Sparkles,
  Loader2,
  Package,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  X
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { getOptimizedUrl } from '@/utils/cdn'
import { bulkUpdateWholesaleProductsAction } from '@/app/admin/actions'
import {
  normalizeCatalogVisibility,
  toPositiveNumberOrNull,
  type CatalogVisibility,
  type NormalizedWholesaleConfig
} from '@/utils/wholesale'
import { toast } from 'sonner'

export interface WholesaleMatrixProduct {
  id: number
  name: string
  category: string
  image_url: string | null
  usd_cash_price: number
  cost_usd: number | null
  wholesale_active: boolean
  wholesale_min_qty: number
  wholesale_discount_pct: number
  wholesale_price_usd: number | null
  catalog_visibility: CatalogVisibility
}

interface DraftRow {
  wholesale_price_usd: string
  catalog_visibility: CatalogVisibility
}

interface WholesaleBulkMatrixProps {
  storeId: string
  initialProducts: WholesaleMatrixProduct[]
  config: NormalizedWholesaleConfig
  onProductsSaved?: (updated: WholesaleMatrixProduct[]) => void
}

type FilterMode = 'all' | 'fixed' | 'wholesale_only' | 'retail_only' | 'below_cost'

const VISIBILITY_PILLS: Array<{ value: CatalogVisibility; short: string }> = [
  { value: 'both', short: 'Ambos' },
  { value: 'retail_only', short: 'Detal' },
  { value: 'wholesale_only', short: 'Mayor' },
]

export default function WholesaleBulkMatrix({
  storeId,
  initialProducts,
  config,
  onProductsSaved,
}: WholesaleBulkMatrixProps) {
  const [products, setProducts] = useState<WholesaleMatrixProduct[]>(initialProducts)
  const [drafts, setDrafts] = useState<Record<number, DraftRow>>({})
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [autoFillOpen, setAutoFillOpen] = useState(false)
  const [autoFillPct, setAutoFillPct] = useState<number>(
    config.discount_percentage > 0 ? config.discount_percentage : 20
  )
  const [roundingStep, setRoundingStep] = useState<'exact' | 'half' | 'integer'>('integer')
  const [saving, setSaving] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAutoFillOpen(false)
      }
    }
    if (autoFillOpen) document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [autoFillOpen])

  const dirtyIds = useMemo(() => Object.keys(drafts).map(Number), [drafts])

  const getRowState = useCallback(
    (
      p: WholesaleMatrixProduct
    ): {
      priceStr: string
      priceNum: number | null
      visibility: CatalogVisibility
      isDirty: boolean
    } => {
      const draft = drafts[p.id]
      if (draft) {
        return {
          priceStr: draft.wholesale_price_usd,
          priceNum: toPositiveNumberOrNull(draft.wholesale_price_usd),
          visibility: draft.catalog_visibility,
          isDirty: true,
        }
      }
      const fixed = toPositiveNumberOrNull(p.wholesale_price_usd)
      return {
        priceStr: fixed !== null ? String(fixed) : '',
        priceNum: fixed,
        visibility: normalizeCatalogVisibility(p.catalog_visibility),
        isDirty: false,
      }
    },
    [drafts]
  )

  const getEffectiveWholesalePrice = useCallback(
    (p: WholesaleMatrixProduct, priceNum: number | null, visibility: CatalogVisibility): number => {
      if (visibility === 'retail_only') return 0
      const base = Number(p.usd_cash_price || 0)
      if (priceNum !== null) return priceNum
      if (p.wholesale_active && Number(p.wholesale_discount_pct) > 0) {
        return Number((base * (1 - Number(p.wholesale_discount_pct) / 100)).toFixed(2))
      }
      if (visibility === 'wholesale_only') return base
      if (config.active && config.discount_percentage > 0) {
        return Number((base * (1 - config.discount_percentage / 100)).toFixed(2))
      }
      return base
    },
    [config.active, config.discount_percentage]
  )

  const updateRow = (p: WholesaleMatrixProduct, patch: Partial<DraftRow>) => {
    setDrafts((prev) => {
      const current = prev[p.id] || {
        wholesale_price_usd:
          toPositiveNumberOrNull(p.wholesale_price_usd) !== null
            ? String(p.wholesale_price_usd)
            : '',
        catalog_visibility: normalizeCatalogVisibility(p.catalog_visibility),
      }
      const next: DraftRow = { ...current, ...patch }
      if (next.catalog_visibility === 'retail_only') {
        next.wholesale_price_usd = ''
      }
      return { ...prev, [p.id]: next }
    })
  }

  const handleAutoFillVisible = () => {
    const pct = Math.min(95, Math.max(1, Number(autoFillPct) || 0))
    if (pct <= 0) return

    const nextDrafts: Record<number, DraftRow> = { ...drafts }
    let count = 0

    filteredProducts.forEach((p) => {
      const state = getRowState(p)
      if (state.visibility === 'retail_only') return
      const base = Number(p.usd_cash_price || 0)
      if (base <= 0) return

      const raw = base * (1 - pct / 100)
      let rounded = Number(raw.toFixed(2))
      if (roundingStep === 'integer') {
        rounded = Math.max(0.5, Math.round(raw))
      } else if (roundingStep === 'half') {
        rounded = Math.max(0.5, Math.round(raw * 2) / 2)
      }

      nextDrafts[p.id] = {
        wholesale_price_usd: String(Number(rounded.toFixed(2))),
        catalog_visibility: state.visibility,
      }
      count++
    })

    setDrafts(nextDrafts)
    setAutoFillOpen(false)
    if (count > 0) {
      toast.success(`Tarifa sugerida aplicada a ${count} producto(s).`)
    }
  }

  const handleSaveBatch = async () => {
    if (dirtyIds.length === 0) return
    setSaving(true)

    const payload = dirtyIds.map((id) => {
      const draft = drafts[id]
      return {
        id,
        wholesale_price_usd:
          draft.catalog_visibility === 'retail_only'
            ? null
            : toPositiveNumberOrNull(draft.wholesale_price_usd),
        catalog_visibility: draft.catalog_visibility,
      }
    })

    const res = await bulkUpdateWholesaleProductsAction(storeId, payload)
    setSaving(false)

    if (!res.success) {
      toast.error(res.message || 'No se pudieron guardar los precios')
      return
    }

    const updatedProducts = products.map((p) => {
      const draft = drafts[p.id]
      if (!draft) return p
      const cleanVisibility = normalizeCatalogVisibility(draft.catalog_visibility)
      return {
        ...p,
        wholesale_price_usd:
          cleanVisibility === 'retail_only' ? null : toPositiveNumberOrNull(draft.wholesale_price_usd),
        catalog_visibility: cleanVisibility,
        wholesale_active: cleanVisibility === 'retail_only' ? false : p.wholesale_active,
      }
    })

    setProducts(updatedProducts)
    setDrafts({})
    onProductsSaved?.(updatedProducts)
    toast.success(res.message)
  }

  const stats = useMemo(() => {
    let fixedCount = 0
    let wholesaleOnlyCount = 0
    let retailOnlyCount = 0
    let belowCostCount = 0

    products.forEach((p) => {
      const st = getRowState(p)
      if (st.priceNum !== null) fixedCount++
      if (st.visibility === 'wholesale_only') wholesaleOnlyCount++
      if (st.visibility === 'retail_only') retailOnlyCount++
      const eff = getEffectiveWholesalePrice(p, st.priceNum, st.visibility)
      if (
        st.visibility !== 'retail_only' &&
        p.cost_usd !== null &&
        Number(p.cost_usd) > 0 &&
        eff > 0 &&
        eff < Number(p.cost_usd)
      ) {
        belowCostCount++
      }
    })

    return { fixedCount, wholesaleOnlyCount, retailOnlyCount, belowCostCount }
  }, [products, getRowState, getEffectiveWholesalePrice])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (
        q &&
        !(p.name || '').toLowerCase().includes(q) &&
        !(p.category || '').toLowerCase().includes(q)
      ) {
        return false
      }
      const st = getRowState(p)
      if (filterMode === 'fixed') return st.priceNum !== null
      if (filterMode === 'wholesale_only') return st.visibility === 'wholesale_only'
      if (filterMode === 'retail_only') return st.visibility === 'retail_only'
      if (filterMode === 'below_cost') {
        const eff = getEffectiveWholesalePrice(p, st.priceNum, st.visibility)
        return (
          st.visibility !== 'retail_only' &&
          p.cost_usd !== null &&
          Number(p.cost_usd) > 0 &&
          eff > 0 &&
          eff < Number(p.cost_usd)
        )
      }
      return true
    })
  }, [products, search, filterMode, getRowState, getEffectiveWholesalePrice])

  return (
    <div className="space-y-5">
      {/* Barra de Herramientas Limpia (Sin Caja Contenedora) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        {/* Buscador + Filtros */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:w-64 shrink-0">
            <Search
              size={14}
              strokeWidth={1.75}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar productos..."
              className="w-full h-9 bg-white border border-neutral-200/80 hover:border-neutral-300 focus:border-neutral-950 rounded-full pl-9 pr-8 text-xs font-normal text-neutral-950 placeholder:text-neutral-400 outline-none transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Todos', count: products.length },
                { id: 'fixed', label: 'Precio fijo', count: stats.fixedCount },
                { id: 'wholesale_only', label: 'Solo mayor', count: stats.wholesaleOnlyCount },
                { id: 'retail_only', label: 'Solo detal', count: stats.retailOnlyCount },
                ...(stats.belowCostCount > 0
                  ? [{ id: 'below_cost', label: 'Bajo costo', count: stats.belowCostCount }]
                  : []),
              ] as Array<{ id: FilterMode; label: string; count: number }>
            ).map((pill) => {
              const active = filterMode === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterMode(pill.id)}
                  className={`h-8 px-3 rounded-full text-xs transition-all whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? pill.id === 'below_cost'
                        ? 'bg-rose-600 text-white font-medium'
                        : 'bg-neutral-950 text-white font-medium'
                      : pill.id === 'below_cost'
                        ? 'text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 font-medium'
                        : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      active ? 'text-white/70' : 'text-neutral-400'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Acción Secundaria Elegante: Popover de Autocompletado */}
        <div className="relative shrink-0 self-start md:self-auto" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setAutoFillOpen((v) => !v)}
            className="h-9 px-4 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/80 hover:border-neutral-400 text-xs font-medium text-neutral-800 inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Sparkles size={13} strokeWidth={1.75} className="text-neutral-500" />
            <span>Autocompletar tarifa</span>
          </button>

          <AnimatePresence>
            {autoFillOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-neutral-200/80 shadow-[0_12px_36px_rgba(0,0,0,0.08)] p-4 z-40 space-y-4"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-neutral-950">Cálculo masivo sugerido</p>
                  <p className="text-[11px] text-neutral-400">
                    Aplica a los {filteredProducts.length} productos visibles.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                      Descuento
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={95}
                        value={autoFillPct}
                        onChange={(e) => setAutoFillPct(Number(e.target.value))}
                        className="w-full h-9 bg-neutral-50 border border-neutral-200/80 focus:bg-white focus:border-neutral-950 rounded-xl pl-3 pr-7 text-xs font-mono font-medium text-neutral-950 outline-none"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-neutral-400">
                        %
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                      Redondeo
                    </label>
                    <select
                      value={roundingStep}
                      onChange={(e) => setRoundingStep(e.target.value as any)}
                      className="w-full h-9 bg-neutral-50 border border-neutral-200/80 focus:bg-white focus:border-neutral-950 rounded-xl px-2.5 text-xs font-normal text-neutral-900 outline-none"
                    >
                      <option value="integer">Entero ($15)</option>
                      <option value="half">Medio ($15.50)</option>
                      <option value="exact">Exacto</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAutoFillVisible}
                  className="w-full h-9 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-medium transition-all active:scale-[0.98] cursor-pointer"
                >
                  Aplicar a la vista
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Tabla Editorial en Flujo Natural (Sin Scroll Interno Atrapado) */}
      <div className="bg-white rounded-2xl border border-neutral-200/70 overflow-hidden">
        {/* Cabecera de Columnas (Desktop) */}
        <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_96px_156px_124px_196px] items-center gap-4 px-6 py-3 border-b border-neutral-200/60 bg-neutral-50/40">
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
            Producto
          </span>
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 text-right">
            Detal
          </span>
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
            Precio Mayor (USD)
          </span>
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
            Diferencia
          </span>
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 text-right">
            Catálogo
          </span>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-2">
            <Package size={22} strokeWidth={1.5} className="mx-auto text-neutral-300" />
            <p className="text-sm font-medium text-neutral-600">Sin productos en esta vista</p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredProducts.map((p) => {
              const st = getRowState(p)
              const retailPrice = Number(p.usd_cash_price || 0)
              const effectiveWholesale = getEffectiveWholesalePrice(p, st.priceNum, st.visibility)
              const hasCost = p.cost_usd !== null && Number(p.cost_usd) > 0
              const costNum = hasCost ? Number(p.cost_usd) : null
              const profitUsd =
                costNum !== null && st.visibility !== 'retail_only' && effectiveWholesale > 0
                  ? Number((effectiveWholesale - costNum).toFixed(2))
                  : null
              const marginPct =
                profitUsd !== null && effectiveWholesale > 0
                  ? Number(((profitUsd / effectiveWholesale) * 100).toFixed(0))
                  : null
              const isLoss = profitUsd !== null && profitUsd < 0
              const savingsPct =
                st.visibility !== 'retail_only' &&
                retailPrice > 0 &&
                effectiveWholesale > 0 &&
                effectiveWholesale < retailPrice
                  ? Math.round(((retailPrice - effectiveWholesale) / retailPrice) * 100)
                  : 0

              return (
                <div
                  key={p.id}
                  className={`px-4 sm:px-6 py-4 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_96px_156px_124px_196px] lg:items-center gap-3.5 lg:gap-4 transition-colors duration-200 ${
                    st.isDirty ? 'bg-neutral-50/90' : 'hover:bg-neutral-50/40'
                  }`}
                >
                  {/* 1. Producto */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-neutral-100/70 overflow-hidden relative shrink-0 flex items-center justify-center">
                      {p.image_url ? (
                        <Image
                          src={getOptimizedUrl(p.image_url)}
                          alt={p.name}
                          fill
                          sizes="40px"
                          className="object-contain p-1 mix-blend-multiply"
                        />
                      ) : (
                        <Package size={15} strokeWidth={1.5} className="text-neutral-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-medium text-neutral-950 truncate tracking-[-0.01em]">
                          {p.name}
                        </p>
                        {st.isDirty && (
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-950 shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-neutral-400">
                        <span className="truncate">{p.category || 'General'}</span>
                        <span className="lg:hidden">·</span>
                        <span className="lg:hidden font-mono text-neutral-600 tabular-nums">
                          Detal ${retailPrice.toFixed(2)}
                        </span>
                        {costNum !== null && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">Costo ${costNum.toFixed(2)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Precio Detal (Desktop) */}
                  <div className="hidden lg:block text-right font-mono text-xs text-neutral-500 tabular-nums">
                    ${retailPrice.toFixed(2)}
                  </div>

                  {/* Contenedor móvil agrupado / columnas desktop */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 lg:contents">
                    {/* 3. Input Silencioso de Precio Mayorista */}
                    <div className="w-36 lg:w-full shrink-0">
                      <div className="relative group">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                          $
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={st.visibility === 'retail_only'}
                          value={st.priceStr}
                          placeholder={
                            st.visibility === 'retail_only'
                              ? '—'
                              : effectiveWholesale > 0
                                ? `${effectiveWholesale.toFixed(2)}`
                                : '0.00'
                          }
                          onChange={(e) => updateRow(p, { wholesale_price_usd: e.target.value })}
                          className={`w-full h-9 rounded-xl pl-6 pr-3 text-xs font-mono font-medium outline-none transition-all tabular-nums border disabled:bg-transparent disabled:border-transparent disabled:text-neutral-300 disabled:cursor-not-allowed ${
                            isLoss
                              ? 'bg-rose-50/50 border-rose-300 text-rose-700 focus:border-rose-500'
                              : st.priceNum !== null
                                ? 'bg-white border-neutral-300 text-neutral-950 focus:border-neutral-950'
                                : 'bg-transparent border-transparent hover:bg-neutral-100/70 hover:border-neutral-200/70 focus:bg-white focus:border-neutral-950 text-neutral-950 placeholder:text-neutral-400'
                          }`}
                        />
                      </div>
                    </div>

                    {/* 4. Diferencia / Margen (Monocromático Sobrio — Sin Verde Menta) */}
                    <div className="min-w-[84px] lg:w-full flex flex-col justify-center">
                      {st.visibility === 'retail_only' ? (
                        <span className="text-[11px] text-neutral-300">Excluido</span>
                      ) : isLoss ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-rose-600 tabular-nums">
                          <AlertTriangle size={11} />
                          <span>-${Math.abs(profitUsd || 0).toFixed(2)}</span>
                        </span>
                      ) : profitUsd !== null ? (
                        <span className="text-[11px] font-mono text-neutral-700 tabular-nums">
                          +${profitUsd.toFixed(2)}{' '}
                          <span className="text-neutral-400">({marginPct}%)</span>
                        </span>
                      ) : savingsPct > 0 ? (
                        <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                          -{savingsPct}%{st.priceNum === null ? ' auto' : ''}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-neutral-400">
                          {st.visibility === 'wholesale_only' ? 'Neto' : '—'}
                        </span>
                      )}
                      {p.wholesale_active && st.visibility !== 'retail_only' && (
                        <span className="text-[10px] font-mono text-neutral-400 mt-0.5">
                          Mín. {p.wholesale_min_qty}
                        </span>
                      )}
                    </div>

                    {/* 5. Segmented Control Minimalista */}
                    <div className="lg:flex lg:justify-end">
                      <div className="inline-flex p-0.5 bg-neutral-100/90 rounded-lg shrink-0">
                        {VISIBILITY_PILLS.map((opt) => {
                          const active = st.visibility === opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => updateRow(p, { catalog_visibility: opt.value })}
                              className={`px-2.5 py-1 rounded-md text-[11px] transition-all cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-white text-neutral-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                                  : 'text-neutral-400 hover:text-neutral-800 font-normal'
                              }`}
                            >
                              {opt.short}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Dock Flotante Escultórico para Guardado en Lote (Respeta MobileBottomBar) */}
      <AnimatePresence>
        {dirtyIds.length > 0 && (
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
                  <strong className="font-medium text-white tabular-nums">{dirtyIds.length}</strong>{' '}
                  {dirtyIds.length === 1 ? 'cambio pendiente' : 'cambios pendientes'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDrafts({})}
                  disabled={saving}
                  className="h-9 px-3 rounded-full text-xs text-neutral-400 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span className="hidden sm:inline">Descartar</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveBatch}
                  disabled={saving}
                  className="h-9 px-4.5 rounded-full bg-white hover:bg-neutral-100 text-neutral-950 text-xs font-medium inline-flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <>
                      <span>Guardar tarifa</span>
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
'use client'

import { useState } from 'react'
import type { CatalogVisibility } from '@/utils/wholesale'

export interface ProductWholesalePayload {
  wholesale_active: boolean
  wholesale_min_qty: number
  wholesale_discount_pct: number
  wholesale_price_usd: number | null
  catalog_visibility: CatalogVisibility
}

interface ProductWholesaleConfigProps {
  initialActive?: boolean
  initialMinQty?: number
  initialDiscountPct?: number
  initialWholesalePriceUsd?: number | null
  initialCatalogVisibility?: CatalogVisibility
  globalDiscountPct?: number
  basePrice?: number
  unitCost?: number | null
  onChange: (data: ProductWholesalePayload) => void
}

const VISIBILITY_OPTIONS: Array<{
  value: CatalogVisibility
  label: string
  hint: string
}> = [
  { value: 'both', label: 'Detal y Mayor', hint: 'Visible en ambos catálogos' },
  { value: 'retail_only', label: 'Solo Detal', hint: 'Oculto en Catálogo Mayorista' },
  { value: 'wholesale_only', label: 'Solo Mayor', hint: 'Exclusivo del Portal Mayorista' },
]

export default function ProductWholesaleConfig({
  initialActive = false,
  initialMinQty = 6,
  initialDiscountPct = 0,
  initialWholesalePriceUsd = null,
  initialCatalogVisibility = 'both',
  globalDiscountPct = 0,
  basePrice = 0,
  unitCost = null,
  onChange,
}: ProductWholesaleConfigProps) {
  const [isActive, setIsActive] = useState(initialActive)
  const [minQty, setMinQty] = useState(initialMinQty)
  const [discountPct, setDiscountPct] = useState(initialDiscountPct)
  const [wholesalePriceInput, setWholesalePriceInput] = useState<string>(
    initialWholesalePriceUsd !== null && initialWholesalePriceUsd !== undefined && Number(initialWholesalePriceUsd) > 0
      ? String(initialWholesalePriceUsd)
      : ''
  )
  const [visibility, setVisibility] = useState<CatalogVisibility>(initialCatalogVisibility)

  const parseFixedPrice = (raw: string): number | null => {
    const trimmed = raw.trim()
    if (!trimmed) return null
    const num = Number(trimmed)
    return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null
  }

  const emitChange = (overrides?: Partial<ProductWholesalePayload>) => {
    onChange({
      wholesale_active: overrides?.wholesale_active ?? isActive,
      wholesale_min_qty: overrides?.wholesale_min_qty ?? minQty,
      wholesale_discount_pct: overrides?.wholesale_discount_pct ?? discountPct,
      wholesale_price_usd:
        overrides && 'wholesale_price_usd' in overrides
          ? overrides.wholesale_price_usd ?? null
          : parseFixedPrice(wholesalePriceInput),
      catalog_visibility: overrides?.catalog_visibility ?? visibility,
    })
  }

  const handleVisibilityChange = (nextVisibility: CatalogVisibility) => {
    setVisibility(nextVisibility)
    if (nextVisibility === 'retail_only') {
      setIsActive(false)
      setWholesalePriceInput('')
      emitChange({
        catalog_visibility: nextVisibility,
        wholesale_active: false,
        wholesale_price_usd: null,
      })
      return
    }
    emitChange({ catalog_visibility: nextVisibility })
  }

  const handleFixedPriceChange = (raw: string) => {
    setWholesalePriceInput(raw)
    emitChange({ wholesale_price_usd: parseFixedPrice(raw) })
  }

  const handleToggleIndividual = () => {
    const nextState = !isActive
    setIsActive(nextState)
    emitChange({ wholesale_active: nextState })
  }

  const handleUpdateIndividual = (field: 'minQty' | 'discountPct', value: number) => {
    const safeValue = Number.isNaN(value) || value < 0 ? 0 : value
    const clampedPct = safeValue > 100 ? 100 : safeValue

    if (field === 'minQty') {
      setMinQty(safeValue)
      emitChange({ wholesale_min_qty: safeValue })
    } else {
      setDiscountPct(clampedPct)
      emitChange({ wholesale_discount_pct: clampedPct })
    }
  }

  // Telemetría viva de precio efectivo mayorista y rentabilidad
  const fixedPriceUsd = parseFixedPrice(wholesalePriceInput)
  const hasValidCost = unitCost !== null && unitCost !== undefined && unitCost >= 0

  let effectiveWholesalePrice = 0
  let effectiveSourceLabel = 'Sin descuento configurado'

  if (fixedPriceUsd !== null) {
    effectiveWholesalePrice = fixedPriceUsd
    effectiveSourceLabel = 'Precio Fijo al Mayor'
  } else if (isActive && discountPct > 0 && basePrice > 0) {
    effectiveWholesalePrice = Number((basePrice * (1 - discountPct / 100)).toFixed(2))
    effectiveSourceLabel = `Descuento Individual (-${discountPct}%)`
  } else if (visibility === 'wholesale_only' && basePrice > 0) {
    effectiveWholesalePrice = Number(basePrice.toFixed(2))
    effectiveSourceLabel = 'Precio Neto (Solo Mayor)'
  } else if (globalDiscountPct > 0 && basePrice > 0) {
    effectiveWholesalePrice = Number((basePrice * (1 - globalDiscountPct / 100)).toFixed(2))
    effectiveSourceLabel = `Heredado Global (-${globalDiscountPct}%)`
  }

  const impliedDiscountPct =
    basePrice > 0 && effectiveWholesalePrice > 0 && effectiveWholesalePrice < basePrice
      ? Number((((basePrice - effectiveWholesalePrice) / basePrice) * 100).toFixed(1))
      : 0

  const wholesaleUnitProfit =
    hasValidCost && effectiveWholesalePrice > 0
      ? Number((effectiveWholesalePrice - Number(unitCost)).toFixed(2))
      : null

  const wholesaleMarginPct =
    hasValidCost && effectiveWholesalePrice > 0
      ? Number((((effectiveWholesalePrice - Number(unitCost)) / effectiveWholesalePrice) * 100).toFixed(1))
      : null

  const isBelowCost =
    hasValidCost && effectiveWholesalePrice > 0 && effectiveWholesalePrice < Number(unitCost)

  const maxSafeDiscountPct =
    hasValidCost && basePrice > Number(unitCost)
      ? Number((((basePrice - Number(unitCost)) / basePrice) * 100).toFixed(2))
      : 0

  return (
    <div className="bg-white p-6 border border-neutral-200/60 mb-4 rounded-[var(--radius-card)] w-full space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
            Canal B2B & Visibilidad
          </span>
          <h3 className="text-sm font-bold text-neutral-900 mt-0.5">
            Catálogo Mayorista y Precios por Volumen
          </h3>
        </div>

        {/* Selector de Visibilidad */}
        <div className="inline-flex p-1 bg-neutral-100/80 border border-neutral-200/60 rounded-xl">
          {VISIBILITY_OPTIONS.map((opt) => {
            const active = visibility === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleVisibilityChange(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all duration-200 cursor-pointer ${
                  active
                    ? 'bg-neutral-950 text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {visibility === 'retail_only' ? (
        <div className="p-3.5 rounded-xl bg-neutral-50/80 border border-neutral-200/60 text-xs text-neutral-500">
          Este producto aparecerá únicamente en tu catálogo al detal y quedará excluido de las reglas y descuentos mayoristas.
        </div>
      ) : (
        <>
          {/* Precio Fijo al Mayor (Surtido compatible) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div>
              <label className="text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest block mb-1.5">
                Precio Fijo al Mayor (USD) · Opcional
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-sm font-bold">
                  $
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={
                    globalDiscountPct > 0 && basePrice > 0
                      ? `Auto: ${(basePrice * (1 - globalDiscountPct / 100)).toFixed(2)}`
                      : 'Ej: 15.00'
                  }
                  value={wholesalePriceInput}
                  onChange={(e) => handleFixedPriceChange(e.target.value)}
                  className={`w-full bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border rounded-[var(--radius-btn)] pl-8 pr-4 py-3 text-sm font-bold outline-none transition-all tabular-nums font-mono ${
                    isBelowCost && fixedPriceUsd !== null
                      ? 'border-rose-300 text-rose-700 focus:border-rose-500 bg-rose-50/40'
                      : 'border-neutral-200/60 text-neutral-900 focus:border-neutral-900'
                  }`}
                />
              </div>
              <p className="text-[11px] text-neutral-400 mt-1.5 leading-relaxed">
                Fija un precio exacto al mayor (participa en el surtido global de tu tienda). Si lo dejas vacío, aplica tu % mayorista.
              </p>
            </div>

            {/* Toggle Regla de Mínimo Individual */}
            <div className="p-4 rounded-xl bg-neutral-50/60 border border-neutral-200/60 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-neutral-900">Mínimo Individual Propio</h4>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                  Actívalo solo si este producto exige su propia cantidad mínima aparte del surtido global.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleIndividual}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isActive ? 'bg-neutral-950' : 'bg-neutral-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    isActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Controles de Regla Individual */}
          {isActive && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-in fade-in slide-in-from-top-2">
              <div>
                <label className="text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest block mb-1.5">
                  Cantidad Mínima (Este Producto)
                </label>
                <input
                  type="number"
                  min="2"
                  value={minQty}
                  onChange={(e) => handleUpdateIndividual('minQty', parseInt(e.target.value, 10))}
                  className="w-full bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/60 focus:border-neutral-900 rounded-[var(--radius-btn)] px-4 py-3 text-sm font-bold text-neutral-900 outline-none transition-all font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest block mb-1.5">
                  % Descuento {fixedPriceUsd !== null ? '(Reemplazado por Precio Fijo)' : ''}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    disabled={fixedPriceUsd !== null}
                    value={discountPct}
                    onChange={(e) => handleUpdateIndividual('discountPct', parseFloat(e.target.value))}
                    className={`w-full bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border rounded-[var(--radius-btn)] pl-4 pr-8 py-3 text-sm font-bold outline-none transition-all tabular-nums font-mono disabled:opacity-45 disabled:cursor-not-allowed ${
                      isBelowCost && fixedPriceUsd === null
                        ? 'border-rose-300 text-rose-700 focus:border-rose-500 bg-rose-50/40'
                        : 'border-neutral-200/60 text-neutral-900 focus:border-neutral-900'
                    }`}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 font-bold font-mono">
                    %
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Telemetría Mayorista en Vivo */}
          {effectiveWholesalePrice > 0 && (
            <div
              className={`p-3.5 rounded-xl border transition-colors ${
                isBelowCost
                  ? 'bg-rose-50/80 border-rose-200/80 text-rose-950'
                  : 'bg-neutral-50/80 border-neutral-200/60 text-neutral-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                    {effectiveSourceLabel}:
                  </span>
                  <span className="text-xs font-mono font-black text-neutral-950">
                    ${effectiveWholesalePrice.toFixed(2)}
                  </span>
                  {impliedDiscountPct > 0 && (
                    <span className="text-[10px] font-mono font-semibold text-neutral-500">
                      (-{impliedDiscountPct}% vs detal)
                    </span>
                  )}
                  {hasValidCost && wholesaleUnitProfit !== null && (
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                        isBelowCost
                          ? 'bg-rose-100/90 text-rose-800 border-rose-300'
                          : wholesaleMarginPct !== null && wholesaleMarginPct < 10
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200/70'
                      }`}
                    >
                      {isBelowCost
                        ? `Pérdida: -$${Math.abs(wholesaleUnitProfit).toFixed(2)}/und`
                        : `Ganancia: +$${wholesaleUnitProfit.toFixed(2)}/und (${wholesaleMarginPct}%)`}
                    </span>
                  )}
                </div>

                {isBelowCost && hasValidCost && (
                  <button
                    type="button"
                    onClick={() => {
                      if (fixedPriceUsd !== null) {
                        handleFixedPriceChange(Number(unitCost).toFixed(2))
                      } else if (maxSafeDiscountPct > 0) {
                        handleUpdateIndividual('discountPct', maxSafeDiscountPct)
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-mono font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
                  >
                    {fixedPriceUsd !== null
                      ? `Ajustar a $${Number(unitCost).toFixed(2)} (Equilibrio)`
                      : `Topar en ${maxSafeDiscountPct}% (Equilibrio)`}
                  </button>
                )}
              </div>

              {isBelowCost && (
                <p className="text-[11px] font-medium text-rose-800 mt-2 leading-relaxed">
                  🚨 <b>Alerta de Pérdida al Mayor:</b> El precio mayorista (${effectiveWholesalePrice.toFixed(2)}) cae por debajo de tu costo guardado (${Number(unitCost).toFixed(2)}).
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
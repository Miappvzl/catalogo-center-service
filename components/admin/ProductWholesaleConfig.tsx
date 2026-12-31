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
    <div className="w-full space-y-5">
      {/* Selector de Visibilidad en Catálogo */}
      <div className="space-y-2">
        <label className="text-[11px] font-medium text-neutral-700 block">
          ¿Dónde aparecerá este producto?
        </label>
        <div className="inline-flex p-1 bg-neutral-100/90 rounded-full w-full sm:w-auto">
          {VISIBILITY_OPTIONS.map((opt) => {
            const active = visibility === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleVisibilityChange(opt.value)}
                className={`flex-1 sm:flex-none h-8 px-4 rounded-full text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-neutral-950 text-white font-medium'
                    : 'text-neutral-500 hover:text-neutral-950 font-normal'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {visibility === 'retail_only' ? (
        <p className="text-xs text-neutral-500 leading-relaxed pt-1">
          Este producto solo se mostrará en tu catálogo al detal y quedará excluido de las tarifas y descuentos mayoristas.
        </p>
      ) : (
        <>
          {/* Precio Fijo al Mayor + Toggle Mínimo Individual */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="text-[11px] font-medium text-neutral-700 block mb-1.5">
                Precio fijo al mayor (USD) <span className="text-neutral-400 font-normal">· Opcional</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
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
                  className={`w-full h-10 bg-white border rounded-xl pl-7 pr-3.5 text-sm font-mono font-medium outline-none transition-colors tabular-nums ${
                    isBelowCost && fixedPriceUsd !== null
                      ? 'border-rose-300 text-rose-700 focus:border-rose-500 bg-rose-50/40'
                      : 'border-neutral-200/90 hover:border-neutral-300 text-neutral-950 focus:border-neutral-950'
                  }`}
                />
              </div>
              <p className="text-[11px] text-neutral-400 mt-1.5 leading-snug">
                Si lo dejas vacío, heredará tu descuento mayorista global.
              </p>
            </div>

            <div
              onClick={handleToggleIndividual}
              className="p-3.5 rounded-2xl bg-white border border-neutral-200/80 flex items-center justify-between gap-3 cursor-pointer hover:border-neutral-300 transition-colors"
            >
              <div className="min-w-0">
                <h4 className="text-xs font-medium text-neutral-950">Mínimo individual propio</h4>
                <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                  Actívalo solo si exige su propia cantidad mínima aparte del surtido.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                onClick={(e) => {
                  e.stopPropagation()
                  handleToggleIndividual()
                }}
                className={`w-10 h-5.5 rounded-full flex items-center px-0.5 shrink-0 transition-colors duration-200 cursor-pointer ${
                  isActive ? 'bg-neutral-950 justify-end' : 'bg-neutral-200/90 justify-start'
                }`}
              >
                <span className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]" />
              </button>
            </div>
          </div>

          {/* Controles de Regla Individual */}
          {isActive && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5">
                  Cantidad mínima (este producto)
                </label>
                <input
                  type="number"
                  min="2"
                  value={minQty}
                  onChange={(e) => handleUpdateIndividual('minQty', parseInt(e.target.value, 10))}
                  className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl px-3.5 text-sm font-mono font-medium text-neutral-950 outline-none transition-colors tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5">
                  % Descuento {fixedPriceUsd !== null ? '(reemplazado por precio fijo)' : ''}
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
                    className={`w-full h-10 bg-white border rounded-xl pl-3.5 pr-8 text-sm font-mono font-medium outline-none transition-colors tabular-nums disabled:opacity-45 disabled:bg-neutral-100 disabled:cursor-not-allowed ${
                      isBelowCost && fixedPriceUsd === null
                        ? 'border-rose-300 text-rose-700 focus:border-rose-500 bg-rose-50/40'
                        : 'border-neutral-200/90 text-neutral-950 focus:border-neutral-950'
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                    %
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Telemetría Mayorista Viva (Sobria y Abierta) */}
          {effectiveWholesalePrice > 0 && (
            <div
              className={`p-3.5 rounded-2xl border transition-colors ${
                isBelowCost
                  ? 'bg-rose-50/60 border-rose-200/80 text-rose-900'
                  : 'bg-white border-neutral-200/80 text-neutral-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="text-neutral-500">{effectiveSourceLabel}:</span>
                  <span className="font-mono font-medium text-neutral-950 tabular-nums">
                    ${effectiveWholesalePrice.toFixed(2)}
                  </span>
                  {impliedDiscountPct > 0 && (
                    <span className="text-[11px] font-mono text-neutral-400">
                      (-{impliedDiscountPct}%)
                    </span>
                  )}
                  {hasValidCost && wholesaleUnitProfit !== null && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isBelowCost
                          ? 'text-rose-600 font-medium'
                          : wholesaleMarginPct !== null && wholesaleMarginPct < 10
                            ? 'text-amber-700'
                            : 'text-neutral-600'
                      }`}
                    >
                      · {isBelowCost
                        ? `Pérdida -$${Math.abs(wholesaleUnitProfit).toFixed(2)}/und`
                        : `+$${wholesaleUnitProfit.toFixed(2)}/und (${wholesaleMarginPct}%)`}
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
                    className="h-7 px-3 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium transition-all active:scale-95 cursor-pointer"
                  >
                    {fixedPriceUsd !== null
                      ? `Ajustar a $${Number(unitCost).toFixed(2)}`
                      : `Topar en ${maxSafeDiscountPct}%`}
                  </button>
                )}
              </div>

              {isBelowCost && (
                <p className="text-[11px] text-rose-800 mt-2 leading-relaxed">
                  El precio al mayor (${effectiveWholesalePrice.toFixed(2)}) está por debajo de tu costo guardado (${Number(unitCost).toFixed(2)}).
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
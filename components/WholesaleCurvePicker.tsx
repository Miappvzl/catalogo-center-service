'use client'

import React, { useState, useMemo } from 'react'
import { Minus, Plus, ShoppingBag, RotateCcw } from 'lucide-react'
import { useCart } from '@/app/store/useCart'
import { formatUSD, formatVES } from '@/utils/currency'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'
import {
  resolveProductWholesalePricing,
  type NormalizedWholesaleConfig,
} from '@/utils/wholesale'

interface WholesaleCurvePickerProps {
  product: any
  variants: any[]
  wholesaleConfig: NormalizedWholesaleConfig
  activeRate: number
  cardStyle?: string
  onAdded?: (totalQty: number) => void
}

export default function WholesaleCurvePicker({
  product,
  variants,
  wholesaleConfig,
  activeRate,
  cardStyle = 'standard',
  onAdded,
}: WholesaleCurvePickerProps) {
  const addItemsBatch = useCart((state) => state.addItemsBatch)

  const isSharp = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'

  // Agrupación limpia por color / modelo
  const colorGroups = useMemo(() => {
    const map = new Map<string, { name: string; hex: string; variants: any[] }>()
    variants.forEach((v) => {
      const key = v.color_name || 'Único'
      if (!map.has(key)) {
        map.set(key, { name: key, hex: v.color_hex || 'transparent', variants: [] })
      }
      map.get(key)!.variants.push(v)
    })
    return Array.from(map.values()).map((g) => ({
      ...g,
      variants: [...g.variants].sort((a, b) =>
        String(a.size || '').localeCompare(String(b.size || ''), undefined, { numeric: true })
      ),
    }))
  }, [variants])

  const [activeGroupName, setActiveGroupName] = useState<string>(colorGroups[0]?.name || '')
  const [quantities, setQuantities] = useState<Record<string, number>>({})

  const activeGroup =
    colorGroups.find((g) => g.name === activeGroupName) || colorGroups[0] || null

  const updateVariantQty = (variantId: string, nextQty: number, maxStock: number) => {
    const clamped = Math.max(0, Math.min(maxStock, nextQty))
    setQuantities((prev) => {
      if (clamped === 0) {
        const copy = { ...prev }
        delete copy[variantId]
        return copy
      }
      return { ...prev, [variantId]: clamped }
    })
  }

  const summary = useMemo(() => {
    let totalQty = 0
    let totalWholesaleList = 0
    let totalRetailList = 0

    variants.forEach((v) => {
      const q = quantities[v.id] || 0
      if (q <= 0) return
      const res = resolveProductWholesalePricing(product, v, wholesaleConfig)
      totalQty += q
      totalWholesaleList += res.wholesaleListPrice * q
      totalRetailList += res.retailListPrice * q
    })

    return {
      totalQty,
      totalWholesaleList,
      totalSavings: Math.max(0, totalRetailList - totalWholesaleList),
    }
  }, [variants, quantities, product, wholesaleConfig])

  const getGroupSelectedQty = (groupVariants: any[]) =>
    groupVariants.reduce((sum, v) => sum + (quantities[v.id] || 0), 0)

  const handleCommitCurve = () => {
    if (summary.totalQty <= 0) return

    const entries = variants
      .filter((v) => (quantities[v.id] || 0) > 0)
      .map((v) => ({
        product,
        variant: v,
        quantity: quantities[v.id],
      }))

    addItemsBatch(entries)
    document.dispatchEvent(new CustomEvent('cartImpact'))
    document.dispatchEvent(
      new CustomEvent('showCartHUD', { detail: { quantity: summary.totalQty } })
    )
    setQuantities({})
    onAdded?.(summary.totalQty)
  }

  if (!activeGroup) return null

  return (
    <div
      className={`border border-[var(--store-border)]/70 bg-[var(--store-bg)] overflow-hidden ${
        isSharp ? 'rounded-none' : 'rounded-[var(--radius-card)]'
      }`}
    >
      {/* Cabecera de la Matriz */}
      <div className="px-4 py-3 border-b border-[var(--store-border)]/45 bg-[var(--store-surface)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--store-surface-text)] block leading-none">
            Surtido Rápido
          </span>
          <p className="text-xs font-semibold text-[var(--store-text-main)] mt-1 leading-none">
            Arma tu curva por tallas
          </p>
        </div>

        {summary.totalQty > 0 && (
          <button
            type="button"
            onClick={() => setQuantities({})}
            className="text-[11px] font-medium text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw size={11} />
            <span>Limpiar</span>
          </button>
        )}
      </div>

      {/* Selector de Colores / Modelos (Si hay más de 1 grupo) */}
      {colorGroups.length > 1 && (
        <div className="px-4 py-2.5 border-b border-[var(--store-border)]/35 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {colorGroups.map((group) => {
            const selectedCount = getGroupSelectedQty(group.variants)
            const isActive = activeGroup.name === group.name
            const hasHex =
              group.hex && group.hex !== 'transparent' && group.hex !== '#transparent'

            return (
              <button
                key={group.name}
                type="button"
                onClick={() => setActiveGroupName(group.name)}
                className={`h-8 px-3 border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  isSharp ? 'rounded-none font-mono uppercase' : 'rounded-full'
                } ${
                  isActive
                    ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]'
                    : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)]/70 hover:border-[var(--store-text-main)]/50'
                }`}
              >
                {hasHex && (
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                    style={getVariantSwatchStyle(group.hex)}
                  />
                )}
                <span>{group.name}</span>
                {selectedCount > 0 && (
                  <span
                    className={`font-mono text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-[var(--store-primary-text)]'
                        : 'bg-[var(--store-text-main)] text-[var(--store-bg)]'
                    }`}
                  >
                    {selectedCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Filas de Tallas con Steppers */}
      <div className="divide-y divide-[var(--store-border)]/30 max-h-[240px] overflow-y-auto no-scrollbar">
        {activeGroup.variants.map((v) => {
          const stock = Math.max(0, Number(v.stock || 0))
          const qty = quantities[v.id] || 0
          const res = resolveProductWholesalePricing(product, v, wholesaleConfig)
          const isOut = stock <= 0

          return (
            <div
              key={v.id}
              className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                qty > 0 ? 'bg-[var(--store-surface)]' : ''
              } ${isOut ? 'opacity-40' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--store-text-main)] truncate">
                    {v.size || 'Única'}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--store-surface-text)] tabular-nums">
                    {isOut ? 'Agotado' : `${stock} disp.`}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[var(--store-surface-text)] tabular-nums">
                  {formatUSD(res.wholesaleListPrice)} c/u
                </span>
              </div>

              <div
                className={`inline-flex items-center border border-[var(--store-border)]/70 bg-[var(--store-surface)] p-0.5 shrink-0 ${
                  isSharp ? 'rounded-none' : 'rounded-full'
                }`}
              >
                <button
                  type="button"
                  disabled={isOut || qty <= 0}
                  onClick={() => updateVariantQty(v.id, qty - 1, stock)}
                  className="w-7 h-7 flex items-center justify-center text-[var(--store-text-main)] disabled:opacity-25 active:scale-90 transition-transform cursor-pointer"
                  aria-label={`Restar ${v.size}`}
                >
                  <Minus size={12} strokeWidth={2} />
                </button>
                <span className="w-7 text-center font-mono text-xs font-bold text-[var(--store-text-main)] tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  disabled={isOut || qty >= stock}
                  onClick={() => updateVariantQty(v.id, qty + 1, stock)}
                  className="w-7 h-7 flex items-center justify-center text-[var(--store-text-main)] disabled:opacity-25 active:scale-90 transition-transform cursor-pointer"
                  aria-label={`Sumar ${v.size}`}
                >
                  <Plus size={12} strokeWidth={2} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Pie de Confirmación Atómica */}
      <div className="p-3.5 border-t border-[var(--store-border)]/45 bg-[var(--store-surface)] flex flex-col gap-2.5">
        {summary.totalQty > 0 && (
          <div className="flex items-baseline justify-between text-xs px-0.5">
            <span className="text-[var(--store-surface-text)]">
              Subtotal curva ({summary.totalQty} {summary.totalQty === 1 ? 'pza' : 'pzas'})
            </span>
            <div className="text-right">
              <span className="font-mono font-bold text-[var(--store-text-main)] tabular-nums">
                {formatUSD(summary.totalWholesaleList)}
              </span>
              {activeRate > 0 && (
                <span className="text-[10px] font-mono text-[var(--store-surface-text)] ml-1.5 tabular-nums">
                  ({formatVES(summary.totalWholesaleList * activeRate)})
                </span>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={summary.totalQty <= 0}
          onClick={handleCommitCurve}
          className={`w-full h-11 px-4 rounded-[var(--radius-btn)] text-xs font-semibold tracking-wide inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            summary.totalQty > 0
              ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90'
              : 'bg-[var(--store-bg)] text-[var(--store-surface-text)] border border-[var(--store-border)]'
          }`}
        >
          <ShoppingBag size={14} strokeWidth={2} />
          <span>
            {summary.totalQty > 0
              ? `Agregar ${summary.totalQty} ${summary.totalQty === 1 ? 'pieza' : 'piezas'} · ${formatUSD(summary.totalWholesaleList)}`
              : 'Selecciona cantidades por talla'}
          </span>
          {summary.totalQty > 0 &&
            wholesaleConfig.show_retail_comparison &&
            summary.totalSavings > 0 && (
              <span className="text-[10px] font-mono opacity-80 hidden sm:inline">
                (Ahorras {formatUSD(summary.totalSavings)})
              </span>
            )}
        </button>
      </div>
    </div>
  )
}
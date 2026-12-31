'use client'

import React, { useMemo } from 'react'
import { Minus, Plus, RotateCcw, Check } from 'lucide-react'
import { formatUSD } from '@/utils/currency'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'
import {
  resolveProductWholesalePricing,
  type NormalizedWholesaleConfig,
} from '@/utils/wholesale'

interface WholesaleCurvePickerProps {
  product: any
  variants: any[]
  wholesaleConfig: NormalizedWholesaleConfig
  selectedColor: string | null
  onSelectColor: (colorName: string) => void
  quantities: Record<string, number>
  onUpdateQuantity: (variantId: string, nextQty: number, maxStock: number) => void
  onResetQuantities: () => void
  cardStyle?: string
}

export default function WholesaleCurvePicker({
  product,
  variants,
  wholesaleConfig,
  selectedColor,
  onSelectColor,
  quantities,
  onUpdateQuantity,
  onResetQuantities,
  cardStyle = 'standard',
}: WholesaleCurvePickerProps) {
  const isSharp = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'

  const colorGroups = useMemo(() => {
    const map = new Map<
      string,
      { name: string; hex: string; totalStock: number; variants: any[] }
    >()

    variants.forEach((v) => {
      const key = v.color_name || 'Único'
      const stock = Math.max(0, Number(v.stock || 0))
      if (!map.has(key)) {
        map.set(key, {
          name: key,
          hex: v.color_hex || 'transparent',
          totalStock: 0,
          variants: [],
        })
      }
      const group = map.get(key)!
      group.totalStock += stock
      group.variants.push(v)
    })

    return Array.from(map.values()).map((g) => ({
      ...g,
      variants: [...g.variants].sort((a, b) => {
        const aInStock = Number(a.stock || 0) > 0 ? 1 : 0
        const bInStock = Number(b.stock || 0) > 0 ? 1 : 0
        if (aInStock !== bInStock) return bInStock - aInStock
        return String(a.size || '').localeCompare(String(b.size || ''), undefined, {
          numeric: true,
        })
      }),
    }))
  }, [variants])

  const activeGroup = useMemo(() => {
    if (selectedColor) {
      const match = colorGroups.find((g) => g.name === selectedColor && g.totalStock > 0)
      if (match) return match
    }
    return colorGroups.find((g) => g.totalStock > 0) || colorGroups[0] || null
  }, [colorGroups, selectedColor])

  const totalSelectedQty = useMemo(
    () => Object.values(quantities).reduce((sum, q) => sum + Number(q || 0), 0),
    [quantities]
  )

  const targetMinQty = useMemo(() => {
    if (product?.wholesale_active && Number(product?.wholesale_min_qty) > 0) {
      return Number(product.wholesale_min_qty)
    }
    if (wholesaleConfig.active && wholesaleConfig.requirement_type === 'min_items') {
      return wholesaleConfig.min_items
    }
    return null
  }, [product?.wholesale_active, product?.wholesale_min_qty, wholesaleConfig])

  const getGroupSelectedQty = (groupVariants: any[]) =>
    groupVariants.reduce((sum, v) => sum + (quantities[v.id] || 0), 0)

  if (!activeGroup) return null

  const isMinReached = targetMinQty !== null && totalSelectedQty >= targetMinQty

  return (
    <div
      className={`border border-[var(--store-border)]/70 bg-[var(--store-bg)] overflow-hidden ${
        isSharp ? 'rounded-none' : 'rounded-[var(--radius-card)]'
      }`}
    >
      {/* Cabecera Universal + Progreso del Mínimo */}
      <div className="px-4 py-3 border-b border-[var(--store-border)]/45 bg-[var(--store-surface)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--store-surface-text)] block leading-none">
            Pedido al mayor
          </span>
          <p className="text-xs font-semibold text-[var(--store-text-main)] mt-1 leading-none">
            Elige tus cantidades
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {targetMinQty !== null && totalSelectedQty > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold tabular-nums"
              style={{
                color: isMinReached ? 'var(--store-incentive)' : 'var(--store-surface-text)',
              }}
            >
              {isMinReached && <Check size={11} strokeWidth={2.5} />}
              <span>
                {totalSelectedQty}/{targetMinQty} und
              </span>
            </span>
          )}

          {totalSelectedQty > 0 && (
            <button
              type="button"
              onClick={onResetQuantities}
              className="text-[11px] font-medium text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw size={11} />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Selector de Colores / Opciones (Sincronizado con la galería principal) */}
    {/* Selector de Colores / Opciones (Multi-línea sin recortes en móvil) */}
      {colorGroups.length > 1 && (
        <div className="px-4 py-3 border-b border-[var(--store-border)]/35 flex flex-wrap items-center gap-2 max-h-[116px] overflow-y-auto no-scrollbar">
          {colorGroups.map((group) => {
            const selectedCount = getGroupSelectedQty(group.variants)
            const isActive = activeGroup.name === group.name
            const isGroupOut = group.totalStock <= 0
            const hasHex =
              group.hex && group.hex !== 'transparent' && group.hex !== '#transparent'

            return (
              <button
                key={group.name}
                type="button"
                disabled={isGroupOut}
                onClick={() => {
                  if (!isGroupOut) onSelectColor(group.name)
                }}
                title={isGroupOut ? `${group.name} (Agotado)` : group.name}
                className={`h-8 px-3 border text-[11px] font-medium inline-flex items-center gap-2 max-w-full transition-all ${
                  isSharp ? 'rounded-none font-mono uppercase' : 'rounded-full'
                } ${
                  isGroupOut
                    ? 'bg-[var(--store-surface)] text-[var(--store-surface-text)] border-[var(--store-border)]/50 opacity-40 line-through cursor-not-allowed'
                    : isActive
                      ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)] cursor-pointer'
                      : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)]/75 hover:border-[var(--store-text-main)]/50 cursor-pointer'
                }`}
              >
                {hasHex && (
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${
                      isActive
                        ? 'ring-1 ring-white/85 ring-offset-1 ring-offset-[var(--store-primary)]'
                        : 'ring-1 ring-black/15'
                    }`}
                    style={getVariantSwatchStyle(group.hex)}
                  />
                )}
                <span className="capitalize truncate">{group.name}</span>
                {selectedCount > 0 && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center font-mono text-[10px] font-bold rounded-full tabular-nums shrink-0 leading-none ${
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

      {/* Filas de Tallas / Presentaciones (Disponibles primero) */}
      <div className="divide-y divide-[var(--store-border)]/30 max-h-[250px] overflow-y-auto no-scrollbar">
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
                className={`inline-flex items-center border border-[var(--store-border)]/75 bg-[var(--store-surface)] p-0.5 shrink-0 ${
                  isSharp ? 'rounded-none' : 'rounded-full'
                }`}
              >
                <button
                  type="button"
                  disabled={isOut || qty <= 0}
                  onClick={() => onUpdateQuantity(v.id, qty - 1, stock)}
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
                  onClick={() => onUpdateQuantity(v.id, qty + 1, stock)}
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
    </div>
  )
}
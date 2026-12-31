'use client'

import React, { memo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, ShoppingBag, X } from 'lucide-react'
import { formatUSD } from '@/utils/currency'
import { CatalogSortDropdown, type SortOptionValue } from './CatalogToolBar'
import type {
  CatalogMode,
  CartWholesaleSummary,
  NormalizedWholesaleConfig,
} from '@/utils/wholesale'

interface WholesalePortalBarProps {
  catalogMode: CatalogMode
  onModeChange: (mode: CatalogMode) => void
  config: NormalizedWholesaleConfig
  wholesaleCount: number
  summary: CartWholesaleSummary
  cardStyle?: string
  templateId?: string
  selectedCategory?: string
  totalCount?: number
  sortBy?: SortOptionValue
  onSortChange?: (value: SortOptionValue) => void
  onResetCategory?: () => void
  showSort?: boolean
  onOpenBag?: () => void
}

function WholesalePortalBarComponent({
  catalogMode,
  onModeChange,
  config,
  wholesaleCount,
  summary,
  cardStyle = 'standard',
  templateId = 'classic',
  selectedCategory = 'Todos',
  totalCount = 0,
  sortBy = 'featured',
  onSortChange,
  onResetCategory,
  showSort = false,
  onOpenBag,
}: WholesalePortalBarProps) {
  const isWholesale = catalogMode === 'wholesale'
  const isSharp = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'
  const isEditorial = cardStyle === 'editorial'
  const isMono = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'
  const isAllCategories = selectedCategory === 'Todos'

  const ruleSummary = config.active
    ? config.requirement_type === 'min_amount_usd'
      ? `Compra mínima ${formatUSD(config.min_amount_usd)}`
      : `Mínimo ${config.min_items} piezas surtidas`
    : 'Tarifas mayoristas activas'

  const progressLabel =
    summary.requirementType === 'min_amount_usd'
      ? `${formatUSD(summary.current)} / ${formatUSD(summary.target)}`
      : `${summary.current} / ${summary.target} pzas`

  const missingLabel =
    summary.requirementType === 'min_amount_usd'
      ? `Faltan ${formatUSD(summary.missing)}`
      : `Faltan ${summary.missing}`

  const savingsAmount =
    summary.appliedSavingsListUsd > 0
      ? summary.appliedSavingsListUsd
      : summary.projectedSavingsListUsd

  const headingTitle = isAllCategories
    ? config.headline || 'Catálogo Mayorista'
    : selectedCategory

  const displayCount = isWholesale ? totalCount : wholesaleCount

  return (
    <div
      className={`w-full mb-6 md:mb-8 ${
        isWholesale
          ? isBrutalistBorder(cardStyle, templateId)
          : 'pb-4 border-b border-[var(--store-border)]/35'
      }`}
    >
      {/* FILA 1: Switcher Detal | Mayorista + Tracker de Meta (Sin textos duplicados) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Modo de catálogo"
          className={`inline-flex items-center p-1 border border-[var(--store-border)]/70 bg-[var(--store-surface)] w-full sm:w-auto ${
            isSharp ? 'rounded-none' : 'rounded-full'
          }`}
        >
          {(
            [
              { id: 'retail' as CatalogMode, label: 'Detal' },
              { id: 'wholesale' as CatalogMode, label: 'Mayorista' },
            ]
          ).map((tab) => {
            const active = catalogMode === tab.id
            // En Detal mostramos cuántos productos hay al mayor; en Mayorista el conteo ya vive junto al título
            const showTabCount = tab.id === 'wholesale' && !isWholesale

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(tab.id)}
                className={`relative flex-1 sm:flex-none h-9 px-5 sm:px-6 text-xs transition-colors duration-200 cursor-pointer select-none inline-flex items-center justify-center gap-2 ${
                  isSharp ? 'rounded-none font-mono uppercase tracking-wider' : 'rounded-full'
                } ${
                  active
                    ? 'text-[var(--store-primary-text)] font-semibold'
                    : 'text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] font-medium'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="storefront-catalog-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className={`absolute inset-0 bg-[var(--store-primary)] ${
                      isSharp ? 'rounded-none' : 'rounded-full'
                    }`}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2 whitespace-nowrap">
                  <span>{tab.label}</span>
                  {showTabCount && (
                    <span className="text-[10px] font-mono tabular-nums opacity-55">
                      {wholesaleCount}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {/* Derecha: Invitación en Detal / Progreso compacto con barra w-full en Mayorista */}
        {!isWholesale ? (
          <button
            type="button"
            onClick={() => onModeChange('wholesale')}
            className={`group inline-flex items-center justify-between sm:justify-end gap-2 text-xs text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors cursor-pointer ${
              isMono ? 'font-mono text-[11px] uppercase tracking-wider' : ''
            }`}
          >
            <span className="truncate">
              ¿Compras para negocio?{' '}
              <strong className="font-medium text-[var(--store-text-main)] border-b border-[var(--store-text-main)]/35 group-hover:border-[var(--store-text-main)] pb-0.5 transition-colors">
                Ver precios al mayor
              </strong>
            </span>
            <ArrowRight
              size={13}
              strokeWidth={1.75}
              className="shrink-0 text-[var(--store-text-main)] group-hover:translate-x-0.5 transition-transform"
            />
          </button>
        ) : (
          config.active && (
            <button
              type="button"
              onClick={onOpenBag}
              className={`group flex items-center justify-between gap-3.5 h-11 px-4 border border-[var(--store-border)]/70 bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/45 transition-all cursor-pointer w-full sm:w-auto sm:min-w-[190px] ${
                isSharp ? 'rounded-none' : 'rounded-full'
              }`}
            >
              <div className="flex flex-col justify-center flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] leading-none whitespace-nowrap">
                  {summary.isGlobalUnlocked ? (
                    <>
                      <Check
                        size={12}
                        strokeWidth={2.5}
                        style={{ color: 'var(--store-incentive)' }}
                        className="shrink-0"
                      />
                      <span className="font-semibold text-[var(--store-text-main)]">
                        Tarifa activa
                      </span>
                      {savingsAmount > 0 && (
                        <span
                          style={{ color: 'var(--store-incentive)' }}
                          className="font-mono font-semibold tabular-nums"
                        >
                          -{formatUSD(savingsAmount)}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="font-mono font-semibold text-[var(--store-text-main)] tabular-nums">
                        {progressLabel}
                      </span>
                      {summary.current > 0 && (
                        <>
                          <span className="text-[var(--store-surface-text)] opacity-50">·</span>
                          <span className="text-[var(--store-surface-text)] tabular-nums">
                            {missingLabel}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>

                {/* Barra w-full alineada milimétricamente con el ancho real del texto */}
                <div className="w-full h-[2px] bg-[var(--store-border)]/60 rounded-full overflow-hidden mt-1.5">
                  <motion.div
                    initial={false}
                    animate={{ width: `${summary.progressPct}%` }}
                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                    style={{
                      backgroundColor: summary.isGlobalUnlocked
                        ? 'var(--store-incentive)'
                        : 'var(--store-primary)',
                    }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>

              <ShoppingBag
                size={15}
                strokeWidth={1.75}
                className="text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors shrink-0"
              />
            </button>
          )
        )}
      </div>

      {/* FILA 2 (UNIFICADA): Título Único + Conteo + Condición + Ordenar en el mismo eje */}
      <AnimatePresence initial={false}>
        {isWholesale && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-visible"
          >
          <div className="pt-5 md:pt-6 space-y-2.5 md:space-y-1.5">
              {/* Banda 1: Kicker + Título íntegro a ancho completo (Cero puntos suspensivos) */}
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--store-surface-text)] block leading-none">
                  {isAllCategories ? 'Precios publicados' : config.headline || 'Catálogo Mayorista'}
                </span>

                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1">
                  <h2
                    className={`text-xl sm:text-2xl md:text-[28px] leading-tight tracking-[-0.025em] text-[var(--store-text-main)] ${
                      isEditorial
                        ? 'font-heading font-normal'
                        : isMono
                          ? 'font-mono font-bold uppercase'
                          : 'font-semibold'
                    }`}
                  >
                    {headingTitle}
                  </h2>

                  {displayCount > 0 && (
                    <span
                      className={`shrink-0 inline-flex items-center justify-center font-mono tabular-nums leading-none ${
                        isMono
                          ? 'text-[10px] font-bold px-2 py-1 bg-[var(--store-surface)] text-[var(--store-text-main)] border border-[var(--store-border)] rounded-none'
                          : 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--store-surface)] text-[var(--store-surface-text)] border border-[var(--store-border)]/60'
                      }`}
                    >
                      {displayCount}
                    </span>
                  )}

                  {!isAllCategories && onResetCategory && (
                    <button
                      type="button"
                      onClick={onResetCategory}
                      className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors cursor-pointer"
                    >
                      <X size={12} strokeWidth={2.2} />
                      <span className="underline underline-offset-4">Ver todo</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Banda 2: Regla de compra a la izquierda + Ordenamiento a la derecha */}
              <div className="flex items-center justify-between gap-3 pt-0.5">
                <p className="text-xs text-[var(--store-surface-text)] leading-snug min-w-0 flex-1">
                  <span className="font-medium text-[var(--store-text-main)]/85">{ruleSummary}</span>
                  {config.conditions_note && (
                    <>
                      <span className="opacity-35 mx-1.5">·</span>
                      <span>{config.conditions_note}</span>
                    </>
                  )}
                </p>

                {showSort && onSortChange && (
                  <div className="shrink-0">
                    <CatalogSortDropdown
                      sortBy={sortBy}
                      onSortChange={onSortChange}
                      cardStyle={cardStyle}
                      templateId={templateId}
                    />
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function isBrutalistBorder(cardStyle: string, templateId: string) {
  if (templateId === 'streetwear_bold' || cardStyle === 'brutalist') {
    return 'pb-4 md:pb-5 border-b-2 border-[var(--store-border)]'
  }
  if (templateId === 'hardware_dense' || cardStyle === 'dense_hardware') {
    return 'pb-4 md:pb-5 border-b border-[var(--store-border)]'
  }
  return 'pb-4 md:pb-5 border-b border-[var(--store-border)]/50'
}

export default memo(WholesalePortalBarComponent)
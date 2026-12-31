'use client'

import React, { memo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, ShoppingBag } from 'lucide-react'
import { formatUSD } from '@/utils/currency'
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
  onOpenBag?: () => void
}

function WholesalePortalBarComponent({
  catalogMode,
  onModeChange,
  config,
  wholesaleCount,
  summary,
  cardStyle = 'standard',
  onOpenBag,
}: WholesalePortalBarProps) {
  const isWholesale = catalogMode === 'wholesale'
  const isSharp = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'
  const isEditorial = cardStyle === 'editorial'
  const isMono = cardStyle === 'brutalist' || cardStyle === 'dense_hardware'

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
      : `Faltan ${summary.missing} ${summary.missing === 1 ? 'pieza' : 'piezas'}`

  const savingsAmount =
    summary.appliedSavingsListUsd > 0
      ? summary.appliedSavingsListUsd
      : summary.projectedSavingsListUsd

  return (
    <div
      className={`w-full mb-7 md:mb-9 ${
        isWholesale ? 'pb-5 md:pb-6 border-b border-[var(--store-border)]/50' : 'pb-4 border-b border-[var(--store-border)]/35'
      }`}
    >
      {/* Fila Principal: Segmented Control Escultórico + Señal Contextual */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        {/* Tactile Mode Switcher (Framer Spring) */}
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
                  {tab.id === 'wholesale' && (
                    <span
                      className={`text-[10px] font-mono tabular-nums transition-opacity ${
                        active ? 'opacity-80' : 'opacity-55'
                      }`}
                    >
                      {wholesaleCount}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {/* Lado Derecho: Invitación discreta en Detal / Progreso vivo en Mayorista */}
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
              className={`group flex items-center justify-between sm:justify-end gap-3.5 px-4 py-2 border border-[var(--store-border)]/70 bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/50 transition-all cursor-pointer ${
                isSharp ? 'rounded-none' : 'rounded-full'
              }`}
            >
              <div className="flex flex-col items-start sm:items-end min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] leading-none">
                  {summary.isGlobalUnlocked ? (
                    <>
                      <Check
                        size={12}
                        strokeWidth={2.5}
                        style={{ color: 'var(--store-incentive)' }}
                        className="shrink-0"
                      />
                      <span className="font-semibold text-[var(--store-text-main)]">
                        Tarifa mayorista activa
                      </span>
                      {savingsAmount > 0 && (
                        <span
                          style={{ color: 'var(--store-incentive)' }}
                          className="font-mono font-semibold tabular-nums"
                        >
                          (-{formatUSD(savingsAmount)})
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="font-mono font-semibold text-[var(--store-text-main)] tabular-nums">
                        {progressLabel}
                      </span>
                      <span className="text-[var(--store-surface-text)]">·</span>
                      <span className="text-[var(--store-surface-text)] truncate">
                        {summary.current === 0 ? ruleSummary : missingLabel}
                      </span>
                    </>
                  )}
                </div>

                {/* Hairline Progress Bar */}
                <div className="w-full sm:w-44 h-[2px] bg-[var(--store-border)]/60 rounded-full overflow-hidden mt-1.5">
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
                size={14}
                strokeWidth={1.75}
                className="text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors shrink-0"
              />
            </button>
          )
        )}
      </div>

      {/* Cinta Editorial Contextual al estar en Modo Mayorista */}
      <AnimatePresence initial={false}>
        {isWholesale && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-5 flex flex-col md:flex-row md:items-end justify-between gap-2.5">
              <div className="space-y-1 min-w-0">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--store-surface-text)] block">
                  Portal Mayorista · Precios Publicados
                </span>
                <h2
                  className={`text-2xl md:text-[28px] leading-tight tracking-[-0.025em] text-[var(--store-text-main)] ${
                    isEditorial
                      ? 'font-heading font-normal'
                      : isMono
                        ? 'font-mono font-bold uppercase'
                        : 'font-medium'
                  }`}
                >
                  {config.headline || 'Catálogo Mayorista'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--store-surface-text)] md:text-right">
                <span className="font-medium text-[var(--store-text-main)]">{ruleSummary}</span>
                {config.conditions_note && (
                  <>
                    <span className="opacity-35">·</span>
                    <span className="leading-snug">{config.conditions_note}</span>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default memo(WholesalePortalBarComponent)
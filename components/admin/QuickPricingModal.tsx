'use client'

import { useState, useMemo } from 'react'
import {
    X,
    DollarSign,
    AlertTriangle,
    Loader2,
    Save,
    Percent,
    Layers,
    Box,
    Check,
    RotateCcw
} from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import Image from 'next/image'
import Swal from 'sweetalert2'
import { getSupabase } from '@/lib/supabase-client'
import { getOptimizedUrl } from '@/utils/cdn'
import { NumberInput } from '@/components/NumberInput'
import { revalidateStoreCache } from '@/app/admin/actions'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'

export interface QuickPricingVariantNode {
    variantId: string
    color: string
    hex: string
    size: string
    sku: string | null
    stock: number
    image: string | null
    overridePrice: number | null
    overridePenalty: number | null
    overrideCompareAt: number | null
    overrideCost: number | null
}

export interface QuickPricingProductPayload {
    productId: string
    name: string
    category: string
    image: string | null
    basePrice: number
    basePenalty: number
    baseCompareAt: number | null
    baseCost: number | null
    isTaxExempt: boolean
    wholesaleActive: boolean
    wholesaleMinQty: number
    wholesaleDiscountPct: number
    variants: QuickPricingVariantNode[]
    activeCampaign: {
        id: string
        title: string
        promo_type: string
        discount_percentage: number
        bogo_buy: number
        bogo_pay: number
    } | null
}

export interface QuickPricingStoreContext {
    storeId: string
    storeSlug?: string
    currency: 'usd' | 'eur'
    activeRate: number
    rateLabel: string
    fiscalProfile: string
    defaultTaxPercentage: number
    wholesaleConfig: { active?: boolean; min_items?: number; discount_percentage?: number } | null
    affiliateConfig: { active?: boolean; buyer_discount_pct?: number; global_commission_pct?: number } | null
}

export interface QuickPricingSaveResult {
    productId: string
    basePrice: number
    basePenalty: number
    baseCompareAt: number | null
    baseCost: number | null
    wholesaleActive: boolean
    wholesaleDiscountPct: number
    updatedVariants: QuickPricingVariantNode[]
}

interface QuickPricingModalProps {
    product: QuickPricingProductPayload
    initialVariantId: string | null
    storeContext: QuickPricingStoreContext
    onClose: () => void
    onSaved: (result: QuickPricingSaveResult) => void
}

const sanitizeOverrideNum = (val: number | '' | null | undefined): number | null => {
    if (val === '' || val === null || val === undefined) return null
    const num = Number(val)
    if (isNaN(num) || num <= 0) return null
    return Number(num.toFixed(2))
}

export default function QuickPricingModal({
    product,
    initialVariantId,
    storeContext,
    onClose,
    onSaved
}: QuickPricingModalProps) {
    const supabase = getSupabase()
    const hasVariants = product.variants.length > 0

    // Si el producto tiene variantes, permitimos alternar entre "Precio General (Todas)" y "Por Variante (Talla/Color)"
    const [editScope, setEditScope] = useState<'base' | 'variant'>('base')
    const [activeVariantId, setActiveVariantId] = useState<string>(
        initialVariantId || (product.variants[0]?.variantId ?? '')
    )

    // Estado borrador del Producto Base
    const [baseDraft, setBaseDraft] = useState({
        price: (product.basePrice || '') as number | '',
        penalty: (product.basePenalty || '') as number | '',
        compareAt: (product.baseCompareAt || '') as number | '',
        cost: (product.baseCost !== null && product.baseCost > 0 ? product.baseCost : '') as number | '',
        wholesaleActive: product.wholesaleActive,
        wholesaleDiscountPct: product.wholesaleDiscountPct
    })

    // Estado borrador de todas las Variantes del producto
    const [variantsDraft, setVariantsDraft] = useState<QuickPricingVariantNode[]>(() =>
        product.variants.map(v => ({ ...v }))
    )

    // Opción para limpiar overrides individuales cuando el usuario edita el Precio/Costo General
    const [resetOverridesOnBaseSave, setResetOverridesOnBaseSave] = useState(false)

    const [activePriceHelp, setActivePriceHelp] = useState<'base' | 'penalty' | 'compare' | null>(null)
    const [openWhatToDoId, setOpenWhatToDoId] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    const updateBaseField = (field: 'price' | 'penalty' | 'compareAt' | 'cost', val: number | '') => {
        setBaseDraft(prev => ({ ...prev, [field]: val }))
    }

    const updateVariantField = (
        vId: string,
        field: 'overridePrice' | 'overridePenalty' | 'overrideCompareAt' | 'overrideCost',
        val: number | '' | null
    ) => {
        const sanitized = field === 'overridePenalty'
            ? (val === '' || val === null || val === undefined || isNaN(Number(val)) || Number(val) < 0 ? null : Number(Number(val).toFixed(2)))
            : sanitizeOverrideNum(val)

        setVariantsDraft(prev =>
            prev.map(v => (v.variantId === vId ? { ...v, [field]: sanitized } : v))
        )
    }

    const applyVariantToColorGroup = (sourceVariant: QuickPricingVariantNode) => {
        setVariantsDraft(prev =>
            prev.map(v => {
                if (v.color !== sourceVariant.color) return v
                return {
                    ...v,
                    overridePrice: sourceVariant.overridePrice,
                    overridePenalty: sourceVariant.overridePenalty,
                    overrideCompareAt: sourceVariant.overrideCompareAt,
                    overrideCost: sourceVariant.overrideCost
                }
            })
        )
        const Toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 1600,
            customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
        })
        Toast.fire({ icon: 'success', title: `Aplicado a todas las tallas de "${sourceVariant.color}"` })
    }

    // 💎 MOTOR MATEMÁTICO CENTRAL (100% IDÉNTICO A PRODUCTEDITOR.TSX)
    const math = useMemo(() => {
        const cashPrice = Number(baseDraft.price) || 0
        const markup = Number(baseDraft.penalty) || 0
        const listPrice = Number((cashPrice + markup).toFixed(2))
        const rawCompareAt = Number(baseDraft.compareAt) || 0

        const rawCostNum = Number(baseDraft.cost)
        const hasCost = baseDraft.cost !== '' && baseDraft.cost !== null && baseDraft.cost !== undefined && !isNaN(rawCostNum) && rawCostNum > 0
        const unitCost = hasCost ? Number(rawCostNum.toFixed(2)) : null

        const isCompareAtValid = rawCompareAt > listPrice && listPrice > 0
        const isCompareAtInvalid = rawCompareAt > 0 && rawCompareAt <= listPrice
        const suggestedCompareAt = Math.ceil(listPrice * 1.15)

        const bestActiveCampaign = product.activeCampaign
        const campaignDiscountPct =
            bestActiveCampaign && bestActiveCampaign.promo_type === 'percentage' && Number(bestActiveCampaign.discount_percentage) > 0
                ? Number(bestActiveCampaign.discount_percentage)
                : 0

        const bogoEffectiveDiscountPct =
            bestActiveCampaign && bestActiveCampaign.promo_type === 'bogo' && Number(bestActiveCampaign.bogo_buy) > 0 && Number(bestActiveCampaign.bogo_pay) > 0 && Number(bestActiveCampaign.bogo_buy) > Number(bestActiveCampaign.bogo_pay)
                ? Number((((Number(bestActiveCampaign.bogo_buy) - Number(bestActiveCampaign.bogo_pay)) / Number(bestActiveCampaign.bogo_buy)) * 100).toFixed(2))
                : 0

        const hasCampaignOverride = campaignDiscountPct > 0
        const finalStoreListPrice = hasCampaignOverride
            ? Number((listPrice * (1 - campaignDiscountPct / 100)).toFixed(2))
            : listPrice
        const finalStoreCashPrice = hasCampaignOverride
            ? Number((cashPrice * (1 - campaignDiscountPct / 100)).toFixed(2))
            : cashPrice
        const finalStoreCompareAt = hasCampaignOverride
            ? listPrice
            : (isCompareAtValid ? rawCompareAt : 0)

        const promoDiscountPercent = hasCampaignOverride
            ? Math.round(campaignDiscountPct)
            : (isCompareAtValid ? Math.round(((rawCompareAt - listPrice) / rawCompareAt) * 100) : 0)

        const effectiveFxSavings = Number((finalStoreListPrice - finalStoreCashPrice).toFixed(2))
        const discountPercent = finalStoreListPrice > 0 ? Math.round((effectiveFxSavings / finalStoreListPrice) * 100) : 0
        const refBs = finalStoreListPrice * storeContext.activeRate

        const isTaxableStore = storeContext.fiscalProfile === 'ordinary' || storeContext.fiscalProfile === 'special'
        const netProfitCash = unitCost !== null ? Number((cashPrice - unitCost).toFixed(2)) : null
        const grossMarginCashPct = unitCost !== null && cashPrice > 0
            ? Number((((cashPrice - unitCost) / cashPrice) * 100).toFixed(1))
            : null

        interface ErosionScenario {
            id: string
            title: string
            summary: string
            whatToDo: string
            suggestedBasePrice: number | null
            suggestedWholesalePct?: number | null
            netRevenueUsd: number
            profitUsd: number
            marginPct: number
            status: 'loss' | 'critical' | 'healthy'
        }

        const erosionScenarios: ErosionScenario[] = []

        if (unitCost !== null && cashPrice > 0) {
            const safeBasePrice20 = Math.ceil(unitCost / 0.8)

            if (cashPrice < unitCost) {
                const lossUsd = Number((unitCost - cashPrice).toFixed(2))
                erosionScenarios.push({
                    id: 'base_cash_loss',
                    title: 'Tu precio de venta es menor a tu costo',
                    summary: `Lo vendes en $${cashPrice.toFixed(2)}, pero a ti te cuesta $${unitCost.toFixed(2)}. Pierdes $${lossUsd.toFixed(2)} en cada venta.`,
                    whatToDo: `Para no perder dinero, sube el "1. Precio de Venta" por encima de $${unitCost.toFixed(2)} (por ejemplo a $${safeBasePrice20.toFixed(2)} para ganar un 20% libre), o revisa si escribiste mal el costo.`,
                    suggestedBasePrice: safeBasePrice20,
                    netRevenueUsd: cashPrice,
                    profitUsd: -lossUsd,
                    marginPct: -100,
                    status: 'loss'
                })
            } else {
                const checkDiscountChannel = (
                    id: string,
                    title: string,
                    discountDesc: string,
                    netRev: number,
                    whatToDo: string,
                    minSafeBasePrice: number | null = null,
                    safeWholesalePct: number | null = null
                ) => {
                    const cleanRev = Number(netRev.toFixed(2))
                    const prof = Number((cleanRev - unitCost).toFixed(2))
                    const marg = cleanRev > 0 ? Number(((prof / cleanRev) * 100).toFixed(1)) : -100
                    if (cleanRev < unitCost) {
                        erosionScenarios.push({
                            id,
                            title,
                            summary: `Con ${discountDesc}, recibes $${cleanRev.toFixed(2)} y pierdes $${Math.abs(prof).toFixed(2)} por unidad (tu costo es $${unitCost.toFixed(2)}).`,
                            whatToDo,
                            suggestedBasePrice: minSafeBasePrice,
                            suggestedWholesalePct: safeWholesalePct,
                            netRevenueUsd: cleanRev,
                            profitUsd: prof,
                            marginPct: marg,
                            status: 'loss'
                        })
                    }
                }

                if (bestActiveCampaign) {
                    if (campaignDiscountPct > 0) {
                        const neededBase = Math.ceil(unitCost / (1 - campaignDiscountPct / 100))
                        checkDiscountChannel(
                            'active_campaign',
                            `Pérdida en campaña "${bestActiveCampaign.title}"`,
                            `el descuento de -${campaignDiscountPct}%`,
                            finalStoreCashPrice,
                            `El descuento de esta campaña (-${campaignDiscountPct}%) supera tu margen de ganancia. Sube el Precio de Venta al menos a $${neededBase.toFixed(2)} o excluye el producto desde Campañas.`,
                            neededBase
                        )
                    } else if (bogoEffectiveDiscountPct > 0) {
                        const bogoUnitRev = cashPrice * (Number(bestActiveCampaign.bogo_pay) / Number(bestActiveCampaign.bogo_buy))
                        const neededBase = Math.ceil(unitCost * (Number(bestActiveCampaign.bogo_buy) / Number(bestActiveCampaign.bogo_pay)))
                        checkDiscountChannel(
                            'active_bogo',
                            `Pérdida en promoción ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay} "${bestActiveCampaign.title}"`,
                            `la promoción ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay}`,
                            bogoUnitRev,
                            `En un ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay} entregas ${bestActiveCampaign.bogo_buy} unidades pero cobras ${bestActiveCampaign.bogo_pay}. Sube su Precio de Venta por encima de $${neededBase.toFixed(2)}.`,
                            neededBase
                        )
                    }
                }

                const isIndividualWholesale = baseDraft.wholesaleActive && Number(baseDraft.wholesaleDiscountPct) > 0
                const isGlobalWholesale = !baseDraft.wholesaleActive && Boolean(storeContext.wholesaleConfig?.active) && Number(storeContext.wholesaleConfig?.discount_percentage) > 0
                const activeWholesalePct = isIndividualWholesale
                    ? Number(baseDraft.wholesaleDiscountPct)
                    : isGlobalWholesale
                        ? Number(storeContext.wholesaleConfig?.discount_percentage)
                        : 0

                if (activeWholesalePct > 0 && activeWholesalePct < 100) {
                    const wholesaleRev = cashPrice * (1 - activeWholesalePct / 100)
                    const maxSafePct = Math.max(0, Math.floor(((cashPrice - unitCost) / cashPrice) * 100))
                    const recommendedSafeWholesalePct = Math.max(5, Math.min(15, Math.floor(maxSafePct * 0.7)))
                    checkDiscountChannel(
                        'wholesale',
                        isIndividualWholesale ? 'Pérdida en tu Regla Mayorista Individual' : 'Pérdida con tu Descuento Mayorista Global',
                        `tu descuento al mayor de -${activeWholesalePct}%`,
                        wholesaleRev,
                        isIndividualWholesale
                            ? `Con tu precio actual ($${cashPrice.toFixed(2)}) y costo ($${unitCost.toFixed(2)}), el descuento al mayor máximo sin perder dinero es ${maxSafePct}%. Toca el botón para bajarlo a un ${recommendedSafeWholesalePct}% seguro.`
                            : `Tienes un descuento al mayor global de -${activeWholesalePct}% en tu tienda. Toca el botón para asignarle a este producto una regla individual segura del ${recommendedSafeWholesalePct}%.`,
                        null,
                        recommendedSafeWholesalePct
                    )
                }

                if (storeContext.affiliateConfig?.active) {
                    const buyerDisc = Number(storeContext.affiliateConfig.buyer_discount_pct || 0)
                    const commPct = Number(storeContext.affiliateConfig.global_commission_pct || 0)
                    if (buyerDisc + commPct > 0) {
                        const pricePaidByBuyer = cashPrice * (1 - buyerDisc / 100)
                        const commissionUsd = pricePaidByBuyer * (commPct / 100)
                        const netAfterAffiliate = pricePaidByBuyer - commissionUsd
                        checkDiscountChannel(
                            'affiliate',
                            'Pérdida en ventas con Código de Afiliado',
                            `el -${buyerDisc}% al cliente y -${commPct}% de comisión al promotor`,
                            netAfterAffiliate,
                            `Cuando venden con código de afiliado se descuenta un ${buyerDisc}% al comprador y pagas ${commPct}% de comisión. Sube ligeramente el Precio de Venta.`
                        )
                    }
                }
            }
        }

        const variantsBelowCost = hasVariants && !resetOverridesOnBaseSave
            ? variantsDraft.filter(v => {
                const vPrice = v.overridePrice !== null && v.overridePrice > 0 ? v.overridePrice : cashPrice
                const vCost = v.overrideCost !== null && v.overrideCost > 0 ? v.overrideCost : unitCost
                return vCost !== null && vPrice > 0 && vPrice < vCost
            })
            : []

        const variantsWithCustomValues = hasVariants
            ? variantsDraft.filter(v =>
                (v.overridePrice !== null && v.overridePrice > 0) ||
                (v.overrideCost !== null && v.overrideCost > 0) ||
                (v.overrideCompareAt !== null && v.overrideCompareAt > 0) ||
                (v.overridePenalty !== null)
            )
            : []

        return {
            cashPrice,
            markup,
            listPrice,
            rawCompareAt,
            hasCost,
            unitCost,
            isCompareAtValid,
            isCompareAtInvalid,
            suggestedCompareAt,
            hasCampaignOverride,
            campaignDiscountPct,
            bogoEffectiveDiscountPct,
            finalStoreListPrice,
            finalStoreCashPrice,
            finalStoreCompareAt,
            effectiveFxSavings,
            promoDiscountPercent,
            discountPercent,
            refBs,
            isTaxableStore,
            netProfitCash,
            grossMarginCashPct,
            lossScenarios: erosionScenarios,
            variantsBelowCost,
            variantsWithCustomValues
        }
    }, [baseDraft, product.activeCampaign, storeContext, hasVariants, variantsDraft, resetOverridesOnBaseSave])

    const activeVariant = useMemo(
        () => variantsDraft.find(v => v.variantId === activeVariantId) || variantsDraft[0] || null,
        [variantsDraft, activeVariantId]
    )

    // Matemática individual de la variante activa cuando editScope === 'variant'
    const vMath = useMemo(() => {
        if (!activeVariant) return null
        const hasCustomPrice = activeVariant.overridePrice !== null && activeVariant.overridePrice > 0
        const hasCustomPenalty = activeVariant.overridePenalty !== null && activeVariant.overridePenalty !== undefined
        const hasCustomCompare = activeVariant.overrideCompareAt !== null && activeVariant.overrideCompareAt > 0
        const hasCustomCost = activeVariant.overrideCost !== null && activeVariant.overrideCost > 0

        const vCashPrice = hasCustomPrice ? Number(activeVariant.overridePrice) : math.cashPrice
        const vMarkup = hasCustomPenalty ? Number(activeVariant.overridePenalty) : math.markup
        const vListPrice = Number((vCashPrice + vMarkup).toFixed(2))
        const vCompareAt = hasCustomCompare ? Number(activeVariant.overrideCompareAt) : math.rawCompareAt

        const vIsCompareValid = vCompareAt > vListPrice && vListPrice > 0
        const vIsCompareInvalid = vCompareAt > 0 && vCompareAt <= vListPrice && (hasCustomCompare || hasCustomPrice || hasCustomPenalty)
        const vSuggestedCompareAt = Math.ceil(vListPrice * 1.15)
        const vPromoPct = vIsCompareValid ? Math.round(((vCompareAt - vListPrice) / vCompareAt) * 100) : 0

        const vUnitCost = hasCustomCost ? Number(activeVariant.overrideCost) : math.unitCost
        const vNetProfit = vUnitCost !== null && vCashPrice > 0 ? Number((vCashPrice - vUnitCost).toFixed(2)) : null
        const vMarginPct = vUnitCost !== null && vCashPrice > 0 ? Number((((vCashPrice - vUnitCost) / vCashPrice) * 100).toFixed(1)) : null
        const vSafePrice20 = vUnitCost !== null ? Math.ceil(vUnitCost / 0.8) : null

        const activeWholesalePct = baseDraft.wholesaleActive && Number(baseDraft.wholesaleDiscountPct) > 0
            ? Number(baseDraft.wholesaleDiscountPct)
            : (!baseDraft.wholesaleActive && storeContext.wholesaleConfig?.active && Number(storeContext.wholesaleConfig?.discount_percentage) > 0)
                ? Number(storeContext.wholesaleConfig.discount_percentage)
                : 0
        const maxDiscOnVarPct = Math.max(math.campaignDiscountPct, math.bogoEffectiveDiscountPct, activeWholesalePct)
        const vDiscountedRev = Number((vCashPrice * (1 - maxDiscOnVarPct / 100)).toFixed(2))
        const vHasDiscountLoss = vUnitCost !== null && vCashPrice >= vUnitCost && maxDiscOnVarPct > 0 && vDiscountedRev < vUnitCost
        const vDiscountLossUsd = vHasDiscountLoss && vUnitCost !== null ? Number((vUnitCost - vDiscountedRev).toFixed(2)) : 0

        const sameColorCount = variantsDraft.filter(v => v.color === activeVariant.color).length

        return {
            hasCustomPrice,
            hasCustomPenalty,
            hasCustomCompare,
            hasCustomCost,
            vCashPrice,
            vMarkup,
            vListPrice,
            vCompareAt,
            vIsCompareValid,
            vIsCompareInvalid,
            vSuggestedCompareAt,
            vPromoPct,
            vUnitCost,
            vNetProfit,
            vMarginPct,
            vSafePrice20,
            maxDiscOnVarPct,
            vDiscountedRev,
            vHasDiscountLoss,
            vDiscountLossUsd,
            sameColorCount
        }
    }, [activeVariant, math, baseDraft, storeContext, variantsDraft])

    const handleSaveAll = async () => {
        const priceNum = Number(baseDraft.price)
        if (String(baseDraft.price).trim() === '' || isNaN(priceNum) || priceNum < 0) {
            return Swal.fire({
                title: 'Precio Inválido',
                text: 'El precio de venta no puede ser negativo.',
                icon: 'warning',
                confirmButtonColor: '#171717'
            })
        }

        let resolvedBaseCompareAt = baseDraft.compareAt !== '' && Number(baseDraft.compareAt) > 0
            ? Number(baseDraft.compareAt)
            : null

        if (math.isCompareAtInvalid) {
            resolvedBaseCompareAt = math.suggestedCompareAt
        }

        const resolvedBaseCost = math.hasCost ? math.unitCost : null

        setSaving(true)
        try {
            // 1. Actualizar Producto Padre
            const { error: prodError } = await supabase
                .from('products')
                .update({
                    usd_cash_price: Number(priceNum.toFixed(2)),
                    usd_penalty: Number((Number(baseDraft.penalty) || 0).toFixed(2)),
                    compare_at_usd: resolvedBaseCompareAt,
                    cost_usd: resolvedBaseCost,
                    wholesale_active: baseDraft.wholesaleActive,
                    wholesale_discount_pct: baseDraft.wholesaleDiscountPct
                })
                .eq('id', product.productId)

            if (prodError) throw prodError

            // 2. Actualizar Variantes si existen
            let finalVariants: QuickPricingVariantNode[] = variantsDraft

            if (hasVariants) {
                if (resetOverridesOnBaseSave) {
                    const { error: resetErr } = await supabase
                        .from('product_variants')
                        .update({
                            override_usd_price: null,
                            override_usd_penalty: null,
                            override_compare_at_usd: null,
                            override_cost_usd: null
                        })
                        .eq('product_id', product.productId)

                    if (resetErr) throw resetErr

                    finalVariants = variantsDraft.map(v => ({
                        ...v,
                        overridePrice: null,
                        overridePenalty: null,
                        overrideCompareAt: null,
                        overrideCost: null
                    }))
                } else {
                    // Persistimos únicamente las variantes cuyos overrides cambiaron respecto al estado inicial
                    const changedVariants = variantsDraft.filter((draftV, idx) => {
                        const orig = product.variants[idx]
                        if (!orig) return true
                        return (
                            draftV.overridePrice !== orig.overridePrice ||
                            draftV.overridePenalty !== orig.overridePenalty ||
                            draftV.overrideCompareAt !== orig.overrideCompareAt ||
                            draftV.overrideCost !== orig.overrideCost
                        )
                    })

                    if (changedVariants.length > 0) {
                        await Promise.all(
                            changedVariants.map(v =>
                                supabase
                                    .from('product_variants')
                                    .update({
                                        override_usd_price: v.overridePrice,
                                        override_usd_penalty: v.overridePenalty,
                                        override_compare_at_usd: v.overrideCompareAt,
                                        override_cost_usd: v.overrideCost
                                    })
                                    .eq('id', v.variantId)
                            )
                        )
                    }
                }
            }

            await revalidateStoreCache(storeContext.storeSlug, storeContext.storeId)

            onSaved({
                productId: product.productId,
                basePrice: Number(priceNum.toFixed(2)),
                basePenalty: Number((Number(baseDraft.penalty) || 0).toFixed(2)),
                baseCompareAt: resolvedBaseCompareAt,
                baseCost: resolvedBaseCost,
                wholesaleActive: baseDraft.wholesaleActive,
                wholesaleDiscountPct: baseDraft.wholesaleDiscountPct,
                updatedVariants: finalVariants
            })
        } catch (err: any) {
            Swal.fire({
                title: 'Error',
                text: err?.message || 'No se pudieron guardar los precios.',
                icon: 'error',
                confirmButtonColor: '#171717'
            })
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
            {/* Backdrop ligero GPU-friendly */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 bg-neutral-950/40 backdrop-blur-xs"
                onClick={() => !saving && onClose()}
            />

            {/* Contenedor Modal (Bottom Sheet en Mobile · Modal Ejecutivo en Desktop) */}
            <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.99 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full max-w-3xl bg-[#FAFAFC] rounded-t-2xl sm:rounded-2xl border border-neutral-200/80 shadow-[0_24px_60px_rgba(0,0,0,0.18)] flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden z-10 will-change-transform"
            >
                {/* CABECERA STICKY DEL MODAL */}
                <div className="px-4 sm:px-6 py-4 bg-white border-b border-neutral-200/70 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200/70 overflow-hidden shrink-0 relative flex items-center justify-center">
                            {product.image ? (
                                <Image src={getOptimizedUrl(product.image)} alt={product.name} fill sizes="40px" className="object-cover" />
                            ) : (
                                <DollarSign size={16} className="text-neutral-400" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h3 className="font-bold text-sm text-neutral-950 truncate">{product.name}</h3>
                                <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200/70 font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-600 shrink-0">
                                    {hasVariants ? `${product.variants.length} Variantes` : 'Producto Único'}
                                </span>
                            </div>
                            <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                Configuración rápida de precio, margen operativo, oferta y costo unitario
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="p-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-500 hover:text-neutral-950 transition-colors cursor-pointer shrink-0"
                    >
                        <X size={16} strokeWidth={2.2} />
                    </button>
                </div>

                {/* SELECTOR DE ALCANCE POLIMÓRFICO (Solo si el producto tiene Variantes) */}
                {hasVariants && (
                    <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-neutral-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                        <span className="text-[11px] font-bold text-neutral-700">
                            ¿Dónde deseas aplicar los precios y el costo?
                        </span>
                        <div className="flex bg-neutral-100 p-0.5 rounded-xl border border-neutral-200/70">
                            <button
                                type="button"
                                onClick={() => setEditScope('base')}
                                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                    editScope === 'base'
                                        ? 'bg-white text-neutral-950 shadow-2xs border border-neutral-200/60'
                                        : 'text-neutral-500 hover:text-neutral-900'
                                }`}
                            >
                                <Layers size={12} />
                                <span>Todo el producto ({product.variants.length})</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditScope('variant')}
                                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                    editScope === 'variant'
                                        ? 'bg-white text-neutral-950 shadow-2xs border border-neutral-200/60'
                                        : 'text-neutral-500 hover:text-neutral-900'
                                }`}
                            >
                                <Box size={12} />
                                <span>Por Talla / Variante</span>
                                {math.variantsBelowCost.length > 0 && (
                                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                                )}
                            </button>
                        </div>
                    </div>
                )}

                {/* CUERPO SCROLLEABLE DEL MODAL */}
                <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 no-scrollbar">

                    {editScope === 'base' ? (
                        /* =========================================================================
                           MODO 1: PRECIO Y COSTO GENERAL DEL PRODUCTO (APLICABLE A TODO EL ARTÍCULO)
                           ========================================================================= */
                        <>
                            <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/70 space-y-4">
                                {/* Grilla Simétrica de 4 Campos (Precio, Margen, Tachado, Costo) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
                                    {/* 1. Precio de Venta */}
                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                            <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider truncate">
                                                1. Precio de Venta *
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setActivePriceHelp(activePriceHelp === 'base' ? null : 'base')}
                                                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono font-bold transition-colors shrink-0 cursor-pointer border ${
                                                    activePriceHelp === 'base'
                                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                                        : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-500 border-neutral-200/80'
                                                }`}
                                            >
                                                ?
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                            <NumberInput
                                                min="0"
                                                value={baseDraft.price}
                                                onChangeValue={(val) => updateBaseField('price', val)}
                                                placeholder="0.00"
                                                className="w-full bg-neutral-50/70 border border-neutral-200/80 hover:border-neutral-300 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-all font-mono text-left tabular-nums"
                                            />
                                        </div>
                                        <span className="text-[10px] text-neutral-400 font-medium mt-1 block truncate">
                                            Precio principal del artículo
                                        </span>
                                    </div>

                                    {/* 2. Margen Operativo */}
                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                            <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider truncate">
                                                2. Margen Operativo
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setActivePriceHelp(activePriceHelp === 'penalty' ? null : 'penalty')}
                                                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono font-bold transition-colors shrink-0 cursor-pointer border ${
                                                    activePriceHelp === 'penalty'
                                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                                        : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-500 border-neutral-200/80'
                                                }`}
                                            >
                                                ?
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                            <NumberInput
                                                min="0"
                                                value={baseDraft.penalty}
                                                onChangeValue={(val) => updateBaseField('penalty', val)}
                                                placeholder="0.00 (Opcional)"
                                                className="w-full bg-neutral-50/70 border border-neutral-200/80 hover:border-neutral-300 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-all font-mono text-left tabular-nums"
                                            />
                                        </div>
                                        <span className="text-[10px] text-neutral-400 font-medium mt-1 block truncate">
                                            {math.markup > 0 ? <>Lista: <b className="text-neutral-700 font-mono">${math.listPrice.toFixed(2)}</b></> : 'Opcional · Diferencial'}
                                        </span>
                                    </div>

                                    {/* 3. Precio Tachado */}
                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                            <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider truncate">
                                                3. Precio Tachado
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setActivePriceHelp(activePriceHelp === 'compare' ? null : 'compare')}
                                                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono font-bold transition-colors shrink-0 cursor-pointer border ${
                                                    activePriceHelp === 'compare'
                                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                                        : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-500 border-neutral-200/80'
                                                }`}
                                            >
                                                ?
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                            <NumberInput
                                                min="0"
                                                value={baseDraft.compareAt}
                                                onChangeValue={(val) => updateBaseField('compareAt', val)}
                                                placeholder="0.00 (Opcional)"
                                                className={`w-full bg-neutral-50/70 border hover:border-neutral-300 focus:bg-white rounded-xl pl-6 pr-14 py-2 text-xs font-bold text-neutral-900 outline-none transition-all font-mono text-left tabular-nums ${
                                                    math.isCompareAtInvalid
                                                        ? 'border-amber-400 ring-2 ring-amber-400/15 focus:border-amber-500'
                                                        : 'border-neutral-200/80 focus:border-neutral-950'
                                                }`}
                                            />
                                            {math.isCompareAtValid && !math.hasCampaignOverride && (
                                                <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80 font-mono text-[9px] font-bold">
                                                    -{math.promoDiscountPercent}%
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-neutral-400 font-medium mt-1 block truncate">
                                            {math.listPrice > 0 ? <>Mayor a <b className="text-neutral-700 font-mono">${math.listPrice.toFixed(2)}</b></> : 'Opcional · Oferta'}
                                        </span>
                                    </div>

                                    {/* 4. Costo por Unidad */}
                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                            <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider truncate">
                                                4. Costo por Unidad
                                            </label>
                                            <span className="text-[9px] font-mono text-neutral-400 shrink-0">Privado</span>
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                            <NumberInput
                                                min="0"
                                                value={baseDraft.cost}
                                                onChangeValue={(val) => updateBaseField('cost', val)}
                                                placeholder="0.00 (Opcional)"
                                                className="w-full bg-neutral-50/70 border border-neutral-200/80 hover:border-neutral-300 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-all font-mono text-left tabular-nums"
                                            />
                                        </div>
                                        <span className="text-[10px] text-neutral-400 font-medium mt-1 block truncate">
                                            Lo que te cuesta a ti
                                        </span>
                                    </div>
                                </div>

                                {/* Panel de Ayuda Contextual (?) */}
                                <AnimatePresence initial={false}>
                                    {activePriceHelp && (
                                        <motion.div
                                            key={activePriceHelp}
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                            className="overflow-hidden will-change-[height,opacity]"
                                        >
                                            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-start justify-between gap-3 text-xs">
                                                <div className="space-y-0.5">
                                                    {activePriceHelp === 'base' && (
                                                        <>
                                                            <p className="font-bold text-neutral-900">1. Precio de Venta</p>
                                                            <p className="text-neutral-600 leading-relaxed">
                                                                Es el precio base de tu producto. Si no utilizas margen operativo adicional, este será el único precio del artículo para cualquier método de pago (convertido automáticamente a Bolívares a tasa BCV).
                                                            </p>
                                                        </>
                                                    )}
                                                    {activePriceHelp === 'penalty' && (
                                                        <>
                                                            <p className="font-bold text-neutral-900">2. Margen Operativo (Opcional)</p>
                                                            <p className="text-neutral-600 leading-relaxed">
                                                                Úsalo solo si manejas un precio de lista general mayor a tu precio promocional en divisas. Si manejas un solo precio, déjalo vacío o en 0.
                                                            </p>
                                                        </>
                                                    )}
                                                    {activePriceHelp === 'compare' && (
                                                        <>
                                                            <p className="font-bold text-neutral-900">3. Precio Tachado (Opcional)</p>
                                                            <p className="text-neutral-600 leading-relaxed">
                                                                Úsalo para mostrar una oferta visual (ej. Antes $40, Ahora $30). Solo debe superar al precio de vitrina actual (${math.listPrice.toFixed(2)}).
                                                            </p>
                                                        </>
                                                    )}
                                                </div>
                                                <button type="button" onClick={() => setActivePriceHelp(null)} className="p-1 text-neutral-400 hover:text-neutral-900 rounded-md cursor-pointer">
                                                    <X size={13} />
                                                </button>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Barra de Rentabilidad en Vivo (Ganancia Libre + Margen %) */}
                                <div className="p-3.5 rounded-xl bg-neutral-50/70 border border-neutral-200/70 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                                    <div className="flex items-center justify-between sm:justify-start sm:gap-4">
                                        <div>
                                            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                                                Tu Ganancia Libre
                                            </span>
                                            {math.hasCost && math.cashPrice > 0 && math.netProfitCash !== null ? (
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${
                                                        math.netProfitCash < 0 ? 'bg-rose-500' : math.netProfitCash === 0 ? 'bg-neutral-400' : 'bg-emerald-500'
                                                    }`} />
                                                    <span className={`font-mono text-lg font-black tabular-nums leading-none ${
                                                        math.netProfitCash < 0 ? 'text-rose-600' : math.netProfitCash === 0 ? 'text-neutral-700' : 'text-emerald-600'
                                                    }`}>
                                                        {math.netProfitCash >= 0 ? `+$${math.netProfitCash.toFixed(2)}` : `-$${Math.abs(math.netProfitCash).toFixed(2)}`}
                                                    </span>
                                                    <span className="text-[10px] text-neutral-400 font-medium">
                                                        sobre ${math.cashPrice.toFixed(2)}
                                                    </span>
                                                </div>
                                            ) : math.hasCost && math.cashPrice === 0 ? (
                                                <span className="text-xs font-bold text-amber-700 mt-0.5 block">
                                                    Falta el 1. Precio de Venta
                                                </span>
                                            ) : (
                                                <span className="text-xs text-neutral-400 font-medium mt-0.5 block">
                                                    Ingresa el 4. Costo por Unidad para ver tu ganancia
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="sm:pl-4 sm:border-l border-neutral-200/70 flex items-center justify-between">
                                        <div>
                                            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                                                Margen de Ganancia
                                            </span>
                                            {math.hasCost && math.cashPrice > 0 && math.grossMarginCashPct !== null ? (
                                                <div className="flex items-baseline gap-2 mt-0.5">
                                                    <span className={`font-mono text-lg font-black tabular-nums leading-none ${
                                                        math.grossMarginCashPct < 0
                                                            ? 'text-rose-600'
                                                            : math.grossMarginCashPct < 10
                                                                ? 'text-amber-600'
                                                                : 'text-neutral-900'
                                                    }`}>
                                                        {math.grossMarginCashPct > 0 ? `${math.grossMarginCashPct}%` : math.grossMarginCashPct === 0 ? '0%' : 'Sin margen'}
                                                    </span>
                                                    <span className="text-[10px] text-neutral-400 font-medium">
                                                        {math.isTaxableStore
                                                            ? (product.isTaxExempt ? 'Exento de IVA' : 'Calculado sin IVA')
                                                            : 'Porcentaje libre para ti'}
                                                    </span>
                                                </div>
                                            ) : math.hasCost && math.cashPrice === 0 && math.unitCost ? (
                                                <button
                                                    type="button"
                                                    onClick={() => updateBaseField('price', Math.ceil(math.unitCost! / 0.8))}
                                                    className="mt-1 px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-black text-white text-[10px] font-mono font-bold transition-colors cursor-pointer"
                                                >
                                                    Sugerir ${Math.ceil(math.unitCost / 0.8).toFixed(2)} (+20%)
                                                </button>
                                            ) : (
                                                <span className="text-xs font-mono text-neutral-300 font-bold mt-0.5 block">—</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Opción para propagar y limpiar overrides en variantes si existen */}
                                {hasVariants && math.variantsWithCustomValues.length > 0 && (
                                    <label className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-2.5 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={resetOverridesOnBaseSave}
                                            onChange={(e) => setResetOverridesOnBaseSave(e.target.checked)}
                                            className="mt-0.5 w-4 h-4 accent-neutral-950 rounded cursor-pointer shrink-0"
                                        />
                                        <div className="text-xs text-amber-950 leading-snug">
                                            <b>Aplicar a todas las {product.variants.length} variantes por igual:</b> Tienes {math.variantsWithCustomValues.length} {math.variantsWithCustomValues.length === 1 ? 'variante con precio/costo propio' : 'variantes con precio/costo propio'}. Marca esta casilla si quieres borrar sus valores individuales para que todas hereden estos montos generales.
                                        </div>
                                    </label>
                                )}

                                {/* 🚨 ESCUDO DE ALERTAS ROJAS CON "¿QUÉ HACER?" */}
                                {(math.lossScenarios.length > 0 || math.variantsBelowCost.length > 0) && (
                                    <div className="p-3.5 rounded-xl bg-rose-50/85 border border-rose-200/80 space-y-2.5">
                                        {math.lossScenarios.map(sc => {
                                            const isGuideOpen = openWhatToDoId === sc.id
                                            return (
                                                <div key={sc.id} className="space-y-1.5">
                                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                                                        <div className="flex items-start gap-2 text-xs text-rose-900">
                                                            <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                            <p className="leading-snug flex-1">
                                                                <b>{sc.title}:</b> {sc.summary}{' '}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setOpenWhatToDoId(isGuideOpen ? null : sc.id)}
                                                                    className="font-bold underline underline-offset-2 text-rose-700 hover:text-black transition-colors cursor-pointer whitespace-nowrap ml-1"
                                                                >
                                                                    {isGuideOpen ? 'Ocultar ayuda' : '¿Qué hacer?'}
                                                                </button>
                                                            </p>
                                                        </div>

                                                        {sc.suggestedBasePrice && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const newBase = sc.suggestedBasePrice!
                                                                    updateBaseField('price', newBase)
                                                                    const newList = newBase + math.markup
                                                                    if (math.rawCompareAt > 0 && math.rawCompareAt <= newList) {
                                                                        updateBaseField('compareAt', Math.ceil(newList * 1.15))
                                                                    }
                                                                    setOpenWhatToDoId(null)
                                                                }}
                                                                className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                            >
                                                                Subir precio a ${sc.suggestedBasePrice.toFixed(2)}
                                                            </button>
                                                        )}

                                                        {sc.suggestedWholesalePct !== null && sc.suggestedWholesalePct !== undefined && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setBaseDraft(prev => ({
                                                                        ...prev,
                                                                        wholesaleActive: true,
                                                                        wholesaleDiscountPct: sc.suggestedWholesalePct!
                                                                    }))
                                                                    setOpenWhatToDoId(null)
                                                                }}
                                                                className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                            >
                                                                Fijar mayorista en {sc.suggestedWholesalePct}%
                                                            </button>
                                                        )}
                                                    </div>

                                                    <AnimatePresence initial={false}>
                                                        {isGuideOpen && (
                                                            <motion.div
                                                                initial={{ height: 0, opacity: 0 }}
                                                                animate={{ height: 'auto', opacity: 1 }}
                                                                exit={{ height: 0, opacity: 0 }}
                                                                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                                                className="overflow-hidden will-change-[height,opacity]"
                                                            >
                                                                <div className="ml-5 p-2.5 rounded-lg bg-white border border-rose-200 text-[11px] text-neutral-700 leading-relaxed">
                                                                    💡 <b>Solución:</b> {sc.whatToDo}
                                                                </div>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                </div>
                                            )
                                        })}

                                        {math.variantsBelowCost.length > 0 && (() => {
                                            const firstBad = math.variantsBelowCost[0]
                                            const badPrice = firstBad.overridePrice ?? math.cashPrice
                                            const badCost = firstBad.overrideCost ?? math.unitCost ?? 0
                                            return (
                                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-rose-900">
                                                    <div className="flex items-start gap-2">
                                                        <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                        <p className="leading-snug">
                                                            <b>Variante bajo costo:</b> La variante <b>&quot;{firstBad.color} ({firstBad.size})&quot;</b> se vende a <b className="font-mono">${badPrice.toFixed(2)}</b> pero cuesta <b className="font-mono">${badCost.toFixed(2)}</b>.
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setActiveVariantId(firstBad.variantId)
                                                            setEditScope('variant')
                                                        }}
                                                        className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                    >
                                                        Ir a esa variante →
                                                    </button>
                                                </div>
                                            )
                                        })()}
                                    </div>
                                )}

                                {/* 🟠 ALERTA ÁMBAR 1: Margen Operativo supera al Precio de Venta */}
                                {math.cashPrice > 0 && math.markup > math.cashPrice && (
                                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                        <div className="flex items-start gap-2 text-xs text-amber-950">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-snug">
                                                <b>¿El Margen Operativo (${math.markup.toFixed(2)}) es correcto?</b> Es mayor que el precio del producto (${math.cashPrice.toFixed(2)}) y sube el precio en vitrina a <b className="font-mono">${math.listPrice.toFixed(2)}</b>. Recuerda que este campo es en <b>dólares ($)</b>, no en Bolívares ni la tasa BCV.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => updateBaseField('penalty', '')}
                                            className="px-3 py-1.5 bg-white hover:bg-neutral-100 text-amber-950 border border-amber-300 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                        >
                                            Quitar margen
                                        </button>
                                    </div>
                                )}

                                {/* 🟠 ALERTA ÁMBAR 2: Precio Tachado menor o igual al Precio en Vitrina */}
                                {math.isCompareAtInvalid && !math.hasCampaignOverride && (
                                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/90 space-y-2">
                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                            <div className="flex items-start gap-2 text-xs text-amber-950">
                                                <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                                <p className="leading-snug">
                                                    <b>La oferta no se mostrará en tu tienda:</b> El precio tachado (<b className="font-mono">${math.rawCompareAt.toFixed(2)}</b>) debe ser mayor al precio de vitrina (<b className="font-mono">${math.listPrice.toFixed(2)}</b>).{' '}
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenWhatToDoId(openWhatToDoId === 'base_cmp' ? null : 'base_cmp')}
                                                        className="font-bold underline underline-offset-2 text-amber-800 hover:text-black transition-colors cursor-pointer whitespace-nowrap ml-1"
                                                    >
                                                        {openWhatToDoId === 'base_cmp' ? 'Ocultar ayuda' : '¿Qué hacer?'}
                                                    </button>
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    updateBaseField('compareAt', math.suggestedCompareAt)
                                                    setOpenWhatToDoId(null)
                                                }}
                                                className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                            >
                                                Ajustar a ${math.suggestedCompareAt.toFixed(2)}
                                            </button>
                                        </div>

                                        <AnimatePresence initial={false}>
                                            {openWhatToDoId === 'base_cmp' && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                                    className="overflow-hidden will-change-[height,opacity]"
                                                >
                                                    <div className="ml-5 p-2.5 rounded-lg bg-white border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                                                        💡 <b>¿Por qué pasa esto?</b> El precio público del producto es <b>${math.listPrice.toFixed(2)}</b>. Para mostrar una rebaja real, el Precio Tachado tiene que superar los <b>${math.listPrice.toFixed(2)}</b> (por ejemplo, <b>${math.suggestedCompareAt.toFixed(2)}</b>), o déjalo vacío si no está en oferta.
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                )}
                            </div>

                            {/* TARJETA NEGRA COMPACTA: VISTA PREVIA EN VITRINA */}
                            <div className="bg-neutral-950 text-white rounded-xl border border-neutral-800/90 overflow-hidden">
                                <div className="px-4 py-2.5 bg-white/[0.03] border-b border-neutral-800/80 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-300">
                                            Vista previa en tu catálogo
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-mono font-bold text-neutral-400 bg-white/5 px-2 py-0.5 rounded border border-white/10 tabular-nums">
                                        {storeContext.rateLabel}: Bs. {storeContext.activeRate.toFixed(2)}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-neutral-800/80">
                                    <div className="p-4 flex flex-col justify-between space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                                Precio en Vitrina
                                            </span>
                                            {math.promoDiscountPercent > 0 && (
                                                <span className="px-2 py-0.5 rounded bg-rose-500 text-white font-mono text-[9px] font-black uppercase">
                                                    -{math.promoDiscountPercent}% OFF
                                                </span>
                                            )}
                                        </div>
                                        <div>
                                            <div className="flex items-baseline gap-2 flex-wrap">
                                                <span className="text-2xl font-black font-mono tracking-tight text-white tabular-nums">
                                                    ${math.finalStoreListPrice.toFixed(2)}
                                                </span>
                                                {math.finalStoreCompareAt > math.finalStoreListPrice && (
                                                    <span className="text-xs font-mono font-semibold text-neutral-500 line-through tabular-nums">
                                                        ${math.finalStoreCompareAt.toFixed(2)}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] font-mono font-bold text-neutral-400 tabular-nums">
                                                Bs. {math.refBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="p-4 flex flex-col justify-between space-y-2 bg-white/[0.01]">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                                {math.markup > 0 ? 'Etiqueta Promocional en Divisas' : 'Modalidad de Cobro'}
                                            </span>
                                            {math.effectiveFxSavings > 0 && (
                                                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono text-[9px] font-bold uppercase">
                                                    Ahorra ${math.effectiveFxSavings.toFixed(2)} (-{math.discountPercent}%)
                                                </span>
                                            )}
                                        </div>
                                        <div>
                                            {math.markup > 0 ? (
                                                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                                    <span className="text-xs font-mono font-bold">
                                                        En divisas: <strong className="text-white font-black">${math.finalStoreCashPrice.toFixed(2)}</strong>
                                                    </span>
                                                </div>
                                            ) : (
                                                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-neutral-300">
                                                    <span className="text-xs font-mono font-semibold">
                                                        Precio único: <strong className="text-white font-bold">${math.finalStoreCashPrice.toFixed(2)}</strong>
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        /* =========================================================================
                           MODO 2: EDICIÓN POR TALLA / VARIANTE CON CONMUTADOR RÁPIDO EN VIVO
                           ========================================================================= */
                        activeVariant && vMath && (
                            <div className="space-y-4">
                                {/* Tira Horizontal de Píldoras de Variantes (Salto en 0ms sin cerrar el modal) */}
                                <div className="bg-white p-3 rounded-xl border border-neutral-200/70 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                                            Selecciona la variante a configurar ({variantsDraft.length})
                                        </span>
                                        <span className="text-[10px] font-mono text-neutral-400">
                                            Base general: ${math.cashPrice.toFixed(2)}
                                            {math.unitCost !== null ? ` · Costo base: $${math.unitCost.toFixed(2)}` : ''}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                                        {variantsDraft.map(v => {
                                            const isSelected = v.variantId === activeVariant.variantId
                                            const vP = v.overridePrice !== null && v.overridePrice > 0 ? v.overridePrice : math.cashPrice
                                            const vC = v.overrideCost !== null && v.overrideCost > 0 ? v.overrideCost : math.unitCost
                                            const isVarLoss = vC !== null && vP > 0 && vP < vC
                                            const hasAnyOverride =
                                                (v.overridePrice !== null && v.overridePrice > 0) ||
                                                (v.overrideCost !== null && v.overrideCost > 0) ||
                                                (v.overrideCompareAt !== null && v.overrideCompareAt > 0) ||
                                                v.overridePenalty !== null

                                            const cleanLabel = (!v.hex || v.hex === 'transparent' || v.hex === '#transparent') && v.color === 'Talla'
                                                ? `Talla ${v.size}`
                                                : `${v.color} · ${v.size}`

                                            return (
                                                <button
                                                    key={v.variantId}
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveVariantId(v.variantId)
                                                        setOpenWhatToDoId(null)
                                                    }}
                                                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-neutral-950 text-white border-neutral-950 shadow-xs'
                                                            : isVarLoss
                                                                ? 'bg-rose-50 text-rose-800 border-rose-200 hover:border-rose-400'
                                                                : hasAnyOverride
                                                                    ? 'bg-amber-50/70 text-amber-950 border-amber-200/80 hover:border-amber-400'
                                                                    : 'bg-neutral-50 text-neutral-700 border-neutral-200/70 hover:bg-neutral-100'
                                                    }`}
                                                >
                                                    {v.hex && v.hex !== 'transparent' && v.hex !== '#transparent' && (
                                                        <span
                                                            className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                                                            style={getVariantSwatchStyle(v.hex)}
                                                        />
                                                    )}
                                                    <span className="truncate max-w-[130px]">{cleanLabel}</span>
                                                    {isVarLoss && (
                                                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="En pérdida" />
                                                    )}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>

                                {/* Editor de los 4 Campos de la Variante Seleccionada */}
                                <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200/70 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
                                        <div className="flex items-center gap-2">
                                            {activeVariant.hex && activeVariant.hex !== 'transparent' && activeVariant.hex !== '#transparent' && (
                                                <span
                                                    className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0"
                                                    style={getVariantSwatchStyle(activeVariant.hex)}
                                                />
                                            )}
                                            <span className="text-xs font-bold text-neutral-950">
                                                Editando: {activeVariant.color} — Talla {activeVariant.size}
                                            </span>
                                            {activeVariant.sku && (
                                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200/60">
                                                    {activeVariant.sku}
                                                </span>
                                            )}
                                        </div>

                                        {vMath.sameColorCount > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => applyVariantToColorGroup(activeVariant)}
                                                className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-950 hover:text-white text-neutral-700 transition-colors cursor-pointer"
                                            >
                                                Copiar a las {vMath.sameColorCount} tallas de &quot;{activeVariant.color}&quot;
                                            </button>
                                        )}
                                    </div>

                                    {/* 4 Columnas Alineadas Horizontalmente (h-4 sin truncamientos) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
                                        {/* 1. Precio Propio */}
                                        <div>
                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5 whitespace-nowrap">
                                                <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider">
                                                    1. Precio Propio
                                                </label>
                                                {vMath.hasCustomPrice && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateVariantField(activeVariant.variantId, 'overridePrice', null)}
                                                        className="text-[9px] font-mono text-neutral-500 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                    >
                                                        Heredar (${math.cashPrice.toFixed(2)})
                                                    </button>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                                <NumberInput
                                                    min="0"
                                                    placeholder={`Hereda $${math.cashPrice.toFixed(2)}`}
                                                    value={activeVariant.overridePrice ?? ''}
                                                    onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overridePrice', val)}
                                                    className="w-full bg-neutral-50/70 border border-neutral-200/80 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 font-mono text-left tabular-nums"
                                                />
                                            </div>
                                        </div>

                                        {/* 2. Margen Propio */}
                                        <div>
                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5 whitespace-nowrap">
                                                <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider">
                                                    2. Margen Propio
                                                </label>
                                                {vMath.hasCustomPenalty && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateVariantField(activeVariant.variantId, 'overridePenalty', null)}
                                                        className="text-[9px] font-mono text-neutral-500 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                    >
                                                        Heredar (${math.markup.toFixed(2)})
                                                    </button>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                                <NumberInput
                                                    min="0"
                                                    placeholder={`Hereda $${math.markup.toFixed(2)}`}
                                                    value={activeVariant.overridePenalty ?? ''}
                                                    onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overridePenalty', val)}
                                                    className="w-full bg-neutral-50/70 border border-neutral-200/80 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 font-mono text-left tabular-nums"
                                                />
                                            </div>
                                        </div>

                                        {/* 3. Tachado Propio */}
                                        <div>
                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5 whitespace-nowrap">
                                                <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider">
                                                    3. Tachado Propio
                                                </label>
                                                {vMath.hasCustomCompare && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateVariantField(activeVariant.variantId, 'overrideCompareAt', null)}
                                                        className="text-[9px] font-mono text-neutral-500 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                    >
                                                        {math.rawCompareAt > 0 ? `Heredar ($${math.rawCompareAt.toFixed(2)})` : 'Limpiar'}
                                                    </button>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                                <NumberInput
                                                    min="0"
                                                    placeholder={math.rawCompareAt > 0 ? `Hereda $${math.rawCompareAt.toFixed(2)}` : '0.00 (Opcional)'}
                                                    value={activeVariant.overrideCompareAt ?? ''}
                                                    onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overrideCompareAt', val)}
                                                    className={`w-full bg-neutral-50/70 border focus:bg-white rounded-xl pl-6 pr-14 py-2 text-xs font-bold text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 font-mono text-left tabular-nums ${
                                                        vMath.vIsCompareInvalid
                                                            ? 'border-amber-400 ring-2 ring-amber-400/15 focus:border-amber-500'
                                                            : 'border-neutral-200/80 focus:border-neutral-950'
                                                    }`}
                                                />
                                                {vMath.vIsCompareValid && (
                                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80 font-mono text-[9px] font-bold">
                                                        -{vMath.vPromoPct}%
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* 4. Costo Propio */}
                                        <div>
                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5 whitespace-nowrap">
                                                <label className="text-[10px] font-bold text-neutral-800 uppercase tracking-wider">
                                                    4. Costo Propio
                                                </label>
                                                {vMath.hasCustomCost && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateVariantField(activeVariant.variantId, 'overrideCost', null)}
                                                        className="text-[9px] font-mono text-neutral-500 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                    >
                                                        {math.unitCost !== null ? `Heredar ($${math.unitCost.toFixed(2)})` : 'Limpiar'}
                                                    </button>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-xs font-mono">$</span>
                                                <NumberInput
                                                    min="0"
                                                    placeholder={math.unitCost !== null ? `Hereda $${math.unitCost.toFixed(2)}` : '0.00 (Opcional)'}
                                                    value={activeVariant.overrideCost ?? ''}
                                                    onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overrideCost', val)}
                                                    className="w-full bg-neutral-50/70 border border-neutral-200/80 focus:bg-white focus:border-neutral-950 rounded-xl pl-6 pr-2.5 py-2 text-xs font-bold text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 font-mono text-left tabular-nums"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Barra Resumen de la Variante */}
                                    <div className="px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <span className="text-[11px] text-neutral-500">
                                                Precio en vitrina: <b className="font-mono text-neutral-900">${vMath.vListPrice.toFixed(2)}</b>
                                                <span className="text-[10px] font-mono text-neutral-400 ml-1">
                                                    (Bs. {(vMath.vListPrice * storeContext.activeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                                                </span>
                                            </span>
                                            {vMath.vMarkup > 0 && (
                                                <span className="text-[11px] text-neutral-500">
                                                    · En divisas: <b className="font-mono text-emerald-700">${vMath.vCashPrice.toFixed(2)}</b>
                                                </span>
                                            )}
                                        </div>

                                        {vMath.vNetProfit !== null && vMath.vMarginPct !== null ? (
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] text-neutral-500">Tu ganancia libre:</span>
                                                <span className={`font-mono font-black text-xs ${
                                                    vMath.vNetProfit < 0 ? 'text-rose-600' : 'text-emerald-600'
                                                }`}>
                                                    {vMath.vNetProfit >= 0 ? `+$${vMath.vNetProfit.toFixed(2)}` : `-$${Math.abs(vMath.vNetProfit).toFixed(2)}`}
                                                </span>
                                                <span className="text-[11px] font-mono font-bold text-neutral-700">
                                                    ({vMath.vMarginPct > 0 ? `${vMath.vMarginPct}%` : 'Sin margen'})
                                                </span>
                                            </div>
                                        ) : (
                                            <span className="text-[10px] text-neutral-400">
                                                Ingresa un costo para ver tu ganancia en esta talla
                                            </span>
                                        )}
                                    </div>

                                    {/* 🚨 ALERTA ROJA 1: Precio de la variante menor a su costo */}
                                    {vMath.vNetProfit !== null && vMath.vNetProfit < 0 && vMath.vUnitCost !== null && vMath.vSafePrice20 !== null && (
                                        <div className="p-3.5 rounded-xl bg-rose-50/90 border border-rose-200/80 space-y-2">
                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                                <div className="flex items-start gap-2 text-xs text-rose-900">
                                                    <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                    <p className="leading-snug">
                                                        <b>Precio menor al costo en esta variante:</b> La vendes en <b className="font-mono">${vMath.vCashPrice.toFixed(2)}</b>, pero su costo es <b className="font-mono">${vMath.vUnitCost.toFixed(2)}</b>. Pierdes <b className="font-mono">${Math.abs(vMath.vNetProfit).toFixed(2)}</b> en cada venta.{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => setOpenWhatToDoId(openWhatToDoId === 'var_loss' ? null : 'var_loss')}
                                                            className="font-bold underline underline-offset-2 text-rose-700 hover:text-black transition-colors cursor-pointer whitespace-nowrap ml-1"
                                                        >
                                                            {openWhatToDoId === 'var_loss' ? 'Ocultar ayuda' : '¿Qué hacer?'}
                                                        </button>
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const nextList = vMath.vSafePrice20! + vMath.vMarkup
                                                        const needsBump = vMath.vCompareAt > 0 && vMath.vCompareAt <= nextList
                                                        updateVariantField(activeVariant.variantId, 'overridePrice', vMath.vSafePrice20!)
                                                        if (needsBump) {
                                                            updateVariantField(activeVariant.variantId, 'overrideCompareAt', Math.ceil(nextList * 1.15))
                                                        }
                                                        setOpenWhatToDoId(null)
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                >
                                                    Subir precio a ${vMath.vSafePrice20.toFixed(2)}
                                                </button>
                                            </div>

                                            <AnimatePresence initial={false}>
                                                {openWhatToDoId === 'var_loss' && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: 'auto', opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                                        className="overflow-hidden will-change-[height,opacity]"
                                                    >
                                                        <div className="ml-5 p-2.5 rounded-lg bg-white border border-rose-200 text-[11px] text-neutral-700 leading-relaxed">
                                                            💡 <b>Solución:</b> Sube el &quot;1. Precio Propio&quot; de esta variante por encima de <b>${vMath.vUnitCost.toFixed(2)}</b> (por ejemplo a <b>${vMath.vSafePrice20.toFixed(2)}</b> para ganar un 20% libre), o revisa si escribiste mal su &quot;4. Costo Propio&quot;.
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    )}

                                    {/* 🚨 ALERTA ROJA 2: Descuento activo deja a esta variante en pérdida */}
                                    {vMath.vHasDiscountLoss && vMath.vUnitCost !== null && (
                                        <div className="p-3 rounded-xl bg-rose-50/90 border border-rose-200/80 flex items-start gap-2 text-xs text-rose-900">
                                            <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                            <p className="leading-snug">
                                                <b>Pérdida por descuento en esta variante:</b> Al aplicar tu descuento activo (-{vMath.maxDiscOnVarPct}%), el ingreso de esta variante baja a <b className="font-mono">${vMath.vDiscountedRev.toFixed(2)}</b> y pierdes <b className="font-mono">${vMath.vDiscountLossUsd.toFixed(2)}</b> respecto a su costo (<b className="font-mono">${vMath.vUnitCost.toFixed(2)}</b>).
                                            </p>
                                        </div>
                                    )}

                                    {/* 🟠 ALERTA ÁMBAR 1: Margen Propio mayor al Precio de Venta */}
                                    {vMath.hasCustomPenalty && vMath.vCashPrice > 0 && vMath.vMarkup > vMath.vCashPrice && (
                                        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                            <div className="flex items-start gap-2 text-xs text-amber-950">
                                                <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                                <p className="leading-snug">
                                                    <b>¿El Margen Propio (${vMath.vMarkup.toFixed(2)}) de esta variante es correcto?</b> Es mayor que su precio de venta (${vMath.vCashPrice.toFixed(2)}) y sube el precio en vitrina a <b className="font-mono">${vMath.vListPrice.toFixed(2)}</b>. Recuerda que este campo es en <b>dólares ($)</b>, no en Bolívares.
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => updateVariantField(activeVariant.variantId, 'overridePenalty', null)}
                                                className="px-3 py-1.5 bg-white hover:bg-neutral-100 text-amber-950 border border-amber-300 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                            >
                                                {math.markup > 0 ? `Usar base ($${math.markup.toFixed(2)})` : 'Quitar margen'}
                                            </button>
                                        </div>
                                    )}

                                    {/* 🟠 ALERTA ÁMBAR 2: Tachado Propio o Heredado menor o igual al Precio en Vitrina */}
                                    {vMath.vIsCompareInvalid && (
                                        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/90 space-y-2">
                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                                <div className="flex items-start gap-2 text-xs text-amber-950">
                                                    <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                                    <p className="leading-snug">
                                                        <b>La oferta no se mostrará en esta variante:</b>{' '}
                                                        {vMath.hasCustomCompare
                                                            ? <>El tachado propio (<b className="font-mono">${vMath.vCompareAt.toFixed(2)}</b>) debe ser mayor al precio en vitrina de esta variante (<b className="font-mono">${vMath.vListPrice.toFixed(2)}</b>).</>
                                                            : <>Esta variante cuesta <b className="font-mono">${vMath.vListPrice.toFixed(2)}</b> en vitrina, lo que supera al Precio Tachado heredado del producto (<b className="font-mono">${vMath.vCompareAt.toFixed(2)}</b>).</>}{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => setOpenWhatToDoId(openWhatToDoId === 'var_cmp' ? null : 'var_cmp')}
                                                            className="font-bold underline underline-offset-2 text-amber-800 hover:text-black transition-colors cursor-pointer whitespace-nowrap ml-1"
                                                        >
                                                            {openWhatToDoId === 'var_cmp' ? 'Ocultar ayuda' : '¿Qué hacer?'}
                                                        </button>
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        updateVariantField(activeVariant.variantId, 'overrideCompareAt', vMath.vSuggestedCompareAt)
                                                        setOpenWhatToDoId(null)
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                >
                                                    Ajustar a ${vMath.vSuggestedCompareAt.toFixed(2)}
                                                </button>
                                            </div>

                                            <AnimatePresence initial={false}>
                                                {openWhatToDoId === 'var_cmp' && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: 'auto', opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                                        className="overflow-hidden will-change-[height,opacity]"
                                                    >
                                                        <div className="ml-5 p-2.5 rounded-lg bg-white border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                                                            💡 <b>¿Por qué pasa esto?</b> Esta variante se muestra en vitrina a <b>${vMath.vListPrice.toFixed(2)}</b> (${vMath.vCashPrice.toFixed(2)} de venta + ${vMath.vMarkup.toFixed(2)} de margen). Para mostrar una oferta en esta talla, su Tachado Propio debe superar los <b>${vMath.vListPrice.toFixed(2)}</b> (por ejemplo <b>${vMath.vSuggestedCompareAt.toFixed(2)}</b>).
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )
                    )}
                </div>

                {/* FOOTER STICKY DE GUARDADO ATÓMICO */}
                <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-neutral-200/70 flex items-center justify-between gap-3 shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveAll}
                        className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 shadow-xs cursor-pointer disabled:opacity-60"
                    >
                        {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        <span>Guardar Precios y Costo</span>
                    </button>
                </div>
            </motion.div>
        </div>
    )
}
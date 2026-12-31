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
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                onClick={() => !saving && onClose()}
            />

            <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.985 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-neutral-200/70 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.2)] flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden z-10 will-change-transform"
            >
                {/* CABECERA EDITORIAL */}
                <div className="px-6 py-5 border-b border-neutral-200/70 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 relative flex items-center justify-center">
                            {product.image ? (
                                <Image src={getOptimizedUrl(product.image)} alt={product.name} fill sizes="40px" className="object-cover" />
                            ) : (
                                <DollarSign size={16} strokeWidth={1.5} className="text-neutral-400" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block leading-none">
                                Precios y Margen · {hasVariants ? `${product.variants.length} variantes` : 'Producto único'}
                            </span>
                            <h3 className="font-medium text-base sm:text-lg text-neutral-950 tracking-[-0.02em] truncate mt-1 leading-none">
                                {product.name}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        aria-label="Cerrar"
                    >
                        <X size={14} strokeWidth={1.75} />
                    </button>
                </div>

                {/* PESTAÑAS DE ALCANCE (SOLO SI HAY VARIANTES — SIN CAJA CONTENEDORA) */}
                {hasVariants && (
                    <div className="px-6 border-b border-neutral-200/70 flex items-center gap-6 shrink-0">
                        <button
                            type="button"
                            onClick={() => setEditScope('base')}
                            className={`relative py-3 text-xs transition-colors cursor-pointer inline-flex items-center gap-2 ${
                                editScope === 'base'
                                    ? 'text-neutral-950 font-medium'
                                    : 'text-neutral-400 hover:text-neutral-700 font-normal'
                            }`}
                        >
                            <span>Todo el producto ({product.variants.length})</span>
                            {editScope === 'base' && (
                                <motion.div
                                    layoutId="qp-scope-underline"
                                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                                    className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-neutral-950"
                                />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setEditScope('variant')}
                            className={`relative py-3 text-xs transition-colors cursor-pointer inline-flex items-center gap-2 ${
                                editScope === 'variant'
                                    ? 'text-neutral-950 font-medium'
                                    : 'text-neutral-400 hover:text-neutral-700 font-normal'
                            }`}
                        >
                            <span>Por talla / variante</span>
                            {math.variantsBelowCost.length > 0 && (
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            )}
                            {editScope === 'variant' && (
                                <motion.div
                                    layoutId="qp-scope-underline"
                                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                                    className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-neutral-950"
                                />
                            )}
                        </button>
                    </div>
                )}

                {/* CUERPO SCROLLEABLE ABIERTO */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6 space-y-6 no-scrollbar">

                    {editScope === 'base' ? (
                        <>
                            {/* 4 CAMPOS SIMÉTRICOS */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
                                {/* 1. Precio de Venta */}
                                <div>
                                    <div className="h-4 flex items-center justify-between gap-1 mb-2">
                                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 truncate">
                                            Precio venta *
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setActivePriceHelp(activePriceHelp === 'base' ? null : 'base')}
                                            className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono transition-colors shrink-0 cursor-pointer border ${
                                                activePriceHelp === 'base'
                                                    ? 'bg-neutral-950 text-white border-neutral-950'
                                                    : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        >
                                            ?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                        <NumberInput
                                            min="0"
                                            value={baseDraft.price}
                                            onChangeValue={(val) => updateBaseField('price', val)}
                                            placeholder="0.00"
                                            className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                        />
                                    </div>
                                </div>

                                {/* 2. Margen Operativo */}
                                <div>
                                    <div className="h-4 flex items-center justify-between gap-1 mb-2">
                                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 truncate">
                                            Margen op.
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setActivePriceHelp(activePriceHelp === 'penalty' ? null : 'penalty')}
                                            className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono transition-colors shrink-0 cursor-pointer border ${
                                                activePriceHelp === 'penalty'
                                                    ? 'bg-neutral-950 text-white border-neutral-950'
                                                    : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        >
                                            ?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                        <NumberInput
                                            min="0"
                                            value={baseDraft.penalty}
                                            onChangeValue={(val) => updateBaseField('penalty', val)}
                                            placeholder="Opcional"
                                            className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                        />
                                    </div>
                                    {math.markup > 0 && (
                                        <span className="text-[10px] font-mono text-neutral-400 mt-1.5 block tabular-nums">
                                            Lista: ${math.listPrice.toFixed(2)}
                                        </span>
                                    )}
                                </div>

                                {/* 3. Precio Tachado */}
                                <div>
                                    <div className="h-4 flex items-center justify-between gap-1 mb-2">
                                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 truncate">
                                            Tachado
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setActivePriceHelp(activePriceHelp === 'compare' ? null : 'compare')}
                                            className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono transition-colors shrink-0 cursor-pointer border ${
                                                activePriceHelp === 'compare'
                                                    ? 'bg-neutral-950 text-white border-neutral-950'
                                                    : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        >
                                            ?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                        <NumberInput
                                            min="0"
                                            value={baseDraft.compareAt}
                                            onChangeValue={(val) => updateBaseField('compareAt', val)}
                                            placeholder="Opcional"
                                            className={`w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border rounded-xl pl-6 pr-12 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums ${
                                                math.isCompareAtInvalid
                                                    ? 'border-amber-400 focus:border-amber-500'
                                                    : 'border-neutral-200/80 focus:border-neutral-950'
                                            }`}
                                        />
                                        {math.isCompareAtValid && !math.hasCampaignOverride && (
                                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-neutral-500">
                                                -{math.promoDiscountPercent}%
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* 4. Costo por Unidad */}
                                <div>
                                    <div className="h-4 flex items-center justify-between gap-1 mb-2">
                                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 truncate">
                                            Costo und.
                                        </label>
                                        <span className="text-[9px] font-mono text-neutral-400 shrink-0">Privado</span>
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                        <NumberInput
                                            min="0"
                                            value={baseDraft.cost}
                                            onChangeValue={(val) => updateBaseField('cost', val)}
                                            placeholder="Opcional"
                                            className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Ayuda Contextual Discreta */}
                            <AnimatePresence initial={false}>
                                {activePriceHelp && (
                                    <motion.div
                                        key={activePriceHelp}
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                        className="overflow-hidden"
                                    >
                                        <div className="p-3.5 rounded-xl bg-[#FAFAFB] border border-neutral-200/70 flex items-start justify-between gap-3 text-xs">
                                            <p className="text-neutral-600 leading-relaxed">
                                                {activePriceHelp === 'base' && (
                                                    <>
                                                        <strong className="font-medium text-neutral-950">Precio de venta:</strong> Valor principal del producto. Si no usas margen operativo, aplica igual para todos los métodos de pago.
                                                    </>
                                                )}
                                                {activePriceHelp === 'penalty' && (
                                                    <>
                                                        <strong className="font-medium text-neutral-950">Margen operativo:</strong> Diferencial en USD sobre el precio base cuando manejas precio de lista distinto al precio en divisas.
                                                    </>
                                                )}
                                                {activePriceHelp === 'compare' && (
                                                    <>
                                                        <strong className="font-medium text-neutral-950">Precio tachado:</strong> Valor anterior para mostrar rebaja visual. Debe superar al precio en vitrina (${math.listPrice.toFixed(2)}).
                                                    </>
                                                )}
                                            </p>
                                            <button type="button" onClick={() => setActivePriceHelp(null)} className="text-neutral-400 hover:text-neutral-950 cursor-pointer shrink-0">
                                                <X size={13} />
                                            </button>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {/* CINTA ABIERTA DE RENTABILIDAD Y VISTA PREVIA (SIN CAJAS NEGRAS PESADAS) */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-neutral-200/70 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/70">
                                {/* Col 1: En vitrina */}
                                <div className="py-4 pr-4">
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        En vitrina
                                    </span>
                                    <div className="flex items-baseline gap-1.5 mt-1">
                                        <span className="font-mono text-lg font-medium text-neutral-950 tabular-nums">
                                            ${math.finalStoreListPrice.toFixed(2)}
                                        </span>
                                        {math.finalStoreCompareAt > math.finalStoreListPrice && (
                                            <span className="font-mono text-[11px] text-neutral-400 line-through tabular-nums">
                                                ${math.finalStoreCompareAt.toFixed(2)}
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-[10px] font-mono text-neutral-400 tabular-nums block mt-0.5">
                                        Bs. {math.refBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>

                                {/* Col 2: En divisas */}
                                <div className="py-4 pl-4 lg:px-4">
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        {math.markup > 0 ? 'En divisas' : 'Modalidad'}
                                    </span>
                                    <p className="font-mono text-lg font-medium text-neutral-950 tabular-nums mt-1">
                                        ${math.finalStoreCashPrice.toFixed(2)}
                                    </p>
                                    <span className="text-[10px] text-neutral-400 block mt-0.5">
                                        {math.effectiveFxSavings > 0
                                            ? `Ahorro $${math.effectiveFxSavings.toFixed(2)} (-${math.discountPercent}%)`
                                            : 'Precio único'}
                                    </span>
                                </div>

                                {/* Col 3: Ganancia libre */}
                                <div className="py-4 pr-4 lg:px-4">
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        Ganancia libre
                                    </span>
                                    {math.hasCost && math.cashPrice > 0 && math.netProfitCash !== null ? (
                                        <>
                                            <p className={`font-mono text-lg font-medium tabular-nums mt-1 flex items-center gap-1.5 ${
                                                math.netProfitCash < 0 ? 'text-rose-600' : 'text-neutral-950'
                                            }`}>
                                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                    math.netProfitCash < 0 ? 'bg-rose-500' : math.netProfitCash === 0 ? 'bg-neutral-300' : 'bg-emerald-600'
                                                }`} />
                                                <span>
                                                    {math.netProfitCash >= 0 ? `+$${math.netProfitCash.toFixed(2)}` : `-$${Math.abs(math.netProfitCash).toFixed(2)}`}
                                                </span>
                                            </p>
                                            <span className="text-[10px] text-neutral-400 block mt-0.5">
                                                sobre ${math.cashPrice.toFixed(2)}
                                            </span>
                                        </>
                                    ) : math.hasCost && math.cashPrice === 0 ? (
                                        <span className="text-xs font-medium text-amber-700 mt-1.5 block">
                                            Indica precio
                                        </span>
                                    ) : (
                                        <span className="font-mono text-lg text-neutral-300 mt-1 block">—</span>
                                    )}
                                </div>

                                {/* Col 4: Margen */}
                                <div className="py-4 pl-4">
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        Margen
                                    </span>
                                    {math.hasCost && math.cashPrice > 0 && math.grossMarginCashPct !== null ? (
                                        <>
                                            <p className={`font-mono text-lg font-medium tabular-nums mt-1 ${
                                                math.grossMarginCashPct < 0
                                                    ? 'text-rose-600'
                                                    : math.grossMarginCashPct < 10
                                                        ? 'text-amber-700'
                                                        : 'text-neutral-950'
                                            }`}>
                                                {math.grossMarginCashPct > 0 ? `${math.grossMarginCashPct}%` : math.grossMarginCashPct === 0 ? '0%' : 'Pérdida'}
                                            </p>
                                            <span className="text-[10px] text-neutral-400 block mt-0.5">
                                                {math.isTaxableStore ? (product.isTaxExempt ? 'Exento IVA' : 'Sin IVA') : `${storeContext.rateLabel} Bs.${storeContext.activeRate.toFixed(2)}`}
                                            </span>
                                        </>
                                    ) : math.hasCost && math.cashPrice === 0 && math.unitCost ? (
                                        <button
                                            type="button"
                                            onClick={() => updateBaseField('price', Math.ceil(math.unitCost! / 0.8))}
                                            className="mt-1.5 h-7 px-3 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-mono transition-colors cursor-pointer"
                                        >
                                            Sugerir ${Math.ceil(math.unitCost / 0.8).toFixed(2)}
                                        </button>
                                    ) : (
                                        <span className="font-mono text-lg text-neutral-300 mt-1 block">—</span>
                                    )}
                                </div>
                            </div>

                            {/* Propagar a todas las variantes */}
                            {hasVariants && math.variantsWithCustomValues.length > 0 && (
                                <label className="p-3.5 rounded-xl bg-[#FAFAFB] border border-neutral-200/80 flex items-start gap-3 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={resetOverridesOnBaseSave}
                                        onChange={(e) => setResetOverridesOnBaseSave(e.target.checked)}
                                        className="mt-0.5 w-4 h-4 accent-neutral-950 rounded cursor-pointer shrink-0"
                                    />
                                    <span className="text-xs text-neutral-600 leading-relaxed">
                                        <strong className="font-medium text-neutral-950">Unificar en todas las variantes:</strong> borrar valores propios de {math.variantsWithCustomValues.length} {math.variantsWithCustomValues.length === 1 ? 'variante' : 'variantes'} para que hereden estos precios.
                                    </span>
                                </label>
                            )}

                            {/* ALERTAS DE PÉRDIDA CON SOLUCIÓN EN 1 CLIC */}
                            {(math.lossScenarios.length > 0 || math.variantsBelowCost.length > 0) && (
                                <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-200/70 space-y-3">
                                    {math.lossScenarios.map(sc => {
                                        const isGuideOpen = openWhatToDoId === sc.id
                                        return (
                                            <div key={sc.id} className="space-y-2">
                                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                                    <div className="flex items-start gap-2 text-xs text-rose-900">
                                                        <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                        <p className="leading-relaxed flex-1">
                                                            <strong className="font-medium">{sc.title}:</strong> {sc.summary}{' '}
                                                            <button
                                                                type="button"
                                                                onClick={() => setOpenWhatToDoId(isGuideOpen ? null : sc.id)}
                                                                className="underline underline-offset-2 text-rose-700 hover:text-neutral-950 cursor-pointer whitespace-nowrap ml-1"
                                                            >
                                                                {isGuideOpen ? 'Ocultar' : '¿Qué hacer?'}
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
                                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                        >
                                                            Subir a ${sc.suggestedBasePrice.toFixed(2)}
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
                                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap transition-all active:scale-95 shrink-0 cursor-pointer"
                                                        >
                                                            Mayorista en {sc.suggestedWholesalePct}%
                                                        </button>
                                                    )}
                                                </div>

                                                <AnimatePresence initial={false}>
                                                    {isGuideOpen && (
                                                        <motion.div
                                                            initial={{ height: 0, opacity: 0 }}
                                                            animate={{ height: 'auto', opacity: 1 }}
                                                            exit={{ height: 0, opacity: 0 }}
                                                            transition={{ duration: 0.16 }}
                                                            className="overflow-hidden"
                                                        >
                                                            <p className="ml-5 pt-1 text-[11px] text-neutral-600 leading-relaxed">
                                                                {sc.whatToDo}
                                                            </p>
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
                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-rose-900">
                                                <div className="flex items-start gap-2">
                                                    <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                    <p className="leading-snug">
                                                        Variante <strong className="font-medium">&quot;{firstBad.color} ({firstBad.size})&quot;</strong> en pérdida (${badPrice.toFixed(2)} vs costo ${badCost.toFixed(2)}).
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveVariantId(firstBad.variantId)
                                                        setEditScope('variant')
                                                    }}
                                                    className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer"
                                                >
                                                    Revisar variante
                                                </button>
                                            </div>
                                        )
                                    })()}
                                </div>
                            )}

                            {/* ALERTA ÁMBAR 1: Margen Operativo > Precio */}
                            {math.cashPrice > 0 && math.markup > math.cashPrice && (
                                <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                    <div className="flex items-start gap-2 text-xs text-amber-900">
                                        <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                        <p className="leading-relaxed">
                                            El margen operativo (${math.markup.toFixed(2)}) supera al precio base (${math.cashPrice.toFixed(2)}). Recuerda ingresarlo en USD.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => updateBaseField('penalty', '')}
                                        className="h-8 px-3.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                        Quitar margen
                                    </button>
                                </div>
                            )}

                            {/* ALERTA ÁMBAR 2: Tachado inválido */}
                            {math.isCompareAtInvalid && !math.hasCampaignOverride && (
                                <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                                    <div className="flex items-start gap-2 text-xs text-amber-900">
                                        <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                        <p className="leading-relaxed">
                                            El precio tachado (${math.rawCompareAt.toFixed(2)}) debe superar al precio en vitrina (${math.listPrice.toFixed(2)}) para mostrarse como oferta.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            updateBaseField('compareAt', math.suggestedCompareAt)
                                            setOpenWhatToDoId(null)
                                        }}
                                        className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                        Ajustar a ${math.suggestedCompareAt.toFixed(2)}
                                    </button>
                                </div>
                            )}
                        </>
                    ) : (
                        /* =========================================================================
                           MODO 2: EDICIÓN POR TALLA / VARIANTE (ESTÁNDAR EDITORIAL)
                           ========================================================================= */
                        activeVariant && vMath && (
                            <div className="space-y-6">
                                {/* Selector de Variantes en Píldoras Limpias */}
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                        <span>Variantes ({variantsDraft.length})</span>
                                        <span>Base: ${math.cashPrice.toFixed(2)}</span>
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
                                                    className={`shrink-0 h-8 px-3.5 rounded-full text-xs transition-all flex items-center gap-1.5 border cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                                            : isVarLoss
                                                                ? 'bg-rose-50/70 text-rose-700 border-rose-200 font-medium'
                                                                : hasAnyOverride
                                                                    ? 'bg-neutral-100 text-neutral-950 border-neutral-300 font-medium'
                                                                    : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-400 font-normal'
                                                    }`}
                                                >
                                                    {v.hex && v.hex !== 'transparent' && v.hex !== '#transparent' && (
                                                        <span
                                                            className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                                            style={getVariantSwatchStyle(v.hex)}
                                                        />
                                                    )}
                                                    <span className="truncate max-w-[130px]">{cleanLabel}</span>
                                                    {isVarLoss && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>

                                {/* Cabecera de la Variante Activa */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200/70">
                                    <div className="flex items-center gap-2">
                                        {activeVariant.hex && activeVariant.hex !== 'transparent' && activeVariant.hex !== '#transparent' && (
                                            <span
                                                className="w-3 h-3 rounded-full border border-neutral-300 shrink-0"
                                                style={getVariantSwatchStyle(activeVariant.hex)}
                                            />
                                        )}
                                        <span className="text-sm font-medium text-neutral-950">
                                            {activeVariant.color} · {activeVariant.size}
                                        </span>
                                        {activeVariant.sku && (
                                            <span className="text-[10px] font-mono text-neutral-400">
                                                {activeVariant.sku}
                                            </span>
                                        )}
                                    </div>

                                    {vMath.sameColorCount > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => applyVariantToColorGroup(activeVariant)}
                                            className="h-7 px-3 rounded-full bg-neutral-100 hover:bg-neutral-950 hover:text-white text-neutral-700 text-[11px] font-medium transition-colors cursor-pointer"
                                        >
                                            Copiar a {vMath.sameColorCount} tallas de &quot;{activeVariant.color}&quot;
                                        </button>
                                    )}
                                </div>

                                {/* 4 Campos de la Variante */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-2 whitespace-nowrap">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                                Precio propio
                                            </label>
                                            {vMath.hasCustomPrice && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateVariantField(activeVariant.variantId, 'overridePrice', null)}
                                                    className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                >
                                                    Heredar
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                            <NumberInput
                                                min="0"
                                                placeholder={`$${math.cashPrice.toFixed(2)}`}
                                                value={activeVariant.overridePrice ?? ''}
                                                onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overridePrice', val)}
                                                className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 text-left tabular-nums"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-2 whitespace-nowrap">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                                Margen propio
                                            </label>
                                            {vMath.hasCustomPenalty && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateVariantField(activeVariant.variantId, 'overridePenalty', null)}
                                                    className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                >
                                                    Heredar
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                            <NumberInput
                                                min="0"
                                                placeholder={`$${math.markup.toFixed(2)}`}
                                                value={activeVariant.overridePenalty ?? ''}
                                                onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overridePenalty', val)}
                                                className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 text-left tabular-nums"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-2 whitespace-nowrap">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                                Tachado
                                            </label>
                                            {vMath.hasCustomCompare && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateVariantField(activeVariant.variantId, 'overrideCompareAt', null)}
                                                    className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                >
                                                    Limpiar
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                            <NumberInput
                                                min="0"
                                                placeholder={math.rawCompareAt > 0 ? `$${math.rawCompareAt.toFixed(2)}` : 'Opcional'}
                                                value={activeVariant.overrideCompareAt ?? ''}
                                                onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overrideCompareAt', val)}
                                                className={`w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border rounded-xl pl-6 pr-12 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 text-left tabular-nums ${
                                                    vMath.vIsCompareInvalid
                                                        ? 'border-amber-400 focus:border-amber-500'
                                                        : 'border-neutral-200/80 focus:border-neutral-950'
                                                }`}
                                            />
                                            {vMath.vIsCompareValid && (
                                                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-neutral-500">
                                                    -{vMath.vPromoPct}%
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="h-4 flex items-center justify-between gap-1 mb-2 whitespace-nowrap">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                                Costo propio
                                            </label>
                                            {vMath.hasCustomCost && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateVariantField(activeVariant.variantId, 'overrideCost', null)}
                                                    className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer shrink-0"
                                                >
                                                    Limpiar
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                            <NumberInput
                                                min="0"
                                                placeholder={math.unitCost !== null ? `$${math.unitCost.toFixed(2)}` : 'Opcional'}
                                                value={activeVariant.overrideCost ?? ''}
                                                onChangeValue={(val) => updateVariantField(activeVariant.variantId, 'overrideCost', val)}
                                                className="w-full h-10 bg-[#FAFAFB] hover:bg-neutral-100/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 text-left tabular-nums"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Resumen Tabular Abierto de la Variante */}
                                <div className="py-3.5 border-y border-neutral-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <span className="text-neutral-500">
                                            Vitrina:{' '}
                                            <strong className="font-mono font-medium text-neutral-950">
                                                ${vMath.vListPrice.toFixed(2)}
                                            </strong>
                                            <span className="text-[11px] font-mono text-neutral-400 ml-1.5">
                                                Bs. {(vMath.vListPrice * storeContext.activeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </span>
                                        {vMath.vMarkup > 0 && (
                                            <span className="text-neutral-500">
                                                · Divisas: <strong className="font-mono font-medium text-neutral-950">${vMath.vCashPrice.toFixed(2)}</strong>
                                            </span>
                                        )}
                                    </div>

                                    {vMath.vNetProfit !== null && vMath.vMarginPct !== null ? (
                                        <span className={`font-mono text-xs font-medium tabular-nums ${
                                            vMath.vNetProfit < 0 ? 'text-rose-600' : 'text-neutral-950'
                                        }`}>
                                            {vMath.vNetProfit >= 0 ? `+$${vMath.vNetProfit.toFixed(2)}` : `-$${Math.abs(vMath.vNetProfit).toFixed(2)}`}{' '}
                                            <span className="text-neutral-400">({vMath.vMarginPct > 0 ? `${vMath.vMarginPct}%` : 'Pérdida'})</span>
                                        </span>
                                    ) : (
                                        <span className="text-[11px] text-neutral-400">Sin costo definido</span>
                                    )}
                                </div>

                                {/* Alertas de Variante */}
                                {vMath.vNetProfit !== null && vMath.vNetProfit < 0 && vMath.vUnitCost !== null && vMath.vSafePrice20 !== null && (
                                    <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-rose-900">
                                        <div className="flex items-start gap-2">
                                            <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                Esta variante se vende por debajo de su costo (${vMath.vCashPrice.toFixed(2)} vs ${vMath.vUnitCost.toFixed(2)}).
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
                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Subir a ${vMath.vSafePrice20.toFixed(2)}
                                        </button>
                                    </div>
                                )}

                                {vMath.vHasDiscountLoss && vMath.vUnitCost !== null && (
                                    <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200/70 flex items-start gap-2 text-xs text-rose-900">
                                        <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                        <p className="leading-relaxed">
                                            Con el descuento activo (-{vMath.maxDiscOnVarPct}%), el ingreso neto (${vMath.vDiscountedRev.toFixed(2)}) cae por debajo del costo (${vMath.vUnitCost.toFixed(2)}).
                                        </p>
                                    </div>
                                )}

                                {vMath.hasCustomPenalty && vMath.vCashPrice > 0 && vMath.vMarkup > vMath.vCashPrice && (
                                    <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-amber-900">
                                        <div className="flex items-start gap-2">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                El margen propio (${vMath.vMarkup.toFixed(2)}) supera al precio de venta (${vMath.vCashPrice.toFixed(2)}).
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => updateVariantField(activeVariant.variantId, 'overridePenalty', null)}
                                            className="h-8 px-3.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Restablecer margen
                                        </button>
                                    </div>
                                )}

                                {vMath.vIsCompareInvalid && (
                                    <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-amber-900">
                                        <div className="flex items-start gap-2">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                El precio tachado (${vMath.vCompareAt.toFixed(2)}) debe superar al precio en vitrina (${vMath.vListPrice.toFixed(2)}).
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                updateVariantField(activeVariant.variantId, 'overrideCompareAt', vMath.vSuggestedCompareAt)
                                                setOpenWhatToDoId(null)
                                            }}
                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Ajustar a ${vMath.vSuggestedCompareAt.toFixed(2)}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )
                    )}
                </div>

                {/* FOOTER ESCULTÓRICO */}
                <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 flex items-center justify-end gap-2.5 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="h-10 px-4 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 transition-colors cursor-pointer"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveAll}
                        className="h-11 px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium flex items-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer disabled:opacity-60"
                    >
                        {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        <span>Guardar precios</span>
                    </button>
                </div>
            </motion.div>
        </div>
    )
}
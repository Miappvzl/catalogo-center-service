import {
    normalizeCatalogVisibility,
    normalizeWholesaleConfig,
    toPositiveNumberOrNull,
    type CartWholesaleSummary,
    type NormalizedWholesaleConfig,
} from '@/utils/wholesale';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export function calculateCartEngine(
    items: any[],
    promotions: any[],
    applyTax: boolean = false,
    globalWholesale: Partial<NormalizedWholesaleConfig> | null = {
        active: false,
        min_items: 6,
        discount_percentage: 0,
    }
) {
    const config = normalizeWholesaleConfig(globalWholesale);

    let totalListNominal = 0;
    let totalCashNominal = 0;
    let listPromoDiscounts = 0;
    let cashPromoDiscounts = 0;
    let taxableSubtotalList = 0;
    let taxableSubtotalCash = 0;
    let wholesaleDiscountList = 0;
    let wholesaleDiscountCash = 0;

    const parentProductTally: Record<string, number> = {};
    const promoCounts: Record<string, number> = {};

    // Contadores del pozo global mayorista (excluye combos, retail_only y reglas individuales aisladas)
    let globalWholesaleItemsCount = 0;
    let globalWholesaleProjectedCash = 0;
    let eligibleItemsCount = 0;
    let hasWholesaleOnlyItems = false;

    // 🚀 PRE-INDEXACIÓN O(1) DE PROMOCIONES VINCULADAS
    const promoLinkedSets = new Map<any, Set<string>>();
    promotions?.forEach((p) => {
        if (Array.isArray(p.linked_products) && p.linked_products.length > 0) {
            promoLinkedSets.set(p.id, new Set(p.linked_products.map((id: any) => String(id))));
        }
    });

    // Helper interno: calcula el % equivalente de descuento mayorista para un ítem
    const getItemWholesaleCandidate = (item: any, useGlobalFallback: boolean) => {
        const visibility = normalizeCatalogVisibility(item.catalogVisibility);
        const cashPrice = Math.max(0, Number(item.basePrice || 0));
        const fixedWholesaleCash = toPositiveNumberOrNull(item.productWholesalePriceUsd);

        if (visibility === 'retail_only') {
            return { pct: 0, hasFixed: false, projectedUnitCash: cashPrice };
        }

        // Prioridad 1: Precio fijo mayorista (producto o variante)
        if (fixedWholesaleCash !== null) {
            if (cashPrice > 0 && fixedWholesaleCash < cashPrice) {
                const effPct = ((cashPrice - fixedWholesaleCash) / cashPrice) * 100;
                return { pct: effPct, hasFixed: true, projectedUnitCash: fixedWholesaleCash };
            }
            return { pct: 0, hasFixed: true, projectedUnitCash: cashPrice };
        }

        // Prioridad 2: % individual del producto
        if (item.productWholesaleActive && Number(item.productWholesaleDiscountPct || 0) > 0) {
            const pct = Math.min(100, Math.max(0, Number(item.productWholesaleDiscountPct)));
            return { pct, hasFixed: false, projectedUnitCash: cashPrice * (1 - pct / 100) };
        }

        // Prioridad 3: Producto wholesale_only sin precio alterno -> su basePrice ya es neto mayorista
        if (visibility === 'wholesale_only') {
            return { pct: 0, hasFixed: false, projectedUnitCash: cashPrice };
        }

        // Prioridad 4: % global de la tienda
        if (useGlobalFallback && config.active && config.discount_percentage > 0) {
            const pct = config.discount_percentage;
            return { pct, hasFixed: false, projectedUnitCash: cashPrice * (1 - pct / 100) };
        }

        return { pct: 0, hasFixed: false, projectedUnitCash: cashPrice };
    };

    // 1. TALLY PASS (O(N))
    items.forEach((item) => {
        // 🛡️ AISLAMIENTO DE COMBO
        if (item.bundleInstanceId) return;

        const visibility = normalizeCatalogVisibility(item.catalogVisibility);
        if (visibility === 'wholesale_only') {
            hasWholesaleOnlyItems = true;
        }

        parentProductTally[item.productId] = (parentProductTally[item.productId] || 0) + item.quantity;

        // Participación en el pozo global mayorista
        const participatesInGlobalPool =
            visibility !== 'retail_only' && !item.productWholesaleActive;

        if (participatesInGlobalPool) {
            const candidate = getItemWholesaleCandidate(item, true);
            const isEligibleForGlobal =
                config.active || candidate.hasFixed || visibility === 'wholesale_only';

            if (isEligibleForGlobal) {
                globalWholesaleItemsCount += item.quantity;
                globalWholesaleProjectedCash += candidate.projectedUnitCash * item.quantity;
                eligibleItemsCount += item.quantity;
            }
        } else if (visibility !== 'retail_only' && item.productWholesaleActive) {
            eligibleItemsCount += item.quantity;
        }

        // Tally BOGO (Lookup O(1))
        const itemPidStr = String(item.productId);
        promotions?.forEach((p) => {
            if (p.promo_type === 'bogo' && promoLinkedSets.get(p.id)?.has(itemPidStr)) {
                promoCounts[p.id] = (promoCounts[p.id] || 0) + item.quantity;
            }
        });
    });

    // Evaluación de la meta global (por cantidad de piezas O por monto mínimo USD)
    const globalTarget =
        config.requirement_type === 'min_amount_usd' ? config.min_amount_usd : config.min_items;
    const globalCurrent =
        config.requirement_type === 'min_amount_usd'
            ? round2(globalWholesaleProjectedCash)
            : globalWholesaleItemsCount;

    const isGlobalWholesaleMet =
        config.active &&
        (config.requirement_type === 'min_amount_usd'
            ? globalWholesaleProjectedCash + 0.001 >= config.min_amount_usd
            : globalWholesaleItemsCount >= config.min_items);

    let projectedSavingsCashUsd = 0;
    let projectedSavingsListUsd = 0;
    let hasAnyWholesaleUnlocked = isGlobalWholesaleMet;

    // 2. REDUCTION PASS (O(N)): Finanzas + Badges + Telemetría Mayorista
    const processedItems = items.map((item) => {
        const listPrice = Number(item.basePrice || 0) + Number(item.penalty || 0);
        const cashPrice = Number(item.basePrice || 0);

        totalListNominal += listPrice * item.quantity;
        totalCashNominal += cashPrice * item.quantity;

        let itemListDiscount = 0;
        let itemCashDiscount = 0;
        let badge = null;

        // 🛡️ CORTOCIRCUITO INMUNITARIO PARA COMBOS
        if (item.bundleInstanceId) {
            badge = {
                text: item.bundleName ? `Combo: ${item.bundleName}` : 'Combo Especial',
                type: 'applied',
            };

            const effectiveIsExempt = applyTax ? item.isTaxExempt : false;
            if (!effectiveIsExempt) {
                taxableSubtotalList += listPrice * item.quantity;
                taxableSubtotalCash += cashPrice * item.quantity;
            }

            return {
                ...item,
                listPrice,
                cashPrice,
                finalListPrice: listPrice,
                finalCashPrice: cashPrice,
                badge,
            };
        }

        const visibility = normalizeCatalogVisibility(item.catalogVisibility);

        // --- ⚔️ EVALUACIÓN A: PROMOCIONES (Lookup O(1)) ---
        const itemPidStr = String(item.productId);
        const applicablePromos =
            promotions?.filter((p: any) => p.is_active && promoLinkedSets.get(p.id)?.has(itemPidStr)) ||
            [];
        let bestPromo: any = null;
        let promoEffectivePct = 0;

        if (applicablePromos.length > 0) {
            applicablePromos.forEach((p) => {
                const eff =
                    p.promo_type === 'percentage'
                        ? Number(p.discount_percentage)
                        : p.promo_type === 'bogo' && (promoCounts[p.id] || 0) >= p.bogo_buy
                          ? ((p.bogo_buy - p.bogo_pay) / p.bogo_buy) * 100
                          : 0;
                if (eff > promoEffectivePct) {
                    promoEffectivePct = eff;
                    bestPromo = p;
                }
            });
        }

        // --- ⚔️ EVALUACIÓN B: MAYORISTA (Precio Fijo / Individual / Global) ---
        let wholesaleEffectivePct = 0;
        let wholesaleType = '';
        let missingQty = 0;
        let missingAmountUsd = 0;
        let targetPct = 0;
        let candidateUsedFixed = false;

        if (visibility !== 'retail_only') {
            if (item.productWholesaleActive) {
                const parentTotalQty = parentProductTally[item.productId];
                const minQty = Math.max(2, Number(item.productWholesaleMinQty || 6));
                const candidate = getItemWholesaleCandidate(item, false);
                candidateUsedFixed = candidate.hasFixed;

                if (candidate.pct > 0) {
                    projectedSavingsCashUsd += (cashPrice * item.quantity * candidate.pct) / 100;
                    projectedSavingsListUsd += (listPrice * item.quantity * candidate.pct) / 100;
                }

                if (parentTotalQty >= minQty) {
                    wholesaleEffectivePct = candidate.pct;
                    wholesaleType = 'individual';
                    if (wholesaleEffectivePct > 0) hasAnyWholesaleUnlocked = true;
                } else {
                    wholesaleType = 'individual_pending';
                    missingQty = minQty - parentTotalQty;
                    targetPct = round2(candidate.pct);
                }
            } else {
                const candidate = getItemWholesaleCandidate(item, true);
                candidateUsedFixed = candidate.hasFixed;

                if (candidate.pct > 0) {
                    projectedSavingsCashUsd += (cashPrice * item.quantity * candidate.pct) / 100;
                    projectedSavingsListUsd += (listPrice * item.quantity * candidate.pct) / 100;
                }

                if (isGlobalWholesaleMet) {
                    wholesaleEffectivePct = candidate.pct;
                    wholesaleType = candidate.hasFixed ? 'global_fixed' : 'global';
                } else if (config.active && candidate.pct > 0) {
                    wholesaleType = 'global_pending';
                    if (config.requirement_type === 'min_amount_usd') {
                        missingAmountUsd = round2(
                            Math.max(0, config.min_amount_usd - globalWholesaleProjectedCash)
                        );
                    } else {
                        missingQty = Math.max(0, config.min_items - globalWholesaleItemsCount);
                    }
                    targetPct = round2(candidate.pct);
                } else if (!config.active && candidate.hasFixed && candidate.pct > 0) {
                    // Tienda sin mínimo global pero con precio fijo mayorista en este ítem
                    wholesaleEffectivePct = candidate.pct;
                    wholesaleType = 'global_fixed';
                    hasAnyWholesaleUnlocked = true;
                }
            }
        }

        // --- 🏆 RESOLUCIÓN DE COLISIONES Y SMART BADGES ---
        let finalAppliedPct = 0;
        let winner = '';

        const formatPendingBadge = () => {
            if (wholesaleType === 'individual_pending' && missingQty > 0) {
                return `Faltan ${missingQty} para precio mayor${!candidateUsedFixed && targetPct > 0 ? ` (-${targetPct}%)` : ''}`;
            }
            if (wholesaleType === 'global_pending') {
                if (config.requirement_type === 'min_amount_usd' && missingAmountUsd > 0) {
                    return `Faltan $${missingAmountUsd.toFixed(2)} para precio mayor`;
                }
                if (missingQty > 0) {
                    return `Faltan ${missingQty} pzas para precio mayor`;
                }
            }
            return null;
        };

        if (promoEffectivePct >= wholesaleEffectivePct && promoEffectivePct > 0) {
            finalAppliedPct = promoEffectivePct;
            winner = 'promo';

            if (bestPromo && bestPromo.promo_type === 'percentage') {
                badge = { text: `${bestPromo.title} (-${promoEffectivePct}%)`, type: 'applied' };
            }

            if (targetPct > promoEffectivePct) {
                const pendingText = formatPendingBadge();
                if (pendingText) badge = { text: pendingText, type: 'pending' };
            }
        } else if (wholesaleEffectivePct > 0) {
            finalAppliedPct = wholesaleEffectivePct;
            winner = 'wholesale';
            const displayPct = Math.round(wholesaleEffectivePct);
            badge = {
                text:
                    candidateUsedFixed
                        ? `Precio Mayorista Activo`
                        : wholesaleType === 'individual'
                          ? `Al Mayor (-${displayPct}%)`
                          : `Al Mayor Surtido (-${displayPct}%)`,
                type: 'applied',
            };
        } else {
            const pendingText = formatPendingBadge();
            if (pendingText) {
                badge = { text: pendingText, type: 'pending' };
            }
        }

        // --- 🧮 APLICACIÓN MATEMÁTICA Y RUTEO CONTABLE ---
        if (finalAppliedPct > 0) {
            const discountFactor = finalAppliedPct / 100;
            itemListDiscount = listPrice * item.quantity * discountFactor;
            itemCashDiscount = cashPrice * item.quantity * discountFactor;

            if (winner === 'promo') {
                listPromoDiscounts += itemListDiscount;
                cashPromoDiscounts += itemCashDiscount;
            } else if (winner === 'wholesale') {
                wholesaleDiscountList += itemListDiscount;
                wholesaleDiscountCash += itemCashDiscount;
            }
        }

        const finalListPrice = listPrice - itemListDiscount / item.quantity;
        const finalCashPrice = cashPrice - itemCashDiscount / item.quantity;

        const effectiveIsExempt = applyTax ? item.isTaxExempt : false;
        if (!effectiveIsExempt) {
            taxableSubtotalList += finalListPrice * item.quantity;
            taxableSubtotalCash += finalCashPrice * item.quantity;
        }

        return { ...item, listPrice, cashPrice, finalListPrice, finalCashPrice, badge };
    });

    const missing = Math.max(0, round2(globalTarget - globalCurrent));
    const progressPct =
        globalTarget > 0 ? Math.min(100, Math.round((globalCurrent / globalTarget) * 100)) : 0;

    const wholesaleSummary: CartWholesaleSummary = {
        isStoreWholesaleActive: config.active,
        requirementType: config.requirement_type,
        target: globalTarget,
        current: globalCurrent,
        missing,
        progressPct,
        isGlobalUnlocked: isGlobalWholesaleMet,
        hasAnyWholesaleUnlocked,
        hasWholesaleOnlyItems,
        eligibleItemsCount,
        projectedSavingsCashUsd: round2(projectedSavingsCashUsd),
        projectedSavingsListUsd: round2(projectedSavingsListUsd),
        appliedSavingsCashUsd: round2(wholesaleDiscountCash),
        appliedSavingsListUsd: round2(wholesaleDiscountList),
    };

    return {
        processedItems,
        totalListNominal,
        totalCashNominal,
        listPromoDiscounts,
        cashPromoDiscounts,
        wholesaleDiscountList,
        wholesaleDiscountCash,
        finalBsModeUSD: totalListNominal - listPromoDiscounts,
        finalCashModeUSD: totalCashNominal - cashPromoDiscounts,
        taxableSubtotalList,
        taxableSubtotalCash,
        wholesaleSummary,
    };
}
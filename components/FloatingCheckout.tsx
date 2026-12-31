'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { ShoppingCart, ShoppingBag, X, Trash2, ArrowUpRight, ArrowLeft, Check, ChevronRight, Minus, Plus, Percent, MessageCircle, BadgeDollarSign, AlertCircle, TriangleAlert, ChevronLeft, ArrowRight, Package } from 'lucide-react'
import { normalizeThemeConfig } from '@/utils/themeAdapter'
import { useCart } from '@/app/store/useCart'
import { AnimatePresence, motion, Variants, useAnimation } from 'framer-motion'
import ProductCard from './ProductCard'
import CheckoutProcess from './CheckoutProcess'
import Image from 'next/image'
import { getOptimizedUrl } from '@/utils/cdn'
import { calculateCartEngine } from '@/utils/cartLogic'
import { getSupabase } from '@/lib/supabase-client'
import { feedback } from '@/app/store/useFeedBackStore'
import { formatUSD, formatVES } from '@/utils/currency'
import { normalizeWholesaleConfig, type CatalogMode } from '@/utils/wholesale'

interface CheckoutProps {
    rates: { usd: number, eur: number }
    currency: 'usd' | 'eur'
    phone: string
    storeName: string
    storeId: string
    storeConfig: any
    products: any[]
    promotions?: any[]
    affiliateCode?: string | null
    favoriteIds?: Set<string>
    campaignContext?: string | null
    catalogMode?: CatalogMode
}

export default function FloatingCheckout({ rates, currency, phone, storeName, storeId, storeConfig, products, promotions = [], affiliateCode = null, favoriteIds = new Set(), campaignContext = null, catalogMode = 'retail' }: CheckoutProps) {
    const activeTheme = useMemo(() => normalizeThemeConfig(storeConfig?.theme_config), [storeConfig?.theme_config])
    const items = useCart(state => state.items)
    const removeItem = useCart(state => state.removeItem)
    const removeBundle = useCart(state => state.removeBundle)
    const clearCart = useCart(state => state.clearCart)
    const updateQuantity = useCart(state => state.updateQuantity)
    const addOrderToHistory = useCart(state => state.addOrderToHistory)

    const [isOpen, setIsOpen] = useState(false)
    const [isCrossSellReady, setIsCrossSellReady] = useState(false)
    const [step, setStep] = useState(1)
    const stepRef = useRef(1)
    const [direction, setDirection] = useState(1)

    useEffect(() => {
        stepRef.current = step
    }, [step])

    // 🚀 DIFERIMIENTO DE CROSS-SELLING: Espera 320ms a que el cajón deslice a 120 FPS antes de montar sugerencias
    useEffect(() => {
        if (!isOpen) {
            setIsCrossSellReady(false);
            return;
        }
        const timer = setTimeout(() => setIsCrossSellReady(true), 320);
        return () => clearTimeout(timer);
    }, [isOpen]);

    // 🚀 ENRUTADOR ESPACIAL BLINDADO (Ignora transiciones al mismo paso activo)
    const changeStep = useCallback((newStep: number) => {
        setStep((prev) => {
            if (prev === newStep) return prev;
            setDirection(newStep > prev ? 1 : -1);
            return newStep;
        });
    }, []);

    // 🚀 INTERCEPTOR GLOBAL DE APERTURA (Nervio Receptor)
    useEffect(() => {
        const openCartFromAnywhere = () => {
            changeStep(1);
            setIsOpen(true);
        };

        window.addEventListener('toggleCartDrawer', openCartFromAnywhere);
        document.addEventListener('toggleCartDrawer', openCartFromAnywhere);

        return () => {
            window.removeEventListener('toggleCartDrawer', openCartFromAnywhere);
            document.removeEventListener('toggleCartDrawer', openCartFromAnywhere);
        };
    }, [changeStep]);

    const walletVariants: Variants = {
        initial: (direction: number) => ({
            y: direction > 0 ? "100%" : "-8%",
            zIndex: direction > 0 ? 50 : 10,
            opacity: direction > 0 ? 1 : 0.85
        }),
        animate: {
            y: "0%",
            zIndex: 30,
            opacity: 1,
            transition: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.38 }
        },
        exit: (direction: number) => ({
            y: direction < 0 ? "100%" : "-8%",
            zIndex: direction < 0 ? 50 : 10,
            opacity: direction < 0 ? 1 : 0,
            transition: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.35 }
        })
    };

    const scrollVariants: Variants = {
        initial: { overflowY: "auto" },
        animate: { overflowY: "auto" },
        exit: { overflowY: "hidden", transition: { duration: 0 } }
    };

    const cartControls = useAnimation()

    // 🚀 INTERCEPTOR NATIVO DE HISTORIAL (Sin stale closure en step)
    useEffect(() => {
        if (!isOpen) return;
        const modalId = `checkout-modal-${Date.now()}`;
        window.history.pushState({ modalId }, '');

        const handlePopState = () => {
            setIsOpen(false);
            setTimeout(() => {
                setIsWhatsAppInterception(false);
                if (stepRef.current === 3) changeStep(1);
            }, 280);
        };

        window.addEventListener('popstate', handlePopState);

        return () => {
            window.removeEventListener('popstate', handlePopState);
            if (window.history.state?.modalId === modalId) {
                window.history.go(-1);
            }
        };
    }, [isOpen, changeStep]);

    useEffect(() => {
        const handleImpact = () => {
            // Saltamos la cola de renderizado. 
            // y: [0, 5, -3, 0] -> Se hunde por el peso, rebota, se asienta.
            // scale: [1, 0.85, 1.15, 1] -> Se aplasta, se estira, recupera su forma.

            if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(10)
            cartControls.start({
                y: [0, 5, -3, 0],
                scale: [1, 0.85, 1.15, 1],
                transition: {
                    duration: 0.4,
                    ease: "easeInOut",
                    times: [0, 0.2, 0.6, 1] // Sincronización milimétrica de los fotogramas
                }
            });
        };
        document.addEventListener('cartImpact', handleImpact);
        return () => document.removeEventListener('cartImpact', handleImpact);
    }, [cartControls]);

    const [whatsappUrl, setWhatsappUrl] = useState('')
    const [generatedOrderNumber, setGeneratedOrderNumber] = useState<number | null>(null)
    const [generatedOrderId, setGeneratedOrderId] = useState<string | null>(null) // 🚀 NUEVO ESTADO
    const [isWhatsAppInterception, setIsWhatsAppInterception] = useState(false) // 🚀 NUEVO: Peaje Psicológico
    const [hasClickedWhatsApp, setHasClickedWhatsApp] = useState(false) // 🚀 NUEVO: Memoria de acción

    // 🛡️ CENTINELA EN CALIENTE (FinOps): Audita contra Postgres SOLO 1 VEZ por apertura de bolsa (no en cada clic de + / -)
    // y difiere la petición 380ms para no competir con la animación de entrada del cajón.
    const hasAuditedThisOpenRef = useRef(false)

    useEffect(() => {
        if (!isOpen) {
            hasAuditedThisOpenRef.current = false
            return
        }
        if (items.length === 0 || hasAuditedThisOpenRef.current) return

        hasAuditedThisOpenRef.current = true

        const timer = setTimeout(async () => {
            const currentItems = useCart.getState().items
            const looseItems = currentItems.filter(i => !i.bundleInstanceId)
            if (looseItems.length === 0) return

            const productIds = Array.from(new Set(looseItems.map(i => i.productId)))
            const supabase = getSupabase()

            try {
                const { data: freshProducts } = await supabase
                    .from('products')
                    .select('id, usd_cash_price, usd_penalty, status, wholesale_active, wholesale_min_qty, wholesale_discount_pct, wholesale_price_usd, catalog_visibility, product_variants(id, override_usd_price, override_usd_penalty, override_wholesale_price_usd)')
                    .in('id', productIds)

                if (freshProducts && freshProducts.length > 0) {
                    const priceChanged = useCart.getState().reconcilePrices(freshProducts)

                    if (priceChanged) {
                        feedback.toast.info(
                            'Precios actualizados',
                            'Los artículos de tu bolsa se sincronizaron con su valor oficial vigente.'
                        )
                    }
                }
            } catch (err) {
                console.error('Silencioso: Error verificando precios en caliente:', err)
            }
        }, 380)

        return () => clearTimeout(timer)
    }, [isOpen, items.length])

    // 🚀 EFECTO 2: Enrutador Automático (Sin doble disparo cuando ya está en step 1)
    useEffect(() => {
        if (isOpen && items.length === 0 && generatedOrderNumber) {
            changeStep(3);
        } else if (isOpen && items.length > 0 && step !== 1 && step !== 2) {
            changeStep(1);
        }
    }, [isOpen, items.length, generatedOrderNumber, step, changeStep]);

    const [hasFiredConfetti, setHasFiredConfetti] = useState(false);

    // 🚀 EFECTO 3: Limpiador Inteligente Anti-Zombies
    useEffect(() => {
        if (items.length > 0 && generatedOrderNumber) {
            setGeneratedOrderNumber(null);
            setGeneratedOrderId(null);
            setHasClickedWhatsApp(false);
            setHasFiredConfetti(false);
            if (step === 3) changeStep(1); // 🚀 Si añade un producto, lo regresamos a la bolsa
        }
    }, [items.length]);

    // 🚀 EFECTO DE DOPAMINA (CONFETI INTELIGENTE BLINDADO)
    useEffect(() => {
        // 🚀 CRÍTICO: Añadimos isOpen para que jamás dispare si el cajón está cerrado
        if (step === 3 && !isWhatsAppInterception && !hasFiredConfetti && isOpen) {

            const triggerConfetti = () => {
                setHasFiredConfetti(true);
                if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([30, 50, 30, 50, 50]);

                const duration = 2000;
                const end = Date.now() + duration;

                const frame = () => {
                    import('canvas-confetti').then((confetti) => {
                        confetti.default({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors: ['#111111', '#059669', '#25D366'], zIndex: 999999 });
                        confetti.default({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors: ['#111111', '#059669', '#25D366'], zIndex: 999999 });
                    });
                    if (Date.now() < end) requestAnimationFrame(frame);
                };
                frame();
            };

            // 🧠 RETRASO TÁCTICO: Le damos 500ms al Sistema Operativo para saltar a WhatsApp.
            const timeoutId = setTimeout(() => {
                if (document.visibilityState === 'visible') {
                    // Si después de medio segundo sigue aquí (le dio a Omitir), disparamos.
                    triggerConfetti();
                } else {
                    // Si se fue a WhatsApp, dejamos la trampa armada para cuando regrese.
                    const handleVisibility = () => {
                        if (document.visibilityState === 'visible') {
                            triggerConfetti();
                            document.removeEventListener('visibilitychange', handleVisibility);
                        }
                    };
                    document.addEventListener('visibilitychange', handleVisibility);
                }
            }, 500);

            // Limpiamos el timeout si el usuario cierra el modal rápido
            return () => clearTimeout(timeoutId);
        }
    }, [step, isWhatsAppInterception, hasFiredConfetti, isOpen]);

    const handleOpenModal = () => { changeStep(1); setIsOpen(true); } // 🚀 Actualizado

    // 🚀 CIERRE SEGURO: Evitamos el Estado Zombie
    const handleCloseModal = () => {
        setIsOpen(false);
        setTimeout(() => {
            setIsWhatsAppInterception(false);
            if (step === 3) changeStep(1); // 🚀 Forzamos volver a la bolsa al cerrar
        }, 300);
    }

    const isEurMode = currency === 'eur'
    const activeRate = isEurMode ? rates.eur : rates.usd
    const currencySymbol = '$'
    const isRestaurant = storeConfig?.store_type === 'restaurant';

    const wholesale = useMemo(
        () => normalizeWholesaleConfig(storeConfig?.wholesale_config, storeConfig?.store_type),
        [storeConfig?.wholesale_config, storeConfig?.store_type]
    )

    // --- 🚀 MOTOR DE RECOMENDACIONES (Cortocircuitado cuando la bolsa está cerrada) ---
    const recommendedProducts = useMemo(() => {
        if (!isOpen || items.length === 0 || !products || products.length === 0) return []
        const cartCategories = Array.from(new Set(items.map(item => item.category?.toLowerCase() || '')))
        const cartProductIds = new Set(items.map(item => item.productId))
        const recommendations = products.filter(p => {
            if (cartProductIds.has(p.id)) return false
            if ((p.stock || 0) <= 0 && (!p.product_variants || p.product_variants.every((v: any) => (v.stock || 0) <= 0))) return false
            return cartCategories.includes(p.category?.toLowerCase() || '')
        })
        return recommendations.slice(0, 10)
    }, [isOpen, items, products])

    // --- 🚀 MÁQUINA DE SCROLL Y ESTADO REACTIVO PARA SUGERENCIAS (Con Guardián de Igualdad) ---
    const recommendScrollRef = useRef<HTMLDivElement>(null)
    const [scrollStatus, setScrollStatus] = useState({ left: false, right: false })

    const checkScrollStatus = useCallback(() => {
        if (!recommendScrollRef.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = recommendScrollRef.current;

        const canScrollLeft = scrollLeft > 2;
        const canScrollRight = scrollLeft + clientWidth < scrollWidth - 2;

        setScrollStatus(prev =>
            prev.left === canScrollLeft && prev.right === canScrollRight
                ? prev
                : { left: canScrollLeft, right: canScrollRight }
        );
    }, []);

    const scrollRecommend = useCallback((dir: 'left' | 'right') => {
        if (recommendScrollRef.current) {
            const container = recommendScrollRef.current;
            const scrollAmount = container.clientWidth * 0.75;
            container.scrollBy({
                left: dir === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            });
        }
    }, []);

    useEffect(() => {
        if (!isOpen || !isCrossSellReady) return;
        const timer = setTimeout(() => {
            checkScrollStatus();
        }, 120);

        window.addEventListener('resize', checkScrollStatus);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', checkScrollStatus);
        };
    }, [isOpen, isCrossSellReady, recommendedProducts, checkScrollStatus]);

    const recommendedMaskStyle = useMemo(() => {
        const fadeWidth = '32px';
        const leftMask = scrollStatus.left ? `transparent 0%, #000 ${fadeWidth}` : `#000 0%`;
        const rightMask = scrollStatus.right ? `#000 calc(100% - ${fadeWidth}), transparent 100%` : `#000 100%`;
        return { WebkitMaskImage: `linear-gradient(to right, ${leftMask}, ${rightMask})`, maskImage: `linear-gradient(to right, ${leftMask}, ${rightMask})` };
    }, [scrollStatus]);

    // --- 🚀 MOTOR MATEMÁTICO PRINCIPAL ---
    const totalItemsCount = useMemo(() => items.reduce((acc, item) => acc + item.quantity, 0), [items])

    const fiscalProfile = storeConfig?.fiscal_profile || 'informal';
    const isStrictTax = fiscalProfile === 'ordinary' || fiscalProfile === 'special';

    const cartEngine = useMemo(() => {
        return calculateCartEngine(items, promotions, isStrictTax, wholesale);
    }, [items, promotions, isStrictTax, wholesale]);

    const { wholesaleDiscountList, wholesaleDiscountCash, wholesaleSummary } = cartEngine;

    // 💎 MOTOR DE AGRUPACIÓN DE BOLSA (Cortocircuitado cuando !isOpen y O(1) sin items.find)
    const displayGroups = useMemo(() => {
        if (!isOpen) return [];
        const groups: Array<
            | { type: 'single'; item: any }
            | {
                type: 'bundle';
                bundleInstanceId: string;
                bundleName: string;
                items: any[];
                quantity: number;
                totalFinalPrice: number;
                totalListPrice: number;
                maxStock: number;
            }
        > = [];

        const bundleMap = new Map<string, any[]>();

        cartEngine.processedItems.forEach((processedItem: any) => {
            const bundleInstanceId = processedItem.bundleInstanceId;

            if (bundleInstanceId) {
                if (!bundleMap.has(bundleInstanceId)) {
                    bundleMap.set(bundleInstanceId, []);
                }
                bundleMap.get(bundleInstanceId)!.push({
                    ...processedItem,
                    original: processedItem
                });
            } else {
                groups.push({
                    type: 'single',
                    item: processedItem
                });
            }
        });

        bundleMap.forEach((bundleItems, bundleInstanceId) => {
            const first = bundleItems[0];
            const bundleName = first.bundleName || 'Combo Especial';

            const ratio = Number(first.bundleItemRatio || 1);
            const bundleQuantity = Math.max(1, Math.round(first.quantity / ratio));

            const totalFinalPrice = bundleItems.reduce((acc, it) => acc + (it.finalListPrice * it.quantity), 0);
            const totalListPrice = bundleItems.reduce((acc, it) => acc + (it.listPrice * it.quantity), 0);
            const maxStock = Math.min(...bundleItems.map(it => Math.floor((it.maxStock ?? 9999) / (it.bundleItemRatio || 1))));

            groups.push({
                type: 'bundle',
                bundleInstanceId,
                bundleName,
                items: bundleItems,
                quantity: bundleQuantity,
                totalFinalPrice,
                totalListPrice,
                maxStock: Math.max(1, maxStock)
            });
        });

        return groups;
    }, [isOpen, cartEngine.processedItems]);

    const isWholesaleActive = wholesaleSummary.isGlobalUnlocked;

    const afterItemDiscountsList = Math.max(0, cartEngine.finalBsModeUSD - wholesaleDiscountList);
    const afterItemDiscountsCash = Math.max(0, cartEngine.finalCashModeUSD - wholesaleDiscountCash);

    const affiliate = storeConfig?.affiliate_config || { active: false, buyer_discount_pct: 0 };
    const isAffiliateActive = affiliate.active && affiliateCode;
    const affiliateDiscountList = isAffiliateActive
        ? Number((afterItemDiscountsList * (affiliate.buyer_discount_pct / 100)).toFixed(2))
        : 0;
    const affiliateDiscountCash = isAffiliateActive
        ? Number((afterItemDiscountsCash * (affiliate.buyer_discount_pct / 100)).toFixed(2))
        : 0;

    // --- 🚀 LÓGICA DE IMPUESTOS PÚBLICOS (SENIAT - SIN DOBLE DESCUENTO MAYORISTA) ---
    const taxPct = storeConfig?.default_tax_percentage || 16;

    // 🚀 Bases imponibles exactas (promos y mayorista ya vienen descontados en finalListPrice / finalCashPrice)
    const { safeTaxableSubtotalList, safeTaxableSubtotalCash } = useMemo(() => {
        return cartEngine.processedItems.reduce(
            (acc: { safeTaxableSubtotalList: number; safeTaxableSubtotalCash: number }, item: any) => {
                if (item?.isTaxExempt === true) return acc;
                return {
                    safeTaxableSubtotalList: acc.safeTaxableSubtotalList + item.finalListPrice * item.quantity,
                    safeTaxableSubtotalCash: acc.safeTaxableSubtotalCash + item.finalCashPrice * item.quantity,
                };
            },
            { safeTaxableSubtotalList: 0, safeTaxableSubtotalCash: 0 }
        );
    }, [cartEngine.processedItems]);

    // Solo prorrateamos descuentos a nivel de orden (afiliado), nunca mayorista de nuevo
    const affiliateMultList =
        afterItemDiscountsList > 0
            ? Math.max(0, 1 - affiliateDiscountList / afterItemDiscountsList)
            : 1;
    const affiliateMultCash =
        afterItemDiscountsCash > 0
            ? Math.max(0, 1 - affiliateDiscountCash / afterItemDiscountsCash)
            : 1;

    const step1TaxAmountUSD = isStrictTax
        ? Number((safeTaxableSubtotalList * affiliateMultList * (taxPct / 100)).toFixed(2))
        : 0;
    const step1TaxAmountCashUSD = isStrictTax
        ? Number((safeTaxableSubtotalCash * affiliateMultCash * (taxPct / 100)).toFixed(2))
        : 0;

    // --- TOTALES FINALES DEL PASO 1 (Sincronizados 1:1 con Checkout, POS y ABC Digital) ---
    const step1GrandTotalUSD = Number(
        Math.max(0, afterItemDiscountsList - affiliateDiscountList + step1TaxAmountUSD).toFixed(2)
    );
    const step1GrandTotalBs = step1GrandTotalUSD * activeRate;

    const step1CashBeforeIgtfUSD = Number(
        Math.max(0, afterItemDiscountsCash - affiliateDiscountCash + step1TaxAmountCashUSD).toFixed(2)
    );
    const isStep1IgtfActive =
        fiscalProfile === 'special' &&
        Boolean(storeConfig?.digital_invoicing_active) &&
        Boolean(storeConfig?.igtf_active);
    const step1CashIgtfUSD = isStep1IgtfActive
        ? Number((step1CashBeforeIgtfUSD * 0.03).toFixed(2))
        : 0;
    const step1CashUSD = Number((step1CashBeforeIgtfUSD + step1CashIgtfUSD).toFixed(2));
    const step1FxSavings = Math.max(0, Number((step1GrandTotalUSD - step1CashUSD).toFixed(2)));

    // 💎 RESOLUTOR POLIMÓRFICO DEL INTERIOR DE LA BOLSA POR PLANTILLA
    const cardStyle = activeTheme.layout?.card_style || 'standard';
    const bagTheme = useMemo(() => {
        const isEditorial = cardStyle === 'editorial';
        const isHardware = cardStyle === 'dense_hardware';
        const isBrutalist = cardStyle === 'brutalist';
        const isBeauty = cardStyle === 'food_menu';
        const isModular = cardStyle === 'modular_tech';
        const isSharp = isHardware || isBrutalist || activeTheme.shapes?.button_shape === 'sharp';

        return {
            isEditorial,
            isHardware,
            isBrutalist,
            isBeauty,
            isModular,
            isSharp,
            headerTitleClass: isEditorial
                ? 'font-heading text-2xl font-normal tracking-wide'
                : isHardware
                    ? 'font-mono text-lg font-bold uppercase tracking-wider'
                    : isBrutalist
                        ? 'font-heading text-xl font-black uppercase tracking-wider'
                        : isBeauty
                            ? 'font-heading text-2xl font-bold tracking-tight'
                            : 'text-xl font-black tracking-tight',
            dividerClass: isEditorial
                ? 'border-[var(--store-border)]/30'
                : isHardware || isBrutalist
                    ? 'border-[var(--store-border)]/70'
                    : 'border-[var(--store-border)]/35',
            thumbClass: isEditorial
                ? 'w-[72px] h-[90px] rounded-[var(--radius-card)]'
                : isSharp
                    ? 'w-20 h-20 rounded-none'
                    : isBeauty
                        ? 'w-20 h-20 rounded-2xl'
                        : 'w-20 h-20 rounded-xl',
            stepperWrapClass: isEditorial
                ? 'rounded-full border border-[var(--store-border)]/60 bg-transparent'
                : isSharp
                    ? 'rounded-none border border-[var(--store-border)] bg-[var(--store-bg)]'
                    : isBeauty
                        ? 'rounded-full border border-[var(--store-border)]/60 bg-[var(--store-bg)]'
                        : 'rounded-[var(--radius-btn)] border border-[var(--store-border)]/60 bg-[var(--store-bg)]',
            ctaLabel: isEditorial
                ? 'Proceder al Pago'
                : isHardware
                    ? 'Confirmar Orden'
                    : isRestaurant
                        ? 'Continuar Pedido'
                        : 'Ir al Checkout',
            showSku: isHardware || isModular
        };
    }, [cardStyle, activeTheme.shapes?.button_shape, isRestaurant]);

    // 💎 DETECTOR REAL DE MÉTODOS EN DIVISAS (Cero promesas falsas si la tienda no usa Zelle)
    const activeFxPaymentSummary = useMemo(() => {
        const pc = storeConfig?.payment_config || {};
        const methods: string[] = [];
        if (pc.cash?.active) methods.push('Efectivo');
        if (pc.zelle?.active) methods.push('Zelle');
        if (pc.binance?.active) methods.push('Binance');
        if (pc.paypal?.active) methods.push('PayPal');
        if (pc.zinli?.active) methods.push('Zinli');
        if (pc.wally?.active) methods.push('Wally');

        if (methods.length === 0) return 'Paga en Divisas';
        if (methods.length === 1) return `Paga con ${methods[0]}`;
        if (methods.length === 2) return `Paga con ${methods[0]} o ${methods[1]}`;
        return `Paga con ${methods.slice(0, 2).join(', ')} o ${methods[2]}`;
    }, [storeConfig?.payment_config]);

    // 💎 MAPA O(1) DE PROMOCIONES ACTIVAS PARA CROSS-SELLING (Paridad 1:1 con el catálogo principal)
    const crossSellPromoMap = useMemo(() => {
        const map = new Map<string, any>();
        if (!isOpen || !promotions || promotions.length === 0) return map;

        const getEff = (p: any) =>
            p.promo_type === 'percentage'
                ? Number(p.discount_percentage || 0)
                : p.promo_type === 'bogo' && Number(p.bogo_buy) > 0
                    ? ((Number(p.bogo_buy) - Number(p.bogo_pay)) / Number(p.bogo_buy)) * 100
                    : 0;

        promotions.forEach((promo: any) => {
            if (!promo.is_active || !Array.isArray(promo.linked_products)) return;
            const eff = getEff(promo);
            promo.linked_products.forEach((rawId: any) => {
                const pid = String(rawId);
                const prev = map.get(pid);
                if (!prev || eff > getEff(prev)) map.set(pid, promo);
            });
        });

        return map;
    }, [isOpen, promotions]);

    const modalVariants: Variants = {
        hidden: {
            opacity: 0,
            y: typeof window !== 'undefined' && window.innerWidth < 768 ? "100%" : 0,
            x: typeof window !== 'undefined' && window.innerWidth >= 768 ? "100%" : 0
        },
        visible: {
            opacity: 1,
            y: 0,
            x: 0,
            transition: { duration: 0.34, ease: [0.32, 0.72, 0, 1] }
        },
        exit: {
            opacity: 0,
            y: typeof window !== 'undefined' && window.innerWidth < 768 ? "100%" : 0,
            x: typeof window !== 'undefined' && window.innerWidth >= 768 ? "100%" : 0,
            transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] }
        }
    }


    return (
        <>

            {/* 🚀 GATILLO MOBILE DINÁMICO (6 Plantillas Homologadas con data-cart-target & formatUSD/VES) */}
            <AnimatePresence mode="wait">
                {!isOpen && (items.length > 0 || (generatedOrderNumber && !hasClickedWhatsApp)) && (
                    <motion.div
                        id="floating-checkout-trigger"
                        initial={{ y: "120%", opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: "120%", opacity: 0 }}
                        transition={{ type: "spring", damping: 26, stiffness: 220 }}
                        layout
                        className={`fixed z-50 ${isRestaurant
                            ? 'bottom-0 left-0 right-0 p-4 md:p-6 bg-gradient-to-t from-[var(--store-bg)] via-[var(--store-bg)]/90 to-transparent pointer-events-none pb-[calc(1rem+env(safe-area-inset-bottom))]'
                            : cardStyle === 'editorial'
                                ? 'bottom-5 left-4 right-4 md:hidden'
                                : 'bottom-0 left-0 right-0 md:hidden'
                            }`}
                    >

                        {/* 💎 MICRO-RIEL DE PROGRESO MAYORISTA EN DOCK MÓVIL */}
                        {!isRestaurant && items.length > 0 && wholesale.active && (catalogMode === 'wholesale' || wholesaleSummary.eligibleItemsCount > 0) && (
                            <div
                                onClick={() => setIsOpen(true)}
                                className={`w-full bg-[var(--store-surface)]/95 backdrop-blur-xl border-t border-[var(--store-border)]/50 px-4 py-1.5 cursor-pointer select-none ${cardStyle === 'editorial' ? 'rounded-t-2xl mb-1 border border-[var(--store-border)]/50 rounded-b-2xl' : ''
                                    }`}
                            >
                                <div className="flex items-center justify-between gap-2 text-[10px] leading-none mb-1.5">
                                    <span
                                        style={{ color: wholesaleSummary.isGlobalUnlocked ? 'var(--store-incentive)' : 'var(--store-text-main)' }}
                                        className="font-semibold truncate"
                                    >
                                        {wholesaleSummary.isGlobalUnlocked
                                            ? wholesaleSummary.appliedSavingsListUsd > 0
                                                ? `Tarifa mayorista activa · Ahorras ${formatUSD(wholesaleSummary.appliedSavingsListUsd)}`
                                                : 'Tarifa mayorista activa'
                                            : wholesaleSummary.requirementType === 'min_amount_usd'
                                                ? `Agrega ${formatUSD(wholesaleSummary.missing)} más para precio mayorista`
                                                : `Agrega ${wholesaleSummary.missing} ${wholesaleSummary.missing === 1 ? 'pieza más' : 'piezas más'} para precio mayorista`}
                                    </span>
                                    <span className="font-mono font-bold text-[var(--store-surface-text)] tabular-nums shrink-0">
                                        {wholesaleSummary.requirementType === 'min_amount_usd'
                                            ? `${formatUSD(wholesaleSummary.current)}/${formatUSD(wholesaleSummary.target)}`
                                            : `${wholesaleSummary.current}/${wholesaleSummary.target}`}
                                    </span>
                                </div>
                                <div className="w-full h-[2px] bg-[var(--store-border)]/50 rounded-full overflow-hidden">
                                    <motion.div
                                        initial={false}
                                        animate={{ width: `${wholesaleSummary.progressPct}%` }}
                                        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                                        style={{
                                            backgroundColor: wholesaleSummary.isGlobalUnlocked
                                                ? 'var(--store-incentive)'
                                                : 'var(--store-primary)'
                                        }}
                                        className="h-full rounded-full"
                                    />
                                </div>
                            </div>
                        )}
                        {isRestaurant ? (
                            /* PÍLDORA FLOTANTE FOODTECH EN ESCRITORIO */
                            <div className="hidden md:block fixed bottom-6 right-8 z-50 pointer-events-auto">
                                {items.length > 0 ? (
                                    <motion.button
                                        data-cart-target="true"
                                        whileHover={{ scale: 1.03 }}
                                        whileTap={{ scale: 0.96 }}
                                        onClick={() => setIsOpen(true)}
                                        className="h-14 px-6 rounded-full bg-[var(--store-text-main)] text-[var(--store-bg)] flex items-center gap-4 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.32)] border border-white/10 active:opacity-95 transition-all cursor-pointer"
                                    >
                                        <motion.div animate={cartControls} className="relative flex items-center justify-center shrink-0">
                                            <ShoppingBag size={20} strokeWidth={2} />
                                            {totalItemsCount > 0 && (
                                                <span
                                                    className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[9px] font-black flex items-center justify-center border-2 leading-none"
                                                    style={{
                                                        backgroundColor: 'var(--store-bg)',
                                                        color: 'var(--store-text-main)',
                                                        borderColor: 'var(--store-text-main)'
                                                    }}
                                                >
                                                    {totalItemsCount}
                                                </span>
                                            )}
                                        </motion.div>

                                        <span className="font-bold text-xs uppercase tracking-wider">Ver Pedido</span>

                                        <div className="w-px h-5 bg-white/20 shrink-0" />

                                        <div className="flex flex-col items-end leading-none text-right">
                                            <span className="font-mono font-black text-sm tracking-tight tabular-nums">
                                                {formatUSD(step1GrandTotalUSD)}
                                            </span>
                                            <span className="font-mono text-[9px] font-medium opacity-75 tabular-nums mt-0.5">
                                                {formatVES(step1GrandTotalBs)}
                                            </span>
                                        </div>
                                    </motion.button>
                                ) : (
                                    <motion.button
                                        whileHover={{ scale: 1.03 }}
                                        whileTap={{ scale: 0.96 }}
                                        onClick={() => setIsOpen(true)}
                                        className="h-12 px-5 rounded-full bg-[var(--store-surface)] text-[var(--store-text-main)] flex items-center gap-2.5 shadow-lg border border-[var(--store-border)] cursor-pointer"
                                    >
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider">
                                            Pedido #{generatedOrderNumber}
                                        </span>
                                        <span className="text-xs font-bold text-emerald-600">
                                            Confirmar WhatsApp
                                        </span>
                                    </motion.button>
                                )}
                            </div>
                        ) : cardStyle === 'brutalist' ? (
                            /* 🏴‍☠️ STREETWEAR MODERN: Dock Táctico Sin Clichés */
                            <div className="w-full bg-[var(--store-surface)] border-t border-[var(--store-border)]/70 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                                {items.length > 0 ? (
                                    <div className="flex items-center justify-between gap-4">
                                        <div
                                            className="flex items-center gap-3 cursor-pointer select-none flex-1 min-w-0"
                                            onClick={() => setIsOpen(true)}
                                        >
                                            <div className="relative shrink-0" data-cart-target="true">
                                                <motion.div
                                                    animate={cartControls}
                                                    className="w-10 h-10 text-[var(--store-text-main)] flex items-center justify-center"
                                                >
                                                    <ShoppingBag size={20} strokeWidth={2} />
                                                </motion.div>
                                                <span className="absolute -top-0.5 -right-0.5 bg-[var(--store-primary)] text-[var(--store-primary-text)] font-mono text-[9px] font-black min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full border border-[var(--store-surface)]">
                                                    {totalItemsCount}
                                                </span>
                                            </div>

                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xl font-bold text-[var(--store-text-main)] leading-none tracking-tight tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <span className="text-[10px] font-mono text-[var(--store-surface-text)] tracking-wider mt-1 leading-none tabular-nums truncate">
                                                    {formatVES(step1GrandTotalBs)}
                                                </span>
                                            </div>
                                        </div>

                                        <motion.button
                                            whileTap={{ scale: 0.96 }}
                                            onClick={() => setIsOpen(true)}
                                            className="h-11 px-6 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 border border-[var(--store-border)]/40 transition-all shrink-0 cursor-pointer"
                                        >
                                            <span>Pagar</span>
                                            <ArrowRight size={14} strokeWidth={2.25} />
                                        </motion.button>
                                    </div>
                                ) : (
                                    <div
                                        className="flex items-center justify-between w-full cursor-pointer select-none gap-3"
                                        onClick={() => setIsOpen(true)}
                                    >
                                        <div className="flex flex-col min-w-0 flex-1">
                                            <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-[var(--store-surface-text)] font-bold">
                                                Pedido #{generatedOrderNumber}
                                            </span>
                                            <span className="text-xs font-bold text-[var(--store-text-main)] truncate uppercase mt-0.5">
                                                Confirmar por WhatsApp
                                            </span>
                                        </div>
                                        <button className="h-10 px-4 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider shrink-0">
                                            <MessageCircle size={14} strokeWidth={2.25} />
                                            <span>Enviar</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : cardStyle === 'dense_hardware' ? (
                            /* 🛠️ INDUSTRIAL PRO: Consola de Precisión con data-cart-target */
                            <div className="w-full bg-[var(--store-surface)] border-t border-[var(--store-border)] flex items-stretch pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] h-[66px]">
                                {items.length > 0 ? (
                                    <>
                                        <div
                                            className="flex flex-col justify-center px-4 flex-1 min-w-0 cursor-pointer"
                                            onClick={() => setIsOpen(true)}
                                        >
                                            <span className="text-[9px] font-mono font-bold text-[var(--store-surface-text)] uppercase tracking-[0.16em] truncate mb-0.5">
                                                Total Orden
                                            </span>
                                            <div className="flex items-baseline gap-2 truncate">
                                                <span className="text-lg font-mono font-black text-[var(--store-text-main)] leading-none tracking-tight tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <span className="text-[10px] font-mono font-medium text-[var(--store-surface-text)] tabular-nums truncate">
                                                    {formatVES(step1GrandTotalBs)}
                                                </span>
                                            </div>
                                        </div>

                                        <motion.button
                                            data-cart-target="true"
                                            whileTap={{ scale: 0.97 }}
                                            onClick={() => setIsOpen(true)}
                                            className="px-5 bg-[var(--store-primary)] text-[var(--store-primary-text)] flex items-center justify-center gap-2 border-l border-[var(--store-border)] transition-opacity hover:opacity-90 shrink-0 select-none cursor-pointer"
                                        >
                                            <motion.div animate={cartControls} className="flex items-center gap-2">
                                                <span className="font-mono font-bold text-xs uppercase tracking-wider">
                                                    Pagar
                                                </span>
                                                <span className="min-w-[18px] h-[18px] px-1 rounded-xs bg-[var(--store-primary-text)]/15 text-[var(--store-primary-text)] font-mono text-[10px] font-black flex items-center justify-center leading-none">
                                                    {totalItemsCount}
                                                </span>
                                            </motion.div>
                                            <ArrowRight size={14} strokeWidth={2.25} className="opacity-80" />
                                        </motion.button>
                                    </>
                                ) : (
                                    <div className="flex items-stretch w-full cursor-pointer" onClick={() => setIsOpen(true)}>
                                        <div className="flex flex-col justify-center px-4 flex-1 min-w-0">
                                            <span className="text-[9px] font-mono font-bold text-[var(--store-surface-text)] uppercase tracking-[0.16em] truncate mb-0.5">
                                                Orden Pendiente
                                            </span>
                                            <span className="text-sm font-mono font-black text-[var(--store-text-main)] tracking-tight truncate leading-tight">
                                                Pedido #{generatedOrderNumber}
                                            </span>
                                        </div>
                                        <motion.button
                                            whileTap={{ scale: 0.97 }}
                                            className="px-5 bg-[var(--store-primary)] text-[var(--store-primary-text)] flex items-center justify-center gap-2 border-l border-[var(--store-border)] shrink-0"
                                        >
                                            <MessageCircle size={15} strokeWidth={2} />
                                            <span className="font-mono font-bold text-xs uppercase tracking-wider">Enviar</span>
                                        </motion.button>
                                    </div>
                                )}
                            </div>
                        ) : cardStyle === 'editorial' ? (
                            /* 💎 MINIMAL LUXURY: Cápsula Editorial Legible con data-cart-target */
                            <div className="w-full backdrop-blur-2xl bg-[var(--store-bg)]/90 border border-[var(--store-border)]/50 rounded-full shadow-[0_12px_36px_rgba(0,0,0,0.08)] flex items-stretch overflow-hidden h-[62px]">
                                {items.length > 0 ? (
                                    <>
                                        <div className="flex flex-col justify-center px-6 flex-1 cursor-pointer min-w-0" onClick={() => setIsOpen(true)}>
                                            <span className="text-[9px] font-semibold text-[var(--store-surface-text)] uppercase tracking-[0.2em] mb-0.5 truncate">
                                                Subtotal
                                            </span>
                                            <div className="flex items-baseline gap-2 truncate">
                                                <span className="text-lg font-heading font-medium text-[var(--store-text-main)] leading-none tracking-tight tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <span className="text-[10px] font-mono text-[var(--store-surface-text)] tracking-wide tabular-nums truncate">
                                                    {formatVES(step1GrandTotalBs)}
                                                </span>
                                            </div>
                                        </div>
                                        <motion.button
                                            data-cart-target="true"
                                            whileTap={{ scale: 0.96 }}
                                            onClick={() => setIsOpen(true)}
                                            className="px-6 bg-transparent text-[var(--store-text-main)] flex items-center justify-center gap-2.5 border-l border-[var(--store-border)]/45 shrink-0 cursor-pointer"
                                        >
                                            <motion.div animate={cartControls} className="relative flex items-center justify-center">
                                                <ShoppingBag size={16} strokeWidth={1.5} />
                                                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 bg-[var(--store-text-main)] text-[var(--store-bg)] rounded-full flex items-center justify-center text-[8px] font-bold leading-none">
                                                    {totalItemsCount}
                                                </span>
                                            </motion.div>
                                            <span className="font-semibold text-[10px] uppercase tracking-[0.2em]">Bolsa</span>
                                        </motion.button>
                                    </>
                                ) : (
                                    <div className="flex items-stretch w-full cursor-pointer" onClick={() => setIsOpen(true)}>
                                        <div className="flex flex-col justify-center px-6 flex-1 min-w-0">
                                            <span className="text-[9px] font-semibold text-[var(--store-surface-text)] uppercase tracking-[0.2em] mb-0.5 truncate">
                                                Pendiente
                                            </span>
                                            <span className="text-sm font-heading font-medium text-[var(--store-text-main)] tracking-wide truncate">
                                                Orden #{generatedOrderNumber}
                                            </span>
                                        </div>
                                        <motion.button
                                            whileTap={{ scale: 0.96 }}
                                            className="px-6 bg-transparent text-[var(--store-text-main)] flex items-center justify-center gap-2 border-l border-[var(--store-border)]/45 shrink-0"
                                        >
                                            <MessageCircle size={15} strokeWidth={1.5} />
                                            <span className="font-semibold text-[10px] uppercase tracking-[0.2em]">Enviar</span>
                                        </motion.button>
                                    </div>
                                )}
                            </div>
                        ) : cardStyle === 'food_menu' ? (
                            /* 🌸 BEAUTY POP (bistro_fast): Dock Orgánico y Táctil */
                            <div className="w-full bg-[var(--store-surface)]/95 backdrop-blur-xl border-t border-[var(--store-border)]/50 rounded-t-3xl shadow-[0_-10px_30px_rgba(0,0,0,0.05)] px-5 pt-3.5 pb-[calc(0.85rem+env(safe-area-inset-bottom))]">
                                {items.length > 0 ? (
                                    <div className="flex items-center justify-between gap-4">
                                        <div
                                            className="flex items-center gap-3 cursor-pointer select-none flex-1 min-w-0"
                                            onClick={() => setIsOpen(true)}
                                        >
                                            <div className="relative shrink-0" data-cart-target="true">
                                                <motion.div
                                                    animate={cartControls}
                                                    className="w-10 h-10 rounded-full bg-[var(--store-bg)] border border-[var(--store-border)]/60 text-[var(--store-primary)] flex items-center justify-center"
                                                >
                                                    <ShoppingBag size={18} strokeWidth={2} />
                                                </motion.div>
                                                <span className="absolute -top-1 -right-1 bg-[var(--store-primary)] text-[var(--store-primary-text)] text-[9px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center border-2 border-[var(--store-surface)]">
                                                    {totalItemsCount}
                                                </span>
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-lg font-bold font-price text-[var(--store-text-main)] leading-none tracking-tight tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <span className="text-[10px] font-mono font-medium text-[var(--store-surface-text)] mt-1 leading-none tabular-nums truncate">
                                                    {formatVES(step1GrandTotalBs)}
                                                </span>
                                            </div>
                                        </div>

                                        <motion.button
                                            whileTap={{ scale: 0.96 }}
                                            onClick={() => setIsOpen(true)}
                                            className="h-11 px-6 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-full font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                                        >
                                            <span>Ver Bolsa</span>
                                            <ArrowRight size={14} strokeWidth={2.25} />
                                        </motion.button>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between gap-3 cursor-pointer" onClick={() => setIsOpen(true)}>
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--store-primary)]">
                                                Pedido #{generatedOrderNumber}
                                            </span>
                                            <span className="text-xs font-semibold text-[var(--store-text-main)] truncate">
                                                Falta confirmar en WhatsApp
                                            </span>
                                        </div>
                                        <button className="h-10 px-5 rounded-full bg-[var(--store-primary)] text-[var(--store-primary-text)] text-xs font-bold flex items-center gap-1.5 shrink-0">
                                            <MessageCircle size={14} />
                                            <span>Enviar</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : cardStyle === 'modular_tech' ? (
                            /* ⚡ MODULAR TECH: Consola Limpia Sin Colisiones de Contador */
                            <div className="w-full bg-[var(--store-surface)] border-t border-[var(--store-border)] shadow-[0_-8px_24px_rgba(0,0,0,0.04)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                                {items.length > 0 ? (
                                    <div className="flex items-center justify-between gap-4">
                                        <div
                                            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer select-none"
                                            onClick={() => setIsOpen(true)}
                                        >
                                            <div className="relative shrink-0" data-cart-target="true">
                                                <motion.div
                                                    animate={cartControls}
                                                    className="w-10 h-10 rounded-xl bg-[var(--store-bg)] border border-[var(--store-border)]/70 text-[var(--store-text-main)] flex items-center justify-center"
                                                >
                                                    <ShoppingBag size={18} strokeWidth={2} />
                                                </motion.div>
                                                <span className="absolute -top-1.5 -right-1.5 bg-[var(--store-primary)] text-[var(--store-primary-text)] text-[9px] font-mono font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center border-2 border-[var(--store-surface)]">
                                                    {totalItemsCount}
                                                </span>
                                            </div>
                                            <div className="flex flex-col justify-center min-w-0">
                                                <span className="text-xl font-mono font-black text-[var(--store-text-main)] leading-none tracking-tight tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-[10px] font-mono font-semibold text-[var(--store-surface-text)] leading-none tabular-nums truncate">
                                                        {formatVES(step1GrandTotalBs)}
                                                    </span>
                                                    {step1FxSavings > 0 && (
                                                        <span className="text-[9px] font-mono font-bold text-[var(--store-incentive)] leading-none shrink-0">
                                                            -{formatUSD(step1FxSavings)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <motion.button
                                            whileTap={{ scale: 0.96 }}
                                            onClick={() => setIsOpen(true)}
                                            className="h-11 px-5 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer"
                                        >
                                            <span>Pagar</span>
                                            <ArrowRight size={14} strokeWidth={2.25} />
                                        </motion.button>
                                    </div>
                                ) : (
                                    <div
                                        className="flex items-center justify-between w-full cursor-pointer select-none gap-3"
                                        onClick={() => setIsOpen(true)}
                                    >
                                        <div className="flex flex-col flex-1 min-w-0">
                                            <span className="text-[9px] font-mono font-bold text-[var(--store-primary)] uppercase tracking-widest leading-none mb-1">
                                                Confirmación pendiente
                                            </span>
                                            <span className="text-sm font-mono font-black text-[var(--store-text-main)] tracking-tight truncate leading-none">
                                                Pedido #{generatedOrderNumber}
                                            </span>
                                        </div>
                                        <motion.button
                                            whileTap={{ scale: 0.96 }}
                                            className="h-10 px-4 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] flex items-center justify-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider shrink-0"
                                        >
                                            <MessageCircle size={14} strokeWidth={2.25} />
                                            <span>Enviar</span>
                                        </motion.button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* 🌟 UNIVERSAL (CLASSIC): Limpio, Flat y Sin Sombra Pesada */
                            <div className="w-full backdrop-blur-2xl flex items-center justify-between px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[var(--store-surface)]/92 border-t border-[var(--store-border)]/40">
                                {items.length > 0 ? (
                                    <>
                                        <motion.div whileTap={{ scale: 0.97 }} className="flex items-center gap-3.5 cursor-pointer group select-none min-w-0 flex-1" onClick={() => setIsOpen(true)}>
                                            <div className="relative shrink-0" data-cart-target="true">
                                                <motion.div animate={cartControls} className="bg-[var(--store-primary)] p-2.5 rounded-full origin-bottom">
                                                    <ShoppingCart size={20} className="text-[var(--store-primary-text)]" strokeWidth={1.75} />
                                                </motion.div>
                                                <motion.span key={totalItemsCount} initial={{ scale: 0, y: 6, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 550, damping: 18 }} className="absolute -top-1.5 -right-1.5 bg-[var(--store-primary)] text-[var(--store-primary-text)] text-[10px] font-black min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full border-2 border-[var(--store-surface)]">
                                                    {totalItemsCount}
                                                </motion.span>
                                            </div>
                                            <div className="flex flex-col items-start min-w-0">
                                                <span className="text-xl font-black text-[var(--store-text-main)] tracking-tight leading-none tabular-nums truncate">
                                                    {formatUSD(step1GrandTotalUSD)}
                                                </span>
                                                <span className="text-[11px] font-mono font-semibold text-[var(--store-surface-text)] mt-1 leading-none tabular-nums truncate">
                                                    {formatVES(step1GrandTotalBs)}
                                                </span>
                                            </div>
                                        </motion.div>
                                        <button onClick={() => setIsOpen(true)} className="bg-[var(--store-primary)] text-[var(--store-primary-text)] px-7 py-3 rounded-[var(--radius-btn)] font-bold text-xs uppercase tracking-widest active:scale-95 transition-all shrink-0 cursor-pointer">
                                            Pagar
                                        </button>
                                    </>
                                ) : (
                                    <motion.div whileTap={{ scale: 0.99 }} className="flex items-center gap-3 w-full cursor-pointer group select-none" onClick={() => setIsOpen(true)}>
                                        <div className="p-2.5 rounded-full bg-[var(--store-primary)] text-[var(--store-primary-text)] shrink-0">
                                            <MessageCircle size={20} strokeWidth={1.75} />
                                        </div>
                                        <div className="flex flex-col flex-1 min-w-0">
                                            <span className="text-sm font-black text-[var(--store-text-main)] tracking-tight truncate">Pedido #{generatedOrderNumber}</span>
                                            <span className="text-[10px] font-bold truncate mt-0.5 text-[var(--store-surface-text)] uppercase tracking-wider">Pendiente por WhatsApp</span>
                                        </div>
                                        <span className="bg-[var(--store-surface)] text-[var(--store-text-main)] border border-[var(--store-border)] px-5 py-2.5 rounded-[var(--radius-btn)] font-bold text-xs pointer-events-none select-none shrink-0">Abrir</span>
                                    </motion.div>
                                )}
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* DESKTOP FLOATING NUDGE (Notificación Minimalista de Pedido Pendiente) */}
            <AnimatePresence>
                {!isOpen && items.length === 0 && generatedOrderNumber && !hasClickedWhatsApp && (
                    <motion.div
                        initial={{ opacity: 0, y: 40, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 40, scale: 0.94 }}
                        className="hidden md:flex fixed bottom-8 right-8 z-50 bg-[var(--store-surface)] p-4 rounded-2xl shadow-[0_16px_36px_-10px_rgba(0,0,0,0.12)] border border-[var(--store-border)] items-center gap-4 max-w-sm cursor-pointer group hover:border-[var(--store-text-main)]/40 transition-colors"
                        onClick={() => setIsOpen(true)}
                    >
                        <div className="p-2.5 bg-[var(--store-primary)] rounded-full shrink-0">
                            <MessageCircle size={20} className="text-[var(--store-primary-text)]" />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="text-sm font-bold text-[var(--store-text-main)] tracking-tight">
                                Pedido #{generatedOrderNumber}
                            </span>
                            <span className="text-[11px] font-medium text-[var(--store-surface-text)] mt-0.5 flex items-center gap-1.5">
                                <TriangleAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                Falta enviar por WhatsApp
                            </span>
                        </div>
                        <div className="ml-2 bg-[var(--store-bg)] p-2 rounded-xl border border-[var(--store-border)] text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors">
                            <ArrowUpRight size={15} />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* CAJÓN PRINCIPAL (z-[80] + Radios Responsivos en CSS Puro sin typeof window) */}
            <AnimatePresence>
                {isOpen && (
                    <div className="fixed inset-0 z-[80] flex items-end md:items-stretch justify-end">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
                            onClick={isWhatsAppInterception ? undefined : handleCloseModal}
                        />

                        <motion.div
                            variants={modalVariants}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className={`relative bg-[var(--store-bg)] w-full md:w-[460px] md:h-full h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.22)] md:border-l border-[var(--store-border)]/45 ${bagTheme.isSharp
                                ? 'rounded-none'
                                : 'rounded-t-[24px] md:rounded-t-none md:rounded-l-[24px]'
                                }`}
                        >
                            {/* HEADER POLIMÓRFICO (Paso 1 adopta la identidad de la plantilla; Paso 2 se aísla en Inter) */}
                            {step !== 3 && (
                                <div className={`bg-[var(--store-surface)] px-5 md:px-6 pt-5 pb-4 flex justify-between items-center shrink-0 relative z-20 border-b ${bagTheme.dividerClass}`}>
                                    <AnimatePresence mode="wait">
                                        {step === 1 ? (
                                            <motion.div
                                                key="header-1"
                                                initial={{ opacity: 0, y: -8 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: 8 }}
                                                className="min-w-0"
                                            >
                                                <h2 className={`${bagTheme.headerTitleClass} text-[var(--store-text-main)] leading-none`}>
                                                    Tu Bolsa
                                                </h2>
                                                <p className={`text-[11px] text-[var(--store-surface-text)] mt-1.5 leading-none ${bagTheme.isEditorial ? 'uppercase tracking-[0.18em] text-[10px]' : bagTheme.isHardware ? 'font-mono uppercase tracking-wider text-[10px]' : 'font-medium'}`}>
                                                    {totalItemsCount === 0
                                                        ? 'Sin artículos seleccionados'
                                                        : `${totalItemsCount} ${totalItemsCount === 1 ? 'artículo seleccionado' : 'artículos seleccionados'}`}
                                                </p>
                                            </motion.div>
                                        ) : (
                                            <motion.div
                                                key="header-2"
                                                initial={{ opacity: 0, y: -8 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: 8 }}
                                                className="flex items-center gap-3"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => changeStep(1)}
                                                    className="w-8 h-8 -ml-1 bg-[var(--store-bg)] hover:opacity-80 rounded-full flex items-center justify-center text-[var(--store-text-main)] transition-opacity cursor-pointer"
                                                    aria-label="Volver a la bolsa"
                                                >
                                                    <ArrowLeft size={16} strokeWidth={2} />
                                                </button>
                                                <div>
                                                    <h2
                                                        style={{ fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif' }}
                                                        className="text-xl font-black text-[var(--store-text-main)] tracking-tight leading-none !normal-case"
                                                    >
                                                        Checkout
                                                    </h2>
                                                    <p
                                                        style={{ fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif' }}
                                                        className="text-xs text-[var(--store-surface-text)] font-medium mt-1 leading-none"
                                                    >
                                                        Completa tu envío y pago
                                                    </p>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {step === 1 && items.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={clearCart}
                                                className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors cursor-pointer"
                                                title="Vaciar bolsa"
                                            >
                                                Vaciar
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleCloseModal}
                                            className={`w-9 h-9 bg-[var(--store-bg)] border border-[var(--store-border)]/50 flex items-center justify-center transition-colors text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] active:scale-95 cursor-pointer ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'
                                                }`}
                                            aria-label="Cerrar bolsa"
                                        >
                                            <X size={18} strokeWidth={1.75} />
                                        </button>
                                    </div>
                                </div>
                            )}

                          {/* PROGRESS BAR MAYORISTA (Soporta Piezas Surtidas, Monto USD y Precios Fijos) */}
                            {step === 1 && items.length > 0 && wholesale.active && !isRestaurant && (
                                <div className={`bg-[var(--store-surface)] px-5 md:px-6 py-3 shrink-0 border-b ${bagTheme.dividerClass}`}>
                                    <div className="flex justify-between items-end mb-2">
                                        <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest flex items-center gap-1.5">
                                            <Percent size={11} />
                                            {isWholesaleActive ? 'Tarifa Mayorista Activa' : 'Meta Mayorista'}
                                        </span>
                                        <span className="text-xs font-mono font-bold text-[var(--store-text-main)] tabular-nums">
                                            {wholesaleSummary.requirementType === 'min_amount_usd'
                                                ? `${formatUSD(wholesaleSummary.current)} / ${formatUSD(wholesaleSummary.target)}`
                                                : `${wholesaleSummary.current} / ${wholesaleSummary.target} pzas`}
                                        </span>
                                    </div>
                                    <div className={`w-full bg-[var(--store-border)]/50 h-1.5 overflow-hidden ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'}`}>
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${wholesaleSummary.progressPct}%` }}
                                            style={{
                                                backgroundColor: isWholesaleActive ? 'var(--store-incentive)' : 'var(--store-primary)'
                                            }}
                                            className={`h-full transition-colors duration-500 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'}`}
                                        />
                                    </div>
                                    <p
                                        style={{ color: isWholesaleActive ? 'var(--store-incentive)' : 'var(--store-surface-text)' }}
                                        className="text-[11px] font-medium mt-2 leading-snug"
                                    >
                                        {isWholesaleActive
                                            ? wholesaleSummary.appliedSavingsListUsd > 0
                                                ? `Tarifa al mayor aplicada. Estás ahorrando ${formatUSD(wholesaleSummary.appliedSavingsListUsd)} en tu pedido.`
                                                : 'Tarifa mayorista activa en tu pedido.'
                                            : wholesaleSummary.requirementType === 'min_amount_usd'
                                                ? `Agrega ${formatUSD(wholesaleSummary.missing)} más para activar precios al mayor${wholesaleSummary.projectedSavingsListUsd > 0 ? ` (ahorrarías ${formatUSD(wholesaleSummary.projectedSavingsListUsd)})` : ''}.`
                                                : `Agrega ${wholesaleSummary.missing} ${wholesaleSummary.missing === 1 ? 'pieza más' : 'piezas más'} para activar precios al mayor${wholesaleSummary.projectedSavingsListUsd > 0 ? ` (ahorrarías ${formatUSD(wholesaleSummary.projectedSavingsListUsd)})` : ''}.`}
                                    </p>
                                </div>
                            )}

                            {/* CONTENEDOR MULTI-PASO (SOLID STACKING) */}
                            <div className="flex-1 relative overflow-hidden bg-transparent">
                                <AnimatePresence initial={false} custom={direction}>

                                    {/* --- PASO 1: LA BOLSA --- */}
                                    {step === 1 && (
                                        <motion.div
                                            key="step-1"
                                            custom={direction}
                                            variants={walletVariants}
                                            initial="initial"
                                            animate="animate"
                                            exit="exit"
                                            className="absolute inset-0 flex flex-col h-full bg-[var(--store-surface)] w-full z-10 origin-top will-change-transform overflow-hidden"
                                        >
                                            <motion.div
                                                variants={scrollVariants}
                                                className={`flex-1 overflow-x-hidden scroll-smooth no-scrollbar ${items.length > 0 ? 'pb-[148px]' : 'pb-8'
                                                    }`}
                                                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                                            >
                                                {displayGroups.length === 0 ? (
                                                    /* 💎 ESTADO VACÍO EDITORIAL (Evita pantalla en blanco y bloquea Checkout en $0,00) */
                                                    <div className="h-full min-h-[60vh] flex flex-col items-center justify-center text-center px-8 py-16 space-y-5">
                                                        <div
                                                            className={`w-14 h-14 bg-[var(--store-bg)] border ${bagTheme.dividerClass} flex items-center justify-center text-[var(--store-surface-text)] ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'
                                                                }`}
                                                        >
                                                            <ShoppingBag size={22} strokeWidth={1.4} />
                                                        </div>

                                                        <div className="space-y-1.5 max-w-[260px]">
                                                            <h3 className={`text-lg text-[var(--store-text-main)] ${bagTheme.isEditorial ? 'font-heading font-normal text-2xl' : 'font-bold tracking-tight'}`}>
                                                                Tu bolsa está vacía
                                                            </h3>
                                                            <p className="text-xs text-[var(--store-surface-text)] leading-relaxed">
                                                                Explora el catálogo y agrega los artículos que desees para preparar tu pedido.
                                                            </p>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            onClick={handleCloseModal}
                                                            className="mt-1 px-7 py-3 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] text-xs font-bold uppercase tracking-widest hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
                                                        >
                                                            Explorar catálogo
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="space-y-0 flex-1 overflow-x-hidden">
                                                        <AnimatePresence initial={false}>
                                                            {displayGroups.map((group) => {
                                                                // =========================================================
                                                                // CASO A: TARJETA POLIMÓRFICA DE COMBO (100% TOKENS NATIVOS)
                                                                // =========================================================
                                                                if (group.type === 'bundle') {
                                                                    return (
                                                                        <motion.div
                                                                            key={group.bundleInstanceId}
                                                                            layout="position"
                                                                            initial={{ opacity: 0, height: 0, scale: 0.96 }}
                                                                            animate={{ opacity: 1, height: 'auto', scale: 1 }}
                                                                            exit={{ opacity: 0, height: 0, scale: 0.96, overflow: 'hidden' }}
                                                                            transition={{ type: "tween", ease: "easeInOut", duration: 0.26 }}
                                                                            className={`p-4 md:px-6 bg-[var(--store-surface)] border-b ${bagTheme.dividerClass} last:border-0 origin-top space-y-3`}
                                                                        >
                                                                            {/* Cabecera del Combo */}
                                                                            <div className="flex items-center justify-between gap-3">
                                                                                <div className="flex items-center gap-2 min-w-0">
                                                                                    <span
                                                                                        className={`text-[9px] font-mono font-bold uppercase tracking-wider bg-[var(--store-text-main)] text-[var(--store-bg)] px-2 py-0.5 flex items-center gap-1 shrink-0 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'
                                                                                            }`}
                                                                                    >
                                                                                        <Package size={10} strokeWidth={2.25} />
                                                                                        <span>Combo</span>
                                                                                    </span>
                                                                                    <h3 className={`text-xs md:text-sm text-[var(--store-text-main)] truncate leading-tight ${bagTheme.isEditorial ? 'font-heading text-base font-normal' : 'font-bold'}`}>
                                                                                        {group.bundleName}
                                                                                    </h3>
                                                                                </div>

                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => removeBundle(group.bundleInstanceId)}
                                                                                    className="w-8 h-8 flex items-center justify-center text-[var(--store-surface-text)] hover:text-rose-500 transition-colors shrink-0 active:scale-90 cursor-pointer"
                                                                                    title="Eliminar combo completo"
                                                                                >
                                                                                    <Trash2 size={14} strokeWidth={1.75} />
                                                                                </button>
                                                                            </div>

                                                                            {/* Bandeja de Componentes del Combo */}
                                                                            <div className={`bg-[var(--store-bg)]/70 p-2.5 border ${bagTheme.dividerClass} space-y-2 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-xl'}`}>
                                                                                {group.items.map((subItem) => {
                                                                                    const itemRatio =
                                                                                        subItem.original?.bundleItemRatio ||
                                                                                        subItem.bundleItemRatio ||
                                                                                        Math.max(1, Math.round(subItem.quantity / group.quantity));

                                                                                    return (
                                                                                        <div key={subItem.id} className="flex items-center gap-2.5 min-w-0">
                                                                                            <div className={`w-9 h-9 bg-[var(--store-surface)] border ${bagTheme.dividerClass} overflow-hidden relative shrink-0 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-lg'}`}>
                                                                                                <Image
                                                                                                    src={getOptimizedUrl(subItem.image)}
                                                                                                    alt={subItem.name}
                                                                                                    fill
                                                                                                    sizes="36px"
                                                                                                    className="object-cover"
                                                                                                />
                                                                                            </div>
                                                                                            <div className="flex-1 min-w-0 leading-tight">
                                                                                                <p className="text-xs font-medium text-[var(--store-text-main)] truncate">
                                                                                                    {itemRatio > 1 && (
                                                                                                        <span className="font-mono font-bold text-[10px] text-[var(--store-text-main)] bg-[var(--store-surface)] px-1.5 py-0.5 rounded border border-[var(--store-border)]/70 mr-1.5">
                                                                                                            {itemRatio}x
                                                                                                        </span>
                                                                                                    )}
                                                                                                    {subItem.name}
                                                                                                </p>
                                                                                            </div>
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>

                                                                            {/* Pie del Combo con Stepper Ergonómico de 32px */}
                                                                            <div className="flex items-center justify-between pt-1">
                                                                                <div className="flex flex-col">
                                                                                    <div className="flex items-baseline gap-1.5">
                                                                                        {group.totalFinalPrice < group.totalListPrice && (
                                                                                            <span className="text-[10px] font-mono text-[var(--store-surface-text)] line-through tabular-nums">
                                                                                                {formatUSD(group.totalListPrice)}
                                                                                            </span>
                                                                                        )}
                                                                                        <span className="text-sm md:text-base font-bold font-mono leading-none tracking-tight text-[var(--store-text-main)] tabular-nums">
                                                                                            {formatUSD(group.totalFinalPrice)}
                                                                                        </span>
                                                                                    </div>
                                                                                    <span className="text-[10px] font-mono text-[var(--store-surface-text)] mt-1 leading-none tabular-nums">
                                                                                        {formatVES(group.totalFinalPrice * activeRate)}
                                                                                    </span>
                                                                                </div>

                                                                                <div className={`flex items-center p-0.5 gap-1 shrink-0 ${bagTheme.stepperWrapClass}`}>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => useCart.getState().updateBundleQuantity(group.bundleInstanceId, group.quantity - 1)}
                                                                                        disabled={group.quantity <= 1}
                                                                                        className="w-8 h-8 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 transition-all active:scale-90 rounded-[inherit] cursor-pointer"
                                                                                        aria-label="Restar combo"
                                                                                    >
                                                                                        <Minus size={13} strokeWidth={2} />
                                                                                    </button>
                                                                                    <span className="text-center font-mono font-bold text-xs text-[var(--store-text-main)] min-w-[22px] tabular-nums leading-none">
                                                                                        {group.quantity}
                                                                                    </span>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => useCart.getState().updateBundleQuantity(group.bundleInstanceId, group.quantity + 1)}
                                                                                        disabled={group.quantity >= group.maxStock}
                                                                                        className="w-8 h-8 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 transition-all active:scale-90 rounded-[inherit] cursor-pointer"
                                                                                        aria-label="Sumar combo"
                                                                                    >
                                                                                        <Plus size={13} strokeWidth={2} />
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        </motion.div>
                                                                    );
                                                                }

                                                                // =========================================================
                                                                // CASO B: PRODUCTO INDIVIDUAL POLIMÓRFICO POR PLANTILLA
                                                                // =========================================================
                                                                const item = group.item;

                                                                return (
                                                                    <motion.div
                                                                        key={item.id}
                                                                        layout="position"
                                                                        initial={{ opacity: 0, height: 0, scale: 0.96 }}
                                                                        animate={{ opacity: 1, height: 'auto', scale: 1 }}
                                                                        exit={{ opacity: 0, height: 0, scale: 0.96, x: -16, overflow: 'hidden' }}
                                                                        transition={{ type: "tween", ease: "easeInOut", duration: 0.26 }}
                                                                        className={`flex gap-4 px-5 md:px-6 ${bagTheme.isEditorial ? 'py-5' : 'py-4'} bg-[var(--store-surface)] border-b ${bagTheme.dividerClass} last:border-0 origin-top`}
                                                                    >
                                                                        <div className={`${bagTheme.thumbClass} bg-[var(--store-bg)] overflow-hidden shrink-0 relative border ${bagTheme.dividerClass}`}>
                                                                            <Image
                                                                                src={getOptimizedUrl(item.image)}
                                                                                alt={item.name}
                                                                                fill
                                                                                sizes="96px"
                                                                                className="object-cover"
                                                                            />
                                                                        </div>

                                                                        <div className="flex-1 flex flex-col justify-between py-0.5 min-w-0">
                                                                            <div>
                                                                                {item.badge && !isRestaurant && (
                                                                                    <span
                                                                                        className={`inline-flex items-center gap-1 w-fit text-[9px] font-mono font-semibold px-2 py-0.5 tracking-wider uppercase mb-1.5 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-md'
                                                                                            } ${item.badge.type === 'pending'
                                                                                                ? 'bg-[var(--store-bg)] text-[var(--store-surface-text)] border border-[var(--store-border)]/70 border-dashed'
                                                                                                : 'bg-[var(--store-text-main)] text-[var(--store-bg)]'
                                                                                            }`}
                                                                                    >
                                                                                        {item.badge.text}
                                                                                    </span>
                                                                                )}

                                                                                <div className="flex justify-between items-start gap-2">
                                                                                    <h3
                                                                                        className={`text-[var(--store-text-main)] line-clamp-2 leading-snug pr-1 ${bagTheme.isEditorial
                                                                                            ? 'font-heading text-[15px] font-normal tracking-wide'
                                                                                            : bagTheme.isHardware || bagTheme.isBrutalist
                                                                                                ? 'text-xs md:text-[13px] font-bold uppercase tracking-tight'
                                                                                                : 'text-xs md:text-[13.5px] font-semibold tracking-tight'
                                                                                            }`}
                                                                                    >
                                                                                        {item.name}
                                                                                    </h3>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => removeItem(item.id)}
                                                                                        className="w-7 h-7 -mr-1.5 -mt-1 flex items-center justify-center text-[var(--store-surface-text)] hover:text-rose-500 transition-colors shrink-0 active:scale-90 cursor-pointer"
                                                                                        title="Eliminar"
                                                                                    >
                                                                                        <Trash2 size={14} strokeWidth={1.75} />
                                                                                    </button>
                                                                                </div>

                                                                                {isRestaurant && item.foodModifiers && Array.isArray(item.foodModifiers) && item.foodModifiers.length > 0 ? (
                                                                                    <div className="mt-1.5 pl-2.5 border-l border-[var(--store-border)]/70 space-y-0.5">
                                                                                        {item.foodModifiers.map((mod: any, mIdx: number) => (
                                                                                            <p key={mIdx} className="text-[11px] text-[var(--store-surface-text)] font-medium leading-tight">
                                                                                                + {mod.name}
                                                                                            </p>
                                                                                        ))}
                                                                                    </div>
                                                                                ) : (
                                                                                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-1">
                                                                                        {item.variantInfo && item.variantInfo !== 'N/A' && (
                                                                                            <p className="text-[10px] font-mono text-[var(--store-surface-text)] tracking-wider truncate">
                                                                                                {item.variantInfo}
                                                                                            </p>
                                                                                        )}
                                                                                        {bagTheme.showSku && item.sku && (
                                                                                            <span className="text-[9px] font-mono text-[var(--store-surface-text)]/70 uppercase">
                                                                                                SKU: {item.sku}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                )}

                                                                                {item.foodNotes && (
                                                                                    <div
                                                                                        style={{
                                                                                            backgroundColor: 'color-mix(in srgb, var(--store-text-main) 5%, var(--store-bg))'
                                                                                        }}
                                                                                        className="mt-2 px-2.5 py-1.5 rounded-lg border border-[var(--store-border)]/60 text-[11px] text-[var(--store-text-main)] leading-snug"
                                                                                    >
                                                                                        <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--store-surface-text)] mr-1.5">
                                                                                            Nota:
                                                                                        </span>
                                                                                        &ldquo;{item.foodNotes}&rdquo;
                                                                                    </div>
                                                                                )}
                                                                            </div>

                                                                            <div className="flex items-end justify-between gap-2 mt-3 pt-2">
                                                                                <div className="flex flex-col min-w-0">
                                                                                    {item.finalListPrice < item.listPrice ? (
                                                                                        <div className="flex items-baseline gap-1.5 flex-wrap">
                                                                                            <span className="text-[10px] font-mono text-[var(--store-surface-text)] line-through tabular-nums">
                                                                                                {formatUSD(item.listPrice * item.quantity)}
                                                                                            </span>
                                                                                            <span className="text-sm md:text-[15px] font-bold font-mono leading-none tracking-tight text-[var(--store-badge-discount-bg)] tabular-nums">
                                                                                                {formatUSD(item.finalListPrice * item.quantity)}
                                                                                            </span>
                                                                                        </div>
                                                                                    ) : (
                                                                                        <span className="text-sm md:text-[15px] font-bold font-mono leading-none tracking-tight text-[var(--store-text-main)] tabular-nums">
                                                                                            {formatUSD(item.listPrice * item.quantity)}
                                                                                        </span>
                                                                                    )}
                                                                                    <span className="text-[10px] font-mono text-[var(--store-surface-text)] mt-1 leading-none tabular-nums">
                                                                                        {formatVES(item.finalListPrice * item.quantity * activeRate)}
                                                                                    </span>
                                                                                </div>

                                                                                {/* Stepper Ergonómico de 32px x 32px */}
                                                                                <div className={`flex items-center p-0.5 gap-1 shrink-0 ${bagTheme.stepperWrapClass}`}>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                                                                        disabled={item.quantity <= 1}
                                                                                        className="w-8 h-8 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 transition-all active:scale-90 rounded-[inherit] cursor-pointer"
                                                                                        aria-label="Restar unidad"
                                                                                    >
                                                                                        <Minus size={13} strokeWidth={2} />
                                                                                    </button>
                                                                                    <span className="text-center font-mono font-bold text-xs text-[var(--store-text-main)] min-w-[22px] tabular-nums leading-none">
                                                                                        {item.quantity}
                                                                                    </span>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                                                                        disabled={item.quantity >= (item.maxStock ?? 9999)}
                                                                                        className="w-8 h-8 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 transition-all active:scale-90 rounded-[inherit] cursor-pointer"
                                                                                        aria-label="Sumar unidad"
                                                                                    >
                                                                                        <Plus size={13} strokeWidth={2} />
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </motion.div>
                                                                );
                                                            })}
                                                        </AnimatePresence>
                                                    </div>
                                                )}
                                                {/* 💎 CROSS-SELLING SINCRONIZADO (Promociones reales, cardStyle nativo y ancho Golden Peek) */}
                                                {isCrossSellReady && items.length > 0 && recommendedProducts.length > 0 && !isRestaurant && (
                                                    <div className={`mt-4 border-t ${bagTheme.dividerClass} px-5 md:px-6 pt-7 pb-4 bg-[var(--store-surface)]`}>
                                                        <div className="flex items-baseline justify-between mb-4">
                                                            <h3
                                                                className={`text-[var(--store-text-main)] ${bagTheme.isEditorial
                                                                    ? 'font-heading text-lg font-normal tracking-wide'
                                                                    : bagTheme.isHardware || bagTheme.isBrutalist
                                                                        ? 'font-mono text-xs font-bold uppercase tracking-widest'
                                                                        : 'text-sm font-bold tracking-tight'
                                                                    }`}
                                                            >
                                                                También te podría interesar
                                                            </h3>
                                                        </div>

                                                        <div className="w-full relative group/carousel flex items-center overflow-hidden">
                                                            {/* Flecha Izquierda Desktop */}
                                                            <div
                                                                className={`absolute left-1.5 z-30 hidden md:flex items-center transition-all duration-200 md:opacity-0 md:group-hover/carousel:opacity-100 ${scrollStatus.left ? 'pointer-events-auto scale-100' : 'md:!opacity-0 pointer-events-none scale-95'
                                                                    }`}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    onClick={() => scrollRecommend('left')}
                                                                    className="w-8 h-8 rounded-full bg-[var(--store-surface)] text-[var(--store-text-main)] border border-[var(--store-border)]/70 flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer"
                                                                    aria-label="Desplazar izquierda"
                                                                >
                                                                    <ChevronLeft size={14} strokeWidth={2} />
                                                                </button>
                                                            </div>

                                                            {/* Tira Horizontal con Golden Peek (w-[58%] en mobile para que ProductCard respire) */}
                                                            <div
                                                                ref={recommendScrollRef}
                                                                onScroll={checkScrollStatus}
                                                                className="flex flex-row flex-nowrap overflow-x-auto overflow-y-hidden pt-2 gap-3.5 pb-4 snap-x snap-mandatory no-scrollbar items-start w-full"
                                                                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', ...recommendedMaskStyle }}
                                                            >
                                                                {recommendedProducts.map((product, index) => {
                                                                    const rawCashPrice = Number(product.usd_cash_price || 0);
                                                                    const markup = Number(product.usd_penalty || 0);
                                                                    const rawListPrice = rawCashPrice + markup;

                                                                    const bestPromo = crossSellPromoMap.get(String(product.id)) || null;
                                                                    const promoDiscountPct =
                                                                        bestPromo && bestPromo.promo_type === 'percentage' && Number(bestPromo.discount_percentage) > 0
                                                                            ? Number(bestPromo.discount_percentage)
                                                                            : 0;
                                                                    const bogoBadge =
                                                                        bestPromo && bestPromo.promo_type === 'bogo' && Number(bestPromo.bogo_buy) > 0
                                                                            ? `${bestPromo.bogo_buy}x${bestPromo.bogo_pay}`
                                                                            : null;

                                                                    const discountFactor = promoDiscountPct > 0 ? 1 - promoDiscountPct / 100 : 1;
                                                                    const pricing = {
                                                                        cashPrice: rawCashPrice * discountFactor,
                                                                        priceInBs: rawListPrice * discountFactor * activeRate,
                                                                        discountPercent: rawListPrice > 0 ? Math.round((markup / rawListPrice) * 100) : 0,
                                                                        hasDiscount: markup > 0,
                                                                        promoDiscountPct,
                                                                        bogoBadge
                                                                    };

                                                                    const isCompletelyOutOfStock =
                                                                        product.product_variants && product.product_variants.length > 0
                                                                            ? product.product_variants.reduce((acc: number, variant: any) => acc + (Number(variant.stock) || 0), 0) <= 0
                                                                            : (product.stock || 0) <= 0;

                                                                    return (
                                                                        <div key={product.id} className="w-[58%] md:w-[46%] shrink-0 snap-start flex flex-col">
                                                                            <ProductCard
                                                                                product={product}
                                                                                pricing={pricing}
                                                                                onOpen={(p) => {
                                                                                    setIsOpen(false);
                                                                                    document.dispatchEvent(new CustomEvent('openProductModal', { detail: p }));
                                                                                }}
                                                                                isOutOfStock={isCompletelyOutOfStock}
                                                                                index={index}
                                                                                isFavorite={favoriteIds.has(String(product.id))}
                                                                                showTaxIndicator={storeConfig?.show_tax_in_catalog === true && storeConfig?.fiscal_profile !== 'informal'}
                                                                                taxPercentage={storeConfig?.default_tax_percentage || 16}
                                                                                cardStyle={cardStyle as any}
                                                                                mediaConfig={activeTheme.layout?.card_media}
                                                                            />
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>

                                                            {/* Flecha Derecha Desktop */}
                                                            <div
                                                                className={`absolute right-1.5 z-30 hidden md:flex items-center transition-all duration-200 md:opacity-0 md:group-hover/carousel:opacity-100 ${scrollStatus.right ? 'pointer-events-auto scale-100' : 'md:!opacity-0 pointer-events-none scale-95'
                                                                    }`}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    onClick={() => scrollRecommend('right')}
                                                                    className="w-8 h-8 rounded-full bg-[var(--store-surface)] text-[var(--store-text-main)] border border-[var(--store-border)]/70 flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer"
                                                                    aria-label="Desplazar derecha"
                                                                >
                                                                    <ChevronRight size={14} strokeWidth={2} />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* 💎 NUDGE DE AHORRO EN DIVISAS DINÁMICO (Sin #1b1b1b quemado, 100% métodos reales activos) */}
                                                {items.length > 0 && step1FxSavings > 0 && (
                                                    <div className="px-5 md:px-6 pt-3 pb-6 bg-[var(--store-surface)]">
                                                        <div
                                                            style={{
                                                                backgroundColor: 'color-mix(in srgb, var(--store-incentive) 9%, var(--store-bg))',
                                                                borderColor: 'color-mix(in srgb, var(--store-incentive) 28%, var(--store-border))'
                                                            }}
                                                            className={`p-4 flex items-center gap-3.5 border ${bagTheme.isSharp ? 'rounded-none' : 'rounded-xl'
                                                                }`}
                                                        >
                                                            <div
                                                                style={{
                                                                    backgroundColor: 'color-mix(in srgb, var(--store-incentive) 14%, transparent)',
                                                                    color: 'var(--store-incentive)'
                                                                }}
                                                                className={`w-10 h-10 flex items-center justify-center shrink-0 ${bagTheme.isSharp ? 'rounded-none' : 'rounded-full'
                                                                    }`}
                                                            >
                                                                <BadgeDollarSign size={20} strokeWidth={1.75} />
                                                            </div>
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="text-xs font-bold text-[var(--store-text-main)] tracking-tight leading-snug">
                                                                    {activeFxPaymentSummary}
                                                                </span>
                                                                <span className="text-[11px] font-normal text-[var(--store-surface-text)] mt-0.5 leading-snug">
                                                                    Tu total baja a{' '}
                                                                    <strong className="font-mono font-bold text-[var(--store-incentive)] tabular-nums">
                                                                        {formatUSD(step1CashUSD)}
                                                                    </strong>{' '}
                                                                    (ahorras {formatUSD(step1FxSavings)}
                                                                    {isStep1IgtfActive ? ' · incl. 3% IGTF' : ''})
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </motion.div>

                                            {/* 2. FOOTER ABSOLUTO CONDICIONAL DE LA BOLSA (Solo visible si items.length > 0) */}
                                            {items.length > 0 && (
                                                <div className={`absolute bottom-0 left-0 right-0 w-full bg-[var(--store-surface)]/95 backdrop-blur-xl px-5 md:px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] z-20 border-t ${bagTheme.dividerClass} shadow-[0_-8px_24px_rgba(0,0,0,0.04)]`}>
                                                    <div className="flex justify-between items-end mb-3.5">
                                                        <div className="flex flex-col">
                                                            <p
                                                                className={`text-[10px] font-bold text-[var(--store-surface-text)] uppercase ${bagTheme.isEditorial ? 'tracking-[0.2em]' : 'font-mono tracking-wider'
                                                                    }`}
                                                            >
                                                                Total Estimado
                                                            </p>
                                                            {storeConfig?.show_tax_in_catalog && isStrictTax && step1TaxAmountUSD > 0 && (
                                                                <span className="text-[9px] font-mono text-[var(--store-surface-text)]/75 mt-0.5">
                                                                    Incluye {formatUSD(step1TaxAmountUSD)} IVA
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex flex-col items-end">
                                                            <span
                                                                className={`text-lg md:text-xl leading-none tracking-tight tabular-nums text-[var(--store-text-main)] ${bagTheme.isEditorial ? 'font-heading font-medium text-2xl' : 'font-mono font-black'
                                                                    }`}
                                                            >
                                                                {formatUSD(step1GrandTotalUSD)}
                                                            </span>
                                                            <span className="text-[10px] font-mono font-semibold text-[var(--store-surface-text)] mt-1 leading-none tabular-nums">
                                                                {formatVES(step1GrandTotalBs)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => changeStep(2)}
                                                        className={`w-full bg-[var(--store-primary)] text-[var(--store-primary-text)] h-12 px-6 rounded-[var(--radius-btn)] text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-all active:scale-[0.985] flex items-center justify-center gap-2 border border-[var(--store-border)]/30 cursor-pointer ${bagTheme.isHardware ? 'font-mono' : ''
                                                            }`}
                                                    >
                                                        <span>{bagTheme.ctaLabel}</span>
                                                        <ChevronRight size={15} strokeWidth={2.25} />
                                                    </button>
                                                </div>
                                            )}
                                        </motion.div>
                                    )}
                                    {/* --- PASO 2: CAJA REGISTRADORA (HIJO - Aislamiento exclusivo de Checkout en Inter) --- */}

                                    {step === 2 && (
                                        <motion.div
                                            key="step-2" custom={direction} variants={walletVariants} initial="initial" animate="animate" exit="exit"
                                            style={{
                                                '--font-heading': 'var(--font-inter), system-ui, -apple-system, sans-serif',
                                                '--font-price': 'var(--font-inter), system-ui, -apple-system, sans-serif',
                                                '--font-body': 'var(--font-inter), system-ui, -apple-system, sans-serif',
                                                '--font-mono': 'var(--font-inter), system-ui, -apple-system, sans-serif',
                                                fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif'
                                            } as React.CSSProperties}
                                            className="absolute inset-0 flex flex-col h-full bg-[var(--store-surface)] w-full z-20 origin-top will-change-transform shadow-[0_-20px_40px_rgba(0,0,0,0.3)] overflow-hidden"
                                        >
                                            {/* 🚀 DELEGAMOS EL SCROLL A FRAMER MOTION */}
                                            <motion.div
                                                variants={scrollVariants}
                                                className="w-full h-full no-scrollbar"
                                                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                                            >
                                                <CheckoutProcess
                                                    storeId={storeId}
                                                    storeConfig={storeConfig}
                                                    currency={currency}
                                                    rates={rates}
                                                    phone={phone}
                                                    cartEngine={cartEngine}
                                                    wholesaleDiscountList={wholesaleDiscountList}
                                                    wholesaleDiscountCash={wholesaleDiscountCash}
                                                    affiliateCode={affiliateCode}
                                                    affiliateDiscountList={affiliateDiscountList}
                                                    affiliateDiscountCash={affiliateDiscountCash}
                                                    // 2. Intercepta la URL en el onSuccess de CheckoutProcess
                                                    onSuccess={(orderNumber: number, waUrl: string, orderId: string) => {
                                                        let finalWaUrl = waUrl;
                                                        if (campaignContext) {
                                                            try {
                                                                const urlObj = new URL(waUrl);
                                                                let text = urlObj.searchParams.get('text') || '';
                                                                const campaignName = campaignContext.charAt(0).toUpperCase() + campaignContext.slice(1).replace(/-/g, ' ');
                                                                text += `\n\n📊 *Origen:* Campaña VIP (${campaignName})`;
                                                                urlObj.searchParams.set('text', text);
                                                                finalWaUrl = urlObj.toString();
                                                            } catch (e) { console.error(e); }
                                                        }

                                                        setGeneratedOrderNumber(orderNumber);
                                                        setWhatsappUrl(finalWaUrl); // 👈 Guardamos la URL mutada
                                                        setGeneratedOrderId(orderId);
                                                        addOrderToHistory({ id: orderId, number: orderNumber });
                                                        setIsWhatsAppInterception(true);
                                                        changeStep(3);
                                                    }}
                                                    catalogMode={catalogMode}
                                                    onContinueShopping={handleCloseModal}
                                                    onBack={() => changeStep(1)}
                                                />
                                            </motion.div>
                                        </motion.div>
                                    )}
                                    {/* --- PASO 3: ÉXITO (Con Scroll Seguro en Móviles Compactos) --- */}
                                    {step === 3 && (
                                        <motion.div
                                            key="step-3"
                                            custom={direction}
                                            variants={walletVariants}
                                            initial="initial"
                                            animate="animate"
                                            exit="exit"
                                            className="absolute inset-0 flex flex-col overflow-y-auto no-scrollbar p-6 md:p-8 text-center bg-[var(--store-bg)] z-30 origin-top will-change-transform"
                                        >
                                            {/* MODAL DE INTERCEPCIÓN (Confirmación WhatsApp) */}
                                            <AnimatePresence>
                                                {isWhatsAppInterception && (
                                                    <motion.div
                                                        initial={{ opacity: 0 }}
                                                        animate={{ opacity: 1 }}
                                                        exit={{ opacity: 0 }}
                                                        className="fixed md:absolute inset-0 z-[100] flex items-center justify-center p-5 bg-[var(--store-bg)]/70 backdrop-blur-xl"
                                                    >
                                                        <motion.div
                                                            initial={{ scale: 0.96, opacity: 0, y: 12 }}
                                                            animate={{ scale: 1, opacity: 1, y: 0 }}
                                                            exit={{ scale: 0.96, opacity: 0, y: -12 }}
                                                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                                                            className={`bg-[var(--store-surface)] w-full max-w-sm p-7 md:p-9 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.12)] border border-[var(--store-border)]/50 flex flex-col items-center text-center overflow-hidden ${bagTheme.isSharp ? 'rounded-none' : 'rounded-3xl'
                                                                }`}
                                                        >
                                                            <div className="w-16 h-16 bg-[var(--store-primary)]/10 rounded-full flex items-center justify-center mb-5">
                                                                <AlertCircle size={30} className="text-[var(--store-text-main)]" strokeWidth={2} />
                                                            </div>
                                                            <h3 className={`text-xl text-[var(--store-text-main)] tracking-tight leading-none mb-3 ${bagTheme.isEditorial ? 'font-heading font-normal text-2xl' : 'font-black'}`}>
                                                                ¡Falta un paso!
                                                            </h3>
                                                            <p className="text-xs md:text-sm font-normal text-[var(--store-surface-text)] leading-relaxed mb-7">
                                                                Tu pedido <strong className="text-[var(--store-text-main)] font-bold">#{generatedOrderNumber}</strong> está reservado, pero necesitamos que nos envíes el resumen para procesarlo de inmediato.
                                                            </p>

                                                            <a
                                                                href={whatsappUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                onClick={() => {
                                                                    setIsWhatsAppInterception(false);
                                                                    setHasClickedWhatsApp(true);
                                                                }}
                                                                className="w-full bg-[var(--store-primary)] text-[var(--store-primary-text)] px-6 py-3.5 rounded-[var(--radius-btn)] font-bold text-xs uppercase tracking-wider hover:opacity-90 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                                                            >
                                                                <MessageCircle size={17} /> Enviar WhatsApp Ahora
                                                            </a>

                                                            <button
                                                                type="button"
                                                                onClick={() => setIsWhatsAppInterception(false)}
                                                                className="mt-5 text-[11px] font-medium text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors underline decoration-[var(--store-border)] underline-offset-4 cursor-pointer"
                                                            >
                                                                Ya lo envié / Omitir
                                                            </button>

                                                            <div className="mt-8 pt-4 w-full border-t border-[var(--store-border)]/30 flex flex-col items-center justify-center gap-1 group">
                                                                <p className="text-[9px] tracking-widest uppercase font-mono text-[var(--store-surface-text)]/60">
                                                                    Tecnología de
                                                                </p>
                                                                <a
                                                                    href="https://preziso.shop"
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="text-xs font-bold text-[var(--store-text-main)] flex items-center gap-0.5 hover:opacity-75 transition-opacity"
                                                                >
                                                                    preziso<span className="font-normal text-[var(--store-surface-text)]">.shop</span>
                                                                    <ArrowUpRight size={12} className="text-[var(--store-surface-text)]" strokeWidth={2} />
                                                                </a>
                                                            </div>
                                                        </motion.div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>

                                            {/* Contenido Scrolleable Centrado (Nunca se recorta en 667px) */}
                                            <div className="my-auto w-full max-w-sm mx-auto flex flex-col items-center py-4">
                                                <motion.div
                                                    initial={{ scale: 0 }}
                                                    animate={{ scale: 1 }}
                                                    transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.15 }}
                                                    className="w-18 h-18 bg-[var(--store-incentive)]/10 rounded-full flex items-center justify-center shrink-0 mb-5 relative overflow-hidden"
                                                >
                                                    <motion.div
                                                        initial={{ scale: 0, opacity: 1 }}
                                                        animate={{ scale: 2, opacity: 0 }}
                                                        transition={{ duration: 0.9, delay: 0.3 }}
                                                        className="absolute inset-0 bg-[var(--store-incentive)] rounded-full"
                                                    />
                                                    <svg className="w-9 h-9 text-[var(--store-incentive)] relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <motion.path
                                                            d="M20 6L9 17l-5-5"
                                                            initial={{ pathLength: 0 }}
                                                            animate={{ pathLength: 1 }}
                                                            transition={{ duration: 0.45, ease: "easeOut", delay: 0.4 }}
                                                        />
                                                    </svg>
                                                </motion.div>

                                                <h2 className={`text-2xl text-[var(--store-text-main)] mb-2 ${bagTheme.isEditorial ? 'font-heading font-normal text-3xl' : 'font-black tracking-tight'}`}>
                                                    Pedido #{generatedOrderNumber}
                                                </h2>

                                                <div className="mb-7 px-2 space-y-1.5">
                                                    <p className="text-[var(--store-text-main)] text-sm font-semibold">
                                                        Tu solicitud ha sido registrada.
                                                    </p>
                                                    <p className="text-[var(--store-surface-text)] text-xs leading-relaxed">
                                                        Estamos verificando tu pago. Una vez confirmado por nuestro equipo, tu comprobante digital se actualizará automáticamente.
                                                    </p>
                                                </div>

                                                <div className="w-full flex flex-col gap-2.5">
                                                    <a
                                                        href={whatsappUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={() => setHasClickedWhatsApp(true)}
                                                        className={`w-full px-6 py-3.5 rounded-[var(--radius-btn)] font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 active:scale-[0.98] border border-[var(--store-border)]/60 ${hasClickedWhatsApp
                                                                ? 'bg-[var(--store-surface)] text-[var(--store-text-main)] hover:border-[var(--store-text-main)]'
                                                                : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90 border-transparent'
                                                            }`}
                                                    >
                                                        {hasClickedWhatsApp ? <Check size={16} className="text-[var(--store-incentive)]" strokeWidth={2.5} /> : <MessageCircle size={16} />}
                                                        <span>{hasClickedWhatsApp ? 'Mensaje Enviado (Reenviar)' : 'Enviar a WhatsApp'}</span>
                                                    </a>

                                                    <button
                                                        type="button"
                                                        onClick={handleCloseModal}
                                                        className="w-full bg-[var(--store-surface)] text-[var(--store-text-main)] px-6 py-3.5 rounded-[var(--radius-btn)] font-semibold text-xs uppercase tracking-wider hover:border-[var(--store-text-main)]/50 transition-all active:scale-[0.98] border border-[var(--store-border)]/60 cursor-pointer"
                                                    >
                                                        Volver a la Tienda
                                                    </button>
                                                </div>

                                                {/* Programa de Embajadores (Si está activo) */}
                                                {storeConfig?.affiliate_config?.active && (
                                                    <div className={`mt-6 p-4 w-full bg-[var(--store-surface)] border border-[var(--store-border)]/70 flex flex-col sm:flex-row items-center justify-between gap-3.5 text-left ${bagTheme.isSharp ? 'rounded-none' : 'rounded-2xl'}`}>
                                                        <div className="flex-1 w-full">
                                                            <span className="text-[10px] font-mono font-bold text-[var(--store-text-main)] uppercase tracking-widest block mb-1">
                                                                Programa de Embajadores
                                                            </span>
                                                            <p className="text-xs text-[var(--store-surface-text)] leading-snug">
                                                                Recomiéndanos y gana un <strong className="font-semibold text-[var(--store-text-main)]">{storeConfig.affiliate_config.global_commission_pct}%</strong> por cada venta generada.
                                                            </p>
                                                        </div>

                                                        <a
                                                            href="/promotor"
                                                            target="_blank"
                                                            className="shrink-0 w-full sm:w-auto bg-[var(--store-primary)] text-[var(--store-primary-text)] px-4 py-2.5 rounded-[var(--radius-btn)] text-[10px] font-bold uppercase tracking-widest hover:opacity-90 active:scale-95 transition-all text-center flex items-center justify-center gap-1.5"
                                                        >
                                                            <span>Generar enlace</span>
                                                            <ArrowUpRight size={13} strokeWidth={2} />
                                                        </a>
                                                    </div>
                                                )}

                                                {/* Cierre Editorial Preziso (Sin pulso neón) */}
                                                <div className="mt-8 pt-5 border-t border-[var(--store-border)]/40 w-full flex justify-center">
                                                    <a
                                                        href="https://preziso.shop?utm_source=tienda_cliente&utm_medium=success_screen&utm_campaign=viral_loop"
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="group inline-flex flex-col items-center gap-1"
                                                    >
                                                        <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-[var(--store-surface-text)]/70">
                                                            Impulsado por
                                                        </span>
                                                        <div className="flex items-center gap-1 text-[var(--store-text-main)]">
                                                            <span className="font-bold text-xs tracking-wider uppercase">PREZISO</span>
                                                            <ArrowUpRight size={13} strokeWidth={1.75} className="text-[var(--store-surface-text)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                                        </div>
                                                    </a>
                                                </div>
                                            </div>
                                        </motion.div>
                                    )}

                                </AnimatePresence>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </>
    )
}
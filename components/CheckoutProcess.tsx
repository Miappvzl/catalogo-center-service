"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

import PayPalGateway from "./checkout/PayPalGateway";
import BinanceGateway from "./checkout/BinanceGateway";
import {
    Store,
    Truck,
    Package,
    CreditCard,
    Check,
    X,
    Trash2,
    Image as ImageIcon,
    Upload,
    Loader2,
    MessageCircle,
    Copy,
    Sparkle,
    Zap,
    ArrowLeft,
    Wallet,
    AlertCircle,
    Gift,
    GiftIcon,
    ChevronDown,
    Tag
} from "lucide-react";
import { getSupabase } from "@/lib/supabase-client";
import { compressImage } from "@/utils/imageOptimizer";
import { evaluateStoreHours } from '@/utils/storeHours'
import { useCart } from "@/app/store/useCart";
import { feedback } from "@/app/store/useFeedBackStore";
import { verifyOrderPricingAction } from "@/app/admin/orders/action";
import {
    validateStoreCouponAction,
    redeemStoreCouponAction,
    ValidatedStoreCoupon,
} from "@/app/actions/review-actions";
import { Icon } from "@iconify/react";
// 🚀 IMPORTS DE LOGÍSTICA
import { MrwIcon } from "@/components/ui/icons/MrwIcon";
import { ZoomIcon } from "@/components/ui/icons/ZoomIcon";
import { TealcaIcon } from "@/components/ui/icons/TealcaIcon";
// 🚀 MOTOR GEOESPACIAL PREZISO ($0 USD)
import { DeliveryMapPicker } from "./checkout/DeliveryMapPicker";
import { useDeliveryStore } from "@/app/store/useDeliveryStore";
import { DeliveryConfig } from "@/utils/geoUtils";
import { formatUSD, formatVES } from "@/utils/currency";
import PhoneInput from "./ui/PhoneInput";
import {
    normalizeWholesaleConfig,
    type CatalogMode,
    type CartWholesaleSummary,
} from "@/utils/wholesale";

// [ZOOM WIP]
// import ZoomShippingSelector, { ZoomDestinationMeta } from "./checkout/ZoomShippingSelector";

// --- TIPOS ESTRICTOS ---
export interface CheckoutProcessProps {
    storeId: string;
    storeConfig: any;
    currency: "usd" | "eur";
    rates: { usd: number; eur: number };
    phone: string;
    cartEngine: any;
    wholesaleDiscountList: number;
    wholesaleDiscountCash: number;
    affiliateCode?: string | null;
    affiliateDiscountList?: number;
    affiliateDiscountCash?: number;
    onSuccess: (
        orderNumber: number,
        whatsappUrl: string,
        orderId: string,
    ) => void;
    onBack: () => void;
    // Props de Aislamiento para Enlaces de Pago Rápido
   isQuickLinkMode?: boolean;
    quickLinkId?: string;
    overrideItems?: any[];
    catalogMode?: CatalogMode;
    onContinueShopping?: () => void;
}
interface PaymentBlock {
    id: string;
    method: string;
    amount: number;
    currency: "usd" | "ves";
    isHardCurrency: boolean;
    receiptFile: File | null;
    receipt_url?: string;
    reference?: string;
}

const BrandLogos = {
    Transferencia: ({ className, size }: any) => (
        <Icon
            icon="ph:bank-bold"
            className={className}
            width={size}
            height={size}
        />
    ),
    Zelle: ({ className, size }: any) => (
        <Icon
            icon="simple-icons:zelle"
            className={className}
            width={size}
            height={size}
        />
    ),
    Binance: ({ className, size }: any) => (
        <Icon
            icon="simple-icons:binance"
            className={className}
            width={size}
            height={size}
        />
    ),
    PagoMovil: ({ className, size }: any) => (
        <Icon
            icon="fluent:phone-checkmark-24-regular"
            className={className}
            width={size}
            height={size}
        />
    ),
    Efectivo: ({ className, size }: any) => (
        <Icon icon="bi:cash" className={className} width={size} height={size} />
    ),
    Zinli: ({ className, size }: any) => (
        <Icon
            icon="mdi:wallet-bifold"
            className={className}
            width={size}
            height={size}
        />
    ),
    WallyTech: ({ className, size }: any) => (
        <Icon
            icon="solar:wallet-bold"
            className={className}
            width={size}
            height={size}
        />
    ),
    PayPal: ({ className, size }: any) => (
        <Icon
            icon="simple-icons:paypal"
            className={className}
            width={size}
            height={size}
        />
    ),
};

// 🚀 DICCIONARIO DE AGENCIAS DE ENVÍO
const CourierLogos: { [key: string]: any } = {
    MRW: ({ className }: any) => <MrwIcon className={className} />,
    Zoom: ({ className }: any) => <ZoomIcon className={className} />,
    Tealca: ({ className }: any) => <TealcaIcon className={className} />,
};

export default function CheckoutProcess({
    storeId,
    storeConfig,
    currency,
    rates,
    phone,
    cartEngine,
    wholesaleDiscountList,
    wholesaleDiscountCash,
    onSuccess,
    onBack,
    affiliateCode,
    affiliateDiscountList,
    affiliateDiscountCash,
    isQuickLinkMode = false,
    quickLinkId,
    overrideItems,
    catalogMode = "retail",
    onContinueShopping,
}: CheckoutProcessProps) {
    const storeHoursStatus = useMemo(() => {
        if (storeConfig?.store_type !== 'restaurant') return { isOpen: true, detailLabel: '' };
        return evaluateStoreHours(storeConfig?.store_hours);
    }, [storeConfig]);
    const globalCartItems = useCart(state => state.items);
    const clearCart = useCart(state => state.clearCart);
    // Aislamiento: Si es Quick Link, usa los productos del link y no toca el carrito del navegador
    const items = isQuickLinkMode && overrideItems ? overrideItems : globalCartItems;
    const [checkoutState, setCheckoutState] = useState<'idle' | 'validating' | 'processing' | 'success'>('idle');
    const [errors, setErrors] = useState<Record<string, string>>({}); // 🚀 MOTOR DE ERRORES ORGÁNICOS


    const [isDniDropdownOpen, setIsDniDropdownOpen] = useState(false);
    const dniDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dniDropdownRef.current && !dniDropdownRef.current.contains(e.target as Node)) {
                setIsDniDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []); const [supabase] = useState(() => getSupabase());
    const [pfOriginBank, setPfOriginBank] = useState('');
    const [pfOriginPhone, setPfOriginPhone] = useState('');
    const [pfReference, setPfReference] = useState('');

    // 🚀 LÓGICA DE PORTAPAPELES CON IDENTIFICADOR DINÁMICO
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const handleCopy = (text: string, key: string = 'default') => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    const isEurMode = currency === "eur";
    const activeRate = isEurMode ? rates.eur : rates.usd;
    const currencySymbol = "$";

    // --- CONFIGURACIONES ---
    const isFoodTech = storeConfig?.store_type === 'restaurant';
    const [tipPercentage, setTipPercentage] = useState<number>(0);
    const payments = storeConfig?.payment_config || {};
    const shipping = storeConfig?.shipping_config || {};
    const receiptConfig = storeConfig?.receipt_config || { strict_mode: false };
    const activeTheme = storeConfig?.theme || {
        layout: { card_style: 'default' },
    };
   const wholesale = useMemo(
        () => normalizeWholesaleConfig(storeConfig?.wholesale_config, storeConfig?.store_type),
        [storeConfig?.wholesale_config, storeConfig?.store_type]
    );

    const wholesaleSummary: CartWholesaleSummary = cartEngine?.wholesaleSummary || {
        isStoreWholesaleActive: wholesale.active,
        requirementType: wholesale.requirement_type,
        target: wholesale.requirement_type === "min_amount_usd" ? wholesale.min_amount_usd : wholesale.min_items,
        current: 0,
        missing: 0,
        progressPct: 0,
        isGlobalUnlocked: false,
        hasAnyWholesaleUnlocked: wholesaleDiscountList > 0,
        hasWholesaleOnlyItems: false,
        eligibleItemsCount: 0,
        projectedSavingsCashUsd: 0,
        projectedSavingsListUsd: 0,
        appliedSavingsCashUsd: wholesaleDiscountCash,
        appliedSavingsListUsd: wholesaleDiscountList,
    };

    const isWholesaleOrder =
        !isFoodTech &&
        (wholesaleDiscountList > 0 ||
            wholesaleSummary.hasWholesaleOnlyItems ||
            (catalogMode === "wholesale" && wholesaleSummary.hasAnyWholesaleUnlocked));

    const isWholesaleGateBlocked =
        !isQuickLinkMode &&
        !isFoodTech &&
        wholesale.active &&
        !wholesaleSummary.isGlobalUnlocked &&
        (wholesaleSummary.hasWholesaleOnlyItems ||
            (catalogMode === "wholesale" && !wholesale.allow_retail_fallback_at_checkout));

    const showWholesaleSoftNudge =
        !isQuickLinkMode &&
        !isFoodTech &&
        !isWholesaleGateBlocked &&
        catalogMode === "wholesale" &&
        wholesale.active &&
        !wholesaleSummary.isGlobalUnlocked &&
        wholesaleSummary.missing > 0;

    const couponsBlockedByWholesale =
        !wholesale.allow_coupons_with_wholesale && wholesaleDiscountList > 0;

    // 🚀 ADAPTADOR GEOESPACIAL RADIAL ($0 USD)
    const deliveryConfig: DeliveryConfig = useMemo(() => {
        const sc = storeConfig?.shipping_config || {};
        const dc = sc.delivery_config || {};
        const rawRings = dc.rings || sc.rings || dc.zones || sc.delivery_zones || [];

        const normalizedRings = rawRings.map((z: any, idx: number) => ({
            id: z.id || `ring-${idx}`,
            name: z.name || `Zona ${idx + 1}`,
            max_km: Number(z.max_km || (idx + 1) * 4),
            price_usd: Number(z.price_usd ?? z.cost ?? 0),
            color: z.color || '#3b82f6',
            is_active: z.is_active ?? true,
        }));

        const isRadarMode = dc.mode === 'radar' || (!dc.mode && Boolean(dc.store_location));
        const activeGoogleKey = storeConfig?.google_maps_api_key || dc.google_maps_api_key || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

        return {
            enabled: sc.methods?.delivery ?? true,
            mode: isRadarMode ? 'radar' : 'manual',
            google_maps_api_key: activeGoogleKey,
            store_location: dc.store_location || sc.store_location || null,
            rings: normalizedRings,
            zones: normalizedRings,
        };
    }, [storeConfig?.shipping_config, storeConfig?.google_maps_api_key]);

    const deliveryZones = deliveryConfig.rings || [];

    // 🚀 STORE GEOESPACIAL REACTIVO
    const {
        customerCoords,
        sectorName,
        addressLine,
        referencePoint,
        resolution: deliveryResolution,
        setCustomerCoords,
        setSectorName,
        setAddressLine,
        setReferencePoint,
        getOrderDeliveryPayload
    } = useDeliveryStore();

    // 🚀 LECTOR DE POLÍTICA DE ENVÍO
    const nationalShippingLabel = shipping.national_shipping_is_free ? "(Envío Gratis)" : "(Cobro en Destino)";
    const paymentKeysMap: { [key: string]: string } = {
        Transferencia: "transferencia",
        "Pago Móvil": "pago_movil",
        "Pago Móvil Automatizado": "skylink", // 🚀 Mapeo a Skylink
        Zelle: "zelle",
        Binance: "binance",
        Zinli: "zinli",
        WallyTech: "wally",
        Efectivo: "cash",
        'Pago Flash': 'pago_flash',
        'PayPal': 'paypal'
    };
    // Zinli y Wally son Dólares. Transferencia asume Bolívares por defecto.
    const hardCurrencyMethods = [
        "Zelle",
        "Binance",
        "Zinli",
        "WallyTech",
        "Efectivo",
        "PayPal"
    ];

    const activePaymentMethods = useMemo(() => {
        const active = [];
        if (payments.skylink?.active && storeConfig?.slug === 'theo') {
            active.push("Pago Móvil Automatizado");
        }
        if (payments.transferencia?.active) active.push("Transferencia");
        if (payments.pago_movil?.active) active.push("Pago Móvil");
        if (payments.zelle?.active) active.push("Zelle");

        // 💎 RESTAURADO: Binance disponible para cualquier tienda que lo tenga activo
        if (payments.binance?.active) {
            active.push("Binance");
        }

        if (payments.zinli?.active) active.push("Zinli");
        if (payments.wally?.active) active.push("WallyTech");
        if (payments.cash?.active) active.push("Efectivo");
        if (payments.pago_flash?.active) active.push("Pago Flash");
        if (payments.paypal?.active) active.push("PayPal");
        return active;
    }, [payments]);

    const activeCouriers = useMemo(() => {
        const active = [];
        if (shipping.methods?.mrw) active.push("MRW");
        if (shipping.methods?.zoom) active.push("Zoom");
        if (shipping.methods?.tealca) active.push("Tealca");
        return active;
    }, [shipping]);

    // 🚀 ESTADOS P2P PAGO FLASH (UX MINIMALISTA)
    const [p2pStep, setP2pStep] = useState<'idle' | 'step1' | 'step2'>('idle');
    const [pfTransaction, setPfTransaction] = useState({ pfId: '', orderId: '', orderNumber: 0 });
    const [p2pForm, setP2pForm] = useState({ bankCode: '', phoneCode: '0414', phone: '', reference: '', document: '' });
    const [isVerifying, setIsVerifying] = useState(false);

    // 🚀 NUEVO: Gatillo de Auto-Submit para pasarelas automatizadas
    const [autoSubmitTrigger, setAutoSubmitTrigger] = useState(false);

    // 🚀 MOTOR CONTABLE (STORE CREDIT)
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [availableCredit, setAvailableCredit] = useState<number>(0);
    const [applyCredit, setApplyCredit] = useState<boolean>(false);

    // 🚀 NUEVOS ESTADOS: MOTOR DE VUELTO VIRTUAL Y KYC (OTP EN CALIENTE)
    const [tenderedAmountStr, setTenderedAmountStr] = useState<string>('');
    const [isVirtualChangeAccepted, setIsVirtualChangeAccepted] = useState(false);
    const [changeEmail, setChangeEmail] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpSent, setOtpSent] = useState(false);
    const [otpVerified, setOtpVerified] = useState(false);
    const [isOtpProcessing, setIsOtpProcessing] = useState(false);



    const handleSendOtp = async () => {
        if (!changeEmail || !changeEmail.includes('@')) {
            return feedback.alert('Correo Inválido', 'Ingresa una dirección de correo válida para proteger tu saldo.', 'warning');
        }
        setIsOtpProcessing(true);
        const { error } = await supabase.auth.signInWithOtp({ email: changeEmail });
        setIsOtpProcessing(false);
        if (error) {
            return feedback.alert('Error de Seguridad', error.message || 'No se pudo enviar el código de verificación.', 'danger');
        }
        setOtpSent(true);
        feedback.toast.info('Código Enviado', `Revisa tu bandeja de entrada en ${changeEmail}`);
    };

    const handleVerifyOtp = async () => {
        if (otpCode.length < 6) return;
        setIsOtpProcessing(true);
        const { data, error } = await supabase.auth.verifyOtp({ email: changeEmail, token: otpCode, type: 'email' });
        setIsOtpProcessing(false);

        if (error) {
            return feedback.alert('Código Incorrecto', 'El código de 6 dígitos no coincide o ha expirado.', 'danger');
        }
        if (data.user) {
            setCurrentUser(data.user);
            setOtpVerified(true);
            feedback.toast.success('Identidad Verificada', 'Tu saldo a favor ha quedado vinculado de forma segura.');
        }
    };

    // 🚀 MOTOR 1-CLICK: Carga en paralelo del Saldo y el Perfil del Cliente para autocompletado
    useEffect(() => {
        const fetchProfileAndCredit = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                setCurrentUser(user);

                // Consultamos saldo contable y perfil del cliente en paralelo para reducir latencia
                const [creditRes, customerRes] = await Promise.all([
                    supabase.from('store_credits').select('balance_usd').eq('store_id', storeId).eq('customer_id', user.id).maybeSingle(),
                    supabase.from('customers').select('*').eq('id', user.id).maybeSingle()
                ]);

                if (creditRes.data) {
                    setAvailableCredit(Number(creditRes.data.balance_usd));
                }

                if (customerRes.data) {
                    const cust = customerRes.data;
                    const details = cust.shipping_details || {};

                    // Inyección síncrona en el estado del checkout
                    setClientData((prev: any) => ({
                        ...prev,
                        name: cust.full_name || prev.name,
                        phone: cust.phone || prev.phone,
                        identityCard: cust.dni || prev.identityCard,
                        fiscalAddress: details.fiscalAddress || details.addressDetail || prev.fiscalAddress,
                        email: user.email || prev.email,
                        deliveryType: details.deliveryType || prev.deliveryType,
                        courier: details.courier || prev.courier,
                        state: details.state || prev.state,
                        city: details.city || prev.city,
                        addressDetail: details.addressDetail || prev.addressDetail,
                        reference: details.reference || prev.reference,
                    }));


                    // Sincronización del delivery zone y metadatos ZOOM si aplican
                    if (details.deliveryZone) {
                        setSelectedDeliveryZone(details.deliveryZone);
                    }
                    // [ZOOM WIP]
                    // if (details.zoom_meta) {
                    //     setZoomDestinationMeta(details.zoom_meta);
                    // }
                }
            }
        };
        fetchProfileAndCredit();
    }, [storeId, supabase]);

    // 🚀 HELPER: GENERADOR DE WHATSAPP OMNICANAL (TICKET PREMIUM)
    const generateWaMessage = (orderNum: string | number, isP2P: boolean = false) => {
        let deliveryInfoFull = "Servicio en Local / Experiencia";
        let finalShippingMethod = "service";

        if (isFoodTech) {
            if (clientData.deliveryType === "dine_in") {
                deliveryInfoFull = "📍 CONSUMO EN EL LOCAL (Salón / Barra)";
            } else if (clientData.deliveryType === "pickup") {
                deliveryInfoFull = "🛍️ PARA LLEVAR (Retiro en Mostrador)";
            } else if (clientData.deliveryType === "local_delivery") {
                deliveryInfoFull = `🛵 DELIVERY LOCAL: ${(deliveryZones || []).find((z: any) => z.id === selectedDeliveryZone)?.name || sectorName || "Zona"} - ${clientData.addressDetail}. Ref: ${clientData.reference || referencePoint || "N/A"}`;
            }

        } else if (needsShipping) {
            finalShippingMethod = clientData.deliveryType;
            if (clientData.deliveryType === "courier") {
                deliveryInfoFull = `${clientData.courier} ${nationalShippingLabel} - ${clientData.addressDetail}, ${clientData.city}, ${clientData.state}. Ref: ${clientData.reference || "N/A"} | CI: ${clientData.identityCard} | Tlf: ${clientData.phone}`;
            } else if (clientData.deliveryType === "local_delivery") {
                deliveryInfoFull = `Delivery a: ${deliveryZones.find((z: any) => z.id === selectedDeliveryZone)?.name || "Zona"} - ${clientData.addressDetail}, ${clientData.city}. Ref: ${clientData.reference || "N/A"} | Tlf: ${clientData.phone}`;
            } else if (clientData.deliveryType === "pickup") {
                deliveryInfoFull = `Punto de Retiro: ${clientData.addressDetail}`;
            }
        }

        const row = (left: string, right: string, width: number = 28) => {
            const cleanLeft = left.replace(/[\*~]/g, "");
            const cleanRight = right.replace(/[\*~]/g, "");
            const dotsCount = Math.max(2, width - cleanLeft.length - cleanRight.length);
            return `${left} ${".".repeat(dotsCount)} ${right}\n`;
        };

       const totalUnitsCount = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
        const ticketHeader = isQuickLinkMode
            ? `*TICKET DE COBRO RÁPIDO #${orderNum}*`
            : isWholesaleOrder
                ? `📦 *PEDIDO MAYORISTA #${orderNum}*`
                : `*TICKET DE ORDEN #${orderNum}*`;
        let msg = `${ticketHeader}\n============================\n`;
        if (isWholesaleOrder) {
            msg += `CANAL: Catálogo Mayorista (${totalUnitsCount} ${totalUnitsCount === 1 ? 'pieza' : 'piezas'})\n`;
        }
        msg += `\n`;

        msg += isStrictTax ? `*DATOS FISCALES DEL CLIENTE*\n` : `*DATOS DEL CLIENTE*\n`;
        msg += `NOMBRE: ${clientData.name}\n`;
        if (isStrictTax && clientData.identityCard) msg += `CI / RIF: ${clientData.identityCard}\n`;
        msg += `CONTACTO: ${clientData.phone}\n`;
        if (isStrictTax && clientData.fiscalAddress) msg += `DIR. FISCAL: ${clientData.fiscalAddress}\n`;
        msg += `\n`;

        msg += `*DETALLE DE COMPRA*\n`;
        cartEngine.processedItems.forEach((item: any) => {
            // Buscamos el ítem original del carrito para extraer modificadores y metadatos de combo
            const originalItem = items.find(i => i.id === item.id);
            const isFoodItem = originalItem && originalItem.foodModifiers && originalItem.foodModifiers.length > 0;

            const pt = item.finalListPrice < item.listPrice
                ? `~($${item.listPrice.toFixed(2)})~ *$${item.finalListPrice.toFixed(2)}*`
                : `*$${item.finalListPrice.toFixed(2)}*`;

            const skuText = item.sku ? `[${item.sku.toUpperCase()}] ` : "";

            // 🚀 SI ES COMIDA (FoodTech)
            if (isFoodItem) {
                const itemName = `*${item.quantity}x ${item.name}*`;
                msg += row(`${skuText}${itemName}`, pt);

                if (originalItem?.bundleName) {
                    msg += `  📦 Combo: ${originalItem.bundleName}\n`;
                }

                // Desglosamos los modificadores cuantitativos matemáticamente
                originalItem?.foodModifiers?.forEach((mod: any) => {
                    const modPrice = mod.priceAdjustment > 0 ? `(+$${mod.priceAdjustment.toFixed(2)})` : '';
                    const cleanModName = mod.name.includes('x ')
                        ? `${parseInt(mod.name.split('x')[0]) * item.quantity}x ${mod.name.split('x ')[1]}`
                        : `${item.quantity}x ${mod.name}`;

                    msg += `  └ ${cleanModName} ${modPrice}\n`;
                });
            }
            // 👕 SI ES RETAIL O NORMAL
            else {
                const itemName = `${item.quantity}x ${item.name}`;
                if (item.variantInfo && item.variantInfo !== 'N/A') {
                    msg += `${skuText}${itemName}\n`;
                    msg += row(`  Var: ${item.variantInfo}`, pt);
                } else {
                    msg += row(`${skuText}${itemName}`, pt);
                }

                if (originalItem?.bundleName) {
                    msg += `  📦 Combo: ${originalItem.bundleName}\n`;
                }
            }

            // Notas de cocina (Aplica para ambos)
            if (item.foodNotes) {
                msg += `  ⚠️ Nota: ${item.foodNotes}\n`;
            }
        });

        msg += `\n*RESUMEN FINANCIERO*\n`;
        msg += row("SUBTOTAL BASE", `$${cartEngine.totalListNominal.toFixed(2)}`);
        if (cartEngine.listPromoDiscounts > 0) msg += row("DESC. CAMPAÑA", `-$${cartEngine.listPromoDiscounts.toFixed(2)}`);
        if (wholesaleDiscountList > 0) msg += row("DESC. MAYORISTA", `-$${wholesaleDiscountList.toFixed(2)}`);
        if (affiliateDiscountList && affiliateDiscountList > 0) msg += row(`CÓDIGO (${affiliateCode})`, `-$${affiliateDiscountList.toFixed(2)}`);
        if (appliedCoupon && couponDiscountList > 0) msg += row(`CUPÓN (${appliedCoupon.code})`, `-$${couponDiscountList.toFixed(2)}`);
        if (actualFxSavings > 0) msg += row("BENEFICIO DIVISA", `-$${actualFxSavings.toFixed(2)}`);
        if (applyTax && taxAmountListUSD > 0) msg += row("I.V.A APLICADO", `+$${taxAmountListUSD.toFixed(2)}`);
        if (deliveryCost > 0) msg += row("CARGO DELIVERY", `+$${deliveryCost.toFixed(2)}`);
        if (isFoodTech && tipAmountUSD > 0) msg += row(`PROPINA (${tipPercentage}%)`, `+$${tipAmountUSD.toFixed(2)}`);

        // 🚀 APLICACIÓN DE CRÉDITO EN WHATSAPP
        if (applyCredit && availableCredit > 0) {
            const tempTotal = Math.max(0, cartEngine.finalBsModeUSD - totalDiscountsList + deliveryCost + (applyTax ? cartEngine.taxableSubtotalList * (1 - totalDiscountsList / cartEngine.totalListNominal) * (taxPercentage / 100) : 0) - actualFxSavings);
            const applied = Math.min(availableCredit, tempTotal);
            if (applied > 0) msg += row("CRÉDITO APLICADO", `-$${applied.toFixed(2)}`);
        }

        msg += `============================\n`;
        msg += row("*TOTAL FINAL*", `*$${grandTotalUSD.toFixed(2)}*`);
        msg += `\n`;

        if (isP2P) {
            msg += `*MÉTODO DE PAGO*\n`;
            msg += `PAGO FLASH AUTOMATIZADO\n`;
            msg += row("MONTO", `Bs ${grandTotalBs.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`);
            msg += row("REFERENCIA", p2pForm.reference);
            msg += `\n`;
        }

        msg += `*LOGÍSTICA Y ENTREGA*\n`;
        msg += `SERVICIO: ${deliveryInfoFull}\n`;
        if (clientData.notes) msg += `NOTAS: ${clientData.notes}\n`;

        return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    };
    // 1. Estado determinista idéntico en SSR y Cliente (Cero Hydration Mismatch)
    const [clientData, setClientData] = useState({
        name: "",
        deliveryType: isFoodTech ? "dine_in" : "pickup",
        tableNumber: "",
        courier: "",
        identityCard: "",
        phone: "",
        notes: "",
        state: "",
        city: "",
        addressDetail: "",
        reference: "",
        fiscalAddress: "",
        email: "",
    });

    const isHydratedStorageRef = useRef(false);

    // 2. Carga segura de sessionStorage POST-HIDRATACIÓN (Solo en modo tienda regular)
    useEffect(() => {
        if (!isQuickLinkMode) {
            const saved = sessionStorage.getItem(`pz_checkout_${storeId}`);
            if (saved) {
                try {
                    setClientData(JSON.parse(saved));
                } catch {
                    // Ignorar JSON corrupto
                }
            }
        }
        isHydratedStorageRef.current = true;
    }, [storeId, isQuickLinkMode]);

    // 3. Persistencia anti-frustración unificada y con debounce (Cero bloqueo del Main Thread al teclear)
    useEffect(() => {
        if (!isHydratedStorageRef.current || isQuickLinkMode) return;
        const timer = setTimeout(() => {
            sessionStorage.setItem(`pz_checkout_${storeId}`, JSON.stringify(clientData));
        }, 250);
        return () => clearTimeout(timer);
    }, [clientData, storeId, isQuickLinkMode]);

    // 🚀 LECTOR DEL PERFIL FISCAL (Clasificación Contributiva: informal | ordinary | special)
    const fiscalProfile = storeConfig?.fiscal_profile || "informal";
    const isStrictTax =
        fiscalProfile === "ordinary" || fiscalProfile === "special";
    const isDigitalInvoicingActive = Boolean(storeConfig?.digital_invoicing_active);
    const isIgtfActive =
        fiscalProfile === "special" &&
        isDigitalInvoicingActive &&
        Boolean(storeConfig?.igtf_active);

    const [documentType] = useState<"invoice" | "note">(
        isStrictTax ? "invoice" : "note",
    );
    const [applyTax] = useState<boolean>(isStrictTax);

    // 🚀 Evaluador de Carrito Mixto (O(N) optimizado)
    const needsShipping = useMemo(() => {
        return items.some(item => item.requiresShipping !== false);
    }, [items]);

    const [selectedDeliveryZone, setSelectedDeliveryZone] = useState<string>("");
    // [ZOOM WIP]
    // const [zoomShippingCostUsd, setZoomShippingCostUsd] = useState<number>(0);
    // const [zoomDestinationMeta, setZoomDestinationMeta] = useState<ZoomDestinationMeta | null>(null);

    // 🛡️ BLINDAJE LOGÍSTICO: Garantiza que deliveryType y pickup jamás queden en un estado huérfano
    useEffect(() => {
        if (isFoodTech || !needsShipping) return;

        const hasPickup = Boolean(shipping.methods?.pickup);
        const hasDelivery = Boolean(shipping.methods?.delivery);
        const hasCourier = Boolean(
            shipping.methods?.mrw || shipping.methods?.zoom || shipping.methods?.tealca
        );

        setClientData((prev) => {
            let nextType = prev.deliveryType;

            // Si el método actual no está activo en la tienda, saltar al primer método activo
            if (nextType === "pickup" && !hasPickup) {
                if (hasDelivery) nextType = "local_delivery";
                else if (hasCourier) nextType = "courier";
            } else if (nextType === "local_delivery" && !hasDelivery) {
                if (hasPickup) nextType = "pickup";
                else if (hasCourier) nextType = "courier";
            } else if (nextType === "courier" && !hasCourier) {
                if (hasPickup) nextType = "pickup";
                else if (hasDelivery) nextType = "local_delivery";
            }

            // Si está en pickup y aún no hay dirección seleccionada, auto-seleccionar la principal si existe
            let nextAddress = prev.addressDetail;
            if (nextType === "pickup" && !nextAddress) {
                const locations: string[] = [
                    ...(shipping.main_address ? [shipping.main_address] : []),
                    ...(Array.isArray(shipping.pickup_locations) ? shipping.pickup_locations : []),
                ].filter(Boolean);

                if (locations.length === 1) {
                    nextAddress = locations[0];
                } else if (locations.length === 0) {
                    nextAddress = "Retiro en Tienda";
                }
            }

            if (nextType !== prev.deliveryType || nextAddress !== prev.addressDetail) {
                return { ...prev, deliveryType: nextType, addressDetail: nextAddress };
            }
            return prev;
        });
    }, [isFoodTech, needsShipping, shipping]);
    // 🚀 CÁLCULO ADAPTATIVO (RADAR INTELIGENTE VS LISTA MANUAL CLÁSICA)
    const deliveryCost = useMemo(() => {
        if (clientData.deliveryType === "local_delivery") {
            // Si la tienda usa el Radar de Google Maps y el cliente ubicó su pin
            if (deliveryConfig.mode === 'radar' && deliveryConfig.store_location) {
                if (deliveryResolution.status === 'in_zone') {
                    return Number(deliveryResolution.price_usd) || 0;
                }
                return 0;
            }

            // Modo Clásico Manual: Tarifa fija según la zona seleccionada en la lista
            if (selectedDeliveryZone) {
                const manualList = storeConfig?.shipping_config?.delivery_zones || deliveryZones || [];
                const zone = manualList.find((z: any) => z.id === selectedDeliveryZone);
                return zone ? Number(zone.cost ?? zone.price_usd ?? 0) : 0;
            }
            return 0;
        }
        // [ZOOM WIP]
        // if (clientData.deliveryType === "courier" && clientData.courier === "Zoom") {
        //     return Number(zoomShippingCostUsd) || 0;
        // }
        return 0;
    }, [clientData.deliveryType, /* [ZOOM WIP] clientData.courier, zoomShippingCostUsd, */ deliveryConfig, deliveryResolution, selectedDeliveryZone, deliveryZones, storeConfig?.shipping_config]);

    // --- MOTOR LIQUID-SPLIT (CON AFILIADOS E IVA) ---
    const taxPercentage = storeConfig?.default_tax_percentage ?? 16;

    // 🎟️ MOTOR DE CUPONES DE INCENTIVO (USO ÚNICO)
    const [couponInput, setCouponInput] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState<ValidatedStoreCoupon | null>(null);
    const [validatingCoupon, setValidatingCoupon] = useState(false);
    const [couponError, setCouponError] = useState<string | null>(null);
    useEffect(() => {
        if (couponsBlockedByWholesale && appliedCoupon) {
            setAppliedCoupon(null);
            setCouponError(null);
        }
    }, [couponsBlockedByWholesale, appliedCoupon]);

    const baseEligibleForCoupon = Math.max(
        0,
        cartEngine.finalBsModeUSD - wholesaleDiscountList - (affiliateDiscountList || 0)
    );

    const couponDiscountList = useMemo(() => {
        if (!appliedCoupon || baseEligibleForCoupon <= 0) return 0;
        if (baseEligibleForCoupon < appliedCoupon.minPurchaseUsd) return 0;
        if (appliedCoupon.discountType === "fixed_usd") {
            return Number(Math.min(baseEligibleForCoupon, appliedCoupon.discountValue).toFixed(2));
        }
        return Number(
            Math.min(
                baseEligibleForCoupon,
                (baseEligibleForCoupon * appliedCoupon.discountValue) / 100
            ).toFixed(2)
        );
    }, [appliedCoupon, baseEligibleForCoupon]);

    const handleApplyCoupon = async () => {
        const clean = couponInput.trim().toUpperCase();
        if (clean.length < 3 || validatingCoupon) return;

        setValidatingCoupon(true);
        setCouponError(null);
        try {
            const res = await validateStoreCouponAction({
                storeId,
                code: clean,
                subtotalUsd: baseEligibleForCoupon,
            });
            if (!res.success || !res.coupon) {
                setCouponError(res.error || "Código inválido o expirado.");
                return;
            }
            setAppliedCoupon(res.coupon);
            setCouponInput("");
            if (paymentMode === "split") {
                setSplitPayments([]);
            }
            feedback.toast.success(
                "Cupón aplicado",
                `Descuento de $${res.coupon.discountUsd.toFixed(2)} USD aplicado a tu orden.`
            );
        } catch {
            setCouponError("No se pudo validar el código. Intenta nuevamente.");
        } finally {
            setValidatingCoupon(false);
        }
    };

    const handleRemoveCoupon = () => {
        setAppliedCoupon(null);
        setCouponError(null);
        if (paymentMode === "split") {
            setSplitPayments([]);
        }
    };

    const totalDiscountsList =
        wholesaleDiscountList + (affiliateDiscountList || 0) + couponDiscountList;
    const totalDiscountsCash =
        wholesaleDiscountCash + (affiliateDiscountCash || 0) + couponDiscountList;

 // 1. Netos exactos Lista y Divisa desde cartEngine (incluye promos por ítem + mayorista + afiliado + cupón)
    const afterItemDiscountsList = Math.max(0, cartEngine.finalBsModeUSD - wholesaleDiscountList);
    const afterItemDiscountsCash = Math.max(0, cartEngine.finalCashModeUSD - wholesaleDiscountCash);

    const orderLevelDiscountsList = (affiliateDiscountList || 0) + couponDiscountList;
    const orderLevelDiscountsCash = (affiliateDiscountCash || 0) + couponDiscountList;

    const netListWithoutDelivery = Math.max(0, afterItemDiscountsList - orderLevelDiscountsList);
    const netCashWithoutDelivery = Math.max(0, afterItemDiscountsCash - orderLevelDiscountsCash);

    const totalListUSD_base = netListWithoutDelivery + deliveryCost;
    const totalCashUSD_base = netCashWithoutDelivery + deliveryCost;

    // Subtotal Neto contable para la UI
    const trueSubtotalNeto = netListWithoutDelivery;

    // Cálculo de Propina sobre el Subtotal Neto
    const subtotalForTip = netListWithoutDelivery;
    const tipAmountUSD = isFoodTech ? Number((subtotalForTip * (tipPercentage / 100)).toFixed(2)) : 0;

    // 🚀 BASES IMPONIBLES EXACTAS (promos y mayorista ya vienen descontados en finalListPrice / finalCashPrice)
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

    // Prorrateo exclusivo de descuentos a nivel de orden (afiliados y cupones)
    const orderLevelMultList =
        afterItemDiscountsList > 0
            ? Math.max(0, 1 - orderLevelDiscountsList / afterItemDiscountsList)
            : 1;
    const orderLevelMultCash =
        afterItemDiscountsCash > 0
            ? Math.max(0, 1 - orderLevelDiscountsCash / afterItemDiscountsCash)
            : 1;

    // El IVA se calcula EXCLUSIVAMENTE sobre la porción gravable exacta en cada moneda
    const taxAmountListUSD = applyTax
        ? Number((safeTaxableSubtotalList * orderLevelMultList * (taxPercentage / 100)).toFixed(2))
        : 0;
    const taxAmountCashUSD = applyTax
        ? Number((safeTaxableSubtotalCash * orderLevelMultCash * (taxPercentage / 100)).toFixed(2))
        : 0;

    const totalListUSD = totalListUSD_base + taxAmountListUSD + tipAmountUSD;
    const totalCashUSD = totalCashUSD_base + taxAmountCashUSD + tipAmountUSD;
    const fxMultiplier = totalCashUSD > 0 ? totalListUSD / totalCashUSD : 1;

    // 🚀 RESTAURACIÓN DE LAS VARIABLES DE PAGO MIXTO
    const allowSplitPayments = payments?.allow_split_payments === true;
    const [paymentMode, setPaymentMode] = useState<"single" | "split">("single");

    const [splitPayments, setSplitPayments] = useState<PaymentBlock[]>([]);
    const [activePaymentInput, setActivePaymentInput] = useState<string | null>(
        null,
    );
    const [paymentAmount, setPaymentAmount] = useState<string>("");

    const { paidHardUSD, paidBs, paidListEquivalentUSD, actualFxSavings } =
        useMemo(() => {
            let hard = 0;
            let bs = 0;
            splitPayments.forEach((p) => {
                if (p.isHardCurrency) hard += p.amount;
                else bs += p.amount;
            });
            const listEq = hard * fxMultiplier + bs / activeRate;
            const realUsdPaid = hard + bs / activeRate;
            return {
                paidHardUSD: hard,
                paidBs: bs,
                paidListEquivalentUSD: listEq,
                actualFxSavings: listEq - realUsdPaid,
            };
        }, [splitPayments, fxMultiplier, activeRate]);


    const missingReceipts = splitPayments.some(
        (p) =>
            receiptConfig.strict_mode &&
            p.method !== "Efectivo" &&
            p.method !== "Pago Flash" &&
            p.method !== "PayPal" &&
            p.method !== "Pago Móvil Automatizado" && // 🚀 Excluimos Skylink de pedir comprobante
            !p.receiptFile,
    );

  // 🚀 Alias Dinámicos y Matemática Contable de Crédito + IGTF (3% Contribuyente Especial)
    const exactFxSavings = actualFxSavings;
    const grandTotalUSD_before_credit = Math.max(0, totalListUSD - exactFxSavings);
    const appliedCreditUSD = applyCredit ? Math.min(availableCredit, grandTotalUSD_before_credit) : 0;
    const grandTotalBeforeIgtfUSD = Math.max(0, grandTotalUSD_before_credit - appliedCreditUSD);
    const igtfBaseUSD = isIgtfActive && paidHardUSD > 0 ? Number(paidHardUSD.toFixed(2)) : 0;
    const igtfAmountUSD = isIgtfActive && igtfBaseUSD > 0 ? Number((igtfBaseUSD * 0.03).toFixed(2)) : 0;
    const grandTotalUSD = Number((grandTotalBeforeIgtfUSD + igtfAmountUSD).toFixed(2));
    const grandTotalBs = grandTotalUSD * activeRate;
    const isHardCurrencyPayment = paidHardUSD > 0 || appliedCreditUSD > 0;


    // Recalcular pendientes basándonos en el crédito
    const remainingListUSD = Math.max(0, totalListUSD - paidListEquivalentUSD - appliedCreditUSD);
    const remainingBs = remainingListUSD * activeRate;
    const remainingCashUSD = remainingListUSD / fxMultiplier;
    // Permitimos pagar 100% con saldo a favor
    const isPaidInFull = remainingListUSD <= 0.01 && (splitPayments.length > 0 || appliedCreditUSD >= grandTotalUSD_before_credit - 0.01);

    // --- FUNCIONES DE PAGO ---
    const openPaymentInput = (method: string) => {
        const isHard = hardCurrencyMethods.includes(method);

        if (paymentMode === "single") {
            // 🚀 MODO ÚNICO: Liquida el 100% automáticamente y sobreescribe cualquier selección anterior
            const amount = isHard ? totalCashUSD : totalListUSD * activeRate;
            setSplitPayments([
                {
                    id: `pay-${Date.now()}`,
                    method,
                    amount,
                    currency: isHard ? "usd" : "ves",
                    isHardCurrency: isHard,
                    receiptFile: null,
                },
            ]);
            setActivePaymentInput(method);
        } else {
            // 🚀 MODO MIXTO: Abre el input para ingresar un monto parcial
            setPaymentAmount(
                isHard ? remainingCashUSD.toFixed(2) : remainingBs.toFixed(2),
            );
            setActivePaymentInput(method);
        }
    };

    const confirmPaymentBlock = () => {
        const amount = parseFloat(paymentAmount);
        if (isNaN(amount) || amount <= 0) return;

        const isHard = hardCurrencyMethods.includes(activePaymentInput!);

        // 1. Calculamos el límite exacto según la moneda seleccionada
        const maxAllowed = isHard ? remainingCashUSD : remainingBs;

        // 2. Escudo Anti-Sobrepago
        if (amount > maxAllowed + 0.01) {
            feedback.alert(
                'Monto Excedido',
                `El abono supera el saldo pendiente. Solo debes ${isHard ? "$" : "Bs"} ${maxAllowed.toFixed(2)}.`,
                'warning'
            );
            setPaymentAmount(maxAllowed.toFixed(2));
            return;
        }

        setSplitPayments([
            ...splitPayments,
            {
                id: `pay-${Date.now()}`,
                method: activePaymentInput!,
                amount,
                currency: isHard ? "usd" : "ves",
                isHardCurrency: isHard,
                receiptFile: null,
            },
        ]);
        setActivePaymentInput(null);
        setPaymentAmount("");
    };

    const removePaymentBlock = (id: string) =>
        setSplitPayments(splitPayments.filter((p) => p.id !== id));

    const handleAttachReceipt = (id: string, file: File | null) => {
        if (file) {
            if (!file.type.startsWith("image/")) {
                return feedback.alert('Formato Inválido', 'Por seguridad, solo se permiten capturas en formato JPG, PNG o WEBP.', 'warning');
            }
            if (file.size > 5 * 1024 * 1024) {
                return feedback.alert('Archivo Muy Pesado', 'El comprobante no debe superar los 5MB de tamaño.', 'warning');
            }
        }

        setSplitPayments(
            splitPayments.map((p) => (p.id === id ? { ...p, receiptFile: file } : p)),
        );
    };

    const handleReferenceChange = (id: string, referenceValue: string) => {
        const cleanRef = referenceValue.replace(/[<>]/g, "").slice(0, 20);
        setSplitPayments((prev) =>
            prev.map((p) => (p.id === id ? { ...p, reference: cleanRef } : p))
        );
    };

    // 🚀 SINCRONIZACIÓN REACTIVA ANTI-DESFASE (Actualiza el pago si cambia el delivery o impuestos)
    useEffect(() => {
        if (paymentMode === "single" && activePaymentInput) {
            const isHard = hardCurrencyMethods.includes(activePaymentInput);
            const currentTargetAmount = isHard ? totalCashUSD : Number((totalListUSD * activeRate).toFixed(2));

            setSplitPayments(prev => {
                if (prev.length === 1 && prev[0].method === activePaymentInput) {
                    if (prev[0].amount !== currentTargetAmount) {
                        return [{
                            ...prev[0],
                            amount: currentTargetAmount
                        }];
                    }
                }
                return prev;
            });
        }
    }, [paymentMode, activePaymentInput, totalCashUSD, totalListUSD, activeRate]);


    // 🚀 MATRIZ DE CONTRASTE ABSOLUTO: Inmune a primarios blancos o transparentes
    const getPaymentConfig = (pm: string) => {
        const baseSelected =
            "bg-[var(--store-text-main)] text-[var(--store-surface)] border-2 border-[var(--store-text-main)] rounded-xl  scale-[1.02] transition-all duration-150 font-black active:scale-[0.98]";
        const baseIdle =
            "bg-[var(--store-surface)] text-[var(--store-text-main)] border-2 border-[var(--store-text-main)]/30 hover:border-[var(--store-text-main)]/60 hover:bg-[var(--store-text-main)]/[0.02] rounded-xl shadow-none transition-all duration-150 font-bold active:scale-[0.98]";
        switch (pm) {
            case "Pago Móvil Automatizado":
                return {
                    icon: Zap,
                    btnSelected: "bg-neutral-950 text-white border-2 border-neutral-950 rounded-xl scale-[1.02] transition-all duration-150 font-black shadow-sm active:scale-[0.98]",
                    btnIdle: "bg-white text-neutral-900 border-2 border-neutral-900/40 hover:border-neutral-950 hover:bg-neutral-50 rounded-xl shadow-none transition-all duration-150 font-bold active:scale-[0.98]",
                };
            case "Transferencia":
                return {
                    icon: BrandLogos.Transferencia,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "Pago Móvil":
                return {
                    icon: BrandLogos.PagoMovil,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "Zelle":
                return {
                    icon: BrandLogos.Zelle,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "Binance":
                return {
                    icon: BrandLogos.Binance,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "Zinli":
                return {
                    icon: BrandLogos.Zinli,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "WallyTech":
                return {
                    icon: BrandLogos.WallyTech,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "Efectivo":
                return {
                    icon: BrandLogos.Efectivo,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            case "PayPal":
                return {
                    icon: BrandLogos.PayPal,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
            default:
                return {
                    icon: CreditCard,
                    btnSelected: baseSelected,
                    btnIdle: baseIdle,
                };
        }
    };




    // 🚀 LÓGICA SMART TENDER Y CÁLCULO DE VUELTO (Anclado a la Verdad Absoluta)
    const isStoreCreditActive = storeConfig?.payment_config?.store_credit_active === true; // 🚀 CONTROL DE ACTIVACIÓN DE VUELTO

    const targetCashAmount = Math.round(Math.max(0, totalCashUSD - appliedCreditUSD) * 100) / 100;
    const targetListAmount = Math.round(Math.max(0, totalListUSD - appliedCreditUSD) * 100) / 100;
    const targetCashWithIgtfAmount = Math.round((targetCashAmount + igtfAmountUSD) * 100) / 100;

    // Parseo a prueba de balas (Soporta comas y puntos)
    const cleanTenderedStr = tenderedAmountStr.replace(',', '.').replace(/[^0-9.]/g, '');
    const tenderedAmount = Math.round((parseFloat(cleanTenderedStr) || 0) * 100) / 100;

    let expectedChange = 0;
    let changeError = '';

    // 🚀 MODIFICADO: Solo calcula vuelto si la tienda tiene activo el sistema
    if (isStoreCreditActive && tenderedAmount > targetCashAmount) {
        expectedChange = Math.round((tenderedAmount - targetCashAmount) * 100) / 100;
        // 🚀 REGLA DE NEGOCIO: Evitar vueltos absurdos (Límite $100)
        if (expectedChange > 100) {
            changeError = 'El vuelto supera el límite máximo permitido por transacción ($100.00).';
        }
    }

    const getSmartTenderOptions = (total: number) => {
        if (total <= 0) return [];
        const t = Math.round(total * 100) / 100;
        const opts = new Set<number>([t]);

        const bills = [1, 5, 10, 20, 50, 100];
        const nextBill = bills.find(b => b > t);
        if (nextBill) opts.add(nextBill);

        const next20 = Math.ceil(t / 20) * 20;
        if (next20 > t && next20 - t <= 100) opts.add(next20);

        const next50 = Math.ceil(t / 50) * 50;
        if (next50 > t && next50 - t <= 100) opts.add(next50);

        const next100 = Math.ceil(t / 100) * 100;
        if (next100 > t && next100 - t <= 100) opts.add(next100);

        return Array.from(opts).sort((a, b) => a - b).slice(0, 4);
    };
    const smartTenderOptions = getSmartTenderOptions(targetCashAmount);

    // 🚀 CONTROL DE COBERTURA TOTAL DE CRÉDITO (Bypass de pagos)
    const isFullyCoveredByCredit = appliedCreditUSD > 0 && appliedCreditUSD >= grandTotalUSD_before_credit - 0.01;

    // 🚀 EFECTO SENSORIAL: Si el crédito cubre el 100%, limpiamos variables de otros pagos
    useEffect(() => {
        if (isFullyCoveredByCredit) {
            setSplitPayments([]);
            setActivePaymentInput(null);
            setTenderedAmountStr('');
        }
    }, [isFullyCoveredByCredit]);


    // --- PROCESAR ORDEN A BASE DE DATOS (CON CENTINELA ZERO-TRUST) ---
    const handleCheckout = async () => {
        // 🚀 1. VALIDACIÓN ESTRICTA SEGÚN CLASIFICACIÓN CONTRIBUTIVA Y MODALIDAD DE ENTREGA
        const newErrors: Record<string, string> = {};

        if (!clientData.name || clientData.name.trim().length < 2) {
            newErrors.name = isStrictTax
                ? "El nombre completo o razón social es obligatorio"
                : "El nombre es obligatorio";
        }

        if (!clientData.phone || clientData.phone.replace(/\D/g, "").length < 10) {
            newErrors.phone = "Ingresa un número de WhatsApp válido";
        }
        // 1.A. Si es Contribuyente Ordinario/Especial, Cédula/RIF y Dirección Fiscal se validan arriba
        if (isStrictTax) {
            const rawDigits = (clientData.identityCard || "").replace(/[^0-9]/g, "");
            if (rawDigits.length < 5) {
                newErrors.identityCard = "Ingresa una Cédula o RIF válido (ej: 12345678)";
            }

            if (!clientData.fiscalAddress || clientData.fiscalAddress.trim().length < 5) {
                newErrors.fiscalAddress = "Ingresa tu dirección fiscal o dirección de habitación";
            }
        }

        if (!storeHoursStatus.isOpen) {
            feedback.alert('Local Fuera de Servicio', `En este momento no se reciben pedidos. ${storeHoursStatus.detailLabel}.`, 'info');
            return;
        }

        if (isWholesaleGateBlocked) {
            const missingTxt =
                wholesaleSummary.requirementType === "min_amount_usd"
                    ? `${formatUSD(wholesaleSummary.missing)} más`
                    : `${wholesaleSummary.missing} ${wholesaleSummary.missing === 1 ? "pieza más" : "piezas más"}`;
            feedback.alert(
                "Mínimo Mayorista Requerido",
                `Agrega ${missingTxt} a tu pedido para cumplir la compra mínima del catálogo mayorista.`,
                "warning"
            );
            return;
        }

        if (needsShipping) {
            if (clientData.deliveryType === "pickup") {
                const availablePickupLocations = [
                    ...(shipping.main_address ? [shipping.main_address] : []),
                    ...(Array.isArray(shipping.pickup_locations) ? shipping.pickup_locations : []),
                ].filter(Boolean);

                if (availablePickupLocations.length > 0 && !clientData.addressDetail) {
                    newErrors.pickup = "Selecciona un punto de retiro";
                }
            }

            if (clientData.deliveryType === "courier") {
                if (!clientData.courier) newErrors.courier = "Selecciona una agencia de envío";
                if (!clientData.state || !clientData.state.trim()) newErrors.state = "Ingresa el Estado";
                if (!clientData.city || !clientData.city.trim()) newErrors.city = "Ingresa la Ciudad";
                if (!clientData.addressDetail || !clientData.addressDetail.trim()) {
                    newErrors.addressDetail = "Ingresa la dirección o agencia destino";
                }
                // 1.B. Si es Tienda Informal, la Cédula se valida aquí abajo justo después de Dirección exacta
                if (!isStrictTax) {
                    const rawDigits = (clientData.identityCard || "").replace(/[^0-9]/g, "");
                    if (rawDigits.length < 5) {
                        newErrors.identityCard = "Ingresa tu Cédula para el envío por agencia";
                    }
                }
            }

            if (clientData.deliveryType === "local_delivery") {
                const isRadarActive =
                    deliveryConfig.mode === "radar" && Boolean(deliveryConfig.store_location);

                if (isRadarActive) {
                    if (!customerCoords) {
                        newErrors.deliveryMap = "Ubica tu dirección en el mapa interactivo";
                    } else if (deliveryResolution.status === "out_of_coverage") {
                        newErrors.deliveryMap = "Tu ubicación está fuera del rango de cobertura";
                    }
                } else {
                    const manualZones = storeConfig?.shipping_config?.delivery_zones || [];
                    if (manualZones.length > 0 && !selectedDeliveryZone) {
                        newErrors.deliveryZone = "Selecciona tu zona de entrega";
                    }
                }

                if (!clientData.addressDetail?.trim() && !addressLine?.trim()) {
                    newErrors.addressDetail = "Ingresa tu calle, edificio o número de casa";
                }
                if (!clientData.reference?.trim() && !referencePoint?.trim()) {
                    newErrors.reference = "El punto de referencia es obligatorio para el repartidor";
                }
            }
        }

        if (splitPayments.length === 0 && appliedCreditUSD === 0 && grandTotalUSD > 0) {
            newErrors.payment = "Selecciona un método de pago";
        }

        if (isStoreCreditActive && activePaymentInput === 'Efectivo' && paymentMode === 'single') {
            if (tenderedAmount < targetCashAmount) {
                newErrors.tendered = "El monto entregado es menor al total a pagar.";
            } else if (changeError) {
                newErrors.tendered = changeError;
            } else if (expectedChange > 0) {
                if (!isVirtualChangeAccepted) {
                    newErrors.virtualChange = "Debes aceptar los términos del vuelto virtual.";
                }
                if (isVirtualChangeAccepted && !currentUser && !otpVerified) {
                    newErrors.otp = "Verifica tu identidad con OTP para proteger tu saldo a favor.";
                }
            }
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(40);

            const firstErrorKey = Object.keys(newErrors)[0];
            const firstErrorMessage = newErrors[firstErrorKey];
            const errorElement = document.getElementById(`field-${firstErrorKey}`);

            if (errorElement) {
                errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                feedback.toast.warning('Dato requerido', firstErrorMessage);
            } else {
                feedback.alert('Dato requerido', firstErrorMessage || 'Revisa los campos marcados en rojo.', 'warning');
            }
            return;
        }
        setErrors({}); // Limpiamos errores
        if (!isPaidInFull && grandTotalUSD > 0) {
            feedback.alert('Saldo Pendiente', 'Debes cubrir el 100% del monto total de la orden para finalizar.', 'warning');
            return;
        }
        if (missingReceipts && grandTotalUSD > 0) {
            feedback.alert('Comprobantes Requeridos', 'Adjunta las capturas de tus pagos para poder procesar la orden.', 'warning');
            return;
        }

        // 🛡️ BÓVEDA ZERO-TRUST: Auditoría de precios en tiempo real contra Postgres
        setCheckoutState('validating');

        const auditResult = await verifyOrderPricingAction({
            storeId,
            items: items.map(i => ({
                productId: String(i.productId),
                variantId: i.variantId,
                clientBasePrice: Number(i.basePrice || 0),
                bundleInstanceId: i.bundleInstanceId || null,
                bundleId: i.bundleId || null,
                foodModifiers: i.foodModifiers || []
            }))
        });

        if (!auditResult.valid) {
            setCheckoutState('idle');

            if (auditResult.freshProducts && auditResult.freshProducts.length > 0) {
                useCart.getState().reconcilePrices(auditResult.freshProducts);
            }

            feedback.alert(
                'Precios Actualizados',
                auditResult.message || 'El comerciante ha actualizado los precios oficiales de estos productos. Tu pedido ha sido recalculado con los valores vigentes.',
                'info'
            );
            return;
        }

        // 🚀 2. LA ILUSIÓN DE BÓVEDA (LABOR ILLUSION)
        await new Promise(resolve => setTimeout(resolve, 800));
        setCheckoutState('processing');

        try {
            // ... 1. Upload Paralelo con Prevención de Colisiones (Intacto)
            const uploadedPayments = await Promise.all(
                splitPayments.map(async (p) => {
                    let receiptPublicUrl = null;
                    if (p.receiptFile) {
                        let compressedReceipt = await compressImage(p.receiptFile, 800, 0.7);
                        const fileExt = p.receiptFile.name.split(".").pop() || "jpg";
                        const fileName = `receipt-${p.id}-${Date.now().toString().slice(-6)}.${fileExt}`;
                        const { error: uploadError } = await supabase.storage.from("receipts").upload(fileName, compressedReceipt, { upsert: true });
                        if (uploadError) throw new Error("Problema al subir el comprobante. Verifica tu internet.");
                        const { data: { publicUrl } } = supabase.storage.from("receipts").getPublicUrl(fileName);
                        receiptPublicUrl = publicUrl;
                    }
                    return {
                        method: p.method,
                        amount_usd: p.currency === "usd" ? p.amount : Number((p.amount / activeRate).toFixed(2)),
                        amount_bs: p.currency === "ves" ? p.amount : Number((p.amount * activeRate).toFixed(2)),
                        currency: p.currency,
                        receipt_url: p.receipt_url || receiptPublicUrl,
                        reference: p.reference?.trim() || null,
                    };
                }),
            );

            // 🚀 RESOLUCIÓN DE LOGÍSTICA Y PAYLOAD GEOESPACIAL DE DESPACHO
            let deliveryInfoFull = "Servicio en Local / Experiencia";
            let finalShippingMethod = "service";
            const deliveryPayload = getOrderDeliveryPayload();
            const effectiveAddress = clientData.addressDetail || addressLine;
            const effectiveReference = clientData.reference || referencePoint || "Sin punto de referencia";
            const effectiveSector = sectorName || deliveryResolution.zone?.name || "Zona Local";

            if (isFoodTech) {
                finalShippingMethod = clientData.deliveryType;
                if (clientData.deliveryType === "dine_in") {
                    deliveryInfoFull = `📍 COMER EN EL LOCAL - MESA: ${clientData.tableNumber || "No indicada"}`;
                } else if (clientData.deliveryType === "pickup") {
                    deliveryInfoFull = `🛍️ PARA LLEVAR (Retiro en Barra)`;
                } else if (clientData.deliveryType === "local_delivery") {
                    deliveryInfoFull = `🛵 DELIVERY: [${effectiveSector}] ${effectiveAddress}. Ref: ${effectiveReference}`;
                    if (deliveryPayload?.navigation_url) {
                        deliveryInfoFull += ` | 🗺️ GPS Motorizado: ${deliveryPayload.navigation_url}`;
                    }
                }
            } else if (needsShipping) {
                finalShippingMethod = clientData.deliveryType;
                if (clientData.deliveryType === "courier") {
                    deliveryInfoFull = `${clientData.courier} ${nationalShippingLabel} - ${clientData.addressDetail}, ${clientData.city}, ${clientData.state}. Ref: ${clientData.reference || "N/A"} | CI: ${clientData.identityCard} | Tlf: ${clientData.phone}`;
                } else if (clientData.deliveryType === "local_delivery") {
                    deliveryInfoFull = `🛵 DELIVERY: [${effectiveSector}] ${effectiveAddress}. Ref: ${effectiveReference}`;
                    if (deliveryPayload?.navigation_url) {
                        deliveryInfoFull += ` | 🗺️ GPS Motorizado: ${deliveryPayload.navigation_url}`;
                    }
                } else if (clientData.deliveryType === "pickup") {
                    deliveryInfoFull = `Punto de Retiro: ${clientData.addressDetail}`;
                }
            }

            // Payload estructurado para orders.shipping_details (Incluye vector oficial Canguro Azul para ZOOM)
          const structuredShippingDetails = clientData.deliveryType === "local_delivery" && deliveryPayload ? {
                ...deliveryPayload,
                address_line: effectiveAddress,
                reference_point: effectiveReference,
                sector_name: effectiveSector,
                is_wholesale: isWholesaleOrder,
            } : {
                deliveryType: clientData.deliveryType,
                courier: clientData.courier,
                state: clientData.state,
                city: clientData.city,
                addressDetail: clientData.addressDetail,
                reference: clientData.reference,
                is_wholesale: isWholesaleOrder,
            };

            // 🚀 INYECTAR CRÉDITO DE TIENDA COMO PAGO MIXTO
            if (appliedCreditUSD > 0) {
                uploadedPayments.push({
                    method: "Crédito de Tienda",
                    amount_usd: appliedCreditUSD,
                    amount_bs: appliedCreditUSD * activeRate,
                    currency: "usd",
                    receipt_url: "Vuelto Virtual (Sistema)",
                    reference: null,
                });
            }
            const finalPaymentMethod = uploadedPayments.length === 1 ? uploadedPayments[0].method : "Mixto";
            const isAutomatedGateway = finalPaymentMethod === "Pago Flash";
            let order: any;

            // 🚀 ADAPTADOR ESTRICTO DE DATOS (Frontend State -> PostgreSQL Enum Constraint)
            const rawFulfillment = isFoodTech ? clientData.deliveryType : finalShippingMethod;
            let strictFulfillmentType = 'pickup'; // Fallback seguro por defecto (Aplica también para 'service' / Intangibles)

            if (rawFulfillment === 'courier') strictFulfillmentType = 'shipping';
            else if (rawFulfillment === 'local_delivery') strictFulfillmentType = 'delivery';
            else if (rawFulfillment === 'dine_in') strictFulfillmentType = 'dine_in';
            else if (rawFulfillment === 'pickup') strictFulfillmentType = 'pickup';

            // 🚀 DISPARADOR SKYLINK PAY (AUTOMATIZADO)
            if (finalPaymentMethod === "Pago Móvil Automatizado") {
                const initRes = await fetch('/api/checkout/skylink/init', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        storeId,
                        clientData,
                        orderData: {
                            total_usd: Number(grandTotalUSD.toFixed(2)),
                            total_bs: Number(grandTotalBs.toFixed(2)),
                            exchange_rate: activeRate,
                            currency_type: currency,
                            shipping_method: rawFulfillment,
                            delivery_info: deliveryInfoFull,
                            fulfillment_type: strictFulfillmentType,
                            table_number: isFoodTech && clientData.deliveryType === "dine_in" ? clientData.tableNumber : null,
                            shipping_cost: Number(deliveryCost.toFixed(2)),
                            subtotal_usd: Number(totalListUSD_base.toFixed(2)),
                            discount_amount: Number((wholesaleDiscountList + cartEngine.listPromoDiscounts + (affiliateDiscountList || 0)).toFixed(2)),
                        },
                        items: items.map(item => {
                            const enrichedVariant = item.bundleName
                                ? (item.variantInfo && item.variantInfo !== 'N/A'
                                    ? `${item.variantInfo} • [Combo: ${item.bundleName}]`
                                    : `[Combo: ${item.bundleName}]`)
                                : item.variantInfo;

                            return {
                                productId: item.productId,
                                name: item.name,
                                quantity: item.quantity,
                                basePrice: item.basePrice,
                                variantInfo: enrichedVariant,
                                variantId: item.variantId,
                                sku: item.sku,
                                foodModifiers: item.foodModifiers,
                                foodNotes: item.foodNotes
                            };
                        })
                    })
                });

                const initData = await initRes.json();
                if (!initRes.ok || !initData.success) {
                    throw new Error(initData.error || 'No se pudo iniciar el proceso con SkylinkPay.');
                }

                // Guardado de respaldo local para asegurar la llegada a /pago-exitoso
                try {
                    localStorage.setItem('pz_last_skylink_order', JSON.stringify({
                        orderId: initData.orderId,
                        orderNumber: initData.orderNumber,
                        customerName: clientData.name,
                        totalUsd: Number(grandTotalUSD.toFixed(2)),
                        totalBs: Number(grandTotalBs.toFixed(2)),
                        token: initData.token,
                        slug: storeConfig?.slug
                    }));
                } catch { }

                // Redirección oficial a la pasarela segura de Skylink
                window.location.href = initData.url;
                return;
            }

            if (isAutomatedGateway) {
                const initRes = await fetch('/api/checkout/pago-flash/init', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        storeId, clientData,
                        orderData: {
                            total_usd: Number(grandTotalUSD.toFixed(2)),
                            total_bs: Number(grandTotalBs.toFixed(2)),
                            exchange_rate: activeRate,
                            currency_type: currency,
                            shipping_method: rawFulfillment,
                            delivery_info: deliveryInfoFull,
                            fulfillment_type: strictFulfillmentType,
                            table_number: isFoodTech && clientData.deliveryType === "dine_in" ? clientData.tableNumber : null,
                        },
                        items: items.map(item => ({ productId: item.productId, name: item.name, quantity: item.quantity, basePrice: item.basePrice }))
                    })
                });
                const initData = await initRes.json();
                if (!initRes.ok || !initData.success) throw new Error(initData.error || 'Fallo al iniciar el pago.');

                setPfTransaction({ pfId: initData.pf_transaction_id, orderId: initData.order_id, orderNumber: initData.order_number || 0 });
                setP2pStep('step1');
                setCheckoutState('idle');
                return;
            }




            else {
                // 🚀 INYECCIÓN PARA EL COMERCIANTE EN BD (Detalle exacto de billetes)
                if (expectedChange > 0 && isVirtualChangeAccepted) {
                    const userEmail = changeEmail || currentUser?.email || 'No provisto';
                    deliveryInfoFull += ` | ⚠️ VUELTO VIRTUAL: $${expectedChange.toFixed(2)} (Entregó: $${tenderedAmount.toFixed(2)} | Correo: ${userEmail})`;
                }
                const { data: insertedOrder, error: orderError } = await supabase
                    .from("orders")
                    .insert({
                        store_id: storeId,
                        customer_id: currentUser ? currentUser.id : null,
                        customer_name: clientData.name,
                        customer_phone: clientData.phone,
                        total_usd: Number(grandTotalUSD.toFixed(2)),
                        total_bs: Number(grandTotalBs.toFixed(2)),
                        exchange_rate: activeRate,
                        currency_type: currency,
                        status: "pending",
                        source: isQuickLinkMode ? 'quick_link' : 'web', // 🚀 Trazabilidad del canal de origen
                        payment_method: finalPaymentMethod,
                        split_payments: uploadedPayments,
                        shipping_method: rawFulfillment,
                        fulfillment_type: strictFulfillmentType, // 🚀 Inyección Saneada
                        table_number: isFoodTech && clientData.deliveryType === "dine_in" ? clientData.tableNumber : null,
                        tip_amount_usd: isFoodTech ? Number(tipAmountUSD.toFixed(2)) : 0,
                        delivery_info: deliveryInfoFull,
                        shipping_cost: Number(deliveryCost.toFixed(2)),
                        discount_amount: Number((wholesaleDiscountList + cartEngine.listPromoDiscounts + (affiliateDiscountList || 0) + couponDiscountList).toFixed(2)),
                        affiliate_code: affiliateCode || null,
                        coupon_code: appliedCoupon && couponDiscountList > 0 ? appliedCoupon.code : null,
                        coupon_discount_usd: Number(couponDiscountList.toFixed(2)),
                        document_type: isStrictTax ? "invoice" : "note",
                        is_tax_applied: applyTax,
                        tax_percentage: applyTax ? taxPercentage : 0,
                        subtotal_usd: Number(totalListUSD_base.toFixed(2)),
                        tax_amount_usd: Number(taxAmountListUSD.toFixed(2)),
                        igtf_base_usd: Number(igtfBaseUSD.toFixed(2)),
                        igtf_amount_usd: Number(igtfAmountUSD.toFixed(2)),
                        promo_discount_usd: Number(cartEngine.listPromoDiscounts.toFixed(2)),
                        wholesale_discount_usd: Number(wholesaleDiscountList.toFixed(2)),
                        affiliate_discount_usd: Number((affiliateDiscountList || 0).toFixed(2)),
                        fx_savings_usd: Number(actualFxSavings.toFixed(2)),
                        customer_dni:
                            isStrictTax || clientData.deliveryType === "courier"
                                ? clientData.identityCard.trim().toUpperCase() || null
                                : null,
                        customer_address: isStrictTax
                            ? clientData.fiscalAddress.trim() || null
                            : null,
                            customer_email:
                            clientData.email?.trim().toLowerCase() ||
                            currentUser?.email ||
                            null,
                        shipping_details: isStrictTax
                            ? {
                                ...structuredShippingDetails,
                                fiscalAddress: clientData.fiscalAddress.trim(),
                            }
                            : structuredShippingDetails,
                    }).select().single();
                if (orderError) throw new Error("Interrupción de red al registrar pedido. Reintenta.");
                order = insertedOrder;
            }

           const orderItemsPayload = items.map((item) => {
                const numericProductId = item.productId && !isNaN(Number(item.productId)) && Number(item.productId) > 0
                    ? Number(item.productId)
                    : null;

                const ratioText = (item.bundleItemRatio && item.bundleItemRatio > 1) ? ` (x${item.bundleItemRatio})` : '';
                const comboTag = `[Combo: ${item.bundleName}${ratioText}]`;

                const enrichedVariantInfo = item.bundleName
                    ? (item.variantInfo && item.variantInfo !== 'N/A'
                        ? `${item.variantInfo} • ${comboTag}`
                        : comboTag)
                    : (item.variantInfo && item.variantInfo !== 'N/A' ? item.variantInfo : null);

                const processed = cartEngine.processedItems?.find((p: any) => p.id === item.id);
                const unitListPrice = Number(processed?.listPrice ?? item.basePrice ?? 0);
                const finalUnitPrice = Number(processed?.finalListPrice ?? item.basePrice ?? 0);
                const itemDiscountUsd = Math.max(0, (unitListPrice - finalUnitPrice) * Number(item.quantity || 1));
                const itemIsExempt = Boolean(item.isTaxExempt);

                return {
                    order_id: order.id,
                    product_id: numericProductId,
                    product_name: item.name,
                    variant_info: enrichedVariantInfo,
                    quantity: item.quantity,
                    price_at_purchase: item.basePrice,
                    variant_id: item.variantId && item.variantId.length === 36 ? item.variantId : null,
                    sku: item.sku || null,
                    modifiers_selected: item.foodModifiers || [],
                    customer_notes: item.foodNotes || null,
                    is_tax_exempt: itemIsExempt,
                    tax_rate: applyTax && !itemIsExempt ? taxPercentage : 0,
                    unit_list_price_usd: Number(unitListPrice.toFixed(2)),
                    final_unit_price_usd: Number(finalUnitPrice.toFixed(2)),
                    discount_usd: Number(itemDiscountUsd.toFixed(2)),
                };
            });

            const { error: itemsError } = await supabase.from("order_items").insert(orderItemsPayload);

            if (itemsError) {
                let fallbackMessage = `*ALERTA DE PEDIDO INCOMPLETO (Fallo de Red)* ⚠️\n------------------------\n*Intento de Pedido:* #${order.order_number}\n*Cliente:* ${clientData.name}\n*Teléfono:* ${clientData.phone}\n\nHola, la página tuvo un corte de red al intentar guardar los productos de mi carrito, pero mi registro de pago se envió por un total de *$${grandTotalUSD.toFixed(2)}*. Por favor verifica en tu panel el pedido #${order.order_number} y confirmemos los productos por aquí.`;
                const fallbackWaLink = `https://wa.me/${phone}?text=${encodeURIComponent(fallbackMessage)}`;
                clearCart();
                setCheckoutState('success');
                setTimeout(() => onSuccess(order.order_number, fallbackWaLink, order.id), 600);
                return;
            }

            await fetch("/api/web-push/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storeId, orderNumber: order.order_number, totalUsd: grandTotalUSD.toFixed(2), customerName: clientData.name }) }).catch(() => { });
const totalUnitsCount = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
            const ticketHeader = isQuickLinkMode
                ? `*COBRO RÁPIDO #${order.order_number}*`
                : isWholesaleOrder
                    ? `📦 *PEDIDO MAYORISTA #${order.order_number}*`
                    : `*PEDIDO #${order.order_number}*`;
            let message = `${ticketHeader}\n------------------------\n`;
            if (isWholesaleOrder) {
                message += `*Canal:* Catálogo Mayorista (${totalUnitsCount} ${totalUnitsCount === 1 ? 'pieza' : 'piezas'})\n`;
            }
            message += `*Cliente:* ${clientData.name}\n`;
            if (isStrictTax && clientData.identityCard) {
                message += `*CI/RIF:* ${clientData.identityCard.trim().toUpperCase()}\n`;
            }
            message += `*Teléfono:* ${clientData.phone}\n`;
            if (isStrictTax && clientData.fiscalAddress) {
                message += `*Dir. Fiscal:* ${clientData.fiscalAddress.trim()}\n`;
            }
            message += `\n*DETALLE DEL PEDIDO:*\n`;
            // 💎 AGRUPACIÓN JERÁRQUICA: Combos consolidados vs Productos Sueltos
            const bundleMap = new Map<string, any[]>();
            const looseItems: any[] = [];

            cartEngine.processedItems.forEach((processedItem: any) => {
                const originalItem = items.find(i => i.id === processedItem.id);
                const bundleInstanceId = originalItem?.bundleInstanceId || processedItem.bundleInstanceId;

                if (bundleInstanceId) {
                    if (!bundleMap.has(bundleInstanceId)) bundleMap.set(bundleInstanceId, []);
                    bundleMap.get(bundleInstanceId)!.push({ item: processedItem, originalItem });
                } else {
                    looseItems.push({ item: processedItem, originalItem });
                }
            });

            // 1. Renderizado de Combos (Árbol Limpio con Cálculo Estricto de Paquetes)
            bundleMap.forEach((bundleEntries) => {
                const first = bundleEntries[0];
                const bundleName = first.originalItem?.bundleName || first.item.bundleName || 'Combo Especial';

                // 💎 CÁLCULO EXACTO: La cantidad de combos pedidos es (unidades_totales / ratio_por_combo)
                const ratio = Number(first.originalItem?.bundleItemRatio || first.item.bundleItemRatio || 1);
                const comboQty = Math.max(1, Math.round(first.item.quantity / ratio));
                const bundleTotalUSD = bundleEntries.reduce((sum, e) => sum + (e.item.finalListPrice * e.item.quantity), 0);

                message += `📦 *${comboQty}x COMBO: ${bundleName}* ($${bundleTotalUSD.toFixed(2)})\n`;

                bundleEntries.forEach((entry, idx) => {
                    const isLast = idx === bundleEntries.length - 1;
                    const branch = isLast ? '   └' : '   ├';
                    const skuText = entry.item.sku ? `[${entry.item.sku.toUpperCase()}] ` : '';
                    const varText = entry.item.variantInfo && entry.item.variantInfo !== 'N/A' && !entry.item.variantInfo.includes('Combo')
                        ? ` (${entry.item.variantInfo})`
                        : '';

                    const totalComponentQty = entry.item.quantity;
                    const itemRatio = entry.originalItem?.bundleItemRatio || entry.item.bundleItemRatio || 1;
                    const qtyBreakdown = itemRatio > 1 ? ` (${itemRatio}x por combo)` : '';

                    message += `${branch} ${totalComponentQty}x ${skuText}${entry.item.name}${varText}${qtyBreakdown}\n`;

                    if (entry.originalItem?.foodModifiers && entry.originalItem.foodModifiers.length > 0) {
                        entry.originalItem.foodModifiers.forEach((mod: any) => {
                            const modPrice = mod.priceAdjustment > 0 ? ` (+$${mod.priceAdjustment.toFixed(2)})` : '';
                            message += `   │  • ${mod.name}${modPrice}\n`;
                        });
                    }
                    if (entry.item.foodNotes) {
                        message += `   │  ⚠️ Nota: ${entry.item.foodNotes}\n`;
                    }
                });
                message += `\n`;
            });

            // 2. Renderizado de Productos Sueltos
            looseItems.forEach(({ item, originalItem }) => {
                const isFoodItem = originalItem && originalItem.foodModifiers && originalItem.foodModifiers.length > 0;
                const priceText = item.finalListPrice < item.listPrice
                    ? `~($${item.listPrice.toFixed(2)})~ *$${item.finalListPrice.toFixed(2)}*`
                    : `($${item.finalListPrice.toFixed(2)})`;
                const skuText = item.sku ? `[${item.sku.toUpperCase()}] ` : '';

                if (isFoodItem) {
                    message += `• ${skuText}*${item.quantity}x ${item.name}* ${priceText}\n`;
                    originalItem?.foodModifiers?.forEach((mod: any) => {
                        const modPrice = mod.priceAdjustment > 0 ? `(+$${mod.priceAdjustment.toFixed(2)})` : '';
                        message += `   └ ${mod.name} ${modPrice}\n`;
                    });
                } else {
                    message += `• ${skuText}${item.quantity}x ${item.name} ${item.variantInfo ? `(${item.variantInfo})` : ''} ${priceText}\n`;
                }

                if (item.foodNotes) {
                    message += `   ⚠️ *Nota:* ${item.foodNotes}\n`;
                }
            });
            message += `\n*RESUMEN FINANCIERO:*\nSubtotal Base: $${cartEngine.totalListNominal.toFixed(2)}\n`;
            if (cartEngine.listPromoDiscounts > 0) message += `Desc. Campaña: -$${cartEngine.listPromoDiscounts.toFixed(2)}\n`;
            if (wholesaleDiscountList > 0) message += `Desc. Mayorista: -$${wholesaleDiscountList.toFixed(2)}\n`;
            if (affiliateDiscountList! > 0) message += `Desc. Código (${affiliateCode}): -$${affiliateDiscountList!.toFixed(2)}\n`;
            if (appliedCoupon && couponDiscountList > 0) message += `Cupón (${appliedCoupon.code}): -$${couponDiscountList.toFixed(2)}\n`;
            if (actualFxSavings > 0) message += `Beneficio Divisa: -$${actualFxSavings.toFixed(2)}\n`;
            if (applyTax && taxAmountListUSD > 0) message += `I.V.A (${taxPercentage}%): +$${taxAmountListUSD.toFixed(2)}\n`;
            if (igtfAmountUSD > 0) message += `IGTF (3% Divisas): +$${igtfAmountUSD.toFixed(2)}\n`;
            if (deliveryCost > 0) message += `Delivery: +$${deliveryCost.toFixed(2)}\n`;
            if (isFoodTech && tipAmountUSD > 0) message += `Propina (${tipPercentage}%): +$${tipAmountUSD.toFixed(2)}\n`;
            if (appliedCreditUSD > 0) message += `Crédito de Tienda: -$${appliedCreditUSD.toFixed(2)}\n`;
            // 🚀 EL CONTRATO LEGAL EN WHATSAPP
            if (expectedChange > 0 && isVirtualChangeAccepted) {
                message += `\n*🧾 ACUERDO DE VUELTO VIRTUAL*\n`;
                message += `Entregado en Billetes: $${tenderedAmount.toFixed(2)}\n`;
                message += `Vuelto Pendiente: $${expectedChange.toFixed(2)}\n`;
                message += `_Este vuelto ha sido transformado en Crédito de Tienda no caducable bajo su consentimiento explícito. Consúltelo en su perfil de Preziso Passport tras la entrega._\n`;
            }
            message += `------------------------\n*TOTAL FINAL APLICADO: $${grandTotalUSD.toFixed(2)}*\n`;
            message += uploadedPayments.length > 1 ? `\n*PAGOS (MIXTO):*\n` : `\n*MÉTODO DE PAGO:*\n`;
            uploadedPayments.forEach((p: any) => {
                const refSuffix = p.reference ? ` (Ref: #${p.reference})` : "";
                message += `✔️ ${p.method}: ${p.currency === "usd" ? "$" + p.amount_usd.toFixed(2) : "Bs " + p.amount_bs.toLocaleString("es-VE", { maximumFractionDigits: 2 })}${refSuffix}\n`;
                if (p.receipt_url) message += `   🔗 Comprobante: ${p.receipt_url}\n`;
            });
            message += `\n*LOGÍSTICA:*\nEnvío: ${deliveryInfoFull}\n`;
            if (clientData.notes) message += `Notas: ${clientData.notes}\n`;

            const waLink = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

            // Sincronización con payment_links si la orden provino de un enlace rápido
            if (isQuickLinkMode && quickLinkId) {
                await supabase
                    .from('payment_links')
                    .update({
                        status: 'paid',
                        paid_amount_usd: Number(grandTotalUSD.toFixed(2)),
                        order_id: order.id
                    })
                    .eq('id', quickLinkId);
            }

            // 🎟️ Canje atómico de cupón de uso único (anti doble gasto)
            if (appliedCoupon && couponDiscountList > 0 && order?.id && !isAutomatedGateway) {
                await redeemStoreCouponAction({
                    storeId,
                    code: appliedCoupon.code,
                    orderId: order.id,
                }).catch((err) => console.error("Error canjeando cupón:", err));
            }

            // Mutación atómica de saldo a favor
            if (appliedCreditUSD > 0 && currentUser && !isAutomatedGateway) {
                const { error: rpcError } = await supabase.rpc('process_store_credit', {
                    p_customer_id: currentUser.id,
                    p_store_id: storeId,
                    p_amount_usd: -appliedCreditUSD,
                    p_description: `Usado en orden #${order.order_number}`,
                    p_order_id: order.id
                });

                if (rpcError) {
                    console.error('Error descontando saldo (RPC):', rpcError);
                }
            }

            sessionStorage.removeItem(`pz_checkout_${storeId}`);

            // Protección: Solo vacía el carrito web si NO es una compra por Quick Link
            if (!isQuickLinkMode) {
                clearCart();
            }

            // Confirmación Sensorial
            setCheckoutState('success');
            if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([20, 50, 20]);

            setTimeout(() => {
                onSuccess(order.order_number, waLink, order.id);
            }, 600);

        } catch (error: any) {
            setCheckoutState('idle');
            feedback.alert('Interrupción de Red', error.message || 'Ocurrió un problema de comunicación al registrar tu pedido. Intenta nuevamente.', 'danger');
        }
    };

    // 🚀 MOTOR VERIFICADOR P2P (PAGO FLASH)
    const handleVerifyP2P = async () => {
        if (!p2pForm.bankCode || !p2pForm.phone || !p2pForm.reference || !p2pForm.document) {
            return feedback.alert('Datos Incompletos', 'Completa todos los campos bancarios para conciliar tu pago móvil.', 'warning');
        }

        setIsVerifying(true);
        try {
            const verifyRes = await fetch('/api/checkout/pago-flash/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    storeId, orderId: pfTransaction.orderId, pfTransactionId: pfTransaction.pfId, amount: Number(grandTotalUSD.toFixed(2)), p2pData: p2pForm
                })
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) throw new Error(verifyData.error || 'No pudimos validar tu pago. Verifica la referencia.');

            if (appliedCoupon && couponDiscountList > 0 && pfTransaction.orderId) {
                await redeemStoreCouponAction({
                    storeId,
                    code: appliedCoupon.code,
                    orderId: pfTransaction.orderId,
                }).catch(() => { });
            }

            if (appliedCreditUSD > 0 && currentUser) {
                const { error: rpcError } = await supabase.rpc('process_store_credit', {
                    p_customer_id: currentUser.id,
                    p_store_id: storeId,
                    p_amount_usd: -appliedCreditUSD,
                    p_description: `Usado en orden #${pfTransaction.orderNumber} (Pago Flash)`,
                    p_order_id: pfTransaction.orderId
                });

                if (rpcError) {
                    console.error('Error descontando saldo en P2P (RPC):', rpcError);
                }
            }
            sessionStorage.removeItem(`pz_checkout_${storeId}`);
            clearCart();
            const waLink = generateWaMessage(pfTransaction.orderNumber, true);
            onSuccess(pfTransaction.orderNumber, waLink, pfTransaction.orderId);

        } catch (error: any) {
            feedback.alert('Validación Rechazada', error.message || 'No pudimos validar tu transferencia. Revisa el número de referencia.', 'danger');
        } finally {
            setIsVerifying(false);
        }
    };

    // 🚀 MOTOR DE AUTO-CHECKOUT
    useEffect(() => {
        if (autoSubmitTrigger) {
            if (isPaidInFull && !missingReceipts) {
                handleCheckout();
            } else {
                feedback.toast.success('Abono validado', 'Completa el saldo pendiente para enviar el pedido.');
            }
            setAutoSubmitTrigger(false);
        }
    }, [autoSubmitTrigger, isPaidInFull, missingReceipts]);


    const stepVariants = {
        hidden: { opacity: 0, x: 20 },
        enter: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -20 },
    };
    return (
        <motion.div
            key="step-2"
            variants={stepVariants}
            initial="hidden"
            animate="enter"
            exit="exit"
            className="checkout-typography-lock flex flex-col h-full w-full overflow-hidden bg-[var(--store-surface)] antialiased"
        >
            <div className="flex-1 overflow-x-hidden overflow-y-auto scroll-smooth relative no-scrollbar px-6 md:px-10 py-8 space-y-12 pb-16">

                {/* 💎 COMPUERTA MAYORISTA INTELIGENTE (Sin cajas ruidosas ni pérdida de margen) */}
                {isWholesaleGateBlocked ? (
                    <div className="p-5 rounded-2xl bg-[var(--store-bg)] border border-[var(--store-text-main)]/25 space-y-3.5">
                        <div className="space-y-1">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--store-surface-text)] block">
                                Mínimo Mayorista Requerido
                            </span>
                            <p className="text-sm font-bold text-[var(--store-text-main)] leading-snug">
                                {wholesaleSummary.requirementType === "min_amount_usd"
                                    ? `Te faltan ${formatUSD(wholesaleSummary.missing)} para completar tu pedido mayorista.`
                                    : `Te faltan ${wholesaleSummary.missing} ${wholesaleSummary.missing === 1 ? "pieza" : "piezas"} para completar tu pedido mayorista.`}
                            </p>
                            <p className="text-xs text-[var(--store-surface-text)] leading-relaxed">
                                {wholesaleSummary.hasWholesaleOnlyItems
                                    ? "Tu bolsa incluye artículos exclusivos al mayor que requieren alcanzar la meta mínima de compra."
                                    : `Progreso actual: ${
                                          wholesaleSummary.requirementType === "min_amount_usd"
                                              ? `${formatUSD(wholesaleSummary.current)} de ${formatUSD(wholesaleSummary.target)}`
                                              : `${wholesaleSummary.current} de ${wholesaleSummary.target} piezas`
                                      }.`}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => (onContinueShopping ? onContinueShopping() : onBack())}
                            className="w-full h-11 rounded-[var(--radius-btn)] bg-[var(--store-primary)] text-[var(--store-primary-text)] text-xs font-bold uppercase tracking-wider hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
                        >
                            Completar mínimo en catálogo
                        </button>
                    </div>
                ) : showWholesaleSoftNudge ? (
                    <div className="p-4 rounded-2xl bg-[var(--store-bg)] border border-[var(--store-border)] space-y-3">
                        <div className="space-y-1">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--store-surface-text)] block">
                                Tarifa Detal Aplicada
                            </span>
                            <p className="text-xs text-[var(--store-text-main)] leading-relaxed">
                                Aún te faltan{" "}
                                <strong className="font-bold">
                                    {wholesaleSummary.requirementType === "min_amount_usd"
                                        ? formatUSD(wholesaleSummary.missing)
                                        : `${wholesaleSummary.missing} ${wholesaleSummary.missing === 1 ? "pieza" : "piezas"}`}
                                </strong>{" "}
                                para activar los precios mayoristas
                                {wholesaleSummary.projectedSavingsListUsd > 0
                                    ? ` (ahorrarías ${formatUSD(wholesaleSummary.projectedSavingsListUsd)})`
                                    : ""}. Puedes completar tu pedido o continuar abajo a precio detal.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => (onContinueShopping ? onContinueShopping() : onBack())}
                            className="w-full h-10 rounded-[var(--radius-btn)] bg-[var(--store-surface)] border border-[var(--store-text-main)]/40 hover:border-[var(--store-text-main)] text-[var(--store-text-main)] text-[11px] font-bold uppercase tracking-wider transition-all active:scale-[0.98] cursor-pointer"
                        >
                            Agregar lo que falta para precio mayorista
                        </button>
                    </div>
                ) : isWholesaleOrder && wholesaleSummary.hasAnyWholesaleUnlocked ? (
                    <div className="flex items-center justify-between gap-3 py-3 px-4 rounded-xl bg-[var(--store-bg)] border border-[var(--store-border)]/80">
                        <div className="flex items-center gap-2 min-w-0">
                            <Check size={14} strokeWidth={2.5} style={{ color: "var(--store-incentive)" }} className="shrink-0" />
                            <span className="text-xs font-semibold text-[var(--store-text-main)] truncate">
                                Tarifa mayorista aplicada
                            </span>
                        </div>
                        {wholesaleDiscountList > 0 && (
                            <span
                                style={{ color: "var(--store-incentive)" }}
                                className="text-xs font-mono font-bold shrink-0 tabular-nums"
                            >
                                -{formatUSD(wholesaleDiscountList)}
                            </span>
                        )}
                    </div>
                ) : null}
                {/* 🚀 DATOS DEL CLIENTE ADAPTADOS A LA CLASIFICACIÓN CONTRIBUTIVA */}
                <div className="space-y-6">
                    <h2 className="text-[10px] font-black text-[var(--store-surface-text)] uppercase tracking-widest border-b border-[var(--store-border)] pb-3">
                        {isStrictTax ? "Datos de Facturación" : "Datos del Cliente"}
                    </h2>

                    {/* 1. Nombre Completo o Razón Social */}
                    <div id="field-name" className="w-full">
                        <input
                            maxLength={80}
                            value={clientData.name}
                            onChange={(e) => {
                                setClientData({
                                    ...clientData,
                                    name: e.target.value.replace(/[<>]/g, ""),
                                });
                                if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                            }}
                            className={`w-full bg-transparent border-0 border-b-2 py-3 text-base font-normal outline-none focus:ring-0 focus:shadow-none transition-colors rounded-none placeholder:text-[var(--store-surface-text)]/70 ${errors.name
                                ? "border-red-500 text-red-600 focus:border-red-500"
                                : "border-[var(--store-text-main)]/30 text-[var(--store-text-main)] focus:border-[var(--store-text-main)]"
                                }`}
                            placeholder={
                                isStrictTax
                                    ? "Nombre completo o Razón Social *"
                                    : "Nombre completo *"
                            }
                        />
                        <AnimatePresence>
                            {errors.name && (
                                <motion.p
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="text-red-500 text-[10px] font-bold mt-1.5 px-1"
                                >
                                    {errors.name}
                                </motion.p>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* 2. Cédula o RIF Superior (Visible ÚNICAMENTE cuando la tienda es Contribuyente Ordinario o Especial) */}
                    {isStrictTax &&
                        (() => {
                            const DNI_OPTIONS = [
                                { code: "V", label: "Venezolano / Natural" },
                                { code: "J", label: "Jurídico (RIF)" },
                                { code: "E", label: "Extranjero" },
                                { code: "G", label: "Gubernamental" },
                                { code: "P", label: "Pasaporte" },
                            ];
                            const rawId = clientData.identityCard || "";
                            const prefixMatch = rawId.match(/^([VJEGP])-/i);
                            const activePrefix = prefixMatch ? prefixMatch[1].toUpperCase() : "V";
                            const activeDigits = rawId
                                .replace(/^[VJEGPvjegp][-]?/i, "")
                                .replace(/[^0-9]/g, "")
                                .slice(0, 10);

                            const updateIdentity = (newPrefix: string, newDigits: string) => {
                                const cleaned = newDigits.replace(/[^0-9]/g, "").slice(0, 10);
                                setClientData({
                                    ...clientData,
                                    identityCard: cleaned ? `${newPrefix}-${cleaned}` : "",
                                });
                                if (errors.identityCard) {
                                    setErrors((prev) => ({ ...prev, identityCard: "" }));
                                }
                            };

                            return (
                                <div
                                    id="field-identityCard"
                                    ref={dniDropdownRef}
                                    className="w-full relative"
                                >

                                    <div
                                        className={`w-full flex items-center border-0 border-b-2 py-3 transition-colors ${errors.identityCard
                                            ? "border-red-500"
                                            : "border-[var(--store-text-main)]/30 focus-within:border-[var(--store-text-main)]"
                                            }`}
                                    >
                                        {/* Desplegador Izquierdo: Letra + Chevron (Sin fondo ni bordes) */}
                                        <button
                                            type="button"
                                            onClick={() => setIsDniDropdownOpen((prev) => !prev)}
                                            className="flex items-center gap-1.5 bg-transparent border-0 p-0 text-base font-bold text-[var(--store-text-main)] outline-none select-none cursor-pointer shrink-0"
                                        >
                                            <span>{activePrefix}</span>
                                            <ChevronDown
                                                size={14}
                                                strokeWidth={2.2}
                                                className={`text-[var(--store-surface-text)] transition-transform duration-200 ${isDniDropdownOpen ? "rotate-180" : ""
                                                    }`}
                                            />
                                        </button>

                                        {/* Línea Vertical Suspendida */}
                                        <span
                                            aria-hidden="true"
                                            className="h-4 w-[1.5px] bg-[var(--store-text-main)]/25 mx-3.5 self-center shrink-0"
                                        />

                                        {/* Input Numérico Derecho */}
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={10}
                                            value={activeDigits}
                                            onChange={(e) =>
                                                updateIdentity(activePrefix, e.target.value)
                                            }
                                            className="flex-1 min-w-0 bg-transparent border-0 p-0 text-base font-normal tabular-nums outline-none focus:ring-0 focus:shadow-none text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70"
                                            placeholder={
                                                isStrictTax
                                                    ? "Cédula o RIF (ej: 12345678) *"
                                                    : "Cédula para envío por agencia *"
                                            }
                                        />
                                    </div>

                                    {/* Popover Desplegable al clicar la letra */}
                                    <AnimatePresence>
                                        {isDniDropdownOpen && (
                                            <motion.div
                                                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                                                transition={{ duration: 0.15 }}
                                                className="absolute left-0 top-full mt-1.5 w-52 bg-[var(--store-surface)] border border-[var(--store-border)] rounded-xl p-1.5 shadow-[0_12px_30px_rgba(0,0,0,0.12)] z-50"
                                            >
                                                {DNI_OPTIONS.map((opt) => {
                                                    const isSelected = activePrefix === opt.code;
                                                    return (
                                                        <button
                                                            key={opt.code}
                                                            type="button"
                                                            onClick={() => {
                                                                updateIdentity(opt.code, activeDigits);
                                                                setIsDniDropdownOpen(false);
                                                            }}
                                                            className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                                                ? "bg-[var(--store-text-main)] text-[var(--store-surface)] font-bold"
                                                                : "text-[var(--store-text-main)] hover:bg-[var(--store-text-main)]/5 font-medium"
                                                                }`}
                                                        >
                                                            <div className="flex items-center gap-2.5">
                                                                <span className="font-mono font-bold w-3.5">
                                                                    {opt.code}
                                                                </span>
                                                                <span className="opacity-85">
                                                                    {opt.label}
                                                                </span>
                                                            </div>
                                                            {isSelected && <Check size={13} />}
                                                        </button>
                                                    );
                                                })}
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    <AnimatePresence>
                                        {errors.identityCard && (
                                            <motion.p
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: "auto" }}
                                                exit={{ opacity: 0, height: 0 }}
                                                className="text-red-500 text-[10px] font-bold mt-1.5 px-1"
                                            >
                                                {errors.identityCard}
                                            </motion.p>
                                        )}
                                    </AnimatePresence>
                                </div>
                            );
                        })()}

                    {/* 3. Teléfono WhatsApp */}
                    <PhoneInput
                        id="field-phone"
                        variant="underline"
                        required={true}
                        value={clientData.phone}
                        onChange={(fullPhone) => {
                            setClientData((prev) => ({ ...prev, phone: fullPhone }));
                            if (errors.phone) setErrors((prev) => ({ ...prev, phone: "" }));
                        }}
                        error={errors.phone}
                    />

                    {/* 4. Dirección Fiscal o de Facturación (Visible solo en Contribuyente Ordinario o Especial) */}
                    {isStrictTax && (
                        <div id="field-fiscalAddress" className="w-full relative pt-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] block mb-1">
                                Dirección Fiscal o de Facturación *
                            </label>
                            <input
                                maxLength={140}
                                value={clientData.fiscalAddress}
                                onChange={(e) => {
                                    setClientData({
                                        ...clientData,
                                        fiscalAddress: e.target.value.replace(/[<>]/g, ""),
                                    });
                                    if (errors.fiscalAddress) {
                                        setErrors((prev) => ({ ...prev, fiscalAddress: "" }));
                                    }
                                }}
                                className={`w-full bg-transparent border-0 border-b-2 py-2.5 text-sm sm:text-base font-normal outline-none focus:ring-0 transition-colors rounded-none placeholder:text-[var(--store-surface-text)]/65 ${errors.fiscalAddress
                                    ? "border-red-500 text-red-600 focus:border-red-500"
                                    : "border-[var(--store-text-main)]/30 text-[var(--store-text-main)] focus:border-[var(--store-text-main)]"
                                    }`}
                                placeholder="Ej: Av. Bolívar, Edif. Centro, Valencia"
                            />
                            <AnimatePresence>
                                {errors.fiscalAddress && (
                                    <motion.p
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className="text-red-500 text-[10px] font-bold mt-1.5 px-1"
                                    >
                                        {errors.fiscalAddress}
                                    </motion.p>
                                )}
                            </AnimatePresence>
                        </div>
                    )}

                   {/* Correo electrónico para recepción automática de Factura Digital */}
                    {isDigitalInvoicingActive && (
                        <div id="field-email" className="w-full relative pt-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] block mb-1">
                                Correo Electrónico (Para recibir tu Factura Digital)
                            </label>
                            <input
                                type="email"
                                maxLength={80}
                                value={clientData.email || ""}
                                onChange={(e) =>
                                    setClientData({
                                        ...clientData,
                                        email: e.target.value.replace(/\s+/g, "").toLowerCase(),
                                    })
                                }
                                className="w-full bg-transparent border-0 border-b-2 border-[var(--store-text-main)]/30 focus:border-[var(--store-text-main)] py-2.5 text-sm sm:text-base font-normal outline-none focus:ring-0 transition-colors rounded-none text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/65"
                                placeholder="tu-correo@ejemplo.com (Opcional)"
                            />
                        </div>
                    )}

                    {/* Aviso Informativo SENIAT / Sello de Confianza Facturación Digital */}
                    {(isStrictTax || isDigitalInvoicingActive) && (
                        <div className="flex items-start gap-3 p-4 bg-[var(--store-bg)] rounded-xl border border-[var(--store-border)]">
                            <div className="mt-0.5 w-4 h-4 rounded-full border-2 border-[var(--store-primary)] flex items-center justify-center shrink-0">
                                <div className="w-2 h-2 rounded-full bg-[var(--store-primary)]" />
                            </div>
                            <div>
                                <p className="text-xs font-black text-[var(--store-text-main)] uppercase tracking-widest leading-none mb-1">
                                    {isDigitalInvoicingActive
                                        ? "Facturación Digital Homologada SENIAT"
                                        : "Impuesto de Ley Aplicado"}
                                </p>
                                <p className="text-[10px] font-medium text-[var(--store-surface-text)] leading-relaxed">
                                    {isDigitalInvoicingActive
                                        ? `Esta tienda emite facturas fiscales digitales con número de control y QR verificable${isStrictTax ? ` (incluye ${taxPercentage}% de I.V.A.)` : ""}.`
                                        : `Por normativa del SENIAT, esta orden incluye el cálculo del ${taxPercentage}% de I.V.A. y se emitirá con tus datos de facturación.`}
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                {/* 🚀 LOGÍSTICA DE ENVÍO (Estructural & Condicional) */}
                {needsShipping ? (
                    <div className="space-y-6">
                        <h2 className="text-[10px] font-black text-[var(--store-surface-text)] uppercase tracking-widest border-b border-[var(--store-border)] pb-3">
                            {isFoodTech ? 'Modalidad de Pedido' : 'Entrega'}
                        </h2>

                        <div className="grid grid-cols-1 gap-3" id="field-deliveryType">
                            {isFoodTech ? (
                                // 🚀 OPCIONES DE RESTAURANTE SUJETAS A LA CONFIGURACIÓN REAL DEL COMERCIO
                                <>
                                    {/* 1. Comer en el Local (Solo si está activo en el admin) */}
                                    {shipping.methods?.dine_in !== false && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "dine_in", addressDetail: "" });
                                                setSelectedDeliveryZone("");
                                                setErrors(prev => ({ ...prev, deliveryZone: "", addressDetail: "" }));
                                            }}
                                            className={`relative cursor-pointer p-4 md:p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "dine_in"
                                                ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]"
                                                : "border-2 border-[var(--store-text-main)]/30  bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"
                                                }`}
                                        >
                                            <Store size={20} className={clientData.deliveryType === "dine_in" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Comer en el Local</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Consumo en salón o barra.</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* 2. Para Llevar (Solo si está activo en el admin) */}
                                    {shipping.methods?.pickup !== false && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "pickup", addressDetail: "" });
                                                setSelectedDeliveryZone("");
                                                setErrors(prev => ({ ...prev, deliveryZone: "", addressDetail: "" }));
                                            }}
                                            className={`relative cursor-pointer p-4 md:p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "pickup"
                                                ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]"
                                                : "border-2 border-[var(--store-text-main)]/30  bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"
                                                }`}
                                        >
                                            <Package size={20} className={clientData.deliveryType === "pickup" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Para Llevar (Pick-up)</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Retiro en mostrador.</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* 3. Delivery Local (Solo si está activo) */}
                                    {shipping.methods?.delivery && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "local_delivery", addressDetail: "" });
                                                setErrors(prev => ({ ...prev, pickup: "" }));
                                            }}
                                            className={`relative cursor-pointer p-4 md:p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "local_delivery"
                                                ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]"
                                                : "border-2 border-[var(--store-text-main)]/30  bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"
                                                }`}
                                        >
                                            <Truck size={20} className={clientData.deliveryType === "local_delivery" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Delivery Local</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Envío directo a tu dirección.</p>
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                // OPCIONES ORIGINALES DE RETAIL (TIENDA FISICA, DELIVERY, AGENCIAS)
                                <>
                                    {shipping.methods?.pickup && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "pickup", addressDetail: "" });
                                                setSelectedDeliveryZone("");
                                                setErrors(prev => ({
                                                    ...prev,
                                                    pickup: "",
                                                    courier: "",
                                                    deliveryZone: "",
                                                    addressDetail: "",
                                                    city: "",
                                                    state: ""
                                                }));
                                            }}
                                            className={`relative cursor-pointer p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "pickup"
                                                ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]"
                                                : "border-2 border-[var(--store-text-main)]/30  bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"
                                                }`}
                                        >
                                            <Store size={20} className={clientData.deliveryType === "pickup" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Retiro Personal</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Busca tu pedido gratis en tienda.</p>
                                            </div>
                                        </div>
                                    )}

                                    {shipping.methods?.delivery && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "local_delivery", addressDetail: "" });
                                                setErrors(prev => ({ ...prev, pickup: "", courier: "", deliveryZone: "", addressDetail: "", city: "", state: "" }));
                                            }}
                                            className={`relative cursor-pointer p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "local_delivery" ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]" : "border-2 border-2 border-[var(--store-text-main)]/30 bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"}`}
                                        >
                                            <Truck size={20} className={clientData.deliveryType === "local_delivery" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Delivery Local</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Entregas a domicilio.</p>
                                            </div>
                                        </div>
                                    )}

                                    {(shipping.methods?.mrw || shipping.methods?.zoom || shipping.methods?.tealca) && (
                                        <div
                                            onClick={() => {
                                                setClientData({ ...clientData, deliveryType: "courier", addressDetail: "" });
                                                setSelectedDeliveryZone("");
                                                setErrors(prev => ({ ...prev, pickup: "", courier: "", deliveryZone: "", addressDetail: "", city: "", state: "" }));
                                            }}
                                            className={`relative cursor-pointer p-5 rounded-xl transition-all flex items-start gap-4 ${clientData.deliveryType === "courier" ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04]" : "border-2 border-[var(--store-text-main)]/30 bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"}`}
                                        >
                                            <Package size={20} className={clientData.deliveryType === "courier" ? "text-[var(--store-text-main)]" : "text-[var(--store-surface-text)]"} />
                                            <div>
                                                <p className="font-bold text-sm text-[var(--store-text-main)]">Envío Nacional</p>
                                                <p className="text-xs mt-0.5 text-[var(--store-surface-text)]">Envíos por agencia.</p>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* 🚀 CONFIRMACIÓN LIMPIA PARA CONSUMO EN SALÓN (CERO INPUTS MOLESTOS) */}
                        {isFoodTech && clientData.deliveryType === "dine_in" && (
                            <div className="p-3.5 bg-[var(--store-bg)] rounded-xl border border-[var(--store-border)]/50 text-[11px] font-medium text-[var(--store-surface-text)] animate-in fade-in">
                                🍽️ Tu orden será preparada para servir en el local.
                            </div>
                        )}


                        {/* Sub-opciones de Retiro (Tarjetas estructuradas con indicador óptico) */}
                        {clientData.deliveryType === "pickup" && (
                            <div id="field-pickup" className="space-y-3 animate-in fade-in slide-in-from-top-2 pt-4">
                                <div>
                                    <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1 ${errors.pickup ? 'text-red-500' : 'text-[var(--store-surface-text)]'}`}>
                                        ¿Dónde lo buscas? *
                                    </label>
                                    <AnimatePresence>
                                        {errors.pickup && (
                                            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mb-4 px-1">
                                                {errors.pickup}
                                            </motion.p>
                                        )}
                                    </AnimatePresence>
                                </div>

                                <div className={`grid gap-3 transition-colors ${errors.pickup ? 'p-1 rounded-xl bg-red-50/10 border-2 border-red-500/60' : ''}`}>
                                    {shipping.main_address && (() => {
                                        const isSelected = clientData.addressDetail === shipping.main_address;
                                        return (
                                            <div
                                                onClick={() => {
                                                    setClientData({
                                                        ...clientData,
                                                        addressDetail: shipping.main_address,
                                                    });
                                                    if (errors.pickup) setErrors(prev => ({ ...prev, pickup: "" }));
                                                }}
                                                className={`group flex items-start gap-3.5 p-4 rounded-xl cursor-pointer transition-all duration-150 shadow-none ${isSelected
                                                    ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04] scale-[1.01]"
                                                    : "border-2 border-[var(--store-text-main)]/30  bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/60"
                                                    }`}
                                            >
                                                {/* Indicador Óptico Custom (Cero Radios Nativos Deformes) */}
                                                <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-150 ${isSelected
                                                    ? "border-[var(--store-text-main)] bg-[var(--store-text-main)]"
                                                    : "border-[var(--store-text-main)]/30 bg-[var(--store-surface)] group-hover:border-[var(--store-text-main)]/60"
                                                    }`}>
                                                    {isSelected && <div className="w-2 h-2 rounded-full bg-[var(--store-surface)]" />}
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-sm text-[var(--store-text-main)] leading-tight">
                                                        Tienda Física
                                                    </p>
                                                    <p className="text-xs font-medium text-[var(--store-surface-text)] mt-1 leading-relaxed">
                                                        {shipping.main_address}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {shipping.pickup_locations?.map((loc: string, idx: number) => {
                                        const isSelected = clientData.addressDetail === loc;
                                        return (
                                            <div
                                                key={idx}
                                                onClick={() => {
                                                    setClientData({ ...clientData, addressDetail: loc });
                                                    if (errors.pickup) setErrors(prev => ({ ...prev, pickup: "" }));
                                                }}
                                                className={`group flex items-start gap-3.5 p-4 rounded-xl cursor-pointer transition-all duration-150 shadow-none ${isSelected
                                                    ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04] scale-[1.01]"
                                                    : "border-2 border-[var(--store-border)] bg-[var(--store-surface)] hover:border-[var(--store-text-main)]/50 hover:bg-[var(--store-text-main)]/[0.02]"
                                                    }`}
                                            >
                                                <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-150 ${isSelected
                                                    ? "border-[var(--store-text-main)] bg-[var(--store-text-main)]"
                                                    : "border-[var(--store-border)] bg-[var(--store-surface)] group-hover:border-[var(--store-text-main)]/60"
                                                    }`}>
                                                    {isSelected && <div className="w-2 h-2 rounded-full bg-[var(--store-surface)]" />}
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-sm text-[var(--store-text-main)] leading-tight">
                                                        Punto de Entrega
                                                    </p>
                                                    <p className="text-xs font-medium text-[var(--store-surface-text)] mt-1 leading-relaxed">
                                                        {loc}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {clientData.deliveryType === "local_delivery" && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 pt-4">

                                {/* 🚀 BIFURCACIÓN DUAL-ENGINE: RADAR VS LISTA MANUAL */}
                                {deliveryConfig.mode === 'radar' && deliveryConfig.store_location ? (
                                    <div id="field-deliveryMap">
                                        <label className={`text-[10px] font-bold uppercase tracking-widest block mb-2 ${errors.deliveryMap ? 'text-red-500' : 'text-[var(--store-surface-text)]'}`}>
                                            Ubicación de Entrega en el Mapa *
                                        </label>
                                        <AnimatePresence>
                                            {errors.deliveryMap && (
                                                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mb-3 px-1">
                                                    {errors.deliveryMap}
                                                </motion.p>
                                            )}
                                        </AnimatePresence>

                                        {/* Filtro FinOps: Solo se descarga el mapa tras ingresar Nombre y Teléfono */}
                                        {clientData.name.trim().length >= 3 && clientData.phone.trim().length >= 7 ? (
                                            <DeliveryMapPicker
                                                config={deliveryConfig}
                                                currencySymbol={currencySymbol}
                                            />
                                        ) : (
                                            <div className="p-4 rounded-2xl border-2 border-dashed border-[var(--store-border)] bg-[var(--store-surface)]/50 text-center space-y-1.5 animate-in fade-in">
                                                <p className="text-xs font-bold text-[var(--store-text-main)]">
                                                    📍 Mapa en Espera
                                                </p>
                                                <p className="text-[11px] text-[var(--store-surface-text)] font-medium max-w-xs mx-auto">
                                                    Ingresa tu <strong>Nombre</strong> y <strong>Teléfono</strong> arriba para activar la ubicación en el mapa.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    /* MODO CLÁSICO MANUAL: SELECTOR DE SECTORES RETROCOMPATIBLE */
                                    <div id="field-deliveryZone" className="space-y-3">
                                        <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1 ${errors.deliveryZone ? 'text-red-500' : 'text-[var(--store-surface-text)]'}`}>
                                            Selecciona tu zona de entrega *
                                        </label>
                                        <AnimatePresence>
                                            {errors.deliveryZone && (
                                                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mb-2 px-1">
                                                    {errors.deliveryZone}
                                                </motion.p>
                                            )}
                                        </AnimatePresence>

                                        <div className="grid grid-cols-1 gap-2.5">
                                            {(storeConfig?.shipping_config?.delivery_zones || []).map((zone: any) => {
                                                const isSelected = selectedDeliveryZone === zone.id;
                                                return (
                                                    <button
                                                        key={zone.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedDeliveryZone(zone.id);
                                                            if (errors.deliveryZone) setErrors(prev => ({ ...prev, deliveryZone: "" }));
                                                        }}
                                                        className={`flex justify-between items-center px-4 py-3.5 rounded-xl transition-all duration-150 font-bold ${isSelected
                                                            ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04] text-[var(--store-text-main)]"
                                                            : "border-2 border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-surface-text)] hover:border-[var(--store-text-main)]/60 hover:text-[var(--store-text-main)]"
                                                            }`}
                                                    >
                                                        <span className="text-xs sm:text-sm">{zone.name}</span>
                                                        <span className="font-black text-xs sm:text-sm text-[var(--store-text-main)]">
                                                            +{currencySymbol}{Number(zone.cost || zone.price_usd || 0).toFixed(2)}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                {/* Formulario de Detalle y Punto de Referencia */}
                                <div className="grid grid-cols-1 gap-6 pt-2">
                                    <div id="field-addressDetail" className="w-full relative">
                                        <input
                                            maxLength={150}
                                            value={clientData.addressDetail}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setClientData({ ...clientData, addressDetail: val });
                                                setAddressLine(val);
                                                if (errors.addressDetail) setErrors(prev => ({ ...prev, addressDetail: "" }));
                                            }}
                                            className={`w-full bg-transparent border-b-2 border-b py-3 text-base font-normal outline-none focus:ring-0 transition-colors rounded-none placeholder:text-[var(--store-surface-text)]/70 ${errors.addressDetail ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-[var(--store-text-main)]/30 text-[var(--store-text-main)] focus:border-[var(--store-primary)]'}`}
                                            placeholder="Avenida, Calle, Edificio / Casa, Piso o Nro *"
                                        />
                                        <AnimatePresence>
                                            {errors.addressDetail && (
                                                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mt-1.5 px-1">
                                                    {errors.addressDetail}
                                                </motion.p>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    <div id="field-reference" className="w-full relative">
                                        <input
                                            maxLength={150}
                                            value={clientData.reference}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setClientData({ ...clientData, reference: val });
                                                setReferencePoint(val);
                                                if (errors.reference) setErrors(prev => ({ ...prev, reference: "" }));
                                            }}
                                            className={`w-full bg-transparent  border-b-2 border-b py-3 text-base font-normal outline-none focus:ring-0 transition-colors rounded-none placeholder:text-[var(--store-surface-text)]/70 ${errors.reference ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-[var(--store-text-main)]/30 text-[var(--store-text-main)] focus:border-[var(--store-primary)]'}`}
                                            placeholder="Punto de referencia (ej: portón negro frente a la panadería) *"
                                        />
                                        <AnimatePresence>
                                            {errors.reference && (
                                                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mt-1.5 px-1">
                                                    {errors.reference}
                                                </motion.p>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            </div>
                        )}

                        {clientData.deliveryType === "courier" && (
                            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 pt-4">
                                <div id="field-courier">
                                    <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1 ${errors.courier ? 'text-red-500' : 'text-[var(--store-surface-text)]'}`}>
                                        Agencia de Envío *
                                    </label>
                                    <AnimatePresence>
                                        {errors.courier && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mb-4 px-1">{errors.courier}</motion.p>}
                                    </AnimatePresence>

                                    <div className="grid grid-cols-3 gap-3">
                                        {activeCouriers.map((c) => {
                                            const LogoComponent = CourierLogos[c];
                                            const isSelected = clientData.courier === c;

                                            return (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => {
                                                        setClientData({ ...clientData, courier: c });
                                                        if (errors.courier) setErrors(prev => ({ ...prev, courier: "" }));
                                                    }}
                                                    className={`flex flex-col items-center justify-center gap-3 py-4 rounded-xl transition-all duration-150 shadow-none group active:scale-[0.98] ${isSelected
                                                        ? "border-2 border-[var(--store-text-main)] bg-[var(--store-text-main)]/[0.04] text-[var(--store-text-main)] scale-[1.02]"
                                                        : "border-2 border-[var(--store-text-main)]/30 bg-[var(--store-surface)] text-[var(--store-surface-text)] hover:border-[var(--store-text-main)]/60 hover:text-[var(--store-text-main)]"
                                                        } ${errors.courier && !isSelected ? '!border-red-500/80 bg-red-50/10' : ''}`}
                                                >
                                                    {LogoComponent && (
                                                        <div className="h-6 w-full flex items-center justify-center px-4">
                                                            <LogoComponent className="h-full w-auto max-w-full" />
                                                        </div>
                                                    )}
                                                    <span className="text-[10px] font-black uppercase tracking-widest">
                                                        {c}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {clientData.courier && (
                                    <div className="space-y-6 animate-in fade-in pt-2">
                                        {/* [ZOOM WIP]
                                        {clientData.courier === "Zoom" ? (
                                            <ZoomShippingSelector
                                                mode="checkout"
                                                storeId={storeId}
                                                cartItems={items}
                                                declaredValueUsd={trueSubtotalNeto}
                                                initialState={clientData.state}
                                                initialCity={clientData.city}
                                                initialAddressDetail={clientData.addressDetail}
                                                initialReference={clientData.reference}
                                                initialZoomMeta={zoomDestinationMeta}
                                                errors={errors}
                                                onChange={(payload) => {
                                                    setClientData((prev) => ({
                                                        ...prev,
                                                        state: payload.state,
                                                        city: payload.city,
                                                        addressDetail: payload.addressDetail,
                                                        reference: payload.reference,
                                                    }));
                                                    setZoomShippingCostUsd(payload.shippingCostUsd);
                                                    setZoomDestinationMeta(payload.zoomMeta);
                                                    setErrors((prev) => ({
                                                        ...prev,
                                                        state: payload.state ? "" : prev.state,
                                                        city: payload.city ? "" : prev.city,
                                                        addressDetail: payload.addressDetail ? "" : prev.addressDetail,
                                                    }));
                                                }}
                                            />
                                        ) : (
                                        */}
                                        <>
                                            <div className="grid grid-cols-2 gap-6">
                                                <div id="field-state" className="w-full relative">
                                                    <input
                                                        maxLength={40}
                                                        value={clientData.state}
                                                        onChange={(e) => {
                                                            setClientData({ ...clientData, state: e.target.value.replace(/[<>]/g, "") });
                                                            if (errors.state) setErrors(prev => ({ ...prev, state: "" }));
                                                        }}
                                                        className={`w-full bg-transparent border-0 border-b py-3 text-base font-normal outline-none focus:ring-0 transition-colors rounded-none border-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70 ${errors.state ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-[var(--store-text-main)] text-[var(--store-text-main)] focus:border-[var(--store-primary)]'}`}
                                                        placeholder="Estado *"
                                                    />
                                                    <AnimatePresence>
                                                        {errors.state && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mt-1.5 px-1">{errors.state}</motion.p>}
                                                    </AnimatePresence>
                                                </div>

                                                <div id="field-city" className="w-full relative">
                                                    <input
                                                        maxLength={40}
                                                        value={clientData.city}
                                                        onChange={(e) => {
                                                            setClientData({ ...clientData, city: e.target.value.replace(/[<>]/g, "") });
                                                            if (errors.city) setErrors(prev => ({ ...prev, city: "" }));
                                                        }}
                                                        className={`w-full bg-transparent border-0 border-b py-3 text-base font-normal outline-none focus:ring-0 transition-colors rounded-none border-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70 ${errors.city ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-[var(--store-text-main)] text-[var(--store-text-main)] focus:border-[var(--store-primary)]'}`}
                                                        placeholder="Ciudad *"
                                                    />
                                                    <AnimatePresence>
                                                        {errors.city && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mt-1.5 px-1">{errors.city}</motion.p>}
                                                    </AnimatePresence>
                                                </div>
                                            </div>

                                            <div id="field-addressDetail" className="w-full relative">
                                                <input
                                                    maxLength={150}
                                                    value={clientData.addressDetail}
                                                    onChange={(e) => {
                                                        setClientData({ ...clientData, addressDetail: e.target.value.replace(/[<>]/g, "") });
                                                        if (errors.addressDetail) setErrors(prev => ({ ...prev, addressDetail: "" }));
                                                    }}
                                                    className={`w-full bg-transparent border-0 border-b py-3 text-base font-normal outline-none focus:ring-0 transition-colors rounded-none border-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70 ${errors.addressDetail ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-[var(--store-text-main)] text-[var(--store-text-main)] focus:border-[var(--store-primary)]'}`}
                                                    placeholder="Dirección exacta o agencia destino *"
                                                />
                                                <AnimatePresence>
                                                    {errors.addressDetail && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mt-1.5 px-1">{errors.addressDetail}</motion.p>}
                                                </AnimatePresence>
                                            </div>
                                        </>
                                        {/* [ZOOM WIP] )} */}


                                        {/* 🚀 Cédula justo debajo de Dirección exacta (Solo en tiendas Informales, ya que las Fiscales la piden arriba) */}
                                        {!isStrictTax &&
                                            (() => {
                                                const DNI_OPTIONS = [
                                                    { code: "V", label: "Venezolano / Natural" },
                                                    { code: "J", label: "Jurídico (RIF)" },
                                                    { code: "E", label: "Extranjero" },
                                                    { code: "G", label: "Gubernamental" },
                                                    { code: "P", label: "Pasaporte" },
                                                ];
                                                const rawId = clientData.identityCard || "";
                                                const prefixMatch = rawId.match(/^([VJEGP])-/i);
                                                const activePrefix = prefixMatch
                                                    ? prefixMatch[1].toUpperCase()
                                                    : "V";
                                                const activeDigits = rawId
                                                    .replace(/^[VJEGPvjegp][-]?/i, "")
                                                    .replace(/[^0-9]/g, "")
                                                    .slice(0, 10);

                                                const updateIdentity = (
                                                    newPrefix: string,
                                                    newDigits: string
                                                ) => {
                                                    const cleaned = newDigits
                                                        .replace(/[^0-9]/g, "")
                                                        .slice(0, 10);
                                                    setClientData({
                                                        ...clientData,
                                                        identityCard: cleaned
                                                            ? `${newPrefix}-${cleaned}`
                                                            : "",
                                                    });
                                                    if (errors.identityCard) {
                                                        setErrors((prev) => ({
                                                            ...prev,
                                                            identityCard: "",
                                                        }));
                                                    }
                                                };

                                                return (
                                                    <div
                                                        id="field-identityCard"
                                                        ref={dniDropdownRef}
                                                        className="w-full relative"
                                                    >
                                                        <div
                                                            className={`w-full flex items-center border-0 border-b py-3 transition-colors ${errors.identityCard
                                                                ? "border-red-500"
                                                                : "border-[var(--store-text-main)] focus-within:border-[var(--store-primary)]"
                                                                }`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setIsDniDropdownOpen(
                                                                        (prev) => !prev
                                                                    )
                                                                }
                                                                className="flex items-center gap-1.5 bg-transparent border-0 p-0 text-base font-bold text-[var(--store-text-main)] outline-none select-none cursor-pointer shrink-0"
                                                            >
                                                                <span>{activePrefix}</span>
                                                                <ChevronDown
                                                                    size={14}
                                                                    strokeWidth={2.2}
                                                                    className={`text-[var(--store-surface-text)] transition-transform duration-200 ${isDniDropdownOpen
                                                                        ? "rotate-180"
                                                                        : ""
                                                                        }`}
                                                                />
                                                            </button>

                                                            <span
                                                                aria-hidden="true"
                                                                className="h-4 w-[1.5px] bg-[var(--store-text-main)]/25 mx-3.5 self-center shrink-0"
                                                            />

                                                            <input
                                                                type="text"
                                                                inputMode="numeric"
                                                                maxLength={10}
                                                                value={activeDigits}
                                                                onChange={(e) =>
                                                                    updateIdentity(
                                                                        activePrefix,
                                                                        e.target.value
                                                                    )
                                                                }
                                                                className="flex-1 min-w-0 bg-transparent border-0 p-0 text-base font-normal tabular-nums outline-none focus:ring-0 focus:shadow-none text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70"
                                                                placeholder="Cédula de Identidad (Para envío) *"
                                                            />
                                                        </div>

                                                        <AnimatePresence>
                                                            {isDniDropdownOpen && (
                                                                <motion.div
                                                                    initial={{
                                                                        opacity: 0,
                                                                        y: 6,
                                                                        scale: 0.98,
                                                                    }}
                                                                    animate={{
                                                                        opacity: 1,
                                                                        y: 0,
                                                                        scale: 1,
                                                                    }}
                                                                    exit={{
                                                                        opacity: 0,
                                                                        y: 6,
                                                                        scale: 0.98,
                                                                    }}
                                                                    transition={{ duration: 0.15 }}
                                                                    className="absolute left-0 top-full mt-1.5 w-52 bg-[var(--store-surface)] border border-[var(--store-border)] rounded-xl p-1.5 shadow-[0_12px_30px_rgba(0,0,0,0.12)] z-50"
                                                                >
                                                                    {DNI_OPTIONS.map((opt) => {
                                                                        const isSelected =
                                                                            activePrefix ===
                                                                            opt.code;
                                                                        return (
                                                                            <button
                                                                                key={opt.code}
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    updateIdentity(
                                                                                        opt.code,
                                                                                        activeDigits
                                                                                    );
                                                                                    setIsDniDropdownOpen(
                                                                                        false
                                                                                    );
                                                                                }}
                                                                                className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                                                                    ? "bg-[var(--store-text-main)] text-[var(--store-surface)] font-bold"
                                                                                    : "text-[var(--store-text-main)] hover:bg-[var(--store-text-main)]/5 font-medium"
                                                                                    }`}
                                                                            >
                                                                                <div className="flex items-center gap-2.5">
                                                                                    <span className="font-mono font-bold w-3.5">
                                                                                        {opt.code}
                                                                                    </span>
                                                                                    <span className="opacity-85">
                                                                                        {opt.label}
                                                                                    </span>
                                                                                </div>
                                                                                {isSelected && (
                                                                                    <Check
                                                                                        size={13}
                                                                                    />
                                                                                )}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </motion.div>
                                                            )}
                                                        </AnimatePresence>

                                                        <AnimatePresence>
                                                            {errors.identityCard && (
                                                                <motion.p
                                                                    initial={{
                                                                        opacity: 0,
                                                                        height: 0,
                                                                    }}
                                                                    animate={{
                                                                        opacity: 1,
                                                                        height: "auto",
                                                                    }}
                                                                    exit={{
                                                                        opacity: 0,
                                                                        height: 0,
                                                                    }}
                                                                    className="text-red-500 text-[10px] font-bold mt-1.5 px-1"
                                                                >
                                                                    {errors.identityCard}
                                                                </motion.p>
                                                            )}
                                                        </AnimatePresence>
                                                    </div>
                                                );
                                            })()}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="mt-6 p-5 bg-[var(--store-bg)] border border-[var(--store-border)] rounded-xl flex items-start gap-4">
                        <div className="p-3 bg-[var(--store-surface)] rounded-full shrink-0 border border-[var(--store-border)]/50">
                            {/* 🚀 Usamos Sparkles (Magia/Servicio) en lugar de Coffee */}
                            <Sparkle size={20} className="text-[var(--store-primary)]" strokeWidth={2} />
                        </div>
                        <div className="flex flex-col">
                            {/* 🚀 Leemos de la BD. Si el tenant no lo ha personalizado, usamos el fallback neutral */}
                            <h3 className="font-black text-sm text-[var(--store-text-main)]">
                                {storeConfig?.shipping_config?.service_title || "Servicio / Experiencia"}
                            </h3>
                            <p className="text-[11px] text-[var(--store-surface-text)] font-medium mt-1 leading-relaxed">
                                {storeConfig?.shipping_config?.service_desc || "Los artículos de tu carrito corresponden a servicios, eventos o productos intangibles. No requieren logística de envío."}
                            </p>
                        </div>
                    </div>
                )}

                {/* MODULO DE PROPINAS (SOLO RESTAURANTES) */}
                {isFoodTech && (
                    <div className="space-y-3 pt-2">
                        <div className="flex justify-between items-baseline border-b border-[var(--store-border)] pb-2">
                            <h2 className="text-[10px] font-black text-[var(--store-surface-text)] uppercase tracking-widest">
                                Propina para el Servicio (Opcional)
                            </h2>
                            {tipAmountUSD > 0 && (
                                <span className="text-xs font-mono font-bold text-[var(--store-text-main)]">
                                    +${tipAmountUSD.toFixed(2)} USD
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                            {[0, 5, 10, 15].map((pct) => (
                                <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setTipPercentage(pct)}
                                    className={`py-2.5 rounded-xl font-bold text-xs transition-all border-2 active:scale-95 ${tipPercentage === pct
                                        ? "border-[var(--store-text-main)] bg-[var(--store-text-main)] text-[var(--store-surface)]"
                                        : "border-[var(--store-text-main)]/30  bg-[var(--store-surface)] text-[var(--store-text-main)] hover:border-[var(--store-text-main)]/60"
                                        }`}
                                >
                                    {pct === 0 ? "0%" : `${pct}%`}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* 🚀 PAGOS (Modo Único / Mixto) - BRUTALIST UI */}
                <div className="space-y-6">
                    <h2 className="text-[10px] font-black text-[var(--store-surface-text)] uppercase tracking-widest pb-3">
                        Pagos
                    </h2>

                    {isFullyCoveredByCredit ? (
                        // 🚀 BLOQUE EXCLUSIVO: 100% CUBIERTO POR CRÉDITO (Clean Look, Sombras Ultradiufuminadas)
                        <div className="bg-emerald-50/40 p-6 rounded-3xl border border-emerald-100/50 flex flex-col gap-4 animate-in fade-in shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
                            <div className="flex items-start gap-4">
                                <div className="p-2.5 bg-black text-white rounded-full shrink-0 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                                    <Check size={18} strokeWidth={3} className="text-white" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest mb-1">Compra 100% Cubierta</h3>
                                    <p className="text-xs text-emerald-800 font-medium leading-relaxed">
                                        Tu Crédito de Tienda cubre la totalidad de la orden (${grandTotalUSD_before_credit.toFixed(2)} USD). No necesitas seleccionar ningún otro método de pago ni realizar transferencias.
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        // 🚀 FLUJO DE PAGO NORMAL (Si aún queda saldo pendiente)
                        <>
                            {/* 🚀 BIFURCADOR (Tabs Tipográficas Limpias) */}
                            {allowSplitPayments && (
                                <div className="flex gap-6 border-b border-[var(--store-border)] w-full mb-8">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPaymentMode("single");
                                            setSplitPayments([]);
                                            setActivePaymentInput(null);
                                            if (errors.payment) setErrors(prev => ({ ...prev, payment: "" }));
                                        }}
                                        className={`pb-3 text-xs font-black uppercase tracking-widest transition-all ${paymentMode === "single" ? "border-b-2 border-[var(--store-primary)] text-[var(--store-text-main)]" : "text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] border-b-2 border-transparent"}`}
                                    >
                                        Pago Único
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPaymentMode("split");
                                            setSplitPayments([]);
                                            setActivePaymentInput(null);
                                            if (errors.payment) setErrors(prev => ({ ...prev, payment: "" }));
                                        }}
                                        className={`pb-3 text-xs font-black uppercase tracking-widest transition-all ${paymentMode === "split" ? "border-b-2 border-[var(--store-primary)] text-[var(--store-text-main)]" : "text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] border-b-2 border-transparent"}`}
                                    >
                                        Pago Mixto
                                    </button>
                                </div>
                            )}

                            {/* 1. EL LEDGER TIPOGRÁFICO MONOLÍTICO */}
                            {remainingListUSD > 0.01 ? (
                                <div className="py-4 flex flex-col items-center justify-center text-center">
                                    <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest mb-4">
                                        Total Pendiente
                                    </span>
                                    <div className="flex items-baseline justify-center gap-1.5">
                                        <span className="text-xl md:text-2xl font-bold text-[var(--store-surface-text)]">
                                            Bs
                                        </span>
                                        <span className="font-black text-5xl md:text-6xl text-[var(--store-text-main)] leading-none tracking-tighter">
                                            {remainingBs.toLocaleString("es-VE", {
                                                maximumFractionDigits: 2,
                                            })}
                                        </span>
                                    </div>
                                    <span className="text-sm font-medium text-[var(--store-surface-text)] mt-4 font-mono">
                                        Ref: {formatUSD(remainingListUSD)}
                                    </span>

                                    {/* Nudge sin caja */}
                                    {remainingListUSD > 0.01 && fxMultiplier > 1 && (
                                        <span className="text-xs font-bold text-[var(--store-incentive)] mt-4 tracking-wide">
                                            {isHardCurrencyPayment
                                                ? "Resta en Divisa"
                                                : "Si pagas en divisa"}
                                            :{" "}
                                            <span className="font-black font-mono">
                                                {formatUSD(remainingCashUSD)}
                                            </span>
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className="py-8 flex flex-col items-center justify-center text-center text-[var(--store-text-main)]">
                                    <Check
                                        size={40}
                                        strokeWidth={2}
                                        className="mb-4 text-[var(--store-incentive)]"
                                    />
                                    <p className="font-black text-2xl tracking-tight">
                                        Monto Cubierto
                                    </p>
                                    <p className="text-sm font-medium text-[var(--store-surface-text)] mt-2">
                                        {paymentMode === "single"
                                            ? "Adjunta el comprobante para finalizar."
                                            : "El total ha sido cubierto. Envía el pedido."}
                                    </p>
                                </div>
                            )}

                            {/* 2. LISTA DE PAGOS AÑADIDOS */}
                            <AnimatePresence>
                                {paymentMode === "split" && splitPayments.length > 0 && (
                                    <div className="divide-y divide-[var(--store-border)] border-t border-b border-[var(--store-border)] py-2 mt-4">
                                        {splitPayments.map((block) => {
                                            const requiresReceipt =
                                                receiptConfig.strict_mode &&
                                                block.method !== "Efectivo" &&
                                                block.method !== "Pago Flash" &&
                                                block.method !== "PayPal";

                                            return (
                                                <motion.div
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: "auto" }}
                                                    exit={{ opacity: 0, height: 0 }}
                                                    key={block.id}
                                                    className="py-5 overflow-hidden"
                                                >
                                                    <div className="flex justify-between items-center">
                                                        <div className="flex items-center gap-3 text-[var(--store-text-main)]">
                                                            <span className="font-bold text-sm">
                                                                {block.method}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-6">
                                                            <span className="font-black text-lg text-[var(--store-text-main)] tracking-tight">
                                                                {block.currency === "usd"
                                                                    ? `$${block.amount.toFixed(2)}`
                                                                    : `Bs ${block.amount.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => removePaymentBlock(block.id)}
                                                                className="text-[var(--store-surface-text)] hover:text-red-500 transition-colors"
                                                            >
                                                                <Trash2 size={18} />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {requiresReceipt && (
                                                        <div className="mt-4 pt-2">
                                                            {!block.receiptFile ? (
                                                                <div className="relative">
                                                                    <input
                                                                        type="file"
                                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                                        accept="image/*"
                                                                        onChange={(e) =>
                                                                            e.target.files &&
                                                                            handleAttachReceipt(
                                                                                block.id,
                                                                                e.target.files[0],
                                                                            )
                                                                        }
                                                                    />
                                                                    <div className="w-full py-4 border-b border-dashed border-[var(--store-border)] flex items-center justify-center gap-2 font-bold text-[11px] text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:border-[var(--store-text-main)] transition-all cursor-pointer">
                                                                        <Upload size={14} /> Subir Capture de{" "}
                                                                        {block.method} *
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="flex justify-between items-center bg-[var(--store-bg)] px-4 py-3 rounded-md border border-[var(--store-border)]">
                                                                    <div className="flex items-center gap-3 min-w-0 text-[var(--store-text-main)]">
                                                                        <Check
                                                                            size={16}
                                                                            className="shrink-0 text-[var(--store-incentive)]"
                                                                        />
                                                                        <span className="text-xs font-bold truncate">
                                                                            {block.receiptFile.name}
                                                                        </span>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleAttachReceipt(block.id, null)
                                                                        }
                                                                        className="p-1.5 text-[var(--store-surface-text)] hover:text-red-500 hover:bg-[var(--store-surface)] rounded-full transition-colors shrink-0"
                                                                    >
                                                                        <X size={14} strokeWidth={3} />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                )}
                            </AnimatePresence>

                            {/* 3. SELECTOR DE MÉTODOS */}
                            {(paymentMode === "single" || remainingListUSD > 0.01) && (
                                <div id="field-payment" className="mt-4">
                                    <AnimatePresence>
                                        {errors.payment && (
                                            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-red-500 text-[10px] font-bold mb-2 px-1">
                                                {errors.payment}
                                            </motion.p>
                                        )}
                                    </AnimatePresence>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-1 rounded-lg transition-colors border-0">
                                        {activePaymentMethods.map((pm) => {
                                            const config = getPaymentConfig(pm);
                                            const isSelected = activePaymentInput === pm;

                                            return (
                                                <button
                                                    key={pm}
                                                    type="button"
                                                    onClick={() => {
                                                        openPaymentInput(pm);
                                                        if (errors.payment) setErrors(prev => ({ ...prev, payment: "" }));
                                                    }}
                                                    className={`flex items-center justify-center gap-2 px-4 py-4 text-xs font-bold rounded-xl border-2 transition-all duration-150 active:scale-[0.98] ${isSelected ? config.btnSelected : config.btnIdle} ${errors.payment && !isSelected ? 'border-red-500/50 hover:border-red-500 text-red-600' : ''}`}
                                                >
                                                    <config.icon
                                                        size={20}
                                                        className={
                                                            isSelected
                                                                ? "text-[var(--store-surface)]"
                                                                : errors.payment && !isSelected ? "text-red-500" : "text-[var(--store-text-main)]"
                                                        }
                                                    />{" "}
                                                    {pm}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* 4. EL PORTAL DE PAGO INLINE */}
                            <AnimatePresence>
                                {activePaymentInput && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="overflow-hidden"
                                    >
                                        {(() => {
                                            const singlePaymentBlock =
                                                paymentMode === "single"
                                                    ? splitPayments.find(
                                                        (p) => p.method === activePaymentInput,
                                                    )
                                                    : null;

                                            return (
                                                <div className="mt-6 pt-6 border-t border-[var(--store-border)] flex flex-col gap-6">
                                                    {activePaymentInput === "Pago Móvil Automatizado" ? (
                                                        <div className="mt-4 p-5 bg-neutral-900 text-white rounded-2xl border border-neutral-800 flex items-center gap-4 shadow-sm animate-in fade-in">
                                                            <div className="bg-neutral-800 p-2.5 rounded-xl border border-neutral-700 shrink-0 text-amber-400">
                                                                <Zap size={20} strokeWidth={1.5} />
                                                            </div>
                                                            <div className="space-y-0.5">
                                                                <strong className="text-xs font-bold block text-white tracking-tight">Pago Móvil Automatizado</strong>
                                                                <p className="text-[11px] text-neutral-400 leading-relaxed">
                                                                    Al presionar Continuar serás transferido a la pasarela segura para debitar directamente desde tu cuenta sin necesidad de enviar captures.
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ) : activePaymentInput === "Pago Flash" ? (
                                                        <div className="mt-4 p-4 bg-gray-50/50 border border-gray-100 rounded-2xl flex items-center gap-4">
                                                            <div className="bg-white p-2.5 rounded-xl border border-gray-100 shrink-0 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
                                                                <Zap size={20} className="text-gray-900" strokeWidth={1.5} />
                                                            </div>
                                                            <p className="text-xs font-medium text-gray-500 leading-relaxed">
                                                                <strong className="text-gray-900 font-bold block mb-0.5">Confirmación Automática</strong>
                                                                Transfiere desde tu banco y tu orden se aprobará en segundos.
                                                            </p>
                                                        </div>

                                                    ) : (activePaymentInput === "Binance" && storeConfig?.slug === 'theo') ? (
                                                        <div className="mt-4 animate-in fade-in zoom-in-95 duration-300">
                                                            <BinanceGateway
                                                                storeId={storeId}
                                                                clientData={clientData}
                                                                orderData={{
                                                                    total_usd: Number(grandTotalUSD.toFixed(2)),
                                                                    total_bs: Number(grandTotalBs.toFixed(2)),
                                                                    exchange_rate: activeRate,
                                                                    currency_type: currency,
                                                                    shipping_method: isFoodTech ? clientData.deliveryType : (clientData.deliveryType || 'pickup'),
                                                                    fulfillment_type: isFoodTech ? clientData.deliveryType : (clientData.deliveryType === 'courier' ? 'shipping' : clientData.deliveryType === 'local_delivery' ? 'delivery' : 'pickup'),
                                                                    delivery_info: "Binance Pay Automatizado",
                                                                    shipping_cost: Number(deliveryCost.toFixed(2)),
                                                                    discount_amount: Number((wholesaleDiscountList + cartEngine.listPromoDiscounts + (affiliateDiscountList || 0)).toFixed(2)),
                                                                    subtotal_usd: Number(totalListUSD_base.toFixed(2))
                                                                }}
                                                                items={items.map(item => ({
                                                                    productId: item.productId,
                                                                    name: item.name,
                                                                    quantity: item.quantity,
                                                                    basePrice: item.basePrice,
                                                                    sku: item.sku,
                                                                    variantInfo: item.variantInfo
                                                                }))}
                                                                onSuccess={(orderNum, fallbackWaLink, orderId) => {
                                                                    sessionStorage.removeItem(`pz_checkout_${storeId}`);
                                                                    clearCart();
                                                                    setCheckoutState('success');
                                                                    onSuccess(orderNum, fallbackWaLink, orderId);
                                                                }}
                                                            />
                                                        </div>
                                                    ) : activePaymentInput === "PayPal" ? (
                                                        <div className="mt-4 animate-in fade-in zoom-in-95 duration-300">
                                                            <PayPalGateway
                                                                storeId={storeId}
                                                                clientId={payments.paypal?.client_id}
                                                                amount={paymentMode === "single" ? totalCashUSD : parseFloat(paymentAmount || "0")}
                                                                onSuccess={(transactionId) => {
                                                                    const finalAmount = paymentMode === "single" ? totalCashUSD : parseFloat(paymentAmount);

                                                                    setSplitPayments(prevPayments => {
                                                                        if (paymentMode === "single") {
                                                                            return [{
                                                                                id: `pay-${Date.now()}`,
                                                                                method: "PayPal",
                                                                                amount: finalAmount,
                                                                                currency: "usd",
                                                                                isHardCurrency: true,
                                                                                receiptFile: null,
                                                                                receipt_url: `PayPal TxID: ${transactionId}`
                                                                            }];
                                                                        } else {
                                                                            return [
                                                                                ...prevPayments,
                                                                                {
                                                                                    id: `pay-${Date.now()}`,
                                                                                    method: "PayPal",
                                                                                    amount: finalAmount,
                                                                                    currency: "usd",
                                                                                    isHardCurrency: true,
                                                                                    receiptFile: null,
                                                                                    receipt_url: `PayPal TxID: ${transactionId}`
                                                                                }
                                                                            ];
                                                                        }
                                                                    });

                                                                    setActivePaymentInput(null);
                                                                    setPaymentAmount("");
                                                                    setAutoSubmitTrigger(true);
                                                                }}
                                                            />
                                                        </div>
                                                    ) : paymentMode === "split" ? (
                                                        <>
                                                            <div className="flex justify-between items-end gap-6">
                                                                <div className="relative flex-1 group">
                                                                    <label className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest mb-2 block">
                                                                        Monto con {activePaymentInput}
                                                                    </label>
                                                                    <div className="flex items-baseline border-b-2 border-[var(--store-border)] group-focus-within:border-[var(--store-primary)] transition-colors pb-2">
                                                                        <span className="font-black text-3xl text-[var(--store-surface-text)] mr-2">
                                                                            {hardCurrencyMethods.includes(
                                                                                activePaymentInput,
                                                                            )
                                                                                ? "$"
                                                                                : "Bs"}
                                                                        </span>
                                                                        <input
                                                                            type="text"
                                                                            inputMode="decimal"
                                                                            autoFocus
                                                                            value={
                                                                                paymentAmount
                                                                                    ? paymentAmount
                                                                                        .split(".")
                                                                                        .map((p, i) =>
                                                                                            i === 0
                                                                                                ? p.replace(
                                                                                                    /\B(?=(\d{3})+(?!\d))/g,
                                                                                                    ".",
                                                                                                )
                                                                                                : p,
                                                                                        )
                                                                                        .join(",")
                                                                                    : ""
                                                                            }
                                                                            onChange={(e) => {
                                                                                let val = e.target.value;
                                                                                val = val.replace(/\./g, "");
                                                                                val = val.replace(/,/g, ".");
                                                                                val = val.replace(/[^0-9.]/g, "");
                                                                                const parts = val.split(".");
                                                                                if (parts.length > 2)
                                                                                    val =
                                                                                        parts[0] +
                                                                                        "." +
                                                                                        parts.slice(1).join("");
                                                                                if (parts[1] && parts[1].length > 2)
                                                                                    val =
                                                                                        parts[0] +
                                                                                        "." +
                                                                                        parts[1].substring(0, 2);
                                                                                if (val.length > 12) return;
                                                                                setPaymentAmount(val);
                                                                            }}
                                                                            className="w-full bg-transparent font-black text-3xl md:text-4xl accent-[var(--store-primary)] h-4 border-0 py-6  text-[var(--store-text-main)] outline-none focus:ring-0 focus:shadow-none focus:border-[var(--store-border)] transition-colors rounded-none placeholder:text-[var(--store-surface-text)]"
                                                                            placeholder="0,00"
                                                                        />
                                                                    </div>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={confirmPaymentBlock}
                                                                    className="px-6 py-4 rounded-md font-black text-xs uppercase tracking-widest transition-all bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90 flex items-center justify-center shrink-0"
                                                                >
                                                                    Añadir
                                                                </button>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        (() => {
                                                            const canUploadReceipt = activePaymentInput !== "Efectivo" && activePaymentInput !== "Pago Flash";
                                                            const isMandatory =
                                                                receiptConfig.strict_mode && canUploadReceipt;

                                                            return (
                                                                <>
                                                                    <div className="flex justify-between items-start">
                                                                        <div>
                                                                            <p className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest mb-1">
                                                                                Total a cancelar
                                                                            </p>
                                                                          <p className="font-black text-3xl md:text-4xl text-[var(--store-text-main)] leading-none tracking-tighter">
                                                                                {hardCurrencyMethods.includes(activePaymentInput)
                                                                                    ? `$${targetCashWithIgtfAmount.toFixed(2)}`
                                                                                    : `Bs ${(targetListAmount * activeRate).toLocaleString("es-VE", { maximumFractionDigits: 2 })}`}
                                                                            </p>
                                                                        </div>
                                                                    </div>

                                                                    {canUploadReceipt && singlePaymentBlock && (
                                                                        <div className="pt-2 space-y-4">
                                                                            {/* 🚀 CAMPO ULTRALIGERO DE REFERENCIA BANCARIA (Conciliación en 2s para redes móviles lentas) */}
                                                                            <div className="w-full">
                                                                                <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] block mb-1.5">
                                                                                    Nro. de Referencia / Confirmación (Últimos 4 a 6 dígitos)
                                                                                </label>
                                                                                <input
                                                                                    type="text"
                                                                                    maxLength={20}
                                                                                    value={singlePaymentBlock.reference || ""}
                                                                                    onChange={(e) => handleReferenceChange(singlePaymentBlock.id, e.target.value)}
                                                                                    placeholder="Ej: 482910"
                                                                                    className="w-full bg-transparent border-0 border-b-2 border-[var(--store-text-main)]/30 focus:border-[var(--store-text-main)] py-2.5 text-sm font-mono font-bold text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/60 outline-none transition-colors rounded-none"
                                                                                />
                                                                            </div>

                                                                            {!singlePaymentBlock.receiptFile ? (
                                                                                <div className="relative">
                                                                                    <input
                                                                                        type="file"
                                                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                                                        accept="image/*"
                                                                                        onChange={(e) =>
                                                                                            e.target.files &&
                                                                                            handleAttachReceipt(
                                                                                                singlePaymentBlock.id,
                                                                                                e.target.files[0],
                                                                                            )
                                                                                        }
                                                                                    />
                                                                                    <div className="w-full py-4 border-b border-dashed border-[var(--store-text-main)]/60 flex items-center gap-3 font-bold text-xs text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:border-[var(--store-text-main)] transition-colors cursor-pointer">
                                                                                        <Upload size={16} /> Subir Capture de{" "}
                                                                                        {activePaymentInput}{" "}
                                                                                        {isMandatory ? (
                                                                                            "*"
                                                                                        ) : (
                                                                                            <span className="font-medium text-[var(--store-surface-text)]">
                                                                                                (Opcional)
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            ) : (
                                                                                <div className="flex justify-between items-center bg-[var(--store-bg)] px-4 py-3 rounded-md border border-[var(--store-border)]">
                                                                                    <div className="flex items-center gap-3 min-w-0 text-[var(--store-text-main)]">
                                                                                        <Check
                                                                                            size={16}
                                                                                            className="shrink-0 text-[var(--store-incentive)]"
                                                                                        />
                                                                                        <span className="text-xs font-bold truncate">
                                                                                            {singlePaymentBlock.receiptFile.name}
                                                                                        </span>
                                                                                    </div>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            handleAttachReceipt(
                                                                                                singlePaymentBlock.id,
                                                                                                null,
                                                                                            )
                                                                                        }
                                                                                        className="p-1 text-[var(--store-surface-text)] hover:text-red-500 hover:bg-[var(--store-surface)] transition-colors shrink-0"
                                                                                    >
                                                                                        <X size={16} />
                                                                                    </button>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}

                                                                    {/* 🚀 FORMULARIO LEGAL DE VUELTO VIRTUAL (EFECTIVO SMART TENDER) */}
                                                                    {isStoreCreditActive && activePaymentInput === 'Efectivo' && paymentMode === 'single' && (
                                                                        <div className="mt-8 pt-6 border-t border-[var(--store-border)] animate-in fade-in slide-in-from-top-2">
                                                                            <label className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest block mb-3">
                                                                                ¿Con cuánto vas a pagar? (Monto en Billetes)
                                                                            </label>

                                                                            <div className="flex flex-wrap gap-2 mb-4">
                                                                                {smartTenderOptions.map((amount, idx) => {
                                                                                    const isExact = amount === targetCashAmount;
                                                                                    return (
                                                                                        <button
                                                                                            key={idx}
                                                                                            type="button"
                                                                                            onClick={() => setTenderedAmountStr(amount.toString())}
                                                                                            className={`px-4 py-2.5 rounded-md text-xs font-bold transition-all border ${tenderedAmountStr === amount.toString() ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)] shadow-[0_8px_30px_rgb(0,0,0,0.04)]' : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:bg-[var(--store-primary)/10] hover:text-[var(--store-primary)]'}`}
                                                                                        >
                                                                                            ${amount.toFixed(2)} {isExact && '(Exacto)'}
                                                                                        </button>
                                                                                    );
                                                                                })}
                                                                            </div>

                                                                            <div className="relative flex items-center">
                                                                                <span className="absolute left-5 text-[var(--store-text-main)] font-black text-lg">$</span>
                                                                                <input
                                                                                    type="text"
                                                                                    inputMode="decimal"
                                                                                    value={tenderedAmountStr}
                                                                                    onChange={(e) => {
                                                                                        const val = e.target.value.replace(/[^0-9.,]/g, '');
                                                                                        setTenderedAmountStr(val);
                                                                                    }}
                                                                                    placeholder={targetCashAmount.toFixed(2)}
                                                                                    className={`w-full bg-white border focus:border-black rounded-2xl py-4 pl-12 pr-4 text-xl font-black text-[var(--store-text-main)] outline-none transition-all shadow-[0_8px_30px_rgb(0,0,0,0.02)] ${tenderedAmount < targetCashAmount && tenderedAmountStr !== '' ? 'border-red-500 text-red-600' : 'border-gray-200'}`}
                                                                                />
                                                                            </div>

                                                                            <div className="mt-3 px-1">
                                                                                {tenderedAmountStr === '' ? null : tenderedAmount < targetCashAmount ? (
                                                                                    <p className="text-xs font-bold text-red-500 flex items-center gap-1.5"><AlertCircle size={14} /> Faltan ${(targetCashAmount - tenderedAmount).toFixed(2)}</p>
                                                                                ) : tenderedAmount === targetCashAmount ? (
                                                                                    <p className="text-xs font-bold text-emerald-600 flex items-center gap-1.5"><Check size={14} /> Monto exacto. No requiere vuelto.</p>
                                                                                ) : changeError ? (
                                                                                    <p className="text-xs font-bold text-red-500 flex items-center gap-1.5"><AlertCircle size={14} /> {changeError}</p>
                                                                                ) : null}
                                                                            </div>

                                                                            <AnimatePresence>
                                                                                {expectedChange > 0 && !changeError && (
                                                                                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mt-5 bg-white p-6 rounded-3xl border border-gray-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                                                                                        <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-3">
                                                                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Vuelto a tu favor</span>
                                                                                            <span className="font-black text-2xl text-black tracking-tight">${expectedChange.toFixed(2)}</span>
                                                                                        </div>

                                                                                        <p className="text-[10px] text-gray-500 font-medium leading-relaxed mb-5">
                                                                                            * El saldo a favor es un crédito de consumo exclusivo para esta tienda, sin fecha de caducidad. No equivale a dinero electrónico ni es canjeable por divisas físicas.
                                                                                        </p>

                                                                                        <label className="flex items-start gap-4 cursor-pointer group bg-gray-50 p-4 rounded-2xl border border-transparent hover:bg-gray-100 transition-colors">
                                                                                            <input
                                                                                                type="checkbox"
                                                                                                checked={isVirtualChangeAccepted}
                                                                                                onChange={(e) => setIsVirtualChangeAccepted(e.target.checked)}
                                                                                                className="mt-0.5 w-5 h-5 accent-black rounded-md border-gray-300 cursor-pointer"
                                                                                            />
                                                                                            <span className={`text-xs font-bold leading-snug transition-colors ${errors.virtualChange && !isVirtualChangeAccepted ? 'text-red-600' : 'text-gray-900 group-hover:text-black'}`}>
                                                                                                Acepto recibir mi vuelto de ${expectedChange.toFixed(2)} como Crédito de Tienda.
                                                                                            </span>
                                                                                        </label>

                                                                                        <AnimatePresence>
                                                                                            {isVirtualChangeAccepted && !currentUser && (
                                                                                                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-5 pt-5 border-t border-gray-100 overflow-hidden">
                                                                                                    <span className={`text-[10px] font-black uppercase tracking-widest block mb-3 ${errors.otp && !otpVerified ? 'text-red-500' : 'text-gray-400'}`}>Protege tu saldo (Autenticación)</span>

                                                                                                    {!otpSent ? (
                                                                                                        <div className="flex flex-col sm:flex-row gap-3">
                                                                                                            <input
                                                                                                                type="email"
                                                                                                                placeholder="Tu correo electrónico"
                                                                                                                value={changeEmail}
                                                                                                                onChange={(e) => setChangeEmail(e.target.value.toLowerCase().trim())}
                                                                                                                // w-full para móvil, flex-1 para desktop
                                                                                                                className={`w-full sm:flex-1 bg-white border rounded-xl px-4 py-3.5 text-sm font-bold text-gray-900 outline-none focus:border-black transition-colors ${errors.otp ? 'border-red-500' : 'border-gray-200'}`}
                                                                                                            />
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                onClick={handleSendOtp}
                                                                                                                disabled={isOtpProcessing || !changeEmail}
                                                                                                                // w-full en móvil, w-auto en desktop, shrink-0 para evitar compresión, py-3.5 para igualar altura del input
                                                                                                                className="w-full sm:w-auto shrink-0 bg-black text-white px-6 py-3.5 rounded-xl font-bold text-xs hover:bg-gray-800 disabled:opacity-50 transition-colors active:scale-95 flex items-center justify-center"
                                                                                                            >
                                                                                                                {isOtpProcessing ? <Loader2 size={16} className="animate-spin" /> : 'Verificar'}
                                                                                                            </button>
                                                                                                        </div>
                                                                                                    ) : (
                                                                                                        <div className="flex flex-col gap-3">
                                                                                                            <p className="text-[11px] text-gray-500 font-medium">Ingresa el código de 6 dígitos enviado a <strong className="text-black">{changeEmail}</strong></p>
                                                                                                            <div className="flex flex-col sm:flex-row gap-3">
                                                                                                                <input
                                                                                                                    type="text"
                                                                                                                    maxLength={6}
                                                                                                                    placeholder="000000"
                                                                                                                    value={otpCode}
                                                                                                                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                                                                                                                    // w-full para móvil, flex-1 para desktop
                                                                                                                    className="w-full sm:flex-1 bg-white border border-gray-200 rounded-xl px-4 py-3.5 text-center tracking-[0.7em] font-black text-xl text-gray-900 outline-none focus:border-black transition-colors"
                                                                                                                />
                                                                                                                <button
                                                                                                                    type="button"
                                                                                                                    onClick={handleVerifyOtp}
                                                                                                                    disabled={isOtpProcessing || otpCode.length < 6}
                                                                                                                    // w-full en móvil, w-auto en desktop, min-w-[120px] y shrink-0 para proteger el layout
                                                                                                                    className="w-full sm:w-auto shrink-0 bg-black text-white px-6 py-3.5 rounded-xl font-bold text-xs hover:bg-gray-800 disabled:opacity-50 transition-colors active:scale-95 flex items-center justify-center sm:min-w-[120px]"
                                                                                                                >
                                                                                                                    {isOtpProcessing ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar'}
                                                                                                                </button>
                                                                                                            </div>
                                                                                                        </div>
                                                                                                    )}
                                                                                                </motion.div>
                                                                                            )}
                                                                                        </AnimatePresence>
                                                                                    </motion.div>
                                                                                )}
                                                                            </AnimatePresence>
                                                                        </div>
                                                                    )}
                                                                </>
                                                            );
                                                        })()
                                                    )}

                                                    {/* 🚀 PANEL COMPACTO DE TRANSFERENCIA / CON COPIADO DE MONTO Y COPIAR TODO (TIPADO ESTRICTO) */}
                                                    {payments[paymentKeysMap[activePaymentInput]]?.details && (
                                                        <div className="bg-[var(--store-surface)] border-2 border-[var(--store-text-main)]/20 rounded-2xl p-3 sm:p-3.5 shadow-none mt-3 animate-in fade-in space-y-2">
                                                            {(() => {
                                                                const isHardCurrency = hardCurrencyMethods.includes(activePaymentInput);
                                                             const formattedTotal = isHardCurrency
                                                                    ? `$ ${targetCashWithIgtfAmount.toFixed(2)}`
                                                                    : `Bs ${(targetListAmount * activeRate).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

                                                                const rawNumericAmount = isHardCurrency
                                                                    ? targetCashWithIgtfAmount.toFixed(2)
                                                                    : (targetListAmount * activeRate).toFixed(2);

                                                                const rawText: string = payments[paymentKeysMap[activePaymentInput]]?.details || '';
                                                                const rawChunks: string[] = rawText.includes('\n')
                                                                    ? rawText.split('\n')
                                                                    : rawText.split(/[,;|]/);

                                                                interface ParsedPaymentItem {
                                                                    label: string | null;
                                                                    value: string;
                                                                    textToCopy: string;
                                                                }

                                                                const parsedItems: ParsedPaymentItem[] = rawChunks
                                                                    .map((c: string) => c.trim())
                                                                    .filter(Boolean)
                                                                    .map((item: string): ParsedPaymentItem => {
                                                                        const hasColon = item.includes(':');
                                                                        let label = hasColon ? item.split(':')[0].trim() : null;
                                                                        let value = hasColon ? item.split(':').slice(1).join(':').trim() : item;

                                                                        if (!label) {
                                                                            const clean = value.replace(/[\s-]/g, '');

                                                                            // 🚀 1. DETECCIÓN EXCLUSIVA PARA BINANCE
                                                                            if (activePaymentInput === 'Binance') {
                                                                                if (/^\d{6,12}$/.test(clean)) {
                                                                                    label = 'Binance Pay ID (UID)';
                                                                                } else if (/@/.test(value)) {
                                                                                    label = 'Correo Binance Pay';
                                                                                } else {
                                                                                    label = 'ID / Correo Binance';
                                                                                }
                                                                            }
                                                                            // 🚀 2. DETECCIÓN EXCLUSIVA PARA ZELLE
                                                                            else if (activePaymentInput === 'Zelle') {
                                                                                if (/@/.test(value)) {
                                                                                    label = 'Correo Zelle';
                                                                                } else if (/^\+?\d{10,15}$/.test(clean)) {
                                                                                    label = 'Teléfono Zelle';
                                                                                } else {
                                                                                    label = 'Titular Zelle';
                                                                                }
                                                                            }
                                                                            // 🚀 3. DETECCIÓN PARA PAGO MÓVIL Y TRANSFERENCIAS
                                                                            else {
                                                                                if (/^(0412|0414|0424|0416|0426|\+58)\d+/.test(clean)) {
                                                                                    label = 'Teléfono / Pago Móvil';
                                                                                } else if (/^(V|E|J|G|P)?-?\d{6,9}$/i.test(clean) && !clean.startsWith('04')) {
                                                                                    label = 'Documento / RIF';
                                                                                } else if (/^\d{20}$/.test(clean)) {
                                                                                    label = 'Número de Cuenta';
                                                                                } else if (/banco|venezuela|banesco|mercantil|provincial|bnc|bancaribe|banplus|plaza|100%|tesoro|exterior|bancamiga|0102|0134|0105|0108/i.test(value)) {
                                                                                    label = 'Banco Destino';
                                                                                } else if (/@/.test(value)) {
                                                                                    label = 'Correo Electrónico';
                                                                                }
                                                                            }
                                                                        }
                                                                        return { label, value: value || item, textToCopy: value || item };
                                                                    });

                                                                const copyAllText = [
                                                                    `Monto: ${formattedTotal}`,
                                                                    ...parsedItems.map((i: ParsedPaymentItem) => i.label ? `${i.label}: ${i.value}` : i.value)
                                                                ].join('\n');

                                                                return (
                                                                    <>
                                                                        {/* CABECERA CON BOTÓN "COPIAR TODO" */}
                                                                        <div className="flex justify-between items-center px-1 pb-1">
                                                                            <span className="text-[9px] font-black uppercase tracking-widest text-[var(--store-surface-text)]">
                                                                                {activePaymentInput === 'Efectivo' ? 'Instrucciones' : 'Datos para Transferir'}
                                                                            </span>

                                                                            {activePaymentInput !== 'Efectivo' && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleCopy(copyAllText, 'all')}
                                                                                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-2xl border text-[9px] font-bold uppercase tracking-wider transition-all active:scale-95 ${copiedKey === 'all'
                                                                                        ? 'bg-[var(--store-text-main)] text-[var(--store-surface)] border-[var(--store-text-main)]'
                                                                                        : 'bg-[var(--store-bg)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-text-main)]/60'
                                                                                        }`}
                                                                                >
                                                                                    {copiedKey === 'all' ? <Check size={11} strokeWidth={3} /> : <Copy size={11} strokeWidth={2} />}
                                                                                    <span>{copiedKey === 'all' ? 'Todo Copiado' : 'Copiar Todo'}</span>
                                                                                </button>
                                                                            )}
                                                                        </div>

                                                                        <div className="flex flex-col gap-1.5">
                                                                            {/* 💰 FILA 1: MONTO EXACTO */}
                                                                            {activePaymentInput !== 'Efectivo' && (
                                                                                <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--store-text-main)]/[0.04] border border-[var(--store-text-main)]/15 gap-2">
                                                                                    <div className="flex flex-col min-w-0">
                                                                                        <span className="text-[9px] font-black uppercase tracking-widest text-[var(--store-text-main)] truncate leading-none mb-0.5">
                                                                                            Monto a Transferir
                                                                                        </span>
                                                                                        <span className="text-xs sm:text-sm font-black text-[var(--store-text-main)] font-mono tabular-nums select-all">
                                                                                            {formattedTotal}
                                                                                        </span>
                                                                                    </div>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleCopy(rawNumericAmount, 'amount')}
                                                                                        className={`p-2 rounded-2xl border transition-all shrink-0 flex items-center justify-center active:scale-90 ${copiedKey === 'amount'
                                                                                            ? 'bg-[var(--store-text-main)] text-[var(--store-surface)] border-[var(--store-text-main)]'
                                                                                            : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-text-main)]/60'
                                                                                            }`}
                                                                                        title="Copiar monto exacto"
                                                                                    >
                                                                                        {copiedKey === 'amount' ? <Check size={13} strokeWidth={3} /> : <Copy size={13} strokeWidth={2} />}
                                                                                    </button>
                                                                                </div>
                                                                            )}

                                                                            {/* 📋 FILAS DINÁMICAS DE CADA DATO */}
                                                                            {parsedItems.map((item: ParsedPaymentItem, idx: number) => {
                                                                                const isItemCopied = copiedKey === `item-${idx}`;

                                                                                return (
                                                                                    <div
                                                                                        key={idx}
                                                                                        className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--store-bg)] border border-[var(--store-border)]/50 hover:border-[var(--store-text-main)]/30 transition-all gap-2"
                                                                                    >
                                                                                        <div className="flex flex-col min-w-0 pr-1">
                                                                                            {item.label && (
                                                                                                <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--store-surface-text)] truncate leading-none mb-0.5">
                                                                                                    {item.label}
                                                                                                </span>
                                                                                            )}
                                                                                            <span className="text-xs sm:text-sm font-bold text-[var(--store-text-main)] font-mono truncate select-all leading-tight">
                                                                                                {item.value}
                                                                                            </span>
                                                                                        </div>

                                                                                        {activePaymentInput !== 'Efectivo' && (
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => handleCopy(item.textToCopy, `item-${idx}`)}
                                                                                                className={`p-2 rounded-2xl border transition-all shrink-0 flex items-center justify-center active:scale-90 ${isItemCopied
                                                                                                    ? 'bg-[var(--store-text-main)] text-[var(--store-surface)] border-[var(--store-text-main)]'
                                                                                                    : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-text-main)]/60'
                                                                                                    }`}
                                                                                                title={`Copiar ${item.label || 'dato'}`}
                                                                                            >
                                                                                                {isItemCopied ? <Check size={13} strokeWidth={3} /> : <Copy size={13} strokeWidth={2} />}
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    </>
                                                                );
                                                            })()}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {/* El fragmento se cierra correctamente aquí para balancear el bloque normal */}
                        </>
                    )}
                </div>

                {/* 🎟️ CUPÓN DE DESCUENTO (USO ÚNICO / RECOMPENSA DE RESEÑA) */}
              {!isQuickLinkMode && couponsBlockedByWholesale ? (
                    <div className="pt-2 text-[11px] text-[var(--store-surface-text)] border-t border-[var(--store-border)]/40">
                        Tarifa mayorista activa (no acumulable con cupones de descuento).
                    </div>
                ) : !isQuickLinkMode && (
                    <div className="space-y-2.5 pt-2">
                        {appliedCoupon ? (
                            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--store-bg)] border border-[var(--store-border)]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200/60 text-emerald-700 flex items-center justify-center shrink-0">
                                        <Tag size={13} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-mono font-bold text-[var(--store-text-main)] truncate">
                                            {appliedCoupon.code}
                                        </p>
                                        <p className="text-[10px] font-semibold text-[var(--store-incentive)]">
                                            {appliedCoupon.discountType === "fixed_usd"
                                                ? `-$${appliedCoupon.discountValue.toFixed(2)} USD aplicado`
                                                : `-${appliedCoupon.discountValue}% aplicado (-${formatUSD(couponDiscountList)})`}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleRemoveCoupon}
                                    className="p-1.5 rounded-lg text-[var(--store-surface-text)] hover:text-red-500 transition-colors shrink-0 cursor-pointer"
                                    aria-label="Quitar cupón"
                                >
                                    <X size={15} />
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 border-b border-[var(--store-border)] focus-within:border-[var(--store-text-main)] pb-2 transition-colors">
                                    <Tag size={14} className="text-[var(--store-surface-text)] shrink-0" />
                                    <input
                                        type="text"
                                        maxLength={24}
                                        value={couponInput}
                                        onChange={(e) => {
                                            setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, ""));
                                            if (couponError) setCouponError(null);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleApplyCoupon();
                                            }
                                        }}
                                        placeholder="¿Tienes un código o cupón?"
                                        className="flex-1 min-w-0 bg-transparent border-0 p-0 text-xs font-mono font-bold uppercase tracking-wider text-[var(--store-text-main)] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:font-medium placeholder:text-[var(--store-surface-text)]/70 outline-none focus:ring-0"
                                    />
                                    <button
                                        type="button"
                                        disabled={couponInput.trim().length < 3 || validatingCoupon}
                                        onClick={handleApplyCoupon}
                                        className="px-3.5 py-1.5 rounded-lg bg-[var(--store-text-main)] text-[var(--store-surface)] text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 transition-all active:scale-95 shrink-0 cursor-pointer flex items-center gap-1.5"
                                    >
                                        {validatingCoupon ? (
                                            <Loader2 size={12} className="animate-spin" />
                                        ) : (
                                            "Aplicar"
                                        )}
                                    </button>
                                </div>
                                {couponError && (
                                    <p className="text-[10px] font-bold text-red-500 px-0.5">
                                        {couponError}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* RESUMEN DE LA ORDEN CON JERARQUÍA CONTABLE EXACTA */}
                <div className="space-y-4 pt-8 border-t border-[var(--store-border)] mt-4 pb-8">
                    <h2 className="text-[10px] font-black text-[var(--store-surface-text)] uppercase tracking-widest pb-2">
                        Resumen de la Orden
                    </h2>

                    <div className="flex flex-col gap-3">
                        {/* 1. Subtotal Base (Precio de Lista Nominal) */}
                        <div className="flex justify-between items-center text-sm font-medium text-[var(--store-surface-text)]">
                            <span>Subtotal (Precio de Lista)</span>
                            <span className={`font-mono ${cartEngine.listPromoDiscounts > 0 || wholesaleDiscountList > 0 ? "line-through decoration-[var(--store-border)]" : ""}`}>
                                {formatUSD(cartEngine.totalListNominal)}
                            </span>
                        </div>

                        {/* 2. Descuentos Promocionales de Campaña */}
                        {cartEngine.listPromoDiscounts > 0 && (
                            <div className="flex justify-between items-center text-sm font-black text-red-600 animate-in fade-in">
                                <span>Descuento de Campaña</span>
                                <span className="font-mono">-{formatUSD(cartEngine.listPromoDiscounts)}</span>
                            </div>
                        )}

                        {/* 3. Descuento Mayorista */}
                        {wholesaleDiscountList > 0 && (
                            <div className="flex justify-between items-center text-sm font-black text-[var(--store-incentive)] animate-in fade-in">
                                <span>Descuento Mayorista</span>
                                <span className="font-mono">-{formatUSD(wholesaleDiscountList)}</span>
                            </div>
                        )}



                        {/* 3B. Cupón de Incentivo Aplicado */}
                        {appliedCoupon && couponDiscountList > 0 && (
                            <div className="flex justify-between items-center text-sm font-black text-[var(--store-incentive)] animate-in fade-in">
                                <span>Cupón ({appliedCoupon.code})</span>
                                <span className="font-mono">-{formatUSD(couponDiscountList)}</span>
                            </div>
                        )}

                        {/* 4. Subtotal Neto Real */}
                        {(cartEngine.listPromoDiscounts > 0 || wholesaleDiscountList > 0 || couponDiscountList > 0) && (
                            <div className="flex justify-between items-center text-sm font-black text-[var(--store-text-main)] pt-2 border-t border-[var(--store-border)]/60">
                                <span>Subtotal Neto</span>
                                <span className="font-mono">{formatUSD(trueSubtotalNeto)}</span>
                            </div>
                        )}
                       {/* 5. Impuestos de Ley (I.V.A.) */}
                        {applyTax && taxAmountListUSD > 0 && (
                            <div className="flex justify-between items-center text-sm font-black text-[var(--store-text-main)] pt-1">
                                <span>I.V.A ({taxPercentage}%)</span>
                                <span className="font-mono">+{formatUSD(taxAmountListUSD)}</span>
                            </div>
                        )}

                        {/* 5B. IGTF 3% por Pago en Divisas (Contribuyente Especial) */}
                        {igtfAmountUSD > 0 && (
                            <div className="flex justify-between items-center text-sm font-black text-amber-700 animate-in fade-in pt-1">
                                <span>IGTF (3% Pago en Divisas)</span>
                                <span className="font-mono">+{formatUSD(igtfAmountUSD)}</span>
                            </div>
                        )}

                        {/* 6. Beneficio en Divisa (Efectivo / Zelle) */}
                        <AnimatePresence>
                            {isHardCurrencyPayment && actualFxSavings > 0 && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="flex justify-between items-center text-sm font-black text-[var(--store-incentive)]"
                                >
                                    <span>Beneficio Pago en Divisa</span>
                                    <span className="font-mono">-{formatUSD(actualFxSavings)}</span>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* 7. Cargo por Envío / Delivery */}
                        {deliveryCost > 0 && (
                            <div className="flex justify-between items-center text-sm font-bold text-[var(--store-text-main)] mt-1">
                                <span>Delivery / Envío</span>
                                <span className="font-mono">+{formatUSD(deliveryCost)}</span>
                            </div>
                        )}

                        {/* 8. Propina Gastronómica */}
                        {isFoodTech && tipAmountUSD > 0 && (
                            <div className="flex justify-between items-center text-sm font-bold text-[var(--store-text-main)] mt-1">
                                <span>Propina ({tipPercentage}%)</span>
                                <span className="font-mono">+{formatUSD(tipAmountUSD)}</span>
                            </div>
                        )}

                        {/* 9. Crédito de Tienda Aplicado */}
                        <AnimatePresence>
                            {appliedCreditUSD > 0 && (
                                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex justify-between items-center text-sm font-black text-[var(--store-text-main)] pt-2 border-t border-[var(--store-border)]/50 overflow-hidden">
                                    <span>Crédito de Tienda Aplicado</span>
                                    <span className="font-mono">-{formatUSD(appliedCreditUSD)}</span>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* 🚀 TOGGLE DE SALDO A FAVOR (Fuera de los subtotales, justo debajo) */}
                    {availableCredit > 0 && (
                        <div className="flex items-center justify-between p-4 bg-[var(--store-bg)] border border-[var(--store-border)]/60 rounded-xl mt-4 cursor-pointer group hover:border-[var(--store-primary)]/50 transition-colors shadow-none" onClick={() => setApplyCredit(!applyCredit)}>
                            <div className="flex items-center gap-3">
                                <div className={`p-2.5 rounded-full transition-colors ${applyCredit ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)]' : 'bg-[var(--store-surface)] text-[var(--store-surface-text)] border border-[var(--store-border)]/60'}`}>
                                    <Wallet size={18} strokeWidth={2.5} />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-sm font-black text-[var(--store-text-main)]">Usar Saldo a Favor</span>
                                    <span className="text-[11px] font-bold text-[var(--store-surface-text)]">Disponible: ${availableCredit.toFixed(2)}</span>
                                </div>
                            </div>
                            <div className={`w-12 h-6 rounded-full transition-colors flex items-center p-1 ${applyCredit ? 'bg-[var(--store-primary)]' : 'bg-[var(--store-border)]'}`}>
                                <div className={`w-4 h-4 bg-[var(--store-surface)] rounded-full shadow-sm transition-transform ${applyCredit ? 'translate-x-6' : 'translate-x-0'}`} />
                            </div>
                        </div>
                    )}

                </div>
            </div>{" "}
            {/* CIERRE DEL CONTENEDOR FLEX-1 (Área de scroll) */}
            {/* 🚀 NUEVO: ACTION BAR ULTRA-COMPACTA (Footer Fijo) */}
            {/* Solo una línea de alto. Usa pb-[env(safe-area-inset-bottom)] para adaptarse al notch de los iPhone */}
            <div className="bg-[var(--store-surface)]/95 backdrop-blur-xl px-5 md:px-8 py-4 shrink-0 z-50 border-t border-[var(--store-border)]/30 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <div className="flex items-center gap-5">
                    {/* Total a la izquierda con jerarquía de moneda adaptativa */}
                    <div
                        className="flex flex-col shrink-0"
                        style={{ fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif' }}
                    >
                        <span className="text-[9px] font-black text-[var(--store-surface-text)] uppercase tracking-widest leading-none mb-1.5">
                            Total Final
                        </span>
                        <div className="flex items-end gap-2">
                            <span className="text-2xl md:text-3xl font-black text-[var(--store-text-main)] leading-none tracking-tight font-mono">
                                {formatUSD(grandTotalUSD)}
                            </span>
                        </div>
                        <span
                            style={{ fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif' }}
                            className={`text-[11px] font-bold mt-1.5 leading-none tabular-nums !normal-case transition-opacity font-mono ${isHardCurrencyPayment ? 'text-[var(--store-surface-text)]/50 text-[10px]' : 'text-[var(--store-surface-text)]'
                                }`}
                        >
                            {formatVES(grandTotalBs)}
                        </span>
                    </div>

                    {/* 🚀 EL BOTÓN DE ACCIÓN: Líneas definidas, contraste de alta visibilidad y geometría dinámica */}
                    <div className="flex-1 flex flex-col justify-end items-end md:items-center relative min-h-[52px]">
                        <div className="w-full h-[52px] relative flex justify-end md:justify-center">
                            <motion.button
                                layout
                                onClick={handleCheckout}
                               disabled={checkoutState !== 'idle' || !storeHoursStatus.isOpen || isWholesaleGateBlocked || (isStoreCreditActive && activePaymentInput === 'Efectivo' && paymentMode === 'single' && tenderedAmount < targetCashAmount)}
                               className={`h-full uppercase transition-all duration-200 flex items-center justify-center gap-2 overflow-hidden relative z-10 font-bold text-xs md:text-sm tracking-widest rounded-[var(--radius-btn)] border-2 border-[var(--store-primary)] shadow-sm active:scale-[0.98] ${!storeHoursStatus.isOpen || isWholesaleGateBlocked
                                    ? "w-full bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] !border-transparent cursor-not-allowed opacity-80"
                                    : checkoutState !== 'idle'
                                        ? "w-[52px] bg-[var(--store-primary)] text-[var(--store-primary-text)] mx-auto shrink-0"
                                        : "w-full bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90"
                                    }`}
                            >
                             {!storeHoursStatus.isOpen ? (
                                    <span>Cerrado • {storeHoursStatus.detailLabel}</span>
                                ) : isWholesaleGateBlocked ? (
                                    <span>Completa mínimo mayorista</span>
                                ) : (
                                    
                                    <AnimatePresence mode="wait">
                                        
                                        {checkoutState === 'validating' ? (
                                            <motion.div key="v" initial={{ opacity: 0, rotate: -90 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0 }}>
                                                <Loader2 className="animate-spin" size={20} />
                                            </motion.div>
                                        ) : checkoutState === 'processing' ? (
                                            <motion.div key="p" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                                <Loader2 className="animate-spin text-white/50" size={20} />
                                            </motion.div>
                                        ) : checkoutState === 'success' ? (
                                            <motion.div key="s" initial={{ scale: 0 }} animate={{ scale: 1 }} className="bg-green-500 rounded-full p-1">
                                                <Check className="text-white" size={20} strokeWidth={3} />
                                            </motion.div>
                                        ) : (isStoreCreditActive && activePaymentInput === 'Efectivo' && paymentMode === 'single' && tenderedAmount < targetCashAmount) ? (
                                            // 🚀 CORREGIDO: Solo muestra el aviso si el sistema de vueltos está activo en el comercio
                                            <motion.div key="inc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 whitespace-nowrap text-gray-400">
                                                <AlertCircle size={16} className="mb-0.5" /> Monto Incompleto
                                            </motion.div>
                                        ) : missingReceipts && isPaidInFull ? (
                                            <motion.div key="r" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 whitespace-nowrap">
                                                <Upload size={16} className="mb-0.5" /> Adjunta Recibos
                                            </motion.div>
                                        ) : activePaymentInput === "Pago Móvil Automatizado" ? (
                                            <motion.div key="skylink" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 whitespace-nowrap">
                                                <Zap size={16} className="mb-0.5" /> Continuar a Pago Móvil
                                            </motion.div>
                                        ) : activePaymentInput === "Pago Flash" ? (
                                            <motion.div key="f" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 whitespace-nowrap">
                                                <Zap size={16} className="mb-0.5" /> Continuar a Pago Flash
                                            </motion.div>
                                        ) : (
                                            <motion.div key="o" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 whitespace-nowrap">
                                                {grandTotalUSD === 0 ? <GiftIcon size={16} className="mb-0.5" /> : <MessageCircle size={16} className="mb-0.5" />}
                                                {grandTotalUSD === 0 ? "Reclamar Regalo" : "Enviar Pedido"}
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                )}
                            </motion.button>
                            {/* 🚀 LABELS FLOTANTES (Labor Illusion Texts) */}
                            <AnimatePresence>
                                {checkoutState === 'validating' && (
                                    <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute -top-6 right-0 md:left-1/2 md:-translate-x-1/2 text-[10px] font-bold text-[var(--store-surface-text)] whitespace-nowrap">
                                        Validando seguridad...
                                    </motion.span>
                                )}
                                {checkoutState === 'processing' && (
                                    <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute -top-6 right-0 md:left-1/2 md:-translate-x-1/2 text-[10px] font-bold text-[var(--store-text-main)] whitespace-nowrap">
                                        Generando orden cifrada...
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* 🚀 MICRO-NUDGE DE ERROR VIVO CON MENSAJE ESPECÍFICO */}
                        <AnimatePresence>
                            {Object.values(errors).filter(Boolean).length > 0 && (
                                <motion.span
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="text-[9px] font-bold text-red-500 mt-2 tracking-wide uppercase text-right md:text-center line-clamp-1"
                                >
                                    {Object.values(errors).filter(Boolean)[0]}
                                </motion.span>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </div>
            {/* 🚀 MODAL P2P PAGO FLASH (UX MARCA BLANCA) */}
            {/* 🚀 MODAL P2P PAGO FLASH (UX MINIMALISTA & FLUIDO) */}
            <AnimatePresence mode="wait">
                {p2pStep !== 'idle' && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="absolute inset-0 bg-black/30 backdrop-blur-md" onClick={() => p2pStep === 'step1' && setP2pStep('idle')} />

                        <motion.div
                            initial={{ scale: 0.96, opacity: 0, y: 10 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.96, opacity: 0, y: 10 }}
                            transition={{ type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.3 }}
                            className="relative bg-white w-full max-w-sm rounded-[28px] overflow-hidden shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] flex flex-col border border-gray-100/50"
                        >
                            <AnimatePresence mode="wait">
                                {/* PASO 1: INSTRUCCIONES */}
                                {p2pStep === 'step1' && (
                                    <motion.div key="step1" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.2 }}>
                                        <div className="p-7 text-center">
                                            <h3 className="font-black text-xl text-gray-900 tracking-tight mb-1.5">Transfiere el total</h3>
                                            <p className="text-xs text-gray-500 font-medium mb-6">Realiza el pago móvil exacto a estos datos.</p>
                                            <p className="text-[40px] font-black text-gray-900 tracking-tighter mb-8 leading-none">Bs {grandTotalBs.toLocaleString('es-VE', { maximumFractionDigits: 2 })}</p>

                                            <div className="space-y-4 text-left">
                                                <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                                                    <span className="text-xs text-gray-500 font-medium">Banco Destino</span>
                                                    <span className="text-sm font-bold text-gray-900">{payments.pago_flash?.bank || '0102'}</span>
                                                </div>
                                                <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                                                    <span className="text-xs text-gray-500 font-medium">Cédula / RIF</span>
                                                    <span className="text-sm font-bold text-gray-900">{payments.pago_flash?.dni}</span>
                                                </div>
                                                <div className="flex justify-between items-center">
                                                    <span className="text-xs text-gray-500 font-medium">Teléfono</span>
                                                    <span className="text-sm font-bold text-gray-900">{payments.pago_flash?.phone}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="p-4 bg-gray-50 border-t border-gray-100 flex gap-2">
                                            <button onClick={() => setP2pStep('idle')} className="px-5 text-xs font-bold text-gray-500 hover:text-gray-900 transition-colors">Cancelar</button>
                                            <button onClick={() => setP2pStep('step2')} className="flex-1 bg-black text-white py-4 rounded-xl font-bold text-xs transition-transform active:scale-95 shadow-sm">Ya transferí</button>
                                        </div>
                                    </motion.div>
                                )}

                                {/* PASO 2: VERIFICACIÓN */}
                                {p2pStep === 'step2' && (
                                    <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                                        <div className="p-7">
                                            <div className="flex items-center gap-3 mb-6">
                                                <button onClick={() => setP2pStep('step1')} className="w-8 h-8 flex items-center justify-center bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-full transition-colors"><ArrowLeft size={16} /></button>
                                                <div>
                                                    <h3 className="font-black text-lg text-gray-900 tracking-tight leading-none">Verifica tu pago</h3>
                                                    <p className="text-[10px] text-gray-500 font-medium mt-1">Ingresa los datos desde donde enviaste el dinero.</p>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <select value={p2pForm.bankCode} onChange={e => setP2pForm({ ...p2pForm, bankCode: e.target.value })} className="w-full bg-gray-50 border border-transparent focus:bg-white p-3.5 rounded-xl text-sm font-bold text-gray-900 outline-none focus:border-gray-200 transition-colors focus:shadow-sm">
                                                    <option value="" disabled>¿Desde qué banco pagaste?</option>
                                                    <option value="0102">Banco de Venezuela (0102)</option>
                                                    <option value="0134">Banesco (0134)</option>
                                                    <option value="0105">Mercantil (0105)</option>
                                                    <option value="0108">Provincial (0108)</option>
                                                </select>

                                                <div className="flex gap-2">
                                                    <select value={p2pForm.phoneCode} onChange={e => setP2pForm({ ...p2pForm, phoneCode: e.target.value })} className="w-24 bg-gray-50 border border-transparent focus:bg-white p-3.5 rounded-xl text-sm font-bold text-gray-900 outline-none focus:border-gray-200 transition-colors focus:shadow-sm">
                                                        <option value="0414">0414</option><option value="0424">0424</option><option value="0412">0412</option><option value="0416">0416</option><option value="0426">0426</option>
                                                    </select>
                                                    <input placeholder="Teléfono" value={p2pForm.phone} onChange={e => setP2pForm({ ...p2pForm, phone: e.target.value.replace(/\D/g, '') })} maxLength={7} className="flex-1 bg-gray-50 border border-transparent focus:bg-white p-3.5 rounded-xl text-sm font-bold text-gray-900 outline-none focus:border-gray-200 transition-colors focus:shadow-sm" />
                                                </div>

                                                <input placeholder="Cédula del titular de la cuenta" value={p2pForm.document} onChange={e => setP2pForm({ ...p2pForm, document: e.target.value.replace(/\D/g, '') })} className="w-full bg-gray-50 border border-transparent focus:bg-white p-3.5 rounded-xl text-sm font-bold text-gray-900 outline-none focus:border-gray-200 transition-colors focus:shadow-sm" />

                                                <input placeholder="Últimos 6 dígitos de Referencia" value={p2pForm.reference} onChange={e => setP2pForm({ ...p2pForm, reference: e.target.value.replace(/\D/g, '') })} maxLength={8} className="w-full bg-gray-50 border border-transparent focus:bg-white p-3.5 rounded-xl text-sm font-black text-gray-900 outline-none focus:border-gray-200 transition-colors focus:shadow-sm tracking-widest text-center" />
                                            </div>
                                        </div>

                                        <div className="p-4 bg-gray-50 border-t border-gray-100">
                                            <button onClick={handleVerifyP2P} disabled={isVerifying} className="w-full bg-black text-white py-4 rounded-xl font-bold text-xs transition-transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm">
                                                {isVerifying ? <Loader2 size={16} className="animate-spin text-white" /> : 'Confirmar Pago'}
                                            </button>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </motion.div >
    );
}
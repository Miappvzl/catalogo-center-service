// lib/config/billing.ts

export const PREZISO_BILLING = {
    planName: "Preziso Ilimitado",
    priceUSD: 18.99,
    trialDays: 7,
    gracePeriodDays: 5,
    endingSoonHoursThreshold: 12,
    
    // Cuentas Receptoras Nacionales
    pagoMovil: {
        banco: "Venezuela (0102)",
        telefono: "0414-5809864",
        cedula: "V-34075886",
    },
    
    // Cuentas Receptoras Internacionales
    wallets: {
        binanceId: "1135326432", // ⚠️ Recuerda poner tu ID real de Binance
        zinliEmail: "miappvzl@gmail.com", // ⚠️ Recuerda poner tu correo real de Zinli/Wally
    },
    
    // Canal de Soporte y Facturación
    whatsappContact: "584248157859",
    
    // 🚀 ACTUALIZADO: Ahora acepta el monto en USD dinámicamente para reflejar descuentos
    generateReportMessage: (storeName: string, storeId: string, amountBs: string | number, amountUsd: number | string = 18.99) => {
        return `Hola, quiero activar/renovar la suscripción de mi tienda en Preziso.\n\n*Tienda:* ${storeName}\n*ID:* ${storeId}\n\nHe realizado el pago de la suscripción mensual ($${amountUsd} / Bs ${amountBs}).\n\nAdjunto comprobante de pago:`
    }
}

export const PREZISO_FISCAL_ADDON = {
    // 🚀 SWITCH MAESTRO DE LANZAMIENTO:
    // true  = Muestra "Próximamente" y captura clientes en Lista Prioritaria por WhatsApp
    // false = Muestra "Disponible ahora" con botón de activación directa
    isComingSoon: true,

    name: 'Facturación Digital SENIAT',
    providerName: 'ABC Digital Printing',
    priceUSD: 14.99, // Precio referencial actual (se ajusta en 1 línea al cerrar comisión con ABC)
    trialDays: 7,

    // Datos comerciales transparentes de la Imprenta Digital (PDF oficial ABC Digital)
    abcPackPriceUSD: 15.0,
    abcPackDocsCount: 100,
    abcDocUnitPriceUSD: 0.15,
    estimatedActivationTime: '2 a 3 días hábiles',
    abcPortalUrl: 'https://home.abcdigitalprinting.com',
    systemRegistrationTag: 'Preziso v1.0 (Integración Validada)',
    developerContactFallback: 'Equipo Técnico Preziso · prezisoplatform@gmail.com',

    abcOnboardingRequirements: [
        'Copia de tu R.I.F. vigente en formato PDF',
        'Razón Social exacta tal como aparece en el R.I.F.',
        'Dirección Fiscal completa de tu comercio',
        'Datos del contacto principal (Nombre, C.I., correo y teléfono)',
    ],

    activationSteps: [
        {
            step: '01',
            title: 'Registro en línea',
            desc: 'Subes los recaudos de tu empresa en ABC Digital indicando que usas Preziso v1.0.',
        },
        {
            step: '02',
            title: 'Tu logo y pruebas',
            desc: 'ABC Digital configura el diseño de tu factura con tu logo y valida las primeras pruebas.',
        },
        {
            step: '03',
            title: 'Aprobación SENIAT',
            desc: 'En 2 a 3 días hábiles recibes el visto bueno oficial y empiezas a facturar desde Preziso.',
        },
    ],

    generateWaitlistMessage: (
        storeName: string,
        storeSlug: string,
        storeId: string,
        legalId?: string | null
    ) => {
        return (
            `Hola equipo Preziso, quiero anotarme en el *acceso prioritario de Facturación Digital SENIAT* apenas esté habilitada.\n\n` +
            `*Tienda:* ${storeName} (${storeSlug}.preziso.shop)\n` +
            `*RIF:* ${legalId || 'Por registrar'}\n` +
            `*ID:* ${storeId}\n\n` +
            `Avísenme apenas abran cupos para activarlo en mi negocio.`
        )
    },

    generateActivationMessage: (
        storeName: string,
        storeSlug: string,
        storeId: string,
        legalId?: string | null
    ) => {
        return (
            `Hola equipo Preziso, quiero activar el módulo de *Facturación Digital SENIAT* en mi tienda.\n\n` +
            `*Tienda:* ${storeName} (${storeSlug}.preziso.shop)\n` +
            `*RIF:* ${legalId || 'Por registrar'}\n` +
            `*ID:* ${storeId}\n\n` +
            `Quedo atento para iniciar la activación.`
        )
    },
}

export type StoreSubscriptionTier = 'trial' | 'subscriber';

export type StoreLifecycleState =
    | 'trial_active'
    | 'trial_ending_soon'
    | 'trial_expired'
    | 'sub_active'
    | 'sub_grace_period'
    | 'sub_grace_ending_soon'
    | 'sub_expired';

export interface StoreSubscriptionEvaluation {
    tier: StoreSubscriptionTier;
    state: StoreLifecycleState;
    isTrial: boolean;
    isSubscriber: boolean;
    isPayingSubscriber: boolean;
    isInGracePeriod: boolean;
    isOperational: boolean;
    isExpired: boolean;
    isEndingSoon: boolean;
    baseEndsAt: Date;
    graceEndsAt: Date | null;
    effectiveAccessEndsAt: Date;
    daysRemaining: number;
    hoursRemaining: number;
    graceDaysRemaining: number;
    graceHoursRemaining: number;
    effectivePriceUSD: number;
}

/**
 * Máquina de estados determinista O(1) para evaluar suscripciones:
 * - Trial (7 días): 0 días de gracia al vencer trial_ends_at.
 * - Suscriptor (Active): 5 días de gracia automáticos tras vencer subscription_ends_at.
 */
export function evaluateStoreSubscription(
    store: {
        subscription_status?: string | null;
        trial_ends_at?: string | null;
        subscription_ends_at?: string | null;
        subscription_custom_price?: number | string | null;
    },
    referenceNow: Date = new Date()
): StoreSubscriptionEvaluation {
    const nowMs = referenceNow.getTime();
    const HOUR_MS = 1000 * 60 * 60;
    const DAY_MS = HOUR_MS * 24;
    const GRACE_MS = PREZISO_BILLING.gracePeriodDays * DAY_MS;

    const hasCustomPrice =
        store?.subscription_custom_price !== null &&
        store?.subscription_custom_price !== undefined &&
        store?.subscription_custom_price !== '';

    const effectivePriceUSD = hasCustomPrice
        ? Number(store.subscription_custom_price)
        : PREZISO_BILLING.priceUSD;

    const rawStatus = (store?.subscription_status || 'trial').toLowerCase();

    // Es Trial si su estado explícito es 'trial' o si nunca ha tenido fecha de suscripción pagada
    const isTrial =
        rawStatus === 'trial' ||
        (!store?.subscription_ends_at &&
            rawStatus !== 'active' &&
            rawStatus !== 'grace_period');

    // =========================================================================
    // CASO 1: PERÍODO DE PRUEBA GRATIS (7 DÍAS -> 0 DÍAS DE GRACIA)
    // =========================================================================
    if (isTrial) {
        const baseEndsAt = store?.trial_ends_at
            ? new Date(store.trial_ends_at)
            : new Date(nowMs);
        const msRemaining = baseEndsAt.getTime() - nowMs;
        const hoursRemaining = Math.max(0, Math.ceil(msRemaining / HOUR_MS));
        const daysRemaining = Math.max(0, Math.ceil(msRemaining / DAY_MS));

        const isTrialExpired = rawStatus === 'expired' || msRemaining <= 0;
        const isEndingSoon =
            !isTrialExpired &&
            hoursRemaining <= PREZISO_BILLING.endingSoonHoursThreshold;

        const state: StoreLifecycleState = isTrialExpired
            ? 'trial_expired'
            : isEndingSoon
              ? 'trial_ending_soon'
              : 'trial_active';

        return {
            tier: 'trial',
            state,
            isTrial: true,
            isSubscriber: false,
            isPayingSubscriber: false,
            isInGracePeriod: false,
            isOperational: !isTrialExpired,
            isExpired: isTrialExpired,
            isEndingSoon,
            baseEndsAt,
            graceEndsAt: null,
            effectiveAccessEndsAt: baseEndsAt,
            daysRemaining,
            hoursRemaining,
            graceDaysRemaining: 0,
            graceHoursRemaining: 0,
            effectivePriceUSD
        };
    }

    // =========================================================================
    // CASO 2: SUSCRIPTOR COMERCIAL (OTORGA 5 DÍAS DE GRACIA AL VENCER)
    // =========================================================================
    const fallbackDate = store?.trial_ends_at
        ? new Date(store.trial_ends_at)
        : new Date(nowMs);
    const baseEndsAt = store?.subscription_ends_at
        ? new Date(store.subscription_ends_at)
        : fallbackDate;

    const graceEndsAt = new Date(baseEndsAt.getTime() + GRACE_MS);
    const msUntilBaseEnd = baseEndsAt.getTime() - nowMs;
    const msUntilGraceEnd = graceEndsAt.getTime() - nowMs;

    // Si el Boss pausó manualmente la tienda (subscription_status === 'expired' y fecha en año 2000)
    // o si ya concluyeron los 5 días de gracia:
    const isManuallySuspended =
        rawStatus === 'expired' && baseEndsAt.getFullYear() <= 2005;

    if (isManuallySuspended || msUntilGraceEnd <= 0) {
        return {
            tier: 'subscriber',
            state: 'sub_expired',
            isTrial: false,
            isSubscriber: true,
            isPayingSubscriber: false,
            isInGracePeriod: false,
            isOperational: false,
            isExpired: true,
            isEndingSoon: false,
            baseEndsAt,
            graceEndsAt,
            effectiveAccessEndsAt: graceEndsAt,
            daysRemaining: 0,
            hoursRemaining: 0,
            graceDaysRemaining: 0,
            graceHoursRemaining: 0,
            effectivePriceUSD
        };
    }

    // Sub-estado A: Dentro de los 5 días de gracia (subscription_ends_at ya pasó, pero graceEndsAt aún no)
    if (msUntilBaseEnd <= 0 && msUntilGraceEnd > 0) {
        const graceHoursRemaining = Math.max(
            1,
            Math.ceil(msUntilGraceEnd / HOUR_MS)
        );
        const graceDaysRemaining = Math.max(
            1,
            Math.ceil(msUntilGraceEnd / DAY_MS)
        );
        const isGraceEndingSoon =
            graceHoursRemaining <= PREZISO_BILLING.endingSoonHoursThreshold;

        return {
            tier: 'subscriber',
            state: isGraceEndingSoon
                ? 'sub_grace_ending_soon'
                : 'sub_grace_period',
            isTrial: false,
            isSubscriber: true,
            isPayingSubscriber: true,
            isInGracePeriod: true,
            isOperational: true,
            isExpired: false,
            isEndingSoon: isGraceEndingSoon,
            baseEndsAt,
            graceEndsAt,
            effectiveAccessEndsAt: graceEndsAt,
            daysRemaining: 0,
            hoursRemaining: 0,
            graceDaysRemaining,
            graceHoursRemaining,
            effectivePriceUSD
        };
    }

    // Sub-estado B: Suscripción activa al día
    const hoursRemaining = Math.max(1, Math.ceil(msUntilBaseEnd / HOUR_MS));
    const daysRemaining = Math.max(1, Math.ceil(msUntilBaseEnd / DAY_MS));
    const isSubEndingSoon =
        hoursRemaining <= PREZISO_BILLING.endingSoonHoursThreshold;

    return {
        tier: 'subscriber',
        state: 'sub_active',
        isTrial: false,
        isSubscriber: true,
        isPayingSubscriber: true,
        isInGracePeriod: false,
        isOperational: true,
        isExpired: false,
        isEndingSoon: isSubEndingSoon,
        baseEndsAt,
        graceEndsAt,
        effectiveAccessEndsAt: graceEndsAt,
        daysRemaining,
        hoursRemaining,
        graceDaysRemaining: PREZISO_BILLING.gracePeriodDays,
        graceHoursRemaining: PREZISO_BILLING.gracePeriodDays * 24,
        effectivePriceUSD
    };
}
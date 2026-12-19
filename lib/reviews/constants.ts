// lib/reviews/constants.ts

export type ModerationMode = 'smart' | 'manual' | 'auto';
export type StoreVertical = 'retail' | 'restaurant' | 'services';
export type IncentiveDiscountType = 'percentage' | 'fixed_usd';

export interface ReviewIncentiveConfig {
    enabled: boolean;
    require_photo: boolean;
    discount_type: IncentiveDiscountType;
    discount_value: number;
    min_purchase_usd: number;
    expiry_days: number;
}

export interface StoreReviewsConfig {
    enabled: boolean;
    moderation_mode: ModerationMode;
    auto_approve_min_rating: number;
    moderate_photos: boolean;
    allow_public_link: boolean;
    incentive: ReviewIncentiveConfig;
}

export const DEFAULT_REVIEWS_CONFIG: StoreReviewsConfig = {
    enabled: true,
    moderation_mode: 'smart',
    auto_approve_min_rating: 4,
    moderate_photos: false,
    allow_public_link: true,
    incentive: {
        enabled: false,
        require_photo: false,
        discount_type: 'percentage',
        discount_value: 10,
        min_purchase_usd: 0,
        expiry_days: 15,
    },
};

export function normalizeReviewsConfig(raw: any): StoreReviewsConfig {
    const inc = raw?.incentive || {};
    return {
        enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_REVIEWS_CONFIG.enabled,
        moderation_mode: ['smart', 'manual', 'auto'].includes(raw?.moderation_mode)
            ? raw.moderation_mode
            : DEFAULT_REVIEWS_CONFIG.moderation_mode,
        auto_approve_min_rating:
            typeof raw?.auto_approve_min_rating === 'number' &&
            raw.auto_approve_min_rating >= 1 &&
            raw.auto_approve_min_rating <= 5
                ? raw.auto_approve_min_rating
                : DEFAULT_REVIEWS_CONFIG.auto_approve_min_rating,
        moderate_photos:
            typeof raw?.moderate_photos === 'boolean'
                ? raw.moderate_photos
                : DEFAULT_REVIEWS_CONFIG.moderate_photos,
        allow_public_link:
            typeof raw?.allow_public_link === 'boolean'
                ? raw.allow_public_link
                : DEFAULT_REVIEWS_CONFIG.allow_public_link,
        incentive: {
            enabled: typeof inc.enabled === 'boolean' ? inc.enabled : DEFAULT_REVIEWS_CONFIG.incentive.enabled,
            require_photo:
                typeof inc.require_photo === 'boolean'
                    ? inc.require_photo
                    : DEFAULT_REVIEWS_CONFIG.incentive.require_photo,
            discount_type: inc.discount_type === 'fixed_usd' ? 'fixed_usd' : 'percentage',
            discount_value:
                typeof inc.discount_value === 'number' && inc.discount_value > 0
                    ? inc.discount_value
                    : DEFAULT_REVIEWS_CONFIG.incentive.discount_value,
            min_purchase_usd:
                typeof inc.min_purchase_usd === 'number' && inc.min_purchase_usd >= 0
                    ? inc.min_purchase_usd
                    : DEFAULT_REVIEWS_CONFIG.incentive.min_purchase_usd,
            expiry_days:
                typeof inc.expiry_days === 'number' && inc.expiry_days >= 1 && inc.expiry_days <= 180
                    ? inc.expiry_days
                    : DEFAULT_REVIEWS_CONFIG.incentive.expiry_days,
        },
    };
}

export const QUICK_TAGS_BY_VERTICAL: Record<
    StoreVertical,
    { positive: string[]; constructive: string[] }
> = {
    retail: {
        positive: [
            'Excelente calidad',
            'Igual a la foto',
            'Talla exacta',
            'Empaque impecable',
            'Envío rápido',
            'Atención 10/10',
        ],
        constructive: [
            'Tardó en llegar',
            'Talla diferente',
            'Distinto a la foto',
            'Detalle en el empaque',
            'Calidad mejorable',
        ],
    },
    restaurant: {
        positive: [
            'Llegó caliente',
            'Sabor increíble',
            'Buena porción',
            'Entrega rápida',
            'Empaque impecable',
            'Repetiría sin duda',
        ],
        constructive: [
            'Llegó frío',
            'Tardó demasiado',
            'Porción pequeña',
            'Faltó un ingrediente',
            'Empaque derramado',
        ],
    },
    services: {
        positive: [
            'Muy profesional',
            'Puntualidad total',
            'Excelente resultado',
            'Trato impecable',
            'Superó expectativas',
        ],
        constructive: [
            'Retraso en la cita',
            'Comunicación mejorable',
            'Resultado diferente',
            'Precio elevado',
        ],
    },
};

export function getQuickTags(storeType: string | null | undefined, rating: number): string[] {
    const vertical: StoreVertical =
        storeType === 'restaurant' || storeType === 'services' ? storeType : 'retail';
    return rating >= 4
        ? QUICK_TAGS_BY_VERTICAL[vertical].positive
        : QUICK_TAGS_BY_VERTICAL[vertical].constructive;
}

/**
 * Formatea nombres públicos con privacidad editorial ("María Fernanda López" -> "María L.")
 */
export function formatPublicReviewerName(fullName: string | null | undefined): string {
    const cleaned = (fullName || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return 'Cliente Verificado';
    const parts = cleaned.split(' ');
    if (parts.length === 1) return parts[0].slice(0, 24);
    const firstName = parts[0].slice(0, 18);
    const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
    return `${firstName} ${lastInitial}.`;
}

/**
 * Etiqueta legible del incentivo para micro-copy y mensajes de WhatsApp
 */
export function formatIncentiveLabel(incentive: ReviewIncentiveConfig): string {
    if (!incentive.enabled) return '';
    return incentive.discount_type === 'fixed_usd'
        ? `$${Number(incentive.discount_value).toFixed(2)} de descuento`
        : `${Number(incentive.discount_value)}% de descuento`;
}

/**
 * Filtro ligero anti-spam / enlaces / lenguaje abusivo para proteger auto-aprobación
 */
const BLOCKED_PATTERNS: RegExp[] = [
    /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly)/i,
    /\b(estafa(?:dores?)?|mierda|maldit[oa]s?|put[oa]s?|coño|verga|maric[oa]n?|basura\s+total)\b/i,
];

export function requiresQuarantineByContent(text: string | null | undefined): boolean {
    if (!text) return false;
    const normalized = text.trim();
    if (!normalized) return false;
    return BLOCKED_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Genera el mensaje de WhatsApp optimizado para máxima tasa de apertura y respuesta
 */
export function buildWhatsAppReviewMessage(params: {
    customerName: string;
    storeName: string;
    storeType?: string | null;
    orderNumber: number;
    reviewUrl: string;
    incentive?: ReviewIncentiveConfig | null;
}): string {
    const firstName = (params.customerName || '').trim().split(' ')[0] || 'hola';
    const vertical = params.storeType || 'retail';

    const greeting =
        vertical === 'restaurant'
            ? `¡Hola ${firstName}! Esperamos que hayas disfrutado muchísimo tu pedido #${params.orderNumber} de *${params.storeName}*.`
            : vertical === 'services'
                ? `¡Hola ${firstName}! Gracias por confiar en *${params.storeName}* (Orden #${params.orderNumber}).`
                : `¡Hola ${firstName}! Esperamos que te encante tu pedido #${params.orderNumber} de *${params.storeName}*.`;

    const incentiveLine = params.incentive?.enabled
        ? params.incentive.require_photo
            ? `\n\nComo agradecimiento, al calificar y subir una foto real de tu pedido desbloqueas al instante un *cupón de ${formatIncentiveLabel(params.incentive)}* para tu próxima compra.`
            : `\n\nComo agradecimiento, al dejarnos tu opinión desbloqueas al instante un *cupón de ${formatIncentiveLabel(params.incentive)}* para tu próxima compra.`
        : '';

    return `${greeting}\n\n¿Nos regalarías 15 segundos para calificar tu experiencia? Tu opinión nos ayuda muchísimo:${incentiveLine}\n\n👉 ${params.reviewUrl}`;
}

export const RATING_LABELS: Record<number, string> = {
    1: 'Muy insatisfecho',
    2: 'Podría mejorar',
    3: 'Estuvo bien',
    4: 'Muy bueno',
    5: '¡Excelente!',
};
// lib/products/share.ts
import { formatUSD, formatVES } from '@/utils/currency';

export interface ProductShareUrlParams {
    storeSlug: string;
    productId: string | number;
}

/**
 * Construye la URL canónica limpia del producto (/p/[id]) respetando
 * el enrutamiento multi-tenant por subdominio de Preziso.
 */
export function buildProductShareUrl({ storeSlug, productId }: ProductShareUrlParams): string {
    const cleanSlug = (storeSlug || '').trim();
    const cleanId = String(productId).trim();

    if (typeof window === 'undefined') {
        return `https://${cleanSlug}.preziso.shop/p/${cleanId}`;
    }

    const { protocol, host, origin } = window.location;
    const normalizedHost = host.replace(/^www\./, '');

    // Si ya estamos dentro del subdominio de la tienda (ej: supleshop.preziso.shop o supleshop.localhost:3000)
    if (cleanSlug && normalizedHost.startsWith(`${cleanSlug}.`)) {
        return `${origin}/p/${cleanId}`;
    }

    // Fallback seguro en despliegues *.vercel.app donde no existen subdominios wildcard
    if (normalizedHost.endsWith('.vercel.app')) {
        return `${origin}/${cleanSlug}/p/${cleanId}`;
    }

    // Desde el panel admin (preziso.shop/admin/... o localhost:3000/admin/...)
    if (cleanSlug) {
        return `${protocol}//${cleanSlug}.${normalizedHost}/p/${cleanId}`;
    }

    return `${origin}/p/${cleanId}`;
}

/**
 * Construye una ficha comercial lista para enviar por WhatsApp desde el panel Admin,
 * incluyendo precio en USD, referencia en Bs a tasa oficial y enlace directo con OpenGraph.
 */
export function buildAdminProductWhatsAppMessage(params: {
    productName: string;
    storeName?: string;
    listPriceUsd: number;
    cashPriceUsd?: number;
    compareAtUsd?: number | null;
    activeRate?: number;
    rateLabel?: string;
    shareUrl: string;
    variantLabel?: string | null;
    isOutOfStock?: boolean;
}): string {
    const titleLine = params.variantLabel
        ? `*${params.productName}* (${params.variantLabel})`
        : `*${params.productName}*`;

    const lines: string[] = [titleLine];

    if (params.listPriceUsd > 0) {
        const compareSuffix =
            params.compareAtUsd && params.compareAtUsd > params.listPriceUsd
                ? ` ~(antes ${formatUSD(params.compareAtUsd)})~`
                : '';
        lines.push(`💵 Precio: *${formatUSD(params.listPriceUsd)}*${compareSuffix}`);

        if (params.activeRate && params.activeRate > 0) {
            const label = params.rateLabel || 'Ref. BCV';
            lines.push(`🇻🇪 ${label}: *${formatVES(params.listPriceUsd * params.activeRate)}*`);
        }

        if (
            params.cashPriceUsd &&
            params.cashPriceUsd > 0 &&
            params.cashPriceUsd < params.listPriceUsd - 0.01
        ) {
            lines.push(`✨ Pagando en divisas: *${formatUSD(params.cashPriceUsd)}*`);
        }
    }

    if (params.isOutOfStock) {
        lines.push(`⏳ Estado: Temporalmente agotado`);
    }

    lines.push('');
    lines.push(`👉 Ver fotos, detalles y pedir aquí:`);
    lines.push(params.shareUrl);

    return lines.join('\n');
}

/**
 * Copia texto al portapapeles con fallback para WebViews antiguos (WhatsApp/Instagram).
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

export type ShareProductOutcome = 'shared' | 'copied' | 'cancelled' | 'error';

/**
 * Comparte un producto usando la hoja nativa del dispositivo en móvil/PWA
 * y cae limpiamente a copia de enlace en escritorio.
 */
export async function shareOrCopyProduct(params: {
    productName: string;
    storeName?: string;
    priceUsd?: number;
    shareUrl: string;
    preferNativeShare?: boolean;
}): Promise<ShareProductOutcome> {
    const priceSuffix =
        params.priceUsd && params.priceUsd > 0 ? ` (${formatUSD(params.priceUsd)})` : '';
    const storeSuffix = params.storeName ? ` en ${params.storeName}` : '';
    const shareText = `Mira ${params.productName}${priceSuffix}${storeSuffix}`;

    const isTouchOrMobile =
        typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);

    const shouldTryNative =
        (params.preferNativeShare ?? isTouchOrMobile) &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function';

    if (shouldTryNative) {
        try {
            await navigator.share({
                title: params.productName,
                text: shareText,
                url: params.shareUrl,
            });
            return 'shared';
        } catch (err: any) {
            if (err?.name === 'AbortError') {
                return 'cancelled';
            }
            // Si el navegador rechaza navigator.share por cualquier otro motivo, caemos al portapapeles
        }
    }

    const copied = await copyTextToClipboard(params.shareUrl);
    return copied ? 'copied' : 'error';
}

/**
 * Intenta abrir la hoja nativa de apps del dispositivo en móvil/táctil (o si se fuerza).
 * Devuelve 'unsupported' en desktop o navegadores sin Web Share API para abrir nuestro Sheet visual.
 */
export async function tryNativeShareProduct(params: {
    productName: string;
    storeName?: string;
    priceUsd?: number;
    shareUrl: string;
    forceNative?: boolean;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
    const isTouchOrMobile =
        typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);

    const hasWebShare =
        typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    if (!hasWebShare || (!params.forceNative && !isTouchOrMobile)) {
        return 'unsupported';
    }

    const priceSuffix =
        params.priceUsd && params.priceUsd > 0 ? ` (${formatUSD(params.priceUsd)})` : '';
    const storeSuffix = params.storeName ? ` en ${params.storeName}` : '';

    try {
        await navigator.share({
            title: params.productName,
            text: `Mira ${params.productName}${priceSuffix}${storeSuffix}`,
            url: params.shareUrl,
        });
        return 'shared';
    } catch (err: any) {
        if (err?.name === 'AbortError') return 'cancelled';
        return 'unsupported';
    }
}
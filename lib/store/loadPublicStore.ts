// lib/store/loadPublicStore.ts
import type React from 'react';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { createPublicCachedClient } from '@/utils/supabaseServer';

export const createUncachedPublicClient = () =>
    createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false } }
    );

export const getStoreData = cache(async (slug: string) => {
    // 🛡️ ESCUDO ANTI-ARCHIVOS FANTASMA Y BOTS
    if (!slug || slug.includes('.')) return null;

    const supabase = createPublicCachedClient([`store-${slug}`]);
    const { data } = await supabase
        .from('stores')
        .select('*, payment_config, shipping_config, theme_config')
        .eq('slug', slug)
        .maybeSingle();
    return data;
});

export async function getLiveStoreData(slug: string) {
    if (!slug || slug.includes('.')) return null;

    const supabase = createUncachedPublicClient();
    const { data } = await supabase
        .from('stores')
        .select('*, payment_config, shipping_config, theme_config')
        .eq('slug', slug)
        .maybeSingle();
    return data;
}

/**
 * Consulta ultra-ligera cacheada de un producto individual para construir
 * metadatos OpenGraph ricos (WhatsApp, Instagram, Telegram, Facebook).
 */
export const getPublicProductForMetadata = cache(
    async (
        store: { id: string; user_id: string; slug: string },
        rawProductId: string | undefined | null
    ) => {
        if (!rawProductId || !/^\d+$/.test(String(rawProductId).trim())) {
            return null;
        }
        const numericId = Number(rawProductId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return null;

        const supabase = createPublicCachedClient([`store-${store.slug}`, `store-${store.id}`]);
        const { data } = await supabase
            .from('products')
           .select(
                'id, name, description, image_url, usd_cash_price, usd_penalty, compare_at_usd, wholesale_active, wholesale_price_usd, wholesale_discount_pct, wholesale_min_qty, catalog_visibility, rating_avg, rating_count, status'
            )
            .eq('id', numericId)
            .eq('user_id', store.user_id)
            .eq('status', 'active')
            .maybeSingle();

        return data || null;
    }
);

export function getStoreThemeShell(store: any) {
    const theme = store?.theme_config || {};
    const colors = theme.colors || {};
    const isRestaurant = store?.store_type === 'restaurant';

    const dbBackground = colors.background || (isRestaurant ? '#fafafa' : '#ffffff');
    const bgHex = dbBackground.toLowerCase();
    const isDark = bgHex !== '#ffffff' && bgHex !== '#fafafa' && bgHex !== '#f8f9fa';

    const themeVariables = {
        '--store-background': dbBackground,
        '--store-surface': colors.surface || '#FFFFFF',
        '--store-border': colors.border || (isRestaurant ? 'transparent' : '#E4E4E7'),
        '--store-text-main': colors.text_main || '#000000',
        '--store-primary': colors.primary || '#000000',
    } as React.CSSProperties;

    return { isDark, themeVariables };
}

export async function loadPublicStorePayload(store: any, isPreview: boolean) {
    const supabase = isPreview
        ? createUncachedPublicClient()
        : createPublicCachedClient([`store-${store.slug}`, `store-${store.id}`]);

    const [productsResponse, ratesResponse, promotionsResponse, collectionsResponse] =
        await Promise.all([
            supabase
                .from('products')
                .select(`
                    *,
                    product_variants(*),
                    product_modifier_groups(
                        display_order,
                        modifier_groups(
                            *,
                            modifier_options(*)
                        )
                    )
                `)
                .eq('user_id', store.user_id)
                .eq('status', 'active')
                .order('display_order', { ascending: true })
                .order('created_at', { ascending: false }),

            supabase.from('app_config').select('*').eq('id', 1).single(),
            supabase.from('promotions').select('*').eq('store_id', store.id).eq('is_active', true),
            supabase
                .from('collections')
                .select('*, collection_items(*)')
                .eq('store_id', store.id)
                .eq('is_active', true)
                .order('display_order', { ascending: true }),
        ]);

    if (productsResponse.error) {
        console.error('🚨 ERROR DE PRODUCTOS SUPABASE:', productsResponse.error);
    }

    const resolvedGoogleMapsKey =
        ratesResponse.data?.google_maps_api_key ||
        process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
        '';

    const storeWithMapsKey = {
        ...store,
        google_maps_api_key: resolvedGoogleMapsKey,
    };

    // 🛡️ ESCUDO ARITMÉTICO EN RAM PARA TASA EUR
    const rawUsd = Number(ratesResponse.data?.usd_rate || 0);
    const rawEur = Number(ratesResponse.data?.eur_rate || 0);
    const safeEur =
        rawEur > 0.9 && rawEur < 10
            ? Number((rawEur * 1000).toFixed(4))
            : rawUsd > 0 && rawEur < rawUsd * 0.85
                ? Number((rawUsd * 1.1193).toFixed(4))
                : rawEur;

    // 🛡️ SANITIZACIÓN CONFIDENCIAL EN RAM (Jamás exponer cost_usd ni override_cost_usd)
    const sanitizedProducts = (productsResponse.data || []).map((prod: any) => {
        const { cost_usd, ...safeProduct } = prod;
        if (Array.isArray(safeProduct.product_variants)) {
            safeProduct.product_variants = safeProduct.product_variants.map((v: any) => {
                const { override_cost_usd, ...safeVariant } = v;
                return safeVariant;
            });
        }
        return safeProduct;
    });

    return {
        store: storeWithMapsKey,
        products: sanitizedProducts,
        rates: ratesResponse.data
            ? { ...ratesResponse.data, usd_rate: rawUsd, eur_rate: safeEur }
            : { usd_rate: 0, eur_rate: 0 },
        promotions: promotionsResponse.data || [],
        collections: collectionsResponse.data || [],
    };
}
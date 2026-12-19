import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { AlertCircle, Clock, CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import {
    normalizeReviewsConfig,
    formatPublicReviewerName,
    formatIncentiveLabel,
} from '@/lib/reviews/constants';
import MagicReviewClient, { ReviewableOrderItem } from '@/components/reviews/MagicReviewClient';
import CopyCouponButton from '@/components/reviews/CopyCouponButton';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface PageProps {
    params: Promise<{
        slug: string;
        token: string;
    }>;
}

const COMBO_REGEX = /\[Combo:\s*([^\](]+?)(?:\s*\(x(\d+)\))?\]/i;

function sanitizeVariantLabel(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const cleaned = raw
        .replace(COMBO_REGEX, '')
        .replace(/^[•\s-]+|[•\s-]+$/g, '')
        .trim();
    if (!cleaned || cleaned.toUpperCase() === 'N/A') return null;
    return cleaned.slice(0, 72);
}

/**
 * OpenGraph Dinámico: convierte el enlace compartido en WhatsApp en una tarjeta
 * profesional con el nombre y logo de la tienda (maximiza tasa de clics).
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { slug } = await params;

    const { data: store } = await supabaseAdmin
        .from('stores')
        .select('name, logo_url, store_type, reviews_config')
        .eq('slug', slug)
        .maybeSingle();

    if (!store) {
        return {
            title: 'Califica tu experiencia · Preziso',
        };
    }

    const config = normalizeReviewsConfig(store.reviews_config);
    const incentiveText = config.incentive.enabled
        ? ` y desbloquea ${formatIncentiveLabel(config.incentive)} en tu próxima compra.`
        : '. Tu opinión ayuda a otros compradores.';

    const title = `Califica tu pedido en ${store.name}`;
    const description = `Cuéntanos en 15 segundos cómo fue tu experiencia${incentiveText}`;

    return {
        title,
        description,
        robots: { index: false, follow: false },
        openGraph: {
            title,
            description,
            ...(store.logo_url ? { images: [{ url: store.logo_url }] } : {}),
        },
    };
}

export default async function MagicReviewPage({ params }: PageProps) {
    const { slug, token } = await params;

    // 1. Cargar contexto editorial de la tienda
    const { data: store, error: storeErr } = await supabaseAdmin
        .from('stores')
        .select('id, slug, name, logo_url, store_type, theme_config, reviews_config')
        .eq('slug', slug)
        .single();

    if (storeErr || !store) {
        notFound();
    }

    const reviewsConfig = normalizeReviewsConfig(store.reviews_config);
    const primaryColor = store.theme_config?.colors?.primary || '#09090b';
    const primaryText = store.theme_config?.colors?.primary_text || '#ffffff';

    if (!reviewsConfig.enabled) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-11 h-11 mx-auto rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">
                        <AlertCircle className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-neutral-950 tracking-tight">
                            Reseñas pausadas temporalmente
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            {store.name} no está recibiendo calificaciones en este momento.
                        </p>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center gap-1.5 w-full h-11 rounded-xl text-xs font-semibold transition-all active:scale-95"
                        style={{ backgroundColor: primaryColor, color: primaryText }}
                    >
                        <span>Visitar {store.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </main>
        );
    }

    // 2. Validar invitación con aislamiento estricto por store_id
    const { data: invitation } = await supabaseAdmin
        .from('review_invitations')
        .select(
            'id, order_id, short_code, customer_name, expires_at, opened_at, completed_at, issued_coupon_id'
        )
        .eq('short_code', token)
        .eq('store_id', store.id)
        .maybeSingle();

    if (!invitation) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-11 h-11 mx-auto rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">
                        <AlertCircle className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-neutral-950 tracking-tight">
                            Enlace no disponible
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Este enlace de calificación no existe o pertenece a otro comercio.
                        </p>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center gap-1.5 w-full h-11 rounded-xl text-xs font-semibold transition-all active:scale-95"
                        style={{ backgroundColor: primaryColor, color: primaryText }}
                    >
                        <span>Ir a {store.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </main>
        );
    }

    // 3. Si ya completó su reseña, mostrar agradecimiento + rescatar su cupón si tiene uno activo
    if (invitation.completed_at) {
        let coupon: {
            code: string;
            discount_type: string;
            discount_value: number;
            expires_at: string | null;
            uses_count: number;
            max_uses: number | null;
        } | null = null;

        if (invitation.issued_coupon_id) {
            const { data: c } = await supabaseAdmin
                .from('store_coupons')
                .select('code, discount_type, discount_value, expires_at, uses_count, max_uses')
                .eq('id', invitation.issued_coupon_id)
                .maybeSingle();
            if (c) coupon = c;
        }

        const couponStillUsable =
            coupon &&
            (coupon.max_uses === null || coupon.uses_count < coupon.max_uses) &&
            (!coupon.expires_at || new Date(coupon.expires_at) > new Date());

        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200/60 flex items-center justify-center text-emerald-700">
                        <CheckCircle2 className="w-6 h-6 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            Reseña Registrada
                        </p>
                        <h1 className="text-lg font-black text-neutral-950 tracking-tight">
                            ¡Gracias por tu opinión!
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Ya recibimos tu calificación para este pedido en {store.name}.
                        </p>
                    </div>

                 {couponStillUsable && coupon && (
                        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-3">
                            <div className="inline-flex items-center gap-1 text-[10px] font-mono font-medium uppercase tracking-widest text-emerald-700">
                                <Sparkles className="w-3 h-3" />
                                <span>Tu cupón sigue disponible</span>
                            </div>

                            <div className="py-2 px-3 rounded-xl bg-white border border-dashed border-neutral-300">
                                <p className="text-lg font-mono font-black tracking-wider text-neutral-950 select-all">
                                    {coupon.code}
                                </p>
                            </div>

                            <CopyCouponButton code={coupon.code} />

                            <p className="text-[11px] text-neutral-500">
                                {coupon.discount_type === 'fixed_usd'
                                    ? `$${Number(coupon.discount_value).toFixed(2)} OFF`
                                    : `${Number(coupon.discount_value)}% OFF`}{' '}
                                en tu próxima compra
                                {coupon.expires_at
                                    ? ` · Válido hasta ${new Date(coupon.expires_at).toLocaleDateString('es-VE')}`
                                    : ''}
                            </p>
                        </div>
                    )}

                    <Link
                        href="/"
                        className="inline-flex items-center justify-center gap-1.5 w-full h-11 rounded-xl text-xs font-semibold transition-all active:scale-95"
                        style={{ backgroundColor: primaryColor, color: primaryText }}
                    >
                        <span>Volver a {store.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </main>
        );
    }

    // 4. Comprobar expiración
    if (new Date(invitation.expires_at) < new Date()) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-11 h-11 mx-auto rounded-full bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-700">
                        <Clock className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-neutral-950 tracking-tight">
                            Enlace expirado
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            El plazo para calificar este pedido ya venció. Gracias por comprar en {store.name}.
                        </p>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center gap-1.5 w-full h-11 rounded-xl text-xs font-semibold transition-all active:scale-95"
                        style={{ backgroundColor: primaryColor, color: primaryText }}
                    >
                        <span>Explorar catálogo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </main>
        );
    }

    // 5. Registrar primera apertura (métrica de embudo silenciosa)
    if (!invitation.opened_at) {
        await supabaseAdmin
            .from('review_invitations')
            .update({ opened_at: new Date().toISOString() })
            .eq('id', invitation.id);
    }

    // 6. Cargar número de pedido y artículos exactos comprados (deduplicados por product_id)
    const [{ data: order }, { data: rawOrderItems }] = await Promise.all([
        supabaseAdmin
            .from('orders')
            .select('order_number')
            .eq('id', invitation.order_id)
            .single(),
        supabaseAdmin
            .from('order_items')
            .select(
                'product_id, product_name, variant_id, variant_info, products(id, name, image_url), product_variants(id, variant_image)'
            )
            .eq('order_id', invitation.order_id),
    ]);

    const itemMap = new Map<number, ReviewableOrderItem>();
    for (const row of rawOrderItems || []) {
        if (row.product_id === null || row.product_id === undefined) continue;
        const pid = Number(row.product_id);
        const prod = Array.isArray(row.products) ? row.products[0] : row.products;
        const variant = Array.isArray(row.product_variants)
            ? row.product_variants[0]
            : row.product_variants;

        // Ignorar productos que ya fueron eliminados físicamente del catálogo
        if (!prod) continue;

        const cleanVariant = sanitizeVariantLabel(row.variant_info);
        if (!itemMap.has(pid)) {
            itemMap.set(pid, {
                productId: pid,
                productName: prod.name || row.product_name || 'Artículo',
                imageUrl: variant?.variant_image || prod.image_url || null,
                variantId: row.variant_id || null,
                variantLabel: cleanVariant,
            });
        } else if (cleanVariant) {
            const existing = itemMap.get(pid)!;
            if (existing.variantLabel && !existing.variantLabel.includes(cleanVariant)) {
                existing.variantLabel = `${existing.variantLabel} · ${cleanVariant}`.slice(0, 72);
            } else if (!existing.variantLabel) {
                existing.variantLabel = cleanVariant;
            }
        }
    }

    const reviewableItems = Array.from(itemMap.values());

    if (reviewableItems.length === 0) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-11 h-11 mx-auto rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">
                        <AlertCircle className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-neutral-950 tracking-tight">
                            Sin artículos disponibles
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Los artículos de este pedido ya no forman parte del catálogo activo de {store.name}.
                        </p>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center gap-1.5 w-full h-11 rounded-xl text-xs font-semibold transition-all active:scale-95"
                        style={{ backgroundColor: primaryColor, color: primaryText }}
                    >
                        <span>Ver novedades</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </main>
        );
    }

    return (
        <MagicReviewClient
            shortCode={invitation.short_code}
            orderNumber={order?.order_number || 0}
            defaultDisplayName={formatPublicReviewerName(invitation.customer_name)}
            firstName={(invitation.customer_name || '').trim().split(' ')[0] || ''}
            store={{
                name: store.name,
                slug: store.slug,
                logoUrl: store.logo_url || null,
                storeType: store.store_type || 'retail',
                primaryColor,
                primaryText,
            }}
            incentive={reviewsConfig.incentive}
            items={reviewableItems}
        />
    );
}
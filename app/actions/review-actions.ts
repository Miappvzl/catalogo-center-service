'use server';

import crypto from 'crypto';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import {
    normalizeReviewsConfig,
    formatPublicReviewerName,
    requiresQuarantineByContent,
    StoreReviewsConfig,
    ReviewIncentiveConfig,
} from '@/lib/reviews/constants';
import { triggerReviewNotification } from '@/utils/notificationTriggers';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const SHORT_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
const COUPON_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateRandomToken(alphabet: string, length: number): string {
    const bytes = crypto.randomBytes(length);
    let result = '';
    for (let i = 0; i < length; i++) {
        result += alphabet[bytes[i] % alphabet.length];
    }
    return result;
}

async function getAuthenticatedMerchantStore() {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
            },
        }
    );

    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
        return { error: 'Sesión no autorizada.', store: null };
    }

    const { data: store, error: storeError } = await supabaseAdmin
        .from('stores')
        .select('id, slug, name, store_type, reviews_config')
        .eq('user_id', user.id)
        .single();

    if (storeError || !store) {
        return { error: 'No se encontró la tienda asociada a tu cuenta.', store: null };
    }

    return { error: null, store };
}

export interface OrderInvitationSummary {
    exists: boolean;
    shortCode: string | null;
    sentAt: string | null;
    openedAt: string | null;
    completedAt: string | null;
    reviewsCount: number;
    issuedCouponCode: string | null;
    incentive: ReviewIncentiveConfig;
    storeName: string;
    storeSlug: string;
    storeType: string;
}

/**
 * Consulta ligera para el Drawer de Pedidos: muestra si ya se solicitó o completó la reseña.
 */
export async function getOrderReviewStatusAction(orderId: string): Promise<{
    success: boolean;
    data?: OrderInvitationSummary;
    error?: string;
}> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        const config = normalizeReviewsConfig(store.reviews_config);

        const { data: invitation } = await supabaseAdmin
            .from('review_invitations')
            .select('id, short_code, sent_at, opened_at, completed_at, issued_coupon_id')
            .eq('store_id', store.id)
            .eq('order_id', orderId)
            .maybeSingle();

        if (!invitation) {
            return {
                success: true,
                data: {
                    exists: false,
                    shortCode: null,
                    sentAt: null,
                    openedAt: null,
                    completedAt: null,
                    reviewsCount: 0,
                    issuedCouponCode: null,
                    incentive: config.incentive,
                    storeName: store.name,
                    storeSlug: store.slug,
                    storeType: store.store_type || 'retail',
                },
            };
        }

        const [{ count: reviewsCount }, couponRes] = await Promise.all([
            supabaseAdmin
                .from('product_reviews')
                .select('id', { count: 'exact', head: true })
                .eq('invitation_id', invitation.id),
            invitation.issued_coupon_id
                ? supabaseAdmin
                    .from('store_coupons')
                    .select('code')
                    .eq('id', invitation.issued_coupon_id)
                    .maybeSingle()
                : Promise.resolve({ data: null }),
        ]);

        return {
            success: true,
            data: {
                exists: true,
                shortCode: invitation.short_code,
                sentAt: invitation.sent_at,
                openedAt: invitation.opened_at,
                completedAt: invitation.completed_at,
                reviewsCount: reviewsCount || 0,
                issuedCouponCode: couponRes?.data?.code || null,
                incentive: config.incentive,
                storeName: store.name,
                storeSlug: store.slug,
                storeType: store.store_type || 'retail',
            },
        };
    } catch (err: any) {
        console.error('Error en getOrderReviewStatusAction:', err);
        return { success: false, error: 'No se pudo consultar el estado de reseña.' };
    }
}

/**
 * Crea (o recupera idempotentemente) el Enlace Mágico de Reseña para un pedido específico.
 * Aislamiento multi-tenant estricto por sesión autenticada del dueño.
 */
export async function getOrCreateOrderReviewInvitationAction(orderId: string): Promise<{
    success: boolean;
    data?: {
        shortCode: string;
        alreadyCompleted: boolean;
        storeName: string;
        storeSlug: string;
        storeType: string;
        orderNumber: number;
        customerName: string;
        customerPhone: string | null;
        incentive: ReviewIncentiveConfig;
        sentAt: string;
    };
    error?: string;
}> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        const config = normalizeReviewsConfig(store.reviews_config);
        if (!config.enabled) {
            return {
                success: false,
                error: 'El sistema de reseñas está desactivado en tu tienda.',
            };
        }

        // 1. Verificar pertenencia real del pedido y que tenga artículos reseñables
        const { data: order, error: orderErr } = await supabaseAdmin
            .from('orders')
            .select('id, order_number, status, customer_name, customer_phone, order_items(product_id)')
            .eq('id', orderId)
            .eq('store_id', store.id)
            .single();

        if (orderErr || !order) {
            return { success: false, error: 'Pedido no encontrado en tu tienda.' };
        }

        if (order.status === 'cancelled' || order.status === 'quote') {
            return {
                success: false,
                error: 'Solo puedes solicitar reseñas en pedidos confirmados o entregados.',
            };
        }

        const validItems = (order.order_items || []).filter((it: any) => it.product_id !== null);
        if (validItems.length === 0) {
            return {
                success: false,
                error: 'Este pedido no tiene artículos del catálogo vinculados para calificar.',
            };
        }

        const nowISO = new Date().toISOString();

        // 2. Comprobar si ya existe invitación para este pedido (idempotencia)
        const { data: existing } = await supabaseAdmin
            .from('review_invitations')
            .select('id, short_code, completed_at, expires_at')
            .eq('order_id', order.id)
            .eq('store_id', store.id)
            .maybeSingle();

        if (existing) {
            // Si aún no está completada y había expirado, extendemos vigencia 45 días al reenviar
            const isExpired = new Date(existing.expires_at) < new Date();
            const updatePayload: Record<string, any> = { sent_at: nowISO };
            if (!existing.completed_at && isExpired) {
                updatePayload.expires_at = new Date(Date.now() + 45 * 86400 * 1000).toISOString();
            }

            await supabaseAdmin
                .from('review_invitations')
                .update(updatePayload)
                .eq('id', existing.id);

            return {
                success: true,
                data: {
                    shortCode: existing.short_code,
                    alreadyCompleted: Boolean(existing.completed_at),
                    storeName: store.name,
                    storeSlug: store.slug,
                    storeType: store.store_type || 'retail',
                    orderNumber: order.order_number,
                    customerName: order.customer_name || 'Cliente',
                    customerPhone: order.customer_phone || null,
                    incentive: config.incentive,
                    sentAt: nowISO,
                },
            };
        }

        // 3. Crear nueva invitación con código corto criptográfico (reintento ante colisión)
        let createdShortCode: string | null = null;

        for (let attempt = 0; attempt < 5; attempt++) {
            const candidate = generateRandomToken(SHORT_CODE_ALPHABET, 8);
            const { data: inserted, error: insErr } = await supabaseAdmin
                .from('review_invitations')
                .insert({
                    store_id: store.id,
                    order_id: order.id,
                    short_code: candidate,
                    customer_name: order.customer_name || 'Cliente Verificado',
                    customer_phone: order.customer_phone || null,
                    sent_at: nowISO,
                })
                .select('short_code')
                .single();

            if (!insErr && inserted) {
                createdShortCode = inserted.short_code;
                break;
            }
            if (insErr && insErr.code !== '23505') {
                throw insErr;
            }
        }

        if (!createdShortCode) {
            return { success: false, error: 'No se pudo generar un código único. Intenta nuevamente.' };
        }

        return {
            success: true,
            data: {
                shortCode: createdShortCode,
                alreadyCompleted: false,
                storeName: store.name,
                storeSlug: store.slug,
                storeType: store.store_type || 'retail',
                orderNumber: order.order_number,
                customerName: order.customer_name || 'Cliente',
                customerPhone: order.customer_phone || null,
                incentive: config.incentive,
                sentAt: nowISO,
            },
        };
    } catch (err: any) {
        console.error('Error en getOrCreateOrderReviewInvitationAction:', err);
        return { success: false, error: 'No se pudo generar el enlace de reseña.' };
    }
}

/**
 * Emite una Signed Upload URL efímera para subir fotos UGC comprimidas en el navegador.
 * Previene abuso de Storage: exige shortCode válido, vigente, no completado y producto perteneciente a la orden.
 */
export async function createReviewPhotoUploadUrlAction(params: {
    shortCode: string;
    productId: number;
    fileExt?: string;
}): Promise<{
    success: boolean;
    data?: {
        path: string;
        token: string;
        signedUrl: string;
        publicUrl: string;
    };
    error?: string;
}> {
    try {
        const cleanCode = (params.shortCode || '').trim();
        const productId = Number(params.productId);
        const rawExt = (params.fileExt || 'jpg').toLowerCase().replace('.', '');
        const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';

        if (!cleanCode || !Number.isFinite(productId)) {
            return { success: false, error: 'Parámetros de subida inválidos.' };
        }

        const { data: invitation } = await supabaseAdmin
            .from('review_invitations')
            .select('id, store_id, order_id, expires_at, completed_at')
            .eq('short_code', cleanCode)
            .maybeSingle();

        if (!invitation) {
            return { success: false, error: 'Enlace de reseña inválido.' };
        }
        if (invitation.completed_at) {
            return { success: false, error: 'Esta reseña ya fue enviada.' };
        }
        if (new Date(invitation.expires_at) < new Date()) {
            return { success: false, error: 'Este enlace ha expirado.' };
        }

        // Confirmar que el producto pertenece realmente al pedido
        const { data: orderItem } = await supabaseAdmin
            .from('order_items')
            .select('id')
            .eq('order_id', invitation.order_id)
            .eq('product_id', productId)
            .limit(1)
            .maybeSingle();

        if (!orderItem) {
            return { success: false, error: 'El artículo no corresponde a este pedido.' };
        }

        const randomSuffix = generateRandomToken(SHORT_CODE_ALPHABET, 6);
        const path = `${invitation.store_id}/${productId}/${Date.now()}-${randomSuffix}.${safeExt}`;

        const { data: signedData, error: signErr } = await supabaseAdmin.storage
            .from('review-media')
            .createSignedUploadUrl(path);

        if (signErr || !signedData) {
            throw signErr || new Error('No se pudo firmar la subida.');
        }

        const { data: publicUrlData } = supabaseAdmin.storage
            .from('review-media')
            .getPublicUrl(path);

        return {
            success: true,
            data: {
                path: signedData.path,
                token: signedData.token,
                signedUrl: signedData.signedUrl,
                publicUrl: publicUrlData.publicUrl,
            },
        };
    } catch (err: any) {
        console.error('Error en createReviewPhotoUploadUrlAction:', err);
        return { success: false, error: 'No se pudo autorizar la subida de la imagen.' };
    }
}

export interface ReviewSubmissionItem {
    productId: number;
    variantId?: string | null;
    variantLabel?: string | null;
    rating: number;
    quickTags: string[];
    comment?: string;
    mediaUrls?: Array<{ url: string; width?: number; height?: number }>;
}

export interface IssuedCouponResult {
    code: string;
    discountType: 'percentage' | 'fixed_usd';
    discountValue: number;
    minPurchaseUsd: number;
    expiresAt: string;
}

/**
 * Procesa el envío de reseñas desde el Enlace Mágico con seguridad Zero-Trust:
 * - Verifica propiedad real de los artículos comprados en el pedido
 * - Aplica la política Híbrida "Escudo de Recuperación"
 * - Genera cupón único de 1 solo uso si el incentivo está activo y cumplido
 * - Dispara notificación In-App y Web Push al dueño
 */
export async function submitVerifiedOrderReviewsAction(payload: {
    shortCode: string;
    displayName?: string;
    items: ReviewSubmissionItem[];
}): Promise<{
    success: boolean;
    alreadyCompleted?: boolean;
    submittedCount?: number;
    approvedCount?: number;
    pendingCount?: number;
    coupon?: IssuedCouponResult | null;
    photoRequiredForCouponNotMet?: boolean;
    error?: string;
}> {
    try {
        const cleanCode = (payload.shortCode || '').trim();
        if (!cleanCode || !Array.isArray(payload.items) || payload.items.length === 0) {
            return { success: false, error: 'Califica al menos un artículo para continuar.' };
        }

        // 1. Cargar invitación + tienda + pedido
        const { data: invitation, error: invErr } = await supabaseAdmin
            .from('review_invitations')
            .select(
                'id, store_id, order_id, customer_name, customer_phone, expires_at, completed_at, issued_coupon_id'
            )
            .eq('short_code', cleanCode)
            .maybeSingle();

        if (invErr || !invitation) {
            return { success: false, error: 'Este enlace de reseña no existe o no es válido.' };
        }

        // Idempotencia: si ya se completó, devolvemos su cupón (si existe) sin error brusco
        if (invitation.completed_at) {
            let existingCoupon: IssuedCouponResult | null = null;
            if (invitation.issued_coupon_id) {
                const { data: c } = await supabaseAdmin
                    .from('store_coupons')
                    .select('code, discount_type, discount_value, min_purchase_usd, expires_at')
                    .eq('id', invitation.issued_coupon_id)
                    .maybeSingle();
                if (c) {
                    existingCoupon = {
                        code: c.code,
                        discountType: c.discount_type as 'percentage' | 'fixed_usd',
                        discountValue: Number(c.discount_value),
                        minPurchaseUsd: Number(c.min_purchase_usd || 0),
                        expiresAt: c.expires_at,
                    };
                }
            }
            return {
                success: true,
                alreadyCompleted: true,
                coupon: existingCoupon,
            };
        }

        if (new Date(invitation.expires_at) < new Date()) {
            return { success: false, error: 'Este enlace de reseña ha expirado.' };
        }

        const [{ data: store }, { data: order }, { data: orderItems }] = await Promise.all([
            supabaseAdmin
                .from('stores')
                .select('id, slug, name, store_type, reviews_config')
                .eq('id', invitation.store_id)
                .single(),
            supabaseAdmin
                .from('orders')
                .select('id, order_number, customer_id')
                .eq('id', invitation.order_id)
                .single(),
            supabaseAdmin
                .from('order_items')
                .select('product_id, product_name, variant_id, variant_info')
                .eq('order_id', invitation.order_id),
        ]);

        if (!store || !order) {
            return { success: false, error: 'No se pudo validar el comercio o el pedido.' };
        }

        const config: StoreReviewsConfig = normalizeReviewsConfig(store.reviews_config);
        const allowedProductMap = new Map<
            number,
            { productName: string; variantId: string | null }
        >();

        (orderItems || []).forEach((oi: any) => {
            if (oi.product_id !== null && oi.product_id !== undefined) {
                const pid = Number(oi.product_id);
                if (!allowedProductMap.has(pid)) {
                    allowedProductMap.set(pid, {
                        productName: oi.product_name || 'Producto',
                        variantId: oi.variant_id || null,
                    });
                }
            }
        });

        const publicDisplayName =
            payload.displayName && payload.displayName.trim().length >= 2
                ? payload.displayName.trim().slice(0, 36)
                : formatPublicReviewerName(invitation.customer_name);

        const allowedStoragePrefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/review-media/${store.id}/`;

        // 2. Sanitizar, deduplicar y evaluar Política de Moderación por cada artículo
        const seenProducts = new Set<number>();
        const rowsToInsert: Array<Record<string, any>> = [];
        let anyPhotoIncluded = false;
        let lowestRatingItem: {
            rating: number;
            status: 'pending' | 'approved' | 'hidden';
            productName: string;
            hasPhoto: boolean;
        } | null = null;

        for (const item of payload.items) {
            const pid = Number(item.productId);
            if (!allowedProductMap.has(pid) || seenProducts.has(pid)) continue;
            seenProducts.add(pid);

            const rating = Math.round(Number(item.rating));
            if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;

            const cleanComment = (item.comment || '').trim().slice(0, 1200) || null;
            const cleanTags = Array.isArray(item.quickTags)
                ? Array.from(
                    new Set(
                        item.quickTags
                            .map((t) => String(t).trim().slice(0, 48))
                            .filter(Boolean)
                    )
                ).slice(0, 6)
                : [];

            // Validar que las URLs de fotos pertenezcan estrictamente al bucket y tienda de este comercio
            const cleanMedia = Array.isArray(item.mediaUrls)
                ? item.mediaUrls
                    .filter(
                        (m) =>
                            m &&
                            typeof m.url === 'string' &&
                            m.url.startsWith(allowedStoragePrefix)
                    )
                    .slice(0, 3)
                    .map((m) => ({
                        url: m.url,
                        ...(typeof m.width === 'number' ? { width: m.width } : {}),
                        ...(typeof m.height === 'number' ? { height: m.height } : {}),
                    }))
                : [];

            const hasPhoto = cleanMedia.length > 0;
            if (hasPhoto) anyPhotoIncluded = true;

            // Motor Híbrido "Escudo de Recuperación"
            let status: 'pending' | 'approved' = 'pending';
            let moderationReason: string | null = null;

            if (requiresQuarantineByContent(cleanComment)) {
                status = 'pending';
                moderationReason = 'content_filter';
            } else if (config.moderation_mode === 'manual') {
                status = 'pending';
                moderationReason = 'manual_mode';
            } else if (config.moderate_photos && hasPhoto) {
                status = 'pending';
                moderationReason = 'photo_review';
            } else if (config.moderation_mode === 'auto') {
                status = 'approved';
                moderationReason = null;
            } else {
                // Modo 'smart' (Recomendado): 4★–5★ verificadas se publican al instante; 1★–3★ a cuarentena
                if (rating >= config.auto_approve_min_rating) {
                    status = 'approved';
                    moderationReason = null;
                } else {
                    status = 'pending';
                    moderationReason = 'recovery_shield_low_rating';
                }
            }

            const orderItemMeta = allowedProductMap.get(pid)!;

            rowsToInsert.push({
                store_id: store.id,
                product_id: pid,
                variant_id: item.variantId || orderItemMeta.variantId || null,
                variant_label: item.variantLabel ? item.variantLabel.trim().slice(0, 80) : null,
                order_id: order.id,
                invitation_id: invitation.id,
                customer_id: order.customer_id || null,
                customer_name: publicDisplayName,
                rating,
                quick_tags: cleanTags,
                comment: cleanComment,
                media_urls: cleanMedia,
                is_verified_purchase: true,
                source: 'magic_link',
                status,
                moderation_reason: moderationReason,
            });

            if (!lowestRatingItem || rating < lowestRatingItem.rating) {
                lowestRatingItem = {
                    rating,
                    status,
                    productName: orderItemMeta.productName,
                    hasPhoto,
                };
            }
        }

        if (rowsToInsert.length === 0) {
            return { success: false, error: 'Selecciona una calificación válida (1 a 5 estrellas).' };
        }

      // 3. Insertar reseñas respetando el índice único parcial (el Trigger SQL actualiza rating_avg y rating_count automáticamente)
        const { data: existingForInvitation } = await supabaseAdmin
            .from('product_reviews')
            .select('product_id')
            .eq('invitation_id', invitation.id);

        const alreadyReviewedIds = new Set(
            (existingForInvitation || []).map((r: any) => Number(r.product_id))
        );
        const newRowsToInsert = rowsToInsert.filter(
            (row) => !alreadyReviewedIds.has(Number(row.product_id))
        );

        if (newRowsToInsert.length > 0) {
            const { error: insertErr } = await supabaseAdmin
                .from('product_reviews')
                .insert(newRowsToInsert);

            if (insertErr && insertErr.code !== '23505') {
                throw insertErr;
            }
        }

        // 4. Motor de Incentivos: generar cupón único de 1 solo uso si aplica
        let issuedCoupon: IssuedCouponResult | null = null;
        let issuedCouponId: string | null = null;
        let photoRequiredForCouponNotMet = false;

        if (config.incentive.enabled) {
            if (config.incentive.require_photo && !anyPhotoIncluded) {
                photoRequiredForCouponNotMet = true;
            } else {
                const expiresAt = new Date(
                    Date.now() + config.incentive.expiry_days * 86400 * 1000
                ).toISOString();

                for (let attempt = 0; attempt < 5; attempt++) {
                    const couponCode = `GRACIAS-${generateRandomToken(COUPON_ALPHABET, 5)}`;
                    const { data: couponRow, error: couponErr } = await supabaseAdmin
                        .from('store_coupons')
                        .insert({
                            store_id: store.id,
                            code: couponCode,
                            source: 'review_incentive',
                            discount_type: config.incentive.discount_type,
                            discount_value: config.incentive.discount_value,
                            min_purchase_usd: config.incentive.min_purchase_usd,
                            max_uses: 1,
                            is_active: true,
                            expires_at: expiresAt,
                            issued_to_name: invitation.customer_name,
                            issued_to_phone: invitation.customer_phone,
                            source_order_id: order.id,
                        })
                        .select('id, code, discount_type, discount_value, min_purchase_usd, expires_at')
                        .single();

                    if (!couponErr && couponRow) {
                        issuedCouponId = couponRow.id;
                        issuedCoupon = {
                            code: couponRow.code,
                            discountType: couponRow.discount_type as 'percentage' | 'fixed_usd',
                            discountValue: Number(couponRow.discount_value),
                            minPurchaseUsd: Number(couponRow.min_purchase_usd || 0),
                            expiresAt: couponRow.expires_at,
                        };
                        break;
                    }
                    if (couponErr && couponErr.code !== '23505') {
                        console.error('Error creando cupón de incentivo:', couponErr);
                        break;
                    }
                }
            }
        }

        // 5. Marcar invitación como completada y enlazar cupón
        await supabaseAdmin
            .from('review_invitations')
            .update({
                completed_at: new Date().toISOString(),
                issued_coupon_id: issuedCouponId,
            })
            .eq('id', invitation.id);

        // 6. Disparar Notificación In-App + Web Push (priorizando Escudo de Recuperación si hubo ≤3★)
        if (lowestRatingItem) {
            try {
                await triggerReviewNotification({
                    storeId: store.id,
                    customerName: invitation.customer_name,
                    productName: lowestRatingItem.productName,
                    rating: lowestRatingItem.rating,
                    status: lowestRatingItem.status,
                    orderNumber: order.order_number,
                    hasPhoto: anyPhotoIncluded,
                    totalItemsReviewed: rowsToInsert.length,
                });
            } catch (notifError) {
                console.error('Alerta no bloqueante de notificación de reseña:', notifError);
            }
        }

        // 7. Revalidar tienda pública para reflejar estrellas inmediatamente
        revalidatePath(`/${store.slug}`);

        const approvedCount = rowsToInsert.filter((r) => r.status === 'approved').length;
        const pendingCount = rowsToInsert.length - approvedCount;

        return {
            success: true,
            submittedCount: rowsToInsert.length,
            approvedCount,
            pendingCount,
            coupon: issuedCoupon,
            photoRequiredForCouponNotMet,
        };
    } catch (err: any) {
        console.error('Error en submitVerifiedOrderReviewsAction:', err);
        return {
            success: false,
            error: 'Ocurrió un inconveniente al guardar tu reseña. Por favor intenta de nuevo.',
        };
    }
}

// ============================================================================
// DASHBOARD DE MODERACIÓN, RESPUESTAS PÚBLICAS, CONFIGURACIÓN Y CUPONES
// ============================================================================

export interface MerchantReviewRow {
    id: string;
    product_id: number;
    product_name: string;
    product_image: string | null;
    variant_label: string | null;
    order_id: string | null;
    order_number: number | null;
    customer_name: string;
    customer_phone: string | null;
    rating: number;
    quick_tags: string[];
    comment: string | null;
    media_urls: Array<{ url: string; width?: number; height?: number }>;
    is_verified_purchase: boolean;
    source: 'magic_link' | 'public_link' | 'passport';
    status: 'pending' | 'approved' | 'hidden';
    moderation_reason: string | null;
    merchant_reply: string | null;
    merchant_replied_at: string | null;
    created_at: string;
}

export interface EligibleOrderForReview {
    id: string;
    order_number: number;
    customer_name: string;
    customer_phone: string | null;
    status: string;
    total_usd: number;
    created_at: string;
    product_names: string[];
    invitation: {
        short_code: string;
        sent_at: string | null;
        opened_at: string | null;
        completed_at: string | null;
    } | null;
}

export interface MerchantReviewsDashboardData {
    store: {
        id: string;
        name: string;
        slug: string;
        storeType: string;
    };
    config: StoreReviewsConfig;
    kpis: {
        avgRating: number;
        totalApproved: number;
        totalPending: number;
        totalHidden: number;
        withPhotosCount: number;
        couponsIssued: number;
        couponsRedeemed: number;
        uninvitedOrdersCount: number;
    };
    reviews: MerchantReviewRow[];
    eligibleOrders: EligibleOrderForReview[];
}
/**
 * Carga completa del centro de mando /admin/reviews.
 * Obtiene customer_phone de forma segura vía JOIN con orders (solo dueño autenticado).
 */
export async function getMerchantReviewsDashboardAction(): Promise<{
    success: boolean;
    data?: MerchantReviewsDashboardData;
    error?: string;
}> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        const config = normalizeReviewsConfig(store.reviews_config);

      const [reviewsRes, couponsRes, ordersRes] = await Promise.all([
            supabaseAdmin
                .from('product_reviews')
                .select(
                    `
                    id, product_id, variant_label, order_id, customer_name, rating,
                    quick_tags, comment, media_urls, is_verified_purchase, source,
                    status, moderation_reason, merchant_reply, merchant_replied_at, created_at,
                    products(name, image_url),
                    orders(order_number, customer_phone)
                `
                )
                .eq('store_id', store.id)
                .order('created_at', { ascending: false })
                .limit(120),
            supabaseAdmin
                .from('store_coupons')
                .select('id, uses_count')
                .eq('store_id', store.id)
                .eq('source', 'review_incentive'),
            supabaseAdmin
                .from('orders')
                .select(
                    `
                    id, order_number, customer_name, customer_phone, status, total_usd, created_at,
                    order_items(product_id, product_name),
                    review_invitations(short_code, sent_at, opened_at, completed_at)
                `
                )
              .eq('store_id', store.id)
                .in('status', ['completed', 'shipped', 'paid'])
                .not('customer_phone', 'is', null)
                .neq('customer_phone', '')
                .order('created_at', { ascending: false })
                .limit(40),
        ]);

        if (reviewsRes.error) throw reviewsRes.error;

        const formattedReviews: MerchantReviewRow[] = (reviewsRes.data || []).map((row: any) => {
            const prod = Array.isArray(row.products) ? row.products[0] : row.products;
            const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
            return {
                id: row.id,
                product_id: Number(row.product_id),
                product_name: prod?.name || 'Artículo',
                product_image: prod?.image_url || null,
                variant_label: row.variant_label || null,
                order_id: row.order_id || null,
                order_number: ord?.order_number ?? null,
                customer_name: row.customer_name || 'Cliente',
                customer_phone: ord?.customer_phone || null,
                rating: Number(row.rating),
                quick_tags: Array.isArray(row.quick_tags) ? row.quick_tags : [],
                comment: row.comment || null,
                media_urls: Array.isArray(row.media_urls) ? row.media_urls : [],
                is_verified_purchase: Boolean(row.is_verified_purchase),
                source: row.source || 'magic_link',
                status: row.status || 'pending',
                moderation_reason: row.moderation_reason || null,
                merchant_reply: row.merchant_reply || null,
                merchant_replied_at: row.merchant_replied_at || null,
                created_at: row.created_at,
            };
        });

        // Pedidos reales elegibles para solicitar reseña directamente desde /admin/reviews
        const eligibleOrders: EligibleOrderForReview[] = (ordersRes.data || [])
            .map((ord: any) => {
                // Excluir ventas anónimas / mostrador sin un número de WhatsApp real contactable
                const phoneDigits = String(ord.customer_phone || '').replace(/\D/g, '');
                if (phoneDigits.length < 7) return null;
                const items = Array.isArray(ord.order_items) ? ord.order_items : [];
                const validProductNames = Array.from(
                    new Set(
                        items
                            .filter((it: any) => it.product_id !== null && it.product_id !== undefined)
                            .map((it: any) => String(it.product_name || 'Artículo').trim())
                    )
                );
                if (validProductNames.length === 0) return null;

                const rawInv = Array.isArray(ord.review_invitations)
                    ? ord.review_invitations[0]
                    : ord.review_invitations;

                return {
                    id: ord.id,
                    order_number: Number(ord.order_number),
                    customer_name: ord.customer_name || 'Cliente',
                    customer_phone: ord.customer_phone || null,
                    status: ord.status || 'paid',
                    total_usd: Number(ord.total_usd || 0),
                    created_at: ord.created_at,
                    product_names: validProductNames,
                    invitation: rawInv
                        ? {
                              short_code: rawInv.short_code,
                              sent_at: rawInv.sent_at || null,
                              opened_at: rawInv.opened_at || null,
                              completed_at: rawInv.completed_at || null,
                          }
                        : null,
                } as EligibleOrderForReview;
            })
            .filter(Boolean) as EligibleOrderForReview[];

        const approved = formattedReviews.filter((r) => r.status === 'approved');
        const pending = formattedReviews.filter((r) => r.status === 'pending');
        const hidden = formattedReviews.filter((r) => r.status === 'hidden');
        const avgRating =
            approved.length > 0
                ? Number(
                      (
                          approved.reduce((sum, r) => sum + r.rating, 0) / approved.length
                      ).toFixed(2)
                  )
                : 0;
        const withPhotosCount = formattedReviews.filter((r) => r.media_urls.length > 0).length;

        const couponRows = couponsRes.data || [];
        const couponsIssued = couponRows.length;
        const couponsRedeemed = couponRows.filter((c: any) => Number(c.uses_count || 0) > 0).length;
        const uninvitedOrdersCount = eligibleOrders.filter(
            (o) => !o.invitation?.sent_at && !o.invitation?.completed_at
        ).length;

        return {
            success: true,
            data: {
                store: {
                    id: store.id,
                    name: store.name,
                    slug: store.slug,
                    storeType: store.store_type || 'retail',
                },
                config,
                kpis: {
                    avgRating,
                    totalApproved: approved.length,
                    totalPending: pending.length,
                    totalHidden: hidden.length,
                    withPhotosCount,
                    couponsIssued,
                    couponsRedeemed,
                    uninvitedOrdersCount,
                },
                reviews: formattedReviews,
                eligibleOrders,
            },
        };
    } catch (err: any) {
        console.error('Error en getMerchantReviewsDashboardAction:', err);
        return { success: false, error: 'No se pudo cargar el panel de reseñas.' };
    }
}

/**
 * Cambia el estado de moderación de una reseña (Aprobar / Ocultar / Cuarentena).
 * El Trigger SQL sincroniza automáticamente rating_avg y rating_count en products.
 */
export async function moderateReviewAction(
    reviewId: string,
    nextStatus: 'approved' | 'hidden' | 'pending'
): Promise<{ success: boolean; error?: string }> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        if (!['approved', 'hidden', 'pending'].includes(nextStatus)) {
            return { success: false, error: 'Estado de moderación inválido.' };
        }

        const updatePayload: Record<string, any> = { status: nextStatus };
        if (nextStatus === 'approved') {
            updatePayload.moderation_reason = null;
        }

        const { error: updErr } = await supabaseAdmin
            .from('product_reviews')
            .update(updatePayload)
            .eq('id', reviewId)
            .eq('store_id', store.id);

        if (updErr) throw updErr;

        revalidatePath('/admin/reviews');
        revalidatePath(`/${store.slug}`);

        return { success: true };
    } catch (err: any) {
        console.error('Error en moderateReviewAction:', err);
        return { success: false, error: 'No se pudo actualizar el estado de la reseña.' };
    }
}

/**
 * Publica o edita la respuesta pública del comercio a una reseña.
 * Soporta aprobar simultáneamente en 1 clic tras resolver un caso del Escudo de Recuperación.
 */
export async function replyToReviewAction(params: {
    reviewId: string;
    replyText: string;
    approveIfPending?: boolean;
}): Promise<{ success: boolean; error?: string }> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        const cleanReply = (params.replyText || '').trim().slice(0, 1000);
        const updatePayload: Record<string, any> = {
            merchant_reply: cleanReply || null,
            merchant_replied_at: cleanReply ? new Date().toISOString() : null,
        };

        if (params.approveIfPending) {
            updatePayload.status = 'approved';
            updatePayload.moderation_reason = null;
        }

        const { error: updErr } = await supabaseAdmin
            .from('product_reviews')
            .update(updatePayload)
            .eq('id', params.reviewId)
            .eq('store_id', store.id);

        if (updErr) throw updErr;

        revalidatePath('/admin/reviews');
        revalidatePath(`/${store.slug}`);

        return { success: true };
    } catch (err: any) {
        console.error('Error en replyToReviewAction:', err);
        return { success: false, error: 'No se pudo guardar la respuesta.' };
    }
}

/**
 * Actualiza y sanitiza la configuración de reseñas, moderación e incentivos en stores.reviews_config.
 */
export async function updateStoreReviewsConfigAction(
    incomingConfig: StoreReviewsConfig
): Promise<{ success: boolean; config?: StoreReviewsConfig; error?: string }> {
    try {
        const { store, error } = await getAuthenticatedMerchantStore();
        if (error || !store) return { success: false, error: error || 'No autorizado' };

        const sanitized = normalizeReviewsConfig(incomingConfig);

        // Límites de seguridad comercial en incentivos
        if (sanitized.incentive.discount_type === 'percentage') {
            sanitized.incentive.discount_value = Math.min(
                90,
                Math.max(1, Math.round(sanitized.incentive.discount_value))
            );
        } else {
            sanitized.incentive.discount_value = Math.max(
                0.5,
                Number(sanitized.incentive.discount_value.toFixed(2))
            );
        }

        const { error: updErr } = await supabaseAdmin
            .from('stores')
            .update({ reviews_config: sanitized })
            .eq('id', store.id);

        if (updErr) throw updErr;

        revalidatePath('/admin/reviews');
        revalidatePath('/admin/orders');
        revalidatePath(`/${store.slug}`);

        return { success: true, config: sanitized };
    } catch (err: any) {
        console.error('Error en updateStoreReviewsConfigAction:', err);
        return { success: false, error: 'No se pudo guardar la configuración.' };
    }
}

// ============================================================================
// MOTOR ZERO-TRUST DE VALIDACIÓN Y CANJE ATÓMICO DE CUPONES (CHECKOUT)
// ============================================================================

export interface ValidatedStoreCoupon {
    id: string;
    code: string;
    discountType: 'percentage' | 'fixed_usd';
    discountValue: number;
    minPurchaseUsd: number;
    discountUsd: number;
}

/**
 * Valida un cupón de tienda en tiempo real antes de enviarlo al checkout.
 */
export async function validateStoreCouponAction(params: {
    storeId: string;
    code: string;
    subtotalUsd: number;
}): Promise<{
    success: boolean;
    coupon?: ValidatedStoreCoupon;
    error?: string;
}> {
    try {
        const cleanCode = (params.code || '').trim().toUpperCase();
        const subtotal = Math.max(0, Number(params.subtotalUsd || 0));

        if (!params.storeId || cleanCode.length < 3) {
            return { success: false, error: 'Ingresa un código de descuento válido.' };
        }

        const { data: coupon } = await supabaseAdmin
            .from('store_coupons')
            .select(
                'id, code, discount_type, discount_value, min_purchase_usd, max_uses, uses_count, is_active, expires_at'
            )
            .eq('store_id', params.storeId)
            .ilike('code', cleanCode)
            .maybeSingle();

        if (!coupon || !coupon.is_active) {
            return { success: false, error: 'Este código no existe o ya fue utilizado.' };
        }

        if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
            return { success: false, error: 'Este código de descuento ha expirado.' };
        }

        if (coupon.max_uses !== null && Number(coupon.uses_count) >= Number(coupon.max_uses)) {
            return { success: false, error: 'Este cupón ya alcanzó su límite de usos.' };
        }

        const minPurchase = Number(coupon.min_purchase_usd || 0);
        if (subtotal < minPurchase) {
            return {
                success: false,
                error: `Requiere una compra mínima de $${minPurchase.toFixed(2)} USD.`,
            };
        }

        const discountValue = Number(coupon.discount_value || 0);
        const discountUsd =
            coupon.discount_type === 'fixed_usd'
                ? Math.min(subtotal, Number(discountValue.toFixed(2)))
                : Math.min(subtotal, Number(((subtotal * discountValue) / 100).toFixed(2)));

        return {
            success: true,
            coupon: {
                id: coupon.id,
                code: coupon.code,
                discountType: coupon.discount_type as 'percentage' | 'fixed_usd',
                discountValue,
                minPurchaseUsd: minPurchase,
                discountUsd,
            },
        };
    } catch (err: any) {
        console.error('Error en validateStoreCouponAction:', err);
        return { success: false, error: 'No se pudo verificar el cupón. Intenta de nuevo.' };
    }
}

/**
 * Canjea atómicamente un cupón vinculándolo a una orden real (con control optimista anti doble gasto).
 */
export async function redeemStoreCouponAction(params: {
    storeId: string;
    code: string;
    orderId: string;
}): Promise<{ success: boolean; error?: string }> {
    try {
        const cleanCode = (params.code || '').trim().toUpperCase();
        if (!params.storeId || !cleanCode || !params.orderId) {
            return { success: false, error: 'Datos de canje incompletos.' };
        }

        // Verificar que la orden realmente pertenece a esta tienda
        const { data: order } = await supabaseAdmin
            .from('orders')
            .select('id')
            .eq('id', params.orderId)
            .eq('store_id', params.storeId)
            .maybeSingle();

        if (!order) {
            return { success: false, error: 'Orden no válida para canje.' };
        }

        const { data: coupon } = await supabaseAdmin
            .from('store_coupons')
            .select('id, max_uses, uses_count, is_active')
            .eq('store_id', params.storeId)
            .ilike('code', cleanCode)
            .maybeSingle();

        if (!coupon || !coupon.is_active) {
            return { success: false, error: 'Cupón inactivo.' };
        }

        const currentUses = Number(coupon.uses_count || 0);
        const maxUses = coupon.max_uses !== null ? Number(coupon.max_uses) : null;
        if (maxUses !== null && currentUses >= maxUses) {
            return { success: false, error: 'Cupón agotado.' };
        }

        const nextUses = currentUses + 1;
        const stillActive = maxUses === null ? true : nextUses < maxUses;

        // Optimistic lock sobre uses_count para blindar contra condiciones de carrera
        const { error: updErr } = await supabaseAdmin
            .from('store_coupons')
            .update({
                uses_count: nextUses,
                is_active: stillActive,
                redeemed_order_id: params.orderId,
            })
            .eq('id', coupon.id)
            .eq('uses_count', currentUses);

        if (updErr) throw updErr;

        return { success: true };
    } catch (err: any) {
        console.error('Error en redeemStoreCouponAction:', err);
        return { success: false, error: 'Error registrando canje del cupón.' };
    }
}

/**
 * Envío desde el Enlace Público / QR de tienda (sin order_id verificado).
 * Regla de seguridad estricta: SIEMPRE nace en 'pending' y no entrega cupones automáticos.
 */
export async function submitPublicStoreReviewAction(payload: {
    storeSlug: string;
    productId: number;
    customerName: string;
    rating: number;
    quickTags: string[];
    comment?: string;
}): Promise<{ success: boolean; error?: string }> {
    try {
        const cleanSlug = (payload.storeSlug || '').trim();
        const productId = Number(payload.productId);
        const rating = Math.round(Number(payload.rating));
        const cleanName = (payload.customerName || '').trim().slice(0, 36);

        if (!cleanSlug || !Number.isFinite(productId) || rating < 1 || rating > 5) {
            return { success: false, error: 'Completa tu calificación para continuar.' };
        }
        if (cleanName.length < 2) {
            return { success: false, error: 'Ingresa tu nombre para publicar tu reseña.' };
        }

        const { data: store } = await supabaseAdmin
            .from('stores')
            .select('id, user_id, slug, name, reviews_config')
            .eq('slug', cleanSlug)
            .single();

        if (!store) return { success: false, error: 'Comercio no encontrado.' };

        const config = normalizeReviewsConfig(store.reviews_config);
        if (!config.enabled || !config.allow_public_link) {
            return {
                success: false,
                error: 'Este comercio solo recibe reseñas mediante enlaces de pedido verificado.',
            };
        }

        // Validar que el producto pertenezca a esta tienda (tolerante a store_id o user_id heredado)
        const { data: prod } = await supabaseAdmin
            .from('products')
            .select('id, name, store_id, user_id')
            .eq('id', productId)
            .maybeSingle();

        if (!prod || (prod.store_id !== store.id && prod.user_id !== store.user_id)) {
            return { success: false, error: 'El artículo seleccionado no pertenece a esta tienda.' };
        }

        const cleanComment = (payload.comment || '').trim().slice(0, 1200) || null;
        const cleanTags = Array.isArray(payload.quickTags)
            ? Array.from(
                  new Set(payload.quickTags.map((t) => String(t).trim().slice(0, 48)).filter(Boolean))
              ).slice(0, 5)
            : [];

        const { error: insErr } = await supabaseAdmin.from('product_reviews').insert({
            store_id: store.id,
            product_id: prod.id,
            customer_name: formatPublicReviewerName(cleanName),
            rating,
            quick_tags: cleanTags,
            comment: cleanComment,
            media_urls: [],
            is_verified_purchase: false,
            source: 'public_link',
            status: 'pending',
            moderation_reason: 'public_link_review',
        });

        if (insErr) throw insErr;

        try {
            await triggerReviewNotification({
                storeId: store.id,
                customerName: cleanName,
                productName: prod.name,
                rating,
                status: 'pending',
                hasPhoto: false,
                totalItemsReviewed: 1,
            });
        } catch (notifErr) {
            console.error('Alerta no bloqueante en reseña pública:', notifErr);
        }

        return { success: true };
    } catch (err: any) {
        console.error('Error en submitPublicStoreReviewAction:', err);
        return { success: false, error: 'No se pudo enviar tu reseña. Intenta nuevamente.' };
    }
}
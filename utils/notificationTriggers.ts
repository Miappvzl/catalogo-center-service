import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';

interface StockAlertParams {
    storeId: string;
    productId: number;
    productName: string;
    newStock: number;
    variantName?: string | null; // Opcional si el producto tiene variantes (ej: "L / Negro")
}

/**
 * Dispara una notificación de stock crítico (In-App y Push) para una tienda.
 * Incluye un cooldown de 24 horas por producto para evitar spam.
 */
export async function triggerCriticalStockAlert({
    storeId,
    productId,
    productName,
    newStock,
    variantName = null
}: StockAlertParams) {
    try {
        if (newStock > 3) return; // Solo alertamos si el stock es crítico (3 o menos)

        // 1. Inicializar cliente Supabase administrativo
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const todayDate = new Date().toISOString().split('T')[0];
        const itemIdentifier = variantName ? `${productName} (${variantName})` : productName;
        const alertTitle = 'Stock Crítico en Inventario ⚠️';
        const alertMessage = `Al artículo "${itemIdentifier}" solo le quedan ${newStock} unidades disponibles. Repón tu stock a tiempo.`;

        // 2. Cooldown de seguridad: ¿Ya notificamos este producto específico hoy?
        const { count: alreadyNotified } = await supabase
            .from('notifications')
            .select('id', { count: 'exact', head: true })
            .eq('store_id', storeId)
            .eq('title', alertTitle)
            .like('message', `%${itemIdentifier}%`)
            .gte('created_at', `${todayDate}T00:00:00Z`);

        if (alreadyNotified && alreadyNotified > 0) {
            return; // Ya se generó una alerta hoy para este artículo, evitamos spam
        }

      // 3. Registrar notificación in-app (Campanita) con tipo propio para no colisionar con hitos de tráfico
        const { error: notifErr } = await supabase.from('notifications').insert({
            store_id: storeId,
            title: alertTitle,
            message: alertMessage,
            type: 'stock_alert',
            link: '/admin/inventory'
        });
        if (notifErr && notifErr.code === '23505') return;
        // 4. Enviar notificación Web Push
        const { data: subs } = await supabase
            .from('push_subscriptions')
            .select('*')
            .eq('store_id', storeId);

        if (!subs || subs.length === 0) return;

        // Configurar Web Push
        webpush.setVapidDetails(
            'mailto:quanzosinc@gmail.com',
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
            process.env.VAPID_PRIVATE_KEY!
        );

        const payload = JSON.stringify({
            title: alertTitle,
            body: alertMessage,
            url: '/admin/inventory',
            icon: '/favicon-light.png'
        });

        const pushPromises = subs.map(sub => {
            const pushSubscription = {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth }
            };

            return webpush.sendNotification(pushSubscription, payload).catch(async (err) => {
                // Limpieza automática de endpoints obsoletos
                if (err.statusCode === 410 || err.statusCode === 404) {
                    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
                }
            });
        });

        await Promise.all(pushPromises);

    } catch (error) {
        console.error('🔥 Error en el disparador de stock crítico:', error);
    }
}

const BOSS_ADMIN_EMAIL = 'quanzosinc@gmail.com';

export interface BossPushAlertParams {
    title: string;
    body: string;
    url?: string;
    tag?: string;
}

/**
 * Localiza los store_id asociados al Boss (quanzosinc@gmail.com) en O(1)
 * y envía una notificación Web Push a todos los teléfonos/dispositivos registrados del Boss.
 */
export async function triggerBossPushNotification({
    title,
    body,
    url = '/boss',
    tag = 'preziso-boss-alert'
}: BossPushAlertParams) {
    try {
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const bossStoreIds = new Set<string>();

        // 1. Búsqueda O(1) por canal registrado explícitamente desde la consola /boss
        const { data: registeredChannels } = await supabase
            .from('notifications')
            .select('store_id')
            .eq('type', 'boss_push_channel')
            .limit(5);

        if (registeredChannels && registeredChannels.length > 0) {
            registeredChannels.forEach((row) => {
                if (row.store_id) bossStoreIds.add(row.store_id);
            });
        }

        // 2. Fallback automático: resolver el user_id de quanzosinc@gmail.com y su tienda asociada
        if (bossStoreIds.size === 0) {
            const { data: usersData } = await supabase.auth.admin.listUsers({
                page: 1,
                perPage: 1000
            });
            const bossUser = usersData?.users?.find(
                (u) => u.email?.toLowerCase() === BOSS_ADMIN_EMAIL.toLowerCase()
            );

            if (bossUser) {
                const { data: bossStores } = await supabase
                    .from('stores')
                    .select('id')
                    .eq('user_id', bossUser.id);

                bossStores?.forEach((st) => bossStoreIds.add(st.id));
            }
        }

        if (bossStoreIds.size === 0) return;

        // 3. Obtener todas las suscripciones Web Push activas del Boss
        const { data: subs } = await supabase
            .from('push_subscriptions')
            .select('*')
            .in('store_id', Array.from(bossStoreIds));

        if (!subs || subs.length === 0) return;

        webpush.setVapidDetails(
            `mailto:${BOSS_ADMIN_EMAIL}`,
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
            process.env.VAPID_PRIVATE_KEY!
        );

        const payload = JSON.stringify({
            title,
            body,
            url,
            tag,
            icon: '/favicon-circle.png',
            badge: '/badge.png'
        });

        // Deduplicar por endpoint físico para no enviar doble push al mismo teléfono
        const uniqueSubs = Array.from(
            new Map(subs.map((s) => [s.endpoint, s])).values()
        );

        await Promise.all(
            uniqueSubs.map((sub) =>
                webpush
                    .sendNotification(
                        {
                            endpoint: sub.endpoint,
                            keys: { p256dh: sub.p256dh, auth: sub.auth }
                        },
                        payload
                    )
                    .catch(async (err) => {
                        if (err.statusCode === 410 || err.statusCode === 404) {
                            await supabase
                                .from('push_subscriptions')
                                .delete()
                                .eq('endpoint', sub.endpoint);
                        }
                    })
            )
        );
    } catch (error) {
        console.error('🔥 Error enviando Web Push al Boss:', error);
    }
}

export interface ReviewAlertParams {
    storeId: string;
    customerName: string;
    productName: string;
    rating: number;
    status: 'pending' | 'approved' | 'hidden';
    orderNumber?: number | null;
    hasPhoto?: boolean;
    totalItemsReviewed?: number;
}

/**
 * Dispara alerta In-App y Web Push al dueño de tienda cuando entra una reseña.
 * Activa el "Escudo de Recuperación" en reseñas críticas (1★–3★) en cuarentena.
 */
export async function triggerReviewNotification({
    storeId,
    customerName,
    productName,
    rating,
    status,
    orderNumber = null,
    hasPhoto = false,
    totalItemsReviewed = 1
}: ReviewAlertParams) {
    try {
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const isCriticalQuarantine = status === 'pending' && rating <= 3;
        const itemLabel =
            totalItemsReviewed > 1
                ? `"${productName}" y ${totalItemsReviewed - 1} artículo(s) más`
                : `"${productName}"`;
        const orderSuffix = orderNumber ? ` (Pedido #${orderNumber})` : '';

       let alertTitle = `Nueva reseña publicada (${rating}★)`;
        let alertMessage = `${customerName} calificó ${itemLabel} con ${rating}★${hasPhoto ? ' y subió una foto' : ''}${orderSuffix}.`;
        let targetLink = '/admin/reviews';

        if (isCriticalQuarantine) {
            alertTitle = `Reseña baja por revisar (${rating}★)`;
            alertMessage = `${customerName} calificó ${itemLabel} con ${rating}★${orderSuffix}. Aún no es pública: puedes escribirle por WhatsApp antes de decidir.`;
            targetLink = '/admin/reviews?tab=pending';
        } else if (status === 'pending') {
            alertTitle = `Nueva reseña por revisar (${rating}★)`;
            alertMessage = `${customerName} dejó una opinión sobre ${itemLabel}${orderSuffix}. Revísala antes de publicarla.`;
            targetLink = '/admin/reviews?tab=pending';
        }
        // 1. Notificación In-App (Campanita)
        await supabase.from('notifications').insert({
            store_id: storeId,
            title: alertTitle,
            message: alertMessage,
            type: 'review_alert',
            link: targetLink
        });

        // 2. Web Push a los dispositivos del dueño
        const { data: subs } = await supabase
            .from('push_subscriptions')
            .select('*')
            .eq('store_id', storeId);

        if (!subs || subs.length === 0) return;

        webpush.setVapidDetails(
            'mailto:quanzosinc@gmail.com',
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
            process.env.VAPID_PRIVATE_KEY!
        );

        const payload = JSON.stringify({
            title: alertTitle,
            body: alertMessage,
            url: targetLink,
            icon: '/favicon-light.png',
            badge: '/badge.png'
        });

        await Promise.all(
            subs.map((sub) =>
                webpush
                    .sendNotification(
                        {
                            endpoint: sub.endpoint,
                            keys: { p256dh: sub.p256dh, auth: sub.auth }
                        },
                        payload
                    )
                    .catch(async (err) => {
                        if (err.statusCode === 410 || err.statusCode === 404) {
                            await supabase
                                .from('push_subscriptions')
                                .delete()
                                .eq('endpoint', sub.endpoint);
                        }
                    })
            )
        );
    } catch (error) {
        console.error('🔥 Error en el disparador de notificación de reseñas:', error);
    }
}
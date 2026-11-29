import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { triggerBossPushNotification } from '@/utils/notificationTriggers';
import { evaluateStoreSubscription } from '@/lib/config/billing';

export async function GET(request: Request) {
    try {
        // 🔒 SEGURIDAD VERCEL: Validamos que la petición venga del Cron
        const authHeader = request.headers.get('authorization');
        if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        // 1. Configuración Web Push (AHORA ESTÁ ADENTRO)
        webpush.setVapidDetails(
            'mailto:quanzosinc@gmail.com',
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
            process.env.VAPID_PRIVATE_KEY!
        );

        // 2. Cliente Supabase (AHORA ESTÁ ADENTRO)
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

     // 3. Extraemos todas las tiendas operativas o en transición de vencimiento
        const { data: stores, error: storesError } = await supabase
            .from('stores')
            .select('id, name, slug, phone, owner_whatsapp, trial_ends_at, subscription_ends_at, subscription_status, subscription_custom_price')
            .in('subscription_status', ['active', 'trial', 'grace_period']);

        if (storesError || !stores) throw new Error('Error buscando tiendas');

        const now = new Date();
        const tasksToExecute: Promise<any>[] = [];

        // 4. Motor Determinista de Ciclo de Vida (Trial 7d sin gracia vs Suscriptor con 5d de gracia)
        for (const store of stores) {
            const subEval = evaluateStoreSubscription(store, now);
            const cycleAnchorDate = subEval.baseEndsAt.toISOString().slice(0, 10);

            let eventKey: string | null = null;
            let merchantTitle = '';
            let merchantMessage = '';
            let urgency: 'alert' | 'critical' = 'alert';

            let bossTitle = '';
            let bossMessage = '';
            let nextDbStatus: string | null = null;

            // =================================================================
            // FLUJO A: USUARIOS EN PERÍODO DE PRUEBA GRATIS (0 DÍAS DE GRACIA)
            // =================================================================
            if (subEval.isTrial) {
                if (subEval.state === 'trial_expired') {
                    eventKey = 'trial_expired';
                    merchantTitle = 'Período de Prueba Finalizado 🚨';
                    merchantMessage = 'Tu prueba gratuita de 7 días ha concluido. Activa tu plan para reactivar tu catálogo y panel.';
                    urgency = 'critical';
                    nextDbStatus = 'expired';

                    bossTitle = '🚨 Prueba Gratis Terminada';
                    bossMessage = `${store.name} (${store.slug}) concluyó sus 7 días de prueba gratis y pasó a inactiva.`;
                } else if (subEval.state === 'trial_ending_soon') {
                    eventKey = 'trial_ending_soon';
                    merchantTitle = `Tu Prueba Gratis vence en ${subEval.hoursRemaining}h ⏳`;
                    merchantMessage = `Quedan pocas horas de tu prueba gratuita en Preziso. Activa tu membresía hoy para no pausar tu tienda.`;
                    urgency = 'critical';

                    bossTitle = `⏳ Prueba Gratis por terminar (${subEval.hoursRemaining}h)`;
                    bossMessage = `A ${store.name} (${store.slug}) le quedan ${subEval.hoursRemaining}h de prueba gratuita.`;
                } else if (subEval.daysRemaining === 3) {
                    eventKey = 'trial_3d_left';
                    merchantTitle = 'Quedan 3 días de Prueba Gratis ⏳';
                    merchantMessage = 'Disfruta tu prueba en Preziso. Recuerda activar tu membresía a tiempo para mantener tu tienda en línea.';
                    urgency = 'alert';
                }
            }
            // =================================================================
            // FLUJO B: SUSCRIPTORES PAGANDO (CON 5 DÍAS DE GRACIA AUTOMÁTICOS)
            // =================================================================
            else if (subEval.isSubscriber) {
                if (subEval.state === 'sub_expired') {
                    eventKey = 'grace_expired';
                    merchantTitle = 'Período de Gracia Finalizado 🔒';
                    merchantMessage = 'Tus 5 días de gracia han concluido y tu tienda fue pausada. Renueva ahora para reactivarla al instante.';
                    urgency = 'critical';
                    nextDbStatus = 'expired';

                    bossTitle = '🔒 Fin de Período de Gracia (Tienda Pausada)';
                    bossMessage = `A ${store.name} (${store.slug}) se le acabaron los 5 días de gracia. Acceso suspendido.`;
                } else if (subEval.state === 'sub_grace_ending_soon') {
                    eventKey = 'grace_ending_soon';
                    merchantTitle = `Últimas ${subEval.graceHoursRemaining}h de Período de Gracia ⚠️`;
                    merchantMessage = `Tu período de gracia de 5 días concluye en ${subEval.graceHoursRemaining}h. Reporta tu renovación para evitar el corte.`;
                    urgency = 'critical';

                    bossTitle = `🔥 Gracia por concluir en ${subEval.graceHoursRemaining}h`;
                    bossMessage = `Al suscriptor ${store.name} (${store.slug}) le quedan solo ${subEval.graceHoursRemaining}h de sus 5 días de gracia.`;
                } else if (subEval.state === 'sub_grace_period') {
                    eventKey = 'grace_started';
                    merchantTitle = 'Entraste en Período de Gracia (5 Días) 🛡️';
                    merchantMessage = `Tu fecha de corte venció, pero activamos 5 días de gracia para que tu tienda siga vendiendo mientras renuevas.`;
                    urgency = 'critical';

                    bossTitle = '🛡️ Suscriptor Entró a Período de Gracia (5d)';
                    bossMessage = `${store.name} (${store.slug}) venció su ciclo y entró en sus 5 días de gracia (${subEval.graceDaysRemaining}d restantes).`;
                } else if (subEval.daysRemaining === 3) {
                    eventKey = 'sub_3d_left';
                    merchantTitle = 'Vencimiento Próximo ⏳';
                    merchantMessage = 'A tu suscripción en Preziso le quedan 3 días. Renueva a tiempo para evitar interrupciones.';
                    urgency = 'alert';
                } else if (subEval.daysRemaining === 1) {
                    eventKey = 'sub_1d_left';
                    merchantTitle = 'Último Día de Suscripción ⚠️';
                    merchantMessage = 'Mañana vence tu ciclo mensual. Renueva hoy tu licencia en Preziso.';
                    urgency = 'alert';
                }
            }

            if (!eventKey) continue;

            // Actualizar estado en BD si expiró definitivamente (Trial vencido o Fin de los 5 días de gracia)
            if (nextDbStatus && store.subscription_status !== nextDbStatus) {
                await supabase
                    .from('stores')
                    .update({ subscription_status: nextDbStatus })
                    .eq('id', store.id);
            }

            // 🛡️ ESCUDO DE IDEMPOTENCIA: Verificar si este hito exacto ya se notificó en el ciclo actual
            const cycleLinkSignature = `/subscription?cycle=${eventKey}_${cycleAnchorDate}`;
            const { count: alreadySentCount } = await supabase
                .from('notifications')
                .select('id', { count: 'exact', head: true })
                .eq('store_id', store.id)
                .eq('link', cycleLinkSignature);

            if (alreadySentCount && alreadySentCount > 0) {
                continue;
            }

            // 1. Notificación In-App (Campanita del Comerciante + Registro de Idempotencia)
            tasksToExecute.push(
                (async () => {
                    await supabase.from('notifications').insert({
                        store_id: store.id,
                        title: merchantTitle,
                        message: merchantMessage,
                        type: urgency,
                        link: cycleLinkSignature
                    });
                })()
            );

            // 2. Notificación Web Push al Comerciante
            tasksToExecute.push(
                (async () => {
                    const { data: subs } = await supabase
                        .from('push_subscriptions')
                        .select('*')
                        .eq('store_id', store.id);
                    if (!subs || subs.length === 0) return;

                    const payload = JSON.stringify({
                        title: merchantTitle,
                        body: merchantMessage,
                        url: '/subscription',
                        icon: '/favicon-circle.png',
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
                })()
            );

            // 3. Notificación Web Push al Teléfono del Boss (si el hito requiere atención del Boss)
            if (bossTitle && bossMessage) {
                tasksToExecute.push(
                    triggerBossPushNotification({
                        title: bossTitle,
                        body: bossMessage,
                        url: '/boss',
                        tag: `${eventKey}-${store.id}`
                    })
                );
            }
        }

        // 5. Ejecución paralela no bloqueante
        await Promise.all(tasksToExecute);

        return NextResponse.json({
            success: true,
            message: 'Motor de ciclo de vida, período de gracia y alertas Boss ejecutado exitosamente'
        });

    } catch (error: any) {
        console.error('🔥 ERROR EN CRON DE FACTURACIÓN:', error);
        return NextResponse.json({ error: 'Error interno del cron' }, { status: 500 });
    }
}
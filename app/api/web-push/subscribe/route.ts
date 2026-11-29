import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
    try {
        // 🚀 INYECCIÓN EN RUNTIME: Cliente Supabase protegido ADENTRO
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

       const { subscription, storeId, isBoss } = await request.json();

        if (!subscription || !subscription.endpoint || !storeId) {
            return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
        }

        // 1. Limpieza previa del mismo endpoint para esta tienda (inmune a ausencia de constraint UNIQUE compuesto)
        await supabase
            .from('push_subscriptions')
            .delete()
            .eq('store_id', storeId)
            .eq('endpoint', subscription.endpoint);

        // 2. Inserción limpia de las credenciales criptográficas VAPID
        const { error } = await supabase
            .from('push_subscriptions')
            .insert({
                store_id: storeId,
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth
            });

        if (error) throw error;

        // 3. Si la suscripción proviene de la consola Master (/boss), registramos el canal O(1)
        if (isBoss) {
            const { count } = await supabase
                .from('notifications')
                .select('id', { count: 'exact', head: true })
                .eq('store_id', storeId)
                .eq('type', 'boss_push_channel');

            if (!count || count === 0) {
                await supabase.from('notifications').insert({
                    store_id: storeId,
                    title: 'Canal Push Master Boss Activo',
                    message: 'Dispositivo vinculado a alertas globales de plataforma.',
                    type: 'boss_push_channel',
                    is_read: true,
                    link: '/boss'
                });
            }
        }

        return NextResponse.json({ success: true, message: 'Suscripción guardada' });

    } catch (error: any) {
        // 🚀 INYECCIÓN DE DEBUGGER: Esto imprimirá el error real en tu TERMINAL de Vercel/VS Code
        console.error('🔥 ERROR CRÍTICO EN SUPABASE:', error.message || error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
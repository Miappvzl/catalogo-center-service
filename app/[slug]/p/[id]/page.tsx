// app/[slug]/p/[id]/page.tsx
import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Rocket } from 'lucide-react';
import StoreInterface from '@/components/StoreInterface';
import RestaurantInterface from '@/components/restaurant/RestaurantInterface';
import StoreTracker from '@/components/StoreTracker';
import StoreLoadingSkeleton from '@/app/[slug]/StoreLoadingSkeleton';
import PrezisoFeedbackProvider from '@/components/ui/PrezisoFeedbackProvider';
import { evaluateStoreSubscription } from '@/lib/config/billing';
import {
    getStoreData,
    getPublicProductForMetadata,
    getStoreThemeShell,
    loadPublicStorePayload,
} from '@/lib/store/loadPublicStore';
import { formatUSD } from '@/utils/currency';

export const revalidate = 60;

interface SharedProductPageProps {
    params: Promise<{ slug: string; id: string }>;
}

export async function generateMetadata({
    params,
}: SharedProductPageProps): Promise<Metadata> {
    const { slug, id } = await params;
    const store = await getStoreData(slug);

    if (!store) {
        return { title: 'Tienda no encontrada | Preziso', description: 'Esta tienda no existe.' };
    }

    const product = await getPublicProductForMetadata(store, id);
    const fallbackOg =
        store.hero_url ||
        store.logo_url ||
        'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1200&auto=format&fit=crop';

    if (!product) {
        const fallbackTitle = `${store.name} | Catálogo Oficial`;
        const fallbackDesc = `Explora el catálogo de ${store.name}. Haz tu pedido en línea de forma rápida y segura.`;
        return {
            title: fallbackTitle,
            description: fallbackDesc,
            openGraph: {
                title: fallbackTitle,
                description: fallbackDesc,
                url: `https://${slug}.preziso.shop`,
                siteName: store.name,
                images: [{ url: fallbackOg, alt: fallbackTitle }],
                locale: 'es_VE',
                type: 'website',
            },
            icons: { icon: store.logo_url || '/favicon.ico' },
        };
    }

    const listPrice = Number(product.usd_cash_price || 0) + Number(product.usd_penalty || 0);
    const priceLabel = listPrice > 0 ? ` — ${formatUSD(listPrice)}` : '';
    const metaTitle = `${product.name}${priceLabel} | ${store.name}`;

    const ratingPrefix =
        Number(product.rating_count || 0) > 0 && Number(product.rating_avg || 0) > 0
            ? `★ ${Number(product.rating_avg).toFixed(1)} (${product.rating_count}) · `
            : '';

    const cleanDesc = (product.description || '').replace(/\s+/g, ' ').trim().slice(0, 145);
    const metaDescription = cleanDesc
        ? `${ratingPrefix}${cleanDesc}`
        : `${ratingPrefix}Disponible en ${store.name}. Mira fotos, opciones y pide directo en línea.`;

    const ogImage = product.image_url || fallbackOg;
    const canonicalUrl = `https://${slug}.preziso.shop/p/${product.id}`;

    return {
        title: metaTitle,
        description: metaDescription,
        openGraph: {
            title: metaTitle,
            description: metaDescription,
            url: canonicalUrl,
            siteName: store.name,
            images: [{ url: ogImage, alt: product.name }],
            locale: 'es_VE',
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title: metaTitle,
            description: metaDescription,
            images: [ogImage],
        },
        icons: { icon: store.logo_url || '/favicon.ico' },
    };
}

export default async function SharedProductPage({ params }: SharedProductPageProps) {
    const { slug, id } = await params;
    const store = await getStoreData(slug);
    if (!store) return notFound();

    const subscriptionEval = evaluateStoreSubscription(store);
    if (subscriptionEval.isExpired) {
        return (
            <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-6 text-center font-sans relative overflow-hidden">
                <div className="bg-white p-10 md:p-14 rounded-3xl border border-gray-200 max-w-md w-full relative z-10">
                    <div className="w-20 h-20 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-8">
                        <Rocket size={32} strokeWidth={2} className="text-black" />
                    </div>
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight mb-3">
                        Mantenimiento
                    </h1>
                    <p className="text-gray-500 text-sm font-medium leading-relaxed">
                        La tienda <b className="text-black">{store.name}</b> está recibiendo mejoras
                        estructurales.
                    </p>
                </div>
            </div>
        );
    }

    const { isDark, themeVariables } = getStoreThemeShell(store);

    return (
        <div
            style={{ ...themeVariables, backgroundColor: 'var(--store-background)' }}
            className={`min-h-screen font-sans antialiased ${
                isDark ? 'dark text-neutral-50' : 'text-neutral-900'
            }`}
        >
            <StoreTracker storeId={store.id} />
            <PrezisoFeedbackProvider />

            <Suspense fallback={<StoreLoadingSkeleton />}>
                <DeferredSharedProductContent store={store} initialProductId={id} />
            </Suspense>
        </div>
    );
}

async function DeferredSharedProductContent({
    store,
    initialProductId,
}: {
    store: any;
    initialProductId: string;
}) {
    const payload = await loadPublicStorePayload(store, false);

    return store.store_type === 'restaurant' ? (
        <RestaurantInterface {...payload} initialProductId={initialProductId} />
    ) : (
        <StoreInterface {...payload} initialProductId={initialProductId} />
    );
}
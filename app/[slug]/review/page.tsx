import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { normalizeReviewsConfig } from '@/lib/reviews/constants';
import PublicReviewClient, { PublicReviewProduct } from '@/components/reviews/PublicReviewClient';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface PageProps {
    params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { slug } = await params;

    const { data: store } = await supabaseAdmin
        .from('stores')
        .select('name, logo_url')
        .eq('slug', slug)
        .maybeSingle();

    if (!store) {
        return { title: 'Dejar una reseña · Preziso' };
    }

    const title = `Cuéntanos tu experiencia en ${store.name}`;
    const description = `Califica en 15 segundos los productos que probaste en ${store.name}.`;

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            ...(store.logo_url ? { images: [{ url: store.logo_url }] } : {}),
        },
    };
}

export default async function PublicStoreReviewPage({ params }: PageProps) {
    const { slug } = await params;

    const { data: store, error: storeErr } = await supabaseAdmin
        .from('stores')
        .select('id, user_id, slug, name, logo_url, store_type, theme_config, reviews_config')
        .eq('slug', slug)
        .single();

    if (storeErr || !store) {
        notFound();
    }

    const reviewsConfig = normalizeReviewsConfig(store.reviews_config);
    const primaryColor = store.theme_config?.colors?.primary || '#09090b';
    const primaryText = store.theme_config?.colors?.primary_text || '#ffffff';

    if (!reviewsConfig.enabled || !reviewsConfig.allow_public_link) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5">
                <div className="w-full max-w-sm bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    <div className="w-11 h-11 mx-auto rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">
                        <AlertCircle className="w-5 h-5 stroke-[1.5]" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-neutral-950 tracking-tight">
                            Reseñas por invitación
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            {store.name} recibe calificaciones únicamente mediante enlaces verificados de compra.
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

    // Cargar catálogo activo del comercio (compatible con store_id y user_id heredado)
    const { data: rawProducts } = await supabaseAdmin
        .from('products')
        .select('id, name, image_url, category')
        .or(`store_id.eq.${store.id},user_id.eq.${store.user_id}`)
        .eq('status', 'active')
        .order('is_featured', { ascending: false })
        .order('display_order', { ascending: true })
        .limit(150);

    const products: PublicReviewProduct[] = (rawProducts || []).map((p: any) => ({
        id: Number(p.id),
        name: p.name || 'Artículo',
        imageUrl: p.image_url || null,
        category: p.category || null,
    }));

    return (
        <PublicReviewClient
            store={{
                name: store.name,
                slug: store.slug,
                logoUrl: store.logo_url || null,
                storeType: store.store_type || 'retail',
                primaryColor,
                primaryText,
            }}
            products={products}
        />
    );
}
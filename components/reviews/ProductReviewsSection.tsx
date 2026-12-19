'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Star, ShieldCheck, Camera, X, Store, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getSupabase } from '@/lib/supabase-client';

interface ReviewMedia {
    url: string;
    width?: number;
    height?: number;
}

interface PublicReview {
    id: string;
    customer_name: string;
    rating: number;
    variant_label: string | null;
    quick_tags: string[];
    comment: string | null;
    media_urls: ReviewMedia[];
    is_verified_purchase: boolean;
    merchant_reply: string | null;
    merchant_replied_at: string | null;
    created_at: string;
}

interface ProductReviewsSectionProps {
    productId: number;
    ratingAvg: number;
    ratingCount: number;
    ratingDistribution?: Record<string, number> | null;
    storeName?: string;
    isMono?: boolean;
}

// 🚀 CACHÉ EN MEMORIA CON TTL DE 2 MINUTOS (Reabrir el modal cuesta 0ms y 0 lecturas a Postgres)
const CACHE_TTL_MS = 2 * 60 * 1000;
const reviewsMemoryCache = new Map<number, { items: PublicReview[]; fetchedAt: number }>();

function formatRelativeDateEs(isoDate: string): string {
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 2) return 'Hace un momento';
    if (minutes < 60) return `Hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Hace ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Ayer';
    if (days < 30) return `Hace ${days} días`;
    return new Date(isoDate).toLocaleDateString('es-VE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

export default function ProductReviewsSection({
    productId,
    ratingAvg,
    ratingCount,
    ratingDistribution,
    storeName = 'La tienda',
    isMono = false,
}: ProductReviewsSectionProps) {
    const [reviews, setReviews] = useState<PublicReview[]>(() => {
        const cached = reviewsMemoryCache.get(productId);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
            return cached.items;
        }
        return [];
    });

    const [loading, setLoading] = useState(() => {
        const cached = reviewsMemoryCache.get(productId);
        return !(cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS);
    });

    const [onlyWithPhotos, setOnlyWithPhotos] = useState(false);
    const [visibleLimit, setVisibleLimit] = useState(3);
    const [lightboxPhoto, setLightboxPhoto] = useState<{
        url: string;
        customerName: string;
        rating: number;
        comment: string | null;
    } | null>(null);

    useEffect(() => {
        if (!productId || ratingCount <= 0) return;

        const cached = reviewsMemoryCache.get(productId);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
            setReviews(cached.items);
            setLoading(false);
            return;
        }

        let cancelled = false;
        setLoading(true);

        const supabase = getSupabase();
        supabase
            .from('product_reviews')
            .select(
                'id, customer_name, rating, variant_label, quick_tags, comment, media_urls, is_verified_purchase, merchant_reply, merchant_replied_at, created_at'
            )
            .eq('product_id', productId)
            .eq('status', 'approved')
            .order('created_at', { ascending: false })
            .limit(30)
            .then(({ data, error }: { data: PublicReview[] | null; error: any }) => {
                if (cancelled) return;
                if (!error && Array.isArray(data)) {
                    reviewsMemoryCache.set(productId, { items: data, fetchedAt: Date.now() });
                    setReviews(data);
                }
                setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [productId, ratingCount]);

    // Galería UGC consolidada (todas las fotos reales de compradores)
    const ugcPhotos = useMemo(() => {
        const list: Array<{
            url: string;
            customerName: string;
            rating: number;
            comment: string | null;
        }> = [];
        reviews.forEach((r) => {
            if (Array.isArray(r.media_urls)) {
                r.media_urls.forEach((m) => {
                    if (m?.url) {
                        list.push({
                            url: m.url,
                            customerName: r.customer_name,
                            rating: r.rating,
                            comment: r.comment,
                        });
                    }
                });
            }
        });
        return list;
    }, [reviews]);

    // Consenso automático: Top 3 etiquetas más repetidas por compradores satisfechos
    const topConsensusTags = useMemo(() => {
        const counts = new Map<string, number>();
        reviews.forEach((r) => {
            if (r.rating >= 4 && Array.isArray(r.quick_tags)) {
                r.quick_tags.forEach((tag) => {
                    counts.set(tag, (counts.get(tag) || 0) + 1);
                });
            }
        });
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([tag, count]) => ({ tag, count }));
    }, [reviews]);

    const filteredReviews = useMemo(() => {
        if (!onlyWithPhotos) return reviews;
        return reviews.filter((r) => Array.isArray(r.media_urls) && r.media_urls.length > 0);
    }, [reviews, onlyWithPhotos]);

    const displayedReviews = useMemo(
        () => filteredReviews.slice(0, visibleLimit),
        [filteredReviews, visibleLimit]
    );

    if (ratingCount <= 0) return null;

    const dist = ratingDistribution || {};
    const safeAvg = Number(ratingAvg || 0);

    return (
        <section
            aria-label="Reseñas de clientes"
            className="pt-6 border-t border-[var(--store-border)]/40 space-y-5"
        >
            {/* 1. CABECERA EJECUTIVA DE CALIFICACIÓN */}
            <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                    <span
                        className={`text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--store-surface-text)] block ${
                            isMono ? 'font-mono' : ''
                        }`}
                    >
                        Opiniones Verificadas
                    </span>
                    <div className="flex items-baseline gap-2.5">
                        <span className="text-3xl font-black text-[var(--store-text-main)] tabular-nums tracking-tight leading-none font-mono">
                            {safeAvg.toFixed(1)}
                        </span>
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                        key={s}
                                        size={12}
                                        strokeWidth={1.75}
                                        className={
                                            s <= Math.round(safeAvg)
                                                ? 'fill-amber-400 text-amber-400'
                                                : 'text-[var(--store-border)]'
                                        }
                                    />
                                ))}
                            </div>
                            <span className="text-[10px] font-mono text-[var(--store-surface-text)]">
                                {ratingCount} {ratingCount === 1 ? 'reseña' : 'reseñas'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Barras Ultra-Finas de Distribución */}
                <div className="w-32 sm:w-36 space-y-1 shrink-0 pt-1">
                    {[5, 4, 3, 2, 1].map((star) => {
                        const countForStar = Number(dist[String(star)] || 0);
                        const pct = ratingCount > 0 ? Math.round((countForStar / ratingCount) * 100) : 0;
                        return (
                            <div key={star} className="flex items-center gap-1.5">
                                <span className="text-[9px] font-mono text-[var(--store-surface-text)] w-2.5 text-right">
                                    {star}
                                </span>
                                <div className="flex-1 h-1 rounded-full bg-[var(--store-border)]/45 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-[var(--store-text-main)] transition-all duration-500"
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* 2. CONSENSO DE ETIQUETAS MÁS VOTADAS */}
            {topConsensusTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {topConsensusTags.map(({ tag, count }) => (
                        <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium bg-[var(--store-bg)] border border-[var(--store-border)]/60 text-[var(--store-text-main)]"
                        >
                            <span>{tag}</span>
                            {count > 1 && (
                                <span className="text-[9px] font-mono text-[var(--store-surface-text)]">
                                    · {count}
                                </span>
                            )}
                        </span>
                    ))}
                </div>
            )}

            {/* 3. TIRA DE FOTOS REALES DE CLIENTES (UGC STRIP) */}
            {ugcPhotos.length > 0 && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)]">
                            Fotos de compradores ({ugcPhotos.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setOnlyWithPhotos((prev) => !prev);
                                setVisibleLimit(5);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                                onlyWithPhotos
                                    ? 'bg-[var(--store-text-main)] text-[var(--store-bg)] border-[var(--store-text-main)]'
                                    : 'bg-transparent text-[var(--store-surface-text)] border-[var(--store-border)]/70 hover:text-[var(--store-text-main)]'
                            }`}
                        >
                            <Camera size={11} />
                            <span>Solo con fotos</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                        {ugcPhotos.slice(0, 12).map((photo, idx) => (
                            <button
                                key={`${photo.url}-${idx}`}
                                type="button"
                                onClick={() => setLightboxPhoto(photo)}
                                className="relative w-16 h-16 rounded-xl overflow-hidden border border-[var(--store-border)]/60 shrink-0 bg-[var(--store-bg)] hover:opacity-90 transition-opacity active:scale-95 cursor-pointer"
                            >
                                <img
                                    src={photo.url}
                                    alt={`Foto de ${photo.customerName}`}
                                    loading="lazy"
                                    className="w-full h-full object-cover"
                                />
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* 4. LISTA DE RESEÑAS EDITORIALES */}
            {loading ? (
                <div className="space-y-3 py-2">
                    {[1, 2].map((skeleton) => (
                        <div
                            key={skeleton}
                            className="p-3.5 rounded-xl border border-[var(--store-border)]/40 bg-[var(--store-bg)]/40 space-y-2 animate-pulse"
                        >
                            <div className="h-3 w-28 rounded bg-[var(--store-border)]/50" />
                            <div className="h-3 w-full rounded bg-[var(--store-border)]/40" />
                            <div className="h-3 w-2/3 rounded bg-[var(--store-border)]/30" />
                        </div>
                    ))}
                </div>
            ) : displayedReviews.length === 0 ? (
                <p className="text-xs text-[var(--store-surface-text)] py-2">
                    {onlyWithPhotos
                        ? 'No hay reseñas con fotografía todavía.'
                        : 'Aún no hay comentarios publicados.'}
                </p>
            ) : (
                <div className="divide-y divide-[var(--store-border)]/35">
                    {displayedReviews.map((review) => (
                        <article key={review.id} className="py-4 first:pt-1 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-bold text-[var(--store-text-main)] truncate">
                                            {review.customer_name}
                                        </span>
                                        {review.is_verified_purchase && (
                                            <span className="inline-flex items-center gap-0.5 text-[9px] font-mono font-medium uppercase tracking-wider text-emerald-700 bg-emerald-50/90 border border-emerald-200/60 px-1.5 py-0.5 rounded-full">
                                                <ShieldCheck size={10} />
                                                <span>Verificada</span>
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--store-surface-text)]">
                                        <span>{formatRelativeDateEs(review.created_at)}</span>
                                        {review.variant_label && (
                                            <>
                                                <span>·</span>
                                                <span className="truncate max-w-[160px]">
                                                    {review.variant_label}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                                    {[1, 2, 3, 4, 5].map((s) => (
                                        <Star
                                            key={s}
                                            size={11}
                                            strokeWidth={1.75}
                                            className={
                                                s <= review.rating
                                                    ? 'fill-amber-400 text-amber-400'
                                                    : 'text-[var(--store-border)]'
                                            }
                                        />
                                    ))}
                                </div>
                            </div>

                            {Array.isArray(review.quick_tags) && review.quick_tags.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                    {review.quick_tags.map((tag) => (
                                        <span
                                            key={tag}
                                            className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[var(--store-bg)] text-[var(--store-surface-text)] border border-[var(--store-border)]/50"
                                        >
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            )}

                            {review.comment && (
                                <p className="text-xs text-[var(--store-text-main)]/90 leading-relaxed whitespace-pre-line">
                                    {review.comment}
                                </p>
                            )}

                            {Array.isArray(review.media_urls) && review.media_urls.length > 0 && (
                                <div className="flex items-center gap-2 pt-0.5 overflow-x-auto no-scrollbar">
                                    {review.media_urls.map((m, idx) => (
                                        <button
                                            key={`${m.url}-${idx}`}
                                            type="button"
                                            onClick={() =>
                                                setLightboxPhoto({
                                                    url: m.url,
                                                    customerName: review.customer_name,
                                                    rating: review.rating,
                                                    comment: review.comment,
                                                })
                                            }
                                            className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--store-border)]/60 shrink-0 bg-[var(--store-bg)] hover:opacity-90 transition-opacity active:scale-95 cursor-pointer"
                                        >
                                            <img
                                                src={m.url}
                                                alt={`Foto de ${review.customer_name}`}
                                                loading="lazy"
                                                className="w-full h-full object-cover"
                                            />
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Respuesta Pública del Dueño */}
                            {review.merchant_reply && (
                                <div className="mt-2 ml-3 pl-3 border-l-2 border-[var(--store-border)] space-y-1">
                                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--store-text-main)]">
                                        <Store size={10} className="opacity-70" />
                                        <span>Respuesta de {storeName}</span>
                                    </div>
                                    <p className="text-[11px] text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line">
                                        {review.merchant_reply}
                                    </p>
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}

            {/* Botón Cargar Más */}
            {filteredReviews.length > visibleLimit && (
                <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 6)}
                    className="w-full py-2.5 rounded-xl border border-[var(--store-border)]/70 bg-transparent hover:bg-[var(--store-bg)] text-[11px] font-semibold text-[var(--store-text-main)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                    <span>
                        Ver más reseñas ({filteredReviews.length - visibleLimit} restantes)
                    </span>
                    <ChevronDown size={13} />
                </button>
            )}

            {/* Visor Ligero de Foto UGC */}
            <AnimatePresence>
                {lightboxPhoto && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setLightboxPhoto(null)}
                        className="fixed inset-0 z-[99999] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
                    >
                        <button
                            type="button"
                            onClick={() => setLightboxPhoto(null)}
                            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                            aria-label="Cerrar foto"
                        >
                            <X size={18} />
                        </button>

                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md space-y-3"
                        >
                            <div className="rounded-2xl overflow-hidden bg-black/40 border border-white/10 max-h-[70vh] flex items-center justify-center">
                                <img
                                    src={lightboxPhoto.url}
                                    alt={`Foto de ${lightboxPhoto.customerName}`}
                                    className="w-full h-full max-h-[70vh] object-contain"
                                />
                            </div>
                            <div className="px-1 text-white space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold">
                                        {lightboxPhoto.customerName}
                                    </span>
                                    <div className="flex items-center gap-0.5">
                                        {[1, 2, 3, 4, 5].map((s) => (
                                            <Star
                                                key={s}
                                                size={11}
                                                className={
                                                    s <= lightboxPhoto.rating
                                                        ? 'fill-amber-400 text-amber-400'
                                                        : 'text-white/25'
                                                }
                                            />
                                        ))}
                                    </div>
                                </div>
                                {lightboxPhoto.comment && (
                                    <p className="text-xs text-white/75 line-clamp-3 leading-relaxed">
                                        {lightboxPhoto.comment}
                                    </p>
                                )}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </section>
    );
}
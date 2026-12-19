'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Star,
    Search,
    Check,
    Loader2,
    Package,
    ArrowRight,
    ChevronRight,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { getOptimizedUrl } from '@/utils/cdn';
import { getQuickTags, RATING_LABELS } from '@/lib/reviews/constants';
import { submitPublicStoreReviewAction } from '@/app/actions/review-actions';

export interface PublicReviewProduct {
    id: number;
    name: string;
    imageUrl: string | null;
    category: string | null;
}

interface PublicReviewClientProps {
    store: {
        name: string;
        slug: string;
        logoUrl: string | null;
        storeType: string;
        primaryColor: string;
        primaryText: string;
    };
    products: PublicReviewProduct[];
}

const EASE_LUXURY = [0.16, 1, 0.3, 1] as const;

export default function PublicReviewClient({ store, products }: PublicReviewClientProps) {
    const [search, setSearch] = useState('');
    const [selectedProduct, setSelectedProduct] = useState<PublicReviewProduct | null>(null);
    const [rating, setRating] = useState(0);
    const [quickTags, setQuickTags] = useState<string[]>([]);
    const [comment, setComment] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const filteredProducts = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return products.slice(0, 24);
        return products
            .filter((p) => `${p.name} ${p.category || ''}`.toLowerCase().includes(q))
            .slice(0, 24);
    }, [products, search]);

    const activeTags = useMemo(
        () => (rating > 0 ? getQuickTags(store.storeType, rating) : []),
        [store.storeType, rating]
    );

    const handleSelectRating = (newRating: number) => {
        const prevPos = rating >= 4;
        const nextPos = newRating >= 4;
        if (rating > 0 && prevPos !== nextPos) {
            setQuickTags([]);
        }
        setRating(newRating);
    };

    const handleToggleTag = (tag: string) => {
        setQuickTags((prev) =>
            prev.includes(tag)
                ? prev.filter((t) => t !== tag)
                : prev.length < 5
                    ? [...prev, tag]
                    : prev
        );
    };

    const handleSubmit = async () => {
        if (!selectedProduct || rating === 0 || submitting) return;
        if (customerName.trim().length < 2) {
            toast.info('Escribe tu nombre para enviar tu calificación.');
            return;
        }

        setSubmitting(true);
        try {
            const res = await submitPublicStoreReviewAction({
                storeSlug: store.slug,
                productId: selectedProduct.id,
                customerName: customerName.trim(),
                rating,
                quickTags,
                comment: comment.trim() || undefined,
            });
            if (!res.success) {
                toast.error(res.error || 'No se pudo enviar tu reseña.');
                return;
            }
            setSubmitted(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {
            toast.error('Error de conexión. Intenta de nuevo.');
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-5 antialiased">
                <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.4, ease: EASE_LUXURY }}
                    className="w-full max-w-md bg-white border border-neutral-200/70 rounded-2xl p-8 text-center space-y-6 shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
                >
                    <div className="w-13 h-13 mx-auto rounded-full bg-emerald-50 border border-emerald-200/60 flex items-center justify-center text-emerald-700">
                        <Check className="w-6 h-6 stroke-[2]" />
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            {store.name}
                        </p>
                        <h1 className="text-xl font-black text-neutral-950 tracking-tight">
                            ¡Gracias por tu reseña!
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed max-w-xs mx-auto">
                            Recibimos tu opinión sobre <strong className="text-neutral-800">{selectedProduct?.name}</strong>. El equipo de {store.name} la verificará antes de publicarla.
                        </p>
                    </div>
                    <Link
                        href="/"
                        className="w-full h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95"
                        style={{ backgroundColor: store.primaryColor, color: store.primaryText }}
                    >
                        <span>Explorar {store.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </motion.div>
            </main>
        );
    }

    return (
        <main className="min-h-[100dvh] bg-[#FAFAFA] pb-28 antialiased selection:bg-neutral-900 selection:text-white">
            {/* Header Editorial */}
            <header className="sticky top-0 z-20 bg-[#FAFAFA]/90 backdrop-blur-md border-b border-neutral-200/60">
                <div className="max-w-lg mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {store.logoUrl ? (
                            <img
                                src={getOptimizedUrl(store.logoUrl)}
                                alt={store.name}
                                className="w-7 h-7 rounded-full object-cover border border-neutral-200/80 shrink-0 bg-white"
                            />
                        ) : (
                            <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black shrink-0"
                                style={{
                                    backgroundColor: store.primaryColor,
                                    color: store.primaryText,
                                }}
                            >
                                {store.name.charAt(0).toUpperCase()}
                            </div>
                        )}
                        <span className="text-xs font-bold text-neutral-950 truncate tracking-tight">
                            {store.name}
                        </span>
                    </div>
                    <Link
                        href="/"
                        className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-500 hover:text-neutral-950 transition-colors shrink-0"
                    >
                        Ver tienda
                    </Link>
                </div>
            </header>

            <div className="max-w-lg mx-auto px-4 sm:px-6 pt-7 space-y-6">
                <div className="space-y-1.5">
                    <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                        Tu Opinión Cuenta
                    </p>
                    <h1 className="text-2xl font-black text-neutral-950 tracking-tight leading-tight">
                        {selectedProduct
                            ? 'Califica tu experiencia'
                            : store.storeType === 'restaurant'
                                ? '¿Qué plato probaste?'
                                : '¿Qué artículo deseas calificar?'}
                    </h1>
                </div>

                {/* PASO 1: SELECTOR INSTANTÁNEO DE ARTÍCULO */}
                {!selectedProduct ? (
                    <div className="space-y-3.5">
                        <div className="relative">
                            <Search
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
                            />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={
                                    store.storeType === 'restaurant'
                                        ? 'Buscar plato o bebida...'
                                        : 'Buscar artículo del catálogo...'
                                }
                                className="w-full h-11 bg-white border border-neutral-200/80 focus:border-neutral-400 rounded-xl pl-10 pr-9 text-xs font-medium text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors shadow-[0_2px_10px_rgba(0,0,0,0.02)]"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {filteredProducts.length === 0 ? (
                            <div className="bg-white border border-neutral-200/70 rounded-2xl p-8 text-center text-xs text-neutral-500">
                                No encontramos artículos con ese nombre.
                            </div>
                        ) : (
                            <div className="bg-white border border-neutral-200/70 rounded-2xl divide-y divide-neutral-100 overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                                {filteredProducts.map((product) => (
                                    <button
                                        key={product.id}
                                        type="button"
                                        onClick={() => setSelectedProduct(product)}
                                        className="w-full p-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50/80 active:bg-neutral-100/60 transition-colors text-left cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 rounded-xl bg-neutral-100 border border-neutral-200/60 overflow-hidden shrink-0 flex items-center justify-center">
                                                {product.imageUrl ? (
                                                    <img
                                                        src={getOptimizedUrl(product.imageUrl)}
                                                        alt={product.name}
                                                        loading="lazy"
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <Package
                                                        size={16}
                                                        className="text-neutral-400"
                                                    />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-neutral-950 line-clamp-1">
                                                    {product.name}
                                                </p>
                                                {product.category && (
                                                    <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider truncate mt-0.5">
                                                        {product.category}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <ChevronRight
                                            size={15}
                                            className="text-neutral-300 shrink-0"
                                        />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    /* PASO 2: TARJETA DE CALIFICACIÓN PROGRESIVA */
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: EASE_LUXURY }}
                        className="space-y-4"
                    >
                        <section className="bg-white border border-neutral-200/70 rounded-2xl p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] space-y-5">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-xl bg-neutral-100 border border-neutral-200/60 overflow-hidden shrink-0 flex items-center justify-center">
                                        {selectedProduct.imageUrl ? (
                                            <img
                                                src={getOptimizedUrl(selectedProduct.imageUrl)}
                                                alt={selectedProduct.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <Package size={18} className="text-neutral-400" />
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="text-sm font-bold text-neutral-950 line-clamp-2 leading-snug">
                                            {selectedProduct.name}
                                        </h2>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedProduct(null);
                                        setRating(0);
                                        setQuickTags([]);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/70 text-[11px] font-medium text-neutral-600 shrink-0 cursor-pointer"
                                >
                                    Cambiar
                                </button>
                            </div>

                            {/* Estrellas 44px */}
                            <div className="flex flex-col items-center gap-2 pt-1">
                                <div className="flex items-center gap-1.5">
                                    {[1, 2, 3, 4, 5].map((starValue) => (
                                        <button
                                            key={starValue}
                                            type="button"
                                            onClick={() => handleSelectRating(starValue)}
                                            aria-label={`${starValue} estrellas`}
                                            className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform active:scale-90 hover:bg-neutral-50 cursor-pointer"
                                        >
                                            <Star
                                                className={`w-7 h-7 transition-all ${
                                                    starValue <= rating
                                                        ? 'fill-amber-400 text-amber-400 scale-105'
                                                        : 'text-neutral-200'
                                                }`}
                                                strokeWidth={1.6}
                                            />
                                        </button>
                                    ))}
                                </div>
                                <span className="text-[11px] font-medium text-neutral-500 h-4">
                                    {rating > 0
                                        ? RATING_LABELS[rating]
                                        : 'Toca una estrella para calificar'}
                                </span>
                            </div>

                            <AnimatePresence>
                                {rating > 0 && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.3, ease: EASE_LUXURY }}
                                        className="overflow-hidden"
                                    >
                                        <div className="pt-4 border-t border-neutral-100 space-y-4">
                                            <div className="space-y-2">
                                                <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                                                    {rating >= 4
                                                        ? '¿Qué fue lo mejor?'
                                                        : '¿Qué podríamos mejorar?'}
                                                </p>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {activeTags.map((tag) => {
                                                        const active = quickTags.includes(tag);
                                                        return (
                                                            <button
                                                                key={tag}
                                                                type="button"
                                                                onClick={() => handleToggleTag(tag)}
                                                                className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all active:scale-95 cursor-pointer ${
                                                                    active
                                                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                                                        : 'bg-neutral-50/70 text-neutral-600 border-neutral-200/70 hover:border-neutral-300'
                                                                }`}
                                                            >
                                                                {tag}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                                    Tu nombre *
                                                </label>
                                                <input
                                                    type="text"
                                                    value={customerName}
                                                    onChange={(e) =>
                                                        setCustomerName(e.target.value.slice(0, 36))
                                                    }
                                                    placeholder="Ej: María González"
                                                    className="w-full h-10 rounded-xl bg-neutral-50/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-400 px-3.5 text-xs font-medium text-neutral-900 outline-none transition-colors"
                                                />
                                            </div>

                                            <textarea
                                                rows={3}
                                                value={comment}
                                                onChange={(e) =>
                                                    setComment(e.target.value.slice(0, 1200))
                                                }
                                                placeholder="Cuéntanos tu experiencia (Opcional)..."
                                                className="w-full rounded-xl bg-neutral-50/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-400 px-3.5 py-2.5 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none resize-none transition-colors leading-relaxed"
                                            />
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </section>
                    </motion.div>
                )}
            </div>

            {/* Barra Sticky Inferior */}
            {selectedProduct && (
                <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-neutral-200/70">
                    <div className="max-w-lg mx-auto px-4 sm:px-6 py-3.5">
                        <button
                            type="button"
                            disabled={rating === 0 || customerName.trim().length < 2 || submitting}
                            onClick={handleSubmit}
                            className="w-full h-12 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            style={{
                                backgroundColor: store.primaryColor,
                                color: store.primaryText,
                            }}
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Enviando...</span>
                                </>
                            ) : (
                                <span>Enviar calificación</span>
                            )}
                        </button>
                    </div>
                </div>
            )}
        </main>
    );
}
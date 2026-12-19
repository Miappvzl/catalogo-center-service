'use client';

import React, { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Star,
    Camera,
    X,
    Check,
    Copy,
    Loader2,
    Sparkles,
    ShieldCheck,
    Package,
    ArrowRight,
    Pencil,
    AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase-client';
import { compressImage } from '@/utils/imageOptimizer';
import { getOptimizedUrl } from '@/utils/cdn';
import {
    ReviewIncentiveConfig,
    getQuickTags,
    formatIncentiveLabel,
    RATING_LABELS,
} from '@/lib/reviews/constants';
import {
    createReviewPhotoUploadUrlAction,
    submitVerifiedOrderReviewsAction,
    IssuedCouponResult,
} from '@/app/actions/review-actions';

export interface ReviewableOrderItem {
    productId: number;
    productName: string;
    imageUrl: string | null;
    variantId: string | null;
    variantLabel: string | null;
}

interface UploadedPhoto {
    url: string;
    width?: number;
    height?: number;
}

interface ItemDraft {
    rating: number;
    quickTags: string[];
    comment: string;
    photos: UploadedPhoto[];
    uploading: boolean;
}

interface MagicReviewClientProps {
    shortCode: string;
    orderNumber: number;
    defaultDisplayName: string;
    firstName: string;
    store: {
        name: string;
        slug: string;
        logoUrl: string | null;
        storeType: string;
        primaryColor: string;
        primaryText: string;
    };
    incentive: ReviewIncentiveConfig;
    items: ReviewableOrderItem[];
}

const EASE_LUXURY = [0.16, 1, 0.3, 1] as const;

function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve({ width: 0, height: 0 });
        };
        img.src = objectUrl;
    });
}

export default function MagicReviewClient({
    shortCode,
    orderNumber,
    defaultDisplayName,
    firstName,
    store,
    incentive,
    items,
}: MagicReviewClientProps) {
    const supabase = getSupabase();

    const [drafts, setDrafts] = useState<Record<number, ItemDraft>>(() => {
        const initial: Record<number, ItemDraft> = {};
        items.forEach((it) => {
            initial[it.productId] = {
                rating: 0,
                quickTags: [],
                comment: '',
                photos: [],
                uploading: false,
            };
        });
        return initial;
    });

    const [displayName, setDisplayName] = useState(defaultDisplayName);
    const [isEditingName, setIsEditingName] = useState(false);
    const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
    const [submitting, setSubmitting] = useState(false);
    const [copiedCoupon, setCopiedCoupon] = useState(false);

    const [result, setResult] = useState<{
        submittedCount: number;
        approvedCount: number;
        pendingCount: number;
        coupon: IssuedCouponResult | null;
        photoRequiredForCouponNotMet: boolean;
    } | null>(null);

    const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

    const ratedCount = useMemo(
        () => Object.values(drafts).filter((d) => d.rating > 0).length,
        [drafts]
    );

    const hasAnyPhoto = useMemo(
        () => Object.values(drafts).some((d) => d.photos.length > 0),
        [drafts]
    );

    const isAnyUploading = useMemo(
        () => Object.values(drafts).some((d) => d.uploading),
        [drafts]
    );

    const incentiveLabel = useMemo(() => formatIncentiveLabel(incentive), [incentive]);

    const handleSelectRating = (productId: number, newRating: number) => {
        setDrafts((prev) => {
            const current = prev[productId];
            if (!current) return prev;
            const prevWasPositive = current.rating >= 4;
            const nextIsPositive = newRating >= 4;
            // Si cruza de positivo (4-5) a constructivo (1-3) o viceversa, limpiamos chips incompatibles
            const shouldResetTags = current.rating > 0 && prevWasPositive !== nextIsPositive;

            return {
                ...prev,
                [productId]: {
                    ...current,
                    rating: newRating,
                    quickTags: shouldResetTags ? [] : current.quickTags,
                },
            };
        });
    };

    const handleToggleTag = (productId: number, tag: string) => {
        setDrafts((prev) => {
            const current = prev[productId];
            if (!current) return prev;
            const exists = current.quickTags.includes(tag);
            const nextTags = exists
                ? current.quickTags.filter((t) => t !== tag)
                : current.quickTags.length < 5
                    ? [...current.quickTags, tag]
                    : current.quickTags;

            return {
                ...prev,
                [productId]: {
                    ...current,
                    quickTags: nextTags,
                },
            };
        });
    };

    const handleCommentChange = (productId: number, value: string) => {
        setDrafts((prev) => ({
            ...prev,
            [productId]: {
                ...prev[productId],
                comment: value.slice(0, 1200),
            },
        }));
    };

    const handlePhotoUpload = async (
        productId: number,
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        // Permitir re-seleccionar el mismo archivo si el usuario lo borra
        e.target.value = '';
        if (!file) return;

        const currentPhotos = drafts[productId]?.photos || [];
        if (currentPhotos.length >= 3) {
            toast.info('Puedes subir hasta 3 fotos por artículo.');
            return;
        }

        if (!file.type.startsWith('image/')) {
            toast.error('Solo se admiten archivos de imagen.');
            return;
        }

        setDrafts((prev) => ({
            ...prev,
            [productId]: { ...prev[productId], uploading: true },
        }));

        try {
            // 1. Comprimir en cliente (1080px JPEG ~130KB, compatible con WebView de WhatsApp)
            const compressed = await compressImage(file, 1080, 0.78);
            if (compressed.size > 3 * 1024 * 1024) {
                throw new Error('La imagen sigue superando 3MB. Intenta con otra foto.');
            }

            const dims = await getImageDimensions(compressed);

            // 2. Solicitar Signed Upload URL efímera validada por token en servidor
            const signRes = await createReviewPhotoUploadUrlAction({
                shortCode,
                productId,
                fileExt: 'jpg',
            });

            if (!signRes.success || !signRes.data) {
                throw new Error(signRes.error || 'No se pudo autorizar la subida.');
            }

            // 3. Subida directa al bucket review-media usando el token firmado
            const { error: uploadErr } = await supabase.storage
                .from('review-media')
                .uploadToSignedUrl(signRes.data.path, signRes.data.token, compressed, {
                    contentType: 'image/jpeg',
                });

            if (uploadErr) {
                throw new Error('No se pudo subir la fotografía. Intenta nuevamente.');
            }

            setDrafts((prev) => ({
                ...prev,
                [productId]: {
                    ...prev[productId],
                    uploading: false,
                    photos: [
                        ...prev[productId].photos,
                        {
                            url: signRes.data!.publicUrl,
                            ...(dims.width > 0 ? { width: dims.width, height: dims.height } : {}),
                        },
                    ],
                },
            }));
        } catch (err: any) {
            toast.error(err?.message || 'Error al procesar la imagen.');
            setDrafts((prev) => ({
                ...prev,
                [productId]: { ...prev[productId], uploading: false },
            }));
        }
    };

    const handleRemovePhoto = (productId: number, idx: number) => {
        setDrafts((prev) => ({
            ...prev,
            [productId]: {
                ...prev[productId],
                photos: prev[productId].photos.filter((_, i) => i !== idx),
            },
        }));
    };

    const handleSubmit = async () => {
        if (ratedCount === 0 || submitting || isAnyUploading) return;

        setSubmitting(true);
        try {
            const payloadItems = items
                .filter((it) => (drafts[it.productId]?.rating || 0) > 0)
                .map((it) => {
                    const d = drafts[it.productId];
                    return {
                        productId: it.productId,
                        variantId: it.variantId,
                        variantLabel: it.variantLabel,
                        rating: d.rating,
                        quickTags: d.quickTags,
                        comment: d.comment.trim() || undefined,
                        mediaUrls: d.photos,
                    };
                });

            const res = await submitVerifiedOrderReviewsAction({
                shortCode,
                displayName: displayName.trim() || defaultDisplayName,
                items: payloadItems,
            });

            if (!res.success) {
                toast.error(res.error || 'No se pudo enviar tu reseña.');
                return;
            }

            setResult({
                submittedCount: res.submittedCount || payloadItems.length,
                approvedCount: res.approvedCount || 0,
                pendingCount: res.pendingCount || 0,
                coupon: res.coupon || null,
                photoRequiredForCouponNotMet: Boolean(res.photoRequiredForCouponNotMet),
            });
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {
            toast.error('Error de conexión. Intenta nuevamente.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCopyCoupon = (code: string) => {
        navigator.clipboard.writeText(code);
        setCopiedCoupon(true);
        toast.success('Código copiado al portapapeles');
        setTimeout(() => setCopiedCoupon(false), 2400);
    };

    // =========================================================================
    // PANTALLA FINAL: CONFIRMACIÓN + REVELACIÓN DE CUPÓN ÚNICO
    // =========================================================================
    if (result) {
        return (
            <main className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-4 sm:p-6 antialiased selection:bg-neutral-900 selection:text-white">
                <motion.div
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.45, ease: EASE_LUXURY }}
                    className="w-full max-w-md bg-white border border-neutral-200/70 rounded-2xl p-6 sm:p-8 shadow-[0_2px_10px_rgba(0,0,0,0.02)] space-y-6 text-center"
                >
                    <motion.div
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0.1, duration: 0.35, ease: EASE_LUXURY }}
                        className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200/60 flex items-center justify-center text-emerald-700"
                    >
                        <Check className="w-6 h-6 stroke-[2]" />
                    </motion.div>

                    <div className="space-y-2">
                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            {store.name} · Pedido #{orderNumber}
                        </p>
                        <h1 className="text-xl font-black text-neutral-950 tracking-tight">
                            {firstName ? `¡Gracias, ${firstName}!` : '¡Muchas gracias!'}
                        </h1>
                        <p className="text-xs text-neutral-500 leading-relaxed max-w-xs mx-auto">
                            {result.approvedCount > 0
                                ? `Tu calificación ya está publicada y ayudará a otros compradores en ${store.name}.`
                                : `Recibimos tu opinión con total atención. El equipo de ${store.name} revisará tus comentarios muy pronto.`}
                        </p>
                    </div>

                    {/* Revelación Dopamínica del Cupón Único */}
                    {result.coupon && (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2, duration: 0.4, ease: EASE_LUXURY }}
                            className="p-5 rounded-2xl bg-neutral-50/90 border border-neutral-200/80 space-y-4 text-center"
                        >
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[10px] font-mono font-medium uppercase tracking-widest">
                                <Sparkles className="w-3 h-3" />
                                <span>Recompensa Desbloqueada</span>
                            </div>

                            <div className="space-y-1">
                                <p className="text-xs font-semibold text-neutral-600">
                                    {result.coupon.discountType === 'fixed_usd'
                                        ? `$${result.coupon.discountValue.toFixed(2)} de descuento`
                                        : `${result.coupon.discountValue}% de descuento`}{' '}
                                    en tu próxima compra
                                </p>
                                <div className="py-2.5 px-4 rounded-xl bg-white border border-dashed border-neutral-300 flex items-center justify-between gap-2">
                                    <span className="font-mono font-black text-lg tracking-wider text-neutral-950 select-all mx-auto">
                                        {result.coupon.code}
                                    </span>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => handleCopyCoupon(result.coupon!.code)}
                                className="w-full h-10 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-200/80 text-neutral-900 text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                            >
                                {copiedCoupon ? (
                                    <>
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        <span className="text-emerald-700">¡Código copiado!</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy className="w-3.5 h-3.5 text-neutral-500" />
                                        <span>Copiar código de descuento</span>
                                    </>
                                )}
                            </button>

                            <p className="text-[10px] font-mono text-neutral-400">
                                Uso único · Válido hasta{' '}
                                {new Date(result.coupon.expiresAt).toLocaleDateString('es-VE')}
                                {result.coupon.minPurchaseUsd > 0
                                    ? ` · Compra mín. $${result.coupon.minPurchaseUsd.toFixed(2)}`
                                    : ''}
                            </p>
                        </motion.div>
                    )}

                    {result.photoRequiredForCouponNotMet && !result.coupon && (
                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/60 text-[11px] text-neutral-500">
                            El cupón de descuento requería incluir al menos una fotografía del pedido.
                        </div>
                    )}

                    <Link
                        href="/"
                        className="w-full h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95"
                        style={{
                            backgroundColor: store.primaryColor,
                            color: store.primaryText,
                        }}
                    >
                        <span>
                            {result.coupon ? `Usar en ${store.name}` : `Volver a ${store.name}`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </motion.div>
            </main>
        );
    }

    // =========================================================================
    // EXPERIENCIA DE CAPTURA EN 15 SEGUNDOS (MOBILE-FIRST 375PX)
    // =========================================================================
    return (
        <main className="min-h-[100dvh] bg-[#FAFAFA] pb-32 antialiased selection:bg-neutral-900 selection:text-white">
            {/* Header Editorial Minimalista */}
            <header className="sticky top-0 z-20 bg-[#FAFAFA]/90 backdrop-blur-md border-b border-neutral-200/60">
                <div className="max-w-lg mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {store.logoUrl && !brokenImages['store-logo'] ? (
                            <img
                                src={getOptimizedUrl(store.logoUrl)}
                                alt={store.name}
                                onError={() =>
                                    setBrokenImages((prev) => ({ ...prev, 'store-logo': true }))
                                }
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

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-neutral-200/70 text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-500 shrink-0">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>#{orderNumber}</span>
                    </span>
                </div>
            </header>

            <div className="max-w-lg mx-auto px-4 sm:px-6 pt-7 space-y-6">
                {/* Título y Saludo Editorial */}
                <div className="space-y-2">
                    <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                        Compra Verificada · 15 Segundos
                    </p>
                    <h1 className="text-2xl font-black text-neutral-950 tracking-tight leading-tight">
                        {firstName
                            ? `Hola ${firstName}, ¿qué tal tu pedido?`
                            : '¿Cómo fue tu experiencia?'}
                    </h1>
                    <p className="text-xs text-neutral-500 leading-relaxed">
                        {items.length === 1
                            ? 'Toca las estrellas para calificar tu artículo. Sin registros ni formularios largos.'
                            : `Toca las estrellas para calificar los artículos de tu pedido (${items.length}).`}
                    </p>
                </div>

                {/* Banner de Incentivo (Solo si el comercio lo tiene activo) */}
                {incentive.enabled && (
                    <div
                        className={`p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                            !incentive.require_photo || hasAnyPhoto
                                ? 'bg-emerald-50/70 border-emerald-200/60'
                                : 'bg-white border-neutral-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.02)]'
                        }`}
                    >
                        <div className="w-8 h-8 rounded-lg bg-emerald-100/70 text-emerald-700 flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs font-bold text-neutral-950 leading-snug">
                                Desbloquea {incentiveLabel}
                            </p>
                            <p className="text-[11px] text-neutral-600 leading-relaxed">
                                {incentive.require_photo
                                    ? hasAnyPhoto
                                        ? '¡Foto añadida! Al enviar recibirás tu cupón exclusivo al instante.'
                                        : 'Califica y sube al menos 1 foto real de tu pedido para desbloquear tu cupón único.'
                                    : 'Al enviar tu calificación recibirás un cupón exclusivo para tu próxima compra.'}
                            </p>
                        </div>
                    </div>
                )}

                {/* Tarjetas de Artículos con Divulgación Progresiva */}
                <div className="space-y-4">
                    {items.map((item) => {
                        const draft = drafts[item.productId];
                        if (!draft) return null;
                        const activeTags =
                            draft.rating > 0 ? getQuickTags(store.storeType, draft.rating) : [];
                        const imgKey = `prod-${item.productId}`;

                        return (
                            <motion.section
                                key={item.productId}
                                layout
                                transition={{ duration: 0.3, ease: EASE_LUXURY }}
                                className="bg-white border border-neutral-200/70 rounded-2xl p-4 sm:p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] space-y-4"
                            >
                                {/* Cabecera del Producto */}
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-14 h-14 rounded-xl bg-neutral-100 border border-neutral-200/60 overflow-hidden shrink-0 flex items-center justify-center">
                                        {item.imageUrl && !brokenImages[imgKey] ? (
                                            <img
                                                src={getOptimizedUrl(item.imageUrl)}
                                                alt={item.productName}
                                                onError={() =>
                                                    setBrokenImages((prev) => ({
                                                        ...prev,
                                                        [imgKey]: true,
                                                    }))
                                                }
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <Package className="w-5 h-5 text-neutral-400 stroke-[1.5]" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        <h2 className="text-sm font-bold text-neutral-950 leading-snug line-clamp-2 tracking-tight">
                                            {item.productName}
                                        </h2>
                                        {item.variantLabel && (
                                            <p className="text-[10px] font-mono text-neutral-400 truncate uppercase tracking-wider">
                                                {item.variantLabel}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Selector de Estrellas Táctiles (Hitbox 44x44px) */}
                                <div className="pt-1 flex flex-col items-center gap-2">
                                    <div
                                        className="flex items-center justify-center gap-1.5"
                                        role="radiogroup"
                                        aria-label={`Calificación para ${item.productName}`}
                                    >
                                        {[1, 2, 3, 4, 5].map((starValue) => {
                                            const active = starValue <= draft.rating;
                                            return (
                                                <button
                                                    key={starValue}
                                                    type="button"
                                                    onClick={() =>
                                                        handleSelectRating(item.productId, starValue)
                                                    }
                                                    aria-label={`${starValue} estrellas`}
                                                    className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform duration-200 active:scale-90 hover:bg-neutral-50 cursor-pointer"
                                                >
                                                    <Star
                                                        className={`w-7 h-7 transition-all duration-200 ${
                                                            active
                                                                ? 'fill-amber-400 text-amber-400 scale-105'
                                                                : 'text-neutral-200 hover:text-neutral-300'
                                                        }`}
                                                        strokeWidth={1.6}
                                                    />
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <span className="text-[11px] font-medium text-neutral-500 h-4">
                                        {draft.rating > 0
                                            ? RATING_LABELS[draft.rating]
                                            : 'Toca una estrella para calificar'}
                                    </span>
                                </div>

                                {/* Paso 2 y 3: Desbloqueo Progresivo tras Tocar Estrellas */}
                                <AnimatePresence initial={false}>
                                    {draft.rating > 0 && (
                                        <motion.div
                                            key="details"
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            transition={{ duration: 0.3, ease: EASE_LUXURY }}
                                            className="overflow-hidden"
                                        >
                                            <div className="pt-4 border-t border-neutral-100 space-y-4">
                                                {/* Etiquetas Rápidas de 1 Toque (Cero Teclado) */}
                                                <div className="space-y-2">
                                                    <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                                                        {draft.rating >= 4
                                                            ? '¿Qué fue lo mejor? (1 toque)'
                                                            : '¿Qué podríamos mejorar?'}
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {activeTags.map((tag) => {
                                                            const selected =
                                                                draft.quickTags.includes(tag);
                                                            return (
                                                                <button
                                                                    key={tag}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleToggleTag(
                                                                            item.productId,
                                                                            tag
                                                                        )
                                                                    }
                                                                    className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-200 active:scale-95 cursor-pointer ${
                                                                        selected
                                                                            ? 'bg-neutral-950 text-white border-neutral-950'
                                                                            : 'bg-neutral-50/70 text-neutral-600 border-neutral-200/70 hover:border-neutral-300 hover:text-neutral-900'
                                                                    }`}
                                                                >
                                                                    {tag}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>

                                                {/* Fotos Reales UGC (Cámara/Galería + Compresión Cliente) */}
                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                                                            Foto real (Opcional · Máx. 3)
                                                        </p>
                                                        {incentive.enabled &&
                                                            incentive.require_photo &&
                                                            !hasAnyPhoto && (
                                                                <span className="text-[10px] font-mono font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
                                                                    Desbloquea cupón
                                                                </span>
                                                            )}
                                                    </div>

                                                    <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                                                        {draft.photos.map((photo, idx) => (
                                                            <div
                                                                key={photo.url}
                                                                className="relative w-16 h-16 rounded-xl overflow-hidden border border-neutral-200/80 shrink-0 bg-neutral-100"
                                                            >
                                                                <img
                                                                    src={photo.url}
                                                                    alt={`Foto ${idx + 1}`}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleRemovePhoto(
                                                                            item.productId,
                                                                            idx
                                                                        )
                                                                    }
                                                                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-neutral-950/80 text-white flex items-center justify-center hover:bg-neutral-950 transition-colors cursor-pointer"
                                                                    aria-label="Eliminar foto"
                                                                >
                                                                    <X className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        ))}

                                                        {draft.photos.length < 3 && (
                                                            <>
                                                                <input
                                                                    ref={(el) => {
                                                                        fileInputRefs.current[
                                                                            item.productId
                                                                        ] = el;
                                                                    }}
                                                                    type="file"
                                                                    accept="image/*"
                                                                    onChange={(e) =>
                                                                        handlePhotoUpload(
                                                                            item.productId,
                                                                            e
                                                                        )
                                                                    }
                                                                    className="hidden"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    disabled={draft.uploading}
                                                                    onClick={() =>
                                                                        fileInputRefs.current[
                                                                            item.productId
                                                                        ]?.click()
                                                                    }
                                                                    className="h-16 px-4 rounded-xl border border-dashed border-neutral-300 hover:border-neutral-400 bg-neutral-50/50 hover:bg-neutral-50 text-neutral-600 flex items-center justify-center gap-2 transition-all active:scale-95 shrink-0 disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    {draft.uploading ? (
                                                                        <>
                                                                            <Loader2 className="w-4 h-4 animate-spin text-neutral-500" />
                                                                            <span className="text-[11px] font-medium">
                                                                                Subiendo...
                                                                            </span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Camera className="w-4 h-4 stroke-[1.75]" />
                                                                            <span className="text-[11px] font-semibold">
                                                                                Añadir foto
                                                                            </span>
                                                                        </>
                                                                    )}
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Comentario Opcional */}
                                                <div className="space-y-1.5">
                                                    <textarea
                                                        rows={2}
                                                        value={draft.comment}
                                                        onChange={(e) =>
                                                            handleCommentChange(
                                                                item.productId,
                                                                e.target.value
                                                            )
                                                        }
                                                        placeholder={
                                                            draft.rating >= 4
                                                                ? '¿Algo más que quieras destacar? (Opcional)'
                                                                : 'Cuéntanos brevemente qué ocurrió para poder ayudarte...'
                                                        }
                                                        className="w-full rounded-xl bg-neutral-50/70 focus:bg-white border border-neutral-200/80 focus:border-neutral-400 px-3.5 py-2.5 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none resize-none transition-colors leading-relaxed"
                                                    />
                                                    {draft.comment.length > 200 && (
                                                        <p className="text-right text-[10px] font-mono text-neutral-400">
                                                            {draft.comment.length}/1200
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.section>
                        );
                    })}
                </div>

                {/* Alias Público Editable con Cero Fricción */}
                <div className="bg-white border border-neutral-200/70 rounded-2xl px-4 py-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
                    {isEditingName ? (
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value.slice(0, 36))}
                                placeholder="Tu nombre público..."
                                autoFocus
                                className="flex-1 min-w-0 bg-neutral-50 border border-neutral-200 focus:border-neutral-400 rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-900 outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => setIsEditingName(false)}
                                className="px-3 py-1.5 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                                Listo
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                    Se publicará como
                                </span>
                                <span className="text-xs font-semibold text-neutral-900 truncate block mt-0.5">
                                    {displayName || defaultDisplayName}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsEditingName(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/70 text-[11px] font-medium text-neutral-600 hover:text-neutral-900 transition-colors shrink-0 cursor-pointer"
                            >
                                <Pencil className="w-3 h-3" />
                                <span>Cambiar</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Barra Sticky Inferior (Thumb Zone 375px) */}
            <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-neutral-200/70">
                <div className="max-w-lg mx-auto px-4 sm:px-6 py-3.5 space-y-2">
                    {incentive.enabled &&
                        incentive.require_photo &&
                        ratedCount > 0 &&
                        !hasAnyPhoto && (
                            <p className="text-[10px] text-amber-700 flex items-center justify-center gap-1.5 font-medium">
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                <span>
                                    Añade 1 foto arriba si deseas desbloquear tu {incentiveLabel}
                                </span>
                            </p>
                        )}

                    <button
                        type="button"
                        disabled={ratedCount === 0 || submitting || isAnyUploading}
                        onClick={handleSubmit}
                        className="w-full h-12 rounded-xl text-xs font-semibold tracking-tight flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        style={{
                            backgroundColor: store.primaryColor,
                            color: store.primaryText,
                        }}
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Enviando calificación...</span>
                            </>
                        ) : isAnyUploading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Subiendo fotografía...</span>
                            </>
                        ) : (
                            <span>
                                {ratedCount === 0
                                    ? 'Selecciona una calificación'
                                    : items.length > 1
                                        ? `Enviar calificación (${ratedCount}/${items.length})`
                                        : incentive.enabled &&
                                            (!incentive.require_photo || hasAnyPhoto)
                                            ? 'Enviar y desbloquear cupón'
                                            : 'Enviar calificación'}
                            </span>
                        )}
                    </button>
                </div>
            </div>
        </main>
    );
}
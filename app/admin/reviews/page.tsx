'use client';

import React, { Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    Star,
    AlertCircle,
    ShieldCheck,
    CheckCircle2,
    EyeOff,
    MessageSquareReply,
    Search,
    RefreshCcw,
    Loader2,
    Package,
    Camera,
    SlidersHorizontal,
    X,
    Send,
    Copy,
    Check,
    SendHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { getOptimizedUrl } from '@/utils/cdn';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import {
    getMerchantReviewsDashboardAction,
    moderateReviewAction,
    replyToReviewAction,
    MerchantReviewsDashboardData,
    MerchantReviewRow,
} from '@/app/actions/review-actions';
import ReviewsSettingsPanel from '@/components/admin/reviews/ReviewsSettingsPanel';
import RequestReviewsTab from '@/components/admin/reviews/RequestReviewsTab';

type TabKey = 'request' | 'pending' | 'approved' | 'hidden' | 'settings';

const MODERATION_REASON_LABELS: Record<string, string> = {
    recovery_shield_low_rating: '3★ o menos',
    public_link_review: 'Enlace abierto',
    content_filter: 'Texto por revisar',
    photo_review: 'Incluye foto',
    manual_mode: 'Revisión manual',
};

function formatDateVE(iso: string) {
    return new Date(iso).toLocaleDateString('es-VE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function ReviewsDashboardInner() {
    const searchParams = useSearchParams();
    const initialTabParam = searchParams.get('tab');

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [dashboard, setDashboard] = useState<MerchantReviewsDashboardData | null>(null);

    const [activeTab, setActiveTab] = useState<TabKey>(() => {
        if (
            initialTabParam === 'request' ||
            initialTabParam === 'pending' ||
            initialTabParam === 'approved' ||
            initialTabParam === 'hidden' ||
            initialTabParam === 'settings'
        ) {
            return initialTabParam;
        }
        return 'request';
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [starFilter, setStarFilter] = useState<'all' | '5' | '4' | 'low'>('all');
    const [mutatingId, setMutatingId] = useState<string | null>(null);

    // Editor inline de Respuesta Pública
    const [replyingId, setReplyingId] = useState<string | null>(null);
    const [replyDraft, setReplyDraft] = useState('');
    const [savingReply, setSavingReply] = useState(false);

    // Visor de foto
    const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
    const [copiedQuickLink, setCopiedQuickLink] = useState(false);

    const fetchDashboard = useCallback(
        async (isInitial = false) => {
            if (isInitial) setLoading(true);
            else setRefreshing(true);

            try {
                const res = await getMerchantReviewsDashboardAction();
                if (!res.success || !res.data) {
                    toast.error(res.error || 'No se pudo cargar el apartado de reseñas.');
                    return;
                }
                setDashboard(res.data);

                // Selección inteligente de pestaña inicial cuando no viene ?tab=
                if (isInitial && !initialTabParam) {
                    if (res.data.kpis.totalPending > 0) {
                        setActiveTab('pending');
                    } else if (res.data.kpis.totalApproved === 0) {
                        setActiveTab('request');
                    } else {
                        setActiveTab('approved');
                    }
                }
            } catch {
                toast.error('Error de conexión al cargar reseñas.');
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [initialTabParam]
    );

    useEffect(() => {
        fetchDashboard(true);
    }, [fetchDashboard]);

    const handleOrderInvited = (orderId: string, shortCode: string, sentAt: string) => {
        setDashboard((prev) => {
            if (!prev) return prev;
            const updatedOrders = prev.eligibleOrders.map((o) =>
                o.id === orderId
                    ? {
                          ...o,
                          invitation: {
                              short_code: shortCode,
                              sent_at: sentAt,
                              opened_at: o.invitation?.opened_at || null,
                              completed_at: o.invitation?.completed_at || null,
                          },
                      }
                    : o
            );
            const uninvitedOrdersCount = updatedOrders.filter(
                (o) => !o.invitation?.sent_at && !o.invitation?.completed_at
            ).length;

            return {
                ...prev,
                eligibleOrders: updatedOrders,
                kpis: {
                    ...prev.kpis,
                    uninvitedOrdersCount,
                },
            };
        });
    };

    const handleModerate = async (
        review: MerchantReviewRow,
        nextStatus: 'approved' | 'hidden' | 'pending'
    ) => {
        setMutatingId(review.id);
        try {
            const res = await moderateReviewAction(review.id, nextStatus);
            if (!res.success) {
                toast.error(res.error || 'No se pudo actualizar.');
                return;
            }

            setDashboard((prev) => {
                if (!prev) return prev;
                const updatedReviews = prev.reviews.map((r) =>
                    r.id === review.id
                        ? {
                              ...r,
                              status: nextStatus,
                              moderation_reason:
                                  nextStatus === 'approved' ? null : r.moderation_reason,
                          }
                        : r
                );
                const approved = updatedReviews.filter((r) => r.status === 'approved');
                const avgRating =
                    approved.length > 0
                        ? Number(
                              (
                                  approved.reduce((acc, r) => acc + r.rating, 0) / approved.length
                              ).toFixed(2)
                          )
                        : 0;

                return {
                    ...prev,
                    reviews: updatedReviews,
                    kpis: {
                        ...prev.kpis,
                        avgRating,
                        totalApproved: approved.length,
                        totalPending: updatedReviews.filter((r) => r.status === 'pending').length,
                        totalHidden: updatedReviews.filter((r) => r.status === 'hidden').length,
                    },
                };
            });

            toast.success(
                nextStatus === 'approved'
                    ? 'Reseña publicada en tu tienda'
                    : nextStatus === 'hidden'
                        ? 'Reseña ocultada del catálogo'
                        : 'Movida a Por revisar'
            );
        } finally {
            setMutatingId(null);
        }
    };

    const handleSubmitReply = async (review: MerchantReviewRow, approveOnReply: boolean) => {
        if (!replyDraft.trim()) {
            toast.info('Escribe una respuesta antes de enviar.');
            return;
        }
        setSavingReply(true);
        try {
            const res = await replyToReviewAction({
                reviewId: review.id,
                replyText: replyDraft,
                approveIfPending: approveOnReply,
            });
            if (!res.success) {
                toast.error(res.error || 'No se pudo publicar la respuesta.');
                return;
            }

            const nowISO = new Date().toISOString();
            setDashboard((prev) => {
                if (!prev) return prev;
                const updatedReviews = prev.reviews.map((r) =>
                    r.id === review.id
                        ? {
                              ...r,
                              merchant_reply: replyDraft.trim(),
                              merchant_replied_at: nowISO,
                              status: approveOnReply ? 'approved' : r.status,
                              moderation_reason: approveOnReply ? null : r.moderation_reason,
                          }
                        : r
                );
                const approved = updatedReviews.filter((r) => r.status === 'approved');
                const avgRating =
                    approved.length > 0
                        ? Number(
                              (
                                  approved.reduce((acc, r) => acc + r.rating, 0) / approved.length
                              ).toFixed(2)
                          )
                        : 0;

                return {
                    ...prev,
                    reviews: updatedReviews,
                    kpis: {
                        ...prev.kpis,
                        avgRating,
                        totalApproved: approved.length,
                        totalPending: updatedReviews.filter((r) => r.status === 'pending').length,
                        totalHidden: updatedReviews.filter((r) => r.status === 'hidden').length,
                    },
                };
            });

            setReplyingId(null);
            setReplyDraft('');
            toast.success(
                approveOnReply
                    ? 'Respuesta guardada y reseña publicada'
                    : 'Respuesta pública actualizada'
            );
        } finally {
            setSavingReply(false);
        }
    };

    const handleCopyQuickPublicLink = async () => {
        if (!dashboard?.store.slug) return;
        const host = window.location.host.replace('www.', '');
        const url = `${window.location.protocol}//${dashboard.store.slug}.${host}/review`;
        await navigator.clipboard.writeText(url);
        setCopiedQuickLink(true);
        toast.success('Enlace abierto de reseñas copiado');
        setTimeout(() => setCopiedQuickLink(false), 2000);
    };

    const isReviewListTab =
        activeTab === 'pending' || activeTab === 'approved' || activeTab === 'hidden';

    const filteredReviews = useMemo(() => {
        if (!dashboard || !isReviewListTab) return [];
        const q = searchQuery.trim().toLowerCase();

        return dashboard.reviews.filter((r) => {
            if (r.status !== activeTab) return false;
            if (starFilter === '5' && r.rating !== 5) return false;
            if (starFilter === '4' && r.rating !== 4) return false;
            if (starFilter === 'low' && r.rating > 3) return false;
            if (q) {
                const hay = `${r.product_name} ${r.customer_name} ${r.comment || ''} ${
                    r.order_number || ''
                }`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [dashboard, isReviewListTab, activeTab, searchQuery, starFilter]);

    const hasLowRatingPending = useMemo(
        () => Boolean(dashboard?.reviews.some((r) => r.status === 'pending' && r.rating <= 3)),
        [dashboard]
    );

    return (
        <div className="min-h-screen bg-[#F6F6F6] pb-24 font-sans text-neutral-900 flex flex-col antialiased selection:bg-neutral-900 selection:text-white">
            {/* HEADER STICKY CLEANLOOK */}
            <header className="bg-[#F6F6F6]/95 backdrop-blur-md border-b border-neutral-200/50 sticky top-0 z-30 px-4 md:px-8 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <Link
                        href="/admin"
                        className="w-9 h-9 bg-white rounded-lg flex items-center justify-center border border-neutral-200/60 hover:border-neutral-300 transition-colors shrink-0 shadow-xs"
                    >
                        <ArrowLeft size={16} className="text-neutral-500 hover:text-neutral-900" />
                    </Link>
                    <div className="min-w-0">
                        <h1 className="font-bold text-base tracking-tight leading-none text-neutral-950 truncate">
                            Reseñas de clientes
                        </h1>
                        <p className="text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest mt-1 truncate">
                            Opiniones, solicitudes y descuentos
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {dashboard?.config.allow_public_link && (
                        <button
                            type="button"
                            onClick={handleCopyQuickPublicLink}
                            className="h-9 px-3 bg-white hover:bg-neutral-50 border border-neutral-200/70 rounded-lg text-[11px] font-semibold text-neutral-800 flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                            title="Copiar enlace abierto de reseñas"
                        >
                            {copiedQuickLink ? (
                                <Check size={13} className="text-emerald-600" />
                            ) : (
                                <Copy size={13} className="text-neutral-500" />
                            )}
                            <span className="hidden sm:inline">
                                {copiedQuickLink ? 'Copiado' : 'Enlace abierto'}
                            </span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => fetchDashboard(false)}
                        disabled={refreshing}
                        className="w-9 h-9 bg-white rounded-lg flex items-center justify-center border border-neutral-200/60 hover:border-neutral-300 transition-all active:scale-95 shrink-0 shadow-xs cursor-pointer"
                        title="Actualizar"
                    >
                        <RefreshCcw
                            size={15}
                            className={`text-neutral-500 ${refreshing ? 'animate-spin' : ''}`}
                        />
                    </button>
                </div>
            </header>

            <div className="max-w-5xl w-full mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
                {loading || !dashboard ? (
                    <div className="py-24 flex flex-col items-center justify-center gap-3 text-neutral-400">
                        <Loader2 size={24} className="animate-spin" />
                        <span className="text-xs font-mono uppercase tracking-widest">
                            Cargando reseñas...
                        </span>
                    </div>
                ) : (
                    <>
                        {/* 4 KPI CARDS SIMPLES Y DIRECTAS */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                            <div className="bg-white p-4 md:p-5 rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-1.5">
                                <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 truncate">
                                    Calificación
                                </p>
                                <div className="flex items-baseline gap-1.5">
                                    <span className="text-2xl md:text-3xl font-black font-mono tabular-nums text-neutral-950">
                                        {dashboard.kpis.avgRating > 0
                                            ? dashboard.kpis.avgRating.toFixed(1)
                                            : '—'}
                                    </span>
                                    <Star size={16} className="fill-amber-400 text-amber-400" />
                                </div>
                                <p className="text-[10px] text-neutral-400 font-medium">
                                    {dashboard.kpis.totalApproved}{' '}
                                    {dashboard.kpis.totalApproved === 1
                                        ? 'publicada'
                                        : 'publicadas'}
                                </p>
                            </div>

                            <div className="bg-white p-4 md:p-5 rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-1.5">
                                <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 truncate">
                                    Por revisar
                                </p>
                                <span
                                    className={`text-2xl md:text-3xl font-black font-mono tabular-nums block ${
                                        dashboard.kpis.totalPending > 0
                                            ? 'text-amber-600'
                                            : 'text-neutral-950'
                                    }`}
                                >
                                    {dashboard.kpis.totalPending}
                                </span>
                                <p className="text-[10px] text-neutral-400 font-medium">
                                    {dashboard.kpis.totalPending > 0
                                        ? 'Esperan tu visto bueno'
                                        : 'Todo al día'}
                                </p>
                            </div>

                            <div className="bg-white p-4 md:p-5 rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-1.5">
                                <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 truncate">
                                    Con fotos
                                </p>
                                <div className="flex items-baseline gap-1.5">
                                    <span className="text-2xl md:text-3xl font-black font-mono tabular-nums text-neutral-950">
                                        {dashboard.kpis.withPhotosCount}
                                    </span>
                                    <Camera size={14} className="text-neutral-400" />
                                </div>
                                <p className="text-[10px] text-neutral-400 font-medium">
                                    Fotos de compradores
                                </p>
                            </div>

                            <div className="bg-white p-4 md:p-5 rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-1.5">
                                <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 truncate">
                                    Cupones usados
                                </p>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-2xl md:text-3xl font-black font-mono tabular-nums text-emerald-700">
                                        {dashboard.kpis.couponsRedeemed}
                                    </span>
                                    <span className="text-xs font-mono text-neutral-400">
                                        /{dashboard.kpis.couponsIssued}
                                    </span>
                                </div>
                                <p className="text-[10px] text-neutral-400 font-medium">
                                    {dashboard.config.incentive.enabled
                                        ? 'Descuento activo'
                                        : 'Descuento desactivado'}
                                </p>
                            </div>
                        </div>

                        {/* PESTAÑAS PRINCIPALES + BUSCADOR */}
                        <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
                            <div className="flex bg-neutral-100/80 p-1 rounded-xl border border-neutral-200/60 overflow-x-auto no-scrollbar">
                                {[
                                    {
                                        id: 'request' as TabKey,
                                        label: 'Pedir reseñas',
                                        icon: SendHorizontal,
                                        count: dashboard.kpis.uninvitedOrdersCount,
                                        highlightType:
                                            dashboard.kpis.uninvitedOrdersCount > 0
                                                ? 'dark'
                                                : 'muted',
                                    },
                                    {
                                        id: 'pending' as TabKey,
                                        label: 'Por revisar',
                                        count: dashboard.kpis.totalPending,
                                        highlightType:
                                            dashboard.kpis.totalPending > 0 ? 'amber' : 'muted',
                                    },
                                    {
                                        id: 'approved' as TabKey,
                                        label: 'Publicadas',
                                        count: dashboard.kpis.totalApproved,
                                        highlightType: 'muted',
                                    },
                                    {
                                        id: 'hidden' as TabKey,
                                        label: 'Ocultas',
                                        count: dashboard.kpis.totalHidden,
                                        highlightType: 'muted',
                                    },
                                    {
                                        id: 'settings' as TabKey,
                                        label: 'Configuración',
                                        icon: SlidersHorizontal,
                                    },
                                ].map((tab) => {
                                    const active = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setActiveTab(tab.id)}
                                            className={`shrink-0 px-3.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                                                active
                                                    ? 'bg-white text-neutral-950 shadow-xs border border-neutral-200/60'
                                                    : 'text-neutral-500 hover:text-neutral-900 border border-transparent'
                                            }`}
                                        >
                                            {tab.icon && <tab.icon size={12} />}
                                            <span>{tab.label}</span>
                                            {typeof tab.count === 'number' && (
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-full font-mono text-[9px] font-bold leading-none ${
                                                        tab.highlightType === 'amber'
                                                            ? 'bg-amber-100 text-amber-800'
                                                            : tab.highlightType === 'dark'
                                                                ? 'bg-neutral-900 text-white'
                                                                : 'bg-neutral-200/70 text-neutral-600'
                                                    }`}
                                                >
                                                    {tab.count}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            {isReviewListTab && (
                                <div className="flex items-center gap-2">
                                    <div className="relative flex-1 md:w-56">
                                        <Search
                                            size={14}
                                            className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                                        />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Buscar producto o cliente..."
                                            className="w-full h-9 bg-white border border-neutral-200/70 focus:border-neutral-400 rounded-xl pl-8 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors"
                                        />
                                    </div>

                                    <select
                                        value={starFilter}
                                        onChange={(e) => setStarFilter(e.target.value as any)}
                                        className="h-9 px-2.5 bg-white border border-neutral-200/70 rounded-xl text-[11px] font-semibold text-neutral-700 outline-none cursor-pointer"
                                    >
                                        <option value="all">Todas ★</option>
                                        <option value="5">Solo 5★</option>
                                        <option value="4">Solo 4★</option>
                                        <option value="low">3★ o menos</option>
                                    </select>
                                </div>
                            )}
                        </div>

                        {/* CONTENIDO POR PESTAÑA */}
                        {activeTab === 'request' ? (
                            <RequestReviewsTab
                                store={dashboard.store}
                                config={dashboard.config}
                                orders={dashboard.eligibleOrders}
                                onOrderInvited={handleOrderInvited}
                                onGoToSettings={() => setActiveTab('settings')}
                            />
                        ) : activeTab === 'settings' ? (
                            <ReviewsSettingsPanel
                                storeSlug={dashboard.store.slug}
                                initialConfig={dashboard.config}
                                onSaved={(updated) =>
                                    setDashboard((prev) =>
                                        prev ? { ...prev, config: updated } : prev
                                    )
                                }
                            />
                        ) : (
                            <div className="space-y-4">
                                {/* Consejo claro cuando hay reseñas bajas por revisar */}
                                {activeTab === 'pending' && hasLowRatingPending && (
                                    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/70 flex items-start gap-3">
                                        <AlertCircle
                                            size={17}
                                            className="text-amber-700 shrink-0 mt-0.5"
                                        />
                                        <div className="space-y-1 text-xs text-amber-950 leading-relaxed">
                                            <p className="font-bold">
                                                Antes de publicar reseñas bajas
                                            </p>
                                            <p className="text-[11px] text-amber-900/85">
                                                Estas opiniones aún no se ven en tu tienda. Si un cliente tuvo un inconveniente, escríbele primero por WhatsApp para solucionarlo; luego puedes publicar tu respuesta explicando cómo lo resolviste.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {filteredReviews.length === 0 ? (
                                    <div className="bg-white rounded-xl border border-neutral-200/60 py-16 px-6 text-center space-y-3 shadow-[0_1px_3px_rgba(0,0,0,0.01)]">
                                        <div className="w-11 h-11 mx-auto rounded-xl bg-neutral-50 border border-neutral-200/60 flex items-center justify-center text-neutral-400">
                                            <Star size={18} />
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-xs font-bold text-neutral-900">
                                                {activeTab === 'pending'
                                                    ? 'No tienes reseñas por revisar'
                                                    : activeTab === 'approved'
                                                        ? 'Todavía no hay reseñas publicadas'
                                                        : 'No tienes reseñas ocultas'}
                                            </p>
                                            <p className="text-[11px] text-neutral-500 max-w-sm mx-auto leading-relaxed">
                                                {activeTab === 'approved'
                                                    ? 'Empieza invitando por WhatsApp a tus últimos compradores desde la pestaña "Pedir reseñas".'
                                                    : 'Cuando llegue una opinión que necesite tu visto bueno, aparecerá aquí.'}
                                            </p>
                                        </div>
                                        {activeTab === 'approved' && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('request')}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold hover:bg-black transition-colors cursor-pointer"
                                            >
                                                <SendHorizontal size={12} />
                                                <span>Ir a Pedir reseñas</span>
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-3.5">
                                        {filteredReviews.map((review) => {
                                            const isMutating = mutatingId === review.id;
                                            const isLowCritical = review.rating <= 3;
                                            const isReplyingThis = replyingId === review.id;

                                            const recoveryMessage = `¡Hola ${
                                                review.customer_name.split(' ')[0]
                                            }! Te escribimos de *${
                                                dashboard.store.name
                                            }*. Vimos tu calificación sobre *${
                                                review.product_name
                                            }*${
                                                review.order_number
                                                    ? ` (Pedido #${review.order_number})`
                                                    : ''
                                            } y queremos ayudarte a solucionarlo cuanto antes.`;

                                            return (
                                                <article
                                                    key={review.id}
                                                    className="bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-4 md:p-5 space-y-4"
                                                >
                                                    {/* Cabecera: Producto + Cliente + Estrellas */}
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className="w-11 h-11 rounded-lg bg-neutral-100 border border-neutral-200/60 overflow-hidden shrink-0 flex items-center justify-center">
                                                                {review.product_image ? (
                                                                    <img
                                                                        src={getOptimizedUrl(
                                                                            review.product_image
                                                                        )}
                                                                        alt={review.product_name}
                                                                        className="w-full h-full object-cover"
                                                                    />
                                                                ) : (
                                                                    <Package
                                                                        size={16}
                                                                        className="text-neutral-400"
                                                                    />
                                                                )}
                                                            </div>
                                                            <div className="min-w-0 space-y-0.5">
                                                                <p className="text-xs font-bold text-neutral-950 truncate">
                                                                    {review.product_name}
                                                                </p>
                                                                <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-neutral-500">
                                                                    <span className="font-semibold text-neutral-700">
                                                                        {review.customer_name}
                                                                    </span>
                                                                    <span>·</span>
                                                                    <span className="font-mono text-[10px]">
                                                                        {formatDateVE(
                                                                            review.created_at
                                                                        )}
                                                                    </span>
                                                                    {review.order_number && (
                                                                        <>
                                                                            <span>·</span>
                                                                            <span className="font-mono text-[10px] text-neutral-600">
                                                                                Pedido #{review.order_number}
                                                                            </span>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                                            <div className="flex items-center gap-0.5">
                                                                {[1, 2, 3, 4, 5].map((s) => (
                                                                    <Star
                                                                        key={s}
                                                                        size={13}
                                                                        className={
                                                                            s <= review.rating
                                                                                ? 'fill-amber-400 text-amber-400'
                                                                                : 'text-neutral-200'
                                                                        }
                                                                    />
                                                                ))}
                                                            </div>
                                                            <div className="flex items-center gap-1.5">
                                                                {review.is_verified_purchase ? (
                                                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 font-mono text-[9px] font-bold uppercase tracking-wider">
                                                                        <ShieldCheck size={10} />
                                                                        <span>Compra real</span>
                                                                    </span>
                                                                ) : (
                                                                    <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200/70 text-neutral-500 font-mono text-[9px] font-bold uppercase tracking-wider">
                                                                        Enlace abierto
                                                                    </span>
                                                                )}

                                                                {review.status === 'pending' &&
                                                                    review.moderation_reason && (
                                                                        <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/70 text-amber-800 font-mono text-[9px] font-bold uppercase tracking-wider">
                                                                            {MODERATION_REASON_LABELS[
                                                                                review
                                                                                    .moderation_reason
                                                                            ] || 'Por revisar'}
                                                                        </span>
                                                                    )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Chips y Comentario */}
                                                    {(review.quick_tags.length > 0 ||
                                                        review.comment ||
                                                        review.variant_label) && (
                                                        <div className="space-y-2">
                                                            {review.variant_label && (
                                                                <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider">
                                                                    Opción: {review.variant_label}
                                                                </p>
                                                            )}
                                                            {review.quick_tags.length > 0 && (
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {review.quick_tags.map((t) => (
                                                                        <span
                                                                            key={t}
                                                                            className="px-2.5 py-0.5 rounded-full bg-neutral-50 border border-neutral-200/70 text-[10px] font-medium text-neutral-700"
                                                                        >
                                                                            {t}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                            {review.comment && (
                                                                <p className="text-xs text-neutral-800 leading-relaxed whitespace-pre-line">
                                                                    {review.comment}
                                                                </p>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Fotos de clientes */}
                                                    {review.media_urls.length > 0 && (
                                                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                                                            {review.media_urls.map((m, idx) => (
                                                                <button
                                                                    key={`${m.url}-${idx}`}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setPreviewPhoto(m.url)
                                                                    }
                                                                    className="w-16 h-16 rounded-xl overflow-hidden border border-neutral-200/80 shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
                                                                >
                                                                    <img
                                                                        src={m.url}
                                                                        alt="Foto de cliente"
                                                                        className="w-full h-full object-cover"
                                                                    />
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Contacto directo WhatsApp para reseñas bajas */}
                                                    {isLowCritical && review.customer_phone && (
                                                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                            <span className="text-[11px] font-medium text-amber-950">
                                                                Habla con tu cliente por WhatsApp para resolver su caso.
                                                            </span>
                                                            <a
                                                                href={`https://wa.me/${review.customer_phone.replace(
                                                                    /\D/g,
                                                                    ''
                                                                )}?text=${encodeURIComponent(
                                                                    recoveryMessage
                                                                )}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors shrink-0"
                                                            >
                                                                <WhatsAppIcon
                                                                    size={12}
                                                                    className="fill-current"
                                                                />
                                                                <span>Escribir por WhatsApp</span>
                                                            </a>
                                                        </div>
                                                    )}

                                                    {/* Respuesta Pública Existente */}
                                                    {review.merchant_reply && !isReplyingThis && (
                                                        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/60 flex items-start justify-between gap-3">
                                                            <div className="space-y-1 min-w-0">
                                                                <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-400">
                                                                    Tu respuesta pública
                                                                </p>
                                                                <p className="text-xs text-neutral-700 leading-relaxed whitespace-pre-line">
                                                                    {review.merchant_reply}
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setReplyingId(review.id);
                                                                    setReplyDraft(
                                                                        review.merchant_reply || ''
                                                                    );
                                                                }}
                                                                className="text-[10px] font-semibold text-neutral-500 hover:text-neutral-950 underline shrink-0 cursor-pointer"
                                                            >
                                                                Editar
                                                            </button>
                                                        </div>
                                                    )}

                                                    {/* Editor Inline de Respuesta */}
                                                    {isReplyingThis && (
                                                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-2.5">
                                                            <textarea
                                                                rows={2}
                                                                autoFocus
                                                                value={replyDraft}
                                                                onChange={(e) =>
                                                                    setReplyDraft(
                                                                        e.target.value.slice(0, 1000)
                                                                    )
                                                                }
                                                                placeholder="Escribe una respuesta amable que podrán leer todos los visitantes de tu tienda..."
                                                                className="w-full rounded-lg bg-white border border-neutral-200 focus:border-neutral-400 px-3 py-2 text-xs text-neutral-900 outline-none resize-none"
                                                            />
                                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setReplyingId(null);
                                                                        setReplyDraft('');
                                                                    }}
                                                                    className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
                                                                >
                                                                    Cancelar
                                                                </button>

                                                                {review.status === 'pending' ? (
                                                                    <button
                                                                        type="button"
                                                                        disabled={savingReply}
                                                                        onClick={() =>
                                                                            handleSubmitReply(
                                                                                review,
                                                                                true
                                                                            )
                                                                        }
                                                                        className="px-3.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                                                    >
                                                                        {savingReply ? (
                                                                            <Loader2
                                                                                size={12}
                                                                                className="animate-spin"
                                                                            />
                                                                        ) : (
                                                                            <Send size={12} />
                                                                        )}
                                                                        <span>
                                                                            Responder y Publicar
                                                                        </span>
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        disabled={savingReply}
                                                                        onClick={() =>
                                                                            handleSubmitReply(
                                                                                review,
                                                                                false
                                                                            )
                                                                        }
                                                                        className="px-3.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                                                    >
                                                                        {savingReply ? (
                                                                            <Loader2
                                                                                size={12}
                                                                                className="animate-spin"
                                                                            />
                                                                        ) : (
                                                                            <Send size={12} />
                                                                        )}
                                                                        <span>
                                                                            Guardar Respuesta
                                                                        </span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Barra de Acciones */}
                                                    <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setReplyingId(review.id);
                                                                setReplyDraft(
                                                                    review.merchant_reply || ''
                                                                );
                                                            }}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-[11px] font-semibold text-neutral-700 transition-colors cursor-pointer"
                                                        >
                                                            <MessageSquareReply size={13} />
                                                            <span>
                                                                {review.merchant_reply
                                                                    ? 'Editar respuesta'
                                                                    : 'Responder'}
                                                            </span>
                                                        </button>

                                                        <div className="flex items-center gap-2">
                                                            {review.status !== 'hidden' && (
                                                                <button
                                                                    type="button"
                                                                    disabled={isMutating}
                                                                    onClick={() =>
                                                                        handleModerate(
                                                                            review,
                                                                            'hidden'
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-neutral-200/80 hover:border-rose-200 text-[11px] font-semibold text-neutral-600 hover:text-rose-700 transition-colors disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    <EyeOff size={13} />
                                                                    <span>Ocultar</span>
                                                                </button>
                                                            )}

                                                            {review.status !== 'approved' && (
                                                                <button
                                                                    type="button"
                                                                    disabled={isMutating}
                                                                    onClick={() =>
                                                                        handleModerate(
                                                                            review,
                                                                            'approved'
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    {isMutating ? (
                                                                        <Loader2
                                                                            size={12}
                                                                            className="animate-spin"
                                                                        />
                                                                    ) : (
                                                                        <CheckCircle2 size={13} />
                                                                    )}
                                                                    <span>Publicar</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* VISOR LIGHTBOX DE FOTO */}
            <AnimatePresence>
                {previewPhoto && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setPreviewPhoto(null)}
                        className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <button
                            type="button"
                            onClick={() => setPreviewPhoto(null)}
                            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                        <img
                            src={previewPhoto}
                            alt="Foto de reseña"
                            onClick={(e) => e.stopPropagation()}
                            className="max-w-full max-h-[82vh] rounded-2xl object-contain"
                        />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default function AdminReviewsPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center">
                    <Loader2 size={24} className="animate-spin text-neutral-400" />
                </div>
            }
        >
            <ReviewsDashboardInner />
        </Suspense>
    );
}
'use client';

import React, { useState, useMemo } from 'react';
import {
    Search,
    Copy,
    Check,
    Loader2,
    CheckCircle2,
    Sparkles,
    Link2,
    ExternalLink,
    ShoppingBag,
    Clock,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import {
    EligibleOrderForReview,
    getOrCreateOrderReviewInvitationAction,
} from '@/app/actions/review-actions';
import {
    StoreReviewsConfig,
    buildWhatsAppReviewMessage,
    formatIncentiveLabel,
} from '@/lib/reviews/constants';

interface RequestReviewsTabProps {
    store: {
        id: string;
        name: string;
        slug: string;
        storeType: string;
    };
    config: StoreReviewsConfig;
    orders: EligibleOrderForReview[];
    onOrderInvited: (orderId: string, shortCode: string, sentAt: string) => void;
    onGoToSettings: () => void;
}

type OrderSubFilter = 'uninvited' | 'sent' | 'completed' | 'all';

const ORDER_STATUS_LABELS: Record<string, string> = {
    completed: 'Entregado',
    shipped: 'Enviado',
    paid: 'Pagado',
};

export default function RequestReviewsTab({
    store,
    config,
    orders,
    onOrderInvited,
    onGoToSettings,
}: RequestReviewsTabProps) {
    const [subFilter, setSubFilter] = useState<OrderSubFilter>(() => {
        const hasUninvited = orders.some(
            (o) => !o.invitation?.sent_at && !o.invitation?.completed_at
        );
        return hasUninvited ? 'uninvited' : 'all';
    });
    const [search, setSearch] = useState('');
    const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
    const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
    const [copiedPublicLink, setCopiedPublicLink] = useState(false);

    const buildStoreUrl = (path: string) => {
        if (typeof window === 'undefined') return '';
        const host = window.location.host.replace('www.', '');
        return `${window.location.protocol}//${store.slug}.${host}${path}`;
    };

    const publicReviewUrl = useMemo(
        () => buildStoreUrl('/review'),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [store.slug]
    );

    const counts = useMemo(() => {
        const uninvited = orders.filter(
            (o) => !o.invitation?.sent_at && !o.invitation?.completed_at
        ).length;
        const sent = orders.filter(
            (o) => Boolean(o.invitation?.sent_at) && !o.invitation?.completed_at
        ).length;
        const completed = orders.filter((o) => Boolean(o.invitation?.completed_at)).length;
        return { uninvited, sent, completed, all: orders.length };
    }, [orders]);

    const filteredOrders = useMemo(() => {
        const q = search.trim().toLowerCase();
        return orders.filter((order) => {
            const isCompleted = Boolean(order.invitation?.completed_at);
            const isSent = Boolean(order.invitation?.sent_at) && !isCompleted;
            const isUninvited = !isSent && !isCompleted;

            if (subFilter === 'uninvited' && !isUninvited) return false;
            if (subFilter === 'sent' && !isSent) return false;
            if (subFilter === 'completed' && !isCompleted) return false;

            if (q) {
                const hay = `${order.order_number} ${order.customer_name} ${order.product_names.join(
                    ' '
                )}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [orders, subFilter, search]);

    const handleRequestWhatsApp = async (order: EligibleOrderForReview) => {
        if (!order.customer_phone) {
            toast.info('Este pedido no tiene WhatsApp registrado. Usa "Copiar enlace".');
            return;
        }

        // Abrimos ventana síncronamente para evitar bloqueador de popups en iOS Safari
        const waWindow = window.open('', '_blank');
        setBusyOrderId(order.id);

        try {
            const res = await getOrCreateOrderReviewInvitationAction(order.id);
            if (!res.success || !res.data) {
                waWindow?.close();
                toast.error(res.error || 'No se pudo preparar el enlace.');
                return;
            }

            const reviewUrl = buildStoreUrl(`/review/${res.data.shortCode}`);
            const message = buildWhatsAppReviewMessage({
                customerName: res.data.customerName,
                storeName: res.data.storeName,
                storeType: res.data.storeType,
                orderNumber: res.data.orderNumber,
                reviewUrl,
                incentive: res.data.incentive,
            });

            const cleanPhone = order.customer_phone.replace(/\D/g, '');
            const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

            onOrderInvited(order.id, res.data.shortCode, res.data.sentAt);

            if (waWindow && !waWindow.closed) {
                waWindow.location.href = waUrl;
            } else {
                window.location.href = waUrl;
            }
        } catch {
            waWindow?.close();
            toast.error('Error al abrir WhatsApp. Intenta nuevamente.');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleCopyOrderLink = async (order: EligibleOrderForReview) => {
        setBusyOrderId(order.id);
        try {
            const res = await getOrCreateOrderReviewInvitationAction(order.id);
            if (!res.success || !res.data) {
                toast.error(res.error || 'No se pudo generar el enlace.');
                return;
            }

            const reviewUrl = buildStoreUrl(`/review/${res.data.shortCode}`);
            await navigator.clipboard.writeText(reviewUrl);
            onOrderInvited(order.id, res.data.shortCode, res.data.sentAt);
            setCopiedOrderId(order.id);
            toast.success(`Enlace del pedido #${order.order_number} copiado`);
            setTimeout(() => setCopiedOrderId(null), 2000);
        } catch {
            toast.error('No se pudo copiar el enlace.');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleCopyPublicLink = async () => {
        if (!publicReviewUrl) return;
        await navigator.clipboard.writeText(publicReviewUrl);
        setCopiedPublicLink(true);
        toast.success('Enlace abierto copiado al portapapeles');
        setTimeout(() => setCopiedPublicLink(false), 2000);
    };

    return (
        <div className="space-y-6">
            {/* 1. GUÍA SIMPLE: DOS FORMAS DE CONSEGUIR RESEÑAS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Opción 1: Pedidos reales (Destacada) */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-5 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-neutral-950 text-white text-[9px] font-mono font-bold uppercase tracking-wider">
                                Opción 1 · Recomendada
                            </span>
                            {config.incentive.enabled && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[9px] font-mono font-bold uppercase tracking-wider">
                                    <Sparkles size={10} />
                                    <span>Da {formatIncentiveLabel(config.incentive)}</span>
                                </span>
                            )}
                        </div>
                        <h2 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Pide reseñas directamente a tus compradores
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Toca <strong className="text-neutral-800">Pedir por WhatsApp</strong> en cualquier compra de la lista de abajo. Tu cliente recibe un enlace directo para calificar en 15 segundos sin crear cuenta, su opinión lleva sello de compra real y desbloquea tu cupón si lo activaste.
                        </p>
                    </div>

                    {!config.incentive.enabled && (
                        <button
                            type="button"
                            onClick={onGoToSettings}
                            className="self-start inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700 hover:text-neutral-950 underline underline-offset-4 cursor-pointer"
                        >
                            <Sparkles size={12} className="text-emerald-600" />
                            <span>¿Quieres regalar un descuento a quien deje reseña? Actívalo aquí</span>
                        </button>
                    )}
                </div>

                {/* Opción 2: Enlace abierto para redes / mostrador */}
                <div className="lg:col-span-5 bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-5 flex flex-col justify-between gap-3.5">
                    <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            <Link2 size={11} />
                            <span>Opción 2 · Redes o Local</span>
                        </span>
                        <h2 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Enlace abierto de tu tienda
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Compártelo en Instagram, estados de WhatsApp o en un QR en tu local. Quien entre elige qué producto probó y deja su opinión. Por seguridad, estas opiniones siempre llegan primero a <strong className="text-neutral-800">Por revisar</strong> y no regalan cupón.
                        </p>
                    </div>

                    {config.allow_public_link ? (
                        <div className="flex items-center gap-2 pt-1">
                            <button
                                type="button"
                                onClick={handleCopyPublicLink}
                                className="flex-1 h-9 px-3 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                            >
                                {copiedPublicLink ? (
                                    <>
                                        <Check size={13} className="text-emerald-400" />
                                        <span>Enlace copiado</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={13} />
                                        <span>Copiar enlace abierto</span>
                                    </>
                                )}
                            </button>
                            <a
                                href={publicReviewUrl || `/${store.slug}/review`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-9 px-3 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0"
                            >
                                <span>Ver</span>
                                <ExternalLink size={12} />
                            </a>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onGoToSettings}
                            className="h-9 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <SlidersHorizontal size={12} />
                            <span>Activar enlace abierto en Configuración</span>
                        </button>
                    )}
                </div>
            </div>

            {/* 2. LISTA ACCIONABLE DE COMPRAS REALES */}
            <section className="bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] overflow-hidden">
                <div className="p-4 md:p-5 border-b border-neutral-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Compras recientes para pedir reseña
                        </h3>
<p className="text-[11px] text-neutral-500 mt-0.5">
                            Mostramos tus pedidos pagados, enviados o entregados con WhatsApp registrado.
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="flex bg-neutral-100/80 p-1 rounded-lg border border-neutral-200/60 overflow-x-auto no-scrollbar">
                            {[
                                { id: 'uninvited' as OrderSubFilter, label: 'Sin pedir', count: counts.uninvited },
                                { id: 'sent' as OrderSubFilter, label: 'Enviados', count: counts.sent },
                                { id: 'completed' as OrderSubFilter, label: 'Calificados', count: counts.completed },
                                { id: 'all' as OrderSubFilter, label: 'Todos', count: counts.all },
                            ].map((pill) => (
                                <button
                                    key={pill.id}
                                    type="button"
                                    onClick={() => setSubFilter(pill.id)}
                                    className={`shrink-0 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                                        subFilter === pill.id
                                            ? 'bg-white text-neutral-950 shadow-2xs'
                                            : 'text-neutral-500 hover:text-neutral-900'
                                    }`}
                                >
                                    <span>{pill.label}</span>
                                    <span className="font-mono text-[9px] text-neutral-400">
                                        {pill.count}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className="relative sm:w-52">
                            <Search
                                size={13}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                            />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar cliente o #..."
                                className="w-full h-8.5 bg-neutral-50 focus:bg-white border border-neutral-200/80 focus:border-neutral-400 rounded-lg pl-8 pr-7 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                                >
                                    <X size={12} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {filteredOrders.length === 0 ? (
                    <div className="py-14 px-6 text-center space-y-2.5">
                        <div className="w-10 h-10 mx-auto rounded-xl bg-neutral-50 border border-neutral-200/60 flex items-center justify-center text-neutral-400">
                            <ShoppingBag size={17} />
                        </div>
                        <p className="text-xs font-bold text-neutral-900">
                            {subFilter === 'uninvited'
                                ? '¡Excelente! Ya invitaste a todos tus compradores recientes'
                                : 'No hay pedidos en esta vista'}
                        </p>
                        <p className="text-[11px] text-neutral-500 max-w-sm mx-auto leading-relaxed">
                            {orders.length === 0
                                ? 'En cuanto marques un pedido como pagado, enviado o entregado, aparecerá aquí listo para pedir reseña.'
                                : 'Prueba cambiando el filtro superior para ver invitaciones enviadas o completadas.'}
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-neutral-100">
                        {filteredOrders.map((order) => {
                            const isCompleted = Boolean(order.invitation?.completed_at);
                            const isSent = Boolean(order.invitation?.sent_at) && !isCompleted;
                            const isBusy = busyOrderId === order.id;
                            const isCopied = copiedOrderId === order.id;

                            const productsPreview =
                                order.product_names.length > 1
                                    ? `${order.product_names[0]} + ${order.product_names.length - 1} más`
                                    : order.product_names[0];

                            return (
                                <div
                                    key={order.id}
                                    className="p-4 md:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-neutral-50/50 transition-colors"
                                >
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-mono font-bold text-xs text-neutral-950">
                                                #{order.order_number}
                                            </span>
                                            <span className="text-xs font-semibold text-neutral-900 truncate max-w-[200px]">
                                                {order.customer_name}
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200/60 text-neutral-600 font-mono text-[9px] font-bold uppercase tracking-wider">
                                                {ORDER_STATUS_LABELS[order.status] || order.status}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-neutral-500">
                                            <span className="truncate max-w-[260px]">
                                                {productsPreview}
                                            </span>
                                            <span>·</span>
                                            <span className="font-mono text-[10px] text-neutral-400">
                                                {new Date(order.created_at).toLocaleDateString('es-VE', {
                                                    day: 'numeric',
                                                    month: 'short',
                                                })}
                                            </span>
                                            {isSent && (
                                                <>
                                                    <span>·</span>
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-neutral-600">
                                                        <Clock size={10} />
                                                        {order.invitation?.opened_at
                                                            ? 'Abrió el enlace'
                                                            : 'Enlace enviado'}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {isCompleted ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[11px] font-semibold">
                                                <CheckCircle2 size={13} />
                                                <span>Ya calificó</span>
                                            </span>
                                        ) : (
                                            <>
                                                {order.customer_phone && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleRequestWhatsApp(order)}
                                                        className={`h-9 px-3.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${
                                                            isSent
                                                                ? 'bg-white hover:bg-neutral-100 border border-neutral-200/80 text-neutral-800'
                                                                : 'bg-neutral-950 hover:bg-black text-white shadow-2xs'
                                                        }`}
                                                    >
                                                        {isBusy ? (
                                                            <Loader2 size={13} className="animate-spin" />
                                                        ) : (
                                                            <WhatsAppIcon
                                                                size={13}
                                                                className="fill-current shrink-0"
                                                            />
                                                        )}
                                                        <span>
                                                            {isSent
                                                                ? 'Reenviar WhatsApp'
                                                                : 'Pedir por WhatsApp'}
                                                        </span>
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => handleCopyOrderLink(order)}
                                                    className="h-9 px-3 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                                    title="Copiar enlace directo de este pedido"
                                                >
                                                    {isCopied ? (
                                                        <Check size={13} className="text-emerald-600" />
                                                    ) : (
                                                        <Copy size={13} />
                                                    )}
                                                    <span className={order.customer_phone ? 'hidden sm:inline' : ''}>
                                                        {isCopied ? 'Copiado' : 'Copiar link'}
                                                    </span>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}
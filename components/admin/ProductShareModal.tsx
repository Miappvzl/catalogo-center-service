'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import {
    X,
    Copy,
    Check,
    Share2,
    ExternalLink,
    Package,
    AlertTriangle,
    EyeOff,
    Link2,
} from 'lucide-react';
import { toast } from 'sonner';
import { getOptimizedUrl } from '@/utils/cdn';
import { formatUSD, formatVES } from '@/utils/currency';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import {
    buildProductShareUrl,
    buildAdminProductWhatsAppMessage,
    copyTextToClipboard,
    shareOrCopyProduct,
} from '@/lib/products/share';

export interface ShareableAdminProduct {
    productId: string;
    name: string;
    image: string | null;
    listPrice: number;
    cashPrice: number;
    compareAtPrice: number | null;
    status: 'active' | 'draft';
    stock: number;
    variantLabel?: string | null;
}

interface ProductShareModalProps {
    product: ShareableAdminProduct;
    storeSlug: string;
    storeName: string;
    activeRate: number;
    rateLabel?: string;
    onClose: () => void;
}

export default function ProductShareModal({
    product,
    storeSlug,
    storeName,
    activeRate,
    rateLabel = 'Ref. BCV',
    onClose,
}: ProductShareModalProps) {
    const [copiedUrl, setCopiedUrl] = useState(false);
    const [copiedPitch, setCopiedPitch] = useState(false);
    const [canNativeShare, setCanNativeShare] = useState(false);

    useEffect(() => {
        setCanNativeShare(
            typeof navigator !== 'undefined' && typeof navigator.share === 'function'
        );

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const shareUrl = useMemo(
        () =>
            buildProductShareUrl({
                storeSlug,
                productId: product.productId,
            }),
        [storeSlug, product.productId]
    );

    const whatsappMessage = useMemo(
        () =>
            buildAdminProductWhatsAppMessage({
                productName: product.name,
                storeName,
                listPriceUsd: product.listPrice,
                cashPriceUsd: product.cashPrice,
                compareAtUsd: product.compareAtPrice,
                activeRate,
                rateLabel,
                shareUrl,
                variantLabel: product.variantLabel,
                isOutOfStock: product.stock <= 0,
            }),
        [product, storeName, activeRate, rateLabel, shareUrl]
    );

    const whatsappHref = useMemo(
        () => `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
        [whatsappMessage]
    );

    const handleCopyUrl = async () => {
        const ok = await copyTextToClipboard(shareUrl);
        if (!ok) {
            toast.error('No se pudo copiar el enlace.');
            return;
        }
        setCopiedUrl(true);
        toast.success('Enlace directo copiado');
        setTimeout(() => setCopiedUrl(false), 2200);
    };

    const handleCopyPitch = async () => {
        const ok = await copyTextToClipboard(whatsappMessage);
        if (!ok) {
            toast.error('No se pudo copiar la ficha.');
            return;
        }
        setCopiedPitch(true);
        toast.success('Ficha con precio y enlace copiada');
        setTimeout(() => setCopiedPitch(false), 2200);
    };

    const handleNativeShare = async () => {
        const outcome = await shareOrCopyProduct({
            productName: product.name,
            storeName,
            priceUsd: product.listPrice,
            shareUrl,
            preferNativeShare: true,
        });
        if (outcome === 'copied') {
            setCopiedUrl(true);
            toast.success('Enlace directo copiado');
            setTimeout(() => setCopiedUrl(false), 2200);
        }
    };

    const isDraft = product.status === 'draft';
    const isOutOfStock = product.stock <= 0;

    return (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 bg-neutral-950/40 backdrop-blur-xs"
                onClick={onClose}
            />

            <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-neutral-200/70 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.2)] overflow-hidden z-10 max-h-[90dvh] flex flex-col"
            >
                {/* Cabecera */}
                <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 leading-none">
                            Compartir Producto
                        </p>
                        <h3 className="text-sm font-bold text-neutral-950 tracking-tight mt-1 truncate">
                            Envío rápido a clientes y redes
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-full bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/60 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        aria-label="Cerrar"
                    >
                        <X size={15} strokeWidth={2.2} />
                    </button>
                </div>

                {/* Cuerpo */}
                <div className="p-5 space-y-4 overflow-y-auto no-scrollbar">
                    {/* Tarjeta Resumen del Producto */}
                    <div className="p-3.5 rounded-xl bg-neutral-50/80 border border-neutral-200/60 flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-xl bg-white border border-neutral-200/70 overflow-hidden shrink-0 relative flex items-center justify-center">
                            {product.image ? (
                                <Image
                                    src={getOptimizedUrl(product.image)}
                                    alt={product.name}
                                    fill
                                    sizes="56px"
                                    className="object-cover"
                                />
                            ) : (
                                <Package size={18} className="text-neutral-300" />
                            )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-bold text-neutral-950 leading-snug line-clamp-2">
                                {product.name}
                            </p>
                            {product.variantLabel && (
                                <p className="text-[10px] font-mono text-neutral-500 truncate">
                                    {product.variantLabel}
                                </p>
                            )}
                            <div className="flex items-baseline gap-2 flex-wrap pt-0.5">
                                <span className="font-mono text-xs font-black text-neutral-950 tabular-nums">
                                    {formatUSD(product.listPrice)}
                                </span>
                                {product.compareAtPrice &&
                                    product.compareAtPrice > product.listPrice && (
                                        <span className="font-mono text-[10px] text-neutral-400 line-through tabular-nums">
                                            {formatUSD(product.compareAtPrice)}
                                        </span>
                                    )}
                                {activeRate > 0 && product.listPrice > 0 && (
                                    <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                                        · {formatVES(product.listPrice * activeRate)}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Avisos Defensivos (Borrador / Agotado) */}
                    {isDraft ? (
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/70 flex items-start gap-2.5 text-[11px] text-amber-900 leading-snug">
                            <EyeOff size={14} className="text-amber-700 shrink-0 mt-0.5" />
                            <span>
                                Este producto está en <strong>Borrador (oculto)</strong>. Quien abra el enlace no podrá verlo hasta que lo publiques en Vitrina.
                            </span>
                        </div>
                    ) : isOutOfStock ? (
                        <div className="p-3 rounded-xl bg-neutral-100/80 border border-neutral-200/80 flex items-start gap-2.5 text-[11px] text-neutral-700 leading-snug">
                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                            <span>
                                Esta opción tiene <strong>0 unidades</strong>. Al abrir el enlace se mostrará como &quot;Agotado&quot;.
                            </span>
                        </div>
                    ) : null}

                    {/* Enlace Directo Copiable (Instagram Stories / DM / TikTok) */}
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
                            <Link2 size={11} />
                            <span>Enlace directo (Instagram · DM · Bio)</span>
                        </label>
                        <div className="flex items-center gap-2">
                            <div className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-center">
                                <span className="font-mono text-[11px] text-neutral-700 truncate select-all">
                                    {shareUrl}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={handleCopyUrl}
                                className="h-10 px-3.5 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-200/90 text-neutral-900 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shrink-0 cursor-pointer"
                            >
                                {copiedUrl ? (
                                    <>
                                        <Check size={14} className="text-emerald-600" />
                                        <span className="text-emerald-700">Copiado</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={14} className="text-neutral-500" />
                                        <span>Copiar</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Acciones Principales de Venta */}
                    <div className="space-y-2 pt-1">
                        <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full h-11 px-4 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-xs"
                        >
                            <WhatsAppIcon size={15} className="fill-current shrink-0" />
                            <span>Enviar ficha con precio por WhatsApp</span>
                        </a>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={handleCopyPitch}
                                className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                            >
                                {copiedPitch ? (
                                    <>
                                        <Check size={13} className="text-emerald-600" />
                                        <span className="text-emerald-700">Ficha copiada</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={13} className="text-neutral-400" />
                                        <span>Copiar ficha texto</span>
                                    </>
                                )}
                            </button>

                            {canNativeShare ? (
                                <button
                                    type="button"
                                    onClick={handleNativeShare}
                                    className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                                >
                                    <Share2 size={13} className="text-neutral-400" />
                                    <span>Más apps...</span>
                                </button>
                            ) : (
                                <a
                                    href={shareUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-10 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95"
                                >
                                    <ExternalLink size={13} className="text-neutral-400" />
                                    <span>Ver en tienda</span>
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}
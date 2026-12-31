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
                className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                onClick={onClose}
            />

            <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.98 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-neutral-200/70 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.18)] overflow-hidden z-10 max-h-[90dvh] flex flex-col"
            >
                {/* Cabecera Editorial */}
                <div className="px-6 py-5 border-b border-neutral-200/70 flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block leading-none">
                            Compartir
                        </span>
                        <h3 className="text-lg font-medium text-neutral-950 tracking-[-0.02em] mt-1 truncate leading-none">
                            Enviar producto
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        aria-label="Cerrar"
                    >
                        <X size={14} strokeWidth={1.75} />
                    </button>
                </div>

                {/* Cuerpo Abierto con Líneas Capilares */}
                <div className="px-6 py-5 space-y-5 overflow-y-auto no-scrollbar pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6">
                    {/* Resumen del Producto (Sin Caja Anidada) */}
                    <div className="pb-5 border-b border-neutral-100 flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-xl bg-neutral-100 overflow-hidden shrink-0 relative flex items-center justify-center">
                            {product.image ? (
                                <Image
                                    src={getOptimizedUrl(product.image)}
                                    alt={product.name}
                                    fill
                                    sizes="56px"
                                    className="object-cover"
                                />
                            ) : (
                                <Package size={18} strokeWidth={1.5} className="text-neutral-300" />
                            )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-medium text-neutral-950 leading-snug line-clamp-2 tracking-[-0.01em]">
                                {product.name}
                            </p>
                            {product.variantLabel && (
                                <p className="text-[11px] font-mono text-neutral-400 truncate">
                                    {product.variantLabel}
                                </p>
                            )}
                            <div className="flex items-baseline gap-2 flex-wrap pt-0.5">
                                <span className="font-mono text-xs font-medium text-neutral-950 tabular-nums">
                                    {formatUSD(product.listPrice)}
                                </span>
                                {product.compareAtPrice &&
                                    product.compareAtPrice > product.listPrice && (
                                        <span className="font-mono text-[11px] text-neutral-400 line-through tabular-nums">
                                            {formatUSD(product.compareAtPrice)}
                                        </span>
                                    )}
                                {activeRate > 0 && product.listPrice > 0 && (
                                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                                        · {formatVES(product.listPrice * activeRate)}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Avisos Defensivos Discretos */}
                    {isDraft ? (
                        <div className="flex items-start gap-2.5 text-xs text-amber-700 leading-relaxed">
                            <EyeOff size={14} className="shrink-0 mt-0.5" />
                            <span>
                                Este producto está en <strong className="font-medium">Borrador</strong>. No será visible en el enlace hasta que lo publiques.
                            </span>
                        </div>
                    ) : isOutOfStock ? (
                        <div className="flex items-start gap-2.5 text-xs text-neutral-500 leading-relaxed">
                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                            <span>
                                Esta opción tiene <strong className="font-medium text-neutral-900">0 unidades</strong> y se mostrará como agotada.
                            </span>
                        </div>
                    ) : null}

                    {/* Enlace Directo */}
                    <div className="space-y-2">
                        <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
                            <Link2 size={11} />
                            <span>Enlace directo</span>
                        </label>
                        <div className="flex items-center gap-2">
                            <div className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#FAFAFB] border border-neutral-200/80 flex items-center">
                                <span className="font-mono text-[11px] text-neutral-600 truncate select-all">
                                    {shareUrl}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={handleCopyUrl}
                                className="h-10 px-4 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-900 text-xs font-medium flex items-center gap-1.5 transition-all active:scale-95 shrink-0 cursor-pointer"
                            >
                                {copiedUrl ? (
                                    <>
                                        <Check size={13} strokeWidth={2} />
                                        <span>Copiado</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={13} strokeWidth={1.75} className="text-neutral-500" />
                                        <span>Copiar</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Acciones Principales Escultóricas */}
                    <div className="space-y-2.5 pt-1">
                        <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full h-11 px-5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium flex items-center justify-center gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98]"
                        >
                            <WhatsAppIcon size={15} className="fill-current shrink-0" />
                            <span>Enviar por WhatsApp</span>
                        </a>

                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={handleCopyPitch}
                                className="h-10 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                            >
                                {copiedPitch ? (
                                    <>
                                        <Check size={13} strokeWidth={2} />
                                        <span>Copiada</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={13} strokeWidth={1.75} className="text-neutral-400" />
                                        <span>Copiar ficha</span>
                                    </>
                                )}
                            </button>

                            {canNativeShare ? (
                                <button
                                    type="button"
                                    onClick={handleNativeShare}
                                    className="h-10 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                                >
                                    <Share2 size={13} strokeWidth={1.75} className="text-neutral-400" />
                                    <span>Más apps</span>
                                </button>
                            ) : (
                                <a
                                    href={shareUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-10 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-all active:scale-95"
                                >
                                    <ExternalLink size={13} strokeWidth={1.75} className="text-neutral-400" />
                                    <span>Abrir tienda</span>
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}
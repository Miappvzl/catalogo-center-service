'use client';

import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Copy, Check, Share2, Package, Send } from 'lucide-react';
import { Icon } from '@iconify/react';
import { getOptimizedUrl } from '@/utils/cdn';
import { formatUSD } from '@/utils/currency';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import { copyTextToClipboard, tryNativeShareProduct } from '@/lib/products/share';
import { feedback } from '@/app/store/useFeedBackStore';

interface StorefrontShareSheetProps {
    isOpen: boolean;
    onClose: () => void;
    productName: string;
    productImage?: string | null;
    priceUsd?: number;
    storeName?: string;
    shareUrl: string;
}

export default function StorefrontShareSheet({
    isOpen,
    onClose,
    productName,
    productImage,
    priceUsd = 0,
    storeName,
    shareUrl,
}: StorefrontShareSheetProps) {
    const [copied, setCopied] = useState(false);
    const [hasNativeShare, setHasNativeShare] = useState(false);

    useEffect(() => {
        setHasNativeShare(
            typeof navigator !== 'undefined' && typeof navigator.share === 'function'
        );
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isOpen, onClose]);

    const priceText = priceUsd > 0 ? ` (${formatUSD(priceUsd)})` : '';
    const shareText = `Mira ${productName}${priceText}${storeName ? ` en ${storeName}` : ''}`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
    const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
    const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

    const handleCopy = async () => {
        const ok = await copyTextToClipboard(shareUrl);
        if (!ok) return;
        setCopied(true);
        feedback.toast.success('Enlace copiado', 'Listo para pegar en cualquier app.');
        setTimeout(() => setCopied(false), 2200);
    };

    const handleForceNative = async () => {
        const res = await tryNativeShareProduct({
            productName,
            storeName,
            priceUsd,
            shareUrl,
            forceNative: true,
        });
        if (res === 'shared') onClose();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div
                    className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4"
                    onClick={(e) => e.stopPropagation()}
                >
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="absolute inset-0 bg-black/45 backdrop-blur-xs"
                        onClick={onClose}
                    />

                    <motion.div
                        initial={{ opacity: 0, y: 24, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 18, scale: 0.98 }}
                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                        className="relative w-full sm:max-w-sm bg-[var(--store-surface,#ffffff)] text-[var(--store-text-main,#09090b)] border border-[var(--store-border,#e4e4e7)] rounded-t-3xl sm:rounded-2xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.22)] overflow-hidden z-10 pb-[env(safe-area-inset-bottom)]"
                    >
                        {/* Cabecera */}
                        <div className="px-5 py-4 border-b border-[var(--store-border,#e4e4e7)]/50 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--store-surface-text,#71717a)]">
                                Compartir artículo
                            </span>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Cerrar"
                                className="w-7 h-7 rounded-full bg-[var(--store-bg,#f4f4f5)] text-[var(--store-text-main,#09090b)] flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer"
                            >
                                <X size={14} strokeWidth={2.4} />
                            </button>
                        </div>

                        <div className="p-5 space-y-5">
                            {/* Mini Ficha del Producto */}
                            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] border border-[var(--store-border,#e4e4e7)]/60">
                                <div className="w-12 h-12 rounded-lg overflow-hidden bg-[var(--store-surface,#ffffff)] border border-[var(--store-border,#e4e4e7)]/60 shrink-0 flex items-center justify-center">
                                    {productImage ? (
                                        <img
                                            src={getOptimizedUrl(productImage)}
                                            alt={productName}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <Package size={16} className="opacity-40" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold leading-snug line-clamp-1">
                                        {productName}
                                    </p>
                                    {priceUsd > 0 && (
                                        <p className="text-xs font-mono font-black mt-0.5 tabular-nums">
                                            {formatUSD(priceUsd)}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Grid de Apps */}
                            <div className="grid grid-cols-4 gap-2.5">
                                <a
                                    href={whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={onClose}
                                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] hover:opacity-85 border border-[var(--store-border,#e4e4e7)]/60 transition-all active:scale-95"
                                >
                                    <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                                        <WhatsAppIcon size={19} className="fill-current" />
                                    </div>
                                    <span className="text-[10px] font-semibold">WhatsApp</span>
                                </a>

                                <a
                                    href={telegramUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={onClose}
                                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] hover:opacity-85 border border-[var(--store-border,#e4e4e7)]/60 transition-all active:scale-95"
                                >
                                    <div className="w-10 h-10 rounded-full bg-sky-500/15 text-sky-600 flex items-center justify-center">
                                        <Send size={17} />
                                    </div>
                                    <span className="text-[10px] font-semibold">Telegram</span>
                                </a>

                                <a
                                    href={facebookUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={onClose}
                                    className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] hover:opacity-85 border border-[var(--store-border,#e4e4e7)]/60 transition-all active:scale-95"
                                >
                                    <div className="w-10 h-10 rounded-full bg-blue-600/15 text-blue-600 flex items-center justify-center">
                                        <Icon icon="ri:facebook-fill" width={19} height={19} />
                                    </div>
                                    <span className="text-[10px] font-semibold">Facebook</span>
                                </a>

                                {hasNativeShare ? (
                                    <button
                                        type="button"
                                        onClick={handleForceNative}
                                        className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] hover:opacity-85 border border-[var(--store-border,#e4e4e7)]/60 transition-all active:scale-95 cursor-pointer"
                                    >
                                        <div className="w-10 h-10 rounded-full bg-[var(--store-primary,#09090b)]/10 text-[var(--store-text-main,#09090b)] flex items-center justify-center">
                                            <Share2 size={17} />
                                        </div>
                                        <span className="text-[10px] font-semibold">Más apps</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleCopy}
                                        className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-[var(--store-bg,#fafafa)] hover:opacity-85 border border-[var(--store-border,#e4e4e7)]/60 transition-all active:scale-95 cursor-pointer"
                                    >
                                        <div className="w-10 h-10 rounded-full bg-[var(--store-primary,#09090b)]/10 text-[var(--store-text-main,#09090b)] flex items-center justify-center">
                                            {copied ? (
                                                <Check size={17} className="text-emerald-600" />
                                            ) : (
                                                <Copy size={17} />
                                            )}
                                        </div>
                                        <span className="text-[10px] font-semibold">
                                            {copied ? 'Copiado' : 'Copiar'}
                                        </span>
                                    </button>
                                )}
                            </div>

                            {/* Barra de Enlace Directo */}
                            <div className="flex items-center gap-2">
                                <div className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--store-bg,#fafafa)] border border-[var(--store-border,#e4e4e7)] flex items-center">
                                    <span className="font-mono text-[11px] text-[var(--store-surface-text,#71717a)] truncate select-all">
                                        {shareUrl}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    className="h-10 px-3.5 rounded-xl bg-[var(--store-primary,#09090b)] text-[var(--store-primary-text,#ffffff)] text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shrink-0 cursor-pointer"
                                >
                                    {copied ? <Check size={14} /> : <Copy size={14} />}
                                    <span>{copied ? 'Listo' : 'Copiar'}</span>
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
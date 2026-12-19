'use client';

import React, { useState, useMemo } from 'react';
import {
    ShieldCheck,
    Sparkles,
    Camera,
    Link2,
    Copy,
    Check,
    ExternalLink,
    Loader2,
    Save,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    StoreReviewsConfig,
    ModerationMode,
    formatIncentiveLabel,
} from '@/lib/reviews/constants';
import { updateStoreReviewsConfigAction } from '@/app/actions/review-actions';
import { NumberInput } from '@/components/NumberInput';

interface ReviewsSettingsPanelProps {
    storeSlug: string;
    initialConfig: StoreReviewsConfig;
    onSaved: (updated: StoreReviewsConfig) => void;
}

export default function ReviewsSettingsPanel({
    storeSlug,
    initialConfig,
    onSaved,
}: ReviewsSettingsPanelProps) {
    const [draft, setDraft] = useState<StoreReviewsConfig>(initialConfig);
    const [saving, setSaving] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);

    const isDirty = useMemo(
        () => JSON.stringify(draft) !== JSON.stringify(initialConfig),
        [draft, initialConfig]
    );

    const publicReviewUrl = useMemo(() => {
        if (typeof window === 'undefined' || !storeSlug) return '';
        const host = window.location.host.replace('www.', '');
        return `${window.location.protocol}//${storeSlug}.${host}/review`;
    }, [storeSlug]);

    const handleCopyPublicUrl = async () => {
        if (!publicReviewUrl) return;
        await navigator.clipboard.writeText(publicReviewUrl);
        setCopiedLink(true);
        toast.success('Enlace abierto copiado al portapapeles');
        setTimeout(() => setCopiedLink(false), 2200);
    };

    const handleSave = async () => {
        if (draft.incentive.enabled) {
            if (!draft.incentive.discount_value || draft.incentive.discount_value <= 0) {
                toast.error('Ingresa un valor de descuento mayor a 0 para activar el cupón.');
                return;
            }
            if (
                draft.incentive.discount_type === 'percentage' &&
                draft.incentive.discount_value > 90
            ) {
                toast.error('El porcentaje máximo permitido es 90%.');
                return;
            }
            if (!draft.incentive.expiry_days || draft.incentive.expiry_days < 1) {
                toast.error('La validez del cupón debe ser de al menos 1 día.');
                return;
            }
        }

        setSaving(true);
        try {
            const res = await updateStoreReviewsConfigAction(draft);
            if (!res.success || !res.config) {
                toast.error(res.error || 'No se pudo guardar la configuración.');
                return;
            }
            setDraft(res.config);
            onSaved(res.config);
            toast.success('Configuración guardada correctamente');
        } catch {
            toast.error('Error de red al guardar los cambios.');
        } finally {
            setSaving(false);
        }
    };

    const moderationOptions: Array<{
        id: ModerationMode;
        title: string;
        badge?: string;
        desc: string;
    }> = [
        {
            id: 'smart',
            title: 'Automático con filtro',
            badge: 'Recomendado',
            desc: 'Las reseñas de 4★ y 5★ de compras reales se publican solas. Si alguien deja 3★ o menos, va a "Por revisar" para que puedas escribirle primero por WhatsApp.',
        },
        {
            id: 'manual',
            title: 'Revisar todas antes de publicar',
            desc: 'Ninguna reseña aparece en tu tienda hasta que tú entres a "Por revisar" y toques Publicar.',
        },
        {
            id: 'auto',
            title: 'Publicar todas al instante',
            desc: 'Todas las reseñas de pedidos reales se muestran en tu tienda de inmediato, sin esperar tu aprobación.',
        },
    ];

    return (
        <div className="space-y-6">
            {/* 1. ACTIVACIÓN Y CÓMO SE PUBLICAN LAS RESEÑAS */}
            <section className="bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-5 md:p-6 space-y-6">
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-neutral-100">
                    <div className="space-y-1">
                        <p className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            General
                        </p>
                        <h2 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Mostrar y recibir reseñas en mi tienda
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed max-w-xl">
                            Muestra las estrellas y opiniones aprobadas en tus productos, y te permite pedir calificaciones a tus compradores.
                        </p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={draft.enabled}
                        onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                            draft.enabled ? 'bg-neutral-950' : 'bg-neutral-200'
                        }`}
                    >
                        <span
                            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                draft.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {/* Cómo se aprueban */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <ShieldCheck size={15} className="text-neutral-700" />
                        <h3 className="text-xs font-bold text-neutral-900">
                            ¿Cómo quieres aprobar las reseñas?
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {moderationOptions.map((opt) => {
                            const selected = draft.moderation_mode === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                        setDraft((prev) => ({ ...prev, moderation_mode: opt.id }))
                                    }
                                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                                        selected
                                            ? 'border-neutral-950 bg-neutral-50/70 shadow-2xs'
                                            : 'border-neutral-200/70 bg-white hover:border-neutral-300'
                                    }`}
                                >
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-neutral-950 leading-snug">
                                                {opt.title}
                                            </span>
                                            {opt.badge && (
                                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[9px] font-mono font-bold uppercase tracking-wider shrink-0">
                                                    {opt.badge}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-neutral-500 leading-relaxed">
                                            {opt.desc}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Toggle Revisión Manual de Fotos */}
                    <div className="pt-2 flex items-center justify-between gap-4 p-3.5 rounded-xl bg-neutral-50/70 border border-neutral-200/50">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <Camera size={15} className="text-neutral-500 shrink-0" />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-neutral-900">
                                    Revisar las fotos antes de mostrarlas
                                </p>
                                <p className="text-[11px] text-neutral-500 leading-snug">
                                    Si activas esto, cualquier reseña con fotografía irá primero a &quot;Por revisar&quot; para que veas la imagen antes de publicarla.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={draft.moderate_photos}
                            onClick={() =>
                                setDraft((prev) => ({
                                    ...prev,
                                    moderate_photos: !prev.moderate_photos,
                                }))
                            }
                            className={`w-10 h-5.5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                                draft.moderate_photos ? 'bg-neutral-950' : 'bg-neutral-200'
                            }`}
                        >
                            <span
                                className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                                    draft.moderate_photos ? 'translate-x-4.5' : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>
                </div>
            </section>

            {/* 2. DESCUENTO DE RECOMPENSA (CUPONES DE 1 SOLO USO) */}
            <section className="bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-5 md:p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-medium uppercase tracking-widest text-emerald-700">
                            <Sparkles size={11} />
                            <span>Descuento de Recompensa</span>
                        </div>
                        <h2 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Regalar un cupón al cliente que deje reseña
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed max-w-xl">
                            Al terminar de calificar un pedido real, el cliente recibe un código personal de 1 solo uso para su próxima compra. Nadie más podrá reutilizar ese código.
                        </p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={draft.incentive.enabled}
                        onClick={() =>
                            setDraft((prev) => ({
                                ...prev,
                                incentive: { ...prev.incentive, enabled: !prev.incentive.enabled },
                            }))
                        }
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                            draft.incentive.enabled ? 'bg-emerald-600' : 'bg-neutral-200'
                        }`}
                    >
                        <span
                            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                draft.incentive.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {draft.incentive.enabled && (
                    <div className="pt-5 border-t border-neutral-100 space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            {/* Tipo de descuento */}
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                    Tipo de Descuento
                                </label>
                                <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-lg border border-neutral-200/60">
                                    {[
                                        { id: 'percentage', label: '% Porcentaje' },
                                        { id: 'fixed_usd', label: '$ USD Fijo' },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() =>
                                                setDraft((prev) => ({
                                                    ...prev,
                                                    incentive: {
                                                        ...prev.incentive,
                                                        discount_type: t.id as any,
                                                    },
                                                }))
                                            }
                                            className={`py-1.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                                                draft.incentive.discount_type === t.id
                                                    ? 'bg-white text-neutral-950 shadow-2xs'
                                                    : 'text-neutral-500 hover:text-neutral-900'
                                            }`}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Valor */}
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                    {draft.incentive.discount_type === 'percentage'
                                        ? 'Descuento (%)'
                                        : 'Descuento ($ USD)'}
                                </label>
                                <NumberInput
                                    min={draft.incentive.discount_type === 'percentage' ? 1 : 0.5}
                                    max={draft.incentive.discount_type === 'percentage' ? 90 : 500}
                                    step={draft.incentive.discount_type === 'percentage' ? 1 : 0.5}
                                    inputMode={
                                        draft.incentive.discount_type === 'percentage'
                                            ? 'numeric'
                                            : 'decimal'
                                    }
                                    value={draft.incentive.discount_value}
                                    onChangeValue={(val) =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            incentive: {
                                                ...prev.incentive,
                                                discount_value: val < 0 ? 0 : val,
                                            },
                                        }))
                                    }
                                    placeholder={
                                        draft.incentive.discount_type === 'percentage'
                                            ? 'Ej: 10'
                                            : 'Ej: 5.00'
                                    }
                                    className="w-full h-9.5 px-3 rounded-lg bg-neutral-50 focus:bg-white border border-neutral-200/80 focus:border-neutral-900 text-xs font-mono font-bold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal outline-none transition-colors"
                                />
                            </div>

                            {/* Compra mínima */}
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                    Compra Mínima ($ USD)
                                </label>
                                <NumberInput
                                    min={0}
                                    step={1}
                                    inputMode="decimal"
                                    value={draft.incentive.min_purchase_usd}
                                    onChangeValue={(val) =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            incentive: {
                                                ...prev.incentive,
                                                min_purchase_usd: val < 0 ? 0 : val,
                                            },
                                        }))
                                    }
                                    placeholder="Sin mínimo ($0)"
                                    className="w-full h-9.5 px-3 rounded-lg bg-neutral-50 focus:bg-white border border-neutral-200/80 focus:border-neutral-900 text-xs font-mono font-bold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal outline-none transition-colors"
                                />
                            </div>

                            {/* Validez */}
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 block">
                                    Días de Validez
                                </label>
                                <NumberInput
                                    min={1}
                                    max={180}
                                    step={1}
                                    inputMode="numeric"
                                    value={draft.incentive.expiry_days}
                                    onChangeValue={(val) =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            incentive: {
                                                ...prev.incentive,
                                                expiry_days: val < 0 ? 0 : Math.floor(val),
                                            },
                                        }))
                                    }
                                    placeholder="Ej: 15"
                                    className="w-full h-9.5 px-3 rounded-lg bg-neutral-50 focus:bg-white border border-neutral-200/80 focus:border-neutral-900 text-xs font-mono font-bold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal outline-none transition-colors"
                                />
                            </div>
                        </div>

                        {/* Pedir foto para ganar cupón */}
                        <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/60">
                            <div className="space-y-0.5 min-w-0">
                                <p className="text-xs font-bold text-emerald-950">
                                    Pedir foto del pedido para ganar el cupón
                                </p>
                                <p className="text-[11px] text-emerald-800/85 leading-snug">
                                    Solo quien suba al menos 1 foto real recibe el descuento. Las fotos reales de otros clientes ayudan a vender mucho más.
                                </p>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={draft.incentive.require_photo}
                                onClick={() =>
                                    setDraft((prev) => ({
                                        ...prev,
                                        incentive: {
                                            ...prev.incentive,
                                            require_photo: !prev.incentive.require_photo,
                                        },
                                    }))
                                }
                                className={`w-10 h-5.5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                                    draft.incentive.require_photo ? 'bg-emerald-600' : 'bg-neutral-300'
                                }`}
                            >
                                <span
                                    className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                                        draft.incentive.require_photo
                                            ? 'translate-x-4.5'
                                            : 'translate-x-0'
                                    }`}
                                />
                            </button>
                        </div>

                        {/* Resumen claro de lo que verá el cliente */}
                        <div className="px-3.5 py-2.5 rounded-lg bg-neutral-50 border border-neutral-200/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
                            <span>
                                Tu cliente ganará:{' '}
                                <strong className="text-neutral-950">
                                    {draft.incentive.discount_value > 0
                                        ? formatIncentiveLabel(draft.incentive)
                                        : 'Escribe el descuento arriba'}
                                </strong>
                                {draft.incentive.discount_value > 0 && draft.incentive.require_photo
                                    ? ' (subiendo 1 foto)'
                                    : ''}
                            </span>
                            <span className="font-mono text-[10px] text-neutral-400 uppercase">
                                1 solo uso
                                {draft.incentive.expiry_days > 0
                                    ? ` · ${draft.incentive.expiry_days} ${
                                          draft.incentive.expiry_days === 1 ? 'día' : 'días'
                                      }`
                                    : ' · Define los días'}
                                {draft.incentive.min_purchase_usd > 0
                                    ? ` · Mín $${draft.incentive.min_purchase_usd}`
                                    : ''}
                            </span>
                        </div>
                    </div>
                )}
            </section>

            {/* 3. ENLACE ABIERTO PARA REDES O LOCAL */}
            <section className="bg-white rounded-xl border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] p-5 md:p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400">
                            <Link2 size={11} />
                            <span>Instagram · Estados · QR</span>
                        </div>
                        <h2 className="text-sm font-bold text-neutral-950 tracking-tight">
                            Enlace abierto de reseñas (sin pedido previo)
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed max-w-xl">
                            Úsalo para recibir opiniones de clientes que te compraron en tienda física, por mensaje directo o en redes sociales.
                        </p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={draft.allow_public_link}
                        onClick={() =>
                            setDraft((prev) => ({
                                ...prev,
                                allow_public_link: !prev.allow_public_link,
                            }))
                        }
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                            draft.allow_public_link ? 'bg-neutral-950' : 'bg-neutral-200'
                        }`}
                    >
                        <span
                            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                draft.allow_public_link ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                {draft.allow_public_link && (
                    <div className="space-y-3.5 pt-2">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <div className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-neutral-50 border border-neutral-200/70 font-mono text-[11px] text-neutral-700 truncate select-all">
                                {publicReviewUrl || `https://${storeSlug}.preziso.shop/review`}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={handleCopyPublicUrl}
                                    className="flex-1 sm:flex-initial h-9.5 px-3.5 rounded-lg bg-neutral-950 hover:bg-black text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                                >
                                    {copiedLink ? (
                                        <>
                                            <Check size={13} className="text-emerald-400" />
                                            <span>Copiado</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy size={13} />
                                            <span>Copiar enlace</span>
                                        </>
                                    )}
                                </button>
                                <a
                                    href={publicReviewUrl || `/${storeSlug}/review`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-9.5 px-3 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                                >
                                    <span>Abrir</span>
                                    <ExternalLink size={12} />
                                </a>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-neutral-50/80 border border-neutral-200/60 space-y-1 text-[11px] text-neutral-600 leading-relaxed">
                            <p className="font-semibold text-neutral-800">
                                ¿Cómo funciona si compartes este enlace?
                            </p>
                            <p>
                                1. Quien entre elige qué producto probó, deja su nombre y su calificación.
                            </p>
                            <p>
                                2. Por seguridad, estas opiniones siempre llegan primero a <strong className="text-neutral-900">Por revisar</strong> para que tú decidas si publicarlas.
                            </p>
                            <p>
                                3. No entrega cupón automático (el descuento solo se regala a compras reales pedidas desde tu lista de pedidos).
                            </p>
                        </div>
                    </div>
                )}
            </section>

            {/* BARRA DE GUARDADO */}
            <div className="flex items-center justify-end gap-3 pt-2">
                {isDirty && (
                    <span className="text-[11px] font-medium text-amber-700">
                        Tienes cambios sin guardar
                    </span>
                )}
                <button
                    type="button"
                    disabled={!isDirty || saving}
                    onClick={handleSave}
                    className="h-10 px-5 rounded-xl bg-neutral-950 hover:bg-black text-white text-xs font-semibold flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
            </div>
        </div>
    );
}
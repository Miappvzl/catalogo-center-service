'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowRight,
    Check,
    AlertTriangle,
    Package,
    Clock,
    ShieldCheck,
    RotateCcw,
    Sparkles,
    MapPin,
} from 'lucide-react';

const TARGET_PICKUP_ISO = '2026-12-26T08:00:00-04:00'; // Sábado 26 de Dic · 8:00 AM Venezuela
const EASE_CINEMATIC = [0.16, 1, 0.3, 1] as const;

const SOCK_REJECTIONS = [
    'Error 404: Demasiado tarde, ya la pagué.',
    '¿Unas medias? No digas locuras, Miguel.',
    'Negativo. El 26 te pones esa franela sí o sí.',
];

// Partículas ligeras de arena y carmesí para el momento de la revelación
const BURST_PARTICLES = Array.from({ length: 18 }, (_, i) => {
    const angle = (i / 18) * Math.PI * 2;
    const distance = 90 + (i % 3) * 45;
    return {
        id: i,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance - 20,
        size: i % 3 === 0 ? 5 : 3,
        color: i % 4 === 0 ? '#DC2626' : '#D4BE9B',
        delay: (i % 5) * 0.03,
    };
});

function useZoomCountdown() {
    const [timeLeft, setTimeLeft] = useState({ d: '01', h: '12', m: '00', s: '00' });

    useEffect(() => {
        const target = new Date(TARGET_PICKUP_ISO).getTime();

        const tick = () => {
            const diff = Math.max(0, target - Date.now());
            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
            const mins = Math.floor((diff / (1000 * 60)) % 60);
            const secs = Math.floor((diff / 1000) % 60);

            setTimeLeft({
                d: String(days).padStart(2, '0'),
                h: String(hours).padStart(2, '0'),
                m: String(mins).padStart(2, '0'),
                s: String(secs).padStart(2, '0'),
            });
        };

        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, []);

    return timeLeft;
}

export default function NavidadMiguelPage() {
    const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
    const countdown = useZoomCountdown();

    // Estado del Acto 3 (Mantener presionado el sello 愛)
    const [holdProgress, setHoldProgress] = useState(0);
    const [isHolding, setIsHolding] = useState(false);
    const [quickTapCount, setQuickTapCount] = useState(0);
    const holdStartRef = useRef<number | null>(null);
    const rafRef = useRef<number | null>(null);

    // Estado del Acto 4 (Botones finales)
    const [accepted, setAccepted] = useState(false);
    const [sockClicks, setSockClicks] = useState(0);
    const [shakeSocks, setShakeSocks] = useState(false);

    const stopHoldLoop = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        holdStartRef.current = null;
        setIsHolding(false);
    }, []);

    useEffect(() => {
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, []);

    const handleHoldStart = (e: React.PointerEvent) => {
        e.preventDefault();
        if (step !== 2) return;

        setIsHolding(true);
        holdStartRef.current = performance.now();

        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(20);
        }

        const DURATION_MS = 1600;

        const update = (now: number) => {
            if (!holdStartRef.current) return;
            const elapsed = now - holdStartRef.current;
            const pct = Math.min(100, (elapsed / DURATION_MS) * 100);
            setHoldProgress(pct);

            if (pct >= 100) {
                stopHoldLoop();
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                    navigator.vibrate([30, 50, 90]);
                }
                setStep(3);
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
            rafRef.current = requestAnimationFrame(update);
        };

        rafRef.current = requestAnimationFrame(update);
    };

    const handleHoldEnd = () => {
        if (!isHolding) return;
        const wasQuickTap = holdProgress < 25;
        stopHoldLoop();
        setHoldProgress(0);
        if (wasQuickTap) {
            setQuickTapCount((c) => c + 1);
        }
    };

    const handleSockTroll = () => {
        setSockClicks((c) => c + 1);
        setShakeSocks(true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate([25, 35, 25]);
        }
        setTimeout(() => setShakeSocks(false), 420);
    };

    const handleAcceptGift = () => {
        setAccepted(true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate([20, 40, 60]);
        }
    };

    const handleReplay = () => {
        setStep(0);
        setHoldProgress(0);
        setQuickTapCount(0);
        setAccepted(false);
        setSockClicks(0);
    };

    // Parámetros del anillo SVG del Acto 3
    const RING_RADIUS = 68;
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
    const strokeDashoffset =
        RING_CIRCUMFERENCE - (holdProgress / 100) * RING_CIRCUMFERENCE;

    return (
        <main className="min-h-[100dvh] w-full bg-[#070605] text-neutral-100 flex flex-col items-center justify-center relative overflow-x-hidden px-5 py-10 antialiased selection:bg-[#C8B08E] selection:text-black">
            {/* Resplandor ambiental sutil color arena del desierto */}
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-0"
                style={{
                    background:
                        'radial-gradient(circle at 50% 28%, rgba(200, 176, 142, 0.11) 0%, rgba(185, 28, 28, 0.04) 38%, rgba(7, 6, 5, 0) 70%)',
                }}
            />

            <div className="relative z-10 w-full max-w-sm mx-auto">
                <AnimatePresence mode="wait">
                    {/* ========================================================= */}
                    {/* ACTO 1: EL TROLLEO INICIAL                                */}
                    {/* ========================================================= */}
                    {step === 0 && (
                        <motion.section
                            key="act-1"
                            initial={{ opacity: 0, y: 18 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -16 }}
                            transition={{ duration: 0.45, ease: EASE_CINEMATIC }}
                            className="space-y-8 text-center"
                        >
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] animate-pulse" />
                                <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#C8B08E]">
                                    Amigo Secreto · 24 Dic
                                </span>
                            </div>

                            <div className="space-y-4">
                                <h1 className="text-4xl font-black tracking-tight text-white leading-[1.08]">
                                    Feliz Navidad,
                                    <br />
                                    <span className="text-[#D4BE9B]">Miguel.</span>
                                </h1>

                                <p className="text-sm text-neutral-300 leading-relaxed max-w-xs mx-auto">
                                    Si acabas de sacar un teléfono de una bolsa de regalo, tranquilo:{' '}
                                    <strong className="text-white font-semibold">
                                        no te regalé el Tecno
                                    </strong>{' '}
                                  
                                </p>

                                <p className="text-xs text-neutral-500 leading-relaxed max-w-[270px] mx-auto">
                                    Pero sí hay una muy buena razón por la que la bolsa es iviana...
                                </p>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="w-full h-13 rounded-2xl bg-[#D4BE9B] hover:bg-[#e0ccb0] text-[#070605] font-bold text-xs uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer shadow-[0_0_30px_rgba(212,190,155,0.18)]"
                                >
                                    <span>¿Entonces qué pasó?</span>
                                    <ArrowRight size={15} strokeWidth={2.5} />
                                </button>
                            </div>
                        </motion.section>
                    )}

                    {/* ========================================================= */}
                    {/* ACTO 2: EL RASTREO SARCÁSTICO DE ZOOM                     */}
                    {/* ========================================================= */}
                    {step === 1 && (
                        <motion.section
                            key="act-2"
                            initial={{ opacity: 0, y: 18 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -16 }}
                            transition={{ duration: 0.45, ease: EASE_CINEMATIC }}
                            className="space-y-6"
                        >
                            <div className="space-y-2 text-left">
                                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#DC2626] flex items-center gap-1.5">
                                    <AlertTriangle size={12} />
                                    <span>Reporte de Incidente · Caso #2412</span>
                                </p>
                                <h2 className="text-2xl font-black tracking-tight text-white leading-tight">
                                    Tu regalo está secuestrado.
                                </h2>
                                <p className="text-xs text-neutral-400 leading-relaxed">
                                    Aquí tienes las pruebas de que sí me acordé, pero la logística
                                    venezolana decidió complicarme la vida.
                                </p>
                            </div>

                            {/* Timeline estilo tracking de envío */}
                            <div className="bg-white/[0.03] border border-white/[0.08] rounded-2xl p-5 space-y-5">
                                {[
                                    {
                                        date: 'Hace ~1 mes',
                                        title: 'Me mostraste algo en Instagram',
                                        desc: 'Creíste que ni te paré bola, pero tomé nota.',
                                        status: 'done',
                                    },
                                    {
                                        date: 'Hace unos días',
                                        title: 'Comprado en secreto',
                                        desc: 'Por tu hermano que esta Yuca',
                                        status: 'done',
                                    },
                                    {
                                        date: '23 de Diciembre',
                                        title: 'Paquete despachado por ZOOM',
                                        desc: 'Todo iba perfecto, a tiempo y bajo control...',
                                        status: 'done',
                                    },
                                    {
                                        date: '24 de Diciembre · HOY',
                                        title: 'SECUESTRADO EN TAQUILLA ZOOM',
                                        desc: 'Al parecer en ZOOM también comen hallacas y no vuelven a abrir hasta el 26.',
                                        status: 'alert',
                                    },
                                ].map((item, idx) => (
                                    <motion.div
                                        key={item.title}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{
                                            delay: 0.1 + idx * 0.12,
                                            duration: 0.35,
                                            ease: EASE_CINEMATIC,
                                        }}
                                        className="flex items-start gap-3.5 relative"
                                    >
                                        <div
                                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                                item.status === 'alert'
                                                    ? 'bg-[#DC2626]/20 border border-[#DC2626]/60 text-[#f87171]'
                                                    : 'bg-[#D4BE9B]/15 border border-[#D4BE9B]/35 text-[#D4BE9B]'
                                            }`}
                                        >
                                            {item.status === 'alert' ? (
                                                <AlertTriangle size={12} />
                                            ) : (
                                                <Check size={12} strokeWidth={2.8} />
                                            )}
                                        </div>

                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            <span
                                                className={`text-[9px] font-mono uppercase tracking-widest block ${
                                                    item.status === 'alert'
                                                        ? 'text-[#f87171] font-bold'
                                                        : 'text-neutral-500'
                                                }`}
                                            >
                                                {item.date}
                                            </span>
                                            <p
                                                className={`text-xs font-bold leading-snug ${
                                                    item.status === 'alert'
                                                        ? 'text-white'
                                                        : 'text-neutral-200'
                                                }`}
                                            >
                                                {item.title}
                                            </p>
                                            <p className="text-[11px] text-neutral-400 leading-relaxed">
                                                {item.desc}
                                            </p>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>

                            {/* Contador en vivo hasta el 26 de Diciembre */}
                            <div className="p-4 rounded-2xl bg-white/[0.03] border border-[#D4BE9B]/20 text-center space-y-2">
                                <div className="inline-flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-[0.2em] text-[#C8B08E]">
                                    <Clock size={11} />
                                    <span>Rescate oficial en ZOOM (Sáb 26 Dic)</span>
                                </div>
                                <div className="flex items-center justify-center gap-2 font-mono text-xl font-black text-white tabular-nums tracking-tight">
                                    <span>{countdown.d}d</span>
                                    <span className="text-neutral-600">:</span>
                                    <span>{countdown.h}h</span>
                                    <span className="text-neutral-600">:</span>
                                    <span>{countdown.m}m</span>
                                    <span className="text-neutral-600">:</span>
                                    <span className="text-[#D4BE9B]">{countdown.s}s</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="w-full h-13 rounded-2xl bg-white hover:bg-neutral-100 text-[#070605] font-bold text-xs uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer"
                            >
                                <span>Ver qué está atrapado adentro</span>
                                <ArrowRight size={15} strokeWidth={2.5} />
                            </button>
                        </motion.section>
                    )}

                    {/* ========================================================= */}
                    {/* ACTO 3: MANTENER PRESIONADO PARA ROMPER EL SELLO 愛       */}
                    {/* ========================================================= */}
                    {step === 2 && (
                        <motion.section
                            key="act-3"
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.04 }}
                            transition={{ duration: 0.45, ease: EASE_CINEMATIC }}
                            className="space-y-9 text-center py-6"
                        >
                            <div className="space-y-2">
                                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#C8B08E]">
                                    Desempaque Virtual · Sello Activo
                                </p>
                                <h2 className="text-2xl font-black tracking-tight text-white">
                                    Rompe el sello de arena
                                </h2>
                                <p className="text-xs text-neutral-400">
                                    Mantén presionado el símbolo para revelar tu regalo.
                                </p>
                            </div>

                            {/* Botón Táctil Circular con Progreso SVG */}
                            <div className="flex flex-col items-center justify-center gap-5">
                                <motion.button
                                    type="button"
                                    onPointerDown={handleHoldStart}
                                    onPointerUp={handleHoldEnd}
                                    onPointerLeave={handleHoldEnd}
                                    onPointerCancel={handleHoldEnd}
                                    onContextMenu={(e) => e.preventDefault()}
                                    animate={{
                                        scale: isHolding ? 0.94 : 1,
                                    }}
                                    transition={{ duration: 0.2 }}
                                    className="relative w-44 h-44 rounded-full flex items-center justify-center select-none touch-none cursor-pointer outline-none"
                                    aria-label="Mantener presionado para revelar el regalo"
                                >
                                    {/* Resplandor dinámico al presionar */}
                                    <div
                                        className="absolute inset-2 rounded-full transition-opacity duration-300 pointer-events-none"
                                        style={{
                                            opacity: isHolding ? 0.7 : 0.2,
                                            background:
                                                'radial-gradient(circle, rgba(220,38,38,0.35) 0%, rgba(212,190,155,0.18) 55%, transparent 75%)',
                                        }}
                                    />

                                    {/* Círculo SVG */}
                                    <svg
                                        className="w-full h-full -rotate-90 pointer-events-none"
                                        viewBox="0 0 160 160"
                                    >
                                        <circle
                                            cx="80"
                                            cy="80"
                                            r={RING_RADIUS}
                                            fill="rgba(255,255,255,0.025)"
                                            stroke="rgba(212,190,155,0.18)"
                                            strokeWidth="3"
                                        />
                                        <circle
                                            cx="80"
                                            cy="80"
                                            r={RING_RADIUS}
                                            fill="transparent"
                                            stroke="#D4BE9B"
                                            strokeWidth="4"
                                            strokeLinecap="round"
                                            strokeDasharray={RING_CIRCUMFERENCE}
                                            strokeDashoffset={strokeDashoffset}
                                        />
                                    </svg>

                                    {/* Kanji 愛 en el centro */}
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <span
                                            className="text-6xl font-serif font-bold text-[#DC2626] leading-none transition-transform duration-200"
                                            style={{
                                                transform: `scale(${1 + holdProgress / 500})`,
                                                textShadow: isHolding
                                                    ? '0 0 24px rgba(220,38,38,0.65)'
                                                    : '0 0 10px rgba(220,38,38,0.25)',
                                            }}
                                        >
                                            愛
                                        </span>
                                        <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#D4BE9B] tabular-nums">
                                            {isHolding
                                                ? `${Math.round(holdProgress)}%`
                                                : 'Mantén'}
                                        </span>
                                    </div>
                                </motion.button>

                                <p className="text-[11px] font-mono text-neutral-500 h-5">
                                    {isHolding
                                        ? holdProgress > 60
                                            ? 'Rompiendo el sello...'
                                            : 'Sigue manteniendo...'
                                        : quickTapCount >= 1
                                            ? 'Deja el dedo pegado 2 segundos sin soltar 😉'
                                            : 'Toca y mantén 2 segundos'}
                                </p>
                            </div>
                        </motion.section>
                    )}

                    {/* ========================================================= */}
                    {/* ACTO 4: LA GRAN REVELACIÓN + CERTIFICADO OFICIAL          */}
                    {/* ========================================================= */}
                    {step === 3 && (
                        <motion.section
                            key="act-4"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.5, ease: EASE_CINEMATIC }}
                            className="space-y-6 text-center"
                        >
                            {/* Encabezado de Revelación */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.08, duration: 0.45, ease: EASE_CINEMATIC }}
                                className="space-y-1.5"
                            >
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4BE9B]/10 border border-[#D4BE9B]/25 text-[#D4BE9B] text-[10px] font-mono uppercase tracking-[0.22em]">
                                    <Sparkles size={11} />
                                    <span>SHØNEN · Edición Arena · 愛</span>
                                </div>
                                <h1 className="text-2xl font-black tracking-tight text-white leading-tight pt-1">
                                    Franela de Compresión
                                </h1>
                                <p className="text-xs text-neutral-400 leading-relaxed max-w-xs mx-auto">
                                    Vayalooo Gay! la misma que me mostraste hace un mes y ya ni te
                                    acordabas.
                                </p>
                            </motion.div>

                            {/* Escenario del Producto con Partículas y Flotación */}
                            <div className="relative py-2 flex items-center justify-center">
                                {/* Explosión sutil de arena al revelar */}
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                                >
                                    {BURST_PARTICLES.map((p) => (
                                        <motion.span
                                            key={p.id}
                                            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                                            animate={{
                                                x: p.x,
                                                y: p.y,
                                                opacity: 0,
                                                scale: 0.2,
                                            }}
                                            transition={{
                                                duration: 1.1,
                                                delay: p.delay,
                                                ease: EASE_CINEMATIC,
                                            }}
                                            className="absolute rounded-full"
                                            style={{
                                                width: p.size,
                                                height: p.size,
                                                backgroundColor: p.color,
                                            }}
                                        />
                                    ))}
                                </div>

                                <motion.div
                                    initial={{ opacity: 0, scale: 0.88, y: 18 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    transition={{
                                        delay: 0.15,
                                        duration: 0.65,
                                        ease: EASE_CINEMATIC,
                                    }}
                                    className="relative w-full aspect-square max-w-[330px] rounded-3xl overflow-hidden border border-[#D4BE9B]/15 bg-[#070605]"
                                >
                                    <motion.img
                                        src="/regalo-miguel.png"
                                        alt="Franela de Compresión SHØNEN Edición Arena"
                                        animate={{ y: [0, -5, 0] }}
                                        transition={{
                                            duration: 4.5,
                                            repeat: Infinity,
                                            ease: 'easeInOut',
                                        }}
                                        className="w-full h-full object-contain select-none"
                                    />
                                    {/* Viñeta sutil para fundir bordes con el fondo */}
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                            boxShadow: 'inset 0 0 36px 10px #070605',
                                        }}
                                    />
                                </motion.div>
                            </div>

                            {/* Vale Oficial / Certificado de Rescate */}
                            <motion.div
                                initial={{ opacity: 0, y: 14 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.3, duration: 0.45, ease: EASE_CINEMATIC }}
                                className="bg-white/[0.03] border border-white/[0.09] rounded-2xl p-4 text-left space-y-3"
                            >
                                <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                                    <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D4BE9B] flex items-center gap-1.5">
                                        <ShieldCheck size={12} />
                                        <span>Vale Oficial de Propiedad</span>
                                    </span>
                                    <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                                        100% Pagada
                                    </span>
                                </div>

                                <div className="space-y-2 text-xs">
                                    <div className="flex justify-between gap-2">
                                        <span className="text-neutral-500">Dueño legítimo</span>
                                        <span className="font-bold text-white">Miguel</span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-neutral-500">Artículo</span>
                                        <span className="font-semibold text-neutral-200 text-right">
                                            Rashguard SHØNEN (Frente y espalda)
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-neutral-500 flex items-center gap-1">
                                            <MapPin size={11} /> Rescate en ZOOM
                                        </span>
                                        <span className="font-mono font-bold text-[#D4BE9B]">
                                            Sábado 26 Dic
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-neutral-500 flex items-center gap-1">
                                            <Package size={11} /> Nota
                                        </span>
                                        <span className="text-neutral-300 text-right">
                                            Solo la franela (no pidas el short 😂)
                                        </span>
                                    </div>
                                </div>
                            </motion.div>

                            {/* Acciones Finales */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.42, duration: 0.45, ease: EASE_CINEMATIC }}
                                className="space-y-2.5 pt-1"
                            >
                                {accepted ? (
                                    <motion.div
                                        initial={{ scale: 0.92, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5"
                                    >
                                        <p className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-emerald-400">
                                            ✓ Trato Cerrado
                                        </p>
                                        <p className="text-xs text-neutral-200 leading-relaxed">
                                            Prohibido reclamar hasta el 26. ¡Feliz Navidad,
                                            bro! 🎄
                                        </p>
                                    </motion.div>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={handleAcceptGift}
                                            className="w-full h-12 rounded-2xl bg-[#D4BE9B] hover:bg-[#e2ceb1] text-[#070605] font-bold text-xs uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer shadow-[0_0_28px_rgba(212,190,155,0.16)]"
                                        >
                                            <Check size={15} strokeWidth={2.8} />
                                            <span>Aceptar regalo y admitir que soy gay</span>
                                        </button>

                                        <motion.button
                                            type="button"
                                            animate={
                                                shakeSocks ? { x: [-6, 6, -4, 4, 0] } : { x: 0 }
                                            }
                                            transition={{ duration: 0.35 }}
                                            onClick={handleSockTroll}
                                            className="w-full h-11 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] text-neutral-400 hover:text-neutral-200 text-xs font-medium transition-colors cursor-pointer"
                                        >
                                           Soy gay
                                        </motion.button>

                                        {sockClicks > 0 && (
                                            <motion.p
                                                key={sockClicks}
                                                initial={{ opacity: 0, y: -4 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                className="text-[11px] font-mono text-[#f87171] pt-0.5"
                                            >
                                                {
                                                    SOCK_REJECTIONS[
                                                        (sockClicks - 1) % SOCK_REJECTIONS.length
                                                    ]
                                                }
                                            </motion.p>
                                        )}
                                    </>
                                )}

                                <button
                                    type="button"
                                    onClick={handleReplay}
                                    className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-neutral-600 hover:text-neutral-400 pt-3 transition-colors cursor-pointer"
                                >
                                    <RotateCcw size={11} />
                                    <span>Ver de nuevo</span>
                                </button>
                            </motion.div>
                        </motion.section>
                    )}
                </AnimatePresence>
            </div>
        </main>
    );
}
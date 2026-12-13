'use client'

import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { motion, useScroll, useTransform, useSpring, AnimatePresence, useMotionValue, useMotionValueEvent } from 'framer-motion'
import dynamic from 'next/dynamic'
import {
  AlertCircle,
  MessageSquare,
  Calculator,
  XCircle,
  Zap,
  ArrowRightLeft,
  ShoppingBag, Wallet, MessageCircle, CheckCircle2, SlidersHorizontal, Activity, Check, ArrowUpRight,
  Minus,
  Plus,
  Flame,
  X,
  ImageIcon,
  Search,
  ShoppingCart,
  Instagram,
  Twitter,
  InstagramIcon,
  TwitterIcon,
  Menu,
  PackageSearch,
  ClipboardCheck,
  Settings2,
  LayoutDashboard,
  Database,
  Lock,
  DollarSign,
  AlertTriangle,
  User,
  Gift,
  Users,
  Sparkles,
  ArrowLeft,
  ArrowRight
} from 'lucide-react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import Link from 'next/link'
import HeroAnimatedLogo from './HeroAnimatedLogo'
import ConciergeWhatsAppModal from './ConciergeWhatsAppModal'
import StructuredData from './StructuredData'
import FaqSection from './FacSection'

/**
 * UTILIDADES DE ESTILO ATÓMICO
 */
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// =========================================
// COMPONENTE: PRELOADER NAVIDEÑO AWWWARDS (COPO DENDRÍTICO -> Z REAL -> SVG PREZISO)
// =========================================

const HolidayGeometricPreloader = () => {
  const [stage, setStage] = useState<'active' | 'reveal' | 'unmounted'>('active')

useEffect(() => {
    const revealTimer = setTimeout(() => setStage('reveal'), 2050)
    const unmountTimer = setTimeout(() => setStage('unmounted'), 2550)

    return () => {
      clearTimeout(revealTimer)
      clearTimeout(unmountTimer)
    }
  }, [])
  if (stage === 'unmounted') return null

  const isRevealing = stage === 'reveal'

  return (
    <div
      onClick={() => setStage('reveal')}
      aria-hidden="true"
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#FAFAFC]/95 backdrop-blur-2xl select-none overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] transform-gpu ${
        isRevealing
          ? 'opacity-0 scale-[1.03] pointer-events-none'
          : 'opacity-100 scale-100 cursor-pointer'
      }`}
    >
      {/* 1. Bóveda Arctic Light & Silver Frost (95% Platino y Blanco Brillante) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 1) 0%, rgba(241, 245, 249, 0.85) 55%, rgba(226, 232, 240, 0.6) 100%)'
        }}
      />

      {/* Haz de Luz Blanca Invernal en Diagonal (-32deg) */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-80 h-[560px] bg-gradient-to-b from-white via-slate-50/80 to-transparent -rotate-[32deg] blur-3xl opacity-95 pointer-events-none transform-gpu" />

      {/* 2. Escenario Central: Copo Dendrítico -> "Z" Real -> SVG Oficial de Preziso */}
      <div className="relative z-10 w-full max-w-[300px] sm:max-w-[380px] md:max-w-[460px] flex items-center justify-center text-neutral-950">
        <HeroAnimatedLogo />
      </div>
    </div>
  )
}

// =========================================
// COMPONENTE: SMART NAVBAR (CON ATMOSPHERIC TOP SCRIM)
// =========================================

const FloatingNavbar = ({ bcvRate }: { bcvRate: number }) => {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  // 🚀 SENSOR DE ACTIVACIÓN SUAVE DEL EFECTO CENITAL
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (isMobileMenuOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = 'unset'
  }, [isMobileMenuOpen])

  const navLinks = [
    { name: 'Funciones', href: '#funciones' },
    { name: 'POS', href: '#pos' },
    { name: 'ADN Visual', href: '#adn' },
    { name: 'Precios', href: '#precios' }
  ]

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault()
    setIsMobileMenuOpen(false)
    const element = document.querySelector(href)
    if (element) {
      setTimeout(() => {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 300)
    }
  }

  return (
    <>
  {/* 🚀 EFECTO CENITAL DISCRETO (Atmospheric Scrim Monocromo) */}
      <div
        className={`fixed top-0 left-0 right-0 h-28 md:h-36 pointer-events-none z-[95] transition-opacity duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${isScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        style={{
          background: 'linear-gradient(to bottom, rgba(10, 10, 10, 0.08) 0%, rgba(10, 10, 10, 0.05) 35%, rgba(10, 10, 10, 0.02) 65%, rgba(10, 10, 10, 0) 100%)'
        }}
      />

      {/* 🚀 NAVBAR TOTALMENTE FLOTANTE Y TRANSPARENTE */}
      <nav
        className="fixed top-0 left-0 right-0 z-[100] px-6 md:px-12 py-6 md:py-8 flex items-center justify-between pointer-events-none bg-transparent border-none shadow-none"
      >
        {/* Logo */}
        <div className="flex items-center pointer-events-auto">
          <a className="flex items-center group active:scale-95 transition-transform" href="/">
            <img
              alt="Preziso Logo"
              className="h-8 md:h-10 w-auto object-contain brightness-0"
              src="/pezisologo.png"
            />
          </a>
        </div>

        {/* Links Centrales Flotantes */}
        <div className="hidden md:flex items-center gap-10 pointer-events-auto">
          {navLinks.map((item) => (
            <a
              key={item.name}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              className="relative text-[10px] font-bold text-neutral-600 uppercase tracking-widest hover:text-neutral-950 transition-colors group py-2"
            >
              {item.name}
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-[2px] bg-neutral-900 transition-all duration-300 ease-out group-hover:w-full" />
            </a>
          ))}
        </div>

     {/* Widgets & CTAs */}
        <div className="flex items-center gap-6 md:gap-8 pointer-events-auto">
          {/* 💎 PASTILLA BCV SIN BORDES CON DESVANECIDO VERTICAL (Platino -> Azul Glacial Discreto -> Transparente) */}
          <div className="hidden sm:flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-b from-slate-200/85 via-sky-100/40 to-transparent select-none">
            <div className="w-1.5 h-1.5 rounded-full bg-sky-600/80" />
            <span className="text-[10px] font-mono font-bold text-neutral-700 uppercase tracking-widest">
              BCV: {bcvRate}
            </span>
          </div>

         <Link
  href="/login"
  className="hidden md:flex items-center gap-2 bg-neutral-950 hover:bg-black text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 shadow-sm"
>
            <span>Crear Tienda</span>
            <ArrowUpRight size={16} strokeWidth={2.5} />
          </Link>

          {/* Menú Hamburguesa (Mobile) */}
          <button
            className="md:hidden text-neutral-900 active:scale-95 transition-transform p-1"
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <Menu size={24} strokeWidth={2} />
          </button>
        </div>
      </nav>

      {/* MENÚ MÓVIL */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="fixed inset-0 z-[110] bg-white flex flex-col h-[100dvh] overflow-hidden"
          >
            <div className="absolute inset-0 z-0 opacity-[0.15] pointer-events-none">
              <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_transparent_80%)]" />
            </div>

            <div className="flex items-center justify-between px-6 py-6 relative z-10 border-b border-neutral-100">
              <img alt="Preziso Logo" className="h-8 w-auto object-contain brightness-0" src="/pezisologo.png" />
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 bg-neutral-50 border border-neutral-200/50 rounded-full text-neutral-600 active:scale-95 transition-all shadow-xs"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="flex flex-col px-8 pt-12 gap-8 relative z-10">
              {navLinks.map((item, i) => (
                <motion.a
                  key={item.name}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + (i * 0.05), duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="text-4xl font-light tracking-tighter text-neutral-400 hover:text-neutral-900 uppercase transition-colors flex items-center justify-between group"
                >
                  {item.name}
                  <ArrowUpRight size={28} strokeWidth={1.5} className="text-neutral-200 group-hover:text-neutral-900 transition-colors" />
                </motion.a>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="mt-auto p-6 relative z-10 bg-gradient-to-t from-white via-white to-transparent pt-20"
            >
              <div className="flex items-center gap-2 justify-center mb-6 bg-neutral-50 border border-neutral-200/50 py-3 rounded-xl shadow-xs">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] font-mono font-bold text-neutral-500 uppercase tracking-widest">
                  Tasa BCV Sincronizada: {bcvRate} Bs
                </span>
              </div>

           <Link 
  href="/login"
  className="w-full bg-neutral-950 text-white py-4 rounded-xl text-xs font-bold uppercase tracking-widest active:scale-[0.98] transition-transform flex justify-center items-center gap-2 shadow-lg"
>

                Crear Tienda ahora <ArrowUpRight size={16} strokeWidth={2.5} />
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
// =========================================
// NODO 0: LA INICIALIZACIÓN (HERO AWWWARDS & FOUNDER MANIFESTO)
// =========================================

const NodeZeroHero = () => {
  const [isFounderModalOpen, setIsFounderModalOpen] = useState(false);

  // 🚀 FÍSICA INTERACTIVA EN GPU (0 Re-renders en React, 120 FPS en Mobile & Desktop)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springFast = { damping: 24, stiffness: 120, mass: 0.4 };
  const springSlow = { damping: 34, stiffness: 70, mass: 0.8 };

  const layer1X = useSpring(useTransform(mouseX, [-0.5, 0.5], [-28, 28]), springFast);
  const layer1Y = useSpring(useTransform(mouseY, [-0.5, 0.5], [-22, 22]), springFast);
  const layer1Rotate = useSpring(useTransform(mouseX, [-0.5, 0.5], [-24, 24]), springFast);

  const layer2X = useSpring(useTransform(mouseX, [-0.5, 0.5], [20, -20]), springSlow);
  const layer2Y = useSpring(useTransform(mouseY, [-0.5, 0.5], [16, -16]), springSlow);
  const layer2Rotate = useSpring(useTransform(mouseX, [-0.5, 0.5], [18, -18]), springSlow);

  const handleHeroMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  }, [mouseX, mouseY]);

  const handleHeroMouseLeave = useCallback(() => {
    mouseX.set(0);
    mouseY.set(0);
  }, [mouseX, mouseY]);

  // 🚀 CRISTAL CON HALO ÓPTICO PRE-HORNEADO (Cero costo de filter: drop-shadow en la GPU móvil)
  const renderFacetedCrystal = (size: number, idSuffix: string) => (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="overflow-visible select-none">
      <defs>
        {/* Halo de Brillo Pre-Horneado (Blanco Ártico + Susurro Azul Glacial) */}
        <radialGradient id={`pz-glow-${idSuffix}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="38%" stopColor="#38BDF8" stopOpacity="0.28" />
          <stop offset="75%" stopColor="#94A3B8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`pz-hero-crystal-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="50%" stopColor="#64748B" />
          <stop offset="80%" stopColor="#0284C7" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>

      {/* Halo Estático en Textura (Se mueve con el copo a 120 FPS sin recalcular filtros) */}
      <circle cx="18" cy="18" r="17" fill={`url(#pz-glow-${idSuffix})`} />

      {/* Ejes Principales de Platino */}
      <g stroke={`url(#pz-hero-crystal-${idSuffix})`} strokeWidth="1.4" strokeLinecap="round">
        <path d="M18 4V32M5.88 11L30.12 25M5.88 25L30.12 11" />
        <path d="M15 7.5L18 10.5L21 7.5M15 28.5L18 25.5L21 28.5" strokeWidth="1.15" />
        <path d="M8.2 14.8L12 14.2L10.8 10.5M27.8 21.2L24 21.8L25.2 25.5" strokeWidth="1.15" />
        <path d="M10.8 25.5L12 21.8L8.2 21.2M25.2 10.5L24 14.2L27.8 14.8" strokeWidth="1.15" />
      </g>

      {/* Faceta Central de Diamante con Toque Azul Glacial y Núcleo Blanco */}
      <polygon points="18,13.5 22.5,18 18,22.5 13.5,18" fill="#E0F2FE" fillOpacity="0.75" stroke="#0284C7" strokeWidth="0.9" strokeOpacity="0.65" />
      <circle cx="18" cy="18" r="2" fill="#FFFFFF" />
    </svg>
  );

// Capa 1 (Primer Plano): Contraste entre cristales Macro (34px-36px) y Medios (22px)
  const heroCrystalsLayer1 = [
    { id: 'hc1', top: '11%', left: '6%', size: 34, anim: 'pz-gpu-orbit-a' },
    { id: 'hc2', top: '18%', left: '82%', size: 36, anim: 'pz-gpu-orbit-b' },
    { id: 'hc3', top: '48%', left: '7%', size: 22, anim: 'pz-gpu-orbit-c' },
    { id: 'hc4', top: '63%', left: '85%', size: 28, anim: 'pz-gpu-orbit-a' },
  ];

  // Capa 2 (Segundo Plano y Fondo): Contraste entre cristales Micro (13px-15px) y Medios (20px)
  const heroCrystalsLayer2 = [
    { id: 'hc5', top: '8%', left: '46%', size: 19, anim: 'pz-gpu-orbit-b' },
    { id: 'hc6', top: '27%', left: '16%', size: 13, anim: 'pz-gpu-orbit-c' },
    { id: 'hc7', top: '12%', left: '66%', size: 24, anim: 'pz-gpu-orbit-a' },
    { id: 'hc8', top: '54%', left: '48%', size: 14, anim: 'pz-gpu-orbit-b' },
    { id: 'hc9', top: '76%', left: '18%', size: 16, anim: 'pz-gpu-orbit-c' },
  ];

  return (
    <section
      onMouseMove={handleHeroMouseMove}
      onMouseLeave={handleHeroMouseLeave}
      className="relative min-h-[90vh] md:min-h-screen w-full bg-white flex flex-col items-center justify-center overflow-hidden border-b border-neutral-200/50 pt-32 lg:pt-28 pb-12"
    >
      {/* 🚀 MOTOR COMPOSITOR 120 FPS PURO (Únicamente translate3d, rotate, scale3d y opacity. Cero filtros CSS) */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes pzGpuOrbitA {
          0%   { transform: translate3d(0px, 0px, 0) rotate(0deg) scale3d(1, 1, 1); opacity: 0.78; }
          33%  { transform: translate3d(10px, -14px, 0) rotate(120deg) scale3d(1.08, 1.08, 1); opacity: 1; }
          66%  { transform: translate3d(-6px, -22px, 0) rotate(240deg) scale3d(0.95, 0.95, 1); opacity: 0.85; }
          100% { transform: translate3d(0px, 0px, 0) rotate(360deg) scale3d(1, 1, 1); opacity: 0.78; }
        }
        @keyframes pzGpuOrbitB {
          0%   { transform: translate3d(0px, 0px, 0) rotate(360deg) scale3d(1.05, 1.05, 1); opacity: 0.95; }
          50%  { transform: translate3d(-14px, 16px, 0) rotate(180deg) scale3d(0.92, 0.92, 1); opacity: 0.7; }
          100% { transform: translate3d(0px, 0px, 0) rotate(0deg) scale3d(1.05, 1.05, 1); opacity: 0.95; }
        }
        @keyframes pzGpuOrbitC {
          0%   { transform: translate3d(0px, 0px, 0) rotate(0deg) scale3d(0.95, 0.95, 1); opacity: 0.72; }
          50%  { transform: translate3d(12px, 14px, 0) rotate(-180deg) scale3d(1.1, 1.1, 1); opacity: 1; }
          100% { transform: translate3d(0px, 0px, 0) rotate(-360deg) scale3d(0.95, 0.95, 1); opacity: 0.72; }
        }
        .pz-gpu-orbit-a { animation: pzGpuOrbitA 11s linear infinite; will-change: transform, opacity; backface-visibility: hidden; }
        .pz-gpu-orbit-b { animation: pzGpuOrbitB 13s linear infinite; will-change: transform, opacity; backface-visibility: hidden; }
        .pz-gpu-orbit-c { animation: pzGpuOrbitC 9.5s linear infinite; will-change: transform, opacity; backface-visibility: hidden; }
      `}} />

      {/* 💎 ARCTIC LIGHT & SILVER FROST + SUBTONO AZUL GLACIAL DISCRETO */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-full pointer-events-none select-none overflow-hidden z-0"
      >
        <div
          className="absolute inset-x-0 top-0 h-[520px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(15, 23, 42, 0.055) 0%, rgba(2, 132, 199, 0.025) 38%, rgba(255, 255, 255, 0) 100%)'
          }}
        />
        <div className="absolute -top-24 left-[12%] w-44 md:w-56 h-[420px] bg-gradient-to-b from-white via-white/85 to-transparent -rotate-[32deg] blur-2xl opacity-95 transform-gpu" />
        <div className="absolute -top-24 left-[48%] w-52 md:w-64 h-[440px] bg-gradient-to-b from-sky-50/70 via-white/80 to-transparent -rotate-[32deg] blur-3xl opacity-90 transform-gpu" />

        {/* CAPA INTERACTIVA 1: Copos de Primer Plano (Responden al Mouse en Desktop y al Toque en Mobile) */}
        <motion.div
          style={{ x: layer1X, y: layer1Y, rotate: layer1Rotate }}
          className="absolute inset-0 pointer-events-none z-10 transform-gpu"
        >
          {heroCrystalsLayer1.map((c) => (
            <div key={c.id} style={{ top: c.top, left: c.left }} className="absolute">
              <motion.div
                whileHover={{ scale: 1.45, rotate: 90 }}
                whileTap={{ scale: 1.55, rotate: 120 }}
                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
                className={`pointer-events-auto cursor-pointer p-1.5 ${c.anim}`}
                title="Cristal Ártico Preziso"
              >
                {renderFacetedCrystal(c.size, c.id)}
              </motion.div>
            </div>
          ))}
        </motion.div>

        {/* CAPA INTERACTIVA 2: Copos de Segundo Plano */}
        <motion.div
          style={{ x: layer2X, y: layer2Y, rotate: layer2Rotate }}
          className="absolute inset-0 pointer-events-none z-10 transform-gpu"
        >
          {heroCrystalsLayer2.map((c) => (
            <div key={c.id} style={{ top: c.top, left: c.left }} className="absolute">
              <motion.div
                whileHover={{ scale: 1.4, rotate: -90 }}
                whileTap={{ scale: 1.5, rotate: -120 }}
                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
                className={`pointer-events-auto cursor-pointer p-1.5 ${c.anim}`}
              >
                {renderFacetedCrystal(c.size, c.id)}
              </motion.div>
            </div>
          ))}
        </motion.div>
      </div>

      <div className="max-w-7xl mx-auto px-6 w-full grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-8 items-center relative z-10">

     {/* ========================================= */}
        {/* COLUMNA IZQUIERDA: COPY EDITORIAL & CTAs */}
        {/* ========================================= */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center lg:items-start text-center lg:text-left"
        >
          {/* Firma Editorial Suiza (Desnuda sobre el lienzo, cero cajas, cero bordes) */}
          <div className="flex items-center gap-3 mb-6 select-none">
            <span className="w-6 h-[1px] bg-neutral-900" />
            <span className="text-[10px] font-mono font-medium uppercase tracking-[0.32em] text-neutral-500">
              Preziso — Edición Diciembre
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1] mb-6">
            Crea tu tienda online en Venezuela y vende por WhatsApp.
          </h1>

          <p className="text-sm md:text-base text-neutral-500 font-medium leading-relaxed max-w-lg mb-10">
            El único catálogo virtual con Punto de Venta (POS) multimoneda que sincroniza la tasa BCV en tiempo real. Cobra en dólares, Zelle y Pago Móvil sin descuadres de caja.
          </p>

          {/* Botones de Acción (Primary + Founder Manifesto) */}
          <div className="flex flex-col sm:flex-row items-center lg:items-start gap-4 w-full sm:w-auto">
            <Link
              href="/login"
              className="group flex items-center justify-center gap-3 bg-neutral-950 border border-neutral-800 px-8 py-4 rounded-xl text-white font-bold uppercase tracking-widest text-xs transition-all duration-300 hover:bg-black active:scale-[0.98] shadow-[inset_0_1px_0_0_rgba(186,230,253,0.25),0_10px_20px_rgba(0,0,0,0.1)] w-full sm:w-auto shrink-0"
            >
              <span>Crear tienda gratis</span>
              <ArrowUpRight
                size={18}
                strokeWidth={2.5}
                className="text-white group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform duration-300"
              />
            </Link>

            {/* 🚀 BOTÓN SECUNDARIO (Premium Brutalism: Borde grueso y contraste extremo) */}
            <button
              onClick={() => setIsFounderModalOpen(true)}
              className="group flex items-center justify-center gap-2.5 bg-transparent border-2 border-neutral-700 px-6 py-4 rounded-xl text-neutral-800 font-bold uppercase tracking-widest text-[10px] transition-all duration-300 hover:bg-neutral-50 active:scale-[0.98] w-full sm:w-auto shrink-0"
            >
              <MessageSquare size={15} strokeWidth={2.5} className="text-neutral-800 transition-colors" />
              <span>Por qué creamos Preziso</span>
            </button>
          </div>

          <div className="mt-5 flex items-center gap-1.5 opacity-70">
            <CheckCircle2 size={12} className="text-emerald-600" />
            <span className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-wider">
              No requiere tarjeta de crédito
            </span>
          </div>
        </motion.div>

        {/* ========================================= */}
        {/* COLUMNA DERECHA: MOCKUP CON HALO PLATINO & SUBTONO AZUL GLACIAL */}
        {/* ========================================= */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full flex justify-center lg:justify-end items-center h-[350px] md:h-[500px] lg:h-[550px]"
        >
          {/* Halo de Escarcha Plateada + Subtono Glacial con Blur Gaussiano Real de 100px */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[74%] h-[74%] bg-gradient-to-tr from-slate-200/75 via-sky-100/40 to-transparent rounded-full blur-[100px] pointer-events-none -z-10" />

          <img
            src="/hero-hand-mockup.webp"
            alt="Cliente usando tienda online Preziso en smartphone"
            className="w-full h-full object-contain object-center lg:object-right drop-shadow-[0_4px_10px_rgba(0,0,0,0.15)]"
            loading="eager"
            decoding="async"
            // 🚀 MÁSCARA CSS: Difumina la imagen y su sombra hacia transparente en el 30% inferior
            style={{
              WebkitMaskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)',
              maskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)'
            }}
          />
        </motion.div>
      </div>

      {/* Grid de Fondo Dinámico */}
      <div className="absolute inset-0 z-0 opacity-[0.15] pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_transparent_80%)]" />
      </div>

      {/* ========================================= */}
      {/* MODAL: MANIFIESTO DEL FUNDADOR (EDITORIAL DESIGN) */}
      {/* ========================================= */}
      <AnimatePresence>
        {isFounderModalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
            {/* Backdrop más claro y elegante */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFounderModalOpen(false)}
              className="absolute inset-0 bg-neutral-900/20 backdrop-blur-md"
            />

            {/* Contenedor Editorial */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 20 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-3xl bg-white rounded-[2rem] md:rounded-[2.5rem] shadow-[0_40px_100px_rgba(0,0,0,0.1)] border border-neutral-200/50 flex flex-col z-10 max-h-[90dvh]"
            >
              {/* Botón de cierre invisible (Cero ruido) */}
              <button
                onClick={() => setIsFounderModalOpen(false)}
                className="absolute top-6 right-6 md:top-8 md:right-8 p-2 text-neutral-400 hover:text-neutral-900 transition-colors z-20"
              >
                <X size={20} strokeWidth={1.5} />
              </button>

              {/* Cuerpo del Manifiesto */}
              <div className="p-8 pt-12 md:p-14 lg:p-16 overflow-y-auto no-scrollbar relative">

                <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-[0.2em] mb-8 block">
                  Carta Abierta
                </span>

                <h3 className="text-3xl md:text-4xl lg:text-5xl font-light tracking-tight text-neutral-900 leading-[1.1] mb-10">
                  "La tecnología debe adaptarse a nuestra cultura, no al revés."
                </h3>

                {/* Columna de lectura estrecha para no cansar el ojo */}
                <div className="space-y-6 text-sm md:text-base text-neutral-500 leading-relaxed font-medium max-w-2xl">
                  <p>
                    Soy <strong className="text-neutral-900 font-bold">Ángel Gabriel Ojeda Medina</strong>. A mis 20 años, me cansé de ver cómo los comercios venezolanos luchaban a diario contra plataformas internacionales que simplemente no entienden nuestra realidad operativa.
                  </p>
                  <p>
                    Preziso nació de esa frustración. Decidí construir una infraestructura desde cero que comprendiera psicológicamente cómo compra y vende el venezolano en redes sociales.
                  </p>
                  <p>
                    Transformamos el caos multimoneda, la inestabilidad de las tasas y el desorden de los mensajes de WhatsApp en una tecnología intuitiva, rápida y elegante.
                  </p>
                  <p className="text-neutral-900 font-bold">
                    Preziso no es solo un software; es un motor diseñado para acelerar el crecimiento de nuestro país.
                  </p>
                </div>

                {/* Firma del Fundador */}
                <div className="mt-12 pt-8 border-t border-neutral-100 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-neutral-900 text-white flex items-center justify-center text-lg font-light shadow-sm">
                    A
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-neutral-900 tracking-tight">Ángel Gabriel Ojeda Medina</span>
                    <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest mt-0.5">Fundador & Arquitecto Principal</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  )
}

const NodeZeroShowcase = () => {
  return (
    <section className="relative py-24 md:py-32 bg-[#FAFAFC] overflow-hidden border-b border-neutral-200/50 flex flex-col items-center justify-center">

      {/* 🚀 INYECCIÓN DE ESTILOS DE COMPOSICIÓN GPU DIRECTA (Fluidez 60FPS garantizada en Alcatel 1v) */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes inlineCompositorMarquee {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .gpu-kinetic-marquee {
          display: flex;
          gap: 1.5rem; /* Gap en móvil */
          width: max-content;
          animation: inlineCompositorMarquee 32s linear infinite;
          will-change: transform;
          transform: translate3d(0, 0, 0);
          backface-visibility: hidden;
          perspective: 1000px;
        }
        @media (min-width: 768px) {
          .gpu-kinetic-marquee {
            gap: 3.5rem; /* Gap en desktop */
            animation-duration: 38s; /* Desplazamiento más sutil en pantallas grandes */
          }
        }
      `}} />

      {/* Sombra de transición superior */}
      <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white to-transparent pointer-events-none z-10" />

      {/* Copit de Contexto */}
      <div className="max-w-7xl mx-auto px-6 text-center mb-16 relative z-10">
        <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-[0.4em] mb-4 block">Experiencia de Usuario Real</span>
        <h2 className="text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 mb-6 md:text-5xl leading-none">
          Interfaces que enamoran <br />
          <span className="text-neutral-500 font-medium">a primera vista.</span>
        </h2>
      </div>

      {/* THE GIANT KINETIC SHOWCASE CONTAINER */}
      <div className="relative w-full h-[460px] md:h-[630px] overflow-hidden select-none pointer-events-none">

        {/* Marquee con aceleración por hardware pura */}
        <div className="gpu-kinetic-marquee items-start">
          {[...Array(2)].map((_, listIdx) => (
            <React.Fragment key={listIdx}>
              {[
                { src: '/mockup-iphone-1.webp', offset: 'translate-y-0 md:translate-y-6' },
                { src: '/mockup-iphone-2.webp', offset: 'translate-y-8 md:translate-y-24' },
                { src: '/mockup-iphone-3.webp', offset: 'translate-y-3 md:translate-y-12' },
                { src: '/mockup-iphone-4.webp', offset: 'translate-y-12 md:translate-y-32' },
                { src: '/mockup-iphone-5.webp', offset: 'translate-y-6 md:translate-y-18' },
              ].map((item, idx) => (
                <div
                  key={`${listIdx}-${idx}`}
                  // Se escalaron los iPhones: w-210px en móvil, w-320px en desktop (Closer to screen)
                  className={`relative w-[210px] md:w-[320px] shrink-0 ${item.offset} transition-transform duration-300 drop-shadow-[0_20px_45px_rgba(0,0,0,0.04)]`}
                >
                  <img
                    src={item.src}
                    alt={`Mockup Tienda Preziso ${idx + 1}`}
                    className="w-full h-auto object-contain pointer-events-none"
                    decoding="async"
                    loading="eager"
                  />
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>

        {/* MÁSCARAS DE DIFUMINACIÓN LATERAL Y DE BASE (Efecto cristal de alta fidelidad) */}
        <div className="absolute inset-y-0 left-0 w-24 md:w-56 bg-gradient-to-r from-[#FAFAFC] via-[#FAFAFC]/70 to-transparent z-20 pointer-events-none" />
        <div className="absolute inset-y-0 right-0 w-24 md:w-56 bg-gradient-to-l from-[#FAFAFC] via-[#FAFAFC]/70 to-transparent z-20 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#FAFAFC] via-[#FAFAFC]/80 to-transparent z-20 pointer-events-none" />
      </div>
    </section>
  )
}
// =========================================
// NODO 0.5: ECOSISTEMA Y SOCIAL PROOF (EL IMPACTO DE CONFIANZA)
// =========================================

// =========================================
// NODO 0.5: ECOSISTEMA OMNICANAL (AUTORIDAD TÉCNICA)
// =========================================

const NodeTrustEcosystem = () => {
  const containerRef = useRef<HTMLDivElement>(null)

  // Coordenadas del cursor
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  // Física ajustada: Masa más pesada, rigidez mínima, amortiguación alta
  const springConfig = { damping: 40, stiffness: 40, mass: 1 }

  // Rotación ultra sutil (de 6deg a 3deg)
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], ["3deg", "-3deg"]), springConfig)
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], ["-3deg", "3deg"]), springConfig)

  // Desplazamiento Paralaje recortado para máxima elegancia
  const laptopTranslateX = useSpring(useTransform(mouseX, [-0.5, 0.5], ["-5px", "5px"]), springConfig)
  const laptopTranslateY = useSpring(useTransform(mouseY, [-0.5, 0.5], ["-5px", "5px"]), springConfig)

  const phoneTranslateX = useSpring(useTransform(mouseX, [-0.5, 0.5], ["-15px", "15px"]), springConfig)
  const phoneTranslateY = useSpring(useTransform(mouseY, [-0.5, 0.5], ["-15px", "15px"]), springConfig)
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const width = rect.width
    const height = rect.height
    const clientX = e.clientX - rect.left
    const clientY = e.clientY - rect.top
    const xPct = clientX / width - 0.5
    const yPct = clientY / height - 0.5
    mouseX.set(xPct)
    mouseY.set(yPct)
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  return (
    <section
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative mb-32 w-full bg-white border-t border-slate-200 py-32 overflow-hidden flex flex-col items-center justify-center min-h-[110vh]"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#f8fafc_0%,transparent_70%)] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-6 relative z-10 w-full flex flex-col lg:flex-row items-center justify-between gap-12 lg:gap-8">

        {/* COLUMNA IZQUIERDA: Copy de Atracción */}
        <motion.div
          initial={{ opacity: 0, x: -50 }}
          whileInView={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          viewport={{ once: true, margin: "-100px" }}
          className="flex flex-col items-start w-full lg:w-[25%] relative z-20"
        >
          <span className="flex items-center gap-2 text-[10px] font-mono text-zinc-500 uppercase tracking-widest border border-slate-200 px-3 py-1.5 rounded-full mb-6 bg-white/50 backdrop-blur-sm shadow-sm">
            <Database size={12} className="text-black" /> Ecosistema Omnicanal
          </span>
          <h2 className="ext-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1]  text-4xl md:text-5xl  mb-6 ">
            Tu inventario.<br />
            Tu caja.<br />
            Una sola plataforma.
          </h2>

          <p className="sr-only">
            Punto de Venta (POS) y tienda online (E-commerce) para Venezuela. Facturación en divisas y bolívares sincronizada al instante.
          </p>

         <Link href="/login" className="mt-4 flex items-center gap-3 bg-zinc-900 text-white px-6 py-3.5 rounded-full text-xs font-bold uppercase tracking-widest hover:scale-95 transition-all shadow-[0_10px_20px_rgba(0,0,0,0.1)] hover:shadow-[0_15px_25px_rgba(0,0,0,0.15)] group">
  Iniciar Despliegue <ArrowUpRight size={16} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
</Link>
        </motion.div>

        {/* CENTRO: Composición Dual (Laptop + iPhone) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          viewport={{ once: true, margin: "-100px" }}

          className="w-full lg:w-[50%] h-[400px] md:h-[600px] flex justify-center items-center relative z-30 perspective-[1200px]"
        >
          <motion.div
            style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
            className="relative w-full h-full max-w-[600px] will-change-transform flex items-center justify-center"
          >
            {/* 1. LAPTOP (Fondo/Izquierda) */}
            <motion.div
              // Gravedad cero: Oscila en el eje Y suavemente
              animate={{ y: [-5, 5, -5] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
              style={{ x: laptopTranslateX, y: laptopTranslateY, z: -50 }}
              className="absolute left-0 top-[10%] w-[85%] drop-shadow-[0_40px_40px_rgba(0,0,0,0.2)] will-change-transform"
            >
              <img
                src="/mockup-laptop.webp"
                alt="Dashboard Administrativo Preziso"
                className="w-full h-auto object-contain"
              />
            </motion.div>

            {/* 2. IPHONE (Frente/Derecha) */}
            <motion.div
              // Gravedad cero asíncrona: Oscila en dirección opuesta y a otra velocidad
              animate={{ y: [8, -8, 8] }}
              transition={{ repeat: Infinity, duration: 4.5, ease: "easeInOut" }}
              style={{ x: phoneTranslateX, y: phoneTranslateY, z: 100 }}
              className="absolute right-[5%] bottom-[5%] w-[32%] drop-shadow-[0_50px_50px_rgba(0,0,0,0.4)] will-change-transform"
            >
              <img
                src="/mockup-iphone.webp"
                alt="POS Móvil Preziso"
                className="w-full h-auto object-contain"
              />
            </motion.div>

          </motion.div>
        </motion.div>

        {/* COLUMNA DERECHA: Autoridad Técnica (Pagos Globales) */}
        <motion.div
          initial={{ opacity: 0, x: 50 }}
          whileInView={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
          viewport={{ once: true, margin: "-100px" }}
          className="flex flex-col items-start lg:items-end w-full lg:w-[25%] relative z-20 text-left lg:text-right mt-16 lg:mt-0"
        >
          <p className="text-slate-500 text-sm leading-relaxed mb-8 font-light max-w-[280px]">
            Olvida los cuadernos, el Excel y los descuadres de caja. Preziso unifica tus ventas físicas y digitales, automatizando el caos multimoneda para que te enfoques en escalar.
          </p>

          {/* Tarjeta Dark Luxury - PayPal Nativo (Cero bordes, cero líneas) */}
          <div className="flex flex-col items-start p-7 bg-[#050505] rounded-[1.5rem] w-full max-w-[280px] group transition-all duration-500 hover:bg-[#0a0a0a] shadow-[0_20px_60px_rgba(0,0,0,0.05)]">

            {/* Header Técnico */}
            <div className="flex items-center gap-2.5 mb-6">
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-zinc-800/50 group-hover:bg-zinc-800 transition-colors">
                <Lock size={10} className="text-zinc-300" />
              </div>
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                Pasarela Nativa
              </span>
            </div>

            {/* Logo Typográfico (Sustituye por el SVG oficial de PayPal si lo deseas) */}
            <div className="mb-4">
              <span className="text-3xl font-black italic text-white tracking-tighter opacity-90 group-hover:opacity-100 transition-opacity">
                PayPal
              </span>
            </div>

            {/* Titular de Conversión */}
            <span className="text-xl font-black text-white leading-tight tracking-tighter mb-4 uppercase">
              Pagos Globales.<br />Cero Fricción.
            </span>

            {/* Copy de Valor (Con espacio negativo en lugar de líneas divisorias) */}
            <span className="text-xs font-mono text-zinc-500 leading-relaxed text-left mt-2">
              Procesa pagos internacionales en piloto automático. Liquidez directa a tu cuenta, sin intermediarios.
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
// =========================================================
// NODO 1: LA CONCILIACIÓN DE CAJA (ALTA CONVERSIÓN SAAS)
// =========================================================

const NodeOneReconciliation = () => {
  const containerRef = useRef<HTMLDivElement>(null)

  // Datos simulados de un Arqueo Perfecto para el Mockup de Conversión
  const bcvSimulado = 36.50;
  const expectedTotals = { cash: 120.00, zelle: 85.00, bs: 1460.00, other: 50.00 };
  const reportedTotals = { cash: 120.00, zelle: 85.00, bs: 1460.00, other: 50.00 };

  return (
    <section id="pos" ref={containerRef} className="relative py-24 md:py-32 bg-[#FAFAFC] border-t border-neutral-200/50 overflow-hidden flex flex-col items-center">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(244,244,245,0.8)_0%,#FAFAFC_70%)] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 md:px-8 relative z-10 w-full flex flex-col lg:flex-row items-center justify-between gap-12 lg:gap-16">

        {/* COLUMNA IZQUIERDA: COPY EMPÁTICO (El dolor de Venezuela resuelto) */}
        <div className="w-full lg:w-[40%] flex flex-col items-start text-left space-y-5">
          <span className="inline-flex items-center gap-1.5 bg-neutral-100 text-neutral-600 border border-neutral-200/50 text-[10px] font-mono font-semibold px-3 py-1 rounded-full uppercase tracking-wider">
            <Wallet size={12} className="text-neutral-500" /> Conciliación Multimoneda
          </span>

          <h2 className="ext-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1] mb-6  text-3xl md:text-5x">
            El fin del caos en <br />
            <span className="text-neutral-500">sus cierres de caja.</span>
          </h2>

          <div className="space-y-4 text-neutral-500 text-xs md:text-sm leading-relaxed font-medium">
            <p>
              Vender en Venezuela implica un rompecabezas contable diario: billetes arrugados de dólares, transferencias en Zelle y un flujo constante de Pago Móvil en Bolívares que fluctúa según la tasa oficial.
            </p>
            <p>
              Preziso unifica su Punto de Venta (POS) y su tienda en línea en una sola base de datos, sumando cada divisa en su respectivo canal y calculando de forma matemática el vuelto exacto.
            </p>
            <p className="font-semibold text-neutral-800">
              Presione un botón, selle la caja al final de la jornada y genere su Libro Z contable listo para auditar.
            </p>
          </div>

          <div className="pt-2">
          <Link href="/login" className="inline-flex items-center gap-1.5 bg-neutral-950 hover:bg-black text-white px-5 py-2.5 rounded-lg text-xs font-semibold transition-all active:scale-[0.98] shadow-xs">
  <span>Probar demo de caja</span>
  <ArrowUpRight size={13} />
</Link>
          </div>
        </div>

        {/* COLUMNA DERECHA: EL MOCKUP DEL ARQUEO Y EL TICKET Z */}
        <div className="w-full lg:w-[55%] flex flex-col sm:flex-row items-stretch gap-4 relative">

          {/* Tarjeta 1: El panel de Arqueo Físico */}
          <div className="flex-1 bg-white p-5 rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.015)] flex flex-col justify-between space-y-5">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider">Sello de Jornada</span>
              <h3 className="font-bold text-xs text-neutral-900">Arqueo en Sistema</h3>
            </div>

            {/* Listado de Cuentas */}
            <div className="space-y-2.5">
              {[
                { label: "Efectivo USD", expected: expectedTotals.cash, symbol: "$", theme: "text-emerald-700 bg-emerald-50 border border-emerald-100/40" },
                { label: "Zelle / Digital", expected: expectedTotals.zelle, symbol: "$", theme: "text-purple-700 bg-purple-50 border border-purple-100/40" },
                { label: "Otros POS USD", expected: expectedTotals.other, symbol: "$", theme: "text-blue-700 bg-blue-50 border border-blue-100/40" },
                { label: "Pago Móvil Bs", expected: expectedTotals.bs, symbol: "Bs ", isBs: true },
              ].map((row) => (
                <div key={row.label} className="p-3 bg-neutral-50/50 rounded-lg border border-neutral-200/50 flex justify-between items-center">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider block">{row.label}</span>
                    <span className="text-[10px] text-neutral-500 font-mono">
                      Esperado: {row.symbol}{row.expected.toLocaleString("es-VE")}
                    </span>
                  </div>
                  <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded ${row.theme || 'text-neutral-700 bg-white border border-neutral-200/50'}`}>
                    {row.symbol}{row.expected.toLocaleString("es-VE")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Tarjeta 2: Representación del Ticket Z (Estética de recibo térmico contable) */}
          <div className="w-full sm:w-[220px] bg-white rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.015)] p-5 flex flex-col justify-between relative overflow-hidden shrink-0">

            {/* Indicador de Cuadre Perfecto */}
            <div className="absolute -top-3 -right-3 w-10 h-10 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-xs">
              <CheckCircle2 size={16} />
            </div>

            <div className="space-y-4">
              <div className="text-center border-b border-dashed border-neutral-200/50 pb-4">
                <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-50 border border-emerald-100/40 px-2 py-0.5 rounded">CUADRADO</span>
                <p className="text-xs font-bold text-neutral-900 mt-2">TICKET DE JORNADA</p>
                <p className="text-[9px] font-mono text-neutral-400 mt-0.5">ID: Z-9024</p>
              </div>

              {/* Impresión de Líneas del Recibo */}
              <div className="space-y-2 font-mono text-[10px] text-neutral-500">
                <div className="flex justify-between"><span>Efectivo:</span> <span>$120.00</span></div>
                <div className="flex justify-between"><span>Zelle:</span> <span>$85.00</span></div>
                <div className="flex justify-between"><span>Otros:</span> <span>$50.00</span></div>
                <div className="flex justify-between text-neutral-900 font-semibold border-t border-dashed border-neutral-100/80 pt-1.5">
                  <span>Pago Móvil:</span>
                  <span>Bs 1.460</span>
                </div>
              </div>
            </div>

            {/* Acciones de exportación rápidas simuladas */}
            <div className="grid grid-cols-2 gap-1.5 pt-4 border-t border-dashed border-neutral-200/50 mt-4">
              <div className="bg-neutral-50 text-[9px] text-neutral-600 font-bold uppercase tracking-wider py-1.5 rounded text-center border border-neutral-200/50 cursor-default">
                WhatsApp
              </div>
              <div className="bg-neutral-900 text-white text-[9px] font-bold uppercase tracking-wider py-1.5 rounded text-center cursor-default">
                Excel
              </div>
            </div>

          </div>

        </div>

      </div>
    </section>
  )
}


// =========================================
// NODO 2: LA SINGULARIDAD (TASA BCV INTERACTIVA)
// =========================================

const NodeTwoSingularity = ({ bcvRate }: { bcvRate: number }) => {
  const [usdValue, setUsdValue] = useState(150)
  const bsValue = (usdValue * bcvRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <section id="funciones" className="relative min-h-screen w-full bg-slate-50/50 flex items-center justify-center py-28 md:py-32 border-t border-slate-200 overflow-hidden">

      {/* Luz de Fondo de Costo Cero en GPU (Sustituye blur-[150px]) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.05)_0%,transparent_60%)] pointer-events-none"
      />

      <div className="w-full max-w-6xl px-6 relative z-10 flex flex-col items-center">
        {/* ENCABEZADO CON ESCULTURA 1: Protagonista en Mobile / Fondo con Opacidad en Desktop */}
        <div className="relative flex flex-col items-center text-center mb-10 md:mb-14 md:py-10">
          <div className="relative w-36 h-36 mb-4 opacity-100 md:mb-0 md:w-[340px] md:h-[340px] lg:w-[390px] lg:h-[390px] md:opacity-[0.16] md:absolute md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:-z-10 select-none pointer-events-none">
            <img
              src="/Emblema-giroscópico-futurista-resplandeciente.webp"
              alt="Sincronizador Giroscópico BCV en Tiempo Real"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain pz-float-3d"
            />
          </div>

          <span className="relative z-10 text-[10px] font-mono text-black uppercase tracking-[0.5em] mb-4 block">
            Prueba Empírica Interactiva
          </span>
          <h2 className="relative z-10 text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1]">
            El fin del cálculo manual.
          </h2>
        </div>

        {/* El Motor de Conversión */}
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-8 md:p-16 shadow-[0_10px_40px_rgba(0,0,0,0.03)] relative overflow-hidden group">

          <div className="flex flex-col md:flex-row items-center justify-between gap-12 relative z-10">

            {/* Lado USD (Input) */}
            <div className="w-full md:w-5/12 flex flex-col items-center md:items-start">
              <span className="text-slate-500 font-mono text-xs uppercase tracking-widest mb-4 flex items-center gap-2">
                Valor de tu producto (USD)
              </span>
              <div className="text-6xl md:text-8xl font-light text-zinc-900 tracking-tighter flex items-center gap-2 font-mono tabular-nums">
                <span className="text-zinc-400">$</span>
                <span>{usdValue}</span>
              </div>

              {/* Slider Táctico */}
              <div className="w-full mt-10 relative">
                <input
                  type="range"
                  min="5"
                  max="1000"
                  value={usdValue}
                  onChange={(e) => setUsdValue(Number(e.target.value))}
                  className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-crosshair outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:bg-black [&::-webkit-slider-thumb]:rounded-none [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white transition-all"
                />
                <div className="flex justify-between mt-4 text-[10px] font-mono text-zinc-600">
                  <span>Arrastra para simular</span>
                  <span>Tasa actual: {bcvRate} Bs</span>
                </div>
              </div>
            </div>

            {/* Conector Central Ligero */}
            <div className="hidden md:flex flex-col items-center justify-center relative">
              <div className="h-20 w-px bg-gradient-to-b from-transparent via-slate-300 to-transparent" />
              <div className="w-10 h-10 border border-slate-300 bg-white flex items-center justify-center my-4 rotate-45 group-hover:rotate-0 transition-transform duration-500">
                <ArrowRightLeft size={16} className="text-black -rotate-45 group-hover:rotate-0 transition-transform duration-500" />
              </div>
              <div className="h-20 w-px bg-gradient-to-b from-transparent via-slate-300 to-transparent" />
            </div>

            {/* Lado Bs (Output Automatizado) */}
            <div className="w-full md:w-5/12 flex flex-col items-center md:items-end">
              <span className="text-black font-mono text-xs uppercase tracking-widest mb-4 flex items-center gap-2">
                Lo que ve tu cliente (Bs) <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </span>
              <div className="text-5xl md:text-7xl lg:text-8xl font-light text-zinc-900 tracking-tighter flex items-center gap-2 font-mono tabular-nums">
                <span className="text-black">Bs</span>
                <span>{bsValue}</span>
              </div>
              <p className="mt-10 text-xs text-slate-500 font-mono text-center md:text-right max-w-[250px]">
                Preziso intercepta la variación del BCV y actualiza tu catálogo global en &lt; 400ms. Cero intervención manual.
              </p>
            </div>

          </div>
        </div>
      </div>
    </section>
  )
}
// =========================================
// NODO 3: EL CENTRO DE COMANDO (GPU-ACCELERATED KINETIC STACK)
// =========================================

// =========================================
// NODO 3: EL CENTRO DE COMANDO (APPLE / SHOPIFY BENTO GRID)
// Optimizacion: Flat Design, Cero Sombras, Parallax GPU-Lite, SEO Semántico
// =========================================

// =========================================
// NODO 3: THE AWWWARDS BENTO GRID (APPLE AESTHETIC)
// =========================================

// =========================================
// NODO 3: KINETIC EDITORIAL CAROUSEL (DARK AESTHETIC)
// Reemplazo Quirúrgico del Command Center
// =========================================


// =========================================
// NODO 3: KINETIC EDITORIAL CAROUSEL (NAVEGACIÓN INTUITIVA & PROPORCIONES PRECISAS)
// 60FPS Hardware-Accelerated | Carta 2 Expandida | Controles Apple
// =========================================


// =========================================
// NODO 3: KINETIC EDITORIAL CAROUSEL (CONTROLES INFERIORES & SOMBRA FLUIDA)
// Controles Bottom-Right | Sombra sin cortes | 60FPS
// =========================================



const NodeThreeCommandCenter = () => {
  const containerRef = useRef<HTMLElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  // Estados reactivos de los botones
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Sensor de posición de scroll
  const checkScrollLimits = useCallback(() => {
    if (!carouselRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current;
    setCanScrollLeft(scrollLeft > 20);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 20);
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    checkScrollLimits();
    el.addEventListener('scroll', checkScrollLimits, { passive: true });
    window.addEventListener('resize', checkScrollLimits);
    return () => {
      el.removeEventListener('scroll', checkScrollLimits);
      window.removeEventListener('resize', checkScrollLimits);
    };
  }, [checkScrollLimits]);

  // Manejador del desplazamiento suave
  const handleScroll = (direction: 'left' | 'right') => {
    if (!carouselRef.current) return;
    const scrollAmount = Math.min(carouselRef.current.clientWidth * 0.5, 480);
    carouselRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  };

  const cards = [
    {
      id: 'pos-multimoneda',
      badge: 'Punto de Venta POS',
      title: 'POS Multimoneda con\nTasa BCV en Tiempo Real',
      desc: 'Monitorea ingreso neto, órdenes por despachar y stock crítico. Sincronización oficial con el BCV para blindar márgenes.',
      img: '/Panel-Supleshop-en-Laptop-Premium.webp',
      alt: 'Punto de Venta POS Multimoneda con Tasa BCV Venezuela',
      widthClass: 'md:w-[37vw] lg:w-[36vw] xl:w-[490px]',
      imgScale: 'scale-[1.25] md:scale-[1.3] translate-y-6 group-hover:translate-y-4'
    },
    {
      id: 'catalogo-virtual',
      badge: 'Tienda en Línea',
      title: 'Catálogo Virtual &\nPlantillas Antierrores',
      desc: 'Tienda optimizada para convertir desde el móvil sin saber programar. Carrito sincronizado al stock de tu tienda física.',
      img: '/arquetipos-desktop.webp',
      alt: 'Catálogo virtual y tienda online personalizable',
      widthClass: 'md:w-[38vw] lg:w-[37vw] xl:w-[510px]',
      imgScale: 'scale-[1.2] md:scale-[1.28] translate-y-5 group-hover:translate-y-3'
    },
    {
      id: 'checkout-vueltos',
      badge: 'Motor de Pagos',
      title: 'Checkout Inteligente con\nGestión de Vueltos y Crédito',
      desc: 'Cero problemas por falta de cambio. Pagos divididos (Zelle, Pago Móvil, Efectivo) y saldo a favor del cliente.',
      img: '/Checkout-móvil-con-compra-cubierta.webp',
      alt: 'Checkout con pagos mixtos y billetera digital',
      widthClass: 'md:w-[38vw] lg:w-[37vw] xl:w-[500px]',
      imgScale: 'scale-[1.15] md:scale-[1.2] translate-y-4 group-hover:translate-y-2'
    },
    {
      id: 'cobro-whatsapp',
      badge: 'Cierre de Ventas',
      title: 'Cobrador Rápido &\nEnlace por WhatsApp',
      desc: 'Crea un pedido desde el panel en 3 segundos y envía un link de cobro seguro con desglose exacto a WhatsApp.',
      img: '/whatsapp-mobile.webp',
      alt: 'Generador de link de cobro y enrutamiento a WhatsApp',
      widthClass: 'md:w-[28vw] lg:w-[27vw] xl:w-[370px]',
      imgScale: 'scale-[1.2] md:scale-[1.25] translate-y-6 group-hover:translate-y-4'
    },
    {
      id: 'software-inventario',
      badge: 'Control Omnicanal',
      title: 'Control de Inventario &\nMatriz Global de SKUs',
      desc: 'Si vendes un producto en tu mostrador físico, se descuenta de tu página web en milisegundos. Cero duplicados.',
      img: '/inventario-desktop.webp',
      alt: 'Software de inventario omnicanal y variantes',
      widthClass: 'md:w-[36vw] lg:w-[35vw] xl:w-[480px]',
      imgScale: 'scale-[1.25] md:scale-[1.3] translate-y-6 group-hover:translate-y-4'
    }
  ];

  return (
    <section
      ref={containerRef}
      id="funciones"
      className="relative w-full bg-white py-16 md:py-24 border-t border-neutral-200 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-6 w-full mb-8 md:mb-10">
        {/* ================= ENCABEZADO SEO ================= */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-neutral-100 pb-8">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-800 text-[10px] font-mono font-bold uppercase tracking-widest mb-4">
              <LayoutDashboard size={12} className="text-neutral-900" />
              Ecosistema Operativo Omnicanal
            </div>
            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-light tracking-tighter text-neutral-900 leading-[1.05]">
              El centro de mando <br />
              <span className="text-neutral-400 font-normal">de tu negocio.</span>
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-neutral-500 font-medium max-w-sm leading-relaxed sm:text-right">
            Punto de venta físico, catálogo web y control de inventario unificados en una sola base de datos sin fricción contable.
          </p>
        </header>
      </div>

      {/* ================= CARRUSEL CON PADDING PARA SOMBRAS ================= */}
      <div className="w-full px-4 sm:px-6">
        <div 
          ref={carouselRef}
          /* pb-12 y pt-4 garantizan que la sombra ambiental tenga aire y no se corte */
          className="flex flex-col md:flex-row gap-5 md:overflow-x-auto no-scrollbar md:snap-x md:snap-mandatory pt-4 pb-12 overscroll-x-contain px-2"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {cards.map((card) => (
            <article
              key={card.id}
              style={{ backgroundColor: '#090a0f' }}
              className={`relative shrink-0 w-full ${card.widthClass} h-[470px] md:h-[500px] md:snap-start rounded-[2rem] border border-white/10 overflow-hidden flex flex-col justify-between group transition-all duration-500 ease-out hover:border-white/25 will-change-transform transform-gpu shadow-[0_16px_36px_-8px_rgba(0,0,0,0.35)]`}
            >
              {/* 1. TEXTO SUPERIOR */}
              <div className="p-7 md:p-8 pb-0 z-20 relative shrink-0">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-400 mb-2 block">
                  {card.badge}
                </span>
                
                <h3 className="text-xl md:text-2xl font-light tracking-tight text-white mb-2 whitespace-pre-line leading-tight">
                  {card.title}
                </h3>
                
                <p className="text-xs md:text-sm text-neutral-400 font-medium leading-relaxed ">
                  {card.desc}
                </p>
              </div>

              {/* 2. CONTENEDOR DE IMAGEN */}
              <figure className="relative w-full h-[260px] md:h-[280px] flex items-end justify-center overflow-hidden z-10 p-0 m-0">
                <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#090a0f] via-[#090a0f]/60 to-transparent z-10 pointer-events-none" />

                <img
                  src={card.img}
                  alt={card.alt}
                  loading="lazy"
                  decoding="async"
                  className={`w-full h-full object-contain object-bottom origin-bottom transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none ${card.imgScale}`}
                />
              </figure>
            </article>
          ))}

          <div className="hidden md:block shrink-0 w-8" />
        </div>
      </div>

      {/* ================= CONTROLES DE NAVEGACIÓN INFERIORES (DERECHA) ================= */}
      <div className="max-w-7xl mx-auto px-6 w-full hidden md:flex items-center justify-end pt-2">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => handleScroll('left')}
            disabled={!canScrollLeft}
            aria-label="Desplazar a la izquierda"
            className="w-10 h-10 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 disabled:opacity-30 disabled:hover:bg-white disabled:cursor-not-allowed text-neutral-900 flex items-center justify-center transition-all duration-200 active:scale-95 shadow-2xs cursor-pointer"
          >
            <ArrowLeft size={16} strokeWidth={2.2} />
          </button>

          <button
            onClick={() => handleScroll('right')}
            disabled={!canScrollRight}
            aria-label="Desplazar a la derecha"
            className="w-10 h-10 rounded-full border border-neutral-200 bg-white hover:bg-neutral-50 disabled:opacity-30 disabled:hover:bg-white disabled:cursor-not-allowed text-neutral-900 flex items-center justify-center transition-all duration-200 active:scale-95 shadow-2xs cursor-pointer"
          >
            <ArrowRight size={16} strokeWidth={2.2} />
          </button>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}} />
    </section>
  );
};


 
// IMPORTACIONES ADICIONALES NECESARIAS (Asegúrate de tenerlas arriba)
// import { useMotionValue, useSpring } from 'framer-motion'
// import { ShoppingBag, ArrowRight, Wallet, MessageCircle, CheckCircle2 } from 'lucide-react'

// =========================================
// NODO 4: INTERFAZ NEURAL (MOCKUP 3D INTERACTIVO)
// =========================================

const NodeFourNeural = ({ bcvRate }: { bcvRate: number }) => {
  const containerRef = useRef<HTMLDivElement>(null)

  // Físicas de interacción magnética
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  const springConfig = { damping: 20, stiffness: 100, mass: 0.5 }
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], ["15deg", "-15deg"]), springConfig)
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], ["-15deg", "15deg"]), springConfig)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const width = rect.width
    const height = rect.height
    const clientX = e.clientX - rect.left
    const clientY = e.clientY - rect.top
    const xPct = clientX / width - 0.5
    const yPct = clientY / height - 0.5
    mouseX.set(xPct)
    mouseY.set(yPct)
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  return (
    <section className="relative min-h-[120vh] w-full bg-white py-40 overflow-hidden flex flex-col items-center border-t border-slate-200">

      {/* Texto Estructural */}
      <div className="max-w-7xl px-6 relative z-20 w-full text-center mb-10 pointer-events-none">
        <span className="text-[10px] font-mono text-black uppercase tracking-[0.5em] mb-6 block">Fricción Cero en Front-End</span>
        <h2 className="ext-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1] mb-6  text-4xl md:text-7x">
          Experiencia <br />
          <span className="text-zinc-600">Magnética.</span>
        </h2>
      </div>

      {/* Contenedor del Dispositivo 3D */}
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative w-full max-w-[400px] h-[750px] flex items-center justify-center perspective-[2000px] cursor-crosshair z-10"
      >
        <motion.div
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
          className="relative w-[340px] h-[700px] bg-white rounded-[3rem] border-[8px] border-slate-200 shadow-[0_0_50px_rgba(0,0,0,0.06)] p-2 will-change-transform"
        >
          {/* Muesca del teléfono */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-200 rounded-b-2xl z-50 flex items-center justify-center">
            <div className="w-16 h-1.5 bg-white rounded-full" />
          </div>

          {/* 🚀 CLON EXACTO DE TU PRODUCT MODAL INYECTANDO TUS VARIABLES CSS */}
          <div
            className="w-full h-full rounded-[2.5rem] overflow-hidden relative flex flex-col bg-[var(--store-bg)] font-sans"
            // 🚀 COLORES POR DEFECTO EXTRAÍDOS DE page.tsx
            style={{
              '--store-bg': '#ffffff',
              '--store-surface': '#ffffff',
              '--store-border': '#d5d6d7b3',
              '--store-text-main': '#111111',
              '--store-surface-text': '#6b7280',
              '--store-primary': '#000000',
              '--store-primary-text': '#ffffff',
              '--store-incentive': '#059669',
            } as React.CSSProperties}
          >
            {/* Fake Store Header */}
            <div className="absolute top-6 left-0 right-0 z-40 flex justify-between items-center px-6 pointer-events-none">

              <div className="bg-[var(--store-surface)]/80 p-2 rounded-full backdrop-blur-md border border-[var(--store-border)]">
                <X size={16} className="text-[var(--store-text-main)]" />
              </div>
            </div>

            {/* 1. Área de Imagen (Top) */}
            <div className="w-full h-[45%] bg-[var(--store-bg)] relative flex items-center justify-center border-b border-[var(--store-border)] shrink-0 group overflow-hidden">

              {/* Gradiente de fondo */}
              <div className="absolute inset-0 bg-gradient-to-tr from-[var(--store-primary)]/10 to-transparent" />

              {/* Texto "P." (Cambiado a absolute para que no mueva la imagen) */}
              <span className="absolute text-6xl font-black text-[var(--store-border)] transition-transform duration-700 ease-out group-hover:scale-110 pointer-events-none select-none">
                P.
              </span>

              {/* TU IMAGEN PNG CENTRADA */}
              <img
                src="hoodietitanio.webp"
                alt="Product"
                className="h-4/5 w-auto object-contain z-10 transition-transform duration-500 group-hover:scale-105"
              />

              {/* Dots del carrusel */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                <div className="h-1.5 rounded-full transition-all duration-300 bg-[var(--store-primary)] w-4" />
                <div className="h-1.5 rounded-full transition-all duration-300 bg-[var(--store-border)] w-1.5" />
                <div className="h-1.5 rounded-full transition-all duration-300 bg-[var(--store-border)] w-1.5" />
              </div>

            </div>


            {/* 2. Área de Contenido (Scrollable) */}
            <div className="w-full h-[55%] flex flex-col relative bg-[var(--store-surface)]">
              <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar pb-[140px]">

                {/* Títulos y Precios */}
                <div>
                  <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest leading-none mb-2 block">Streetwear</span>
                  <h2 className="text-2xl font-black text-[var(--store-text-main)] leading-tight tracking-tight">Hoodie Titanio</h2>

                  {/* Nudge simulado */}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    <span className="text-[var(--store-incentive)] bg-[var(--store-incentive)]/10 px-2.5 py-1.5 rounded-md text-[11px] font-bold tracking-wide flex items-center gap-1.5">
                      <Flame size={14} className="text-[var(--store-incentive)]" />
                      Ahorra $5.00 pagando en USD
                    </span>
                  </div>

                  <div className="flex items-end gap-3 mt-6">
                    <span className="text-4xl font-black tracking-tighter leading-none text-[var(--store-text-main)] transition-colors">
                      ${bcvRate > 0 ? (10).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '---'}
                    </span>
                    <span className="text-sm font-bold text-[var(--store-surface-text)] mb-1">
                      {bcvRate > 0 ? ` ${(10 * bcvRate).toLocaleString('es-VE', { minimumFractionDigits: 2 })} Bs` : 'Calculando tasa...'}
                    </span>
                  </div>
                </div>

                {/* Variantes - Simulación de Selección */}
                <div className="space-y-6 pb-4">
                  {/* Componente de Color */}
                  <div className="space-y-3 p-3 -mx-3 rounded-2xl border border-transparent">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest">1. Color</span>
                      <span className="text-xs font-bold text-[var(--store-text-main)]">Onyx Black</span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button className="relative flex items-center justify-center overflow-hidden w-10 h-10 rounded-full border border-1 ring-[var(--store-primary)] border-[var(--store-primary)] ring-offset-2 scale-110 bg-[#1A1A1A]">
                        <Check size={16} className="text-zinc-900 mix-blend-difference" strokeWidth={3} />
                      </button>
                      <button className="relative flex items-center justify-center overflow-hidden w-10 h-10 rounded-full border border-3 hover:scale-105 border-[var(--store-border)] bg-[#E5E5E5]"></button>
                    </div>
                  </div>

                  {/* Componente de Talla */}
                  <div className="space-y-3 p-3 -mx-3 rounded-2xl border border-transparent">
                    <div className="flex justify-between items-end">
                      <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest block">2. Talla</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className="relative min-w-[3rem] px-3 py-2.5 rounded-lg text-xs font-bold border transition-all overflow-hidden bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-primary)]">S</button>
                      <button className="relative min-w-[3rem] px-3 py-2.5 rounded-lg text-xs font-bold border transition-all overflow-hidden bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]">M</button>
                      <button className="relative min-w-[3rem] px-3 py-2.5 rounded-lg text-xs font-bold border transition-all overflow-hidden bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-primary)]">L</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Footer Absoluto con Glassmorphism */}
              <div className="absolute bottom-0 left-0 right-0 w-full p-4 bg-[var(--store-surface)]/85 backdrop-blur-2xl border-t border-[var(--store-border)] z-20 flex flex-col gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
                <div className="flex gap-3">
                  {/* Controles QTY */}
                  <div className="flex items-center rounded-full p-1 border-1 border-[var(--store-border)] shrink-0 bg-[var(--store-bg)]/50">
                    <button className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)]">
                      <Minus size={16} strokeWidth={2.5} />
                    </button>
                    <span className="font-bold text-sm w-8 text-center text-[var(--store-text-main)]">1</span>
                    <button className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)]">
                      <Plus size={16} strokeWidth={2.5} />
                    </button>
                  </div>

                  {/* CTA Principal */}
                  <button className="flex-1 rounded-full font-bold uppercase tracking-widest text-xs transition-all flex items-center justify-center gap-2 bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-lg shadow-[var(--store-primary)]/20 cursor-pointer">
                    <ShoppingBag size={18} className="pointer-events-none mb-0.5 shrink-0" />
                    <span>Agregar</span>
                  </button>
                </div>

                {/* Contacto WhatsApp */}
                <button className="w-full py-2 text-[8px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
                  <MessageCircle size={12} /> Tengo una duda sobre este artículo
                </button>
              </div>

            </div>
          </div>
        </motion.div>

        {/* Halo Magnético Reactivo */}
        <motion.div
          style={{
            x: useTransform(mouseX, [-0.5, 0.5], [-50, 50]),
            y: useTransform(mouseY, [-0.5, 0.5], [-50, 50]),
          }}
          className="absolute inset-0 bg-slate-200/50 blur-[100px] -z-10 rounded-full"
        />
      </div>
    </section>
  )
}
// =========================================
// NODO 5: PAGOS MIXTOS (EL SUPERPODER MULTIMONEDA)
// =========================================

const NodeFiveExtraction = ({ bcvRate }: { bcvRate: number }) => {
  const remainingUsd = 10
  const remainingBs = (remainingUsd * bcvRate).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })

  return (
    <section className="relative min-h-screen w-full bg-slate-50 py-32 md:py-40 border-t border-slate-200 overflow-hidden flex flex-col items-center">
      {/* ENCABEZADO CON ESCULTURA 2: Protagonista en Mobile / Fondo con Opacidad en Desktop */}
      <div className="max-w-7xl px-6 relative z-10 w-full flex flex-col items-center text-center mb-16 md:mb-20">
        <div className="relative flex flex-col items-center justify-center md:py-10">
          <div className="relative w-40 h-40 mb-5 opacity-100 md:mb-0 md:w-[360px] md:h-[360px] lg:w-[420px] lg:h-[420px] md:opacity-[0.16] md:absolute md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:-z-10 select-none pointer-events-none">
            <img
              src="/Emblema-cúbico-futurista-de-cristal-y-metal.webp"
              alt="Motor de Pagos Mixtos Multimoneda"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain pz-float-3d"
            />
          </div>

          <span className="relative z-10 text-[10px] font-mono text-black uppercase tracking-[0.5em] mb-5 block">
            Fricción Cero en el Mostrador
          </span>
          <h2 className="relative z-10 text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1]">
            Pagos Mixtos <br />
            <span className="text-zinc-600">Sin Calculadora.</span>
          </h2>
        </div>

        <p className="relative z-10 mt-6 max-w-2xl mx-auto text-slate-500 text-sm md:text-base leading-relaxed">
          ¿Tu cliente quiere pagar una parte en un billete de $20, mandarte un Zelle de $15 y el resto exacto en Pago Móvil? Preziso lo procesa, lo calcula y lo factura en 1 segundo.
        </p>
      </div>

      <div className="relative w-full max-w-5xl flex flex-col md:flex-row items-center justify-center gap-12 px-6 z-10">

        {/* Simulación del Split Payment de Preziso */}
        <div className="w-full md:w-1/2 bg-white border border-slate-200 rounded-[2rem] p-8 shadow-[0_10px_40px_rgba(0,0,0,0.03)] relative z-20">
          <div className="flex justify-between items-end mb-8 border-b border-slate-200 pb-4">
            <span className="text-sm font-bold uppercase text-zinc-900">Total a Pagar</span>
            <span className="text-4xl font-light text-zinc-900 font-mono tabular-nums">$45.00</span>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between bg-slate-100/50 p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-3">
                <Wallet size={18} className="text-emerald-500" />
                <span className="text-xs font-bold text-slate-600 uppercase">Efectivo USD</span>
              </div>
              <span className="text-lg text-zinc-900 font-mono tabular-nums">$20.00</span>
            </div>

            <div className="flex items-center justify-between bg-slate-100/50 p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-3">
                <ArrowRightLeft size={18} className="text-purple-500" />
                <span className="text-xs font-bold text-slate-600 uppercase">Zelle</span>
              </div>
              <span className="text-lg text-zinc-900 font-mono tabular-nums">$15.00</span>
            </div>

            {/* Restante Automático Pago Móvil (Sin blur animado pesado) */}
            <div className="flex items-center justify-between bg-neutral-900/5 p-4 rounded-xl border border-slate-300 relative overflow-hidden">
              <div className="flex items-center gap-3 relative z-10">
                <Activity size={18} className="text-black" />
                <span className="text-xs font-bold text-black uppercase">Restante Pago Móvil</span>
              </div>
              <div className="text-right relative z-10">
                <span className="block text-lg text-zinc-900 font-mono tabular-nums">$10.00</span>
                <span className="block text-[10px] text-black font-mono tabular-nums mt-1">Ref: Bs {remainingBs}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Factura Final */}
        <div className="w-full md:w-1/3 bg-white border border-emerald-200 rounded-2xl p-6 relative shadow-[0_10px_30px_rgba(34,197,94,0.05)] z-20 mt-6 md:mt-0">
          <div className="absolute -top-4 -left-4 w-10 h-10 bg-emerald-500 rounded-full flex items-center justify-center">
            <CheckCircle2 size={20} className="text-white" />
          </div>

          <span className="text-[10px] font-mono text-emerald-600 uppercase tracking-widest mb-4 block">Cierre Perfecto</span>

          <div className="space-y-3 font-mono text-xs text-slate-500 tabular-nums">
            <p className="text-zinc-900 font-bold">TICKET #9024</p>
            <p>--------------------</p>
            <p className="flex justify-between"><span>Efectivo:</span> <span>$20.00</span></p>
            <p className="flex justify-between"><span>Zelle:</span> <span>$15.00</span></p>
            <p className="flex justify-between text-emerald-600 font-semibold"><span>Pago Móvil:</span> <span>Bs {remainingBs}</span></p>
            <p>--------------------</p>
            <p className="text-zinc-900">Inventario descontado (-1)</p>
            <p className="text-zinc-900">Caja cuadrada automáticamente.</p>
          </div>
        </div>

      </div>
    </section>
  )
}

// =========================================
// NODO 6: MUTACIÓN ESTÉTICA EN VIVO (CLON REAL DE TIENDA)
// =========================================

const NodeSixMutation = ({ bcvRate }: { bcvRate: number }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"]
  })

  const [storeColors, setStoreColors] = useState({
    primary: '#000000',
    primary_text: '#ffffff',
    background: '#f8fafc',
    text_main: '#0a0a0a',
    surface: '#ffffff',
    surface_text: '#64748b',
    border: '#e2e8f0',
    incentive: '#0f172a'
  })

  const handleColorChange = (key: keyof typeof storeColors, value: string) => {
    setStoreColors(prev => ({ ...prev, [key]: value }))
  }

  // 2. MOCK DATA ESTÁTICA
  // Se añade el campo 'image' para mapear dinámicamente los PNG
  const mockProducts = [
    {
      id: 1, name: 'Hoodie Titanio Heavyweight', category: 'Streetwear',
      usd_cash_price: 45, usd_penalty: 5, compare_at_usd: 60, isPromo: true,
      image: '/hoodietitanio.webp' // Reemplaza con la ruta de tu PNG
    },
    {
      id: 2, name: 'Cargo Techwear Minimal', category: 'Pants',
      usd_cash_price: 35, usd_penalty: 0, compare_at_usd: 0, isPromo: false,
      image: '/minimalcargo.webp' // Reemplaza con la ruta de tu PNG
    }
  ];

  const LandingColorInput = ({ label, valueKey, value }: { label: string, valueKey: keyof typeof storeColors, value: string }) => {
    const safeHexValue = value.length > 7 ? value.substring(0, 7) : value;

    return (
      <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white hover:bg-white transition-colors">
        <span className="font-mono text-[10px] md:text-xs text-slate-500 uppercase tracking-widest">{label}</span>
        <div className="relative w-8 h-8 rounded-full overflow-hidden border border-slate-300 shadow-sm shrink-0 cursor-pointer group">
          <input
            type="color"
            value={safeHexValue}
            onChange={(e) => handleColorChange(valueKey, e.target.value)}
            className="absolute -inset-2 w-12 h-12 cursor-pointer scale-150"
          />
        </div>
      </div>
    )
  }

  return (
    <section id="adn" ref={containerRef} className="relative min-h-screen w-full bg-slate-50 py-32 overflow-hidden flex flex-col items-center border-t border-slate-200">

      <motion.div
        animate={{ backgroundColor: `${storeColors.primary}15` }}
        transition={{ duration: 0.5 }}
        className="absolute inset-0 blur-[150px] pointer-events-none"
      />

      <div className="max-w-7xl px-6 relative z-10 w-full text-center mb-16">
        <span className="text-[10px] font-mono text-black uppercase tracking-[0.5em] mb-6 block">Control de ADN Visual</span>
        <h2 className="text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1] mb-6 md:text-7xl">
          Muta en <br />
          <span className="text-zinc-600">Milisegundos.</span>
        </h2>
        <p className="mt-8 max-w-2xl mx-auto text-slate-500 text-sm md:text-base leading-relaxed">
          Tu marca no se adapta a Preziso; Preziso muta para convertirse en tu marca. Altera la topología visual de tu nodo de ventas sin tocar una sola línea de código, usando nuestro motor de variables dinámicas CSS.
        </p>
      </div>

      <div className="w-full max-w-6xl px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">

        {/* PANEL IZQUIERDO: CONTROLES DE ADMIN */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="flex items-center gap-3 text-zinc-900 border-b border-slate-200 pb-4">
            <h3 className="text-sm font-bold uppercase tracking-widest">Panel de Apariencia Real</h3>
          </div>

          <div className="space-y-6">
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest block mb-1">Bloque 1: Identidad</span>
              <LandingColorInput label="Color Principal" valueKey="primary" value={storeColors.primary} />
              <LandingColorInput label="Texto sobre Principal" valueKey="primary_text" value={storeColors.primary_text} />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest block mb-1">Bloque 2: Estructura</span>
              <LandingColorInput label="Fondo Global" valueKey="background" value={storeColors.background} />
              <LandingColorInput label="Color de Cajas (Surface)" valueKey="surface" value={storeColors.surface} />
              <LandingColorInput label="Bordes y Líneas" valueKey="border" value={storeColors.border} />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest block mb-1">Bloque 3: Tipografía y Conversión</span>
              <LandingColorInput label="Texto Principal" valueKey="text_main" value={storeColors.text_main} />
              <LandingColorInput label="Texto Secundario" valueKey="surface_text" value={storeColors.surface_text} />
              <LandingColorInput label="Incentivos y Ahorro" valueKey="incentive" value={storeColors.incentive} />
            </div>
          </div>
        </div>

        {/* PANEL DERECHO: STOREFRONT PREVIEW */}
        <div className="lg:col-span-7 flex justify-center">
          <motion.div
            className="w-full max-w-md h-[700px] overflow-y-auto no-scrollbar rounded-[2rem] border shadow-2xl flex flex-col font-sans transition-colors duration-500 will-change-transform"
            style={{
              borderColor: storeColors.border,
              backgroundColor: storeColors.background,
              '--store-primary': storeColors.primary,
              '--store-primary-text': storeColors.primary_text,
              '--store-bg': storeColors.background,
              '--store-text-main': storeColors.text_main,
              '--store-surface': storeColors.surface,
              '--store-surface-text': storeColors.surface_text,
              '--store-border': storeColors.border,
              '--store-incentive': storeColors.incentive,
            } as React.CSSProperties}
          >
            {/* Header */}
            <div className="bg-[var(--store-bg)] px-4 md:px-6 py-4 flex items-center justify-between border-b border-[var(--store-border)] shrink-0 sticky top-0 z-20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[var(--store-surface)] rounded-full flex items-center justify-center text-[var(--store-surface-text)] border border-[var(--store-border)] shadow-sm transition-colors duration-500">
                  <ShoppingBag size={18} strokeWidth={1.5} />
                </div>
                <div className="flex flex-col">
                  <h1 className="text-base md:text-lg font-black text-[var(--store-text-main)] tracking-tight leading-none transition-colors duration-500">QUANZOS.</h1>
                  <span className="text-[9px] uppercase font-bold tracking-[0.15em] mt-1 text-[var(--store-surface-text)] transition-colors duration-500">Tienda Oficial</span>
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 shrink-0 transition-colors duration-500">
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--store-surface-text)] transition-colors duration-500">Tasa BCV</span>
                </div>
                <div className="h-3 w-[1px] bg-[var(--store-border)] transition-colors duration-500"></div>
                <span className="font-mono text-xs font-bold tracking-tight text-[var(--store-text-main)] transition-colors duration-500">{bcvRate}</span>
              </div>
            </div>

            {/* Navbar & Categories */}
            <div className="bg-[var(--store-bg)] border-b border-[var(--store-border)] pt-4 pb-4 px-4 md:px-6 shrink-0 transition-colors duration-500">
              <div className="flex gap-4 items-center mb-4">
                <div className="relative flex-1 w-full group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--store-surface-text)] transition-colors duration-500" size={16} strokeWidth={2} />
                  <input disabled placeholder="Buscar producto..." className="w-full bg-[var(--store-surface)] border border-[var(--store-border)] rounded-full pl-11 pr-4 py-3 text-sm font-medium placeholder:text-[var(--store-surface-text)] transition-colors duration-500" />
                </div>
                <div className="shrink-0 w-11 h-11">
                  <button className="relative p-3 rounded-full border transition-colors duration-500 bg-[var(--store-surface)] text-[var(--store-surface-text)] border-[var(--store-border)]">
                    <ShoppingCart size={18} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                <button className="px-5 py-2 rounded-full text-xs font-bold tracking-wide transition-colors duration-500 border bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]">Todos</button>
                <button className="px-5 py-2 rounded-full text-xs font-bold tracking-wide transition-colors duration-500 border bg-[var(--store-surface)] text-[var(--store-surface-text)] border-[var(--store-border)]">Streetwear</button>
              </div>
            </div>

            {/* Product Grid */}
            <div className="p-4 md:p-6 grid grid-cols-2 gap-4 bg-[var(--store-bg)] transition-colors duration-500">
              {mockProducts.map((product) => {
                const listPrice = product.usd_cash_price + product.usd_penalty;
                const priceInBs = listPrice * bcvRate;
                const activeCompareAt = product.compare_at_usd > listPrice ? product.compare_at_usd : listPrice;
                const promoPercent = product.isPromo ? Math.round(((activeCompareAt - listPrice) / activeCompareAt) * 100) : 0;

                return (
                  <div key={product.id} className="w-full group flex flex-col relative transition-transform duration-300 ease-out hover:-translate-y-1.5">

                    {/* Image Container Modificado */}
                    <div className="relative w-full bg-[var(--store-surface)] overflow-hidden rounded-[10px] aspect-[4/5] flex items-center justify-center transition-colors duration-500">

                      {/* NUEVA ETIQUETA DE IMAGEN */}
                      <img
                        src={product.image}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 mix-blend-multiply"
                      />

                      {product.isPromo && (
                        <div className="absolute top-2 right-2 z-10 bg-red-600 text-zinc-900 text-[10px] font-black px-2 py-1 rounded-lg tracking-widest shadow-sm">
                          -{promoPercent}%
                        </div>
                      )}

                    </div>

                    {/* Content Container */}
                    <div className="flex flex-col flex-1 pt-3 pb-1">
                      <h3 className="text-xs md:text-sm font-bold text-[var(--store-text-main)] tracking-tight leading-snug line-clamp-2 mb-2 min-h-[2.4em] transition-colors duration-500">
                        {product.name}
                      </h3>

                      <div className="flex-1 flex flex-col justify-end gap-2 mt-auto">
                        <div className="flex items-end justify-between gap-2 pt-3 transition-colors duration-500">
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {product.isPromo && (
                                <span className="text-[10px] font-bold text-[var(--store-surface-text)] line-through decoration-[var(--store-border)] transition-colors duration-500">
                                  ${activeCompareAt.toFixed(2)}
                                </span>
                              )}
                              <span className={`text-sm font-black leading-none tracking-tight transition-colors duration-500 ${product.isPromo ? 'text-red-600' : 'text-[var(--store-text-main)]'}`}>
                                ${listPrice.toFixed(2)}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono font-bold text-[var(--store-surface-text)] leading-none mt-1.5 tabular-nums transition-colors duration-500">
                              Bs {new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2 }).format(priceInBs)}
                            </span>
                          </div>
                          <button className="w-8 h-8 rounded-full border text-[var(--store-surface-text)] border-[var(--store-border)]/30 flex items-center justify-center shrink-0 transition-colors duration-500">
                            <ShoppingCart size={14} strokeWidth={2.5} className="ml-[-1px]" />
                          </button>
                        </div>
                      </div>

                      {product.usd_penalty > 0 && (
                        <div className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-bold text-[var(--store-incentive)] py-1 rounded-full self-start transition-colors duration-500">
                          <Flame size={12} className="text-[var(--store-incentive)] fill-[var(--store-incentive)] shrink-0 transition-colors duration-500" />
                          <span>Paga ${product.usd_cash_price.toFixed(2)} en Divisas</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

          </motion.div>
        </div>
      </div>
    </section>
  )
}


// =========================================
// NODO 7: EL ENJAMBRE (MOTOR DE AFILIADOS Y CRECIMIENTO)
// =========================================

const NodeSevenSwarm = () => {
  const logs = [
    { name: "Carlos_Fit", action: "compartió link", item: "Proteína Whey", comm: "--" },
    { name: "Maria_Style", action: "generó venta", item: "Hoodie Titanio", comm: "+$2.50" },
    { name: "Andres99", action: "generó venta", item: "Cargo Pants", comm: "+$1.80" },
    { name: "Sofia_Vzla", action: "nuevo afiliado registrado", item: "--", comm: "--" },
    { name: "Carlos_Fit", action: "generó venta", item: "Pre-entreno", comm: "+$3.00" },
  ]

  const [visibleLogs, setVisibleLogs] = useState<typeof logs>([])

  useEffect(() => {
    let i = 0
    const interval = setInterval(() => {
      setVisibleLogs(prev => {
        const next = [...prev, logs[i]]
        if (next.length > 4) next.shift()
        return next
      })
      i = (i + 1) % logs.length
    }, 2800)
    return () => clearInterval(interval)
  }, [])

  return (
    <section className="relative min-h-screen w-full bg-slate-50 py-32 md:py-40 overflow-hidden flex flex-col items-center justify-center border-t border-slate-200">
      <div className="w-full max-w-5xl px-6 relative z-10 flex flex-col md:flex-row items-center gap-16">

        {/* COLUMNA IZQUIERDA CON ESCULTURA 3: Protagonista en Mobile / Fondo con Opacidad en Desktop */}
        <div className="relative w-full md:w-1/2 flex flex-col items-center md:items-start text-center md:text-left">
          <div className="relative w-full flex flex-col items-center md:items-start md:py-8">
            <div className="relative w-36 h-36 mb-5 opacity-100 md:mb-0 md:w-[340px] md:h-[340px] lg:w-[380px] lg:h-[380px] md:opacity-[0.16] md:absolute md:top-1/2 md:left-1/3 md:-translate-x-1/2 md:-translate-y-1/2 md:-z-10 select-none pointer-events-none">
              <img
                src="/Núcleo-futurista-de-red-metálica.webp"
                alt="Red de Afiliados y Crecimiento Viral Preziso"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-contain pz-float-3d"
              />
            </div>

            <span className="relative z-10 text-[10px] font-mono text-black uppercase tracking-[0.35em] mb-4 block">
              Motor de Crecimiento
            </span>
            <h2 className="relative z-10 text-4xl sm:text-5xl lg:text-7xl font-light tracking-tighter text-neutral-900 leading-[1.1] mb-6">
              Tus clientes son <br />
              <span className="text-zinc-600">tus vendedores.</span>
            </h2>
          </div>

          <p className="relative z-10 text-slate-500 text-sm md:text-base leading-relaxed">
            No pagues publicidad vacía. Preziso integra un sistema nativo de Afiliados. Genera códigos únicos para tus clientes fieles, dales un % de comisión y observa cómo promocionan tu inventario por todo WhatsApp e Instagram.
          </p>
        </div>

        {/* Dashboard de Afiliados */}
        <div className="w-full md:w-1/2 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.03)] relative z-10">
          <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-900 uppercase tracking-widest">Live: Comisiones Globales</span>
            <div className="flex items-center gap-2 text-[10px] font-mono text-emerald-600">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Activo
            </div>
          </div>

          <div className="p-6 h-[300px] overflow-hidden flex flex-col justify-end">
            <AnimatePresence initial={false}>
              {visibleLogs.map((log, idx) => (
                <motion.div
                  key={`${log.name}-${idx}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25 }}
                  className="flex items-center justify-between py-4 border-b border-slate-200 last:border-0 transform-gpu"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600 border border-slate-200">
                      {log.name.charAt(0)}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-zinc-900">@{log.name}</span>
                      <span className="text-[10px] text-slate-500">{log.action} <span className="text-slate-700 font-medium">{log.item}</span></span>
                    </div>
                  </div>
                  <span className={cn("text-xs font-mono font-bold tabular-nums", log.comm.includes('+') ? 'text-emerald-600' : 'text-zinc-400')}>
                    {log.comm}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

      </div>
    </section>
  )
}
const NodeEightExtraction = () => {
  return (
    <section id="precios" className="relative min-h-screen w-full bg-white py-32 md:py-40 border-t border-slate-200 flex flex-col items-center justify-center overflow-hidden">

      {/* Resplandor Estructural de Costo Cero en GPU */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.04)_0%,transparent_65%)] pointer-events-none"
      />

      <div className="w-full max-w-5xl px-6 relative z-10 flex flex-col items-center">
        {/* ENCABEZADO CON ESCULTURA 4: Protagonista en Mobile / Fondo con Opacidad en Desktop */}
        <div className="relative flex flex-col items-center text-center mb-14 md:mb-16 md:py-10">
          <div className="relative w-40 h-40 mb-5 opacity-100 md:mb-0 md:w-[360px] md:h-[360px] lg:w-[420px] lg:h-[420px] md:opacity-[0.16] md:absolute md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:-z-10 select-none pointer-events-none">
            <img
              src="/Tarjeta-tecnológica-futurista-en-base-iluminada.webp"
              alt="Membresía de Acceso Ilimitado Preziso"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain pz-float-3d"
            />
          </div>

          <span className="relative z-10 text-[10px] font-mono text-slate-500 uppercase tracking-[0.5em] mb-4 block">
            Protocolo de Acceso
          </span>
          <h2 className="relative z-10 text-4xl md:text-6xl font-medium tracking-tighter text-zinc-900 uppercase text-center">
            Un Precio. <br />
            <span className="text-zinc-600">Cero Comisiones.</span>
          </h2>
        </div>

        {/* El Recibo (Monolito) */}
        <div className="w-full bg-white border border-slate-200 rounded-[2rem] flex flex-col md:flex-row relative overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.05)] z-10">

          {/* Lado A: Captura */}
          <div className="w-full md:w-1/2 p-12 md:p-20 flex flex-col items-center justify-center text-center border-b md:border-b-0 md:border-r border-slate-200 relative group">
            <div className="absolute inset-0 bg-gradient-to-br from-slate-100/0 via-slate-100/0 to-slate-200/80 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

            <span className="text-[10px] font-mono text-black uppercase tracking-widest mb-6 relative z-10">Acceso Ilimitado</span>

            <div className="flex items-start gap-1 mb-4 relative z-10 font-mono tabular-nums">
              <span className="text-2xl text-slate-500 mt-2">$</span>
              <span className="text-7xl md:text-9xl font-light tracking-tighter text-zinc-900 leading-none">18</span>
              <span className="text-3xl text-slate-500 mt-2">.99</span>
            </div>

            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest relative z-10">Renovación Mensual</span>

            <Link href="/login" className="mt-12 w-full relative group/btn overflow-hidden rounded-xl bg-black text-white py-5 flex justify-center items-center gap-3 z-10">
              <span className="font-bold text-xs uppercase tracking-[0.2em] relative z-10 group-hover/btn:text-zinc-900 transition-colors duration-500">
                7 días gratis
              </span>
              <ArrowUpRight size={16} strokeWidth={2} className="relative z-10 group-hover/btn:text-zinc-900 transition-colors duration-500" />
              <div className="absolute inset-0 bg-zinc-200 translate-y-full group-hover/btn:translate-y-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] z-0" />
            </Link>
          </div>

          {/* Lado B: Parámetros */}
          <div className="w-full md:w-1/2 p-12 md:p-16 flex flex-col justify-center relative bg-white/50">
            <p className="text-xs font-mono text-slate-500 leading-relaxed mb-10 pb-8 border-b border-slate-200">
              Despliegue inmediato. Vende 10 o 10.000 productos. Liquidación directa a tus cuentas (USDT / Pago Móvil). Sin intermediarios.
            </p>

            <ul className="flex flex-col gap-6">
              {[
                "Productos y variantes ilimitados",
                "Motor de Tasa BCV < 400ms",
                "Cuadre algorítmico (Bs y USD)",
                "Mutación de ADN de Marca",
                "Enrutamiento a WhatsApp",
                "Subdominio .preziso.shop"
              ].map((item, idx) => (
                <li key={idx} className="flex items-center gap-4 group/li">
                  <div className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 group-hover/li:border-black group-hover/li:bg-black/10 transition-colors">
                    <Check size={10} className="text-slate-500 group-hover/li:text-black transition-colors" strokeWidth={3} />
                  </div>
                  <span className="text-sm font-medium text-slate-600 group-hover/li:text-zinc-900 transition-colors">{item}</span>
                </li>
              ))}
            </ul>
          </div>

        </div>
      </div>
    </section>
  )
}


// =========================================
// COMPONENTE: KINETIC FOOTER (EVENT HORIZON)
// =========================================

const KineticFooter = () => {
  return (
    <footer className="relative w-full bg-white pt-40 pb-12 overflow-hidden border-t border-slate-200">
      {/* Marquee cinético de fondo */}
      <div className="absolute top-0 left-0 w-full overflow-hidden opacity-[0.03] select-none pointer-events-none">
        <motion.div
          animate={{ x: ["0%", "-50%"] }}
          transition={{ repeat: Infinity, ease: "linear", duration: 20 }}
          className="flex whitespace-nowrap text-[20vw] font-black uppercase text-zinc-900"
        >
          <span>SIN FRICCIÓN • SIN CAOS • SIN ERRORES • </span>
          <span>SIN FRICCIÓN • SIN CAOS • SIN ERRORES • </span>
        </motion.div>
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-16 mb-24">
          <div className="md:col-span-2">
            <h2 className="text-5xl md:text-7xl font-medium tracking-tighter text-zinc-900 uppercase leading-[0.9] mb-8">
              El futuro de tu <br />
              <span className="text-black">negocio es hoy.</span>
            </h2>
            <p className="text-slate-500 max-w-sm mb-10 text-sm">
              Preziso es el sistema operativo para la nueva generación de comercios en Venezuela. Control total, desde el inventario hasta la última comisión.
            </p>
            <div className="flex gap-4">
              <a href="#" className="w-10 h-10 rounded-full border border-slate-200 flex items-center justify-center text-zinc-900 hover:bg-white hover:text-black transition-all"><InstagramIcon size={18} /></a>
              <a href="#" className="w-10 h-10 rounded-full border border-slate-200 flex items-center justify-center text-zinc-900 hover:bg-white hover:text-black transition-all"><TwitterIcon size={18} /></a>
            </div>
          </div>

          <div>
            <h4 className="text-zinc-900 font-bold text-xs uppercase tracking-[0.2em] mb-8">Producto</h4>
            <ul className="space-y-4">
              {['Tienda Online', 'Punto de Venta', 'Afiliados', 'Seguridad'].map(item => (
                <li key={item}><a href="#" className="text-slate-500 text-sm hover:text-zinc-900 transition-colors">{item}</a></li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-zinc-900 font-bold text-xs uppercase tracking-[0.2em] mb-8">Soporte</h4>
            <ul className="space-y-4">
              {['Documentación', 'API', 'Centro de Ayuda', 'Status'].map(item => (
                <li key={item}><a href="#" className="text-slate-500 text-sm hover:text-zinc-900 transition-colors">{item}</a></li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-8 flex flex-col md:flex-row justify-between items-center gap-6">
          <span className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest">
            © 2026 PREZISO SYSTEM. TECNOLOGÍA PARA EL CAPITAL.
          </span>
          <div className="flex gap-8">
            <a href="#" className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest hover:text-zinc-900">Privacidad</a>
            <a href="#" className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest hover:text-zinc-900">Términos</a>
          </div>
        </div>
      </div>
    </footer>
  )
}
// =========================================
// ENSAMBLAJE MAESTRO
// =========================================

// =========================================
// ENSAMBLAJE MAESTRO
// =========================================

// 🚀 1. DEFINIMOS LA INTERFAZ DE TIPOS ESTRICTOS
interface LandingProps {
  liveRate: number;
}

// 🚀 ENSAMBLAJE MAESTRO CON INTEGRACIÓN ARMÓNICA
export default function DeepCaptureLanding({ liveRate }: LandingProps) {
  return (
    <div className="bg-white selection:bg-slate-200 selection:text-black">
      {/* 🚀 INYECCIÓN ESTRUCTURADA DE ENTIDAD & SEO SEMÁNTICO */}
      <StructuredData />

   <style jsx global>{`
        .text-outline-black {
          -webkit-text-stroke: 1px rgba(0, 0, 0, 0.1);
          color: transparent;
        }
        @media (min-width: 768px) {
          .text-outline-black { -webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.3); }
        }
        body { cursor: crosshair; }

        @keyframes pzFloat3D {
          0%, 100% { transform: translate3d(0, 0px, 0); }
          50% { transform: translate3d(0, -10px, 0); }
        }
        .pz-float-3d {
          animation: pzFloat3D 4.2s ease-in-out infinite;
          will-change: transform;
          transform: translate3d(0, 0, 0);
          backface-visibility: hidden;
        }
      `}</style>

      {/* 🚀 3. PASAMOS EL DATO A LOS NODOS QUE LO NECESITAN */}
      {/* 🚀 PRELOADER ARQUITECTÓNICO: METAMORFOSIS CRISTAL ÁRTICO -> ISOTIPO Z */}
      <HolidayGeometricPreloader />
      <FloatingNavbar bcvRate={liveRate} />

      <NodeZeroHero />
      <NodeZeroShowcase /> {/* 🚀 NUEVO NODO DE REVELACIÓN DE PRODUCTO */}
      <NodeTrustEcosystem />
      <NodeOneReconciliation /> {/* 🚀 REEMPLAZO: Cambiamos "Friction" por la solución real */}

      <NodeTwoSingularity bcvRate={liveRate} />
      <NodeThreeCommandCenter />

      <NodeFourNeural bcvRate={liveRate} />
      <NodeFiveExtraction bcvRate={liveRate} />

      <NodeSixMutation bcvRate={liveRate} />
      <NodeSevenSwarm />

      <NodeEightExtraction />
        {/* 🚀 INYECCIÓN SEO Y VALIDACIÓN 1:1 DE DATOS ESTRUCTURADOS */}
      <FaqSection />

      <KineticFooter />
        {/* 🚀 EL CONCIERGE DE CONVERSIÓN (Reemplaza con tu WhatsApp real) */}
      <ConciergeWhatsAppModal whatsappNumber="584248157859" />

    </div>
  )
}
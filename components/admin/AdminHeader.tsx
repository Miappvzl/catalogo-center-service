'use client'

import { useState, useRef, useEffect } from 'react'
import { Menu, Zap, LogOut, ArrowUpRight, Plus } from 'lucide-react'
import SubscriptionBanner from './SubscriptionBanner'
import { getSupabase } from '@/lib/supabase-client'
import { useRouter } from 'next/navigation'
import NotificationBell from '@/components/admin/NotificationBell'
import { AnimatePresence, motion } from 'framer-motion'
import { useQuickCheckout } from '@/app/store/useQuickCheckout'

export default function AdminHeader({ store, title }: { store: any, title?: string }) {
  const router = useRouter()
  const supabase = getSupabase()

   const { openQuickCheckout } = useQuickCheckout()
// Estados del Smart Header
  const [isHeaderVisible, setIsHeaderVisible] = useState(true)
  const [isModalActive, setIsModalActive] = useState(false)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const lastScrollY = useRef(0)
  const [userEmail, setUserEmail] = useState<string>('')

  const initials = store?.name ? store.name.substring(0, 2).toUpperCase() : 'PR'
  const isTrial = store?.subscription_status === 'trial'

// 🚀 DETECCIÓN INTELIGENTE DE MODALES ACTIVOS (Oculta el header para despejar la vista)
  useEffect(() => {
    const checkModalState = () => {
      if (typeof document === 'undefined') return;
      
      // 1. Verificación de scroll bloqueado en el body
      const isLocked = 
        document.body.style.overflow === 'hidden' || 
        document.body.classList.contains('overflow-hidden') ||
        document.body.style.getPropertyValue('overflow') === 'hidden';
      
      // 2. Búsqueda de overlays (incluyendo sintaxis v4 de Tailwind)
      const overlayElements = document.querySelectorAll(
        '[class*="z-[999999]"], [class*="z-[99999]"], [class*="z-[80]"], [class*="z-[70]"], [class*="z-99999"]'
      );
      
      let hasActiveOverlay = false;

      // 💎 VISIÓN DEL GUARDIÁN: Evaluamos matemáticamente si el elemento es visible y bloqueante
      for (let i = 0; i < overlayElements.length; i++) {
        const el = overlayElements[i] as HTMLElement;
        const style = window.getComputedStyle(el);
        
        // Si el elemento está en el DOM pero es invisible o no intercepta clics, es un "fantasma" (ej. contenedor de Toasts)
        if (
          style.display !== 'none' && 
          style.opacity !== '0' && 
          style.visibility !== 'hidden' &&
          style.pointerEvents !== 'none'
        ) {
          hasActiveOverlay = true;
          break;
        }
      }

      setIsModalActive(isLocked || hasActiveOverlay);
    };

    checkModalState();

    const observer = new MutationObserver(() => checkModalState());
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, []);
  // 🚀 MOTOR DE SCROLL ULTRA-FLUIDO (Cero re-renderizados innecesarios, cero jitter)
  useEffect(() => {
    let lastScrollY = window.scrollY
    let isVisible = true
    const SCROLL_THRESHOLD = 15

    const handleScroll = () => {
      const currentScrollY = window.scrollY
      const diff = currentScrollY - lastScrollY

      if (currentScrollY <= 20) {
        if (!isVisible) {
          setIsHeaderVisible(true)
          isVisible = true
        }
        lastScrollY = currentScrollY
        return
      }

      if (Math.abs(diff) < SCROLL_THRESHOLD) return

      if (diff > 0 && isVisible) {
        setIsHeaderVisible(false)
        setIsProfileOpen(false)
        isVisible = false
      } else if (diff < 0 && !isVisible) {
        setIsHeaderVisible(true)
        isVisible = true
      }

      lastScrollY = currentScrollY
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])
  return (
    <>
      {store && <SubscriptionBanner store={store} />}

      {/* HEADER STICKY CON ANIMACIÓN Y CONTENCIÓN (Oculto cuando hay modal activo) */}
<header 
        className={`bg-white/80 backdrop-blur-xl sticky top-0 z-40 w-full px-3 sm:px-4 md:px-8 py-3 md:py-3.5 flex justify-between items-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] border-b border-slate-200/60 ${
          isHeaderVisible && !isModalActive ? 'translate-y-0 ' : '-translate-y-full'
        }`}
      >
        {/* 💎 LÍNEA ESPECULAR DE ESCARCHA PLATINO CON SUBTONO GLACIAL (1px) */}
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-sky-400/30 to-transparent pointer-events-none" />
        
        {/* TÍTULO / LINK CATÁLOGO + INSIGNIA INVERNAL */}
        <div className="min-w-0 flex-1 mr-2 sm:mr-3 flex items-center gap-2.5">
          {title ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-neutral-900 truncate block">
                {title}
              </span>
            </div>
          ) : (
            <a 
              href={`/${store.slug}`} 
              target="_blank" 
              className="group inline-flex items-center gap-1.5 outline-none active:scale-[0.98] transition-all min-w-0" 
              title="Ver catálogo público"
            >
              <span className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-neutral-900 group-hover:text-neutral-600 transition-colors truncate block">
                {store?.name || 'Cargando...'}
              </span>
              <ArrowUpRight size={14} className="text-neutral-800 group-hover:text-neutral-900 shrink-0" strokeWidth={2.5} />
            </a>
          )}

          {/* 💎 CÁPSULA INVERNAL: PLATINO PROTAGONISTA + NÚCLEO AZUL GLACIAL DISCRETO */}
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-slate-100/95 to-white/90 border border-slate-200/90 shadow-[inset_0_1px_0_0_rgba(255,255,255,1),0_1px_4px_rgba(2,132,199,0.05)] shrink-0 select-none"
            title="Edición Diciembre · Temporada Alta"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" className="text-slate-700 shrink-0" aria-hidden="true">
              <path d="M12 2V22M3.34 7L20.66 17M3.34 17L20.66 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="12" r="2.3" fill="#0284C7" />
            </svg>
            <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-slate-700">
              <span className="sm:hidden">DIC</span>
              <span className="hidden sm:inline">Edición Diciembre</span>
            </span>
          </div>
        </div>

        {/* ACCIONES DERECHA */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">

          {/* Micro-Terminal Chip de Cobro Rápido (Obsidiana con Filo Especular Platino-Glacial) */}
          <button
            type="button"
            onClick={() => openQuickCheckout()}
            className="group inline-flex items-center gap-1.5 px-3 py-[.45rem] md:py-[.58rem] bg-[#010101] hover:bg-neutral-800 active:scale-95 text-white rounded-full text-xs font-medium transition-all shadow-[inset_0_1px_0_0_rgba(186,230,253,0.28)] shrink-0"
            title="Generar cobro rápido"
          >
            <Zap size={13} strokeWidth={2} className="text-white group-hover:text-sky-100 transition-colors" />
            <span className="tracking-tight">Cobrar</span>
          </button>
          {store?.id && <NotificationBell storeId={store.id} />}

          <div className="relative">
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="active:scale-95 transition-transform outline-none group shrink-0"
              aria-label="Menú de perfil"
            >
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition-all duration-200 ${
                isTrial 
                  ? 'bg-amber-50 border-amber-200/60 text-amber-700 shadow-xs' 
                  : 'bg-neutral-50 border-neutral-200/60 text-neutral-700 group-hover:border-neutral-300 group-hover:bg-white shadow-xs'
              }`}>
                <span className="text-[11px] sm:text-xs font-bold font-mono tracking-tight uppercase">{initials}</span>
              </div>
            </button>

            <AnimatePresence>
              {isProfileOpen && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-40 bg-neutral-950/20 backdrop-blur-xs md:bg-transparent md:backdrop-blur-none"
                    onClick={() => setIsProfileOpen(false)}
                  />

                  <motion.div
                    initial={{ opacity: 0, scale: 0.97, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98, y: 4 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="fixed top-[10vh] left-4 right-4 mx-auto max-w-[300px] md:absolute md:inset-auto md:right-0 md:top-12 md:mx-0 md:w-60 bg-white rounded-xl border border-neutral-200/50 shadow-[0_15px_40px_-10px_rgba(0,0,0,0.12)] p-2 z-50 flex flex-col transform-gpu"
                  >
                    <div className="p-4 flex flex-col items-center text-center border-b border-neutral-100">
                      <div className={`w-11 h-11 rounded-full flex items-center justify-center border mb-2.5 ${isTrial ? 'bg-amber-50 border-amber-200/60 text-amber-700' : 'bg-neutral-50 border-neutral-200/60 text-neutral-700'}`}>
                        <span className="text-sm font-bold font-mono uppercase">{initials}</span>
                      </div>
                      <p className="text-xs font-bold text-neutral-900 tracking-tight leading-none mb-1 truncate max-w-[200px]">
                        {store?.name || 'Administrador'}
                      </p>
                      <p className="text-[10px] font-mono text-neutral-400 truncate max-w-[200px] mb-3">
                        {userEmail || 'Cargando correo...'}
                      </p>
                      <button
                        onClick={() => { setIsProfileOpen(false); router.push('/admin/profile') }}
                        className="w-full py-1.5 bg-neutral-50 border border-neutral-200/50 hover:bg-neutral-100 hover:text-neutral-900 text-neutral-700 rounded-lg text-xs font-semibold transition-colors shadow-xs"
                      >
                        Ver Perfil
                      </button>
                    </div>

                    <div className="py-1 space-y-0.5">
                      <button
                        onClick={() => { setIsProfileOpen(false); router.push('/admin/profile#billing') }}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 rounded-lg transition-colors w-full text-left"
                      >
                        <Zap size={14} className="text-neutral-400" />
                        <span>Suscripción y Plan</span>
                      </button>
                    </div>

                    <div className="w-full h-px bg-neutral-100 my-0.5" />

                    <div className="pt-0.5">
                      <button
                        onClick={async () => { await supabase.auth.signOut(); router.push('/login') }}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors w-full text-left"
                      >
                        <LogOut size={13} />
                        <span>Cerrar Sesión</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <button
            onClick={() => document.dispatchEvent(new CustomEvent('toggleMobileAdminSidebar'))}
            className="lg:hidden w-8 h-8 rounded-lg bg-white border border-neutral-200/50 flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 active:scale-95 transition-all shadow-xs shrink-0"
            aria-label="Abrir menú de navegación"
          >
            <Menu size={16} strokeWidth={2} />
          </button>
        </div>
      </header>
    </>
  )
}
'use client'

import { useState, useEffect } from 'react'
import { Zap, LogOut, ArrowUpRight, User, CreditCard } from 'lucide-react'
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
  const [userEmail, setUserEmail] = useState<string>('')

  const initials = store?.name ? store.name.substring(0, 2).toUpperCase() : 'PR'
  const isTrial = store?.subscription_status === 'trial'

  // Carga perezosa del correo al abrir el menú de perfil (0 peticiones en carga inicial)
  useEffect(() => {
    if (!isProfileOpen || userEmail) return
    let cancelled = false
    supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      if (!cancelled && data?.user?.email) {
        setUserEmail(data.user.email)
      }
    }).catch(() => {})
    return () => { cancelled = true }
  }, [isProfileOpen, userEmail, supabase])

  // 🚀 DETECCIÓN INTELIGENTE DE MODALES ACTIVOS (Oculta el header para despejar la vista)
  useEffect(() => {
    const checkModalState = () => {
      if (typeof document === 'undefined') return

      const isLocked =
        document.body.style.overflow === 'hidden' ||
        document.body.classList.contains('overflow-hidden') ||
        document.body.style.getPropertyValue('overflow') === 'hidden'

      const overlayElements = document.querySelectorAll(
        '[class*="z-[999999]"], [class*="z-[99999]"], [class*="z-[80]"], [class*="z-[70]"], [class*="z-99999"]'
      )

      let hasActiveOverlay = false

      for (let i = 0; i < overlayElements.length; i++) {
        const el = overlayElements[i] as HTMLElement
        const style = window.getComputedStyle(el)

        if (
          style.display !== 'none' &&
          style.opacity !== '0' &&
          style.visibility !== 'hidden' &&
          style.pointerEvents !== 'none'
        ) {
          hasActiveOverlay = true
          break
        }
      }

      setIsModalActive(isLocked || hasActiveOverlay)
    }

    checkModalState()

    const observer = new MutationObserver(() => checkModalState())
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    })

    return () => observer.disconnect()
  }, [])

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

      {/* HEADER STICKY EDITORIAL (Oculto automáticamente cuando hay modal activo) */}
      <header
        className={`bg-white/85 backdrop-blur-xl sticky top-0 z-40 w-full h-[60px] md:h-[64px] px-4 sm:px-6 lg:px-10 flex justify-between items-center gap-3 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] border-b border-neutral-200/70 ${
          isHeaderVisible && !isModalActive ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        {/* IZQUIERDA: TÍTULO DE MÓDULO O ACCESO A TIENDA PÚBLICA */}
        <div className="min-w-0 flex-1 flex items-center">
          {title ? (
            <span className="text-[15px] sm:text-base font-medium tracking-[-0.02em] text-neutral-950 truncate block leading-none">
              {title}
            </span>
          ) : (
            <a
              href={store?.slug ? `/${store.slug}` : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 outline-none active:scale-[0.98] transition-transform min-w-0"
              title="Ver catálogo público"
            >
              <span className="text-[15px] sm:text-base font-medium tracking-[-0.02em] text-neutral-950 group-hover:text-neutral-600 transition-colors truncate block leading-none">
                {store?.name || 'Cargando...'}
              </span>
              <ArrowUpRight
                size={14}
                strokeWidth={1.75}
                className="text-neutral-400 group-hover:text-neutral-950 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
              />
            </a>
          )}
        </div>

        {/* DERECHA: CONTROLES UNIFICADOS EN ESCALA H-9 ROUNDED-FULL */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Acción Rápida: Terminal de Cobro */}
          <button
            type="button"
            onClick={() => openQuickCheckout()}
            className="h-9 px-3.5 sm:px-4 bg-neutral-950 hover:bg-neutral-800 active:scale-[0.96] text-white rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 cursor-pointer"
            title="Generar cobro rápido"
          >
            <Zap size={13} strokeWidth={1.85} />
            <span className="tracking-[-0.01em]">Cobrar</span>
          </button>

          {store?.id && <NotificationBell storeId={store.id} />}

          {/* Avatar y Menú de Perfil */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className={`relative w-9 h-9 rounded-full flex items-center justify-center border transition-all duration-200 active:scale-95 outline-none shrink-0 cursor-pointer ${
                isProfileOpen
                  ? 'bg-neutral-950 border-neutral-950 text-white'
                  : 'bg-[#FAFAFB] hover:bg-neutral-100 border-neutral-200/90 hover:border-neutral-950 text-neutral-900'
              }`}
              aria-label="Menú de perfil"
              aria-expanded={isProfileOpen}
            >
              <span className="text-[11px] font-mono font-medium tracking-tight uppercase leading-none">
                {initials}
              </span>
              {isTrial && !isProfileOpen && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white pointer-events-none"
                  title="Período de prueba activo"
                />
              )}
            </button>

            <AnimatePresence>
              {isProfileOpen && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="fixed inset-0 z-40 bg-neutral-950/20 backdrop-blur-xs md:bg-transparent md:backdrop-blur-none"
                    onClick={() => setIsProfileOpen(false)}
                  />

                  <motion.div
                    initial={{ opacity: 0, scale: 0.97, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98, y: 4 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="fixed top-[72px] left-4 right-4 mx-auto max-w-[300px] md:absolute md:inset-auto md:right-0 md:top-[calc(100%+10px)] md:mx-0 md:w-64 bg-white rounded-2xl border border-neutral-200/80 shadow-[0_18px_44px_-12px_rgba(0,0,0,0.12)] z-50 overflow-hidden transform-gpu"
                  >
                    {/* Identidad */}
                    <div className="px-4 py-4 border-b border-neutral-100 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#FAFAFB] border border-neutral-200/80 flex items-center justify-center shrink-0">
                        <span className="text-xs font-mono font-medium text-neutral-900 uppercase">
                          {initials}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-[13px] font-medium text-neutral-950 tracking-[-0.01em] truncate leading-tight">
                            {store?.name || 'Administrador'}
                          </p>
                          {isTrial && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Prueba activa" />
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-neutral-400 truncate leading-tight">
                          {userEmail || (isTrial ? 'Período de prueba' : 'Cuenta activa')}
                        </p>
                      </div>
                    </div>

                    {/* Acciones */}
                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false)
                          router.push('/admin/profile')
                        }}
                        className="flex items-center gap-2.5 px-3 h-9 text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100/70 rounded-xl transition-colors w-full text-left cursor-pointer"
                      >
                        <User size={14} strokeWidth={1.65} className="text-neutral-400" />
                        <span>Ver perfil</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false)
                          router.push('/admin/profile#billing')
                        }}
                        className="flex items-center gap-2.5 px-3 h-9 text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:bg-neutral-100/70 rounded-xl transition-colors w-full text-left cursor-pointer"
                      >
                        <CreditCard size={14} strokeWidth={1.65} className="text-neutral-400" />
                        <span>Suscripción y plan</span>
                      </button>
                    </div>

                    {/* Salida */}
                    <div className="p-1.5 border-t border-neutral-100">
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.auth.signOut()
                          router.push('/login')
                        }}
                        className="flex items-center gap-2.5 px-3 h-9 text-xs font-medium text-neutral-500 hover:text-rose-600 hover:bg-rose-50/70 rounded-xl transition-colors w-full text-left cursor-pointer"
                      >
                        <LogOut size={14} strokeWidth={1.65} />
                        <span>Cerrar sesión</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Disparador Menú Lateral Móvil (3 rayas hairline, simétrico a Inventario) */}
          <button
            type="button"
            onClick={() => document.dispatchEvent(new CustomEvent('toggleMobileAdminSidebar'))}
            className="lg:hidden w-9 h-9 rounded-full bg-white border border-neutral-200/90 hover:border-neutral-950 flex flex-col items-center justify-center gap-[3.5px] active:scale-95 transition-all shrink-0 cursor-pointer"
            aria-label="Abrir menú de navegación"
          >
            <span className="w-3.5 h-[1.5px] bg-neutral-900 rounded-full" />
            <span className="w-3.5 h-[1.5px] bg-neutral-900 rounded-full" />
            <span className="w-3.5 h-[1.5px] bg-neutral-900 rounded-full" />
          </button>
        </div>
      </header>
    </>
  )
}
'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  LayoutGrid,
  ShoppingBag,
  Package,
  Settings,
  Plus,
  LogOut,
  Store,
  Copy,
  Check,
  Tag,
  Headset,
  X,
  Wallet,
  Palette,
  Users,
  Calculator,
  FileText,
  User,
  Gift,
  LineChart,
  Megaphone,
  Lock,
  GraduationCap,
  Barcode,
  Layers,
  UtensilsCrossed,
  Download,
  Star,
  FileCheck2
} from 'lucide-react'
import { getSupabase } from '@/lib/supabase-client'
import { motion, AnimatePresence, Variants } from 'framer-motion'
import { useEditorGuard } from '@/app/store/useEditorGuard'
import Swal from 'sweetalert2'
import Image from 'next/image'
import { getOptimizedUrl } from '@/utils/cdn'
import VueltoPromoModal from '@/components/admin/VueltoPromoModal';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { PwaInstallGuideModal } from '@/components/pwa/PwaInstallGuideModal';
import { PREZISO_FISCAL_ADDON } from '@/lib/config/billing';


// Definimos los tipos de planes
type PlanType = 'retail' | 'digital' | 'pro';

interface NavItem {
  name: string;
  href: string;
  icon: any;
  category: string;
  hasPulse?: boolean;
  isLocked?: boolean;
  comingSoonBadge?: boolean;
  hideOnBottomBar?: boolean;
  isAction?: boolean;
  allowedPlans: PlanType[];
  allowedStoreTypes?: ('retail' | 'restaurant' | 'services')[]; // 🚀 Filtro de modelo de negocio
}
const NAV_LINKS: NavItem[] = [
  // 📌 General
  { name: 'Inicio', href: '/admin', icon: LayoutGrid, category: 'General', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'Inteligencia', href: '/admin/analytics', icon: LineChart, hasPulse: true, category: 'General', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'Pedidos', href: '/admin/orders', icon: ShoppingBag, category: 'General', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'Clientes', href: '/admin/customers', icon: User, hasPulse: true, category: 'General', allowedPlans: ['retail', 'digital', 'pro'] }, // 🚀 PULSE ACTIVO
  { name: 'Reseñas', href: '/admin/reviews', icon: Star, hasPulse: true, hideOnBottomBar: true, category: 'General', allowedPlans: ['retail', 'digital', 'pro'] },

 // 📌 Punto de Venta
  { name: 'Campañas', href: '/admin/campaigns', icon: Megaphone, isLocked: true, category: 'Ventas', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'POS / Cotizar', href: '/admin/pos', icon: Calculator, hideOnBottomBar: true, category: 'Ventas', allowedPlans: ['retail', 'pro'] },
  { name: 'Presupuestos', href: '/admin/quotes', icon: FileText, hideOnBottomBar: true, category: 'Ventas', allowedPlans: ['retail', 'pro'] },
  { name: 'Caja', href: '/admin/cash', icon: Wallet, hideOnBottomBar: true, category: 'Ventas', allowedPlans: ['retail', 'pro'] },
 { name: 'Facturación', href: '/admin/fiscal', icon: FileCheck2, hasPulse: !PREZISO_FISCAL_ADDON.isComingSoon, comingSoonBadge: PREZISO_FISCAL_ADDON.isComingSoon, hideOnBottomBar: true, category: 'Ventas', allowedPlans: ['retail', 'digital', 'pro'] },

  // 📌 Catálogo
  { name: 'Inventario', href: '/admin/inventory', icon: Package, category: 'Catálogo', allowedPlans: ['retail', 'pro'] },
  { name: 'Colecciones', href: '/admin/collections', icon: Layers, hasPulse: true, hideOnBottomBar: true, category: 'Catálogo', allowedPlans: ['retail', 'pro'] }, // 🚀 RUTA MULTIENTIDAD
  { name: 'Matriz de SKUs', href: '/admin/inventory/skus', icon: Barcode, hasPulse: true, hideOnBottomBar: true, category: 'Catálogo', allowedPlans: ['retail', 'pro'], allowedStoreTypes: ['retail'] },
  { name: 'Nuevo Producto', href: '/admin/product/new', icon: Plus, isAction: true, category: 'Catálogo', allowedPlans: ['retail', 'pro'] },
  { name: 'Promociones', href: '/admin/promotions', icon: Tag, hideOnBottomBar: true, category: 'Catálogo', allowedPlans: ['retail', 'pro'] },

  // 📌 Negocio
  { name: 'Diseño', href: '/admin/customization', icon: Palette, hideOnBottomBar: true, category: 'Negocio', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'Comisiones', href: '/admin/commissions', icon: Users, hideOnBottomBar: true, category: 'Negocio', allowedPlans: ['retail', 'digital', 'pro'] },
  { name: 'Preziso Afiliados', href: '/admin/affiliates', icon: Gift, hideOnBottomBar: true, hasPulse: true, category: 'Negocio', allowedPlans: ['retail', 'digital', 'pro'] },
]
// 🚀 MICRO-COMPONENTE: Avatar Consistente Monocromático (Cleanlook Standard)
const NavAvatarIcon = ({ store }: { store: any }) => {
  const initials = store?.name ? store.name.substring(0, 2).toUpperCase() : 'PR';
  const isTrial = store?.subscription_status === 'trial';

  return (
    <div className={`w-7 h-7 rounded-full p-[1.5px] transition-colors duration-200 ${!isTrial ? 'bg-neutral-200/80 group-hover:bg-neutral-300' : 'bg-neutral-950'}`}>
      <div className="w-full h-full bg-white rounded-full flex items-center justify-center overflow-hidden border border-neutral-100">
        <span className="text-[10px] font-bold text-neutral-800 tracking-tight leading-none">{initials}</span>
      </div>
    </div>
  )
};

// 🚀 MICRO-COMPONENTE: Badge Circular Negro/Blanco Superpuesto en la Esquina Superior Derecha del Ícono
// 🚀 MICRO-COMPONENTE 1: Badge Superpuesto con Crecimiento Hacia Afuera (Jamás tapa el ícono)
const NavCountBadge = ({
  count,
  ringClass = 'ring-white',
  className = ''
}: {
  count?: number;
  ringClass?: string;
  className?: string;
}) => {
  if (!count || count <= 0) return null;
  const label = count > 99 ? '99+' : String(count);
  const isMultiDigit = label.length > 1;
  return (
    <span
      className={`absolute -top-1.5 ${
        isMultiDigit ? 'left-[10px]' : 'left-[9px]'
      } z-20 min-w-[14px] h-[14px] ${
        isMultiDigit ? 'px-[3.5px]' : 'px-0'
      } rounded-full bg-neutral-950 text-white text-[8px] font-sans font-extrabold leading-none flex items-center justify-center tabular-nums tracking-tight ring-[1.5px] ${ringClass} pointer-events-none select-none ${className}`}
    >
      {label}
    </span>
  );
};

// 🚀 MICRO-COMPONENTE 2: Píldora Editorial Adaptativa para Filas Expandidas (Linear / Stripe)
const NavRowBadge = ({
  count,
  isActive = false,
  className = ''
}: {
  count?: number;
  isActive?: boolean;
  className?: string;
}) => {
  if (!count || count <= 0) return null;
  return (
    <span
      className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[9px] font-mono font-bold leading-none inline-flex items-center justify-center tabular-nums shrink-0 select-none transition-colors duration-200 ${
        isActive
          ? 'bg-neutral-950 text-white border border-neutral-950'
          : 'bg-neutral-100 text-neutral-800 border border-neutral-200/80'
      } ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
};

// 🚀 ENVOLTORIO PROTEGIDO ULTRA-RÁPIDO (Con SweetAlert Premium Cohesivo)
const GuardedLink = ({ href, children, className }: any) => {
  const router = useRouter()
  const pathname = usePathname()
  const isDirty = useEditorGuard((state) => state.isDirty)
  const setDirty = useEditorGuard((state) => state.setDirty)

  const handleClick = (e: React.MouseEvent) => {
    if (pathname === href) {
      e.preventDefault()
      return
    }

    if (isDirty) {
      e.preventDefault()
      Swal.fire({
        title: '¿Salir sin guardar?',
        text: 'Tiene modificaciones de producto pendientes de registro.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#171717',
        cancelButtonColor: '#f5f5f7',
        confirmButtonText: 'Descartar y salir',
        cancelButtonText: 'Quedarme',
        customClass: {
          popup: 'rounded-xl font-sans p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-neutral-200/50',
          confirmButton: 'rounded-lg text-xs font-semibold px-4 py-2 bg-neutral-950 hover:bg-black text-white transition-all',
          cancelButton: 'rounded-lg text-xs font-semibold px-4 py-2 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 transition-all border border-neutral-200/50'
        }
      }).then((result) => {
        if (result.isConfirmed) {
          setDirty(false)
          router.push(href)
        }
      })
    }
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      className={className}
      prefetch={true}
    >
      {children}
    </Link>
  )
};



const DesktopSidebar = ({
  pathname,
  store,
  onLogout,
  isVueltoActive,
  onOpenPromo,
  seenPulses,
  canInstall,
  triggerInstall,
  navBadges = {}
}: {
  pathname: string,
  store: any,
  onLogout: () => void,
  isVueltoActive: boolean,
  onOpenPromo: () => void,
  seenPulses: Record<string, boolean>,
  canInstall?: boolean,
  triggerInstall?: () => void,
  navBadges?: Record<string, number>
}) => {
  const [copied, setCopied] = useState(false)

  const copyLink = () => {
    if (!store?.slug) return
    const host = window.location.host.replace('www.', '')
    const url = `${window.location.protocol}//${store.slug}.${host}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // 👈 NUEVO: Obtenemos el plan actual
  const currentPlan = (store?.plan_type || 'retail') as PlanType;
  const currentStoreType = store?.store_type || 'retail';
  const allowedLinks = NAV_LINKS.filter(link => {
    const matchesPlan = link.allowedPlans.includes(currentPlan);
    const matchesStoreType = !link.allowedStoreTypes || link.allowedStoreTypes.includes(currentStoreType);
    return matchesPlan && matchesStoreType;
  });

  return (
    <aside
      className="hidden lg:flex flex-col h-screen fixed left-0 top-0 bg-[#ffffff] z-50 border-r border-neutral-200/50 
                 transition-[width,box-shadow] duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[width]
                 w-[74px] hover:w-[250px] group/sidebar overflow-hidden hover:shadow-[1px_0_15px_rgba(0,0,0,0.015)]"
    >
      {/* HEADER LOGO */}
      <div className="h-20 flex items-center px-3 pl-4 flex-shrink-0 ">
        <Link href="/admin" className="flex items-center min-w-[200px] pl-[-2px] active:scale-95 transition-all">
          <Image
            src={getOptimizedUrl("/favicon-light.png")}
            alt="Preziso Logo"
            width={160}
            height={46}
            className="h-10 w-auto object-contain object-left"
            priority
          />
        </Link>
      </div>

      {/* NAVEGACIÓN PRINCIPAL CON SCROLLBAR ULTRADELGADA EN EL BORDE */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden pb-6 px-3 sidebar-scroll-nav">
        {/* 👈 NUEVO: Agregamos 'Academia' al arreglo y usamos allowedLinks */}
        {['General', 'Ventas', 'Catálogo', 'Academia', 'Negocio'].map((category, idx) => {
          const linksInCategory = allowedLinks.filter(link => link.category === category);
          if (linksInCategory.length === 0) return null;

          return (
            <div key={category} className={`relative pb-1.5 ${idx !== 0 ? 'pt-4' : 'pt-2'}`}>

              {/* Separador cuando el sidebar está colapsado */}
              <div className="absolute left-1/2 -translate-x-1/2 top-6 w-3 h-[1px] rounded bg-neutral-200 transition-opacity duration-200 group-hover/sidebar:opacity-0" />

              {/* Título de Categoría */}
              <h3 className="pl-3 pr-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-2.5 opacity-0 group-hover/sidebar:opacity-100 transition-all duration-300 -translate-x-3 group-hover/sidebar:translate-x-0 whitespace-nowrap">
                {category}
              </h3>

              <div className="space-y-1">
                {linksInCategory.map((link) => {
                  if (link.isAction) return null;
                  const isActive = pathname === link.href;

                  return (
                    <GuardedLink
                      key={link.href}
                      href={link.href}
                      className={`relative flex items-center p-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${isActive ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/50'
                        }`}
                    >
                      {/* INDICADOR ACTIVO DEFINITIVO: Relleno plano neutro de bajo contraste, sin bordes */}
                      {/* EL GANADOR INDISCUTIBLE: Degradado de luz violeta suave original de Preziso, sin bordes */}
                      {isActive && (
                        <motion.div
                          layoutId="desktop-nav-indicator"
                          className="absolute inset-0 bg-neutral-100/40 rounded-lg -z-10 overflow-hidden"
                          transition={{ type: "spring", stiffness: 450, damping: 32 }}
                        >
                          {/* Degradado suave violeta/blanco original sin bordes rígidos */}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{ background: 'linear-gradient(to left, #edeaff 0%, rgb(242 240 255) 30%, rgba(255, 255, 255, 0.4) 100%)' }}
                          />

                          {/* Filamento difuminado blanco original en el extremo derecho para suavizar el contraste */}
                          <div className="absolute right-0 top-1/2 -translate-y-1/2 h-[60%] w-[5px] bg-white blur-[2px] opacity-40 pointer-events-none" />
                          <div className="absolute right-0 top-1/2 -translate-y-1/2 h-[60%] w-[2px] bg-white opacity-90 rounded-l-full pointer-events-none" />
                        </motion.div>
                      )}

                      {/* Contenedor de Icono rígido de 36px con Punto Estático (Desaparece al visitar) */}
                      {(() => {
                        const badgeCount = navBadges[link.href] || 0;
                        const showIndicator = badgeCount === 0 && link.hasPulse && !seenPulses[link.href] && pathname !== link.href;
                        const isCollectionLink = link.href === '/admin/collections';
                        const isRestaurant = store?.store_type === 'restaurant';
                        const displayName = isCollectionLink
                          ? (isRestaurant ? 'Combos & Menús' : 'Colecciones')
                          : link.name;
                        const LinkIcon = isCollectionLink && isRestaurant ? UtensilsCrossed : link.icon;

                     return (
                          <>
                            <div className="relative flex items-center justify-center w-9 h-7 flex-shrink-0 z-10">
                              <span className="relative inline-flex items-center justify-center">
                                <LinkIcon size={16} strokeWidth={isActive ? 2.5 : 2} />
                                <NavCountBadge
                                  count={badgeCount}
                                  ringClass="ring-white"
                                  className="transition-opacity duration-200 group-hover/sidebar:opacity-0"
                                />
                              </span>
                              {showIndicator && (
                                <span className="absolute top-1 right-1.5 w-2 h-2 bg-rose-500 rounded-full shadow-[0_0_6px_rgba(244,63,94,0.6)] pointer-events-none group-hover/sidebar:opacity-0 transition-opacity duration-200" />
                              )}
                            </div>

                            {/* Texto de Enlace Camaleónico */}
                            <span className="ml-2.5 text-xs font-semibold tracking-tight whitespace-nowrap opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0 z-10">
                              {displayName}
                            </span>

                            {/* Píldora Derecha en Sidebar Expandido (Ícono 100% libre) */}
                            {badgeCount > 0 ? (
                              <div className="ml-auto pr-2 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center">
                                <NavRowBadge count={badgeCount} isActive={isActive} />
                              </div>
                            ) : link.comingSoonBadge && !store?.digital_invoicing_active ? (
                              <div className="ml-auto pr-2 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center">
                                <span className="bg-neutral-100 text-neutral-500 border border-neutral-200/70 text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">
                                  Pronto
                                </span>
                              </div>
                            ) : showIndicator ? (
                              <div className="ml-auto pr-3 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center">
                                <span className="w-2 h-2 bg-rose-500 rounded-full shadow-[0_0_6px_rgba(244,63,94,0.6)]" />
                              </div>
                            ) : null}
                          </>
                        );
                      })()}
                    </GuardedLink>
                  );
                })}

                {/* Botón de Creación Rápida */}
                {category === 'Catálogo' && (
                  <div className="pt-1.5">
                    <GuardedLink
                      href="/admin/product/new"
                      className="relative flex items-center p-1.5 rounded-lg text-xs font-semibold text-neutral-500 hover:text-neutral-900 border border-dashed border-neutral-200/50 bg-white group-hover/sidebar:bg-transparent hover:!border-neutral-900 hover:bg-white"
                    >
                      <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 bg-neutral-50 group-hover/sidebar:bg-transparent rounded-lg">
                        <Plus size={16} />
                      </div>
                      <span className="ml-2.5 whitespace-nowrap opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0">
                        Nuevo Producto
                      </span>
                    </GuardedLink>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </nav>

      {/* SECCIÓN INFERIOR */}
      <div className="mt-auto pt-4 border-t border-neutral-200/50 space-y-1.5 px-3 pb-6 flex-shrink-0 bg-[#FAFAFC]">

        {/* Promoción: Vuelto Inteligente (Gris Carbón Muted) */}
        {!isVueltoActive && (
          <button
            onClick={onOpenPromo}
            className="w-full flex items-center p-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-white hover:bg-black transition-all text-left shadow-xs mb-1.5"
          >
            <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
              <Gift size={15} className="animate-pulse text-white" />
            </div>
            <span className="ml-2.5 text-xs font-semibold whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              Vuelto Inteligente
            </span>
          </button>
        )}

        {/* --- INSERCIÓN EN DesktopSidebar: BOTÓN INSTALAR APP --- */}
        {canInstall && (
          <button
            onClick={triggerInstall}
            className="w-full flex items-center p-1.5 rounded-lg hover:bg-neutral-100/70 transition-colors text-neutral-600 hover:text-neutral-950 text-left border border-transparent"
            title="Instalar Preziso como aplicación"
          >
            <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 text-neutral-500">
              <Download size={15} strokeWidth={2} />
            </div>
            <span className="ml-2.5 text-[11px] font-bold whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              Instalar App
            </span>
          </button>
        )}

        {/* Ver Tienda */}
        {store && (
          <div className="flex items-center rounded-lg bg-white border border-neutral-200/50 group-hover/sidebar:bg-neutral-50 transition-colors overflow-hidden">
            <Link
              href={`/${store.slug}`}
              target="_blank"
              className="flex items-center flex-1 p-1.5 hover:text-neutral-900 transition-colors"
            >
              <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 text-neutral-400 group-hover/sidebar:bg-transparent rounded-lg">
                <Store size={15} />
              </div>
              <span className="ml-2.5 text-[11px] font-bold text-neutral-500 whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
                Ver Tienda
              </span>
            </Link>

            <div className="flex items-center pr-1.5 opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              <div className="w-px h-4 bg-neutral-200 mx-1"></div>
              <button
                onClick={copyLink}
                className="w-7 h-7 flex items-center justify-center rounded-md bg-white hover:bg-neutral-50 text-neutral-500 hover:text-neutral-900 transition-all active:scale-95 shadow-xs border border-neutral-100"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        )}

        {/* Soporte */}
        <a
          href={`https://wa.me/584248157859?text=Hola%20equipo%20Preziso`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center p-1.5 rounded-lg hover:bg-neutral-50 transition-colors text-neutral-500 hover:text-neutral-900 border border-transparent"
        >
          <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
            <Headset size={15} />
          </div>
          <span className="ml-2.5 text-[11px] font-bold whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
            Soporte Técnico
          </span>
        </a>

        {/* Ajustes */}
        <GuardedLink
          href="/admin/settings"
          className={`flex items-center p-1.5 rounded-lg transition-colors w-full text-left ${pathname === '/admin/settings'
            ? 'bg-neutral-100/70 text-neutral-950 font-semibold'
            : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
            }`}
        >
          <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
            <Settings size={16} strokeWidth={pathname === '/admin/settings' ? 2.5 : 2} className={pathname === '/admin/settings' ? 'text-neutral-950' : 'text-neutral-500'} />
          </div>
          <span className="ml-2.5 text-[11px] font-bold whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
            Ajustes
          </span>
        </GuardedLink>
      </div>
    </aside>
  );
}
const MobileSidebar = ({
  pathname,
  store,
  onLogout,
  isVueltoActive,
  onOpenPromo,
  seenPulses,
  canInstall,
  triggerInstall,
  navBadges = {}
}: {
  pathname: string,
  store: any,
  onLogout: () => void,
  isVueltoActive: boolean,
  onOpenPromo: () => void,
  seenPulses: Record<string, boolean>,
  canInstall?: boolean,
  triggerInstall?: () => void,
  navBadges?: Record<string, number>
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [copied, setCopied] = useState(false)


  useEffect(() => {
    const handleOpen = () => setIsOpen(true)
    const handleClose = () => setIsOpen(false)
    document.addEventListener('toggleMobileAdminSidebar', handleOpen)
    document.addEventListener('closeMobileAdminSidebar', handleClose)
    return () => {
      document.removeEventListener('toggleMobileAdminSidebar', handleOpen)
      document.removeEventListener('closeMobileAdminSidebar', handleClose)
    }
  }, [])

  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

  const copyLink = () => {
    if (!store?.slug) return
    const host = window.location.host.replace('www.', '')
    const url = `${window.location.protocol}//${store.slug}.${host}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const sidebarVariants: Variants = {
    hidden: { x: '100%' },
    visible: {
      x: 0,
      transition: { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.4 }
    },
    exit: {
      x: '100%',
      transition: { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.3 }
    }
  }

  const backdropVariants: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.3, ease: 'easeOut' } },
    exit: { opacity: 0, transition: { duration: 0.3, ease: 'easeIn' } }
  }

  // 🚀 Lógica de filtrado de enlaces
  const currentPlan = (store?.plan_type || 'retail') as PlanType;
  const currentStoreType = store?.store_type || 'retail';
  const allowedLinks = NAV_LINKS.filter(link => {
    const matchesPlan = link.allowedPlans.includes(currentPlan);
    const matchesStoreType = !link.allowedStoreTypes || link.allowedStoreTypes.includes(currentStoreType);
    return matchesPlan && matchesStoreType;
  });
  const CATEGORIES = ['General', 'Ventas', 'Catálogo', 'Academia', 'Negocio'];
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] flex justify-end">
          {/* Fondo difuminado */}
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-0 bg-[#09090b]/35 backdrop-blur-xs will-change-[opacity]"
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          />

          {/* Panel Lateral Desplizable */}
          <motion.div
            variants={sidebarVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-[80%] max-w-sm h-full bg-[#FAFAFC] shadow-2xl flex flex-col will-change-transform border-l border-neutral-200/50"
          >
            {/* Header del menú */}
            <div className="p-5 flex items-center justify-between border-b border-neutral-200/50 bg-[#FAFAFC]">
              <div className="flex items-center gap-3">
                <Link href="/" className="flex items-center group active:scale-95 transition-all">
                  <Image
                    src={getOptimizedUrl("/pezisologo.png")}
                    alt="Preziso Logo"
                    width={180}
                    height={80}
                    className="h-12 w-auto object-contain"
                    priority
                  />
                </Link>
              </div>

              {/* Acciones Derecha: Botón Instalar App + Cerrar X */}
              <div className="flex items-center gap-2 shrink-0">
                {canInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      triggerInstall?.();
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-white border border-neutral-200/90 text-neutral-800 hover:text-neutral-950 hover:bg-neutral-50 shadow-2xs active:scale-95 transition-all"
                    title="Instalar aplicación"
                    aria-label="Instalar aplicación"
                  >
                    <Download size={14} strokeWidth={2.2} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-neutral-100 hover:bg-neutral-200 text-neutral-500 hover:text-neutral-800 active:scale-95 transition-all"
                  aria-label="Cerrar menú"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* 🚀 NAVEGACIÓN AGRUPADA CON SCROLLBAR ULTRADELGADA EN EL BORDE */}
            <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-7 bg-[#FAFAFC] mobile-sidebar-scroll">

              {CATEGORIES.map((category) => {
                const linksInCategory = allowedLinks.filter(link => link.category === category && !link.isAction);
                if (linksInCategory.length === 0) return null;

                return (
                  <div key={category} className="flex flex-col">
                    {/* Título de la Categoría */}
                    <h3 className="px-3 text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2.5">
                      {category}
                    </h3>

                    {/* Lista de enlaces de esta categoría */}
                    <div className="space-y-0.5">
                      {linksInCategory.map((link) => {
                        const isActive = pathname === link.href;

                        return (
                          <GuardedLink
                            key={link.href}
                            href={link.href}
                            className={`relative overflow-hidden flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-150 ${isActive ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/50'}`}
                          >
                            {/* EL GANADOR INDISCUTIBLE: Degradado violeta original */}
                            {isActive && (
                              <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
                                <div className="absolute inset-0 bg-neutral-100/40 rounded-lg" />
                                <div className="absolute inset-0" style={{ background: 'linear-gradient(to left, #edeaff 0%, rgb(242 240 255) 30%, rgba(255, 255, 255, 0.4) 100%)' }} />
                                <div className="absolute right-0 top-1/2 -translate-y-1/2 h-[60%] w-[2px] bg-white opacity-90 rounded-l-full" />
                              </div>
                            )}

                            <div className="relative z-10 flex items-center gap-3 w-full">
                              {(() => {
                                const badgeCount = navBadges[link.href] || 0;
                                const isCollectionLink = link.href === '/admin/collections';
                                const isRestaurant = store?.store_type === 'restaurant';
                                const displayName = isCollectionLink
                                  ? (isRestaurant ? 'Combos & Menús' : 'Colecciones')
                                  : link.name;
                                const LinkIcon = isCollectionLink && isRestaurant ? UtensilsCrossed : link.icon;

                          return (
                                  <>
                                    <LinkIcon size={18} strokeWidth={isActive ? 2.5 : 2} className={isActive ? "text-neutral-900 shrink-0" : "text-neutral-400 shrink-0"} />
                                    <span>{displayName}</span>

                                    {badgeCount > 0 ? (
                                      <NavRowBadge count={badgeCount} isActive={isActive} className="ml-auto mr-1" />
                                    ) : link.hasPulse && !seenPulses[link.href] && pathname !== link.href ? (
                                      <span className="ml-auto mr-1 w-2 h-2 bg-rose-500 rounded-full shadow-[0_0_6px_rgba(244,63,94,0.6)] shrink-0" />
                                    ) : null}

                                   {link.comingSoonBadge && !store?.digital_invoicing_active && (
                                      <span className="ml-auto bg-neutral-100 text-neutral-500 border border-neutral-200/70 text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0">
                                        PRONTO
                                      </span>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </GuardedLink>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Botones Especiales al final del scroll */}
              <div className="pt-2 space-y-3">
                {/* Botón Promocional: Vuelto Inteligente Móvil */}
                {!isVueltoActive && (
                  <button
                    onClick={onOpenPromo}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-semibold text-white bg-neutral-900 border border-neutral-800 shadow-xs"
                  >
                    <Gift size={16} className="animate-pulse" />
                    <span>Activar Vuelto Inteligente</span>
                  </button>
                )}

                {/* Botón Nuevo Producto (Oculto si el plan es digital) */}
                {store?.plan_type !== 'digital' && (
                  <div className="pt-2 border-t border-neutral-200/50">
                    <GuardedLink
                      href="/admin/product/new"
                      className="flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-semibold text-neutral-500 bg-white border border-dashed border-neutral-200/60 hover:border-neutral-900 hover:text-neutral-900 transition-all"
                    >
                      <Plus size={16} />
                      <span>Nuevo Producto</span>
                    </GuardedLink>
                  </div>
                )}
              </div>
            </nav>


            {/* SECCIÓN INFERIOR FIJA (Footer del Menú) */}
            <div className="p-4 border-t border-neutral-200/50 space-y-2.5 bg-white shrink-0">
              {store && (
                <div className="flex items-center justify-between p-1 rounded-lg bg-neutral-50 border border-neutral-200/50 mb-1">
                  <Link
                    href={`/${store.slug}`}
                    target="_blank"
                    className="flex-1 flex items-center gap-2 px-3 py-2 rounded text-[11px] font-bold text-neutral-600 hover:text-neutral-950 hover:bg-white transition-all"
                  >
                    <Store size={14} />
                    <span>Ver mi Tienda</span>
                  </Link>
                  <div className="w-px h-4 bg-neutral-200 mx-1"></div>
                  <button
                    onClick={copyLink}
                    className="w-9 h-9 flex items-center justify-center rounded bg-transparent hover:bg-white text-neutral-500 hover:text-neutral-900 transition-all active:scale-95 shadow-none hover:shadow-xs border border-transparent hover:border-neutral-200/50"
                  >
                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  </button>
                </div>
              )}

              <a
                href={`https://wa.me/584248157859?text=Hola%20equipo%20Preziso`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50 transition-colors w-full text-left"
              >
                <Headset size={15} className="text-neutral-400" />
                <span>Hablar con Soporte</span>
              </a>


              <GuardedLink
                href="/admin/settings"
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors w-full text-left ${pathname === '/admin/settings'
                  ? 'bg-neutral-100 text-neutral-950 font-semibold'
                  : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50'
                  }`}
              >
                <Settings size={16} strokeWidth={pathname === '/admin/settings' ? 2.5 : 2} className={pathname === '/admin/settings' ? 'text-neutral-950' : 'text-neutral-500'} />
                <span>Ajustes</span>
              </GuardedLink>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

// --- MOBILE BOTTOM BAR (CON DETECCIÓN INTELIGENTE DE MODALES) ---
// 👈 NUEVO: Pasamos el store por props
const MobileBottomBar = ({
  pathname,
  store,
  seenPulses,
  navBadges = {}
}: {
  pathname: string,
  store: any,
  seenPulses: Record<string, boolean>,
  navBadges?: Record<string, number>
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isModalActive, setIsModalActive] = useState(false); // 🚀 NUEVO: Estado del modal
  const lastScrollY = useRef(0);

  const searchParams = useSearchParams()
  const isTourActive = !!searchParams.get('mission')

  // 🚀 NUEVO: MutationObserver Inteligente capaz de detectar montajes de modales flotantes
  useEffect(() => {
    const checkForActiveModals = () => {
      if (typeof document === 'undefined') return;

      // 1. Caso Estándar: Scroll bloqueado en el body [2]
      const isScrollLocked =
        document.body.style.overflow === 'hidden' ||
        document.body.classList.contains('overflow-hidden') ||
        document.body.style.getPropertyValue('overflow') === 'hidden';

      // 2. Caso Avanzado: Elementos con Z-Index de modal presentes en el árbol
      // Preziso usa z-[60] (ProductModal), z-[70] (MobileSidebar), z-[80] (LaunchModals)
      const hasFloatingModals = !!document.querySelector(
        '[class*="z-[60]"], [class*="z-[70]"], [class*="z-[80]"], [class*="z-60"], [class*="z-70"], [class*="z-80"]'
      );

      // Si se cumple cualquiera, ocultamos la barra
      setIsModalActive(isScrollLocked || hasFloatingModals);
    };

    // Evaluación inicial
    checkForActiveModals();

    // Configurar observador de alta fidelidad que vigila cambios en estilos,
    // clases y también el montaje/desmontaje de nuevos elementos (subárbol completo) [2].
    const observer = new MutationObserver((mutations) => {
      let shouldCheck = false;

      for (const mutation of mutations) {
        // Si se agregó/quitó un nodo o cambiaron clases, forzamos evaluación [2]
        if (
          mutation.type === 'childList' ||
          mutation.attributeName === 'style' ||
          mutation.attributeName === 'class'
        ) {
          shouldCheck = true;
          break;
        }
      }

      if (shouldCheck) {
        checkForActiveModals();
      }
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true, // 👈 Detecta montajes/desmontajes de nodos en el DOM [2]
      subtree: true,    // 👈 Detecta cambios en todo el subárbol del body [2]
    });

    return () => observer.disconnect();
  }, []);



  // Manejador del scroll para ocultar la barra al deslizar hacia abajo
  useEffect(() => {
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | Document;
      let currentScrollY = 0;

      if (target === document) {
        currentScrollY = document.documentElement.scrollTop || window.scrollY;
      } else {
        const element = target as HTMLElement;
        if (element.scrollHeight <= element.clientHeight) return;
        currentScrollY = element.scrollTop;
      }

      if (Math.abs(currentScrollY - lastScrollY.current) < 10) return;

      if (currentScrollY <= 10) {
        setIsVisible(true);
      } else if (currentScrollY > lastScrollY.current) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', handleScroll, { capture: true });
  }, []);


  // 👈 NUEVO: Filtramos la barra inferior
  const currentPlan = (store?.plan_type || 'retail') as PlanType;
  const currentStoreType = store?.store_type || 'retail';
  const allowedLinks = NAV_LINKS.filter(link => {
    const matchesPlan = link.allowedPlans.includes(currentPlan);
    const matchesStoreType = !link.allowedStoreTypes || link.allowedStoreTypes.includes(currentStoreType);
    return matchesPlan && matchesStoreType;
  });

  const normalLinks = allowedLinks.filter(link => !link.hideOnBottomBar && !link.isAction)
  const actionLink = allowedLinks.find(link => link.isAction)


  const bottomBarLinks = [
    normalLinks[0],
    normalLinks[1],
    actionLink,
    normalLinks[2],
    normalLinks[3]
  ].filter(Boolean)
  // 🚀 MEJORA DE INMERSIÓN: Ocultamos la barra en personalización, colecciones y terminal POS
  const isCustomizerRoute = pathname === '/admin/customization';
  const isCollectionsRoute = pathname === '/admin/collections';
  const isPosRoute = pathname === '/admin/pos';
  const shouldRenderBar = isVisible && !isTourActive && !isModalActive && !isCustomizerRoute && !isCollectionsRoute && !isPosRoute;

  return (
    <div
      className={`lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-neutral-200/50 pb-[env(safe-area-inset-bottom)] transform-gpu transition-all duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform z-30
      ${shouldRenderBar ? 'translate-y-0 opacity-100' : 'translate-y-[120%] opacity-0 pointer-events-none'}`}
    >
      {/* Target de Toque Optimizado: Mínimo 44px de altura operativa */}
      <div className="flex justify-between items-end p-1 pt-0 max-w-md mx-auto min-h-[46px]">
        {bottomBarLinks.map((link: any) => {
          const isActive = pathname === link.href

          if (link.isAction) {
            return (
              <div key={link.href} className="flex-shrink-0 relative -top-2 px-2">
                <GuardedLink href={link.href} className="block group rounded-full">
                  <div className="w-11 h-11 bg-neutral-950 text-white rounded-full flex items-center justify-center group-active:scale-95 transition-transform duration-150 border border-neutral-800 shadow-sm">
                    <Plus size={22} strokeWidth={1.8} />
                  </div>
                </GuardedLink>
              </div>
            )
          }

          return (
            <GuardedLink
              key={link.href}
              href={link.href}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 transition-colors duration-150 active:scale-95 ${isActive ? 'text-neutral-900' : 'text-neutral-400'}`}
            >
              <div className="relative w-12 h-7 flex items-center justify-center z-10">
                {isActive && (
                  <motion.div
                    layoutId="mobile-nav-indicator"
                    className="absolute inset-0 bg-[#f0f0f0] rounded-full -z-10 pt-2"
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
              <span className="relative flex items-center justify-center">
                  <link.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                  <NavCountBadge
                    count={navBadges[link.href]}
                    ringClass={isActive ? 'ring-[#f0f0f0]' : 'ring-white'}
                  />
                </span>

                {/* MICRO-INDICADOR ESTÁTICO EN LA BARRA INFERIOR MÓVIL (Solo si no tiene contador) */}
                {!(navBadges[link.href] > 0) && link.hasPulse && !seenPulses[link.href] && pathname !== link.href && (
                  <span className="absolute top-0.5 right-2 w-2 h-2 bg-rose-500 rounded-full shadow-[0_0_6px_rgba(244,63,94,0.6)] pointer-events-none" />
                )}
              </div>
              <span className="text-[9px] font-bold tracking-wide">
                {link.name}
              </span>
            </GuardedLink>
          )
        })}
      </div>
    </div>
  )
}

interface NavProps { store: any }
export default function AdminNavigation({ store }: NavProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = getSupabase()

  // 🚀 MOTOR POLIMÓRFICO DE INSTALACIÓN PWA
  const { canInstall, environment, isGuideOpen, setIsGuideOpen, triggerInstall } = usePwaInstall();

  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [storeConfigLocal, setStoreConfigLocal] = useState(store?.payment_config || {});

  // 🚀 PERSISTENCIA DE PULSOS VISITADOS (Desaparecen al entrar)
  const [seenPulses, setSeenPulses] = useState<Record<string, boolean>>({});

// 🚀 CONTADORES OPERATIVOS O(1) EN PARALELO (Pedidos, Reseñas, Stock Crítico, Comisiones)
  const [navBadges, setNavBadges] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!store?.id) return;
    let cancelled = false;

    const shouldCheckInventory = store?.plan_type !== 'digital';
    const shouldCheckCommissions = store?.affiliate_config?.active === true;

    const inventoryQuery = shouldCheckInventory
      ? (store?.user_id
          ? supabase
              .from('products')
              .select('id', { count: 'exact', head: true })
              .or(`store_id.eq.${store.id},user_id.eq.${store.user_id}`)
              .eq('status', 'active')
              .lte('stock', 3)
          : supabase
              .from('products')
              .select('id', { count: 'exact', head: true })
              .eq('store_id', store.id)
              .eq('status', 'active')
              .lte('stock', 3))
      : Promise.resolve({ count: 0 });

    const commissionsQuery = shouldCheckCommissions
      ? supabase
          .from('commissions')
          .select('id', { count: 'exact', head: true })
          .eq('store_id', store.id)
          .eq('status', 'pending')
      : Promise.resolve({ count: 0 });

    Promise.all([
      supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', store.id)
        .eq('status', 'pending'),
      supabase
        .from('product_reviews')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', store.id)
        .eq('status', 'pending'),
      inventoryQuery,
      commissionsQuery
    ])
      .then(([ordersRes, reviewsRes, inventoryRes, commissionsRes]) => {
        if (cancelled) return;
        setNavBadges({
          '/admin/orders': Number(ordersRes?.count || 0),
          '/admin/reviews': Number(reviewsRes?.count || 0),
          '/admin/inventory': Number(inventoryRes?.count || 0),
          '/admin/commissions': Number(commissionsRes?.count || 0)
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [store?.id, store?.user_id, store?.plan_type, store?.affiliate_config?.active, pathname, supabase]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('preziso_seen_nav_pulses') || '{}');
      setSeenPulses(stored);
    } catch { }
  }, []);

  useEffect(() => {
    if (!pathname) return;
    const matchingLink = NAV_LINKS.find(l => l.href === pathname);
    if (matchingLink?.hasPulse) {
      try {
        const stored = JSON.parse(localStorage.getItem('preziso_seen_nav_pulses') || '{}');
        if (!stored[pathname]) {
          stored[pathname] = true;
          localStorage.setItem('preziso_seen_nav_pulses', JSON.stringify(stored));
          setSeenPulses(prev => ({ ...prev, [pathname]: true }));
        }
      } catch { }
    }
  }, [pathname]);

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.refresh()
    router.push('/login')
  }

  const isVueltoActive = storeConfigLocal?.store_credit_active === true;

  return (
    <>
     <DesktopSidebar
        pathname={pathname}
        store={store}
        onLogout={handleLogout}
        isVueltoActive={isVueltoActive}
        onOpenPromo={() => setPromoModalOpen(true)}
        seenPulses={seenPulses}
        canInstall={canInstall}
        triggerInstall={triggerInstall}
        navBadges={navBadges}
      />
      <MobileSidebar
        pathname={pathname}
        store={store}
        onLogout={handleLogout}
        isVueltoActive={isVueltoActive}
        onOpenPromo={() => setPromoModalOpen(true)}
        seenPulses={seenPulses}
        canInstall={canInstall}
        triggerInstall={triggerInstall}
        navBadges={navBadges}
      />
      <MobileBottomBar 
        pathname={pathname} 
        store={store} 
        seenPulses={seenPulses}
        navBadges={navBadges}
      />

      {/* 🚀 MODAL POLIMÓRFICO DE INSTALACIÓN PWA */}
      <PwaInstallGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        environment={environment}
      />

      {store && (
        <VueltoPromoModal
          isOpen={promoModalOpen}
          onClose={() => setPromoModalOpen(false)}
          storeId={store.id}
          onSuccess={() => {
            const updatedConfig = { ...storeConfigLocal, store_credit_active: true };
            setStoreConfigLocal(updatedConfig);
            router.refresh();
          }}
        />
      )}
    </>
  )
}
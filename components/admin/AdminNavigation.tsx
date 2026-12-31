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
  FileCheck2,
  Boxes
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
  { name: 'Mayorista', href: '/admin/wholesale', icon: Boxes, hasPulse: true, hideOnBottomBar: true, category: 'Catálogo', allowedPlans: ['retail', 'pro'], allowedStoreTypes: ['retail'] },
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

// 💎 FOCO DE LUZ ARQUITECTÓNICO EN GRIS (Haz radial platino + difusor + filamento derecho)
// 💎 FOCO DE LUZ ARQUITECTÓNICO EN GRIS (Filamento sutil con resplandor discreto, oculto en reposo si se indica)
const ActiveSpotlightGlow = ({
  layoutId,
  hideFilamentAtRest = false,
}: {
  layoutId?: string;
  hideFilamentAtRest?: boolean;
}) => {
  const filamentVisibility = hideFilamentAtRest
    ? 'opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
    : 'opacity-100';

  const innerBeam = (
    <>
      {/* Degradado radial gris platino: siempre visible (reposo y hover) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 92% 145% at 100% 50%, rgba(212, 212, 216, 0.72) 0%, rgba(236, 236, 239, 0.50) 44%, rgba(244, 244, 245, 0.16) 78%, rgba(255, 255, 255, 0) 100%)',
        }}
      />
      {/* Resplandor ambiental muy discreto alrededor del emisor */}
      <div
        className={`absolute right-0 top-1/2 -translate-y-1/2 h-[68%] w-[10px] bg-neutral-300/45 blur-[4px] pointer-events-none ${filamentVisibility}`}
      />
      {/* Filamento emisor en gris sutil con halo suave */}
      <div
        className={`absolute right-0 top-1/2 -translate-y-1/2 h-[52%] w-[2px] bg-neutral-400/80 rounded-l-full shadow-[0_0_8px_1px_rgba(161,161,170,0.5)] pointer-events-none ${filamentVisibility}`}
      />
    </>
  );

  if (layoutId) {
    return (
      <motion.div
        layoutId={layoutId}
        className="absolute inset-0 rounded-xl -z-10 overflow-hidden bg-neutral-100/40"
        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
      >
        {innerBeam}
      </motion.div>
    );
  }

  return (
    <div className="absolute inset-0 rounded-xl z-0 overflow-hidden bg-neutral-100/40 pointer-events-none">
      {innerBeam}
    </div>
  );
};

// 💎 BADGE SUPERPUESTO COMPACTO (Íconos colapsados y barra móvil)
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
      className={`absolute -top-1.5 ${isMultiDigit ? 'left-[10px]' : 'left-[9px]'
        } z-20 min-w-[14px] h-[14px] ${isMultiDigit ? 'px-[3.5px]' : 'px-0'
        } rounded-full bg-neutral-950 text-white text-[8px] font-mono font-semibold leading-none flex items-center justify-center tabular-nums tracking-tight ring-[1.5px] ${ringClass} pointer-events-none select-none ${className}`}
    >
      {label}
    </span>
  );
};

// 💎 PÍLDORA TABULAR SOBRIA PARA FILAS EXPANDIDAS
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
      className={`min-w-[20px] h-[19px] px-1.5 rounded-full text-[10px] font-mono font-medium leading-none inline-flex items-center justify-center tabular-nums shrink-0 select-none transition-colors duration-200 ${isActive
          ? 'bg-neutral-950 text-white'
          : 'bg-neutral-100 text-neutral-600'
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

  const currentPlan = (store?.plan_type || 'retail') as PlanType;
  const currentStoreType = store?.store_type || 'retail';
  const allowedLinks = NAV_LINKS.filter(link => {
    const matchesPlan = link.allowedPlans.includes(currentPlan);
    const matchesStoreType = !link.allowedStoreTypes || link.allowedStoreTypes.includes(currentStoreType);
    return matchesPlan && matchesStoreType;
  });

  return (
    <aside
      className="hidden lg:flex flex-col h-screen fixed left-0 top-0 bg-white z-50 border-r border-neutral-200/70
                 transition-[width,box-shadow] duration-[340ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[width]
                 w-[72px] hover:w-[248px] group/sidebar overflow-hidden hover:shadow-[8px_0_32px_rgba(0,0,0,0.03)]"
    >
    {/* CABECERA LOGO (Altura exacta 64px y mismo borde que AdminHeader — cero escalón) */}
      <div className="h-[64px] flex items-center px-3.5 flex-shrink-0 border-b border-neutral-200/70">
        <Link
          href="/admin"
          className="relative flex items-center w-full h-9 active:scale-[0.97] transition-transform"
          aria-label="Inicio Preziso"
        >
          {/* Estado colapsado (72px): Isotipo fijo y centrado (14+6+16 = 36px, 0 drift en GPU) */}
          <Image
            src={getOptimizedUrl("/favicon-light.png")}
            alt="Preziso"
            width={32}
            height={32}
            className="absolute left-[6px] h-8 w-8 object-contain transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-0 group-hover/sidebar:scale-90 pointer-events-none"
            priority
          />

          {/* Estado expandido (248px): Wordmark completo aprovechando el ancho con cross-fade */}
          <Image
            src={getOptimizedUrl("/pezisologo.png")}
            alt="Preziso"
            width={168}
            height={48}
            className="absolute left-1 h-12 w-auto max-w-[172px] object-contain object-left opacity-0 -translate-x-1.5 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0 pointer-events-none"
            priority
          />
        </Link>
      </div>

      {/* NAVEGACIÓN PRINCIPAL */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden pt-3 pb-11 px-2.5 sidebar-scroll-nav">
        {['General', 'Ventas', 'Catálogo', 'Academia', 'Negocio'].map((category, idx) => {
          const linksInCategory = allowedLinks.filter(link => link.category === category);
          if (linksInCategory.length === 0) return null;

          return (
            <div key={category} className={`relative ${idx !== 0 ? 'pt-5' : 'pt-1'}`}>
              {/* Separador capilar cuando el sidebar está colapsado */}
              {idx !== 0 && (
                <div className="absolute left-1/2 -translate-x-1/2 top-2.5 w-4 h-px bg-neutral-200/80 transition-opacity duration-200 group-hover/sidebar:opacity-0" />
              )}

              {/* Etiqueta Editorial de Categoría */}
              <h3 className="px-3 text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 mb-1.5 opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0 whitespace-nowrap select-none">
                {category}
              </h3>

              <div className="space-y-0.5">
                {linksInCategory.map((link) => {
                  if (link.isAction) return null;
                  const isActive = pathname === link.href;
                  const badgeCount = navBadges[link.href] || 0;
                  const showIndicator = badgeCount === 0 && link.hasPulse && !seenPulses[link.href] && pathname !== link.href;
                  const isCollectionLink = link.href === '/admin/collections';
                  const isRestaurant = store?.store_type === 'restaurant';
                  const displayName = isCollectionLink
                    ? (isRestaurant ? 'Combos & Menús' : 'Colecciones')
                    : link.name;
                  const LinkIcon = isCollectionLink && isRestaurant ? UtensilsCrossed : link.icon;

                  return (
                    <GuardedLink
                      key={link.href}
                      href={link.href}
                      className={`relative flex items-center h-10 px-1.5 rounded-xl transition-colors duration-200 ${
                        isActive
                          ? 'text-neutral-950 font-medium'
                          : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100/55 font-normal'
                      }`}
                    >
                      {/* FOCO DE LUZ ARQUITECTÓNICO EN GRIS */}
                      {isActive && <ActiveSpotlightGlow layoutId="desktop-nav-indicator" hideFilamentAtRest />}

                      <div className="relative flex items-center justify-center w-9 h-8 flex-shrink-0 z-10">
                        <span className="relative inline-flex items-center justify-center">
                          <LinkIcon size={17} strokeWidth={isActive ? 2 : 1.65} />
                          <NavCountBadge
                            count={badgeCount}
                            ringClass="ring-white"
                            className="transition-opacity duration-200 group-hover/sidebar:opacity-0"
                          />
                        </span>
                        {showIndicator && (
                          <span className="absolute top-1 right-1.5 w-1.5 h-1.5 bg-rose-500 rounded-full pointer-events-none group-hover/sidebar:opacity-0 transition-opacity duration-200" />
                        )}
                      </div>

                      <span className="ml-2 text-[13px] tracking-[-0.01em] whitespace-nowrap opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0 z-10">
                        {displayName}
                      </span>

                      {badgeCount > 0 ? (
                        <div className="ml-auto pr-2.5 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center z-10">
                          <NavRowBadge count={badgeCount} isActive={isActive} />
                        </div>
                      ) : link.comingSoonBadge && !store?.digital_invoicing_active ? (
                        <div className="ml-auto pr-2.5 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center z-10">
                          <span className="bg-neutral-100 text-neutral-500 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-md">
                            Pronto
                          </span>
                        </div>
                      ) : showIndicator ? (
                        <div className="ml-auto pr-3 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 flex-shrink-0 flex items-center z-10">
                          <span className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
                        </div>
                      ) : null}
                    </GuardedLink>
                  );
                })}

                {/* Acción Rápida: Nuevo Producto */}
                {category === 'Catálogo' && (
                  <div className="pt-1.5">
                    <GuardedLink
                      href="/admin/product/new"
                      className="relative flex items-center h-9 px-1.5 rounded-xl text-neutral-500 hover:text-neutral-950 border border-dashed border-neutral-200/90 hover:border-neutral-950 hover:bg-neutral-50/70 transition-all duration-200"
                    >
                      <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
                        <Plus size={16} strokeWidth={1.75} />
                      </div>
                      <span className="ml-2 text-xs font-medium tracking-[-0.01em] whitespace-nowrap opacity-0 -translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/sidebar:opacity-100 group-hover/sidebar:translate-x-0">
                        Nuevo producto
                      </span>
                    </GuardedLink>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </nav>

     {/* PIE DE UTILIDADES (Tono arquitectónico #F4F4F6 + desvanecido superior sobre <nav>) */}
      <div className="relative z-20 mt-auto pt-3 pb-4 px-2.5 border-t border-neutral-200/60 space-y-1 flex-shrink-0 bg-[#F4F4F6]">
        {/* Gradiente de desvanecido: las pestañas pasan suavemente por debajo */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-11 h-11 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.78) 54%, rgba(244, 244, 246, 0.96) 100%)',
          }}
        />
       {!isVueltoActive && (
          <button
            type="button"
            onClick={onOpenPromo}
          className="group/vuelto w-full h-9 px-1.5 flex items-center rounded-xl bg-neutral-200/55 hover:bg-neutral-200/85 border border-neutral-300/45 text-neutral-600 hover:text-neutral-950 transition-colors text-left mb-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 text-neutral-500 group-hover/vuelto:text-neutral-950 transition-colors">
              <Gift size={15} strokeWidth={1.65} />
            </div>
            <span className="ml-2 text-xs font-medium tracking-[-0.01em] whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              Vuelto inteligente
            </span>
          </button>
        )}

        {canInstall && (
          <button
            type="button"
            onClick={triggerInstall}
            className="w-full h-9 px-1.5 flex items-center rounded-xl hover:bg-neutral-200/50 transition-colors text-neutral-500 hover:text-neutral-950 text-left cursor-pointer"
            title="Instalar Preziso como aplicación"
          >
            <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
              <Download size={16} strokeWidth={1.65} />
            </div>
            <span className="ml-2 text-xs font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              Instalar app
            </span>
          </button>
        )}

        {store && (
          <div className="flex items-center h-9 rounded-xl bg-white border border-neutral-200/70 hover:border-neutral-300 transition-colors overflow-hidden">
            <Link
              href={`/${store.slug}`}
              target="_blank"
              className="flex items-center flex-1 h-full px-1.5 text-neutral-600 hover:text-neutral-950 transition-colors"
            >
              <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 text-neutral-500">
                <Store size={16} strokeWidth={1.65} />
              </div>
              <span className="ml-2 text-xs font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
                Ver tienda
              </span>
            </Link>

            <div className="flex items-center pr-1 opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
              <div className="w-px h-4 bg-neutral-200/80 mr-1" />
              <button
                type="button"
                onClick={copyLink}
                title={copied ? 'Enlace copiado' : 'Copiar enlace de tienda'}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#FAFAFB] hover:bg-neutral-100 border border-neutral-200/80 hover:border-neutral-300 text-neutral-500 hover:text-neutral-950 transition-all active:scale-95 shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
              >
                {copied ? (
                  <Check size={13} strokeWidth={2.2} className="text-neutral-950" />
                ) : (
                  <Copy size={13} strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        )}

        <a
          href={`https://wa.me/584248157859?text=Hola%20equipo%20Preziso`}
          target="_blank"
          rel="noopener noreferrer"
          className="h-9 px-1.5 flex items-center rounded-xl hover:bg-neutral-200/50 transition-colors text-neutral-500 hover:text-neutral-950"
        >
          <div className="flex items-center justify-center w-9 h-7 flex-shrink-0">
            <Headset size={16} strokeWidth={1.65} />
          </div>
          <span className="ml-2 text-xs font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300">
            Soporte técnico
          </span>
        </a>

        <GuardedLink
          href="/admin/settings"
          className={`relative h-9 px-1.5 flex items-center rounded-xl transition-colors w-full text-left ${
            pathname === '/admin/settings'
              ? 'text-neutral-950 font-medium'
              : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
          }`}
        >
        {pathname === '/admin/settings' && <ActiveSpotlightGlow layoutId="desktop-nav-indicator" hideFilamentAtRest />}
          <div className="flex items-center justify-center w-9 h-7 flex-shrink-0 z-10">
            <Settings size={16} strokeWidth={pathname === '/admin/settings' ? 2 : 1.65} />
          </div>
          <span className="ml-2 text-xs tracking-[-0.01em] whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300 z-10">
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
      transition: { type: 'tween', ease: [0.16, 1, 0.3, 1], duration: 0.36 }
    },
    exit: {
      x: '100%',
      transition: { type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.26 }
    }
  }

  const backdropVariants: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.24, ease: 'easeOut' } },
    exit: { opacity: 0, transition: { duration: 0.2, ease: 'easeIn' } }
  }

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
          {/* Backdrop suave */}
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-0 bg-neutral-950/30 backdrop-blur-xs will-change-[opacity]"
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          />

          {/* Panel Lateral Editorial */}
          <motion.div
            variants={sidebarVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-[86vw] max-w-[340px] h-full bg-[#FAFAFB] rounded-l-3xl shadow-[-16px_0_48px_rgba(0,0,0,0.08)] flex flex-col will-change-transform border-l border-neutral-200/80 overflow-hidden"
          >
            {/* Cabecera Limpia */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-neutral-200/70 bg-white shrink-0">
              <Link href="/" className="flex items-center active:scale-95 transition-transform">
                <Image
                  src={getOptimizedUrl("/pezisologo.png")}
                  alt="Preziso Logo"
                  width={160}
                  height={64}
                  className="h-10 w-auto object-contain"
                  priority
                />
              </Link>

              <div className="flex items-center gap-2 shrink-0">
                {canInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      triggerInstall?.();
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-white border border-neutral-200/90 hover:border-neutral-950 text-neutral-700 hover:text-neutral-950 active:scale-95 transition-all cursor-pointer"
                    title="Instalar aplicación"
                    aria-label="Instalar aplicación"
                  >
                    <Download size={15} strokeWidth={1.75} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-white border border-neutral-200/90 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 active:scale-95 transition-all cursor-pointer"
                  aria-label="Cerrar menú"
                >
                  <X size={15} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Navegación Agrupada con Foco Gris */}
            <nav className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 space-y-6 mobile-sidebar-scroll">
              {CATEGORIES.map((category) => {
                const linksInCategory = allowedLinks.filter(link => link.category === category && !link.isAction);
                if (linksInCategory.length === 0) return null;

                return (
                  <div key={category} className="flex flex-col">
                    <h3 className="px-3 text-[10px] font-mono font-medium uppercase tracking-widest text-neutral-400 mb-2 select-none">
                      {category}
                    </h3>

                    <div className="space-y-0.5">
                      {linksInCategory.map((link) => {
                        const isActive = pathname === link.href;
                        const badgeCount = navBadges[link.href] || 0;
                        const isCollectionLink = link.href === '/admin/collections';
                        const isRestaurant = store?.store_type === 'restaurant';
                        const displayName = isCollectionLink
                          ? (isRestaurant ? 'Combos & Menús' : 'Colecciones')
                          : link.name;
                        const LinkIcon = isCollectionLink && isRestaurant ? UtensilsCrossed : link.icon;

                        return (
                          <GuardedLink
                            key={link.href}
                            href={link.href}
                            className={`relative overflow-hidden flex items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-[13px] tracking-[-0.01em] transition-colors duration-150 ${
                              isActive
                                ? 'text-neutral-950 font-medium'
                                : 'text-neutral-600 hover:text-neutral-950 hover:bg-white/80 font-normal'
                            }`}
                          >
                            {isActive && <ActiveSpotlightGlow />}

                            <div className="relative z-10 flex items-center gap-3 w-full">
                              <LinkIcon
                                size={17}
                                strokeWidth={isActive ? 2 : 1.65}
                                className={isActive ? 'text-neutral-950 shrink-0' : 'text-neutral-400 shrink-0'}
                              />
                              <span className="truncate">{displayName}</span>

                              {badgeCount > 0 ? (
                                <NavRowBadge count={badgeCount} isActive={isActive} className="ml-auto" />
                              ) : link.hasPulse && !seenPulses[link.href] && pathname !== link.href ? (
                                <span className="ml-auto w-1.5 h-1.5 bg-rose-500 rounded-full shrink-0" />
                              ) : null}

                              {link.comingSoonBadge && !store?.digital_invoicing_active && (
                                <span className="ml-auto bg-neutral-100 text-neutral-500 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-md shrink-0">
                                  Pronto
                                </span>
                              )}
                            </div>
                          </GuardedLink>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Acciones Especiales */}
              <div className="pt-2 space-y-2.5">
                {!isVueltoActive && (
                  <button
                    type="button"
                    onClick={onOpenPromo}
                    className="w-full h-10 px-4 rounded-full text-xs font-medium text-white bg-neutral-950 hover:bg-neutral-800 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Gift size={14} strokeWidth={1.75} />
                    <span>Activar vuelto inteligente</span>
                  </button>
                )}

                {store?.plan_type !== 'digital' && (
                  <GuardedLink
                    href="/admin/product/new"
                    className="flex items-center justify-center gap-2 h-10 px-4 rounded-full text-xs font-medium text-neutral-700 hover:text-neutral-950 bg-white border border-dashed border-neutral-300 hover:border-neutral-950 transition-colors"
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>Nuevo producto</span>
                  </GuardedLink>
                )}
              </div>
            </nav>

            {/* Footer Fijo Limpio */}
            <div className="px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-neutral-200/70 space-y-1.5 bg-white shrink-0">
              {store && (
                <div className="flex items-center justify-between p-1 rounded-full bg-[#FAFAFB] border border-neutral-200/80 mb-2">
                  <Link
                    href={`/${store.slug}`}
                    target="_blank"
                    className="flex-1 flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:bg-white transition-colors"
                  >
                    <Store size={14} strokeWidth={1.75} className="text-neutral-500" />
                    <span>Ver mi tienda</span>
                  </Link>
                  <button
                    type="button"
                    onClick={copyLink}
                    aria-label="Copiar enlace de tienda"
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-neutral-200/70 text-neutral-500 hover:text-neutral-950 transition-all active:scale-95 cursor-pointer shrink-0"
                  >
                    {copied ? <Check size={13} strokeWidth={2} className="text-neutral-950" /> : <Copy size={13} strokeWidth={1.75} />}
                  </button>
                </div>
              )}

              <a
                href={`https://wa.me/584248157859?text=Hola%20equipo%20Preziso`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3.5 h-10 rounded-xl text-xs font-normal text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100/60 transition-colors w-full text-left"
              >
                <Headset size={16} strokeWidth={1.65} className="text-neutral-400" />
                <span>Soporte técnico</span>
              </a>

              <GuardedLink
                href="/admin/settings"
                className={`relative overflow-hidden flex items-center gap-3 px-3.5 h-10 rounded-xl text-xs transition-colors w-full text-left ${
                  pathname === '/admin/settings'
                    ? 'text-neutral-950 font-medium'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100/60 font-normal'
                }`}
              >
                {pathname === '/admin/settings' && <ActiveSpotlightGlow />}
                <div className="relative z-10 flex items-center gap-3">
                  <Settings
                    size={16}
                    strokeWidth={pathname === '/admin/settings' ? 2 : 1.65}
                    className={pathname === '/admin/settings' ? 'text-neutral-950' : 'text-neutral-400'}
                  />
                  <span>Ajustes</span>
                </div>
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
  const [isModalActive, setIsModalActive] = useState(false);
  const lastScrollY = useRef(0);

  const searchParams = useSearchParams()
  const isTourActive = !!searchParams.get('mission')

  useEffect(() => {
    const checkForActiveModals = () => {
      if (typeof document === 'undefined') return;

      const isScrollLocked =
        document.body.style.overflow === 'hidden' ||
        document.body.classList.contains('overflow-hidden') ||
        document.body.style.getPropertyValue('overflow') === 'hidden';

      const hasFloatingModals = !!document.querySelector(
        '[class*="z-[60]"], [class*="z-[70]"], [class*="z-[80]"], [class*="z-60"], [class*="z-70"], [class*="z-80"]'
      );

      setIsModalActive(isScrollLocked || hasFloatingModals);
    };

    checkForActiveModals();

    const observer = new MutationObserver((mutations) => {
      let shouldCheck = false;
      for (const mutation of mutations) {
        if (
          mutation.type === 'childList' ||
          mutation.attributeName === 'style' ||
          mutation.attributeName === 'class'
        ) {
          shouldCheck = true;
          break;
        }
      }
      if (shouldCheck) checkForActiveModals();
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, []);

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

  const isCustomizerRoute = pathname === '/admin/customization';
  const isCollectionsRoute = pathname === '/admin/collections';
  const isPosRoute = pathname === '/admin/pos';
  const shouldRenderBar = isVisible && !isTourActive && !isModalActive && !isCustomizerRoute && !isCollectionsRoute && !isPosRoute;

  return (
    <div
      className={`lg:hidden fixed bottom-0 left-0 right-0 bg-white/92 backdrop-blur-xl border-t border-neutral-200/70 pb-[env(safe-area-inset-bottom)] transform-gpu transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform z-30 ${
        shouldRenderBar ? 'translate-y-0 opacity-100' : 'translate-y-[120%] opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex items-stretch justify-between max-w-md mx-auto min-h-[58px] px-1">
        {bottomBarLinks.map((link: any) => {
          const isActive = pathname === link.href;

          if (link.isAction) {
            return (
              <div key={link.href} className="flex-shrink-0 flex items-center justify-center px-2">
                <GuardedLink href={link.href} className="block group rounded-full" aria-label={link.name}>
                  <div className="w-10 h-10 bg-neutral-950 hover:bg-neutral-800 text-white rounded-full flex items-center justify-center group-active:scale-90 transition-transform duration-150 shadow-[0_4px_14px_rgba(0,0,0,0.14)]">
                    <Plus size={19} strokeWidth={2} />
                  </div>
                </GuardedLink>
              </div>
            )
          }

          return (
            <GuardedLink
              key={link.href}
              href={link.href}
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-2 overflow-hidden transition-colors duration-200 active:scale-[0.96] ${
                isActive ? 'text-neutral-950' : 'text-neutral-400 hover:text-neutral-700'
              }`}
            >
              {/* Foco Cenital Gris iluminando suavemente desde el borde superior */}
              {isActive && (
                <motion.div
                  layoutId="mobile-nav-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 pointer-events-none"
                >
                  {/* Cono de luz descendente en gris platino */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(ellipse 85% 95% at 50% 0%, rgba(212, 212, 216, 0.56) 0%, rgba(244, 244, 245, 0.22) 56%, rgba(255, 255, 255, 0) 100%)',
                    }}
                  />
                  {/* Filamento emisor superior en gris sutil con resplandor muy discreto */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-b-full bg-neutral-400/85 shadow-[0_1px_8px_1px_rgba(161,161,170,0.45)]" />
                </motion.div>
              )}

              <div className="relative flex items-center justify-center z-10">
                <span className="relative flex items-center justify-center">
                  <link.icon size={19} strokeWidth={isActive ? 2 : 1.65} />
                  <NavCountBadge count={navBadges[link.href]} ringClass="ring-white" />
                </span>

                {!(navBadges[link.href] > 0) && link.hasPulse && !seenPulses[link.href] && pathname !== link.href && (
                  <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 bg-rose-500 rounded-full pointer-events-none" />
                )}
              </div>

              <span
                className={`relative z-10 text-[10px] leading-none tracking-[-0.01em] truncate max-w-[68px] ${
                  isActive ? 'font-medium text-neutral-950' : 'font-normal text-neutral-400'
                }`}
              >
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
      .catch(() => { });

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
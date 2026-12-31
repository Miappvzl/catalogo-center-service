'use client'

import React, { useState, useMemo, useEffect, useRef, useCallback, memo } from 'react'
import { Search, SearchX, ShoppingBag, X, Plus, ImageIcon, ShoppingCart, LayoutGrid, ShieldCheck, Zap, Circle, ArrowUpRight, Tag, FileText, ArrowRight, Receipt, ChevronRight, ChevronLeft, UserCircle, Sparkles, Clock, Gift, MapPin, CreditCard, Truck, MessageCircle, Store } from 'lucide-react'
import { Icon } from '@iconify/react'
import { MrwIcon } from '@/components/ui/icons/MrwIcon'
import { ZoomIcon } from '@/components/ui/icons/ZoomIcon'
import { TealcaIcon } from '@/components/ui/icons/TealcaIcon'
import { useCart } from '@/app/store/useCart'
import { normalizeThemeConfig, generateCssVariables } from '@/utils/themeAdapter'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { isValidUUID } from '@/utils/validations'
import NumberTicker from './NumberTicker'
import ProductCard from './ProductCard'
import { getOptimizedUrl } from '@/utils/cdn'
import { MOCK_DATA } from '@/lib/mock-data'
import { TEMPLATES_REGISTRY } from '@/lib/templates-registry'
import Image from 'next/image'
import { AnimatePresence, motion, useAnimation } from 'framer-motion'
import { getSupabase } from '@/lib/supabase-client'
import { feedback } from '@/app/store/useFeedBackStore'

// 🚀 ELITE: Carga Diferida (Lazy Loading). Los modales pesados no consumen RAM hasta ser abiertos
const ProductModal = dynamic(() => import('./ProductModal'), { ssr: false })
const FloatingCheckout = dynamic(() => import('./FloatingCheckout'), { ssr: false })
const ProductFoodModal = dynamic(() => import('./ui/ProductFoodModal'), { ssr: false })
const CustomerAuth = dynamic(() => import('@/components/passport/CustomerAuth'), { ssr: false })
import { getTenantHref } from '@/utils/navigation' // 🚀 IMPORTACIÓN INTEGRADA
import BCVLogo from '@/components/icons/BCVLogo' // 🚀 Importación del logo modular
import { useSearchParams, useRouter, usePathname } from 'next/navigation'
import StoreHeader, { smartSearchProducts } from './StoreHeader'
import PromotionBanner from './PromotionBanner'
import CollectionCard from './CollectionCard'
import PromotionShowroom from './PromotionShowroom'
import CatalogToolbar from './CatalogToolBar'
import WholesalePortalBar from './WholesalePortalBar'
import { calculateCartEngine } from '@/utils/cartLogic'
import {
  normalizeWholesaleConfig,
  isWholesalePortalAvailable,
  isProductVisibleInCatalog,
  resolveProductWholesalePricing,
  type CatalogMode,
} from '@/utils/wholesale'




const CategoryPill = ({ label, active, onClick }: { label: string, active: boolean, onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`px-5 py-2 md:px-6 md:py-2 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] text-[11px] md:text-xs font-bold tracking-wide transition-all duration-300 border active:scale-95 whitespace-nowrap ${active
      ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]'
      : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)]/40 hover:bg-[var(--store-surface)] hover:shadow-[0_4px_20px_rgba(0,0,0,0.02)]'
      }`}
  >
    {label}
  </button>
)

// 🚀 MICRO-COMPONENTE OPTIMIZADO: Reloj Polimórfico
const PromoCountdown = ({ expiresAt, color, variant = 'standard' }: { expiresAt: string, color: string, variant?: 'standard' | 'industrial' | 'editorial' }) => {
  const [timeLeft, setTimeLeft] = useState('')

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date().getTime()
      const target = new Date(expiresAt).getTime()
      const distance = target - now

      if (distance < 0) {
        setTimeLeft('Expirado')
        clearInterval(interval)
        return
      }

      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60))
      const seconds = Math.floor((distance % (1000 * 60)) / 1000)
      setTimeLeft(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`)
    }, 1000)
    return () => clearInterval(interval)
  }, [expiresAt])

  if (!timeLeft) return null;

  if (variant === 'industrial') {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 border-2 bg-black/10" style={{ borderColor: `${color}40`, color: color }}>
        <div className="w-2 h-2 shrink-0 animate-pulse" style={{ backgroundColor: timeLeft !== 'Expirado' ? color : 'transparent' }}></div>
        <span className="text-[11px] font-mono font-black tabular-nums tracking-widest leading-none mt-px">
          {timeLeft}
        </span>
      </div>
    )
  }

  if (variant === 'editorial') {
    return (
      <div className="inline-flex items-center gap-2 opacity-80" style={{ color: color }}>
        <Clock size={12} strokeWidth={1.5} />
        <span className="text-[9px] md:text-[10px] font-medium uppercase tracking-[0.15em] leading-none mt-px">
          {timeLeft !== 'Expirado' ? `Acceso expira en ${timeLeft}` : 'Acceso Expirado'}
        </span>
      </div>
    )
  }

  return (
    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border shadow-sm backdrop-blur-md transition-all ml-1 md:ml-3" style={{ borderColor: `${color}30`, backgroundColor: `${color}10`, color: color }}>
      <div className="relative flex h-1.5 w-1.5 shrink-0">
        {timeLeft !== 'Expirado' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: color }}></span>}
        <span className="relative inline-flex rounded-full h-1.5 w-1.5" style={{ backgroundColor: color }}></span>
      </div>
      <span className="text-[10px] md:text-[11px] font-bold tabular-nums tracking-widest leading-none mt-[1px]">
        {timeLeft}
      </span>
    </div>
  )
}

// 🚀 MICRO-COMPONENTE AISLADO: HUD Central (120 FPS GPU Transform + Opacity, Zero Animated Filter Blur)
const CartHUDIndicator = memo(() => {
  const [hudData, setHudData] = useState({ visible: false, quantity: 0 });
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleHUD = (e: any) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setHudData({ visible: true, quantity: e.detail.quantity });
      timeoutRef.current = setTimeout(() => setHudData({ visible: false, quantity: 0 }), 1400);
    };
    document.addEventListener('showCartHUD', handleHUD);
    return () => document.removeEventListener('showCartHUD', handleHUD);
  }, []);

  return (
    <AnimatePresence>
      {hudData.visible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.84 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ type: "spring", damping: 24, stiffness: 340 }}
          onClick={() => {
            document.dispatchEvent(new CustomEvent('toggleCartDrawer'));
            setHudData({ visible: false, quantity: 0 });
          }}
          className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999999] pointer-events-auto cursor-pointer hover:scale-105 active:scale-95 flex flex-col items-center justify-center w-36 h-36 bg-[var(--store-primary)]/95 backdrop-blur-md rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] shadow-[0_24px_48px_rgba(0,0,0,0.35)] border border-white/20 transform-gpu"
        >
          <svg className="w-14 h-14 text-[var(--store-primary-text)] mb-2 drop-shadow-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <motion.path initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }} d="M20 6L9 17l-5-5" />
          </svg>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: "spring", damping: 18 }} className="bg-white/20 px-3 py-1 rounded-full border border-white/10">
            <span className="text-[var(--store-primary-text)] font-black text-xs tracking-widest tabular-nums">+{hudData.quantity} UND</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
CartHUDIndicator.displayName = 'CartHUDIndicator';

// 🚀 MICRO-COMPONENTE AISLADO: Reloj de Campaña Flash (Evita re-renderizar toda la tienda cada 1s)
const FlashCampaignBanner = memo(({ isBoutiqueMode, expQuery }: { isBoutiqueMode: boolean; expQuery: string | null }) => {
  const [timeLeft, setTimeLeft] = useState<string | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!expQuery) return;
    const targetTime = parseInt(expQuery, 10);

    const updateTimer = () => {
      const distance = targetTime - Date.now();
      if (distance <= 0) {
        setIsExpired(true);
        setTimeLeft('00:00:00');
        return;
      }
      const h = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((distance % (1000 * 60)) / 1000);
      setTimeLeft(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expQuery]);

  return (
    <AnimatePresence>
      {isBoutiqueMode && expQuery && !isExpired && timeLeft && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="bg-neutral-950 text-white px-4 py-2.5 flex items-center justify-center gap-3 overflow-hidden"
        >
          <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">Venta Flash expira en:</span>
          <span className="font-mono font-black text-sm tracking-widest text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20">
            {timeLeft}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
FlashCampaignBanner.displayName = 'FlashCampaignBanner';


// 💎 PASILLO EDITORIAL DE CATEGORÍA EN CARRUSEL (Enfoque A, Golden Peek, Hairline 1.5px GPU y Portal Visual)
const CategoryProductAisle = memo(({
  categoryName,
  items,
  totalCount,
  coverUrl,
  portalPreviewImages,
  showAnchorCard,
  onExploreCategory,
  onOpenProduct,
  getProductPricing,
  favoriteIds,
  showTaxInCatalog,
  taxPercentage,
  cardStyle,
  mediaConfig
}: {
  categoryName: string;
  items: any[];
  totalCount: number;
  coverUrl: string | null;
  portalPreviewImages: string[];
  showAnchorCard: boolean;
  onExploreCategory: (name: string) => void;
  onOpenProduct: (product: any) => void;
  getProductPricing: (product: any) => any;
  favoriteIds: Set<string>;
  showTaxInCatalog: boolean;
  taxPercentage: number;
  cardStyle: string;
  mediaConfig: any;
}) => {
  const railRef = useRef<HTMLDivElement>(null);
  const progressThumbRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ left: false, right: true, hasOverflow: false });

  // Actualización en hilo GPU (0 re-renders durante el arrastre táctil)
  const syncScrollMetrics = useCallback(() => {
    const el = railRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const hasOverflow = maxScroll > 8;
    const canLeft = scrollLeft > 4;
    const canRight = scrollLeft < maxScroll - 4;

    if (progressThumbRef.current && hasOverflow) {
      const thumbPct = Math.max(22, Math.min(82, (clientWidth / scrollWidth) * 100));
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollLeft / maxScroll)) : 0;
      const maxTranslatePct = ((100 - thumbPct) / thumbPct) * 100;
      progressThumbRef.current.style.width = `${thumbPct.toFixed(2)}%`;
      progressThumbRef.current.style.transform = `translate3d(${(progress * maxTranslatePct).toFixed(2)}%, 0, 0)`;
    }

    setScrollState(prev =>
      prev.left === canLeft && prev.right === canRight && prev.hasOverflow === hasOverflow
        ? prev
        : { left: canLeft, right: canRight, hasOverflow }
    );
  }, []);

  useEffect(() => {
    const timer = setTimeout(syncScrollMetrics, 180);
    window.addEventListener('resize', syncScrollMetrics, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', syncScrollMetrics);
    };
  }, [items.length, syncScrollMetrics]);

  const handleScroll = (dir: 'left' | 'right') => {
    if (!railRef.current) return;
    const amount = Math.min(Math.max(railRef.current.clientWidth * 0.72, 260), 680);
    railRef.current.scrollBy({
      left: dir === 'left' ? -amount : amount,
      behavior: 'smooth'
    });
  };


  const remainingCount = Math.max(0, totalCount - items.length);

  // 🎯 REGLA DE LA LÍNEA DE HORIZONTE: Misma proporción exacta que las fotos de ProductCard
  const mediaAspectClass =
    mediaConfig?.ratio ||
    (['dense_hardware', 'food_menu', 'modular_tech'].includes(cardStyle)
      ? 'aspect-square'
      : 'aspect-[4/5]');

  // Golden Peek Ratio en Mobile (siempre asoma 30-35% de la siguiente carta en pantallas 360px-430px)
  const cardWidthClass =
    cardStyle === 'editorial'
      ? 'w-[58vw] max-w-[240px] sm:w-[240px] md:w-[270px] lg:w-[285px]'
      : cardStyle === 'dense_hardware'
        ? 'w-[47vw] max-w-[195px] sm:w-[195px] md:w-[215px] lg:w-[225px]'
        : 'w-[52vw] max-w-[215px] sm:w-[220px] md:w-[245px] lg:w-[260px]';

  const trackGapClass =
    cardStyle === 'editorial'
      ? 'gap-4 md:gap-6'
      : cardStyle === 'dense_hardware'
        ? 'gap-2.5 md:gap-3.5'
        : 'gap-3.5 md:gap-5';

  const headingTypographyClass =
    cardStyle === 'editorial'
      ? 'font-heading text-2xl md:text-3xl font-normal tracking-tight'
      : cardStyle === 'dense_hardware'
        ? 'font-mono text-lg md:text-xl font-bold uppercase tracking-tight'
        : cardStyle === 'brutalist'
          ? 'text-xl md:text-2xl font-black uppercase tracking-tight'
          : 'text-xl md:text-2xl font-semibold tracking-tight';

  return (
    <section
      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 440px' }}
      className="pt-10 md:pt-14 border-t border-[var(--store-border)]/35 first:border-t-0"
    >
      {/* Cabecera Universal y Sobria: Título + Separador (Línea o Diamante CSS) + Ver todo */}
      <div className="flex items-center justify-between gap-4 mb-5 md:mb-6">
        <div className="flex items-center gap-3 md:gap-3.5 min-w-0">
          <h3 className={`${headingTypographyClass} text-[var(--store-text-main)] truncate`}>
            {categoryName}
          </h3>

          {cardStyle === 'brutalist' ? (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 bg-[var(--store-text-main)]/45 rotate-45 shrink-0 inline-block"
            />
          ) : (
            <span
              aria-hidden="true"
              className="h-3.5 md:h-4 w-px bg-[var(--store-border)]/80 shrink-0"
            />
          )}

          <button
            type="button"
            onClick={() => onExploreCategory(categoryName)}
            className="shrink-0 text-xs font-medium text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] border-b border-[var(--store-text-main)]/35 hover:border-[var(--store-text-main)] pb-0.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            Ver todo
          </button>
        </div>

        {/* Controles de desplazamiento en Desktop (solo si existe desbordamiento horizontal) */}
        {scrollState.hasOverflow && (
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleScroll('left')}
              disabled={!scrollState.left}
              aria-label={`Anterior en ${categoryName}`}
              className="w-8 h-8 rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/70 text-[var(--store-text-main)] flex items-center justify-center transition-all duration-200 hover:border-[var(--store-text-main)] active:scale-90 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('right')}
              disabled={!scrollState.right}
              aria-label={`Siguiente en ${categoryName}`}
              className="w-8 h-8 rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/70 text-[var(--store-text-main)] flex items-center justify-center transition-all duration-200 hover:border-[var(--store-text-main)] active:scale-90 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronRight size={15} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>

      {/* Carrusel Horizontal con altura unificada (items-stretch) y Línea de Horizonte exacta */}
      <div
        ref={railRef}
        onScroll={syncScrollMetrics}
        className={`flex ${trackGapClass} overflow-x-auto no-scrollbar pb-4 -mx-4 px-4 md:-mx-8 md:px-8 snap-x snap-mandatory scroll-px-4 md:scroll-px-8 scroll-smooth items-stretch`}
      >
        {/* 💎 ENFOQUE A (CON ESCUDO DE CALIDAD): Solo si hay portada dedicada en category_images, alineada a la Línea de Horizonte */}
        {showAnchorCard && coverUrl && (
          <button
            type="button"
            onClick={() => onExploreCategory(categoryName)}
            className={`${cardWidthClass} shrink-0 snap-start group flex flex-col text-left active:scale-[0.985] transition-transform duration-300 cursor-pointer`}
          >
            {/* Banda Superior: shrink-0 preserva el aspect ratio exacto bajo items-stretch */}
            <div className={`relative w-full ${mediaAspectClass} shrink-0 rounded-[var(--radius-card)] overflow-hidden bg-[var(--store-surface)]`}>
              <Image
                src={getOptimizedUrl(coverUrl)}
                alt={categoryName}
                fill
                sizes="(max-width: 768px) 240px, 300px"
                loading="lazy"
                className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
              />
              <div
                aria-hidden="true"
                style={{
                  background:
                    'linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.08) 45%, rgba(0,0,0,0) 100%)',
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.06)'
                }}
                className="absolute inset-0 pointer-events-none rounded-[var(--radius-card)]"
              />
            </div>

            {/* Banda Inferior: Alineada horizontalmente con los títulos y precios de ProductCard (Sin repetir el nombre) */}
            <div className="pt-3 md:pt-3.5 px-0.5 space-y-1">
              <span className="block text-sm font-semibold text-[var(--store-text-main)] tracking-tight leading-snug group-hover:opacity-75 transition-opacity">
                Explorar selección
              </span>
              <span className="block text-xs text-[var(--store-surface-text)] font-normal">
                {totalCount} {totalCount === 1 ? 'artículo en esta categoría' : 'artículos en esta categoría'}
              </span>
            </div>
          </button>
        )}

        {/* Productos del Pasillo */}
        {items.map((product: any, idx: number) => {
          const pricing = getProductPricing(product);
          const variantStockSum =
            product.product_variants && product.product_variants.length > 0
              ? product.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0)
              : null;
          const totalStock = variantStockSum !== null ? variantStockSum : (product.stock || 0);
          const isOutOfStock = totalStock <= 0;
          const isCritical = totalStock > 0 && totalStock <= 3;

          return (
            <div key={`aisle-${categoryName}-${product.id}`} className={`${cardWidthClass} shrink-0 snap-start flex`}>
              <ProductCard
                product={product}
                pricing={pricing}
                onOpen={onOpenProduct}
                isOutOfStock={isOutOfStock}
                index={idx}
                isFavorite={favoriteIds.has(String(product.id))}
                isCriticalStock={isCritical}
                showTaxIndicator={showTaxInCatalog}
                taxPercentage={taxPercentage}
                cardStyle={cardStyle as any}
                mediaConfig={mediaConfig}
              />
            </div>
          );
        })}

        {/* 💎 TARJETA PORTAL CONDICIONAL (Solo si remainingCount > 0 y alineada 1:1 con la Línea de Horizonte de ProductCard) */}
        {remainingCount > 0 && (
          <button
            type="button"
            onClick={() => onExploreCategory(categoryName)}
            className={`${cardWidthClass} shrink-0 snap-start group flex flex-col text-left active:scale-[0.985] transition-transform duration-300 cursor-pointer`}
          >
            {/* Banda Superior: Caja visual del mismo aspect ratio exacto que las fotos de producto */}
            <div className={`relative w-full ${mediaAspectClass} shrink-0 rounded-[var(--radius-card)] bg-[var(--store-surface)] border border-[var(--store-border)]/50 group-hover:border-[var(--store-text-main)]/40 overflow-hidden flex items-center justify-center transition-colors duration-300`}>
              {portalPreviewImages.length > 0 ? (
                <div className="relative h-24 w-40 flex items-center justify-center">
                  {portalPreviewImages.slice(0, 3).map((imgSrc, pIdx, arr) => {
                    const isSingle = arr.length === 1;
                    const isTwo = arr.length === 2;
                    const transformClass = isSingle
                      ? 'z-20'
                      : isTwo
                        ? pIdx === 0
                          ? '-translate-x-5 -rotate-6 group-hover:-translate-x-6 group-hover:-rotate-8 z-10'
                          : 'translate-x-5 rotate-6 group-hover:translate-x-6 group-hover:rotate-8 z-20'
                        : pIdx === 0
                          ? '-translate-x-8 -rotate-8 scale-95 group-hover:-translate-x-10 group-hover:-rotate-12 z-10 opacity-85'
                          : pIdx === 1
                            ? 'z-30 group-hover:-translate-y-1'
                            : 'translate-x-8 rotate-8 scale-95 group-hover:translate-x-10 group-hover:rotate-12 z-20 opacity-85';

                    return (
                      <div
                        key={`portal-thumb-${pIdx}`}
                        className={`absolute w-16 h-20 md:w-[72px] md:h-[88px] rounded-lg overflow-hidden bg-[var(--store-bg)] border border-[var(--store-border)]/60 shadow-xs transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${transformClass}`}
                      >
                        <Image
                          src={getOptimizedUrl(imgSrc)}
                          alt=""
                          fill
                          sizes="80px"
                          loading="lazy"
                          className="object-cover"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ArrowRight size={20} strokeWidth={1.5} className="text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors" />
              )}
            </div>

            {/* Banda Inferior: Tipografía abierta sin marco exterior, alineada en la misma base que los títulos y precios */}
            <div className="pt-3 md:pt-3.5 px-0.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--store-text-main)] tracking-tight leading-snug truncate">
                  Ver todo en {categoryName}
                </span>
                <ArrowRight size={14} strokeWidth={1.75} className="text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
              <span className="block text-xs text-[var(--store-surface-text)] font-normal">
                +{remainingCount} {remainingCount === 1 ? 'artículo más' : 'artículos más'}
              </span>
            </div>
          </button>
        )}
      </div>

      {/* 💎 BARRA DE PROGRESO ARQUITECTÓNICA HAIRLINE DE 1.5PX (Orientación espacial silenciosa en Mobile) */}
      {scrollState.hasOverflow && (
        <div className="mt-1.5 flex justify-center md:hidden" aria-hidden="true">
          <div className="w-28 h-[1.5px] bg-[var(--store-border)]/45 rounded-full overflow-hidden relative">
            <div
              ref={progressThumbRef}
              className="h-full bg-[var(--store-text-main)]/80 rounded-full will-change-transform"
              style={{ width: '35%', transform: 'translate3d(0%, 0, 0)' }}
            />
          </div>
        </div>
      )}
    </section>
  );
});
CategoryProductAisle.displayName = 'CategoryProductAisle';

// 🚀 INYECCIÓN: BANNER DE RECUPERACIÓN DE PRESUPUESTO (CORREGIDO)
const QuoteRecoveryBanner = ({ currentSlug }: { currentSlug: string }) => {
  const [savedQuote, setSavedQuote] = useState<{ id: string, total: number } | null>(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem('preziso_pending_quote')
    if (stored) {
      try {
        const data = JSON.parse(stored)
        // Validamos que el presupuesto pertenezca a la tienda actual
        if (data.slug === currentSlug) {
          setSavedQuote(data)
          setIsVisible(true) // Dispara la animación de entrada
        }
      } catch (e) { }
    }
  }, [currentSlug])



  // Función manejadora para un cierre suave
  const handleClose = () => {
    setIsVisible(false) // 1. Dispara la animación de salida

    // 2. Espera 300ms a que termine la animación para destruir los datos
    setTimeout(() => {
      localStorage.removeItem('preziso_pending_quote')
      setSavedQuote(null)
    }, 300)
  }



  return (
    <AnimatePresence>
      {isVisible && savedQuote && (
        <motion.div
          initial={{ y: -100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -100, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="bg-gray-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-[100] shadow-xl origin-top"
        >
          <div className="flex items-center gap-3">
            <div className="bg-white/20 p-1.5 rounded-full shrink-0"><FileText size={16} /></div>
            <div className="flex flex-col min-w-0">
              <p className="font-bold uppercase tracking-widest text-[9px] text-gray-400">Cotización Pendiente</p>
              <p className="font-medium text-xs truncate">Monto a pagar: <span className="font-black text-white">${Number(savedQuote.total).toFixed(2)}</span></p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/quote/${savedQuote.id}`} /* 🚀 CORRECCIÓN: Ruta relativa limpia sin duplicar el slug */
              className="bg-white text-black px-4 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-gray-200 transition-colors flex items-center gap-1 shadow-sm active:scale-95"
            >
              Retomar <ArrowRight size={12} strokeWidth={3} />
            </Link>
            <button onClick={handleClose} className="p-2 text-gray-400 hover:text-white transition-colors active:scale-90">
              <X size={16} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface Props {
  store: any;
  products: any[];
  rates: any;
  promotions?: any[];
  collections?: any[]; // 🚀 PROPS DE COLECCIONES ACTIVAS
  initialProductId?: string | null;
  initialCatalogMode?: CatalogMode;
}

export default function StoreInterface({ store: initialStore, products: initialProducts, rates, promotions = [], collections = [], initialProductId = null, initialCatalogMode = 'retail' }: Props) {


  const router = useRouter()
  const searchParams = useSearchParams()
  const pathname = usePathname() // 👈 1. Inyecta este nuevo hook
  // ... (tus hooks de searchParams) ...

  // 🚀 1. EL INTERCEPTOR DE HOLOGRAMAS (MOCK HYDRATION)
  const isPreviewMode = searchParams?.get('mode') === 'preview';
  const isMockMode = initialProducts.length === 0 && isPreviewMode;

  // 🚀 2. CEREBRO DE TOKENS (Con Inyección Dinámica de Banners Duales)
  const [liveConfig, setLiveConfig] = useState<any>(() => normalizeThemeConfig(initialStore?.theme_config))

  const activeTheme = useMemo(() => {
    const baseTheme = normalizeThemeConfig(liveConfig || initialStore?.theme_config);

    // 🚀 PRIORIDAD EN VIVO (0ms vía postMessage): Lo que se edita en el Customizador manda sobre todo
    const resolvedLogoUrl = liveConfig?.layout?.logo_url || baseTheme.layout?.logo_url || initialStore?.theme_config?.layout?.logo_url || initialStore?.logo_url;
    const resolvedLogoType = liveConfig?.layout?.logo_type || baseTheme.layout?.logo_type || initialStore?.theme_config?.layout?.logo_type || 'png_transparent';
    const resolvedHeroDesktop = liveConfig?.layout?.hero_desktop_url || baseTheme.layout?.hero_desktop_url || initialStore?.theme_config?.layout?.hero_desktop_url || initialStore?.hero_url;
    const resolvedHeroMobile = liveConfig?.layout?.hero_mobile_url || baseTheme.layout?.hero_mobile_url || initialStore?.theme_config?.layout?.hero_mobile_url;
    const resolvedHeroCta = liveConfig?.layout?.hero_cta || baseTheme.layout?.hero_cta || initialStore?.theme_config?.layout?.hero_cta;
    const resolvedCardMedia = liveConfig?.layout?.card_media || baseTheme.layout?.card_media || initialStore?.theme_config?.layout?.card_media;

    if (isMockMode) {
      const template = TEMPLATES_REGISTRY.find(t => t.id === baseTheme.template_id);
      const niche = template ? template.niche : 'general';
      const mockData = MOCK_DATA[niche];

      if (mockData) {
        const bg = (baseTheme.colors?.background || '#ffffff').toLowerCase();
        const isDarkTheme = bg === '#000000' || bg === '#0d0d0d' || bg === '#1f1f1f' || bg === '#171717' || baseTheme.template_id === 'hardware_dense' || baseTheme.template_id === 'streetwear_bold';

        baseTheme.layout = {
          ...baseTheme.layout,
          logo_type: resolvedLogoType,
          logo_url: resolvedLogoUrl || mockData.logo || (isDarkTheme ? '/tu-logo-transparente-claro.webp' : '/tu-logo-transparente-oscuro.webp'),
          hero_desktop_url: resolvedHeroDesktop || mockData.hero_desktop,
          hero_mobile_url: resolvedHeroMobile || mockData.hero_mobile,
          hero_cta: resolvedHeroCta,
          card_media: resolvedCardMedia || baseTheme.layout.card_media,
        };
      }
    } else {
      baseTheme.layout = {
        ...baseTheme.layout,
        logo_type: resolvedLogoType,
        logo_url: resolvedLogoUrl || '',
        hero_desktop_url: resolvedHeroDesktop || '',
        hero_mobile_url: resolvedHeroMobile || '',
        hero_cta: resolvedHeroCta,
        card_media: resolvedCardMedia || baseTheme.layout.card_media,
      };
    }
    return baseTheme;
  }, [liveConfig, initialStore?.theme_config, initialStore?.logo_url, initialStore?.hero_url, isMockMode]);

  const activeThemeVariables = useMemo(() => generateCssVariables(activeTheme), [activeTheme]);

  const currentNiche = useMemo(() => {
    const template = TEMPLATES_REGISTRY.find(t => t.id === activeTheme.template_id);
    return template ? template.niche : 'general';
  }, [activeTheme.template_id]);

  const products = isMockMode && MOCK_DATA[currentNiche] ? MOCK_DATA[currentNiche].products : initialProducts;

  // 🚀 3. INTERCEPTOR DE PROMOCIONES VIGENTES (AUTO-OCULTA VENCIDAS)
  const displayPromotions = useMemo(() => {
    if (isMockMode && MOCK_DATA[currentNiche]?.promotion) {
      return [{
        ...MOCK_DATA[currentNiche].promotion,
        id: 'mock-promo-1',
        is_active: true,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toString(),
      }];
    }
    const now = Date.now();
    return (promotions || []).filter((p: any) => {
      if (!p.is_active) return false;
      if (p.expires_at && new Date(p.expires_at).getTime() <= now) return false;
      return true;
    });
  }, [isMockMode, currentNiche, promotions]);

  // 🚀 CONEXIÓN EN TIEMPO REAL UNIVERSAL CON STOREHEADER (Con o sin MockMode)
  const store = useMemo(() => {
    if (!initialStore) return initialStore;
    return {
      ...initialStore,
      logo_url: activeTheme.layout.logo_url || initialStore.logo_url,
      hero_url: activeTheme.layout.hero_desktop_url || initialStore.hero_url,
      theme_config: activeTheme,
    };
  }, [initialStore, activeTheme]);

  // 🚀 MOTOR DE PORTAL MAYORISTA (0ms Switch, URL-Synced, Bloqueado para Restaurantes)
  const wholesaleConfig = useMemo(
    () => normalizeWholesaleConfig(store?.wholesale_config, store?.store_type),
    [store?.wholesale_config, store?.store_type]
  )

  const canShowWholesalePortal = useMemo(
    () => isWholesalePortalAvailable(store, products),
    [store, products]
  )

  const [catalogMode, setCatalogMode] = useState<CatalogMode>(() =>
    initialCatalogMode === 'wholesale' && isWholesalePortalAvailable(initialStore, initialProducts)
      ? 'wholesale'
      : 'retail'
  )

  const effectiveCatalogMode: CatalogMode = canShowWholesalePortal ? catalogMode : 'retail'

  const modeProducts = useMemo(() => {
    if (store?.store_type === 'restaurant') return products
    return products.filter((p: any) =>
      isProductVisibleInCatalog(p, effectiveCatalogMode, wholesaleConfig)
    )
  }, [products, store?.store_type, effectiveCatalogMode, wholesaleConfig])

  const wholesaleEligibleCount = useMemo(() => {
    if (!canShowWholesalePortal) return 0
    return products.filter((p: any) => isProductVisibleInCatalog(p, 'wholesale', wholesaleConfig)).length
  }, [canShowWholesalePortal, products, wholesaleConfig])



  // LÓGICA BOUTIQUE, CAMPAÑAS Y COLECCIONES (SINCRONIZACIÓN REACTIVA)
  const pasilloQuery = searchParams?.get('pasillo')
  const expQuery = searchParams?.get('exp')
  const collectionQuery = searchParams?.get('c')
  const promoQuery = searchParams?.get('promo')
  const catQuery = searchParams?.get('cat') // 🚀 Nuevo lector de navegación silenciosa

  const [isBoutiqueMode, setIsBoutiqueMode] = useState(!!pasilloQuery)
  const [campaignContext, setCampaignContext] = useState<string | null>(pasilloQuery || null)

  // FUENTE DE LA VERDAD REACTIVA
  const [activeCollectionSlug, setActiveCollectionSlug] = useState<string | null>(collectionQuery || null)
  const [activePromoId, setActivePromoId] = useState<string | null>(promoQuery || null)

  useEffect(() => {
    setActiveCollectionSlug(searchParams?.get('c') || null)
  }, [searchParams, collectionQuery])

  useEffect(() => {
    setActivePromoId(searchParams?.get('promo') || null)
  }, [searchParams, promoQuery])



  // 🚀 RESOLUCIÓN EXACTA DE LA CAMPAÑA ACTIVA
  const selectedPromoData = useMemo(() => {
    if (!activePromoId || !displayPromotions || displayPromotions.length === 0) return null
    return displayPromotions.find((p: any) => String(p.id) === String(activePromoId)) || null
  }, [activePromoId, displayPromotions])

  // 🚀 PROMOCIONES RESTANTES (Excluye la que ya está abierta para cross-selling limpio)
  const remainingPromotions = useMemo(() => {
    if (!selectedPromoData) return displayPromotions
    return displayPromotions.filter((p: any) => String(p.id) !== String(selectedPromoData.id))
  }, [displayPromotions, selectedPromoData])

  // Función de escape de la campaña hacia el catálogo general
  const exitPromoMode = () => {
    setActivePromoId(null)
    setCurrentPage(1)
    const url = new URL(window.location.href)
    url.searchParams.delete('promo')
    window.history.replaceState(null, '', url.pathname + (url.search ? url.search : ''))
    if (catalogTopRef.current) {
      const y = catalogTopRef.current.getBoundingClientRect().top + window.scrollY - 130
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
    }
  }

  // Navegación hacia una campaña dedicada
  const handleSelectPromo = (promoId: string) => {
    setActivePromoId(promoId)
    setCurrentPage(1)
    const url = new URL(window.location.href)
    url.searchParams.set('promo', promoId)
    window.history.pushState(null, '', url.pathname + url.search)
    setTimeout(() => {
      const anchor = document.getElementById('promo-view-anchor') || catalogTopRef.current
      if (anchor) {
        const yOffset = -130
        const y = anchor.getBoundingClientRect().top + window.scrollY + yOffset
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
      }
    }, 60)
  }

  // 🚀 ESTADO DE MONTAJE SEGURO
  const [isMounted, setIsMounted] = useState(false)
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set())
  const isDarkTheme = store?.theme === "dark" || store?.isDark === true;
  const [activePromo, setActivePromo] = useState<any>(null)
  const [featuredScrollStatus, setFeaturedScrollStatus] = useState({ left: false, right: true })
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const initialCat = pasilloQuery || catQuery
    return initialCat ? (initialCat.charAt(0).toUpperCase() + initialCat.slice(1).toLowerCase()) : 'Todos'
  })

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false)
  const [selectedProductForModal, setSelectedProductForModal] = useState<any>(null)
  const [isStickyVisible, setIsStickyVisible] = useState(true)
  const lastScrollYRef = useRef(0)
  const forceHeaderVisibleRef = useRef(0)
  const [isRateModalOpen, setIsRateModalOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured')
  const [isMobile, setIsMobile] = useState(true)
  const [affiliateCode, setAffiliateCode] = useState<string | null>(null)
  const [showPromoModal, setShowPromoModal] = useState(false)

  // 🚀 LECTURA DE CONFIGURACIÓN FISCAL PARA EL CATÁLOGO
  const showTaxInCatalog = store?.show_tax_in_catalog === true && store?.fiscal_profile !== 'informal';
  const taxPercentage = store?.default_tax_percentage || 16;

  const exitBoutiqueMode = useCallback(() => {
    router.replace(pathname, { scroll: false })
    setIsBoutiqueMode(false)
    setSelectedCategory('Todos')
    setSearch('')
  }, [router, pathname])

  // 2. REFS DE CONTROL DEL DOM
  const carouselRef = useRef<HTMLDivElement>(null)
  const isCarouselPausedRef = useRef(false)
  const featuredCarouselRef = useRef<HTMLDivElement>(null)
  const exploreCarouselRef = useRef<HTMLDivElement>(null)
  const exploreProgressThumbRef = useRef<HTMLDivElement>(null)
  const [exploreScrollStatus, setExploreScrollStatus] = useState({ left: false, right: true, hasOverflow: false })
  const categoryScrollRef = useRef<HTMLDivElement>(null)
  const catalogTopRef = useRef<HTMLDivElement>(null)

  // 3. HOOKS DE PAQUETES EXTERNOS / SELECTORES ATÓMICOS DE ZUSTAND
  const supabase = useMemo(() => getSupabase(), [])
  const totalItems = useCart(state => state.items.reduce((acc, i) => acc + i.quantity, 0))
  const orderHistory = useCart(state => state.orderHistory)
  const addItem = useCart(state => state.addItem)
  const cartItems = useCart(state => state.items)

  const liveWholesaleSummary = useMemo(() => {
    if (!canShowWholesalePortal) {
      return calculateCartEngine([], [], false, wholesaleConfig).wholesaleSummary
    }
    return calculateCartEngine(cartItems, displayPromotions, false, wholesaleConfig).wholesaleSummary
  }, [canShowWholesalePortal, cartItems, displayPromotions, wholesaleConfig])

  const handleCatalogModeChange = useCallback((nextMode: CatalogMode) => {
    if (nextMode === effectiveCatalogMode) return
    setCatalogMode(nextMode)
    setSelectedCategory('Todos')
    setSearch('')
    setDebouncedSearch('')
    setActiveCollectionSlug(null)
    setActivePromoId(null)
    setCurrentPage(1)

    if (typeof window !== 'undefined' && store?.slug) {
      const url = new URL(window.location.href)
      const pathNorm = url.pathname.replace(/\/+$/, '') || '/'
      const slugPrefix = `/${store.slug}`
      const isPathBased = pathNorm === slugPrefix || pathNorm.startsWith(`${slugPrefix}/`)

      const targetPath =
        nextMode === 'wholesale'
          ? isPathBased
            ? `${slugPrefix}/mayorista`
            : '/mayorista'
          : isPathBased
            ? slugPrefix
            : '/'

      url.searchParams.delete('c')
      url.searchParams.delete('promo')
      window.history.replaceState(null, '', targetPath + (url.search || ''))
    }
  }, [effectiveCatalogMode, store?.slug])

  // 🛡️ AISLAMIENTO MULTI-INQUILINO DE LA BOLSA: Vincula el carrito estrictamente a esta tienda
  useEffect(() => {
    if (!initialStore?.id) return;
    useCart.getState().setActiveStore(initialStore.id);
    const unsubHydration = useCart.persist.onFinishHydration(() => {
      useCart.getState().setActiveStore(initialStore.id);
    });
    return () => {
      if (typeof unsubHydration === 'function') unsubHydration();
    };
  }, [initialStore?.id]);

  const [giftNotification, setGiftNotification] = useState<{
    show: boolean;
    type: 'success' | 'exhausted';
    title: string;
    description: string;
  } | null>(null);
  const cartControls = useAnimation()

  // 4. MEMOS Y CONSTANTES DE DERIVACIÓN
  const hasItems = totalItems > 0
  const isEur = store?.currency_type === 'eur'
  const activeRate = isEur ? Number(rates?.eur_rate || 0) : Number(rates?.usd_rate || 0)
  const normalizedRates = useMemo(() => ({
    usd: Number(rates?.usd_rate || 0),
    eur: Number(rates?.eur_rate || 0)
  }), [rates?.usd_rate, rates?.eur_rate])

  // 5. MÉTODOS DE AYUDA Y AUXILIARES (CON GUARDIÁN DE IGUALDAD EN SCROLL)
  const checkFeaturedScrollStatus = useCallback(() => {
    if (!featuredCarouselRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = featuredCarouselRef.current;
    const canScrollLeft = scrollLeft > 4;
    const canScrollRight = scrollLeft + clientWidth < scrollWidth - 4;
    setFeaturedScrollStatus(prev =>
      prev.left === canScrollLeft && prev.right === canScrollRight
        ? prev
        : { left: canScrollLeft, right: canScrollRight }
    );
  }, []);

  const scrollFeatured = useCallback((dir: 'left' | 'right') => {
    if (featuredCarouselRef.current) {
      const container = featuredCarouselRef.current;
      const scrollAmount = container.clientWidth * 0.75;
      container.scrollBy({
        left: dir === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  }, []);

  const scrollCategories = useCallback((direction: 'left' | 'right') => {
    if (!categoryScrollRef.current) return;
    const container = categoryScrollRef.current;
    const scrollAmount = (container.clientWidth * 0.6) || 300;
    container.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  }, []);

  const checkExploreScrollStatus = useCallback(() => {
    const el = exploreCarouselRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const hasOverflow = maxScroll > 8;
    const canScrollLeft = scrollLeft > 4;
    const canScrollRight = scrollLeft < maxScroll - 4;

    if (exploreProgressThumbRef.current && hasOverflow) {
      const thumbPct = Math.max(24, Math.min(82, (clientWidth / scrollWidth) * 100));
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollLeft / maxScroll)) : 0;
      const maxTranslatePct = ((100 - thumbPct) / thumbPct) * 100;
      exploreProgressThumbRef.current.style.width = `${thumbPct.toFixed(2)}%`;
      exploreProgressThumbRef.current.style.transform = `translate3d(${(progress * maxTranslatePct).toFixed(2)}%, 0, 0)`;
    }

    setExploreScrollStatus(prev =>
      prev.left === canScrollLeft && prev.right === canScrollRight && prev.hasOverflow === hasOverflow
        ? prev
        : { left: canScrollLeft, right: canScrollRight, hasOverflow }
    );
  }, []);
  const scrollExploreCategories = useCallback((direction: 'left' | 'right') => {
    if (!exploreCarouselRef.current) return;
    const container = exploreCarouselRef.current;
    // Desplazamiento calibrado y suave (~1.5 tarjetas por toque para no abrumar al usuario)
    const step = Math.min(Math.max(container.clientWidth * 0.6, 220), 460);
    container.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth'
    });
  }, []);

  const normalizeCategory = (cat: string) => {
    if (!cat) return ""
    const trimmed = cat.trim().toLowerCase()
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  }

  const categories = useMemo(() => {
    const rawCats = modeProducts.map(p => normalizeCategory(p.category)).filter(Boolean)
    const uniqueCats = Array.from(new Set(rawCats))
    const savedOrder = store?.categories_order || []
    const sortedCats = uniqueCats.sort((a, b) => {
      const indexA = savedOrder.indexOf(a)
      const indexB = savedOrder.indexOf(b)
      if (indexA !== -1 && indexB !== -1) return indexA - indexB
      if (indexA !== -1) return -1
      if (indexB !== -1) return 1
      return a.localeCompare(b)
    })
    return ['Todos', ...sortedCats]
  }, [modeProducts, store?.categories_order])
  // 🚀 RESOLUCIÓN ESTRICTA Y SANEADA DE COLECCIÓN ACTIVA
  const selectedCollectionData = useMemo(() => {
    if (!activeCollectionSlug || !collections || collections.length === 0) return null;
    return collections.find((c: any) => String(c.slug).toLowerCase() === String(activeCollectionSlug).toLowerCase()) || null;
  }, [activeCollectionSlug, collections]);

  // 🚀 FILTRADO REACTIVO EN VIVO: COLECCIONES, CAMPAÑAS, PRIORIZACIÓN DE STOCK Y ORDENAMIENTO
  const { featured: featuredProducts, standard: standardProducts } = useMemo(() => {
    let sourcePool = modeProducts;

    // Helper determinista para conocer el stock real (producto simple o suma de variantes)
    const getAvailableStock = (item: any): number => {
      if (Array.isArray(item.product_variants) && item.product_variants.length > 0) {
        return item.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0);
      }
      return Number(item.stock || 0);
    };

    // A. Filtro si hay una colección activa
    if (selectedCollectionData && Array.isArray(selectedCollectionData.collection_items)) {
      const allowedProductIds = new Set<string>();
      const allowedCategories = new Set<string>();
      const allowedPromoIds = new Set<string>();

      selectedCollectionData.collection_items.forEach((it: any) => {
        if (it.item_type === 'product' && it.product_id !== null && it.product_id !== undefined) {
          allowedProductIds.add(String(it.product_id));
        }
        if (it.item_type === 'category' && it.category_name) {
          allowedCategories.add(String(it.category_name).toLowerCase().trim());
        }
        if (it.item_type === 'promotion' && it.promotion_id) {
          allowedPromoIds.add(String(it.promotion_id));
        }
      });

      displayPromotions.forEach((pr: any) => {
        if (allowedPromoIds.has(String(pr.id))) {
          (pr.linked_products || []).forEach((pid: any) => allowedProductIds.add(String(pid)));
        }
      });

      sourcePool = modeProducts.filter((p: any) => {
        const pid = String(p.id);
        const pcat = String(p.category || '').toLowerCase().trim();
        return allowedProductIds.has(pid) || allowedCategories.has(pcat);
      });
    }

    // B. Filtro si hay una campaña promocional activa (?promo=ID)
    if (selectedPromoData) {
      const linkedProductIds = new Set((selectedPromoData.linked_products || []).map((id: any) => String(id)));
      sourcePool = modeProducts.filter((p: any) => linkedProductIds.has(String(p.id)));
    }

    // Filtrado por categoría primero, y luego aplicación del motor fonético y difuso (ej. "sapatos" -> "zapatos")
    const categoryFilteredPool = sourcePool.filter((p: any) => {
      const productCatClean = normalizeCategory(p.category);
      return selectedCategory === 'Todos' || productCatClean === selectedCategory;
    });

    const baseFiltered = debouncedSearch.trim()
      ? smartSearchProducts(categoryFilteredPool, debouncedSearch)
      : categoryFilteredPool;

    // C. Ordenamiento inteligente: Productos con stock siempre primero + Criterio del comprador
    const sortedStandard = [...baseFiltered].sort((a: any, b: any) => {
      const aHasStock = getAvailableStock(a) > 0;
      const bHasStock = getAvailableStock(b) > 0;

      // Regla de Oro CRO: Nunca mostrar agotados antes que productos disponibles
      if (aHasStock !== bHasStock) {
        return aHasStock ? -1 : 1;
      }

      if (sortBy === 'price_asc' || sortBy === 'price_desc') {
        const priceA =
          effectiveCatalogMode === 'wholesale'
            ? resolveProductWholesalePricing(a, null, wholesaleConfig).wholesaleListPrice
            : Number(a.usd_cash_price || 0);
        const priceB =
          effectiveCatalogMode === 'wholesale'
            ? resolveProductWholesalePricing(b, null, wholesaleConfig).wholesaleListPrice
            : Number(b.usd_cash_price || 0);
        return sortBy === 'price_asc' ? priceA - priceB : priceB - priceA;
      }

      return 0;
    });

    // Ocultamos "Lo más vendido" en colecciones, campañas o showroom mayorista
    const featured = (selectedCollectionData || selectedPromoData || effectiveCatalogMode === 'wholesale')
      ? []
      : baseFiltered
        .filter((p: any) => p.is_featured)
        .sort((a: any, b: any) => (getAvailableStock(b) > 0 ? 1 : 0) - (getAvailableStock(a) > 0 ? 1 : 0));

    return { featured, standard: sortedStandard };
  }, [modeProducts, debouncedSearch, selectedCategory, selectedCollectionData, selectedPromoData, displayPromotions, sortBy, effectiveCatalogMode, wholesaleConfig]);


  // 🚀 INTERCEPTOR NATIVO: ENLACE MÁGICO (?add=ID)
  useEffect(() => {
    const magicProductId = searchParams?.get('add');
    if (magicProductId && products && products.length > 0 && isMounted) {
      const giftProduct = products.find((p) => String(p.id) === String(magicProductId));

      if (giftProduct) {
        const hasVariants = giftProduct.product_variants && giftProduct.product_variants.length > 0;
        const totalStock = hasVariants
          ? giftProduct.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0)
          : Number(giftProduct.stock || 0);

        if (totalStock <= 0) {
          setGiftNotification({
            show: true,
            type: 'exhausted',
            title: 'Promoción Finalizada',
            description: 'Las unidades de este regalo se han agotado.',
          });
        } else {
          const currentCartItems = useCart.getState().items;
          const alreadyInCart = currentCartItems.some((i) => String(i.productId) === String(giftProduct.id));

          if (!alreadyInCart) {
            addItem(giftProduct, null, 1);
            setGiftNotification({
              show: true,
              type: 'success',
              title: 'Regalo Añadido a tu Bolsa',
              description: giftProduct.name,
            });
            document.dispatchEvent(new CustomEvent('showCartHUD', { detail: { quantity: 1 } }));
          }
        }
      }

      const url = new URL(window.location.href);
      url.searchParams.delete('add');
      window.history.replaceState({}, '', url.toString());
    }
  }, [searchParams, products, isMounted, addItem]);

  // Auto-cierre de la notificación flotante tras 4.5 segundos
  useEffect(() => {
    if (giftNotification?.show) {
      const timer = setTimeout(() => {
        setGiftNotification(null);
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [giftNotification]);

  // 6. TODOS LOS EFECTOS DE CICLO DE VIDA (UNIFICADOS ABAJO)
  useEffect(() => {
    supabase.auth.getUser().then(({ data }: { data: any }) => setCurrentUser(data.user))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      setCurrentUser(session?.user || null)
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  // 🛡️ CARGA SEGURA DE FAVORITOS (Sin onboard_customer pasivo para evitar clientes fantasma $0.00)
  useEffect(() => {
    if (!currentUser?.id || !store?.id || !isValidUUID(currentUser.id) || !isValidUUID(store.id)) {
      setFavoriteIds(new Set())
      return
    }

    const loadCustomerFavorites = async () => {
      try {
        const { data } = await supabase
          .from('favorites')
          .select('product_id')
          .eq('store_id', store.id)
          .eq('customer_id', currentUser.id)

        if (data) {
          setFavoriteIds(new Set(data.map((f: any) => String(f.product_id))))
        }
      } catch (err) {
        console.error('Error cargando favoritos de la tienda:', err);
      }
    }

    loadCustomerFavorites();
  }, [currentUser, store?.id, supabase])

  useEffect(() => {
    const handleToggleFavorite = async (e: any) => {
      const product = e.detail
      if (!currentUser) {
        setIsAuthModalOpen(true)
        return
      }
      const productId = String(product.id)
      const isFav = favoriteIds.has(productId)

      setFavoriteIds(prev => {
        const newSet = new Set(prev)
        if (isFav) newSet.delete(productId)
        else newSet.add(productId)
        return newSet
      })

      try {
        if (isFav) {
          const { error } = await supabase
            .from('favorites')
            .delete()
            .eq('store_id', store.id)
            .eq('customer_id', currentUser.id)
            .eq('product_id', product.id)
          if (error) throw error
        } else {
          const { error } = await supabase
            .from('favorites')
            .insert({ store_id: store.id, customer_id: currentUser.id, product_id: product.id })
          if (error) throw error
        }
      } catch (error) {
        console.error('Error mutando favorito:', error)
        setFavoriteIds(prev => {
          const newSet = new Set(prev)
          if (isFav) newSet.add(productId)
          else newSet.delete(productId)
          return newSet
        })
      }
    }
    const handleOpenAuth = () => setIsAuthModalOpen(true)
    document.addEventListener('toggleFavorite', handleToggleFavorite)
    document.addEventListener('openAuthModal', handleOpenAuth)
    return () => {
      document.removeEventListener('toggleFavorite', handleToggleFavorite)
      document.removeEventListener('openAuthModal', handleOpenAuth)
    }
  }, [currentUser, favoriteIds, store?.id, supabase])

  useEffect(() => {
    const timer = setTimeout(() => {
      checkFeaturedScrollStatus();
      checkExploreScrollStatus();
    }, 300);
    const handleResize = () => {
      checkFeaturedScrollStatus();
      checkExploreScrollStatus();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [featuredProducts, selectedCategory, checkFeaturedScrollStatus, checkExploreScrollStatus]);

  useEffect(() => {
    const handleImpact = () => {
      cartControls.start({
        y: [0, -5, 3, 0],
        scale: [1, 0.85, 1.15, 1],
        transition: { duration: 0.4, ease: "easeInOut", times: [0, 0.2, 0.6, 1] }
      });
    };
    const handleFly = (e: any) => {
      // 🚀 INYECCIÓN MAGNÉTICA: Forzamos la bajada de la cabecera instantáneamente y la bloqueamos por 3 segundos
      setIsStickyVisible(true);
      forceHeaderVisibleRef.current = Date.now() + 3000;

      const targets = document.querySelectorAll('[data-cart-target="true"]');
      let destNode = targets[0];
      for (let i = 0; i < targets.length; i++) {
        const rect = targets[i].getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) { destNode = targets[i]; break; }
      }
      if (!destNode) { handleImpact(); return; }

      const startRect = e.detail.startRect;
      const destRect = destNode.getBoundingClientRect();
      const size = Math.min(startRect.width, startRect.height);
      const offsetX = (startRect.width - size) / 2;
      const offsetY = (startRect.height - size) / 2;

      // 🚀 MATEMÁTICA PREDICTIVA: Si la cabecera está escondida (top negativo), predecimos dónde caerá 
      // para que la imagen vuele hacia el punto visible correcto en la pantalla, no hacia el éter.
      const adjustedDestTop = destRect.top < 0 ? 25 : destRect.top;

      const wrapper = document.createElement('div');
      wrapper.style.position = 'fixed';
      wrapper.style.top = `${startRect.top}px`;
      wrapper.style.left = `${startRect.left}px`;
      wrapper.style.width = `${size}px`;
      wrapper.style.height = `${size}px`;
      wrapper.style.zIndex = '999999';
      wrapper.style.pointerEvents = 'none';

      const img = document.createElement('img');
      img.src = e.detail.src;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.borderRadius = '22%';
      img.style.objectFit = 'cover';
      img.style.willChange = 'transform, opacity';
      img.style.boxShadow = '0 25px 50px -12px rgba(0,0,0,0.4), 0 10px 25px -5px rgba(0,0,0,0.2)';
      img.style.backgroundColor = '#ffffff';

      wrapper.appendChild(img);
      document.body.appendChild(wrapper);
      const startCenterX = startRect.left + offsetX + size / 2;
      const startCenterY = startRect.top + offsetY + size / 2;
      const destCenterX = destRect.left + destRect.width / 2;
      const destCenterY = adjustedDestTop + destRect.height / 2; // 🚀 Usa la Y ajustada matemáticamente
      const deltaX = destCenterX - startCenterX;
      const deltaY = destCenterY - startCenterY;

      wrapper.animate([
        { transform: `translate(${offsetX}px, ${offsetY}px)` },
        { transform: `translate(${offsetX + deltaX}px, ${offsetY}px)` }
      ], { duration: 550, easing: 'linear', fill: 'forwards' });

      const yAnim = img.animate([
        { transform: `translateY(0px) scale(1) rotate(0deg)`, opacity: 1, offset: 0 },
        { transform: `translateY(${deltaY * 0.6}px) scale(0.6) rotate(-15deg)`, opacity: 1, offset: 0.6 },
        { transform: `translateY(${deltaY}px) scale(0) rotate(0deg)`, opacity: 0, offset: 1 }
      ], { duration: 550, easing: 'ease-in', fill: 'forwards' });

      yAnim.onfinish = () => {
        wrapper.remove();
        document.dispatchEvent(new CustomEvent('cartImpact'));
      };
    };
    document.addEventListener('cartImpact', handleImpact);
    document.addEventListener('flyToCart', handleFly);
    return () => {
      document.removeEventListener('cartImpact', handleImpact);
      document.removeEventListener('flyToCart', handleFly);
    };
  }, [cartControls]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // 🚀 Permite comunicación en localhost, vercel.app y preziso.shop
      const origin = event.origin || '';
      const isAllowed = origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        origin.includes('vercel.app') ||
        origin.includes('preziso');

      if (!isAllowed) return;

      if (event.data?.type === 'UPDATE_THEME') {
        setLiveConfig(normalizeThemeConfig(event.data.config));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search) }, 300)
    return () => clearTimeout(timer)
  }, [search])



  // 🚀 REINICIO DE PÁGINA AL BUSCAR, CAMBIAR CATEGORÍA, ORDENAR O ACTIVAR COLECCIÓN
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, selectedCategory, activeCollectionSlug, sortBy])
  // 🚀 DETECCIÓN ULTRA-LIGERA DEL DISPOSITIVO
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile() // Comprobación inicial
    window.addEventListener('resize', checkMobile, { passive: true })
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // 🚀 SCROLL ULTRA-OPTIMIZADO: Solo muta el estado cuando hay un cambio real de dirección
  useEffect(() => {
    let ticking = false;
    const controlNavbar = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;

          // 🚀 ESCUDO MAGNÉTICO: Si acabamos de añadir un producto, ignoramos el scroll para no esconder la cabecera
          if (Date.now() < forceHeaderVisibleRef.current) {
            lastScrollYRef.current = currentScrollY;
            ticking = false;
            return;
          }

          if (currentScrollY < 250) {
            setIsStickyVisible(true);
          } else {
            const isScrollingUp = currentScrollY < lastScrollYRef.current;
            setIsStickyVisible(isScrollingUp);
          }
          lastScrollYRef.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', controlNavbar, { passive: true });
    return () => window.removeEventListener('scroll', controlNavbar);
  }, []);

  useEffect(() => {
    const handleOpenFromCart = (e: any) => {
      const product = e.detail;
      if (product) { setSelectedProductForModal(product); setIsModalOpen(true); }
    };
    document.addEventListener('openProductModal', handleOpenFromCart);
    return () => document.removeEventListener('openProductModal', handleOpenFromCart);
  }, []);

  useEffect(() => {
    if (!displayPromotions || displayPromotions.length <= 1) return;
    const interval = setInterval(() => {
      if (isCarouselPausedRef.current) return;
      if (carouselRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current;
        if (scrollLeft + clientWidth >= scrollWidth - 10) {
          carouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          carouselRef.current.scrollBy({ left: clientWidth * 0.9, behavior: 'smooth' });
        }
      }
    }, 5500);
    return () => clearInterval(interval);
  }, [displayPromotions]);

  useEffect(() => {
    const ref = searchParams?.get('ref');
    const storedRef = sessionStorage.getItem('preziso_ref');
    if (ref && store?.affiliate_config?.active) {
      setAffiliateCode(ref);
      if (storedRef !== ref) {
        sessionStorage.setItem('preziso_ref', ref);
        setShowPromoModal(true);
        setTimeout(() => setShowPromoModal(false), 5000);
      }
    } else if (storedRef) {
      setAffiliateCode(storedRef);
    }
  }, [searchParams, store]);

  useEffect(() => {
    handleCategoryScroll();
  }, []);

  const handleOpenProduct = useCallback((product: any) => {
    if (store?.store_type === 'restaurant' || (product.product_modifier_groups && product.product_modifier_groups.length > 0)) {
      const foodProduct = {
        ...product,
        modifier_groups: product.product_modifier_groups
          ?.map((pmg: any) => pmg.modifier_groups)
          .filter(Boolean) || []
      };
      setSelectedProductForModal(foodProduct);
      setIsFoodModalOpen(true);
    } else {
      setSelectedProductForModal(product);
      setIsModalOpen(true);
    }
  }, [store?.store_type]);

  // 🔗 DEEP-LINK DE PRODUCTO COMPARTIDO (/p/[id] o ?p=[id]) CON LIMPIEZA SILENCIOSA DE URL
  const hasHandledDeepLinkRef = useRef<string | null>(null)

  const cleanSharedProductUrl = useCallback(() => {
    setTimeout(() => {
      if (typeof window === 'undefined') return
      const url = new URL(window.location.href)
      const isPathShare = /\/p\/\d+\/?$/.test(url.pathname)
      const hasQueryShare = url.searchParams.has('p')

      if (isPathShare) {
        const cleanPath = url.pathname.replace(/\/p\/\d+\/?$/, '') || '/'
        window.history.replaceState(null, '', cleanPath + url.search)
      } else if (hasQueryShare) {
        url.searchParams.delete('p')
        window.history.replaceState(null, '', url.pathname + (url.search || ''))
      }
    }, 80)
  }, [])

  const handleCloseProductModal = useCallback(() => {
    setIsModalOpen(false)
    cleanSharedProductUrl()
  }, [cleanSharedProductUrl])

  const handleCloseFoodModal = useCallback(() => {
    setIsFoodModalOpen(false)
    cleanSharedProductUrl()
  }, [cleanSharedProductUrl])

  useEffect(() => {
    const targetId = initialProductId || searchParams?.get('p') || null
    if (!targetId || hasHandledDeepLinkRef.current === String(targetId)) return
    if (!products || products.length === 0) return

    hasHandledDeepLinkRef.current = String(targetId)
    const found = products.find((p: any) => String(p.id) === String(targetId))

    if (found) {
      handleOpenProduct(found)
    } else {
      feedback.toast.info('Artículo no disponible', 'Este producto ya no está activo en el catálogo.')
      cleanSharedProductUrl()
    }
  }, [initialProductId, searchParams, products, handleOpenProduct, cleanSharedProductUrl])

  // 🚀 MAPA O(1) DE LA MEJOR CAMPAÑA ACTIVA POR PRODUCTO (Sincroniza el Catálogo con el Modal y el Carrito)
  const productBestPromoMap = useMemo(() => {
    const map = new Map<string, any>();
    if (!displayPromotions || displayPromotions.length === 0) return map;

    const getEffectiveDiscount = (p: any) =>
      p.promo_type === 'percentage'
        ? Number(p.discount_percentage || 0)
        : p.promo_type === 'bogo' && Number(p.bogo_buy) > 0
          ? ((Number(p.bogo_buy) - Number(p.bogo_pay)) / Number(p.bogo_buy)) * 100
          : 0;

    displayPromotions.forEach((promo: any) => {
      if (!promo.is_active || !Array.isArray(promo.linked_products)) return;
      const currentEff = getEffectiveDiscount(promo);

      promo.linked_products.forEach((rawId: any) => {
        const pid = String(rawId);
        const existing = map.get(pid);
        if (!existing || currentEff > getEffectiveDiscount(existing)) {
          map.set(pid, promo);
        }
      });
    });

    return map;
  }, [displayPromotions]);

  const getProductPricing = useCallback((product: any) => {
    if (effectiveCatalogMode === 'wholesale') {
      const w = resolveProductWholesalePricing(product, null, wholesaleConfig);
      const fxSpread = Math.max(0, w.wholesaleListPrice - w.wholesaleCashPrice);
      return {
        cashPrice: w.wholesaleCashPrice,
        priceInBs: w.wholesaleListPrice * activeRate,
        discountPercent:
          w.wholesaleListPrice > 0 ? Math.round((fxSpread / w.wholesaleListPrice) * 100) : 0,
        hasDiscount: fxSpread > 0.009,
        promoDiscountPct: 0,
        bogoBadge: null,
        isWholesaleMode: true,
        wholesaleListPrice: w.wholesaleListPrice,
        wholesaleCashPrice: w.wholesaleCashPrice,
        wholesaleRetailCompare: wholesaleConfig.show_retail_comparison ? w.retailListPrice : 0,
        wholesaleDiscountPct: w.effectiveDiscountPct,
        wholesaleMinQty: w.minQty,
        wholesaleUsesIndividualRule: w.usesIndividualRule,
      };
    }

    const rawCashPrice = Number(product.usd_cash_price || 0);
    const markup = Number(product.usd_penalty || 0);
    const rawListPrice = rawCashPrice + markup;

    const bestPromo = productBestPromoMap.get(String(product.id)) || null;
    const promoDiscountPct =
      bestPromo && bestPromo.promo_type === 'percentage' && Number(bestPromo.discount_percentage) > 0
        ? Number(bestPromo.discount_percentage)
        : 0;

    const bogoBadge =
      bestPromo && bestPromo.promo_type === 'bogo' && Number(bestPromo.bogo_buy) > 0
        ? `${bestPromo.bogo_buy}x${bestPromo.bogo_pay}`
        : null;

    const discountFactor = promoDiscountPct > 0 ? 1 - promoDiscountPct / 100 : 1;
    const cashPrice = rawCashPrice * discountFactor;
    const effectiveListPrice = rawListPrice * discountFactor;
    const priceInBs = effectiveListPrice * activeRate;
    const discountPercent = rawListPrice > 0 ? Math.round((markup / rawListPrice) * 100) : 0;

    return {
      cashPrice,
      priceInBs,
      discountPercent,
      hasDiscount: markup > 0,
      promoDiscountPct,
      bogoBadge,
      isWholesaleMode: false,
    };
  }, [activeRate, productBestPromoMap, effectiveCatalogMode, wholesaleConfig]);

  // 🚀 DETECCIÓN INFALIBLE V2: Superposición de estados (Base de Datos + Motor de Luminancia)
  const isStoreDark = useMemo(() => {
    if (store?.theme === "dark" || store?.isDark === true) return true;
    try {
      const rawBg = activeTheme.colors?.background || '#ffffff';
      if (rawBg.toLowerCase() === 'black' || rawBg.includes('0, 0, 0')) return true;
      const bgHex = rawBg.replace('#', '');
      const r = parseInt(bgHex.length === 3 ? bgHex[0] + bgHex[0] : bgHex.substring(0, 2), 16);
      const g = parseInt(bgHex.length === 3 ? bgHex[1] + bgHex[1] : bgHex.substring(2, 4), 16);
      const b = parseInt(bgHex.length === 3 ? bgHex[2] + bgHex[2] : bgHex.substring(4, 6), 16);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
        return (r * 0.299 + g * 0.587 + b * 0.114) < 128;
      }
    } catch (e) { }
    return false;
  }, [store, activeTheme]);

  const [isScrolledLeft, setIsScrolledLeft] = useState(false);

  const handleCategoryScroll = useCallback(() => {
    if (categoryScrollRef.current) {
      const nextScrolled = categoryScrollRef.current.scrollLeft > 0;
      setIsScrolledLeft(prev => (prev === nextScrolled ? prev : nextScrolled));
    }
  }, []);

  const handleHeaderSelectCategory = useCallback((cat: string) => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedCategory(cat);
    setCurrentPage(1);
  }, []);

  const handleProfileClick = useCallback(() => {
    if (currentUser) {
      router.push(getTenantHref('/passport', store.slug));
    } else {
      setIsAuthModalOpen(true);
    }
  }, [currentUser, router, store?.slug]);

  const dynamicMask = "linear-gradient(to right, " + (isScrolledLeft ? 'transparent' : '#000') + " 0%, #000 40px, #000 calc(100% - 40px), transparent 100%)";

  // ==========================================
  // 🚀 MOTOR MATEMÁTICO DE PAGINACIÓN INTELIGENTE
  // ==========================================
  // ==========================================
  // 🚀 MOTOR MATEMÁTICO DE PAGINACIÓN INTELIGENTE (1 Fila Menos y Cierre Exacto sin Huecos)
  // ==========================================
  const itemsPerPage = isMobile
    ? 10
    : activeTheme.layout?.card_style === 'editorial'
      ? 16
      : activeTheme.layout?.card_style === 'dense_hardware'
        ? 18
        : 20;
  const totalPages = Math.ceil(standardProducts.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedProducts = standardProducts.slice(startIndex, startIndex + itemsPerPage);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (catalogTopRef.current) {
      // Calculamos la posición exacta restando 140px para no tapar el navbar sticky
      const y = catalogTopRef.current.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  // Algoritmo que genera los números de página con elipsis "..." si hay más de 5 páginas
  const getPaginationRange = () => {
    const delta = 1;
    const range = [];
    for (let i = Math.max(2, currentPage - delta); i <= Math.min(totalPages - 1, currentPage + delta); i++) {
      range.push(i);
    }
    if (currentPage - delta > 2) range.unshift("...");
    if (currentPage + delta < totalPages - 1) range.push("...");
    range.unshift(1);
    if (totalPages > 1) range.push(totalPages);
    return range;
  };

  // ==========================================
  // 🚀 MOTOR DE 4 PASILLOS DE CATEGORÍAS EN CARRUSEL + DIRECTORIO SIN REDUNDANCIA (OPCIÓN A)
  // ==========================================
  const showCategoryAisles =
    selectedCategory === 'Todos' &&
    debouncedSearch.trim() === '' &&
    !selectedCollectionData &&
    !selectedPromoData &&
    !isBoutiqueMode &&
    effectiveCatalogMode !== 'wholesale';

  const featuredCategoryAisles = useMemo(() => {
    if (!showCategoryAisles) return [];

    const getStock = (item: any): number => {
      if (Array.isArray(item.product_variants) && item.product_variants.length > 0) {
        return item.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0);
      }
      return Number(item.stock || 0);
    };

    const topGridVisibleIds = new Set(
      paginatedProducts.slice(0, 8).map((p: any) => String(p.id))
    );

    const candidateCategories = categories.filter(c => c !== 'Todos');

    const builtAisles = candidateCategories
      .map((catName, orderIdx) => {
        const catProducts = products.filter(p => normalizeCategory(p.category) === catName);
        const inStockProducts = catProducts.filter(p => getStock(p) > 0);

        if (catProducts.length < 3 || inStockProducts.length === 0) return null;

        const sortedForAisle = [...catProducts].sort((a: any, b: any) => {
          const aInStock = getStock(a) > 0;
          const bInStock = getStock(b) > 0;
          if (aInStock !== bInStock) return aInStock ? -1 : 1;

          const aInTopGrid = topGridVisibleIds.has(String(a.id));
          const bInTopGrid = topGridVisibleIds.has(String(b.id));
          if (aInTopGrid !== bInTopGrid) return aInTopGrid ? 1 : -1;

          return (a.display_order || 0) - (b.display_order || 0);
        });

        const visibleItems = sortedForAisle.slice(0, 8);

        // Portada Editorial dedicada: solo se muestra si el comercio subió una portada en category_images
        const coverUrl = store?.category_images?.[catName] || null;


        // Miniaturas para la Tarjeta Portal: prioriza productos aún NO mostrados (#9, #10, #11)
        const unseenImages = sortedForAisle
          .slice(8)
          .map((p: any) => p.image_url)
          .filter(Boolean)
          .slice(0, 3);

        const portalPreviewImages =
          unseenImages.length > 0
            ? unseenImages
            : visibleItems
              .slice(-3)
              .map((p: any) => p.image_url)
              .filter(Boolean);

        return {
          name: catName,
          items: visibleItems,
          totalCount: catProducts.length,
          inStockCount: inStockProducts.length,
          coverUrl,
          portalPreviewImages,
          orderIdx
        };
      })
      .filter(Boolean) as {
        name: string;
        items: any[];
        totalCount: number;
        inStockCount: number;
        coverUrl: string | null;
        portalPreviewImages: string[];
        orderIdx: number;
      }[];

    const hasCustomOrder = Array.isArray(store?.categories_order) && store.categories_order.length > 0;
    if (!hasCustomOrder) {
      builtAisles.sort((a, b) => b.inStockCount - a.inStockCount || a.orderIdx - b.orderIdx);
    }

    return builtAisles.slice(0, 4);
  }, [showCategoryAisles, categories, products, paginatedProducts, store?.categories_order, store?.category_images]);

  // Directorio inferior ("Explora más categorías"): excluye las 4 categorías que ya tienen su propio pasillo arriba (R1: Opción A)
  const explorableCategories = useMemo(() => {
    const activeAisleNames = new Set(featuredCategoryAisles.map(a => a.name));
    const availableCats = categories.filter(
      c => c !== 'Todos' && c !== selectedCategory && !activeAisleNames.has(c)
    );

    const computed = availableCats.map(catName => {
      const catProducts = modeProducts.filter(p => normalizeCategory(p.category) === catName);
      if (catProducts.length === 0) return null;

      let coverUrl = null;
      let useSolidColor = false;

      if (store?.category_images && store.category_images[catName]) {
        coverUrl = store.category_images[catName];
      } else {
        const sortedProducts = [...catProducts].sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
        const productWithImage = sortedProducts.find(p => p.image_url);
        if (productWithImage) {
          coverUrl = productWithImage.image_url;
        } else {
          useSolidColor = true;
        }
      }

      return {
        name: catName,
        coverUrl,
        useSolidColor,
        count: catProducts.length
      };
    }).filter(Boolean);

    return computed;
  }, [categories, selectedCategory, modeProducts, store?.category_images, featuredCategoryAisles]);

  // Manejador de transición ultra-rápida al elegir una nueva categoría (Limpia búsquedas activas)
  const handleExploreCategory = (catName: string) => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedCategory(catName);
    setCurrentPage(1);
    if (catalogTopRef.current) {
      const y = catalogTopRef.current.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };
  // 💎 BÓVEDA DE MEMOIZACIÓN DEL CATÁLOGO: Hook en nivel superior para blindar la lista enlazada de React (Zero Error #300)
  const renderedProductGrid = useMemo(() => {
    return paginatedProducts.map((product: any, index: number) => {
      const pricing = getProductPricing(product)

      const variantStockSum = product.product_variants && product.product_variants.length > 0
        ? product.product_variants.reduce((acc: number, variant: any) => acc + (Number(variant.stock) || 0), 0)
        : null

      const isCompletelyOutOfStock = variantStockSum !== null ? variantStockSum <= 0 : (product.stock || 0) <= 0
      const totalStock = variantStockSum !== null ? variantStockSum : (product.stock || 0)
      const isCritical = totalStock > 0 && totalStock <= 3

      const productCard = (
        <ProductCard
          key={product.id}
          product={product}
          pricing={pricing}
          onOpen={handleOpenProduct}
          isOutOfStock={isCompletelyOutOfStock}
          index={index}
          isFavorite={favoriteIds.has(String(product.id))}
          isCriticalStock={isCritical}
          showTaxIndicator={showTaxInCatalog}
          taxPercentage={taxPercentage}
          cardStyle={activeTheme.layout?.card_style || 'standard'}
          mediaConfig={activeTheme.layout?.card_media} // 🚀 INYECTADO AQUÍ
        />
      )

      // 🚀 CONMUTACIÓN INTELIGENTE: Solo inyectamos el banner en el 4to producto si la tienda TIENE colecciones activas.
      // Si NO tiene colecciones activas, el banner ya se exhibe en posición protagonista justo debajo del Hero.
      const hasActiveCollections = Boolean(collections && collections.length > 0)
      const injectAfterIndex = paginatedProducts.length < 4 ? paginatedProducts.length - 1 : 3

      if (effectiveCatalogMode !== 'wholesale' && hasActiveCollections && index === injectAfterIndex && displayPromotions && displayPromotions.length > 0) {
        const hasMultiple = displayPromotions.length > 1

        return (
          <React.Fragment key={`promo-injection-${product.id}`}>
            {productCard}
            <div
              className="col-span-full w-full py-3 md:py-5 overflow-hidden min-w-0"
              onMouseEnter={() => { isCarouselPausedRef.current = true }}
              onMouseLeave={() => { isCarouselPausedRef.current = false }}
              onTouchStart={() => { isCarouselPausedRef.current = true }}
              onTouchEnd={() => { isCarouselPausedRef.current = false }}
            >
              <div
                ref={carouselRef}
                className="flex items-stretch overflow-x-auto snap-x snap-mandatory no-scrollbar w-full gap-3.5 sm:gap-4"
                style={{ scrollBehavior: 'smooth' }}
              >
                {displayPromotions.map((promo: any) => {
                  return (
                    <div
                      key={promo.id}
                      className={`shrink-0 snap-start flex flex-col transition-all ${hasMultiple
                        ? 'w-[88%] sm:w-[90%] md:w-[92%] lg:w-[94%]'
                        : 'w-full'
                        }`}
                    >
                      <PromotionBanner
                        promo={promo}
                        themeConfig={activeTheme}
                        isActive={false}
                        onToggle={() => {
                          const isSubdomain = typeof window !== 'undefined' &&
                            (window.location.host.startsWith(`${store.slug}.`) ||
                              (window.location.host.includes('.') && !window.location.host.startsWith('www.')))

                          const targetUrl = isSubdomain
                            ? `/promo/${promo.id}`
                            : `/${store.slug}/promo/${promo.id}`

                          router.push(targetUrl)
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          </React.Fragment>
        )
      }
      return productCard
    })
  }, [paginatedProducts, displayPromotions, collections, isBoutiqueMode, favoriteIds, showTaxInCatalog, taxPercentage, activeTheme, activeRate, store?.slug, router, getProductPricing, handleOpenProduct, effectiveCatalogMode])
  // ==========================================
  // 🎨 PINTADO PRINCIPAL DE LA TIENDA VIVA
  // ==========================================
  return (
    <div
      className="min-h-screen bg-[var(--pz-bg)] pb-8 selection:bg-[var(--pz-primary)] selection:text-[var(--pz-primary-text)]"
      style={{
        ...activeThemeVariables,
        fontFamily: 'var(--font-body, var(--font-inter), sans-serif)',
      }}
    >

      {/* 1. NOTIFICACIÓN DE COTIZACIÓN PENDIENTE (Hasta arriba de todo) */}
      <QuoteRecoveryBanner currentSlug={store.slug} />

      {/* 🚀 NOTIFICACIÓN FLOTANTE EDITORIAL: REGALO / GIVEAWAY (?add=ID) */}
      <AnimatePresence>
        {giftNotification?.show && (
          <motion.div
            initial={{ opacity: 0, y: -25, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -25, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="fixed top-4 inset-x-0 mx-auto z-[999999] max-w-[92vw] sm:max-w-md w-full px-2 pointer-events-auto"
          >
            <div
              className={`p-3 sm:p-3.5 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-center justify-between gap-3 ${giftNotification.type === 'success'
                ? 'bg-neutral-950/95 text-white border-neutral-800'
                : 'bg-white/95 text-neutral-950 border-neutral-200 shadow-lg'
                }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Icono animado con micro-pulso elástico */}
                <motion.div
                  initial={{ rotate: -20, scale: 0.7 }}
                  animate={{ rotate: [0, -10, 10, -5, 5, 0], scale: 1 }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${giftNotification.type === 'success'
                    ? 'bg-white/10 text-emerald-400 border border-white/10 shadow-2xs'
                    : 'bg-neutral-100 text-neutral-500 border border-neutral-200'
                    }`}
                >
                  <Gift size={16} strokeWidth={2} />
                </motion.div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-semibold tracking-tight truncate leading-tight">
                    {giftNotification.title}
                  </p>
                  <p
                    className={`text-[11px] truncate font-normal ${giftNotification.type === 'success' ? 'text-neutral-400' : 'text-neutral-500'
                      }`}
                  >
                    {giftNotification.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {giftNotification.type === 'success' && (
                  <button
                    type="button"
                    onClick={() => {
                      setGiftNotification(null);
                      document.dispatchEvent(new CustomEvent('toggleCartDrawer'));
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-neutral-100 text-neutral-950 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors active:scale-95 shadow-xs"
                  >
                    Bolsa
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGiftNotification(null)}
                  className="p-1.5 text-neutral-400 hover:text-white rounded-lg transition-colors active:scale-90"
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. BANNER DE CAMPAÑA FLASH AISLADO */}
      <FlashCampaignBanner isBoutiqueMode={isBoutiqueMode} expQuery={expQuery || null} />

      <StoreHeader
        layoutStyle={activeTheme.layout?.header_style || 'classic'}
        store={store}
        products={modeProducts}
        promotions={displayPromotions}
        activeRate={activeRate}
        isEur={isEur}
        search={search}
        setSearch={setSearch}
        categories={categories}
        selectedCategory={selectedCategory}
        setSelectedCategory={handleHeaderSelectCategory}
        isBoutiqueMode={isBoutiqueMode}
        exitBoutiqueMode={exitBoutiqueMode}
        currentUser={currentUser}
        orderHistory={orderHistory}
        hasItems={hasItems}
        totalItems={totalItems}
        cartControls={cartControls}
        setIsAuthModalOpen={setIsAuthModalOpen}
        setIsHistoryModalOpen={setIsHistoryModalOpen}
        setIsRateModalOpen={setIsRateModalOpen}
        isStickyVisible={isStickyVisible}
        categoryScrollRef={categoryScrollRef}
        handleCategoryScroll={handleCategoryScroll}
        dynamicMask={dynamicMask}
        scrollCategories={scrollCategories}
        onProfileClick={handleProfileClick}
      />







      <main className={`max-w-[1500px] mx-auto pt-6 md:pt-8 pb-24 ${activeTheme.layout?.card_style === 'modular_tech'
        ? 'px-2 md:px-8'
        : 'px-4 md:px-8'
        }`}>
        <>{/* 🚀 PORTAL MAYORISTA: SELECTOR + CABECERA UNIFICADA (Cero redundancia con CatalogToolbar) */}
          {canShowWholesalePortal && !selectedPromoData && !selectedCollectionData && !isBoutiqueMode && (
            <WholesalePortalBar
              catalogMode={effectiveCatalogMode}
              onModeChange={handleCatalogModeChange}
              config={wholesaleConfig}
              wholesaleCount={wholesaleEligibleCount}
              summary={liveWholesaleSummary}
              cardStyle={activeTheme.layout?.card_style || 'standard'}
              templateId={activeTheme.template_id || 'classic'}
              selectedCategory={selectedCategory}
              totalCount={standardProducts.length}
              sortBy={sortBy}
              onSortChange={(val) => setSortBy(val)}
              onResetCategory={() => {
                setSelectedCategory('Todos');
                setCurrentPage(1);
              }}
              showSort={standardProducts.length > 1 && debouncedSearch.trim() === ''}
              onOpenBag={() => document.dispatchEvent(new CustomEvent('toggleCartDrawer'))}
            />
          )}
          {/* 🚀 ESCAPARATE DEDICADO DE CAMPAÑA (AUTÓNOMO Y DESACOPLADO) */}
          {selectedPromoData && (
            <div id="promo-view-anchor" className="mb-10 animate-in fade-in duration-500">
              <PromotionShowroom
                promo={selectedPromoData}
                themeConfig={activeTheme}
                productCount={standardProducts.length}
                onExit={exitPromoMode}
              />
            </div>
          )}
          {/* 🚀 ESCAPARATE DE COLECCIÓN ACTIVA (SHOWROOM LOOKBOOK CON FALLBACK DE IDENTIDAD) */}
          {selectedCollectionData && (
            <div id="collection-view-anchor" className="mb-10 relative overflow-hidden rounded-[var(--radius-card)] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] animate-in fade-in duration-500">

              {/* Fondo con portada de colección o Watermark Monumental del logo de la tienda si no hay portada */}
              {selectedCollectionData.image_url ? (
                <div className="absolute inset-0 z-0 opacity-10 pointer-events-none">
                  <Image
                    src={getOptimizedUrl(selectedCollectionData.image_url)}
                    alt=""
                    fill
                    className="object-cover blur-md"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[var(--store-surface)] via-[var(--store-surface)]/90 to-transparent" />
                </div>
              ) : (activeTheme.layout?.logo_url || store?.logo_url) ? (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none select-none absolute right-4 top-1/2 -translate-y-1/2 w-[220px] md:w-[320px] h-[100px] md:h-[135px] z-0 ${isStoreDark
                      ? 'opacity-[0.12] grayscale contrast-125 brightness-125'
                      : 'opacity-[0.09] grayscale contrast-125'
                    }`}
                >
                  <Image
                    src={getOptimizedUrl(activeTheme.layout?.logo_url || store?.logo_url)}
                    alt=""
                    fill
                    quality={90}
                    sizes="320px"
                    className="object-contain object-right"
                  />
                </div>
              ) : null}

              <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl text-left">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-[var(--store-primary-text)] bg-[var(--store-primary)] px-2.5 py-0.5 rounded-full shadow-xs">
                      {selectedCollectionData.settings?.badge_text || "Curaduría Especial"}
                    </span>
                    <span className="text-xs font-mono font-medium text-[var(--store-surface-text)]">
                      {standardProducts.length} {standardProducts.length === 1 ? 'artículo en este drop' : 'artículos en este drop'}
                    </span>
                  </div>

                  <h2 className="text-2xl md:text-4xl font-black text-[var(--store-text-main)] tracking-tight leading-none pt-0.5">
                    {selectedCollectionData.name}
                  </h2>

                  {selectedCollectionData.description && (
                    <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed font-normal pt-1">
                      {selectedCollectionData.description}
                    </p>
                  )}
                </div>

                {/* Botón de Salida Rápida con Estilo de Pastilla */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveCollectionSlug(null);
                    setCurrentPage(1);
                    window.history.replaceState(null, '', pathname);
                    if (catalogTopRef.current) {
                      catalogTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                  className="px-4 py-2.5 rounded-[var(--radius-btn)] bg-[var(--store-bg)] border-[length:var(--border-width-ui)] border-[var(--store-border)] text-xs font-bold text-[var(--store-text-main)] hover:border-[var(--store-primary)] transition-all shrink-0 active:scale-95 shadow-xs flex items-center gap-2 group"
                >
                  <X size={14} className="group-hover:rotate-90 transition-transform duration-200" />
                  <span>Ver Catálogo General</span>
                </button>
              </div>
            </div>
          )}

          {/* 🚀 POSICIÓN PROTAGONISTA POST-HERO: COLECCIONES ACTIVAS O BANNERS DE PROMOCIÓN */}
          
          {effectiveCatalogMode !== 'wholesale' && (collections && collections.length > 0 ? (
            !selectedCollectionData && !debouncedSearch && (
              <section className="mb-14 animate-in fade-in">
                <div className="flex items-end justify-between mb-5 px-1">
                  <div className="flex flex-col text-left">
                    <h2 className={`text-xl md:text-2xl tracking-tight text-[var(--store-text-main)] ${activeTheme.template_id === 'hardware_dense' ? 'font-mono font-bold uppercase' : 'font-semibold'
                      }`}>
                      Colecciones Destacadas
                    </h2>
                  </div>
                </div>

                <div className="flex gap-4 md:gap-6 overflow-x-auto no-scrollbar pb-6 snap-x snap-mandatory scroll-px-4 md:scroll-px-8 items-stretch">
                  {collections.map((col: any, idx: number) => (
                    <CollectionCard
                      key={col.id}
                      index={idx}
                      collection={col}
                      products={products}
                      themeConfig={activeTheme}
                      onClick={() => {
                        setActiveCollectionSlug(col.slug)
                        setSelectedCategory('Todos')
                        setCurrentPage(1)
                        window.history.replaceState(null, '', `${pathname}?c=${col.slug}`)

                        setTimeout(() => {
                          const anchor = document.getElementById('collection-view-anchor') || catalogTopRef.current
                          if (anchor) {
                            const yOffset = -130
                            const y = anchor.getBoundingClientRect().top + window.scrollY + yOffset
                            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
                          }
                        }, 60)
                      }}
                    />
                  ))}
                </div>
              </section>
            )
          ) : (
            /* 💎 SI LA TIENDA NO TIENE COLECCIONES ACTIVAS: El Banner de Promociones sube justo debajo del Hero */
            displayPromotions && displayPromotions.length > 0 && !selectedPromoData && !selectedCollectionData && !debouncedSearch && (
              <section
                className="mb-10 md:mb-12 w-full overflow-hidden min-w-0 animate-in fade-in duration-500"
                onMouseEnter={() => { isCarouselPausedRef.current = true }}
                onMouseLeave={() => { isCarouselPausedRef.current = false }}
                onTouchStart={() => { isCarouselPausedRef.current = true }}
                onTouchEnd={() => { isCarouselPausedRef.current = false }}
              >
                <div
                  ref={carouselRef}
                  className="flex items-stretch overflow-x-auto snap-x snap-mandatory no-scrollbar w-full gap-3.5 sm:gap-4"
                  style={{ scrollBehavior: 'smooth' }}
                >
                  {displayPromotions.map((promo: any) => {
                    const hasMultiple = displayPromotions.length > 1
                    return (
                      <div
                        key={`hero-promo-${promo.id}`}
                        className={`shrink-0 snap-start flex flex-col transition-all ${hasMultiple
                          ? 'w-[88%] sm:w-[90%] md:w-[92%] lg:w-[94%]'
                          : 'w-full'
                          }`}
                      >
                        <PromotionBanner
                          promo={promo}
                          themeConfig={activeTheme}
                          isActive={false}
                          onToggle={() => {
                            const isSubdomain = typeof window !== 'undefined' &&
                              (window.location.host.startsWith(`${store.slug}.`) ||
                                (window.location.host.includes('.') && !window.location.host.startsWith('www.')))

                            const targetUrl = isSubdomain
                              ? `/promo/${promo.id}`
                              : `/${store.slug}/promo/${promo.id}`

                            router.push(targetUrl)
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
              </section>
            )
      
      ))}

          {/* 🚀 ESCAPARATE EDITORIAL (Lo más vendido - Agnóstico) */}
          {featuredProducts.length > 0 && !debouncedSearch && !isBoutiqueMode && (
            <section id="bestsellers-section" className="mb-12 md:mb-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className={`flex items-end justify-between mb-6 px-1 ${activeTheme.layout?.card_style === 'dense_hardware' ? 'pb-2' : ''}`}>
                {activeTheme.layout?.card_style === 'dense_hardware' ? (
                  <div className="flex flex-col">
                    <span className="text-[10px] font-mono font-bold text-[var(--store-surface-text)] uppercase tracking-widest mb-1">Selección Destacada</span>
                    <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-[var(--store-text-main)] uppercase">Lo más vendido</h2>
                  </div>
                ) : (
                  <div>
                    <h2 className="text-2xl md:text-3xl font-medium tracking-tighter text-[var(--store-text-main)]">Lo más vendido</h2>
                  </div>
                )}
              </div>

              {/* 🚀 SE CAMBIA 'group' A 'group/featured' PARA ELIMINAR LA COLISIÓN CON LOS CARRITOS */}
              <div className="relative group/featured">

                {/* 🚀 BOTÓN IZQUIERDO (Clean Look Apple Style - Control de Hover de Hardware) */}
                <button
                  onClick={() => scrollFeatured('left')}
                  className={`hidden md:flex absolute top-1/2 -translate-y-[calc(50%+12px)] -left-4 lg:-left-6 z-10 w-12 h-12 items-center justify-center rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] bg-[var(--store-surface)]/85 backdrop-blur-xl border border-[var(--store-border)]/60 text-[var(--store-text-main)] shadow-[0_15px_35px_-5px_rgba(0,0,0,0.2)] hover:scale-105 active:scale-95 transition-all md:opacity-0 md:group-hover/featured:opacity-100 ${featuredScrollStatus.left ? 'pointer-events-auto scale-100' : 'md:!opacity-0 pointer-events-none scale-95'
                    }`}
                  aria-label="Anterior"
                >
                  <ChevronLeft size={24} strokeWidth={2.5} className="-ml-0.5" />
                </button>

                <div
                  ref={featuredCarouselRef}
                  onScroll={checkFeaturedScrollStatus}
                  className="flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-6 -mx-4 px-4 md:-mx-8 md:px-8 snap-x snap-mandatory scroll-px-4 md:scroll-px-8 scroll-smooth items-stretch"
                >
                  {featuredProducts.map((product: any, idx: number) => {
                    const pricing = getProductPricing(product)
                    const isCompletelyOutOfStock = product.product_variants && product.product_variants.length > 0
                      ? product.product_variants.reduce((acc: number, variant: any) => acc + (variant.stock || 0), 0) <= 0
                      : (product.stock || 0) <= 0;

                    return (
                      <div key={`feat-${product.id}`} className="w-[220px] sm:w-[240px] md:w-[260px] lg:w-[280px] shrink-0 snap-start flex">
                        <ProductCard
                          product={product}
                          pricing={pricing}
                          onOpen={handleOpenProduct}
                          isOutOfStock={isCompletelyOutOfStock}
                          index={idx}
                          isFavorite={favoriteIds.has(String(product.id))}
                          showTaxIndicator={showTaxInCatalog}
                          taxPercentage={taxPercentage}
                          cardStyle={activeTheme.layout?.card_style || 'standard'}
                          isFeatured={true} // 🚀 INYECCIÓN DEL PROP PARA DISEÑO ESPECIAL
                          mediaConfig={activeTheme.layout?.card_media} // 🚀 INYECTADO AQUÍ
                        />
                      </div>
                    )
                  })}
                </div>

                {/* 🚀 BOTÓN DERECHO (Clean Look Apple Style - Control de Hover de Hardware) */}
                <button
                  onClick={() => scrollFeatured('right')}
                  className={`hidden md:flex absolute top-1/2 -translate-y-[calc(50%+12px)] -right-4 lg:-right-6 z-10 w-12 h-12 items-center justify-center rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] bg-[var(--store-surface)]/85 backdrop-blur-xl border border-[var(--store-border)]/60 text-[var(--store-text-main)] shadow-[0_15px_35px_-5px_rgba(0,0,0,0.2)] hover:scale-105 active:scale-95 transition-all md:opacity-0 md:group-hover/featured:opacity-100 ${featuredScrollStatus.right || !featuredScrollStatus.left ? 'pointer-events-auto scale-100' : 'md:!opacity-0 pointer-events-none scale-95'
                    }`}
                  aria-label="Siguiente"
                >
                  <ChevronRight size={24} strokeWidth={2.5} className="-mr-0.5" />
                </button>

              </div>
            </section>
          )}

          {/* 🚀 ANCLAJE DE SCROLL INVISIBLE */}
          <div id="catalog-grid-start" ref={catalogTopRef} className="w-full h-px mt-2"></div>

          {/* 🚀 BARRA CONTEXTUAL DE BÚSQUEDA ACTIVA CON CTA DE RETORNO */}
          {debouncedSearch.trim() !== '' && standardProducts.length > 0 && (
            <div className="mb-6 p-3.5 sm:px-5 sm:py-4 rounded-[var(--radius-card)] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[var(--store-bg)] border border-[var(--store-border)]/60 flex items-center justify-center shrink-0 text-[var(--store-text-main)]">
                  <Search size={14} strokeWidth={2.5} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[var(--store-text-main)] truncate">
                    Resultados para &quot;{debouncedSearch}&quot;
                  </p>
                  <p className="text-[10px] font-mono tabular-nums font-medium text-[var(--store-surface-text)]">
                    {standardProducts.length} {standardProducts.length === 1 ? 'producto encontrado' : 'productos encontrados'}
                    {selectedCategory !== 'Todos' ? ` en ${selectedCategory}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setSelectedCategory('Todos');
                  setCurrentPage(1);
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-[var(--radius-btn)] bg-[var(--store-primary)] text-[var(--store-primary-text)] text-[11px] font-bold uppercase tracking-wider hover:opacity-90 transition-all shrink-0 active:scale-95 shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <X size={14} strokeWidth={2.5} />
                <span>Ver todo el catálogo</span>
              </button>
            </div>
          )}

        {/* 🚀 CABECERA EDITORIAL DEL CATÁLOGO (Se oculta en Mayorista porque ya vive integrada arriba) */}
          {standardProducts.length > 0 &&
            debouncedSearch.trim() === '' &&
            !(canShowWholesalePortal && effectiveCatalogMode === 'wholesale' && !selectedPromoData && !selectedCollectionData && !isBoutiqueMode) && (
            <CatalogToolbar
              selectedCategory={selectedCategory}
              totalCount={standardProducts.length}
              sortBy={sortBy}
              onSortChange={(val) => setSortBy(val)}
              onResetCategory={() => {
                setSelectedCategory('Todos');
                setCurrentPage(1);
              }}
              isBoutiqueMode={isBoutiqueMode}
              cardStyle={activeTheme.layout?.card_style || 'standard'}
              templateId={activeTheme.template_id || 'classic'}
              customTitle={null}
            />
          )}

          {/* 🚀 ENRUTADOR DE ESTADO (VACÍO VS CATÁLOGO - 100% AGNÓSTICO) */}
          {standardProducts.length === 0 ? (
            <div className="w-full py-10 md:py-14 space-y-12 animate-in fade-in duration-500">
              {/* 1. Cabecera Empática y Guía de Retorno */}
              <div className="max-w-xl mx-auto text-center space-y-4 px-4">
                <h3
                  className={`text-xl md:text-2xl text-[var(--store-text-main)] tracking-tight ${activeTheme.layout?.card_style === 'editorial'
                      ? 'font-heading font-normal text-2xl md:text-3xl'
                      : activeTheme.layout?.card_style === 'brutalist' || activeTheme.layout?.card_style === 'dense_hardware'
                        ? 'font-mono font-bold uppercase'
                        : 'font-semibold'
                    }`}
                >
                  {debouncedSearch.trim()
                    ? `No encontramos coincidencias exactas para “${debouncedSearch}”`
                    : 'No hay artículos disponibles en esta selección'}
                </h3>

                <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed">
                  No te preocupes, puedes explorar nuestras colecciones principales a continuación o recorrer nuestras recomendaciones destacadas del catálogo.
                </p>

                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setSelectedCategory('Todos');
                      setCurrentPage(1);
                    }}
                    className="px-7 py-3 rounded-[var(--radius-btn)] bg-[var(--store-primary)] text-[var(--store-primary-text)] text-xs font-semibold tracking-wide hover:opacity-90 transition-all active:scale-95 cursor-pointer"
                  >
                    Explorar todo el catálogo
                  </button>
                </div>
              </div>

              {/* 2. Categorías Sugeridas con Imagen y Capa Oscura Semitransparente */}
              {explorableCategories.length > 0 && (
                <div className="space-y-4">
                  <div className="text-center">
                    <h4 className="text-xs md:text-sm font-semibold uppercase tracking-widest text-[var(--store-surface-text)]">
                      Explora por categoría
                    </h4>
                  </div>

                  <div className="flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory justify-start md:justify-center">
                    {explorableCategories.slice(0, 5).map((cat: any) => (
                      <button
                        key={`recovery-cat-${cat.name}`}
                        type="button"
                        onClick={() => handleExploreCategory(cat.name)}
                        className="group relative shrink-0 w-[170px] h-[185px] md:w-[215px] md:h-[230px] rounded-[var(--radius-card)] overflow-hidden snap-start flex flex-col justify-end p-4 text-left active:scale-95 transition-transform duration-300 border border-[var(--store-border)]/40 cursor-pointer"
                        style={{ backgroundColor: 'var(--store-primary)' }}
                      >
                        {!cat.useSolidColor && cat.coverUrl && (
                          <Image
                            src={getOptimizedUrl(cat.coverUrl)}
                            alt={cat.name}
                            fill
                            sizes="220px"
                            className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                          />
                        )}
                        {/* Capa oscura semitransparente para máximo contraste de la categoría */}
                        <div className="absolute inset-0 bg-black/50 group-hover:bg-black/40 transition-colors duration-300" />

                        <div className="relative z-10 w-full">
                          <span className="block font-semibold tracking-tight text-white text-base md:text-lg leading-tight truncate">
                            {cat.name}
                          </span>
                          <span className="text-[10px] font-mono text-white/85 uppercase tracking-wider mt-1 block">
                            {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Selección de Productos Destacados / Recomendados para no dejar al usuario con las manos vacías */}
              {products.length > 0 && (
                <div className="pt-6 border-t border-[var(--store-border)]/35 space-y-5">
                  <div className="flex items-baseline justify-between">
                    <h4 className="text-base md:text-xl font-semibold tracking-tight text-[var(--store-text-main)]">
                      Sugerencias destacadas del catálogo
                    </h4>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 md:gap-6">
                    {products
                      .filter((p: any) => p.is_featured || Number(p.stock || 0) > 0)
                      .slice(0, 4)
                      .map((product: any, idx: number) => {
                        const pricing = getProductPricing(product);
                        const variantStockSum =
                          product.product_variants && product.product_variants.length > 0
                            ? product.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0)
                            : null;
                        const totalStock = variantStockSum !== null ? variantStockSum : (product.stock || 0);

                        return (
                          <ProductCard
                            key={`recovery-prod-${product.id}`}
                            product={product}
                            pricing={pricing}
                            onOpen={handleOpenProduct}
                            isOutOfStock={totalStock <= 0}
                            index={idx}
                            isFavorite={favoriteIds.has(String(product.id))}
                            isCriticalStock={totalStock > 0 && totalStock <= 3}
                            showTaxIndicator={showTaxInCatalog}
                            taxPercentage={taxPercentage}
                            cardStyle={activeTheme.layout?.card_style || 'standard'}
                            mediaConfig={activeTheme.layout?.card_media}
                          />
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className={`grid grid-flow-dense min-h-[40vh] ${activeTheme.layout?.card_style === 'dense_hardware'
              ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 md:gap-3.5'
              : activeTheme.layout?.card_style === 'editorial'
                ? 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-8 md:gap-x-7 md:gap-y-12'
                : activeTheme.layout?.card_style === 'modular_tech'
                  ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 md:gap-6 lg:gap-8'
                  : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-6 lg:gap-8'
              }`}>
              {renderedProductGrid}
            </div>
          )}

          {/* 🚀 CONTROLES DE PAGINACIÓN PREMIUM */}
          {totalPages > 1 && (
            <div className="mt-14 mb-4 flex items-center justify-center gap-1.5 md:gap-2">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-2 md:px-4 md:py-2 flex items-center justify-center rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] text-[11px] md:text-xs font-bold tracking-widest uppercase transition-all duration-300 disabled:opacity-30 disabled:pointer-events-none text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:bg-[var(--store-surface)] active:scale-95"
              >
                <ChevronLeft size={16} strokeWidth={2.5} className="md:mr-1" />
                <span className="hidden md:inline">Ant</span>
              </button>

              <div className="flex items-center gap-1 md:gap-1.5">
                {getPaginationRange().map((page, idx) => (
                  page === "..." ? (
                    <span key={`dots-${idx}`} className="w-6 md:w-8 flex justify-center text-[var(--store-surface-text)] text-xs font-bold tracking-widest select-none">...</span>
                  ) : (
                    <button
                      key={page}
                      onClick={() => handlePageChange(page as number)}
                      className={`w-8 h-8 md:w-9 md:h-9 flex items-center justify-center rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] text-[11px] md:text-xs font-bold transition-all duration-300 active:scale-95 ${currentPage === page
                        ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)]'
                        : 'bg-transparent text-[var(--store-text-main)] hover:bg-[var(--store-surface)] border-[var(--store-border)]/60 hover:border-[var(--store-border)]/50'
                        }`}
                    >
                      {page}
                    </button>
                  )
                ))}
              </div>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-2 md:px-4 md:py-2 flex items-center justify-center rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] text-[11px] md:text-xs font-bold tracking-widest uppercase transition-all duration-300 disabled:opacity-30 disabled:pointer-events-none text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:bg-[var(--store-surface)] active:scale-95"
              >
                <span className="hidden md:inline">Sig</span>
                <ChevronRight size={16} strokeWidth={2.5} className="md:ml-1" />
              </button>
            </div>
          )}

          {/* 💎 BOTÓN DE RETORNO AL CATÁLOGO GENERAL AL FINALIZAR UNA CATEGORÍA (Sin Íconos, Mobile & Desktop) */}
          {selectedCategory !== 'Todos' && standardProducts.length > 0 && (
            <div className="mt-10 md:mt-12 mb-2 flex justify-center">
              <button
                type="button"
                onClick={() => handleExploreCategory('Todos')}
                className={`w-full sm:w-auto min-w-[220px] px-8 py-3.5 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-border)] bg-[var(--store-surface)] hover:bg-[var(--store-primary)] text-[var(--store-text-main)] hover:text-[var(--store-primary-text)] hover:border-[var(--store-primary)] shadow-[var(--shadow-ui)] transition-all duration-300 active:scale-[0.98] cursor-pointer text-center ${activeTheme.layout?.card_style === 'dense_hardware' || activeTheme.layout?.card_style === 'brutalist'
                    ? 'font-mono text-xs font-bold uppercase tracking-widest'
                    : activeTheme.layout?.card_style === 'editorial'
                      ? 'text-[11px] font-semibold uppercase tracking-[0.2em]'
                      : 'text-xs md:text-sm font-semibold tracking-wide'
                  }`}
              >
                Ver todo el catálogo
              </button>
            </div>
          )}

          {/* 💎 PASILLOS EN CARRUSEL DE LAS 4 CATEGORÍAS DESTACADAS (Enfoque A: Alternancia Editorial) */}
          {featuredCategoryAisles.length > 0 && (
            <div className="mt-12 md:mt-16 space-y-10 md:space-y-14">
              {featuredCategoryAisles.map((aisle, aisleIdx) => (
                <CategoryProductAisle
                  key={`category-aisle-${aisle.name}`}
                  categoryName={aisle.name}
                  items={aisle.items}
                  totalCount={aisle.totalCount}
                  coverUrl={aisle.coverUrl}
                  portalPreviewImages={aisle.portalPreviewImages}
                  showAnchorCard={aisleIdx % 2 === 0 && Boolean(aisle.coverUrl)}
                  onExploreCategory={handleExploreCategory}
                  onOpenProduct={handleOpenProduct}
                  getProductPricing={getProductPricing}
                  favoriteIds={favoriteIds}
                  showTaxInCatalog={showTaxInCatalog}
                  taxPercentage={taxPercentage}
                  cardStyle={activeTheme.layout?.card_style || 'standard'}
                  mediaConfig={activeTheme.layout?.card_media}
                />
              ))}
            </div>
          )}

          {/* ========================================== */}
          {/* 💎 COMPONENTE: BOTTOM NAVIGATION GRID (Centrado Dinámico, Scrim 3 Paradas, 4:5 y Controles Condicionales) */}
          {/* ========================================== */}
          {explorableCategories.length > 0 && (
            <div className="mt-12 md:mt-16 pt-10 md:pt-12 border-t border-[var(--store-border)]/40 w-full animate-in fade-in duration-500">

              {activeTheme.layout?.card_style === 'dense_hardware' ? (
                <>
                  <div className="flex flex-col items-center justify-center text-center mb-6 md:mb-8 pb-3.5 border-b border-[var(--store-border)]/60">
                    <h3 className="font-mono text-lg md:text-2xl font-bold tracking-tight text-[var(--store-text-main)] uppercase">
                      Explora más categorías
                    </h3>
                  </div>
                  <div
                    ref={exploreCarouselRef}
                    onScroll={checkExploreScrollStatus}
                    className={`flex gap-3 md:gap-4 overflow-x-auto no-scrollbar pb-4 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory scroll-smooth ${!exploreScrollStatus.hasOverflow ? 'justify-center' : 'justify-start'
                      }`}
                  >
                    {explorableCategories.map((cat: any) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => handleExploreCategory(cat.name)}
                        className="group relative shrink-0 w-[48vw] max-w-[190px] sm:w-[190px] md:w-[224px] aspect-[4/5] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] hover:border-[var(--store-text-main)] transition-all duration-300 active:scale-[0.985] text-left shadow-[var(--shadow-ui)] rounded-[var(--radius-card)] overflow-hidden snap-start flex flex-col justify-end cursor-pointer"
                      >
                        {cat.coverUrl && !cat.useSolidColor ? (
                          <Image
                            src={getOptimizedUrl(cat.coverUrl)}
                            alt={cat.name}
                            fill
                            sizes="(max-width: 768px) 200px, 240px"
                            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-[var(--store-surface)]" />
                        )}
                        <div
                          aria-hidden="true"
                          style={{
                            background:
                              'linear-gradient(to top, rgba(0,0,0,0.74) 0%, rgba(0,0,0,0.24) 46%, rgba(0,0,0,0.03) 100%)',
                            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.07)'
                          }}
                          className="absolute inset-0 pointer-events-none"
                        />
                        <div className="relative z-10 p-4 w-full flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5">
                          <span className="font-mono font-bold text-xs md:text-sm text-white uppercase tracking-wide truncate">
                            {cat.name}
                          </span>
                          <span className="font-mono text-[10px] text-white/80 mt-1">
                            {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              ) : activeTheme.layout?.card_style === 'editorial' ? (
                <>
                  {/* MINIMAL LUXURY: Conserva su proporción 3:4 intacta con refinamiento óptico */}
                  <div className="flex flex-col items-center text-center mb-8 md:mb-10">
                    <h3 className="text-2xl md:text-4xl font-normal tracking-tight text-[var(--store-text-main)] font-heading">
                      Explora más categorías
                    </h3>
                  </div>
                  <div
                    ref={exploreCarouselRef}
                    onScroll={checkExploreScrollStatus}
                    className={`flex gap-4 md:gap-6 overflow-x-auto no-scrollbar pb-5 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory scroll-smooth ${!exploreScrollStatus.hasOverflow ? 'justify-center' : 'justify-start'
                      }`}
                  >
                    {explorableCategories.map((cat: any) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => handleExploreCategory(cat.name)}
                        className="group relative shrink-0 w-[220px] md:w-[300px] aspect-[3/4] overflow-hidden snap-start flex flex-col justify-center items-center text-center active:scale-[0.985] transition-transform duration-500 rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/30 shadow-[var(--shadow-ui)] cursor-pointer"
                      >
                        {cat.coverUrl && !cat.useSolidColor ? (
                          <Image
                            src={getOptimizedUrl(cat.coverUrl)}
                            alt={cat.name}
                            fill
                            sizes="300px"
                            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-[var(--store-surface)]" />
                        )}
                        <div
                          aria-hidden="true"
                          style={{
                            background:
                              'linear-gradient(to top, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.12) 100%)',
                            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)'
                          }}
                          className="absolute inset-0 pointer-events-none transition-opacity duration-500 group-hover:opacity-90"
                        />
                        <div className="relative z-10 p-6 w-full flex flex-col items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5">
                          <span className="block font-heading font-normal text-white text-2xl md:text-3xl tracking-wide mb-2">
                            {cat.name}
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/90 border-b border-white/40 group-hover:border-white pb-1 transition-colors">
                            {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              ) : activeTheme.layout?.card_style === 'brutalist' ? (
                <>
                  <div className="flex flex-col items-center justify-center text-center mb-6 md:mb-8 pb-3.5 border-b border-[var(--store-border)]/45">
                    <h3 className="text-lg md:text-2xl font-black tracking-tight text-[var(--store-text-main)] uppercase">
                      Explora más categorías
                    </h3>
                  </div>
                  <div
                    ref={exploreCarouselRef}
                    onScroll={checkExploreScrollStatus}
                    className={`flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-5 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory scroll-smooth ${!exploreScrollStatus.hasOverflow ? 'justify-center' : 'justify-start'
                      }`}
                  >
                    {explorableCategories.map((cat: any) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => handleExploreCategory(cat.name)}
                        className="group relative shrink-0 w-[50vw] max-w-[190px] sm:w-[190px] md:w-[228px] aspect-[4/5] rounded-[var(--radius-card)] border border-[var(--store-border)]/65 hover:border-[var(--store-text-main)] overflow-hidden snap-start flex flex-col justify-end p-4 md:p-5 text-left active:scale-[0.985] transition-all duration-300 bg-[var(--store-surface)] cursor-pointer"
                      >
                        {!cat.useSolidColor && cat.coverUrl ? (
                          <Image
                            src={getOptimizedUrl(cat.coverUrl)}
                            alt={cat.name}
                            fill
                            sizes="(max-width: 768px) 200px, 240px"
                            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-[var(--store-surface)]" />
                        )}
                        <div
                          aria-hidden="true"
                          style={{
                            background:
                              'linear-gradient(to top, rgba(0,0,0,0.74) 0%, rgba(0,0,0,0.22) 45%, rgba(0,0,0,0.03) 100%)',
                            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.10)'
                          }}
                          className="absolute inset-0 pointer-events-none"
                        />

                        <div className="relative z-10 w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5">
                          <span className="block font-bold tracking-tight text-white text-base md:text-lg leading-tight uppercase truncate">
                            {cat.name}
                          </span>
                          <span className="text-[10px] font-mono text-white/80 uppercase tracking-wider block mt-1">
                            {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col items-center justify-center text-center mb-6 md:mb-8">
                    <h3 className="text-lg md:text-2xl font-semibold tracking-tight text-[var(--store-text-main)] uppercase">
                      Explora más categorías
                    </h3>
                  </div>
                  <div
                    ref={exploreCarouselRef}
                    onScroll={checkExploreScrollStatus}
                    className={`flex gap-3.5 md:gap-5 overflow-x-auto no-scrollbar pb-5 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory scroll-smooth ${!exploreScrollStatus.hasOverflow ? 'justify-center' : 'justify-start'
                      }`}
                  >
                    {explorableCategories.map((cat: any) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => handleExploreCategory(cat.name)}
                        className="group relative shrink-0 w-[50vw] max-w-[188px] sm:w-[188px] md:w-[224px] aspect-[4/5] rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] overflow-hidden snap-start flex flex-col justify-end text-left active:scale-[0.985] transition-transform duration-300 border border-[var(--store-border)]/35 cursor-pointer"
                        style={{ backgroundColor: cat.useSolidColor ? 'var(--store-primary)' : 'var(--store-surface)' }}
                      >
                        {!cat.useSolidColor && cat.coverUrl && (
                          <Image
                            src={getOptimizedUrl(cat.coverUrl)}
                            alt={cat.name}
                            fill
                            sizes="(max-width: 768px) 200px, 240px"
                            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            loading="lazy"
                          />
                        )}
                        {!cat.useSolidColor && (
                          <div
                            aria-hidden="true"
                            style={{
                              background:
                                'linear-gradient(to top, rgba(0,0,0,0.70) 0%, rgba(0,0,0,0.22) 44%, rgba(0,0,0,0.03) 100%)',
                              boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.06)'
                            }}
                            className="absolute inset-0 pointer-events-none rounded-[var(--radius-card)]"
                          />
                        )}
                        <div className="relative z-10 p-4 md:p-5 w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5">
                          <span
                            className={`block font-semibold tracking-tight leading-tight line-clamp-1 ${cat.useSolidColor
                                ? 'text-[var(--store-primary-text)] text-lg md:text-xl'
                                : 'text-white text-base md:text-xl'
                              }`}
                          >
                            {cat.name}
                          </span>
                          <span
                            className={`text-[10px] md:text-[11px] font-medium uppercase tracking-widest mt-1.5 block opacity-90 ${cat.useSolidColor
                                ? 'text-[var(--store-primary-text)]/80'
                                : 'text-white/85'
                              }`}
                          >
                            {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* 💎 CONTROLES CONDICIONALES: Solo aparecen cuando existe desbordamiento horizontal real */}
              {exploreScrollStatus.hasOverflow && (
                <>
                  {/* Desktop: Flechas Minimalistas Centradas */}
                  <div className="mt-2 hidden md:flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => scrollExploreCategories('left')}
                      disabled={!exploreScrollStatus.left}
                      aria-label="Desplazar categorías a la izquierda"
                      className="w-9 h-9 rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/70 text-[var(--store-text-main)] flex items-center justify-center transition-all duration-200 hover:border-[var(--store-text-main)] active:scale-90 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronLeft size={15} strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      onClick={() => scrollExploreCategories('right')}
                      disabled={!exploreScrollStatus.right}
                      aria-label="Desplazar categorías a la derecha"
                      className="w-9 h-9 rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/70 text-[var(--store-text-main)] flex items-center justify-center transition-all duration-200 hover:border-[var(--store-text-main)] active:scale-90 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronRight size={15} strokeWidth={1.75} />
                    </button>
                  </div>

                  {/* Mobile: Barra de Progreso Hairline de 1.5px sincronizada en GPU */}
                  <div className="mt-1.5 flex justify-center md:hidden" aria-hidden="true">
                    <div className="w-28 h-[1.5px] bg-[var(--store-border)]/45 rounded-full overflow-hidden relative">
                      <div
                        ref={exploreProgressThumbRef}
                        className="h-full bg-[var(--store-text-main)]/80 rounded-full will-change-transform"
                        style={{ width: '35%', transform: 'translate3d(0%, 0, 0)' }}
                      />
                    </div>
                  </div>
                </>
              )}

            </div>
          )}
        </>

        {/* 🚀 MODAL CLEAN LOOK DE AFILIADO */}
        <AnimatePresence>
          {showPromoModal && affiliateCode && (
            <motion.div
              initial={{ opacity: 0, y: -50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="fixed top-4 left-0 right-0 z-[100] flex justify-center px-4 pointer-events-none"
            >
              <div className="bg-[var(--store-surface)] text-[var(--store-text-main)] px-5 py-4 rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] flex items-center gap-4 max-w-sm w-full pointer-events-auto">
                <div className="bg-[var(--store-incentive)]/15 text-[var(--store-incentive)] p-2 rounded-full shrink-0">
                  <Tag size={20} />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest mb-0.5">Beneficio Activado</p>
                  <p className="text-sm font-black leading-tight">
                    Descuento aplicado con el código <span className="text-[var(--store-incentive)]">{affiliateCode.toUpperCase()}</span>
                  </p>
                </div>
                <button onClick={() => setShowPromoModal(false)} className="text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors shrink-0">
                  <X size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </main>

      {/* ========================================================================= */}
      {/* 💎 FOOTER ARQUITECTÓNICO ABIERTO (Cero Cajas, Logos Reales & Hilos Finos) */}
      {/* ========================================================================= */}
      {(() => {
        const sc = store?.shipping_config || {};
        const sm = sc.methods || {};
        const pc = store?.payment_config || {};
        const isFormalTax = store?.fiscal_profile && store.fiscal_profile !== 'informal';
        const isMonoTheme = activeTheme.layout?.card_style === 'brutalist' || activeTheme.layout?.card_style === 'dense_hardware';
        const isLuxuryTheme = activeTheme.layout?.card_style === 'editorial';

        // 1. Métodos de Pago Activos con su Logo Oficial de Checkout
        const activePayments: { label: string; icon: string }[] = [];
        if (pc.pago_movil?.active || pc.skylink?.active || pc.pago_flash?.active) {
          activePayments.push({ label: 'Pago Móvil', icon: 'fluent:phone-checkmark-24-regular' });
        }
        if (pc.zelle?.active) activePayments.push({ label: 'Zelle', icon: 'simple-icons:zelle' });
        if (pc.binance?.active) activePayments.push({ label: 'Binance', icon: 'simple-icons:binance' });
        if (pc.cash?.active) activePayments.push({ label: 'Efectivo', icon: 'bi:cash' });
        if (pc.transferencia?.active) activePayments.push({ label: 'Transferencia', icon: 'ph:bank-bold' });
        if (pc.zinli?.active) activePayments.push({ label: 'Zinli', icon: 'mdi:wallet-bifold' });
        if (pc.wally?.active) activePayments.push({ label: 'Wally', icon: 'solar:wallet-bold' });
        if (pc.paypal?.active) activePayments.push({ label: 'PayPal', icon: 'simple-icons:paypal' });

        // 2. Opciones de Entrega Activas (Lectura resiliente en .methods y raíz)
        const hasPickup = Boolean(sm.pickup ?? sc.pickup);
        const hasLocalDelivery = Boolean(sm.delivery ?? sc.delivery);
        const hasMrw = Boolean(sm.mrw ?? sm.MRW ?? sc.mrw ?? sc.MRW);
        const hasZoom = Boolean(sm.zoom ?? sm.ZOOM ?? sc.zoom ?? sc.ZOOM);
        const hasTealca = Boolean(sm.tealca ?? sm.TEALCA ?? sc.tealca ?? sc.TEALCA);
        const hasAnyShipping = hasPickup || hasLocalDelivery || hasMrw || hasZoom || hasTealca;

        const physicalAddress = sc.main_address?.trim() || (Array.isArray(sc.pickup_locations) && sc.pickup_locations[0]?.trim()) || (isFormalTax ? store?.fiscal_address?.trim() : '');
        const cleanPhone = (store?.phone || '').replace(/\D/g, '');
        const footerLogoUrl = activeTheme.layout?.logo_url || store?.logo_url || '';
        const isPngLogo = activeTheme.layout?.logo_type === 'png_transparent';
        const hasAnyRealFooterData =
          activePayments.length > 0 ||
          hasAnyShipping ||
          Boolean(physicalAddress) ||
          Boolean(cleanPhone) ||
          Boolean(footerLogoUrl) ||
          Boolean(isFormalTax && (store?.legal_name || store?.legal_id));

        if (!hasAnyRealFooterData) return null;

        return (
          <footer className="w-full border-t border-[var(--store-border)]/40 mt-12">
            <div className="max-w-[1500px] mx-auto px-4 md:px-8">
              <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--store-border)]/35">

                {/* COLUMNA 1: IDENTIDAD CON GHOST WATERMARK ASIMÉTRICO, TASA BCV, UBICACIÓN Y CONTACTO */}
                <div className="relative overflow-hidden md:col-span-5 py-8 md:py-10 md:pr-8">

                  {/* 💎 WATERMARK MONUMENTAL DE IDENTIDAD (Alta Nitidez Retina y Escala Editorial) */}
                  {footerLogoUrl && (
                    <div
                      aria-hidden="true"
                      style={
                        !isPngLogo
                          ? {
                            WebkitMaskImage:
                              'radial-gradient(circle at 50% 50%, black 30%, transparent 75%)',
                            maskImage:
                              'radial-gradient(circle at 50% 50%, black 30%, transparent 75%)'
                          }
                          : undefined
                      }
                      className={`pointer-events-none select-none absolute z-0 transition-opacity duration-500 ${isPngLogo
                          ? 'right-1 sm:right-4 md:right-6 bottom-1 md:bottom-auto md:top-1/2 md:-translate-y-1/2 w-[250px] sm:w-[310px] md:w-[360px] lg:w-[420px] h-[105px] sm:h-[125px] md:h-[150px]'
                          : 'right-2 md:right-6 bottom-1 md:bottom-auto md:top-1/2 md:-translate-y-1/2 w-36 h-36 md:w-44 md:h-44 rounded-full overflow-hidden'
                        } ${isStoreDark
                          ? 'opacity-[0.16] grayscale contrast-125 brightness-125'
                          : 'opacity-[0.13] grayscale contrast-125'
                        }`}
                    >
                      <Image
                        src={getOptimizedUrl(footerLogoUrl)}
                        alt=""
                        fill
                        quality={95}
                        sizes="(max-width: 768px) 340px, 520px"
                        loading="lazy"
                        className={
                          isPngLogo
                            ? 'object-contain object-right-bottom md:object-right'
                            : 'object-cover object-center'
                        }
                      />
                    </div>
                  )}

                  {/* CONTENIDO FRONTAL NÍTIDO (z-10) */}
                  <div className="relative z-10 space-y-4">
                    <div className="flex items-center flex-wrap gap-3">
                      <span className={`text-base md:text-lg font-bold tracking-tight text-[var(--store-text-main)] ${isLuxuryTheme ? 'font-heading font-normal text-xl' : isMonoTheme ? 'font-mono uppercase' : ''
                        }`}>
                        {store?.name}
                      </span>

                      <span className="h-3.5 w-px bg-[var(--store-border)]/70" />

                      <button
                        type="button"
                        onClick={() => setIsRateModalOpen(true)}
                        className="inline-flex items-baseline gap-1.5 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors cursor-pointer group"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider">
                          {isEur ? 'Tasa EUR' : 'Tasa BCV'}
                        </span>
                        <span className="font-mono font-bold text-xs text-[var(--store-text-main)] tabular-nums border-b border-[var(--store-text-main)]/35 group-hover:border-[var(--store-text-main)] pb-[1px] leading-none transition-colors">
                          Bs. {Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(activeRate)}
                        </span>
                      </button>
                    </div>

                    {physicalAddress && (
                      <div className="flex items-start gap-2 text-xs text-[var(--store-surface-text)] leading-relaxed max-w-[275px] sm:max-w-[310px]">
                        <MapPin size={14} strokeWidth={1.75} className="shrink-0 mt-0.5 text-[var(--store-text-main)] opacity-80" />
                        <span>{physicalAddress}</span>
                      </div>
                    )}

                    {isFormalTax && (store?.legal_name || store?.legal_id) && (
                      <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[var(--store-surface-text)] ${isMonoTheme ? 'font-mono' : ''}`}>
                        {store?.legal_name && <span className="font-medium text-[var(--store-text-main)]">{store.legal_name}</span>}
                        {store?.legal_name && store?.legal_id && <span className="opacity-40">·</span>}
                        {store?.legal_id && <span className="font-mono">RIF: {store.legal_id}</span>}
                      </div>
                    )}

                    {cleanPhone && (
                      <div className="pt-1">
                        <a
                          href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hola, vengo de su catálogo web (${store?.name}) y quisiera realizar una consulta.`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-2 text-xs font-semibold text-[var(--store-text-main)] hover:opacity-75 transition-opacity group ${isMonoTheme ? 'font-mono text-[11px] uppercase tracking-wider' : ''
                            }`}
                        >
                          <MessageCircle size={14} strokeWidth={2} className="shrink-0" />
                          <span className="border-b border-[var(--store-text-main)]/35 group-hover:border-[var(--store-text-main)] pb-0.5 transition-colors">
                            Atención al cliente por WhatsApp
                          </span>
                          <ArrowUpRight size={13} className="text-[var(--store-surface-text)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* COLUMNA 2: ENVÍOS Y ENTREGAS (Wordmarks SVG Forzados & Contraste Adaptativo) */}
                {hasAnyShipping && (
                  <div className="md:col-span-3 py-8 md:py-10 md:px-8 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)]">
                        Envíos y Entregas
                      </span>
                      {sc.national_shipping_is_free && (hasMrw || hasZoom || hasTealca) && (
                        <span className="text-[10px] font-mono font-bold text-[var(--store-incentive)] border-b border-[var(--store-incentive)]/40 pb-[1px]">
                          Envío Gratis
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                      {hasPickup && (
                        <div className={`inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)] ${isMonoTheme ? 'font-mono text-[11px]' : ''}`}>
                          <Store size={16} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                          <span>Retiro en tienda</span>
                        </div>
                      )}

                      {hasLocalDelivery && (
                        <div className={`inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)] ${isMonoTheme ? 'font-mono text-[11px]' : ''}`}>
                          <Truck size={16} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                          <span>Delivery local</span>
                        </div>
                      )}

                      {hasMrw && (
                        <div
                          className={`h-6 w-[68px] flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block ${isStoreDark ? 'brightness-125 contrast-125' : ''
                            }`}
                          title="Envíos por MRW"
                        >
                          <MrwIcon className="h-full w-full object-contain" />
                        </div>
                      )}

                      {hasZoom && (
                        <div
                          className={`h-6 w-[68px] flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block ${isStoreDark ? 'brightness-125 contrast-125' : ''
                            }`}
                          title="Envíos por Zoom"
                        >
                          <ZoomIcon className="h-full w-full object-contain" />
                        </div>
                      )}

                      {hasTealca && (
                        <div
                          className={`h-6 w-[68px] flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block ${isStoreDark ? 'brightness-125 contrast-125' : ''
                            }`}
                          title="Envíos por Tealca"
                        >
                          <TealcaIcon className="h-full w-full object-contain" />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* COLUMNA 3: MÉTODOS DE PAGO (Logos Reales de Checkout, Sin Cajas) */}
                {activePayments.length > 0 && (
                  <div className={`${hasAnyShipping ? 'md:col-span-4' : 'md:col-span-7'} py-8 md:py-10 md:pl-8 space-y-4`}>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] block">
                      Métodos de Pago
                    </span>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3.5">
                      {activePayments.map((pm) => (
                        <div
                          key={pm.label}
                          className={`inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)] ${isMonoTheme ? 'font-mono text-[11px]' : ''
                            }`}
                        >
                          <Icon icon={pm.icon} width={16} height={16} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                          <span>{pm.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            </div>
          </footer>
        );
      })()}

      {/* 🚀 VIRAL LOOP 2: EL NUDGE DE ÉXITO (Centrado Vertical Exacto y Física Diagonal sin Doble Flecha) */}
      <div className="mt-16 pb-24 pt-8 w-full flex justify-center relative z-20 border-t border-[var(--store-border)]/40">
        <motion.a
          href="https://preziso.shop?utm_source=tienda_cliente&utm_medium=store_footer&utm_campaign=viral_loop"
          target="_blank"
          rel="noopener noreferrer"
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          variants={{
            rest: { scale: 1 },
            hover: { scale: 1 },
            tap: { scale: 0.96 }
          }}
          className="group relative inline-grid grid-cols-[auto_auto_auto] items-stretch border border-[var(--store-border)] bg-transparent overflow-hidden max-w-[95vw] sm:max-w-none shadow-none h-[42px] md:h-[46px]"
        >
          {/* Celda 1: Rodillo Automático con Altura Fija (100% Centrado Verticalmente) */}
          <div className="relative overflow-hidden flex items-center justify-center px-3 md:px-5 h-full border-r border-[var(--store-border)] bg-[var(--store-surface)]/30">
            <motion.div
              animate={{ y: ["0%", "0%", "-50%", "-50%", "0%"] }}
              transition={{
                duration: 5,
                repeat: Infinity,
                ease: [0.76, 0, 0.24, 1],
                times: [0, 0.4, 0.5, 0.9, 1]
              }}
              className="absolute inset-x-0 top-0 flex flex-col pointer-events-none"
              style={{ height: "200%" }}
            >
              <div className="h-1/2 flex items-center justify-center text-[9px] md:text-[10px] font-semibold uppercase tracking-[0.15em] md:tracking-[0.2em] text-[var(--store-text-main)] whitespace-nowrap px-3 md:px-5">
                <span className="sm:hidden">¿Tienes una marca? Usa</span>
                <span className="hidden sm:inline">Crea tu catálogo web con</span>
              </div>

              <div className="h-1/2 flex items-center justify-center text-[9px] md:text-[10px] font-black uppercase tracking-[0.15em] md:tracking-[0.2em] text-[var(--store-text-main)] whitespace-nowrap px-3 md:px-5">
                <span className="sm:hidden">Tasa BCV y pedidos por</span>
                <span className="hidden sm:inline">Automatiza tus pedidos con</span>
              </div>
            </motion.div>

            {/* Spacer en una sola línea (inline) para evitar duplicar la altura de la caja */}
            <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-[0.15em] md:tracking-[0.2em] opacity-0 whitespace-nowrap pointer-events-none select-none">
              <span className="sm:hidden">¿Tienes una marca? Usa</span>
              <span className="hidden sm:inline">Automatiza tus pedidos con</span>
            </span>
          </div>

          {/* Celda 2: Logo Reactivo Preziso */}
          <div className="relative flex items-center justify-center px-4 md:px-6 h-full border-r border-[var(--store-border)] bg-transparent overflow-hidden">
            <motion.div
              variants={{
                rest: { scaleY: 0, originY: 1 },
                hover: { scaleY: 1, originY: 1 },
                tap: { scaleY: 1, originY: 1 }
              }}
              transition={{ duration: 0.4, ease: [0.76, 0, 0.24, 1] }}
              className="absolute inset-0 bg-[var(--store-text-main)]/[0.04]"
            />
            <div className="relative z-10 h-[22px] md:h-[26px] w-auto flex items-center justify-center shrink-0 transition-transform duration-500 ease-out group-hover:scale-[1.03] group-active:scale-[1.03]">
              <img
                src={isStoreDark ? "/pezisologow.png" : "/pezisologo.png"}
                alt="Preziso"
                className="h-full w-auto object-contain transition-opacity duration-300"
                loading="lazy"
              />
            </div>
          </div>

          {/* Celda 3: Gatillo Diagonal (Con desplazamiento 36px + opacidad 0 en reposo para eliminar la doble flecha) */}
          <div className="relative flex items-center justify-center w-11 md:w-12 h-full bg-transparent overflow-hidden text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] group-active:text-[var(--store-text-main)] transition-colors duration-300">
            <motion.div
              variants={{
                rest: { x: 0, y: 0, opacity: 1 },
                hover: { x: 32, y: -32, opacity: 0 },
                tap: { x: 32, y: -32, opacity: 0 }
              }}
              transition={{ duration: 0.35, ease: [0.76, 0, 0.24, 1] }}
              className="absolute"
            >
              <ArrowUpRight size={16} strokeWidth={1.5} />
            </motion.div>

            <motion.div
              variants={{
                rest: { x: -32, y: 32, opacity: 0 },
                hover: { x: 0, y: 0, opacity: 1 },
                tap: { x: 0, y: 0, opacity: 1 }
              }}
              transition={{ duration: 0.35, ease: [0.76, 0, 0.24, 1], delay: 0.03 }}
              className="absolute"
            >
              <ArrowUpRight size={16} strokeWidth={2.25} />
            </motion.div>
          </div>
        </motion.a>
      </div>

      {/* 💎 MODAL EDITORIAL DE TASA DE CAMBIO (Con Formato es-VE Consistente y Sello de Identidad) */}
      <AnimatePresence>
        {isRateModalOpen && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 bg-black/30 backdrop-blur-xs"
              onClick={() => setIsRateModalOpen(false)}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative bg-[var(--store-bg)] border border-[var(--store-border)] rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.28)] w-full max-w-[310px] p-6 flex flex-col items-center text-center overflow-hidden"
            >
              <button
                onClick={() => setIsRateModalOpen(false)}
                className="absolute top-4 right-4 z-10 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors active:scale-90 cursor-pointer"
              >
                <X size={16} strokeWidth={2} />
              </button>

              <div className="relative z-10 w-13 h-13 flex items-center justify-center rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/60 text-[var(--store-text-main)] mb-3.5">
                <BCVLogo className="w-6 h-auto" />
              </div>

              <span className="relative z-10 text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-[var(--store-surface-text)] mb-1">
                {store?.name}
              </span>

              <h4 className="relative z-10 text-sm font-black text-[var(--store-text-main)] tracking-tight mb-2 uppercase">
                Tasa Oficial BCV ({isEur ? 'EUR' : 'USD'})
              </h4>

              <p className="relative z-10 text-xs text-[var(--store-surface-text)] leading-relaxed px-1 font-normal">
                Todos los precios en bolívares de este catálogo se calculan en tiempo real con la tasa vigente del <strong className="text-[var(--store-text-main)] font-semibold">Banco Central de Venezuela</strong>.
              </p>

              <div className="relative z-10 mt-5 pt-4 border-t border-[var(--store-border)]/40 w-full flex flex-col items-center gap-1">
                <span className="text-[9px] font-mono uppercase tracking-widest text-[var(--store-surface-text)]">
                  Valor de Referencia Hoy
                </span>
                <span className="font-mono text-2xl font-black tracking-tight text-[var(--store-text-main)] tabular-nums">
                  Bs. {Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(activeRate)}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <FloatingCheckout
        rates={normalizedRates}
        currency={isEur ? 'eur' : 'usd'}
        phone={store.phone || '584120000000'}
        storeName={store.name}
         products={modeProducts}
        catalogMode={effectiveCatalogMode}
        storeId={store.id}
        storeConfig={store}
        promotions={displayPromotions}
        affiliateCode={affiliateCode}
        favoriteIds={favoriteIds}
        campaignContext={campaignContext}
       
      />
      <ProductModal
        isOpen={isModalOpen}
        onClose={handleCloseProductModal}
        product={selectedProductForModal}
        catalogMode={effectiveCatalogMode}
        currency={isEur ? 'eur' : 'usd'}
        rates={normalizedRates}
        promotions={displayPromotions}
        activePromoContext={activePromo}
        storeConfig={store}
        isFavorite={selectedProductForModal ? favoriteIds.has(String(selectedProductForModal.id)) : false}
      />

      <ProductFoodModal
        isOpen={isFoodModalOpen}
        onClose={handleCloseFoodModal}
        product={selectedProductForModal}
        activeRate={activeRate}
        storeSlug={store?.slug}
        storeName={store?.name}
      />

      {/* 🚀 MODAL DE HISTORIAL DE PEDIDOS (CLEAN LOOK) */}
      <AnimatePresence>
        {isHistoryModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setIsHistoryModalOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-[var(--store-surface)] w-full max-w-sm rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] overflow-hidden flex flex-col max-h-[80vh] border border-[var(--store-border)]"
            >
              <div className="p-6 pb-4 flex justify-between items-start shrink-0 border-b border-[var(--store-border)]/50">
                <div>
                  <h3 className="font-black text-xl text-[var(--store-text-main)] tracking-tight leading-tight">Mis Pedidos</h3>
                  <p className="text-[11px] font-medium text-[var(--store-surface-text)] mt-1">Historial guardado en este dispositivo</p>
                </div>
                <button onClick={() => setIsHistoryModalOpen(false)} className="p-2 bg-[var(--store-bg)] rounded-full text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors">
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>

              <div className="overflow-y-auto p-4 flex flex-col gap-3 no-scrollbar bg-[var(--store-bg)]">
                {orderHistory.map((order) => (
                  <a
                    key={order.id}
                    href={`/quote/${order.id}`} // 🚀 Ruta relativa limpia (Evita el 404 por slug duplicado)
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-4 rounded-[var(--radius-card)] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/50 shadow-[var(--shadow-ui)]
 hover:border-[var(--store-text-main)]/30 hover:shadow-md transition-all active:scale-95 group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="bg-[var(--store-bg)] p-2.5 rounded-full text-[var(--store-text-main)] border border-[var(--store-border)]/50 group-hover:bg-[var(--store-primary)] group-hover:text-[var(--store-primary-text)] transition-colors">
                        <FileText size={18} strokeWidth={2} />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-black text-sm text-[var(--store-text-main)]">Pedido #{order.number}</span>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] mt-0.5">
                          {new Date(order.date).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight size={16} className="text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors" />
                  </a>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🚀 MODAL GLOBAL DE AUTENTICACIÓN (PASSPORT)   */}
      <AnimatePresence>
        {isAuthModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setIsAuthModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md z-10"
            >
              <div className="absolute top-4 right-4 z-20">
                <button onClick={() => setIsAuthModalOpen(false)} className="p-2 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition-colors active:scale-95">
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>
              <CustomerAuth storeName={store.name} onSuccess={() => setIsAuthModalOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      <CartHUDIndicator />


    </div>
  )
}

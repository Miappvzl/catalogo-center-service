'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { X, ShoppingBag, Truck, Store, AlertCircle, Loader2, Share2, Check, ChevronLeft, ChevronRight, Minus, Plus, Tag, Sparkles, Flame, Zap, MessageCircle, Heart, Eye, Receipt, ArrowDownRight, ChevronDown, ShoppingCart, Star } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useCart } from '@/app/store/useCart'
import Image from 'next/image'
import { AnimatePresence, motion, useAnimation, Variants, useMotionValue, animate } from 'framer-motion'
import { getOptimizedUrl } from '@/utils/cdn'
import { normalizeThemeConfig } from '@/utils/themeAdapter'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'
import { formatUSD, formatVES } from '@/utils/currency'
import { Icon } from '@iconify/react'
import { MrwIcon } from '@/components/ui/icons/MrwIcon'
import { ZoomIcon } from '@/components/ui/icons/ZoomIcon'
import { TealcaIcon } from '@/components/ui/icons/TealcaIcon'
import { buildProductShareUrl, tryNativeShareProduct } from '@/lib/products/share'
import { feedback } from '@/app/store/useFeedBackStore'
import WholesaleCurvePicker from './WholesaleCurvePicker'
import {
    normalizeWholesaleConfig,
    resolveProductWholesalePricing,
    type CatalogMode
} from '@/utils/wholesale'

const ProductReviewsSection = dynamic(
    () => import('@/components/reviews/ProductReviewsSection'),
    { ssr: false }
);

const StorefrontShareSheet = dynamic(
    () => import('@/components/StorefrontShareSheet'),
    { ssr: false }
);

// 🚀 VISOR INMERSIVO HÍBRIDO (Drag Nativo en Desktop, Multi-Touch Pinch en Móvil & Doble Tap)
interface LightboxViewerProps {
    isOpen: boolean;
    onClose: () => void;
    images: string[];
    currentIndex: number;
    setIndex: (idx: number | ((prev: number) => number)) => void;
    cardStyle?: string;
}

const LightboxViewer = ({
    isOpen,
    onClose,
    images,
    currentIndex,
    setIndex,
    cardStyle = 'standard'
}: LightboxViewerProps) => {
    const [isZoomed, setIsZoomed] = useState(false);
    const [isDesktop, setIsDesktop] = useState(false);

    // 🚀 Coordenadas y Escala de Hardware GPU
    const x = useMotionValue(0);
    const y = useMotionValue(0);
    const scale = useMotionValue(1);

    const imgContainerRef = useRef<HTMLDivElement>(null);
    const touchState = useRef({
        startDistance: 0,
        startScale: 1,
        lastTouch: { x: 0, y: 0 },
        isPinching: false,
        isPanning: false,
        lastTap: 0,
    });

    // 🖥️ Detección de Ratón de Precisión (Desktop)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsDesktop(window.matchMedia('(pointer: fine)').matches);
        }
    }, []);

    // Reseteo total al cambiar de imagen o al abrir/cerrar
    useEffect(() => {
        setIsZoomed(false);
        x.set(0);
        y.set(0);
        scale.set(1);
    }, [currentIndex, isOpen, x, y, scale]);

    const resetToCenter = () => {
        animate(scale, 1, { type: "spring", stiffness: 320, damping: 30 });
        animate(x, 0, { type: "spring", stiffness: 320, damping: 30 });
        animate(y, 0, { type: "spring", stiffness: 320, damping: 30 });
        setIsZoomed(false);
    };

    const handleClose = () => {
        resetToCenter();
        onClose();
    };

    // Navegación por Teclado (Desktop)
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (isZoomed) resetToCenter();
                else handleClose();
            }
            if (!isZoomed) {
                if (e.key === 'ArrowLeft') setIndex((prev: number) => (prev - 1 + images.length) % images.length);
                if (e.key === 'ArrowRight') setIndex((prev: number) => (prev + 1) % images.length);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, images.length, isZoomed, onClose, setIndex]);

    // 📱 MOTOR MULTI-TOUCH MOBILE (Pinch-to-Zoom, Pan libre & Doble Tap)
    const handleTouchStart = (e: React.TouchEvent) => {
        const now = Date.now();

        if (e.touches.length === 1) {
            // 🚀 DOBLE TAP NATIVO (Zoom Rápido / Reset)
            if (now - touchState.current.lastTap < 300) {
                if (scale.get() > 1.1) {
                    resetToCenter();
                } else {
                    const rect = imgContainerRef.current?.getBoundingClientRect();
                    if (rect) {
                        const touch = e.touches[0];
                        const clickX = Math.max(0, Math.min(1, (touch.clientX - rect.left) / (rect.width || 1)));
                        const clickY = Math.max(0, Math.min(1, (touch.clientY - rect.top) / (rect.height || 1)));
                        const targetX = -(clickX - 0.5) * (rect.width * 1.5);
                        const targetY = -(clickY - 0.5) * (rect.height * 1.5);

                        animate(scale, 2.5, { type: "spring", stiffness: 300, damping: 30 });
                        animate(x, targetX, { type: "spring", stiffness: 300, damping: 30 });
                        animate(y, targetY, { type: "spring", stiffness: 300, damping: 30 });
                        setIsZoomed(true);
                    }
                }
                touchState.current.lastTap = 0;
                return;
            }
            touchState.current.lastTap = now;

            // Arrastre con un dedo cuando hay zoom activo
            touchState.current.lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            touchState.current.isPanning = scale.get() > 1.05;
            touchState.current.isPinching = false;

        } else if (e.touches.length === 2) {
            // 🚀 PINCH TO ZOOM CON DOS DEDOS
            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
            touchState.current.startDistance = dist;
            touchState.current.startScale = scale.get();
            touchState.current.isPinching = true;
            touchState.current.isPanning = false;
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (e.touches.length === 2 && touchState.current.isPinching) {
            // Ampliación continua por distancia de dedos
            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
            if (touchState.current.startDistance > 0) {
                const factor = dist / touchState.current.startDistance;
                const newScale = Math.max(0.85, Math.min(4.5, touchState.current.startScale * factor));
                scale.set(newScale);
                setIsZoomed(newScale > 1.05);
            }
        } else if (e.touches.length === 1 && touchState.current.isPanning) {
            // Desplazamiento fluido 1:1 con el dedo en móvil
            const dx = e.touches[0].clientX - touchState.current.lastTouch.x;
            const dy = e.touches[0].clientY - touchState.current.lastTouch.y;
            x.set(x.get() + dx);
            y.set(y.get() + dy);
            touchState.current.lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        if (e.touches.length === 0) {
            touchState.current.isPinching = false;
            touchState.current.isPanning = false;

            const curScale = scale.get();
            if (curScale <= 1.05) {
                resetToCenter();
            } else if (curScale > 4.0) {
                animate(scale, 3.5, { type: "spring", stiffness: 300, damping: 30 });
            } else {
                const curX = x.get();
                const curY = y.get();
                const bound = 1400;
                if (Math.abs(curX) > bound || Math.abs(curY) > bound) {
                    const clampedX = Math.max(-bound, Math.min(bound, curX));
                    const clampedY = Math.max(-bound, Math.min(bound, curY));
                    animate(x, clampedX, { type: "spring", stiffness: 300, damping: 30 });
                    animate(y, clampedY, { type: "spring", stiffness: 300, damping: 30 });
                }
            }
        }
    };

    if (!isOpen || images.length === 0) return null;

    const isBrutalist = cardStyle === 'brutalist';

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    key="lightbox-fullscreen-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/95 backdrop-blur-2xl select-none"
                >
                    {/* Barra Superior de Control */}
                    <div className="absolute top-0 inset-x-0 p-4 md:p-6 flex items-center justify-between z-50 pointer-events-auto">
                        <div className="flex items-center gap-2">
                            <span className="px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-white text-[11px] font-mono font-bold tracking-wider">
                                {currentIndex + 1} / {images.length}
                            </span>
                            <span className="hidden sm:inline-block px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-white/80 text-[10px] font-mono uppercase tracking-wider animate-in fade-in">
                                {isZoomed ? "Arrastra para mover • Clic para alejar" : "Clic para ampliar • Doble tap en móvil"}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleClose();
                            }}
                            className={`p-2.5 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 backdrop-blur-md transition-all active:scale-95 ${isBrutalist ? 'rounded-none border border-white/30' : 'rounded-full'
                                }`}
                            aria-label="Cerrar vista completa"
                        >
                            <X size={20} strokeWidth={2} />
                        </button>
                    </div>

                    {/* Escenario de Interacción */}
                    <div
                        className="relative w-full h-full flex items-center justify-center p-2 sm:p-6 md:p-12 overflow-hidden cursor-default"
                        style={{ touchAction: 'none' }}
                        onClick={() => {
                            if (isZoomed) resetToCenter();
                            else handleClose();
                        }}
                    >
                        <motion.div
                            ref={imgContainerRef}
                            key={`zoom-canvas-${currentIndex}`}
                            style={{ x, y, scale }}
                            drag={isZoomed && isDesktop} // 🚀 DRAG HABILITADO CON RATÓN EN DESKTOP
                            dragConstraints={{ left: -1400, right: 1400, top: -1400, bottom: 1400 }}
                            dragElastic={0}
                            dragMomentum={false}
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={handleTouchEnd}
                            onClick={(e) => e.stopPropagation()}
                            onTap={(_e, info) => {
                                // 🖥️ En Desktop: clic con ratón conmuta zoom sin interferir con arrastre
                                if (isDesktop) {
                                    if (!isZoomed) {
                                        const rect = imgContainerRef.current?.getBoundingClientRect();
                                        if (rect) {
                                            const clickX = Math.max(0, Math.min(1, (info.point.x - rect.left) / (rect.width || 1)));
                                            const clickY = Math.max(0, Math.min(1, (info.point.y - rect.top) / (rect.height || 1)));
                                            const targetX = -(clickX - 0.5) * (rect.width * 1.5);
                                            const targetY = -(clickY - 0.5) * (rect.height * 1.5);

                                            animate(scale, 2.5, { type: "spring", stiffness: 300, damping: 30 });
                                            animate(x, targetX, { type: "spring", stiffness: 300, damping: 30 });
                                            animate(y, targetY, { type: "spring", stiffness: 300, damping: 30 });
                                            setIsZoomed(true);
                                        }
                                    } else {
                                        resetToCenter();
                                    }
                                }
                            }}
                            className={`relative w-full max-w-4xl h-[75vh] md:h-[80vh] flex items-center justify-center ${isZoomed ? (isDesktop ? 'cursor-grab active:cursor-grabbing' : '') : 'cursor-zoom-in'
                                }`}
                        >
                            <Image
                                src={getOptimizedUrl(images[currentIndex])}
                                alt="Vista ampliada"
                                fill
                                sizes="100vw"
                                priority
                                className="object-contain pointer-events-none drop-shadow-2xl select-none"
                            />
                        </motion.div>
                    </div>

                    {/* Flechas y Puntos (Se ocultan durante el zoom) */}
                    {images.length > 1 && !isZoomed && (
                        <>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIndex((prev: number) => (prev - 1 + images.length) % images.length);
                                }}
                                className={`absolute left-3 md:left-8 top-1/2 -translate-y-1/2 p-3 md:p-4 bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-all z-50 active:scale-90 ${isBrutalist ? 'rounded-none border border-white/20' : 'rounded-full'
                                    }`}
                                aria-label="Anterior"
                            >
                                <ChevronLeft size={24} strokeWidth={2} />
                            </button>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIndex((prev: number) => (prev + 1) % images.length);
                                }}
                                className={`absolute right-3 md:right-8 top-1/2 -translate-y-1/2 p-3 md:p-4 bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-all z-50 active:scale-90 ${isBrutalist ? 'rounded-none border border-white/20' : 'rounded-full'
                                    }`}
                                aria-label="Siguiente"
                            >
                                <ChevronRight size={24} strokeWidth={2} />
                            </button>

                            {/* Puntos Inferiores */}
                            <div className="absolute bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-50 pointer-events-auto bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                                {images.map((_, idx) => (
                                    <button
                                        key={`lb-dot-btn-${idx}`}
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIndex(idx);
                                        }}
                                        className={`h-1.5 transition-all duration-300 rounded-full ${idx === currentIndex ? 'bg-white w-6' : 'bg-white/30 w-1.5 hover:bg-white/60'
                                            }`}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </motion.div>
            )}
        </AnimatePresence>
    );
};
// 🚀 FASE 3: COMPONENTE MICRO-NUDGE DE INVENTARIO
const StockNudge = ({ show, max }: { show: boolean, max: number }) => (
    <AnimatePresence>
        {show && (
            <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="absolute -top-14 left-4 md:left-6 z-[100] px-4 py-2 bg-[var(--store-text-main)] text-[var(--store-bg)] rounded-[var(--radius-btn)] shadow-[var(--shadow-ui)] flex items-center gap-2 whitespace-nowrap border border-[var(--store-border)]"
            >
                <AlertCircle size={14} className="text-[var(--store-bg)]" />
                <span className="text-[10px] font-bold tracking-wide">Límite alcanzado ({max} und)</span>
            </motion.div>
        )}
    </AnimatePresence>
)


interface ProductModalProps {
    isOpen: boolean
    onClose: () => void
    product: any
    currency: 'usd' | 'eur'
    rates: { usd: number, eur: number }
    promotions?: any[]
    activePromoContext?: any
    storeConfig?: any
    isFavorite?: boolean // 🚀 ASEGÚRATE DE QUE ESTA LÍNEA ESTÉ AQUÍ
    catalogMode?: CatalogMode
}

export default function ProductModal({ isOpen, onClose, product, currency, rates, promotions = [], activePromoContext, storeConfig, isFavorite = false, catalogMode = 'retail' }: ProductModalProps) {
    const addItem = useCart(state => state.addItem)


    // 🚀 INYECCIÓN DEL CEREBRO DE TOKENS
    const activeTheme = useMemo(() => normalizeThemeConfig(storeConfig?.theme_config), [storeConfig?.theme_config])
    const wholesaleConfig = useMemo(
        () => normalizeWholesaleConfig(storeConfig?.wholesale_config, storeConfig?.store_type),
        [storeConfig?.wholesale_config, storeConfig?.store_type]
    )
    const isWholesaleView = catalogMode === 'wholesale' && storeConfig?.store_type !== 'restaurant'

    // 🚀 LECTOR GEOMÉTRICO (The Tight Wrapper Math)
    const mediaRatio = activeTheme.layout?.card_media?.ratio || 'aspect-[4/5]';
    const aspectRatioValue = mediaRatio === 'aspect-square' ? '1/1' : (mediaRatio === 'aspect-[4/3]' ? '4/3' : '4/5');
    const isContainFit = activeTheme.layout?.card_media?.fit === 'contain';

    const [fullProduct, setFullProduct] = useState<any>(null)
    const [variants, setVariants] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    const [selectedColor, setSelectedColor] = useState<string | null>(null)
    const [selectedSize, setSelectedSize] = useState<string | null>(null)
    const [quantity, setQuantity] = useState(1)
    const [errorShake, setErrorShake] = useState<'color' | 'size' | null>(null)

    // 🚀 REFERENCIAS MAGNÉTICAS PARA AUTO-SCROLL
    const colorSectionRef = useRef<HTMLDivElement>(null)
    const sizeSectionRef = useRef<HTMLDivElement>(null)

    const [currentGallery, setCurrentGallery] = useState<string[]>([])
    const [galleryIndex, setGalleryIndex] = useState(0)

    // 🚀 ESTADOS DEL ZOOM DUAL (Cortocircuito en Móvil + Throttling rAF a 120fps en Desktop)
    const [zoomData, setZoomData] = useState({ show: false, mouseX: 0, mouseY: 0, bgX: 0, bgY: 0 })
    const [isLightboxOpen, setIsLightboxOpen] = useState(false)
    const [lightboxIndex, setLightboxIndex] = useState(0)
    const zoomRafRef = useRef<number | null>(null)

    const handleZoomMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (typeof window !== 'undefined' && window.innerWidth < 768) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const clientX = e.clientX;
        const clientY = e.clientY;

        if (zoomRafRef.current) cancelAnimationFrame(zoomRafRef.current);
        zoomRafRef.current = requestAnimationFrame(() => {
            const rawX = ((clientX - rect.left) / rect.width) * 100;
            const rawY = ((clientY - rect.top) / rect.height) * 100;

            const bgX = Math.max(0, Math.min(100, (rawX - 50) * 1.5 + 50));
            const bgY = Math.max(0, Math.min(100, (rawY - 50) * 1.5 + 50));

            const mouseX = Math.max(12, Math.min(88, rawX));
            const mouseY = Math.max(12, Math.min(88, rawY));

            setZoomData({ show: true, mouseX, mouseY, bgX, bgY });
        });
    }

    const handleZoomEnter = () => {
        if (typeof window !== 'undefined' && window.innerWidth < 768) return;
        setZoomData(prev => ({ ...prev, show: true }));
    }

    const [isAdding, setIsAdding] = useState(false) // 🚀 Controla el micro-delay de feedback
    const [isHiding, setIsHiding] = useState(false); // 🚀 NUEVO: Controla la invisibilidad inmediata
    const [isDescriptionOpen, setIsDescriptionOpen] = useState(false)
    const [isShippingOpen, setIsShippingOpen] = useState(false)
    const [isSharedCopied, setIsSharedCopied] = useState(false)
    const [isShareSheetOpen, setIsShareSheetOpen] = useState(false)

    // 🚀 ESTABILIZADOR DE REFERENCIA: Previene que re-renders del padre destruyan el efecto
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    // 🚀 INTERCEPTOR NATIVO BLINDADO: Controla el botón "Atrás" sin bucles de expulsión
    useEffect(() => {
        if (!isOpen) return;
        const modalId = `product-modal-${Date.now()}`;
        window.history.pushState({ modalId }, '');

        const handlePopState = () => {
            onCloseRef.current(); // Cierra el modal de forma limpia
        };

        window.addEventListener('popstate', handlePopState);

        return () => {
            window.removeEventListener('popstate', handlePopState);
            // Solo retrocede el historial si el modal se cerró legítimamente
            if (window.history.state?.modalId === modalId) {
                window.history.go(-1);
            }
        };
    }, [isOpen]); // 🚀 Blindado: Ya no se destruye con re-renders de búsqueda

    // 🚀 MOTOR DE ANALÍTICAS DIFERIDO: Cero competencia con los 450ms de la animación de apertura y ahorro de Fluid CPU
    useEffect(() => {
        if (!isOpen || !product || !storeConfig?.id) return;

        const startTime = Date.now();
        const storeId = storeConfig.id;
        const productId = product.id;
        const currentUrl = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '';

        const sendEvent = (dwellTime: number) => {
            const payload = {
                store_id: storeId,
                event_type: 'product_view',
                product_id: productId,
                url: currentUrl,
                referrer: typeof document !== 'undefined' ? document.referrer : '',
                dwell_time: dwellTime,
            };

            fetch('/api/analytics/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true,
            }).catch(() => { });
        };

        // 1. Diferimos la vista inicial 650ms (post-animación de entrada y filtro anti-rebotes accidentales)
        const initialTrackTimer = setTimeout(() => {
            sendEvent(0);
        }, 650);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                const dwellTimeSeconds = Math.floor((Date.now() - startTime) / 1000);
                if (dwellTimeSeconds > 2) {
                    sendEvent(dwellTimeSeconds);
                }
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearTimeout(initialTrackTimer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            const dwellTimeSeconds = Math.floor((Date.now() - startTime) / 1000);
            if (dwellTimeSeconds > 2) {
                sendEvent(dwellTimeSeconds);
            }
        };
    }, [isOpen, product?.id, storeConfig?.id]);

    const isEur = currency === 'eur'
    const activeRate = isEur ? rates.eur : rates.usd

    // 🚀 1. INICIALIZACIÓN SÍNCRONA EN FRAME 0 (1 Solo Renderizado Limpio, Cero Flash de Spinner, Cero Layout Shift)
    const [syncedProductKey, setSyncedProductKey] = useState<string | null>(null);
    const activeProductKey = isOpen && product ? `${product.id}` : null;

    if (activeProductKey !== syncedProductKey) {
        setSyncedProductKey(activeProductKey);
        if (isOpen && product) {
            setIsHiding(false);
            setLoading(false);
            setQuantity(1);
            setErrorShake(null);
            setIsDescriptionOpen(false);
            setIsShippingOpen(false)
            setIsSharedCopied(false);
            setIsShareSheetOpen(false);
            setZoomData({ show: false, mouseX: 0, mouseY: 0, bgX: 0, bgY: 0 });

            const vars = Array.isArray(product.product_variants) ? product.product_variants : [];
            setVariants(vars);

            let initColor: string | null = null;
            let initSize: string | null = null;

            if (vars.length > 0) {
                const uniqueColorNames = Array.from(new Set(vars.map((v: any) => v.color_name)));
                if (uniqueColorNames.length === 1) {
                    initColor = uniqueColorNames[0] as string;
                    const availableInGroup = vars.filter((v: any) => v.color_name === initColor && (v.stock || 0) > 0);
                    if (availableInGroup.length === 1) {
                        initSize = availableInGroup[0].size;
                    }
                }
            }

            setSelectedColor(initColor);
            setSelectedSize(initSize);

            let initialImages: string[] = [];
            if (initColor) {
                const firstVar = vars.find((v: any) => v.color_name === initColor);
                if (firstVar?.gallery && firstVar.gallery.length > 0) initialImages = firstVar.gallery;
                else if (firstVar?.variant_image) initialImages = [firstVar.variant_image];
            }
            if (initialImages.length === 0) {
                initialImages = [product.image_url, ...(product.gallery || [])].filter(Boolean);
            }
            setCurrentGallery(initialImages);
            setGalleryIndex(0);
        }
    }

    // 🚀 2. AUTO-SELECCIÓN DE VARIANTES Y SINCRONIZACIÓN DE GALERÍA AL CAMBIAR COLOR
    useEffect(() => {
        if (!isOpen || !selectedColor || variants.length === 0 || !product) return;

        const variantsForColor = variants.filter(v => v.color_name === selectedColor);
        if (variantsForColor.length === 1 && selectedSize !== variantsForColor[0].size) {
            setSelectedSize(variantsForColor[0].size);
        } else if (variantsForColor.length > 1 && !variantsForColor.some(v => v.size === selectedSize)) {
            setSelectedSize(null);
        }

        const variant = variantsForColor[0];
        if (variant) {
            let images: string[] = [];
            if (variant.gallery && variant.gallery.length > 0) images = variant.gallery;
            else if (variant.variant_image) images = [variant.variant_image];
            else images = [product.image_url, ...(product.gallery || [])].filter(Boolean);

            const isSameGallery =
                images.length === currentGallery.length &&
                images.every((url, i) => url === currentGallery[i]);

            if (!isSameGallery) {
                setCurrentGallery(images);
                setGalleryIndex(0);
            }
        }
    }, [isOpen, selectedColor, variants, product, currentGallery, selectedSize]);

    // 🚀 CONTROLADOR DEL SCROLL DE FONDO (BLINDADO CROSS-BROWSER/iOS)
    useEffect(() => {
        if (isOpen) {
            document.documentElement.style.overflow = 'hidden';
            document.body.style.overflow = 'hidden';
        } else {
            document.documentElement.style.overflow = '';
            document.body.style.overflow = '';
        }

        return () => {
            document.documentElement.style.overflow = '';
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    // 🚀 CONTROLADOR IMPERATIVO DEL IMPACTO (GPU Directo)
    const cartControls = useAnimation();

    useEffect(() => {
        const handleImpact = () => {
            // Disparamos la animación saltando la cola de renderizado
            cartControls.start({
                scale: [1, 1.3, 1],
                rotate: [0, -12, 10, 0],
                transition: { duration: 0.35, type: "tween", ease: "easeOut" }
            });
        };
        document.addEventListener('cartImpact', handleImpact);
        return () => document.removeEventListener('cartImpact', handleImpact);
    }, [cartControls]);
    // 🚀 CEREBRO VISUAL (Cortocircuitado para rendimiento)
    const bestPromo = useMemo(() => {
        if (!isOpen || !product || !promotions) return null; // 🚀 EARLY RETURN: Cero RAM si está cerrado
        const applicablePromos = promotions.filter((p: any) =>
            p.is_active && (p.linked_products || []).some((id: any) => String(id) === String(product.id))
        );
        if (applicablePromos.length === 0) return null;
        if (activePromoContext && applicablePromos.some(p => p.id === activePromoContext.id)) return activePromoContext;

        return applicablePromos.reduce((best, current) => {
            const getEffectiveDiscount = (p: any) => p.promo_type === 'percentage' ? Number(p.discount_percentage) : (p.promo_type === 'bogo' ? ((p.bogo_buy - p.bogo_pay) / p.bogo_buy) * 100 : 0);
            return getEffectiveDiscount(current) > getEffectiveDiscount(best) ? current : best;
        }, applicablePromos[0]);
    }, [product, promotions, activePromoContext, isOpen]);


  // 🚀 MOTOR DE PRECIOS Y UI (Soporta Detal, Campañas y Showroom Mayorista)
    const pricing = useMemo(() => {
        if (!isOpen || !product) {
            return {
                listPrice: 0,
                cashPrice: 0,
                priceInBs: 0,
                hasDiscount: false,
                exactSavings: 0,
                compareAt: 0,
                isPromo: false,
                promoPercent: 0,
                promoBadgeText: null
            }
        }

        const specificVariant =
            selectedColor && selectedSize && variants.length > 0
                ? variants.find(v => v.color_name === selectedColor && v.size === selectedSize) || null
                : null

        if (isWholesaleView) {
            const w = resolveProductWholesalePricing(product, specificVariant, wholesaleConfig)
            const listPrice = w.wholesaleListPrice
            const cashPrice = w.wholesaleCashPrice
            const compareAt =
                wholesaleConfig.show_retail_comparison && w.retailListPrice > listPrice
                    ? w.retailListPrice
                    : listPrice
            const isPromo = compareAt > listPrice
            const promoPercent = isPromo
                ? Math.round(w.effectiveDiscountPct || ((compareAt - listPrice) / compareAt) * 100)
                : 0
            const exactSavings = Math.max(0, Number((listPrice - cashPrice).toFixed(2)))

            const promoBadgeText =
                w.usesIndividualRule && w.minQty
                    ? `Tarifa Mayorista · Mín. ${w.minQty} und`
                    : wholesaleConfig.active
                        ? wholesaleConfig.requirement_type === 'min_amount_usd'
                            ? `Tarifa Mayorista · Mín. ${formatUSD(wholesaleConfig.min_amount_usd)}`
                            : `Tarifa Mayorista · Mín. ${wholesaleConfig.min_items} pzas surtidas`
                        : 'Precio al Mayor Publicado'

            return {
                listPrice,
                cashPrice,
                priceInBs: listPrice * activeRate,
                hasDiscount: exactSavings > 0.009,
                exactSavings,
                compareAt,
                isPromo,
                promoPercent,
                promoBadgeText
            }
        }

        let targetCashPrice = Number(product.usd_cash_price || 0)
        let targetPenalty = Number(product.usd_penalty || 0)
        let targetCompareAt = Number(product.compare_at_usd || 0)

        if (specificVariant) {
            if (specificVariant.override_usd_price !== null && specificVariant.override_usd_price !== undefined) targetCashPrice = Number(specificVariant.override_usd_price)
            if (specificVariant.override_usd_penalty !== null && specificVariant.override_usd_penalty !== undefined) targetPenalty = Number(specificVariant.override_usd_penalty)
            if (specificVariant.override_compare_at_usd !== null && specificVariant.override_compare_at_usd !== undefined) {
                targetCompareAt = Number(specificVariant.override_compare_at_usd)
            } else {
                targetCompareAt = Number(product.compare_at_usd || 0)
            }
        }

        let listPrice = targetCashPrice + targetPenalty
        if (targetCompareAt < listPrice && targetCompareAt > 0) targetCompareAt = listPrice

        let promoBadgeText = null
        if (bestPromo) {
            if (bestPromo.promo_type === 'percentage' && bestPromo.discount_percentage > 0) {
                const discount = listPrice * (bestPromo.discount_percentage / 100)
                targetCompareAt = listPrice
                listPrice = listPrice - discount
                targetCashPrice = targetCashPrice - (targetCashPrice * (bestPromo.discount_percentage / 100))
                promoBadgeText = `Campaña ${bestPromo.title} (-${bestPromo.discount_percentage}%)`
            } else if (bestPromo.promo_type === 'bogo' && bestPromo.bogo_buy > 0) {
                promoBadgeText = `Campaña ${bestPromo.title}: Lleva ${bestPromo.bogo_buy}, Paga ${bestPromo.bogo_pay}`
            } else {
                promoBadgeText = `Campaña Activa: ${bestPromo.title}`
            }
        }

        return {
            listPrice,
            cashPrice: targetCashPrice,
            priceInBs: listPrice * activeRate,
            hasDiscount: targetPenalty > 0,
            exactSavings: listPrice - targetCashPrice,
            compareAt: targetCompareAt,
            isPromo: targetCompareAt > listPrice,
            promoPercent: targetCompareAt > listPrice ? Math.round(((targetCompareAt - listPrice) / targetCompareAt) * 100) : 0,
            promoBadgeText
        }
    }, [product, activeRate, selectedColor, selectedSize, variants, bestPromo, isOpen, isWholesaleView, wholesaleConfig])

    // --- STOCK ENGINE (Cortocircuitado) ---
    const availableColors = useMemo(() => {
        if (!isOpen || variants.length === 0) return [];
        const map = new Map()
        variants.forEach(v => {
            if (!map.has(v.color_name)) {
                const isColorAvailable = variants.some(varCheck => varCheck.color_name === v.color_name && varCheck.stock > 0)
                map.set(v.color_name, { name: v.color_name, hex: v.color_hex, isAvailable: isColorAvailable })
            }
        })
        return Array.from(map.values())
    }, [variants, isOpen])

    const availableSizes = useMemo(() => {
        if (!isOpen || !selectedColor) return []
        return variants
            .filter(v => v.color_name === selectedColor)
            .sort((a, b) => a.size.localeCompare(b.size, undefined, { numeric: true }))
    }, [variants, selectedColor, isOpen])
    const currentMaxStock = useMemo(() => {
        if (variants.length === 0) return product?.stock || 0;
        if (!selectedColor || !selectedSize) return 0;
        const specificVariant = variants.find(v => v.color_name === selectedColor && v.size === selectedSize);
        return specificVariant ? specificVariant.stock : 0;
    }, [variants, selectedColor, selectedSize, product])

    useEffect(() => {
        if (quantity > currentMaxStock && currentMaxStock > 0) {
            setQuantity(currentMaxStock)
        } else if (currentMaxStock === 0) {
            setQuantity(1)
        }
    }, [currentMaxStock, quantity])

    const [showStockNudge, setShowStockNudge] = useState(false);

    const increaseQty = () => {
        if (quantity < currentMaxStock) {
            setQuantity(prev => prev + 1);
            setShowStockNudge(false);
        } else if (currentMaxStock > 0) {
            // 🚀 DISPARO DE FEEDBACK
            setShowStockNudge(true);
            if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([10, 30, 10]); // Háptica leve
            setTimeout(() => setShowStockNudge(false), 2500);
        }
    }
    const decreaseQty = () => {
        setQuantity(prev => (prev > 1 ? prev - 1 : 1));
        setShowStockNudge(false);
    }

    const handleAddToCart = async () => {
        // 🚀 VALIDACIONES CON FOCO MAGNÉTICO
        if (variants.length > 0) {
            if (!selectedColor) {
                setErrorShake('color');
                colorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            if (!selectedSize) {
                setErrorShake('size');
                sizeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            const specificVariant = variants.find(v => v.color_name === selectedColor && v.size === selectedSize);
            if (specificVariant && specificVariant.stock <= 0) return;
        } else {
            if (product.stock <= 0) return;
        }

        // 1. Extraemos Coordenadas (Sin tocar estado para evitar congelamientos)
        const imgElement = document.getElementById('modal-main-image');
        const startRect = imgElement ? imgElement.getBoundingClientRect() : null;

        // 🚀 2. T=0ms: DESPEGUE DE LA GOTA Y CIERRE FANTASMA
        setIsHiding(true); // Hace el modal invisible instantáneamente

        if (startRect) {
            document.dispatchEvent(new CustomEvent('flyToCart', {
                detail: { src: getOptimizedUrl(currentGallery[galleryIndex]), startRect }
            }));
        } else {
            document.dispatchEvent(new CustomEvent('cartImpact'));
        }

        // 🚀 3. T=550ms: EL IMPACTO, EL CÁLCULO Y LA DESTRUCCIÓN
        setTimeout(() => {
            // Actualizamos la matemática de Zustand en el silencio (cuando choca)
            if (variants.length > 0) {
                const specificVariant = variants.find(v => v.color_name === selectedColor && v.size === selectedSize);
                addItem(product, specificVariant, quantity);
            } else {
                addItem(product, null, quantity);
            }

            // Disparamos el HUD Central
            document.dispatchEvent(new CustomEvent('showCartHUD', { detail: { quantity } }));

            // AHORA SÍ, destruimos el modal de la memoria
            onClose();
            setIsHiding(false);
        }, 550);
    }

 const productShareUrl = useMemo(() => {
        if (!product?.id || !storeConfig?.slug) return '';
        return buildProductShareUrl({
            storeSlug: storeConfig.slug,
            productId: product.id
        });
    }, [product?.id, storeConfig?.slug]);

    const handleShareProduct = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!productShareUrl) return;
        const outcome = await tryNativeShareProduct({
            productName: product?.name || 'Producto',
            storeName: storeConfig?.name,
            priceUsd: pricing.listPrice,
            shareUrl: productShareUrl
        });
        if (outcome === 'unsupported') {
            setIsShareSheetOpen(true);
        }
    }

    const handleInquiryWhatsApp = () => {
        const productUrl = product?.id && storeConfig?.slug
            ? buildProductShareUrl({ storeSlug: storeConfig.slug, productId: product.id })
            : (typeof window !== 'undefined' ? window.location.origin : `https://${storeConfig?.slug}.preziso.shop`);

        // 2. LAS VARIANTES (Saneado para no enviar "Talla - 32" redundante)
        const cleanColorWa = selectedColor && !['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(selectedColor.trim().toLowerCase()) ? selectedColor.trim() : null;
        const cleanSizeWa = selectedSize && !['única', 'unica'].includes(selectedSize.trim().toLowerCase()) ? selectedSize.trim() : null;
        const variantText = [cleanColorWa, cleanSizeWa ? (cleanColorWa ? cleanSizeWa : `Talla ${cleanSizeWa}`) : null].filter(Boolean).join(' - ');

        // 3. EMOJIS BLINDADOS (Unicode Escapes ES6)
        // El navegador los compilará directamente, evadiendo cualquier error de codificación de VS Code.
        const wave = '\u{1F44B}';      // 👋
        const cart = '\u{1F6D2}';      // 🛒
        const sparkles = '\u{2728}';   // ✨
        const linkIcon = '\u{1F517}';  // 🔗

        // 4. CONSTRUCCIÓN DEL MENSAJE
        const message =
            `¡Hola! ${wave} Tengo una consulta sobre un artículo de tu tienda:

${cart} *${product?.name || 'Producto'}*
${variantText ? `${sparkles} *Opción:* ${variantText}\n` : ''}${linkIcon} *Enlace:* ${productUrl}

Mi duda es la siguiente: `;

        // 5. DISPARO A WHATSAPP
        const waLink = `https://wa.me/${storeConfig?.phone}?text=${encodeURIComponent(message)}`;
        window.open(waLink, '_blank');
    }

    const nextImage = () => setGalleryIndex((prev) => (prev + 1) % currentGallery.length)
    const prevImage = () => setGalleryIndex((prev) => (prev - 1 + currentGallery.length) % currentGallery.length)

    // 🚀 CURVAS DE BÉZIER OPTIMIZADAS PARA GPU (Aceleración por Hardware)
    const modalVariants: Variants = {
        hidden: {
            opacity: 0,
            y: typeof window !== 'undefined' && window.innerWidth < 768 ? "100%" : 0,
            x: typeof window !== 'undefined' && window.innerWidth >= 768 ? "100%" : 0,
            willChange: "transform, opacity" // Pre-reserva memoria VRAM
        },
        visible: {
            opacity: 1,
            y: 0,
            x: 0,
            transition: { type: "tween", ease: [0.16, 1, 0.3, 1], duration: 0.45 },
            willChange: "auto" // Libera la GPU al terminar para ahorrar batería
        },
        exit: {
            opacity: 0,
            y: typeof window !== 'undefined' && window.innerWidth < 768 ? "100%" : 0,
            x: typeof window !== 'undefined' && window.innerWidth >= 768 ? "100%" : 0,
            transition: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.35 },
            willChange: "transform, opacity"
        }
    }



    const isCompletelyOutOfStock = variants.length > 0
        ? variants.every(v => (v.stock || 0) <= 0)
        : (product?.stock || 0) <= 0;

    // 🚀 EVALUACIÓN ARQUITECTÓNICA UNIVERSAL DE VARIANTES (Cero Sesgo de Nicho)
    const isModelOption = availableColors.length > 0 &&
        (!availableColors[0].hex || availableColors[0].hex === 'transparent' || availableColors[0].hex === '#transparent');

    const isSingleSizeOnlyGroup = availableColors.length === 1 && isModelOption &&
        ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar', ''].includes((availableColors[0].name || '').trim().toLowerCase());

    const shouldShowSizeSelector = availableSizes.length > 1 || (
        isSingleSizeOnlyGroup &&
        availableSizes.length === 1 &&
        !['única', 'unica'].includes((availableSizes[0]?.size || '').trim().toLowerCase())
    );

    const isRestaurantStore = storeConfig?.store_type === 'restaurant';

    const buttonText = isCompletelyOutOfStock ? 'Agotado'
        : (variants.length > 0 && !selectedColor) ? (isModelOption ? 'Selecciona una opción' : 'Elige un color')
            : (variants.length > 0 && !selectedSize) ? (isRestaurantStore ? 'Elige tamaño' : 'Elige una talla')
                : 'Agregar';

    // 💎 1. MOTOR DE LOGÍSTICA DE 2 NIVELES (SLA Personalizado del Comerciante + Canales Reales con SVGs)
    const realLogisticsInfo = useMemo(() => {
        if (isCompletelyOutOfStock || storeConfig?.shipping_config?.show_badge === false) return null;
        if (product?.requires_shipping === false) return null;

        const sc = storeConfig?.shipping_config || {};
        const sm = sc.methods || {};

        // Nivel 1: Condición / Tiempo de despacho editado por el comerciante (Por Producto > Global)
        const customTitle = product?.shipping_badge_title?.trim() || sc.global_badge_title?.trim() || null;
        const customDesc = product?.shipping_badge_desc?.trim() || sc.global_badge_desc?.trim() || null;

        // Nivel 2: Modalidades y Agencias Reales Activas (Tolerante a .methods y raíz)
        const hasPickup = Boolean(sm.pickup ?? sc.pickup);
        const hasLocalDelivery = Boolean(sm.delivery ?? sc.delivery);
        const hasMrw = Boolean(sm.mrw ?? sm.MRW ?? sc.mrw ?? sc.MRW);
        const hasZoom = Boolean(sm.zoom ?? sm.ZOOM ?? sc.zoom ?? sc.ZOOM);
        const hasTealca = Boolean(sm.tealca ?? sm.TEALCA ?? sc.tealca ?? sc.TEALCA);
        const hasNationalCouriers = hasMrw || hasZoom || hasTealca;
        const isFreeNational = Boolean(sc.national_shipping_is_free && hasNationalCouriers);
        const hasAnyActiveChannel = hasPickup || hasLocalDelivery || hasNationalCouriers;

        if (!customTitle && !customDesc && !hasAnyActiveChannel) return null;

        return {
            customTitle,
            customDesc,
            hasPickup,
            hasLocalDelivery,
            hasMrw,
            hasZoom,
            hasTealca,
            isFreeNational,
            hasAnyActiveChannel
        };
    }, [isCompletelyOutOfStock, product?.requires_shipping, product?.shipping_badge_title, product?.shipping_badge_desc, storeConfig?.shipping_config]);

    // 💎 RENDERIZADOR EDITORIAL DE LOGÍSTICA (Sin cajas redundantes, con Hilos Finos y Wordmarks SVG)
    const renderUnifiedShippingContent = (isMono: boolean = false) => {
        if (!realLogisticsInfo) return null;
        const {
            customTitle,
            customDesc,
            hasPickup,
            hasLocalDelivery,
            hasMrw,
            hasZoom,
            hasTealca,
            isFreeNational,
            hasAnyActiveChannel
        } = realLogisticsInfo;

        return (
            <div className="pt-3 pb-2 space-y-3.5">
                {/* NIVEL 1: Condición / Tiempo de Despacho (Editado por la tienda o en el producto) */}
                {(customTitle || customDesc) && (
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-col gap-0.5">
                            {customTitle && (
                                <span className={`text-xs font-bold uppercase tracking-wider text-[var(--store-text-main)] ${isMono ? 'font-mono' : ''}`}>
                                    {customTitle}
                                </span>
                            )}
                            {customDesc && (
                                <span className={`text-xs text-[var(--store-surface-text)] leading-relaxed ${isMono ? 'font-mono text-[11px]' : ''}`}>
                                    {customDesc}
                                </span>
                            )}
                        </div>
                        {isFreeNational && (
                            <span className="text-[10px] font-mono font-bold text-[var(--store-incentive)] border-b border-[var(--store-incentive)]/40 pb-[1px] shrink-0">
                                Envío Gratis
                            </span>
                        )}
                    </div>
                )}

                {/* NIVEL 2: Canales y Agencias Oficiales Habilitadas en la Tienda (Con SVGs Reales, Sin Cajas) */}
                {hasAnyActiveChannel && (
                    <div className={`${(customTitle || customDesc) ? 'pt-3 border-t border-[var(--store-border)]/35' : ''} space-y-2.5`}>
                        <div className="flex items-center justify-between gap-2">
                            <span className={`text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] ${isMono ? 'font-mono' : ''}`}>
                                Canales disponibles
                            </span>
                            {isFreeNational && !customTitle && !customDesc && (
                                <span className="text-[10px] font-mono font-bold text-[var(--store-incentive)] border-b border-[var(--store-incentive)]/40 pb-[1px]">
                                    Envío Gratis
                                </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                            {hasPickup && (
                                <div className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--store-text-main)] ${isMono ? 'font-mono text-[11px]' : ''}`}>
                                    <Store size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                    <span>Retiro en tienda</span>
                                </div>
                            )}

                            {hasLocalDelivery && (
                                <div className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--store-text-main)] ${isMono ? 'font-mono text-[11px]' : ''}`}>
                                    <Truck size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                    <span>Delivery local</span>
                                </div>
                            )}

                            {hasMrw && (
                                <div className="h-5 w-14 flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block" title="Envíos por MRW">
                                    <MrwIcon className="h-full w-full object-contain" />
                                </div>
                            )}

                            {hasZoom && (
                                <div className="h-5 w-14 flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block" title="Envíos por Zoom">
                                    <ZoomIcon className="h-full w-full object-contain" />
                                </div>
                            )}

                            {hasTealca && (
                                <div className="h-5 w-14 flex items-center justify-start shrink-0 text-[var(--store-text-main)] [&_svg]:h-full [&_svg]:w-full [&_svg]:block" title="Envíos por Tealca">
                                    <TealcaIcon className="h-full w-full object-contain" />
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    // 💎 2. MOTOR DE MÉTODOS DE PAGO REALES CON SUS LOGOS OFICIALES (Cero Cajas de Botón)
    const activePaymentMethodsList = useMemo(() => {
        const pc = storeConfig?.payment_config || {};
        const list: { label: string; icon: string }[] = [];
        if (pc.pago_movil?.active || pc.skylink?.active || pc.pago_flash?.active) {
            list.push({ label: 'Pago Móvil', icon: 'fluent:phone-checkmark-24-regular' });
        }
        if (pc.zelle?.active) list.push({ label: 'Zelle', icon: 'simple-icons:zelle' });
        if (pc.binance?.active) list.push({ label: 'Binance', icon: 'simple-icons:binance' });
        if (pc.cash?.active) list.push({ label: 'Efectivo', icon: 'bi:cash' });
        if (pc.transferencia?.active) list.push({ label: 'Transferencia', icon: 'ph:bank-bold' });
        if (pc.zinli?.active) list.push({ label: 'Zinli', icon: 'mdi:wallet-bifold' });
        if (pc.wally?.active) list.push({ label: 'Wally', icon: 'solar:wallet-bold' });
        if (pc.paypal?.active) list.push({ label: 'PayPal', icon: 'simple-icons:paypal' });
        return list;
    }, [storeConfig?.payment_config]);

    // 💎 3. GATILLO TÁCTICO 1-TAP PARA PRECIO MAYORISTA CON VALIDACIÓN DEFENSIVA DE STOCK
    const [wholesaleNotice, setWholesaleNotice] = useState<string | null>(null);
    const wholesaleNoticeTimerRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        setWholesaleNotice(null);
    }, [selectedColor, selectedSize, activeProductKey]);

    const triggerWholesaleNotice = (msg: string) => {
        if (wholesaleNoticeTimerRef.current) clearTimeout(wholesaleNoticeTimerRef.current);
        setWholesaleNotice(msg);
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([10, 25, 10]);
        wholesaleNoticeTimerRef.current = setTimeout(() => {
            setWholesaleNotice(null);
        }, 4200);
    };

  const fixedProductWholesale =
        product?.wholesale_price_usd !== null &&
        product?.wholesale_price_usd !== undefined &&
        Number(product?.wholesale_price_usd) > 0
            ? Number(product.wholesale_price_usd)
            : null;

    const hasWholesaleOffer = Boolean(
        !isCompletelyOutOfStock &&
        product?.catalog_visibility !== 'retail_only' &&
        product?.wholesale_active &&
        Number(product?.wholesale_min_qty) > 0 &&
        (Number(product?.wholesale_discount_pct) > 0 || fixedProductWholesale !== null)
    );

    const handleApplyWholesaleQty = () => {
        if (!hasWholesaleOffer) return;
        const targetMin = Number(product.wholesale_min_qty);

        if (variants.length > 0) {
            const totalAvailableAcrossVariants = variants.reduce((acc, v) => acc + Math.max(0, Number(v.stock) || 0), 0);
            if (totalAvailableAcrossVariants < targetMin) {
                triggerWholesaleNotice(
                    `Inventario insuficiente para compra al mayor (quedan ${totalAvailableAcrossVariants} und. disponibles de ${targetMin} requeridas).`
                );
                return;
            }

            if (!selectedColor || !selectedSize) {
                const missingLabel = !selectedColor
                    ? (isModelOption ? 'una opción' : 'un color')
                    : (isRestaurantStore ? 'un tamaño' : 'una talla');
                setErrorShake(!selectedColor ? 'color' : 'size');
                if (!selectedColor) {
                    colorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } else {
                    sizeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                triggerWholesaleNotice(
                    `Selecciona primero ${missingLabel} para verificar si cuenta con las ${targetMin} unidades al mayor.`
                );
                return;
            }

            if (currentMaxStock < targetMin) {
                triggerWholesaleNotice(
                    `Esta variante solo cuenta con ${currentMaxStock} ${currentMaxStock === 1 ? 'unidad disponible' : 'unidades disponibles'} (mínimo requerido al mayor: ${targetMin} und).`
                );
                return;
            }
        } else {
            const simpleStock = Number(product?.stock || 0);
            if (simpleStock < targetMin) {
                triggerWholesaleNotice(
                    `Este artículo solo cuenta con ${simpleStock} ${simpleStock === 1 ? 'unidad disponible' : 'unidades disponibles'} (mínimo requerido al mayor: ${targetMin} und).`
                );
                return;
            }
        }

        setWholesaleNotice(null);
        setQuantity(targetMin);
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(15);
    };

    // 💎 4. COMPONENTE POLIMÓRFICO: BULK CURVE PICKER (MODO MAYORISTA) O COMPARADOR 2 COLUMNAS (DETAL)
    const renderWholesaleMatrix = (styleVariant: 'editorial' | 'brutalist' | 'modular_tech' | 'food_menu' | 'universal') => {
        // A. MODO SHOWROOM MAYORISTA: Selector de Curva para Variantes o Atajos Rápidos para Producto Simple
        if (isWholesaleView && !isCompletelyOutOfStock) {
            if (variants.length > 1) {
                return (
                    <WholesaleCurvePicker
                        product={product}
                        variants={variants}
                        wholesaleConfig={wholesaleConfig}
                        activeRate={activeRate}
                        cardStyle={activeTheme.layout?.card_style || 'standard'}
                        onAdded={() => onClose()}
                    />
                );
            }

            const baseQuickMin = product?.wholesale_active
                ? Math.max(2, Number(product.wholesale_min_qty || 6))
                : wholesaleConfig.requirement_type === 'min_items'
                    ? wholesaleConfig.min_items
                    : 6;

            const quickSteps = Array.from(new Set([3, baseQuickMin, baseQuickMin * 2]))
                .filter((n) => n > 1 && n <= Math.max(currentMaxStock, 1))
                .slice(0, 3);

            if (quickSteps.length === 0) return null;

            const isSharp = styleVariant === 'brutalist';

            return (
                <div className="flex items-center justify-between gap-2 py-2.5 border-y border-[var(--store-border)]/45">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--store-surface-text)]">
                        Cantidad rápida
                    </span>
                    <div className="flex items-center gap-1.5">
                        {quickSteps.map((stepQty) => (
                            <button
                                key={stepQty}
                                type="button"
                                onClick={() => setQuantity(stepQty)}
                                className={`px-3 py-1 text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                                    isSharp ? 'rounded-none' : 'rounded-full'
                                } ${
                                    quantity === stepQty
                                        ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]'
                                        : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)]/70 hover:border-[var(--store-text-main)]'
                                }`}
                            >
                                {stepQty} und
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        // B. MODO DETAL: Comparador B2B de 2 Columnas
        if (!hasWholesaleOffer) return null;

        const minQty = Number(product.wholesale_min_qty);
        const wRes = resolveProductWholesalePricing(product, null, wholesaleConfig);
        const baseUnit = wRes.retailListPrice;
        const wholesaleUnit = wRes.wholesaleListPrice;
        const discountPct = Math.round(wRes.effectiveDiscountPct);
        const isWholesaleApplied = quantity >= minQty;

        const isSharp = styleVariant === 'brutalist';
        const isMinimal = styleVariant === 'editorial';

        return (
            <div className="space-y-2">
                <div
                    className={`grid grid-cols-2 divide-x divide-[var(--store-border)]/60 overflow-hidden border-[length:var(--border-width-ui)] border-[var(--store-border)] bg-[var(--store-bg)] ${isSharp || isMinimal ? 'rounded-none' : 'rounded-[var(--radius-card)]'
                        }`}
                >
                    <div className="p-3.5 flex flex-col justify-between gap-1.5 bg-[var(--store-surface)]/40 min-w-0">
                        <span className={`text-[10px] font-medium text-[var(--store-surface-text)] whitespace-nowrap truncate ${isSharp ? 'font-mono uppercase' : ''}`}>
                            1 a {minQty - 1} und
                        </span>
                        <div className="flex items-baseline gap-1 whitespace-nowrap">
                            <span className={`text-base md:text-lg font-bold text-[var(--store-text-main)] tabular-nums tracking-tight leading-none ${isSharp ? 'font-mono' : ''}`}>
                                {formatUSD(baseUnit)}
                            </span>
                            <span className="text-[10px] text-[var(--store-surface-text)] font-normal">
                                c/u
                            </span>
                        </div>
                        <span className={`text-[10px] text-[var(--store-surface-text)]/80 whitespace-nowrap truncate ${isSharp ? 'font-mono' : ''}`}>
                            Precio unitario
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleApplyWholesaleQty}
                        className={`p-3.5 flex flex-col justify-between gap-1.5 text-left transition-colors cursor-pointer min-w-0 active:scale-[0.99] ${isWholesaleApplied
                                ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)]'
                                : 'bg-[var(--store-surface)] text-[var(--store-text-main)] hover:bg-[var(--store-text-main)]/[0.03]'
                            }`}
                    >
                        <div className="w-full flex items-center justify-between gap-1.5 whitespace-nowrap">
                            <span className={`text-[10px] font-bold uppercase tracking-wider truncate ${isWholesaleApplied ? 'text-[var(--store-primary-text)]/90' : 'text-[var(--store-text-main)]'
                                } ${isSharp ? 'font-mono' : ''}`}>
                                Al Mayor ({minQty}+)
                            </span>
                            {discountPct > 0 && (
                                <span
                                    className={`text-[10px] font-mono font-black tracking-tight shrink-0 ${isWholesaleApplied ? 'text-[var(--store-primary-text)]' : 'text-[var(--store-incentive)]'
                                        }`}
                                >
                                    -{discountPct}%
                                </span>
                            )}
                        </div>

                        <div className="flex items-baseline gap-1 whitespace-nowrap">
                            <span className={`text-base md:text-lg font-black tabular-nums tracking-tight leading-none ${isSharp ? 'font-mono' : ''}`}>
                                {formatUSD(wholesaleUnit)}
                            </span>
                            <span className={`text-[10px] font-normal ${isWholesaleApplied ? 'text-[var(--store-primary-text)]/80' : 'text-[var(--store-surface-text)]'
                                }`}>
                                c/u
                            </span>
                        </div>

                        <div className="flex items-center gap-1 whitespace-nowrap">
                            <span className={`text-[10px] font-semibold tracking-tight truncate ${isWholesaleApplied
                                    ? 'text-[var(--store-primary-text)]'
                                    : 'text-[var(--store-text-main)] underline decoration-[var(--store-border)] underline-offset-4'
                                } ${isSharp ? 'font-mono' : ''}`}>
                                {isWholesaleApplied ? '✓ Tarifa aplicada' : `Aplicar ${minQty} und →`}
                            </span>
                        </div>
                    </button>
                </div>

                <AnimatePresence>
                    {wholesaleNotice && (
                        <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2 }}
                            className="flex items-start gap-2 px-1 pt-0.5 text-[11px] text-[var(--store-surface-text)] leading-snug"
                        >
                            <AlertCircle size={13} className="text-[var(--store-text-main)] shrink-0 mt-0.5" />
                            <span>{wholesaleNotice}</span>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        );
    };

    // 💎 5. COMPONENTE POLIMÓRFICO: INCENTIVO EN DIVISAS (Nivel Awwwards, Cero Barras Laterales IA)
    const renderForeignCurrencyIncentive = (
        styleVariant: 'editorial' | 'brutalist' | 'modular_tech' | 'food_menu' | 'dense_hardware' | 'universal'
    ) => {
        if (!pricing.hasDiscount || pricing.exactSavings <= 0 || isCompletelyOutOfStock) return null;

        const savingsPct =
            pricing.listPrice > 0
                ? Math.round((pricing.exactSavings / pricing.listPrice) * 100)
                : 0;

        // 1. EDITORIAL (Minimal Luxury): Desvanecido sin borde + rounded-l-sm
        if (styleVariant === 'editorial') {
            return (
                <div
                    className="mt-4 inline-flex items-center flex-wrap gap-x-3 gap-y-1 pl-3 pr-8 py-2 rounded-l-sm w-fit leading-none"
                    style={{
                        background:
                            'linear-gradient(to right, color-mix(in srgb, var(--store-incentive) 18%, transparent) 0%, color-mix(in srgb, var(--store-incentive) 6%, transparent) 68%, transparent 100%)',
                        color: 'var(--store-incentive)'
                    }}
                >
                    <div className="inline-flex items-center gap-1.5">
                        <Flame size={12} className="fill-current shrink-0" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
                            Divisas:{' '}
                            <strong className="text-xs font-bold tabular-nums tracking-wider">
                                {formatUSD(pricing.cashPrice)}
                            </strong>
                        </span>
                    </div>
                    <span className="w-px h-3 bg-[var(--store-incentive)]/30 shrink-0" aria-hidden="true" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] opacity-90 tabular-nums">
                        Ahorras {formatUSD(pricing.exactSavings)}
                    </span>
                </div>
            );
        }

        // 2. BRUTALIST (Streetwear Modern): Desvanecido puro sin borde ni barra lateral
        if (styleVariant === 'brutalist') {
            return (
                <div
                    className="mt-3.5 inline-flex items-center flex-wrap gap-x-3 gap-y-1 pl-3 pr-8 py-2 rounded-l-sm w-fit font-mono leading-none"
                    style={{
                        background:
                            'linear-gradient(to right, color-mix(in srgb, var(--store-incentive) 20%, transparent) 0%, color-mix(in srgb, var(--store-incentive) 7%, transparent) 68%, transparent 100%)',
                        color: 'var(--store-incentive)'
                    }}
                >
                    <span className="text-[10px] font-medium uppercase tracking-[0.14em]">
                        En divisas:{' '}
                        <strong className="text-xs font-black tabular-nums">
                            {formatUSD(pricing.cashPrice)}
                        </strong>
                    </span>
                    <span className="w-px h-3 bg-[var(--store-incentive)]/35 shrink-0" aria-hidden="true" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-90 tabular-nums">
                        Ahorras {formatUSD(pricing.exactSavings)}
                    </span>
                </div>
            );
        }

        // 3. BEAUTY POP (food_menu): Desvanecido orgánico sin borde + rounded-l-full
        if (styleVariant === 'food_menu') {
            return (
                <div
                    className="mt-3.5 inline-flex items-center flex-wrap gap-x-2.5 gap-y-1 pl-3.5 pr-8 py-2 rounded-l-full w-fit leading-none"
                    style={{
                        background:
                            'linear-gradient(to right, color-mix(in srgb, var(--store-incentive) 20%, transparent) 0%, color-mix(in srgb, var(--store-incentive) 7%, transparent) 68%, transparent 100%)',
                        color: 'var(--store-incentive)'
                    }}
                >
                    <div className="inline-flex items-center gap-1.5">
                        <Flame size={13} className="fill-current shrink-0" />
                        <span className="text-xs font-medium">
                            En divisas:{' '}
                            <strong className="font-bold tabular-nums">
                                {formatUSD(pricing.cashPrice)}
                            </strong>
                        </span>
                    </div>
                    <span className="w-px h-3 bg-[var(--store-incentive)]/30 shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-semibold opacity-90 tabular-nums">
                        Ahorras {formatUSD(pricing.exactSavings)}
                    </span>
                </div>
            );
        }

        // 4. MODULAR TECH (Apple / Linear): Tarjeta de Balance Financiero Limpia (Cero barras laterales)
        if (styleVariant === 'modular_tech') {
            return (
                <div className="mt-4 w-full px-4 py-3 bg-[var(--store-surface)] border border-[var(--store-border)]/70 rounded-[var(--radius-card)] flex items-center justify-between gap-4">
                    <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-[10px] font-medium text-[var(--store-surface-text)] tracking-wide leading-none">
                            Precio en divisas
                        </span>
                        <span className="text-lg font-black font-mono text-[var(--store-text-main)] tabular-nums tracking-tight leading-none mt-1">
                            {formatUSD(pricing.cashPrice)}
                        </span>
                    </div>

                    <div className="flex flex-col items-end gap-0.5 shrink-0 text-right">
                        <span
                            className="text-xs font-mono font-bold tabular-nums leading-none"
                            style={{ color: 'var(--store-incentive)' }}
                        >
                            Ahorras {formatUSD(pricing.exactSavings)}
                        </span>
                        {savingsPct > 0 && (
                            <span className="text-[10px] font-mono text-[var(--store-surface-text)] leading-none mt-1 tabular-nums">
                                {savingsPct}% menos en efectivo / divisas
                            </span>
                        )}
                    </div>
                </div>
            );
        }

        // 5. INDUSTRIAL PRO (Dieter Rams / Braun): Retícula Tabular 2-Celdas de 1px (Cero barras de acento)
        if (styleVariant === 'dense_hardware') {
            return (
                <div className="mt-4 grid grid-cols-2 divide-x divide-[var(--store-border)] border border-[var(--store-border)] rounded-none bg-[var(--store-bg)] font-mono">
                    <div className="px-3.5 py-2.5 flex flex-col justify-between gap-1">
                        <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] leading-none">
                            En divisas
                        </span>
                        <span
                            className="text-base font-black tabular-nums tracking-tight leading-none"
                            style={{ color: 'var(--store-incentive)' }}
                        >
                            {formatUSD(pricing.cashPrice)}
                        </span>
                    </div>

                    <div className="px-3.5 py-2.5 bg-[var(--store-surface)]/50 flex flex-col justify-between gap-1">
                        <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] leading-none">
                            Ahorro directo
                        </span>
                        <div className="flex items-baseline gap-1.5 leading-none">
                            <span className="text-base font-bold text-[var(--store-text-main)] tabular-nums tracking-tight">
                                -{formatUSD(pricing.exactSavings)}
                            </span>

                        </div>
                    </div>
                </div>
            );
        }

        // 6. PREZISO UNIVERSAL (Classic): Franja Editorial Abierta con Hilos Horizontales (Cero cajas artificiales)
        return (
            <div className="mt-5 py-3 border-y border-[var(--store-border)]/65 flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-xs font-medium text-[var(--store-surface-text)] tracking-tight whitespace-nowrap">
                        En divisas
                    </span>
                    <span className="text-lg font-black text-[var(--store-text-main)] tabular-nums tracking-tight leading-none">
                        {formatUSD(pricing.cashPrice)}
                    </span>
                </div>

                <div className="flex items-baseline gap-1.5 shrink-0 text-right">
                    <span
                        className="text-xs font-bold tabular-nums tracking-tight leading-none mr-4"
                        style={{ color: 'var(--store-incentive)' }}
                    >
                        Ahorras {formatUSD(pricing.exactSavings)}
                    </span>

                </div>
            </div>
        );
    };
    // 💎 6. COMPONENTE POLIMÓRFICO: MÉTODOS DE PAGO CON LOGOS REALES (Sin Cajas de Botón)
    const renderRealPaymentPills = (isMono: boolean = false) => {
        if (activePaymentMethodsList.length === 0) return null;
        return (
            <div className="pt-4 border-t border-[var(--store-border)]/30">
                <span className={`text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] block mb-3 ${isMono ? 'font-mono' : ''}`}>
                    Métodos de pago aceptados
                </span>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                    {activePaymentMethodsList.map((pm) => (
                        <div
                            key={pm.label}
                            className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--store-text-main)] ${isMono ? 'font-mono text-[11px]' : ''
                                }`}
                        >
                            <Icon icon={pm.icon} width={15} height={15} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                            <span>{pm.label}</span>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const resolvedCategoryLabel = product?.category?.trim() || storeConfig?.name || 'Catálogo';


    // 🌟 PRUEBA SOCIAL EDITORIAL (Montaje Lazy únicamente cuando existen reseñas aprobadas)
    const productRatingCount = Number(product?.rating_count || 0);
    const productRatingAvg = Number(product?.rating_avg || 0);
    const hasProductReviews = productRatingCount > 0 && productRatingAvg > 0;

    const renderRatingAnchorPill = (isMono: boolean = false, centered: boolean = false) => {
        if (!hasProductReviews) return null;
        return (
            <button
                type="button"
                onClick={() => {
                    document.getElementById('modal-product-reviews')?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                }}
                className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--store-text-main)] hover:opacity-75 transition-opacity cursor-pointer ${isMono ? 'font-mono' : ''
                    } ${centered ? 'mx-auto md:mx-0' : ''}`}
            >
                <Star size={12} className="fill-amber-400 text-amber-400 shrink-0" />
                <span className="font-bold tabular-nums">{productRatingAvg.toFixed(1)}</span>
                <span className="text-[var(--store-surface-text)] underline decoration-[var(--store-border)] underline-offset-4">
                    ({productRatingCount} {productRatingCount === 1 ? 'reseña' : 'reseñas'})
                </span>
            </button>
        );
    };

    const renderProductReviewsBlock = (isMono: boolean = false) => {
        if (!hasProductReviews || !product?.id) return null;
        return (
            <div id="modal-product-reviews" className="scroll-mt-6">
                <ProductReviewsSection
                    productId={Number(product.id)}
                    ratingAvg={productRatingAvg}
                    ratingCount={productRatingCount}
                    ratingDistribution={product.rating_distribution}
                    storeName={storeConfig?.name}
                    isMono={isMono}
                />
            </div>
        );
    };

    const shareSheetNode = (
        <StorefrontShareSheet
            isOpen={isShareSheetOpen}
            onClose={() => setIsShareSheetOpen(false)}
            productName={product?.name || 'Producto'}
            productImage={currentGallery[0] || product?.image_url || null}
            priceUsd={pricing.listPrice}
            storeName={storeConfig?.name}
            shareUrl={productShareUrl}
        />
    );

    // =========================================================================
    // 💎 VARIANTE: TEMA 3 (MINIMAL LUXURY MODAL)
    // =========================================================================
    if (activeTheme.layout?.card_style === 'editorial') {
        return (
            <>
                <AnimatePresence>
                    {isOpen && (
                        <div key="modal-luxury-portal" className="fixed inset-0 z-60 flex items-end md:items-stretch justify-end">
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.4 } }} exit={{ opacity: 0 }} className={`absolute inset-0 bg-black/40 backdrop-blur-md transition-opacity duration-200 ${isHiding ? 'opacity-0' : 'opacity-100'}`} onClick={onClose} />

                            <motion.div variants={modalVariants} initial="hidden" animate="visible" exit="exit" className={`relative bg-[var(--store-bg)] w-full md:w-[600px] lg:w-[800px] h-[100dvh] max-h-[100dvh] md:h-full rounded-t-[var(--radius-card)] md:rounded-none flex flex-col md:flex-row overflow-hidden shadow-2xl md:border-l border-[var(--store-border)]/30 will-change-transform transition-opacity duration-200 ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>

                                <button onClick={onClose} className="absolute top-4 right-4 z-50 p-2 rounded-full hover:bg-black/5 transition-colors text-[var(--store-text-main)] active:scale-95">
                                    <X size={24} strokeWidth={1} />
                                </button>

                                <div className="absolute top-4 left-4 z-50 flex items-center gap-1">
                                    <button onClick={(e) => { e.stopPropagation(); document.dispatchEvent(new CustomEvent('toggleFavorite', { detail: product })); }} className={`p-2 rounded-full transition-colors active:scale-95 ${isFavorite ? 'text-[var(--store-action-favorite)]' : 'text-[var(--store-text-main)] hover:text-[var(--store-action-favorite)]'}`} aria-label="Favorito">
                                        <Heart size={22} strokeWidth={1.5} className={isFavorite ? "fill-current" : ""} />
                                    </button>
                                    <button type="button" onClick={handleShareProduct} className="p-2 rounded-full hover:bg-black/5 transition-colors text-[var(--store-text-main)] active:scale-95 cursor-pointer" aria-label="Compartir producto" title="Compartir producto">
                                        {isSharedCopied ? <Check size={20} strokeWidth={1.75} className="text-emerald-600" /> : <Share2 size={20} strokeWidth={1.5} />}
                                    </button>
                                </div>

                                {/* SCROLL CONTAINER */}
                                <div className="w-full h-full overflow-y-auto md:overflow-hidden flex flex-col md:flex-row pb-[100px] md:pb-0 no-scrollbar">

                                    {/* 1. VISOR DE IMÁGENES (Minimal Luxury Filmstrip) */}
                                    <div className="w-full md:w-1/2 h-auto md:h-full flex flex-col shrink-0 border-b md:border-b-0 md:border-r border-[var(--store-border)]/30 bg-transparent">

                                        <div className="w-full flex-1 p-6 md:p-12 flex items-center justify-center min-h-[350px] md:min-h-0">
                                            <div
                                                className="relative w-full h-auto flex items-center justify-center group overflow-hidden cursor-zoom-in rounded-[var(--radius-card)] shadow-[var(--shadow-ui)] border border-[var(--store-border)]/20"
                                                style={{
                                                    aspectRatio: aspectRatioValue, maxHeight: '100%',
                                                    backgroundColor: activeTheme.layout?.card_media?.bg_color || 'var(--store-surface)'
                                                }}
                                                onMouseMove={handleZoomMove}
                                                onMouseEnter={handleZoomEnter}
                                                onMouseLeave={() => setZoomData(prev => ({ ...prev, show: false }))}
                                                onClick={() => { setIsLightboxOpen(true); setLightboxIndex(galleryIndex); }}
                                            >
                                                {currentGallery.length > 0 ? (
                                                    <>
                                                        <Image id="modal-main-image" src={getOptimizedUrl(currentGallery[galleryIndex])} alt={product?.name || "Producto"} fill sizes="(max-width: 768px) 100vw, 50vw" className={`object-${isContainFit ? 'contain p-4' : 'cover'} transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] ${!zoomData.show ? 'group-hover:scale-[1.03]' : ''}`} />

                                                        {zoomData.show && (
                                                            <div className="hidden md:block absolute pointer-events-none bg-[var(--store-text-main)]/5 border border-white/60 backdrop-blur-[1px] shadow-sm z-20 rounded-md" style={{ width: '24%', height: '24%', left: `${zoomData.mouseX}%`, top: `${zoomData.mouseY}%`, transform: 'translate(-50%, -50%)' }} />
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-2xl font-heading text-[var(--store-border)]">{storeConfig?.name || 'Catálogo'}</span>
                                                )}
                                            </div>
                                        </div>

                                        {currentGallery.length > 1 && (
                                            <div className="w-full h-[80px] md:h-[100px] border-t border-[var(--store-border)]/30 flex gap-2.5 p-2.5 md:p-3 overflow-x-auto no-scrollbar snap-x shrink-0 bg-[var(--store-bg)]/40">
                                                {currentGallery.map((img, idx) => (
                                                    <button key={`thumb-${idx}`} onClick={(e) => { e.stopPropagation(); setGalleryIndex(idx); }} className={`relative h-full aspect-[4/5] rounded-md overflow-hidden shrink-0 snap-start transition-all duration-300 active:scale-95 ${idx === galleryIndex ? 'ring-1 ring-offset-2 ring-[var(--store-text-main)] opacity-100' : 'opacity-40 hover:opacity-100'}`}>
                                                        <Image src={getOptimizedUrl(img)} alt={`Miniatura ${idx + 1}`} fill sizes="80px" className="object-cover" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. DETALLES EDITORIALES */}
                                    <div className="w-full h-auto md:h-full md:w-1/2 flex flex-col relative bg-[var(--store-bg)]">
                                        <div className="flex-1 overflow-visible md:overflow-y-auto p-6 md:p-10 space-y-7 no-scrollbar pb-6 md:pb-[120px]">
                                            <div className="text-center md:text-left">
                                                <span className="text-[9px] font-bold text-[var(--store-surface-text)] uppercase tracking-[0.25em] leading-none mb-3 block">
                                                    {resolvedCategoryLabel}
                                                </span>
                                                <h2 className="text-2xl md:text-4xl font-heading text-[var(--store-text-main)] leading-tight mb-4">
                                                    {product?.name}
                                                </h2>
                                                {renderRatingAnchorPill(false, true)}

                                                {pricing.promoBadgeText && (
                                                    <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--store-text-main)] text-[var(--store-bg)] text-[9px] uppercase tracking-[0.15em] font-bold">
                                                        <Sparkles size={12} /> {pricing.promoBadgeText}
                                                    </div>
                                                )}

                                                <div className="flex items-baseline justify-center md:justify-start gap-3 mt-2">
                                                    {pricing.isPromo && (
                                                        <span className="text-sm md:text-base text-[var(--store-surface-text)] line-through decoration-[0.5px]">
                                                            {formatUSD(pricing.compareAt)}
                                                        </span>
                                                    )}
                                                    <span className={`text-2xl md:text-3xl font-medium tracking-wide ${pricing.isPromo ? 'text-[var(--store-badge-discount-bg)]' : 'text-[var(--store-text-main)]'}`}>
                                                        {formatUSD(pricing.listPrice)}
                                                    </span>
                                                    <span className="text-xs text-[var(--store-surface-text)] font-medium tabular-nums">
                                                        {formatVES(pricing.priceInBs)}
                                                    </span>
                                                </div>

                                                <div className="flex justify-center md:justify-start">
                                                    {renderForeignCurrencyIncentive('editorial')}
                                                </div>

                                                {storeConfig?.show_tax_in_catalog && storeConfig?.fiscal_profile !== 'informal' && !product?.is_tax_exempt && (
                                                    <div className="mt-2 text-[9px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] flex items-center justify-center md:justify-start gap-1">
                                                        <Receipt size={10} /> + {formatUSD(pricing.listPrice * ((storeConfig?.default_tax_percentage || 16) / 100))} IVA
                                                    </div>
                                                )}

                                                {isCompletelyOutOfStock && (
                                                    <div className="mt-4 inline-block px-3 py-1 bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] text-[9px] font-bold uppercase tracking-[0.2em]">
                                                        Agotado
                                                    </div>
                                                )}
                                            </div>

                                            {/* Matriz B2B Interactiva 1-Tap */}
                                            {renderWholesaleMatrix('editorial')}

                                            {/* Variantes */}
                                            {!loading && variants.length > 0 && !isCompletelyOutOfStock && (
                                                <div className="space-y-6">
                                                    {!isSingleSizeOnlyGroup && (
                                                        <motion.div
                                                            ref={colorSectionRef}
                                                            animate={errorShake === 'color' ? { x: [-5, 5, -5, 5, 0] } : {}}
                                                            transition={{ duration: 0.4 }}
                                                            className="scroll-mt-24"
                                                        >
                                                            <div className="flex items-center justify-between mb-3">
                                                                <span className="text-[9px] uppercase tracking-[0.2em] text-[var(--store-surface-text)]">
                                                                    {isModelOption ? 'Opción' : 'Color'} <strong className="text-[var(--store-text-main)] font-bold ml-1">{selectedColor || ''}</strong>
                                                                </span>
                                                                {!selectedColor && (
                                                                    <span className="font-heading italic text-[11px] text-[var(--store-text-main)] tracking-wider">
                                                                        * Seleccionar
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex flex-wrap gap-4">
                                                                {availableColors.map((c: any, idx: number) => (
                                                                    <button
                                                                        key={c.name || `luxury-col-${idx}`}
                                                                        onClick={() => {
                                                                            if (c.isAvailable) {
                                                                                setSelectedColor(c.name);
                                                                                const sizesForColor = variants.filter(v => v.color_name === c.name);
                                                                                if (sizesForColor.length === 1) setSelectedSize(sizesForColor[0].size);
                                                                                else setSelectedSize(null);
                                                                                setErrorShake(null);
                                                                            }
                                                                        }}
                                                                        disabled={!c.isAvailable}
                                                                        className={`relative flex items-center justify-center transition-all ${c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? `w-7 h-7 rounded-full ring-1 ring-offset-2 ${selectedColor === c.name ? 'ring-[var(--store-text-main)]' : 'ring-[var(--store-border)] hover:ring-[var(--store-text-main)]'}` : `text-xs font-medium pb-1 border-b ${selectedColor === c.name ? 'border-[var(--store-text-main)] text-[var(--store-text-main)]' : 'border-transparent text-[var(--store-surface-text)] hover:text-[var(--store-text-main)]'}`} ${!c.isAvailable ? 'opacity-30 cursor-not-allowed' : (!selectedColor ? 'opacity-75 hover:opacity-100' : '')}`}
                                                                        style={c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? getVariantSwatchStyle(c.hex) : {}}
                                                                    >
                                                                        {(!c.hex || c.hex === 'transparent' || c.hex === '#transparent') && c.name}
                                                                        {!c.isAvailable && <div className="absolute inset-0 w-full h-[1px] bg-[var(--store-badge-discount-bg)] top-1/2 -rotate-45" />}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </motion.div>
                                                    )}

                                                    {shouldShowSizeSelector && (
                                                        <motion.div ref={sizeSectionRef} animate={errorShake === 'size' ? { x: [-5, 5, -5, 5, 0] } : {}} className="scroll-mt-24">
                                                            <div className="flex justify-between items-end mb-3">
                                                                <span className="text-[9px] uppercase tracking-[0.2em] text-[var(--store-surface-text)]">Talla / Medida</span>
                                                                {selectedSize && currentMaxStock > 0 && <span className="text-[9px] text-[var(--store-surface-text)]">{currentMaxStock} disponibles</span>}
                                                            </div>
                                                            {!selectedColor ? (
                                                                <div className="text-[10px] text-[var(--store-surface-text)] italic">Elige {isModelOption ? 'una opción' : 'un color'} primero</div>
                                                            ) : (
                                                                <div className="flex flex-wrap gap-4">
                                                                    {availableSizes.map((v, idx) => (
                                                                        <button
                                                                            key={v.id || v.size || `luxury-size-${idx}`}
                                                                            onClick={() => { if (v.stock > 0) { setSelectedSize(v.size); setErrorShake(null); } }}
                                                                            disabled={v.stock <= 0}
                                                                            className={`text-xs md:text-sm font-medium pb-1 border-b transition-all ${selectedSize === v.size ? 'border-[var(--store-text-main)] text-[var(--store-text-main)]' : v.stock <= 0 ? 'border-transparent text-[var(--store-surface-text)] opacity-40 cursor-not-allowed line-through' : 'border-transparent text-[var(--store-surface-text)] hover:text-[var(--store-text-main)]'}`}
                                                                        >
                                                                            {v.size}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </motion.div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Acordeones Basados en Datos Reales */}
                                            <div className="mt-6">
                                                {product?.description && (
                                                    <div className="border-t border-[var(--store-border)]/30 py-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--store-text-main)] block mb-3">Descripción</span>
                                                                <p className="text-xs text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line">{product.description}</p>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsDescriptionOpen(!isDescriptionOpen)} className="w-full flex items-center justify-between text-[var(--store-text-main)] hover:opacity-70 transition-opacity">
                                                                    <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Descripción</span>
                                                                    <motion.div animate={{ rotate: isDescriptionOpen ? -135 : 0 }}><ArrowDownRight size={14} strokeWidth={1.5} /></motion.div>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isDescriptionOpen ? "auto" : 0, opacity: isDescriptionOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    <p className="text-xs text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line pt-4">{product.description}</p>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                {realLogisticsInfo && (
                                                    <div className="border-y border-[var(--store-border)]/30 py-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--store-text-main)] block mb-1">Envío y Entrega</span>
                                                                {renderUnifiedShippingContent(false)}
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsShippingOpen(!isShippingOpen)} className="w-full flex items-center justify-between text-[var(--store-text-main)] hover:opacity-70 transition-opacity">
                                                                    <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Envío y Entrega</span>
                                                                    <motion.div animate={{ rotate: isShippingOpen ? -135 : 0 }}><ArrowDownRight size={14} strokeWidth={1.5} /></motion.div>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isShippingOpen ? "auto" : 0, opacity: isShippingOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    {renderUnifiedShippingContent(false)}
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Métodos de Pago Reales */}
                                            {renderRealPaymentPills(false)}
                                            {renderProductReviewsBlock(false)}

                                            {/* Botón de Asesoría Directa por WhatsApp */}
                                            <button
                                                type="button"
                                                onClick={handleInquiryWhatsApp}
                                                className="w-full py-3 px-4 border border-[var(--store-border)] text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--store-text-main)] hover:bg-[var(--store-surface)] transition-colors flex items-center justify-center gap-2 active:scale-[0.99]"
                                            >
                                                <MessageCircle size={14} strokeWidth={1.5} /> Consultar sobre este artículo por WhatsApp
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. PROYECCIÓN DESKTOP & FOOTER */}
                                <AnimatePresence>
                                    {zoomData.show && currentGallery.length > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ duration: 0.25, ease: "easeOut" }}
                                            className="hidden md:block absolute top-6 right-6 w-[280px] h-[360px] z-[100] bg-[var(--store-surface)] pointer-events-none overflow-hidden border border-[var(--store-border)] rounded-2xl shadow-[0_30px_60px_rgba(0,0,0,0.18)]"
                                        >
                                            <div className="w-full h-full" style={{ backgroundImage: `url(${getOptimizedUrl(currentGallery[galleryIndex])})`, backgroundPosition: `${zoomData.bgX}% ${zoomData.bgY}%`, backgroundSize: '300%', backgroundRepeat: 'no-repeat' }} />
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="absolute bottom-0 left-0 right-0 md:left-auto md:right-0 md:w-1/2 w-full p-4 md:p-6 bg-[var(--store-bg)]/90 backdrop-blur-xl border-t border-[var(--store-border)]/20 z-50 flex items-center gap-4">
                                    <StockNudge show={showStockNudge} max={currentMaxStock} />
                                    <div className="flex items-center justify-between px-3 py-3.5 border-[length:var(--border-width-ui)] border-[var(--store-border)] rounded-[var(--radius-btn)] w-28 shrink-0 bg-[var(--store-surface)]">
                                        <button onClick={decreaseQty} disabled={isCompletelyOutOfStock || quantity <= 1} className="text-[var(--store-text-main)] disabled:opacity-30 active:scale-90"><Minus size={14} strokeWidth={1.5} /></button>
                                        <span className="text-xs font-medium text-[var(--store-text-main)] tabular-nums">{quantity}</span>
                                        <button onClick={increaseQty} disabled={isCompletelyOutOfStock || (variants.length > 0 && !selectedSize)} className="text-[var(--store-text-main)] disabled:opacity-30 active:scale-90"><Plus size={14} strokeWidth={1.5} /></button>
                                    </div>
                                    <motion.button
                                        whileTap={!isCompletelyOutOfStock && (variants.length === 0 || (selectedColor && selectedSize)) ? { scale: 0.98 } : {}}
                                        onClick={handleAddToCart}
                                        disabled={isCompletelyOutOfStock || isAdding}
                                        className={`flex-1 h-[46px] rounded-[var(--radius-btn)] font-bold uppercase tracking-[0.2em] text-[10px] transition-all flex items-center justify-center relative overflow-hidden ${isCompletelyOutOfStock ? 'bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] cursor-not-allowed' : (variants.length > 0 && (!selectedColor || !selectedSize)) ? 'bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] text-[var(--store-text-main)]' : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90 border border-transparent'}`}
                                    >
                                        <AnimatePresence mode="wait">
                                            {isAdding ? <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Loader2 size={16} className="animate-spin" /></motion.div> : <motion.span key="content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2"><ShoppingBag size={16} strokeWidth={1.5} className="mb-0.5" /> {buttonText === 'Agregar' ? 'Añadir a la bolsa' : buttonText}</motion.span>}
                                        </AnimatePresence>
                                    </motion.button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <LightboxViewer
                    isOpen={isLightboxOpen}
                    onClose={() => setIsLightboxOpen(false)}
                    images={currentGallery}
                    currentIndex={lightboxIndex}
                    setIndex={setLightboxIndex}
                    cardStyle={activeTheme.layout?.card_style}
                />
                 {shareSheetNode}
            </>
        );
    }

    // =========================================================================
    // 🏴‍☠️ VARIANTE: TEMA 4 (BRUTALIST / ARCHITECTURAL MODAL)
    // =========================================================================
    if (activeTheme.layout?.card_style === 'brutalist') {
        return (
            <>
                <AnimatePresence>
                    {isOpen && (
                        <div key="modal-brutalist-root" className="fixed inset-0 z-[60] flex items-end md:items-stretch justify-end">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1, transition: { duration: 0.3 } }}
                                exit={{ opacity: 0 }}
                                className={`absolute inset-0 bg-black/60 backdrop-blur-md transition-opacity duration-200 ${isHiding ? 'opacity-0' : 'opacity-100'}`}
                                onClick={onClose}
                            />

                            <motion.div
                                variants={modalVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                className={`relative bg-[var(--store-bg)] w-full md:w-[600px] lg:w-[800px] h-[100dvh] max-h-[100dvh] md:h-full flex flex-col md:flex-row overflow-hidden shadow-2xl md:border-l border-[var(--store-border)]/30 will-change-transform transition-opacity duration-200 ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
                            >
                                <button
                                    onClick={onClose}
                                    className="absolute top-4 right-4 z-50 p-2.5 rounded-full hover:bg-black/5 transition-colors text-[var(--store-text-main)] active:scale-95"
                                >
                                    <X size={20} strokeWidth={1.5} />
                                </button>

                                <div className="absolute top-4 left-4 z-50 flex items-center gap-1">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); document.dispatchEvent(new CustomEvent('toggleFavorite', { detail: product })); }}
                                        className={`p-2.5 rounded-full transition-colors active:scale-95 ${isFavorite ? 'text-[var(--store-action-favorite)]' : 'text-[var(--store-text-main)] hover:text-[var(--store-action-favorite)] hover:bg-black/5'}`}
                                        aria-label="Favorito"
                                    >
                                        <Heart size={20} strokeWidth={1.5} className={isFavorite ? "fill-current" : ""} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleShareProduct}
                                        className="p-2.5 rounded-full hover:bg-black/5 transition-colors text-[var(--store-text-main)] active:scale-95 cursor-pointer"
                                        aria-label="Compartir producto"
                                        title="Compartir producto"
                                    >
                                        {isSharedCopied ? <Check size={19} strokeWidth={1.75} className="text-emerald-600" /> : <Share2 size={19} strokeWidth={1.5} />}
                                    </button>
                                </div>

                                <div className="w-full h-full overflow-y-auto md:overflow-hidden flex flex-col md:flex-row pb-[110px] md:pb-0 no-scrollbar">

                                    {/* 1. VISOR DE IMAGEN (Filmstrip Layout) */}
                                    <div className="w-full md:w-1/2 h-auto md:h-full flex flex-col shrink-0 bg-[var(--store-surface)] border-b md:border-b-0 md:border-r border-[var(--store-border)]/20">

                                        <div className="w-full flex-1 p-6 md:p-10 flex items-center justify-center min-h-[350px] md:min-h-0">
                                            <div
                                                className="relative w-full h-auto flex items-center justify-center group overflow-hidden cursor-zoom-in rounded-[var(--radius-card)] border border-[var(--store-border)]/40"
                                                style={{
                                                    aspectRatio: aspectRatioValue, maxHeight: '100%',
                                                    backgroundColor: activeTheme.layout?.card_media?.bg_color || 'var(--store-surface)'
                                                }}
                                                onMouseMove={handleZoomMove}
                                                onMouseEnter={handleZoomEnter}
                                                onMouseLeave={() => setZoomData(prev => ({ ...prev, show: false }))}
                                                onClick={() => { setIsLightboxOpen(true); setLightboxIndex(galleryIndex); }}
                                            >
                                                {currentGallery.length > 0 ? (
                                                    <>
                                                        <Image id="modal-main-image" src={getOptimizedUrl(currentGallery[galleryIndex])} alt={product?.name || 'Producto'} fill sizes="(max-width: 768px) 100vw, 50vw" className={`object-${isContainFit ? 'contain p-2' : 'cover'} transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] ${!zoomData.show ? 'group-hover:scale-[1.02]' : ''}`} />

                                                        {zoomData.show && (
                                                            <div className="hidden md:block absolute pointer-events-none bg-black/5 border border-white/30 backdrop-blur-[2px] shadow-sm z-20" style={{ width: '24%', height: '24%', left: `${zoomData.mouseX}%`, top: `${zoomData.mouseY}%`, transform: 'translate(-50%, -50%)' }} />
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-2xl font-mono font-medium tracking-widest text-[var(--store-border)]">[ SIN IMAGEN ]</span>
                                                )}
                                            </div>
                                        </div>

                                        {currentGallery.length > 1 && (
                                            <div className="w-full h-[80px] md:h-[100px] border-t border-[var(--store-border)]/20 bg-[var(--store-bg)] flex gap-2.5 p-2.5 md:p-3.5 overflow-x-auto no-scrollbar snap-x shrink-0">
                                                {currentGallery.map((img, idx) => (
                                                    <button
                                                        key={`thumb-${idx}`}
                                                        onClick={(e) => { e.stopPropagation(); setGalleryIndex(idx); }}
                                                        className={`relative h-full aspect-[4/5] rounded-[var(--radius-btn)] overflow-hidden shrink-0 snap-start transition-all duration-300 active:scale-95 border ${idx === galleryIndex ? 'border-[var(--store-text-main)] opacity-100 shadow-sm' : 'border-transparent opacity-40 hover:opacity-100 hover:border-[var(--store-border)]'}`}
                                                    >
                                                        <Image src={getOptimizedUrl(img)} alt={`Miniatura ${idx + 1}`} fill sizes="80px" className="object-cover" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. DETALLES ESTRUCTURALES */}
                                    <div className="w-full h-auto md:h-full md:w-1/2 flex flex-col bg-[var(--store-bg)]">
                                        <div className="flex-1 overflow-visible md:overflow-y-auto p-6 md:p-8 space-y-6 no-scrollbar pb-6 md:pb-[130px]">
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                                    <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--store-surface-text)] block">
                                                        {resolvedCategoryLabel}
                                                    </span>

                                                </div>

                                                <h2 className="text-xl md:text-2xl lg:text-3xl font-extrabold uppercase tracking-tight text-[var(--store-text-main)] font-sans leading-tight mb-2.5">
                                                    {product?.name}
                                                </h2>
                                                {renderRatingAnchorPill(true, false)}

                                                {pricing.promoBadgeText && (
                                                    <div className="mt-1 mb-2 inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--store-badge-discount-bg)] text-[var(--store-badge-discount-text)] text-[10px] font-mono font-bold uppercase tracking-wider">
                                                        <Tag size={12} /> {pricing.promoBadgeText}
                                                    </div>
                                                )}

                                                {/* Bloque Financiero */}
                                                <div className="mt-3 pt-3 border-t border-[var(--store-border)]/40 flex flex-col gap-1">
                                                    <div className="flex items-baseline gap-2.5 flex-wrap">
                                                        <span className={`text-3xl md:text-4xl font-black font-mono leading-none tracking-tight ${pricing.isPromo ? 'text-[var(--store-badge-discount-bg)]' : 'text-[var(--store-text-main)]'}`}>
                                                            {formatUSD(pricing.listPrice)}
                                                        </span>
                                                        {pricing.isPromo && (
                                                            <span className="text-sm font-mono font-semibold text-[var(--store-surface-text)] line-through">
                                                                {formatUSD(pricing.compareAt)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs font-mono font-bold text-[var(--store-surface-text)] leading-none tabular-nums mt-0.5">
                                                        {formatVES(pricing.priceInBs)}
                                                    </span>

                                                    {renderForeignCurrencyIncentive('brutalist')}

                                                    {storeConfig?.show_tax_in_catalog && storeConfig?.fiscal_profile !== 'informal' && !product?.is_tax_exempt && (
                                                        <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-[var(--store-surface-text)] mt-1.5">
                                                            + {formatUSD(pricing.listPrice * ((storeConfig?.default_tax_percentage || 16) / 100))} IVA ({storeConfig?.default_tax_percentage || 16}%)
                                                        </span>
                                                    )}

                                                    {isCompletelyOutOfStock && (
                                                        <div className="mt-3 text-[10px] font-mono font-bold uppercase tracking-widest bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] px-3 py-1.5 w-fit">
                                                            [ AGOTADO ]
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Matriz B2B Interactiva 1-Tap */}
                                            {renderWholesaleMatrix('brutalist')}

                                            {/* Selector de Variantes */}
                                            {!loading && variants.length > 0 && !isCompletelyOutOfStock && (
                                                <div className="space-y-6 pt-6 border-t border-[var(--store-border)]/20">
                                                    {!isSingleSizeOnlyGroup && (
                                                        <motion.div
                                                            ref={colorSectionRef}
                                                            animate={errorShake === 'color' ? { x: [-5, 5, -5, 5, 0] } : {}}
                                                            transition={{ duration: 0.4 }}
                                                            className={`transition-colors duration-300 ${!selectedColor ? 'border border-dashed border-[var(--store-border)] p-3 -mx-3' : 'border border-transparent'}`}
                                                        >
                                                            <div className="flex items-center justify-between mb-3">
                                                                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--store-surface-text)]">
                                                                    {isModelOption ? 'OPCIÓN:' : 'COLOR:'} <strong className="text-[var(--store-text-main)] font-bold">{selectedColor || 'SELECCIONAR'}</strong>
                                                                </span>
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                {availableColors.map((c: any) => (
                                                                    <button
                                                                        key={c.name}
                                                                        onClick={() => {
                                                                            if (c.isAvailable) {
                                                                                setSelectedColor(c.name);
                                                                                const sizes = variants.filter(v => v.color_name === c.name);
                                                                                if (sizes.length === 1) setSelectedSize(sizes[0].size);
                                                                                else setSelectedSize(null);
                                                                                setErrorShake(null);
                                                                            }
                                                                        }}
                                                                        disabled={!c.isAvailable}
                                                                        className={`relative flex items-center justify-center transition-all overflow-hidden ${c.hex && c.hex !== 'transparent' && c.hex !== '#transparent'
                                                                            ? `w-8 h-8 border ${selectedColor === c.name ? 'border-[var(--store-text-main)] border-2 scale-110 z-10' : 'border-[var(--store-border)]/50 hover:border-[var(--store-text-main)]'}`
                                                                            : `px-4 py-2 border text-[10px] font-mono uppercase tracking-widest ${selectedColor === c.name ? 'border-[var(--store-text-main)] bg-[var(--store-text-main)] text-[var(--store-bg)]' : 'border-[var(--store-border)]/50 bg-transparent text-[var(--store-text-main)] hover:border-[var(--store-text-main)]'}`
                                                                            } ${!c.isAvailable ? 'opacity-30 cursor-not-allowed grayscale' : ''}`}
                                                                        style={c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? getVariantSwatchStyle(c.hex) : {}}
                                                                        title={c.name}
                                                                    >
                                                                        {c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? (
                                                                            <>
                                                                                {selectedColor === c.name && <Check size={14} className="text-white mix-blend-difference" strokeWidth={3} />}
                                                                                {!c.isAvailable && <div className="absolute inset-0 w-full h-[1px] bg-[var(--store-badge-discount-bg)] top-1/2 -rotate-45" />}
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <span>{c.name}</span>
                                                                                {!c.isAvailable && <div className="absolute inset-0 w-full h-[1px] bg-[var(--store-badge-discount-bg)] top-1/2 -rotate-[20deg]" />}
                                                                            </>
                                                                        )}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </motion.div>
                                                    )}

                                                    {shouldShowSizeSelector && (
                                                        <motion.div
                                                            ref={sizeSectionRef}
                                                            animate={errorShake === 'size' ? { x: [-5, 5, -5, 5, 0] } : {}}
                                                            transition={{ duration: 0.4 }}
                                                            className={`transition-colors duration-300 ${!selectedSize && selectedColor ? 'border border-dashed border-[var(--store-border)] p-3 -mx-3' : 'border border-transparent'}`}
                                                        >
                                                            <div className="flex items-center justify-between mb-3">
                                                                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--store-surface-text)]">
                                                                    TALLA / MEDIDA: <strong className="text-[var(--store-text-main)] font-bold">{selectedSize || 'SELECCIONAR'}</strong>
                                                                </span>
                                                                {selectedSize && currentMaxStock > 0 && (
                                                                    <span className="text-[9px] font-mono text-[var(--store-surface-text)]">
                                                                        [{currentMaxStock} DISP]
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                {availableSizes.map((v, idx) => (
                                                                    <button
                                                                        key={v.id || v.size || `brutalist-size-${idx}`}
                                                                        onClick={() => { if (v.stock > 0) { setSelectedSize(v.size); setErrorShake(null); } }}
                                                                        disabled={v.stock <= 0}
                                                                        className={`min-w-[3rem] px-4 py-2 border text-[10px] font-mono uppercase tracking-widest transition-all ${selectedSize === v.size ? 'border-[var(--store-text-main)] bg-[var(--store-text-main)] text-[var(--store-bg)]' : 'border-[var(--store-border)]/50 bg-transparent text-[var(--store-text-main)] hover:border-[var(--store-text-main)]'} ${v.stock <= 0 ? 'opacity-30 cursor-not-allowed line-through' : ''}`}
                                                                    >
                                                                        {v.size}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </motion.div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Acordeón / Desplegado Basado en Datos Reales */}
                                            <div className="mt-6 space-y-2">
                                                {product?.description && (
                                                    <div className="border-t border-[var(--store-border)]/20 pt-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-[var(--store-text-main)] block mb-3">
                                                                    DESCRIPCIÓN
                                                                </span>
                                                                <p className="text-xs text-[var(--store-surface-text)] font-sans tracking-wide leading-relaxed whitespace-pre-line">{product.description}</p>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsDescriptionOpen(!isDescriptionOpen)} className="w-full flex items-center justify-between text-[var(--store-text-main)] hover:opacity-70 transition-opacity py-2">
                                                                    <span className="text-[11px] font-mono uppercase tracking-[0.2em]">DESCRIPCIÓN</span>
                                                                    <span className="text-[11px] font-mono font-medium">{isDescriptionOpen ? '[ - ]' : '[ + ]'}</span>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isDescriptionOpen ? "auto" : 0, opacity: isDescriptionOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    <p className="text-xs text-[var(--store-surface-text)] font-sans tracking-wide leading-relaxed whitespace-pre-line pt-2 pb-4">{product.description}</p>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                {realLogisticsInfo && (
                                                    <div className="border-t border-[var(--store-border)]/20 pt-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-[var(--store-text-main)] block mb-1">
                                                                    ENVÍO Y ENTREGA
                                                                </span>
                                                                {renderUnifiedShippingContent(true)}
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsShippingOpen(!isShippingOpen)} className="w-full flex items-center justify-between text-[var(--store-text-main)] hover:opacity-70 transition-opacity py-2">
                                                                    <span className="text-[11px] font-mono uppercase tracking-[0.2em]">ENVÍO Y ENTREGA</span>
                                                                    <span className="text-[11px] font-mono font-medium">{isShippingOpen ? '[ - ]' : '[ + ]'}</span>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isShippingOpen ? "auto" : 0, opacity: isShippingOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    {renderUnifiedShippingContent(true)}
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Métodos de Pago Reales */}
                                            {renderRealPaymentPills(true)}
                                            {renderProductReviewsBlock(true)}

                                            {/* Consulta Directa WhatsApp */}
                                            <button
                                                type="button"
                                                onClick={handleInquiryWhatsApp}
                                                className="w-full py-3 px-4 border border-[var(--store-border)] font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--store-text-main)] hover:bg-[var(--store-surface)] transition-colors flex items-center justify-center gap-2 active:scale-[0.99]"
                                            >
                                                <MessageCircle size={14} strokeWidth={1.8} /> [ CONSULTAR POR WHATSAPP ]
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. PROYECCIÓN DESKTOP & FOOTER */}
                                <AnimatePresence>
                                    {zoomData.show && currentGallery.length > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ duration: 0.2 }}
                                            className="hidden md:block absolute top-6 right-6 w-[280px] h-[380px] z-[100] bg-[var(--store-surface)] pointer-events-none overflow-hidden border border-[var(--store-border)]/40 shadow-[8px_8px_0px_rgba(0,0,0,0.1)] rounded-lg"
                                        >
                                            <div className="w-full h-full" style={{ backgroundImage: `url(${getOptimizedUrl(currentGallery[galleryIndex])})`, backgroundPosition: `${zoomData.bgX}% ${zoomData.bgY}%`, backgroundSize: '300%', backgroundRepeat: 'no-repeat' }} />
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="absolute bottom-0 left-0 right-0 md:left-auto md:w-1/2 w-full p-4 md:p-6 bg-[var(--store-bg)]/90 backdrop-blur-xl border-t border-[var(--store-border)]/20 z-50 flex items-center gap-4">
                                    <StockNudge show={showStockNudge} max={currentMaxStock} />
                                    <div className="flex items-center gap-4 border border-[var(--store-border)]/50 px-4 py-2.5 rounded-[var(--radius-btn)] h-12 bg-transparent mt-1">
                                        <button onClick={decreaseQty} disabled={isCompletelyOutOfStock || quantity <= 1} className="text-[var(--store-text-main)] hover:opacity-50 transition-opacity disabled:opacity-20"><Minus size={14} strokeWidth={1.5} /></button>
                                        <span className="font-mono text-[var(--store-text-main)] text-xs w-6 text-center tabular-nums">{quantity}</span>
                                        <button onClick={increaseQty} disabled={isCompletelyOutOfStock || (variants.length > 0 && !selectedSize)} className="text-[var(--store-text-main)] hover:opacity-50 transition-opacity disabled:opacity-20"><Plus size={14} strokeWidth={1.5} /></button>
                                    </div>

                                    <motion.button
                                        whileTap={!isCompletelyOutOfStock && (variants.length === 0 || (selectedColor && selectedSize)) ? { scale: 0.98 } : {}}
                                        onClick={handleAddToCart}
                                        disabled={isCompletelyOutOfStock || isAdding}
                                        className={`flex-1 h-12 rounded-[var(--radius-btn)] font-mono text-[10px] font-bold uppercase tracking-[0.2em] flex items-center justify-center gap-2 transition-all mt-1 ${isCompletelyOutOfStock
                                                ? 'bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] cursor-not-allowed'
                                                : (variants.length > 0 && (!selectedColor || !selectedSize))
                                                    ? 'bg-[var(--store-surface)] text-[var(--store-text-main)] border border-[var(--store-border)]'
                                                    : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-90'
                                            }`}
                                    >
                                        {isAdding ? (
                                            <Loader2 size={16} className="animate-spin" />
                                        ) : (
                                            <>[ {buttonText === 'Agregar' ? '+ AÑADIR A LA BOLSA' : buttonText.toUpperCase()} ]</>
                                        )}
                                    </motion.button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <LightboxViewer
                    isOpen={isLightboxOpen}
                    onClose={() => setIsLightboxOpen(false)}
                    images={currentGallery}
                    currentIndex={lightboxIndex}
                    setIndex={setLightboxIndex}
                    cardStyle={activeTheme.layout?.card_style}
                />
                 {shareSheetNode}
            </>
        );
    }

    // =========================================================================
    // 🍔 VARIANTE: TEMA 5 (ROUNDED SOFT APP MODAL - AGNÓSTICO)
    // =========================================================================
    if (activeTheme.layout?.card_style === 'food_menu') {
        return (
            <>
                <AnimatePresence>
                    {isOpen && (
                        <div key="modal-food-root" className="fixed inset-0 z-[60] flex items-end md:items-stretch justify-end">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className={`absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200 ${isHiding ? 'opacity-0' : 'opacity-100'}`}
                                onClick={onClose}
                            />

                            <motion.div
                                variants={modalVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                className={`relative bg-[var(--store-bg)] w-full md:w-[580px] lg:w-[780px] h-[95vh] md:h-full rounded-t-[32px] md:rounded-l-3xl md:rounded-r-none flex flex-col md:flex-row overflow-hidden shadow-2xl will-change-transform transition-opacity duration-200 ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
                            >
                                <button
                                    onClick={onClose}
                                    className="absolute top-4 right-4 z-50 p-2.5 bg-[var(--store-surface)]/90 border border-[var(--store-border)]/50 rounded-full shadow-sm text-[var(--store-text-main)] hover:bg-[var(--store-surface)] active:scale-90 transition-all"
                                >
                                    <X size={18} strokeWidth={2.5} />
                                </button>

                                <button
                                    type="button"
                                    onClick={handleShareProduct}
                                    className="absolute top-4 left-4 z-50 p-2.5 bg-[var(--store-surface)]/90 border border-[var(--store-border)]/50 rounded-full shadow-sm text-[var(--store-text-main)] hover:bg-[var(--store-surface)] active:scale-90 transition-all cursor-pointer"
                                    aria-label="Compartir producto"
                                    title="Compartir producto"
                                >
                                    {isSharedCopied ? <Check size={18} strokeWidth={2.5} className="text-emerald-600" /> : <Share2 size={18} strokeWidth={2.2} />}
                                </button>

                                <div className="w-full h-full overflow-y-auto md:overflow-hidden flex flex-col md:flex-row pb-[110px] md:pb-0 no-scrollbar">

                                    {/* 1. VISOR DE IMÁGENES */}
                                    <div className="w-full md:w-1/2 h-auto md:h-full flex flex-col shrink-0 bg-[var(--store-bg)] border-b md:border-b-0 md:border-r border-[var(--store-border)]/30">

                                        <div className="w-full flex-1 p-6 md:p-10 flex items-center justify-center min-h-[350px] md:min-h-0">
                                            <div
                                                className="relative w-full h-auto flex items-center justify-center group overflow-hidden cursor-zoom-in rounded-[var(--radius-card)] shadow-[var(--shadow-ui)] border border-[var(--store-border)]/20"
                                                style={{
                                                    aspectRatio: aspectRatioValue, maxHeight: '100%',
                                                    backgroundColor: activeTheme.layout?.card_media?.bg_color || 'var(--store-surface)'
                                                }}
                                                onMouseMove={handleZoomMove}
                                                onMouseEnter={handleZoomEnter}
                                                onMouseLeave={() => setZoomData(prev => ({ ...prev, show: false }))}
                                                onClick={() => { setIsLightboxOpen(true); setLightboxIndex(galleryIndex); }}
                                            >
                                                {currentGallery.length > 0 ? (
                                                    <>
                                                        <Image id="modal-main-image" src={getOptimizedUrl(currentGallery[galleryIndex])} alt={product?.name || 'Producto'} fill sizes="(max-width: 768px) 100vw, 50vw" className={`object-${isContainFit ? 'contain p-4' : 'cover'} transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] ${!zoomData.show ? 'group-hover:scale-[1.03]' : ''}`} />

                                                        {zoomData.show && (
                                                            <div className="hidden md:block absolute pointer-events-none bg-white/10 border border-white/40 rounded-full backdrop-blur-[1.5px] shadow-[0_4px_12px_rgba(0,0,0,0.1)] z-20" style={{ width: '24%', height: '24%', left: `${zoomData.mouseX}%`, top: `${zoomData.mouseY}%`, transform: 'translate(-50%, -50%)' }} />
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-2xl font-bold text-[var(--store-border)]">{storeConfig?.name || 'Catálogo'}</span>
                                                )}
                                            </div>
                                        </div>

                                        {currentGallery.length > 1 && (
                                            <div className="w-full h-[80px] md:h-[100px] border-t border-[var(--store-border)]/30 bg-[var(--store-surface)]/50 flex gap-2.5 p-2.5 md:p-3 overflow-x-auto no-scrollbar snap-x shrink-0">
                                                {currentGallery.map((img, idx) => (
                                                    <button key={`thumb-${idx}`} onClick={(e) => { e.stopPropagation(); setGalleryIndex(idx); }} className={`relative h-full aspect-square rounded-[16px] overflow-hidden shrink-0 snap-start transition-all duration-300 active:scale-95 border-2 ${idx === galleryIndex ? 'border-[var(--store-primary)] shadow-sm opacity-100' : 'border-transparent opacity-50 hover:opacity-100 hover:border-[var(--store-border)]'}`}>
                                                        <Image src={getOptimizedUrl(img)} alt={`Miniatura ${idx + 1}`} fill sizes="80px" className="object-cover" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. DETALLES DEL PRODUCTO */}
                                    <div className="w-full h-auto md:h-full md:w-1/2 flex flex-col bg-[var(--store-surface)]">
                                        <div className="flex-1 overflow-visible md:overflow-y-auto p-6 md:p-8 space-y-6 no-scrollbar pb-6 md:pb-[130px]">
                                            <div>
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--store-primary)] block mb-1">
                                                    {resolvedCategoryLabel}
                                                </span>
                                                <h2 className="text-2xl md:text-3xl font-black text-[var(--store-text-main)] font-heading leading-tight tracking-tight">
                                                    {product?.name}
                                                </h2>
                                                {renderRatingAnchorPill(false, false)}

                                                <div className="flex items-baseline gap-3 mt-3">
                                                    {pricing.isPromo && (
                                                        <span className="text-sm font-bold text-[var(--store-surface-text)] line-through">
                                                            {formatUSD(pricing.compareAt)}
                                                        </span>
                                                    )}
                                                    <span className={`text-3xl font-black font-price leading-none ${pricing.isPromo ? 'text-[var(--store-badge-discount-bg)]' : 'text-[var(--store-text-main)]'}`}>
                                                        {formatUSD(pricing.listPrice)}
                                                    </span>
                                                    <span className="text-xs font-mono font-bold text-[var(--store-surface-text)] tabular-nums">
                                                        {formatVES(pricing.priceInBs)}
                                                    </span>
                                                </div>

                                                {renderForeignCurrencyIncentive('food_menu')}
                                            </div>

                                            {/* Matriz B2B Interactiva 1-Tap */}
                                            {renderWholesaleMatrix('food_menu')}

                                            {/* Opciones / Variantes en Píldoras */}
                                            {!loading && variants.length > 0 && !isCompletelyOutOfStock && (
                                                <motion.div
                                                    ref={colorSectionRef}
                                                    animate={errorShake === 'color' ? { x: [-8, 8, -8, 8, 0] } : {}}
                                                    transition={{ duration: 0.4 }}
                                                    className={`space-y-4 pt-4 border-t border-[var(--store-border)]/40 p-3 -mx-3 rounded-2xl transition-colors duration-300 ${!selectedColor ? 'bg-[var(--store-primary)]/5' : 'bg-transparent'}`}
                                                >
                                                    {!isSingleSizeOnlyGroup && (
                                                        <>
                                                            <div className="flex items-center justify-between">
                                                                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)]">
                                                                    {isModelOption ? 'Elige tu opción' : 'Color'}
                                                                </span>
                                                                {!selectedColor && (
                                                                    <span className="text-[10px] font-bold text-[var(--store-primary)] tracking-wide">
                                                                        Seleccionar *
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                {availableColors.map((c: any) => (
                                                                    <button
                                                                        key={c.name}
                                                                        onClick={() => {
                                                                            if (c.isAvailable) {
                                                                                setSelectedColor(c.name);
                                                                                const sizes = variants.filter(v => v.color_name === c.name);
                                                                                if (sizes.length === 1) setSelectedSize(sizes[0].size);
                                                                                else setSelectedSize(null);
                                                                                setErrorShake(null);
                                                                            }
                                                                        }}
                                                                        disabled={!c.isAvailable}
                                                                        className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${selectedColor === c.name ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-sm scale-105' : 'bg-[var(--store-bg)] text-[var(--store-text-main)] border border-[var(--store-border)]/60 hover:border-[var(--store-primary)]'} ${!c.isAvailable ? 'opacity-40 cursor-not-allowed line-through' : ''}`}
                                                                    >
                                                                        {c.name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </>
                                                    )}

                                                    {shouldShowSizeSelector && (
                                                        <motion.div
                                                            ref={sizeSectionRef}
                                                            animate={errorShake === 'size' ? { x: [-8, 8, -8, 8, 0] } : {}}
                                                            transition={{ duration: 0.4 }}
                                                            className={`pt-4 mt-4 border-t border-[var(--store-border)]/40 transition-colors duration-300 ${!selectedSize && selectedColor ? 'bg-[var(--store-primary)]/5 p-3 -mx-3 rounded-2xl' : ''}`}
                                                        >
                                                            <div className="flex items-center justify-between mb-3">
                                                                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)]">
                                                                    {isRestaurantStore ? 'Tamaño / Porción' : 'Talla / Presentación'}
                                                                </span>
                                                                {selectedSize && currentMaxStock > 0 && (
                                                                    <span className="text-[10px] font-bold text-[var(--store-surface-text)]">
                                                                        {currentMaxStock} disponibles
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {!selectedColor ? (
                                                                <div className="text-[10px] text-[var(--store-surface-text)] italic">Selecciona una opción primero</div>
                                                            ) : (
                                                                <div className="flex flex-wrap gap-2">
                                                                    {availableSizes.map((v, idx) => {
                                                                        const isOutOfStock = v.stock <= 0;
                                                                        return (
                                                                            <button
                                                                                key={v.id || v.size || `food-size-${idx}`}
                                                                                onClick={() => { if (!isOutOfStock) { setSelectedSize(v.size); setErrorShake(null); } }}
                                                                                disabled={isOutOfStock}
                                                                                className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${selectedSize === v.size ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-sm scale-105' : isOutOfStock ? 'bg-[var(--store-bg)] text-[var(--store-surface-text)] border border-[var(--store-border)]/60 opacity-50 cursor-not-allowed line-through' : 'bg-[var(--store-bg)] text-[var(--store-text-main)] border border-[var(--store-border)]/60 hover:border-[var(--store-primary)]'}`}
                                                                            >
                                                                                {v.size}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </motion.div>
                                                    )}
                                                </motion.div>
                                            )}

                                            {/* Acordeón / Desplegado Basado en Datos Reales */}
                                            <div className="mt-6 space-y-2">
                                                {product?.description && (
                                                    <div className="bg-[var(--store-bg)] rounded-2xl p-1 border border-[var(--store-border)]/40">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div className="p-4">
                                                                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)] block mb-2">Descripción</span>
                                                                <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line">{product.description}</p>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsDescriptionOpen(!isDescriptionOpen)} className="w-full flex items-center justify-between p-4 text-[var(--store-text-main)] hover:bg-[var(--store-surface)] rounded-xl transition-colors">
                                                                    <span className="text-[11px] font-black uppercase tracking-wider">Descripción</span>
                                                                    <motion.div animate={{ rotate: isDescriptionOpen ? 180 : 0 }} className="bg-[var(--store-surface)] p-1 rounded-full shadow-sm"><ChevronDown size={14} /></motion.div>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isDescriptionOpen ? "auto" : 0, opacity: isDescriptionOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line px-4 pb-4">{product.description}</p>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                {realLogisticsInfo && (
                                                    <div className="bg-[var(--store-bg)] rounded-2xl p-1 border border-[var(--store-border)]/40">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div className="p-4">
                                                                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)] block mb-1">Envío y Entrega</span>
                                                                {renderUnifiedShippingContent(false)}
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setIsShippingOpen(!isShippingOpen)} className="w-full flex items-center justify-between p-4 text-[var(--store-text-main)] hover:bg-[var(--store-surface)] rounded-xl transition-colors">
                                                                    <div className="flex items-center gap-2">
                                                                        <Truck size={14} className="text-[var(--store-primary)]" />
                                                                        <span className="text-[11px] font-black uppercase tracking-wider">Envío y Entrega</span>
                                                                    </div>
                                                                    <motion.div animate={{ rotate: isShippingOpen ? 180 : 0 }} className="bg-[var(--store-surface)] p-1 rounded-full shadow-sm"><ChevronDown size={14} /></motion.div>
                                                                </button>
                                                                <motion.div initial={false} animate={{ height: isShippingOpen ? "auto" : 0, opacity: isShippingOpen ? 1 : 0 }} className="overflow-hidden">
                                                                    <div className="px-4 pb-3">
                                                                        {renderUnifiedShippingContent(false)}
                                                                    </div>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Métodos de Pago Reales */}
                                            {renderRealPaymentPills(false)}
                                            {renderProductReviewsBlock(false)}

                                            <button
                                                type="button"
                                                onClick={handleInquiryWhatsApp}
                                                className="w-full py-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors flex items-center justify-center gap-1.5"
                                            >
                                                <MessageCircle size={14} /> Consultar sobre este artículo
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <AnimatePresence>
                                    {zoomData.show && currentGallery.length > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ duration: 0.25, ease: "easeOut" }}
                                            className="hidden md:block absolute top-6 right-6 w-[280px] h-[380px] z-[100] bg-[var(--store-bg)] pointer-events-none overflow-hidden border border-[var(--store-border)]/50 rounded-[32px] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.18)]"
                                        >
                                            <div className="w-full h-full" style={{ backgroundImage: `url(${getOptimizedUrl(currentGallery[galleryIndex])})`, backgroundPosition: `${zoomData.bgX}% ${zoomData.bgY}%`, backgroundSize: '300%', backgroundRepeat: 'no-repeat' }} />
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="absolute bottom-0 left-0 right-0 md:left-auto md:w-1/2 w-full p-4 md:p-6 bg-[var(--store-surface)]/95 backdrop-blur-xl border-t border-[var(--store-border)]/40 z-50 flex items-center gap-3">
                                    <StockNudge show={showStockNudge} max={currentMaxStock} />
                                    <div className="flex items-center bg-[var(--store-bg)] rounded-full p-1 border border-[var(--store-border)]/60">
                                        <button onClick={decreaseQty} disabled={isCompletelyOutOfStock || quantity <= 1} className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 active:scale-90 transition-all"><Minus size={15} strokeWidth={2.5} /></button>
                                        <span className="font-black text-sm w-7 text-center text-[var(--store-text-main)] tabular-nums">{quantity}</span>
                                        <button onClick={increaseQty} disabled={isCompletelyOutOfStock || (variants.length > 0 && !selectedSize)} className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-surface)] disabled:opacity-30 active:scale-90 transition-all"><Plus size={15} strokeWidth={2.5} /></button>
                                    </div>
                                    <motion.button
                                        whileTap={!isCompletelyOutOfStock && (variants.length === 0 || (selectedColor && selectedSize)) ? { scale: 0.98 } : {}}
                                        onClick={handleAddToCart}
                                        disabled={isCompletelyOutOfStock || isAdding}
                                        className={`flex-1 h-12 rounded-[var(--radius-btn)] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 ${isCompletelyOutOfStock ? 'bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] cursor-not-allowed shadow-none' : (variants.length > 0 && (!selectedColor || !selectedSize)) ? 'bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] text-[var(--store-text-main)] shadow-none' : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-[var(--shadow-ui)] hover:opacity-95'}`}
                                    >
                                        {isAdding ? <Loader2 size={16} className="animate-spin" /> : <><Plus size={18} strokeWidth={3} /> {buttonText === 'Agregar' ? 'AGREGAR AL PEDIDO' : buttonText}</>}
                                    </motion.button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <LightboxViewer
                    isOpen={isLightboxOpen}
                    onClose={() => setIsLightboxOpen(false)}
                    images={currentGallery}
                    currentIndex={lightboxIndex}
                    setIndex={setLightboxIndex}
                    cardStyle={activeTheme.layout?.card_style}
                />
                 {shareSheetNode}
            </>
        );
    }

    // =========================================================================
    // 💻 VARIANTE: TEMA 6 (MODULAR TECH / BENTO GRID MODAL - AGNÓSTICO)
    // =========================================================================
    if (activeTheme.layout?.card_style === 'modular_tech') {
        const rawDescription = product?.description || '';
        const specLines = rawDescription.split('\n').filter((l: string) => l.trim() !== '');
        const hasSpecs = specLines.some((l: string) => l.includes(':'));

        return (
            <>
                <AnimatePresence>
                    {isOpen && (
                        <div key="modal-tech-portal" className="fixed inset-0 z-60 flex items-end md:items-stretch justify-end">
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.3 } }} exit={{ opacity: 0 }} className={`absolute inset-0 bg-neutral-900/40 backdrop-blur-sm transition-opacity ${isHiding ? 'opacity-0' : 'opacity-100'}`} onClick={onClose} />

                            <motion.div variants={modalVariants} initial="hidden" animate="visible" exit="exit" className={`relative bg-[var(--store-bg)] w-full md:w-[680px] lg:w-[900px] h-[98vh] md:h-full md:rounded-l-[2rem] rounded-t-[2rem] flex flex-col md:flex-row overflow-hidden shadow-2xl border-l border-[var(--store-border)]/50 will-change-transform ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>

                                <button onClick={onClose} className="absolute top-4 right-4 z-50 p-2.5 bg-[var(--store-surface)] border border-[var(--store-border)]/60 rounded-full hover:bg-[var(--store-border)]/20 transition-all text-[var(--store-text-main)] shadow-sm active:scale-95">
                                    <X size={18} strokeWidth={2.5} />
                                </button>
                                <div className="absolute top-4 left-4 z-50 flex items-center gap-2">
                                    <button onClick={(e) => { e.stopPropagation(); document.dispatchEvent(new CustomEvent('toggleFavorite', { detail: product })); }} className={`p-2.5 bg-[var(--store-surface)] border border-[var(--store-border)]/60 rounded-full transition-all active:scale-95 shadow-sm ${isFavorite ? 'text-[var(--store-action-favorite)] border-[var(--store-action-favorite)]/30' : 'text-[var(--store-surface-text)] hover:text-[var(--store-action-favorite)]'}`} aria-label="Favorito">
                                        <Heart size={18} strokeWidth={2.5} className={isFavorite ? "fill-current" : ""} />
                                    </button>
                                    <button type="button" onClick={handleShareProduct} className="p-2.5 bg-[var(--store-surface)] border border-[var(--store-border)]/60 rounded-full hover:bg-[var(--store-border)]/20 transition-all text-[var(--store-text-main)] shadow-sm active:scale-95 cursor-pointer" aria-label="Compartir producto" title="Compartir producto">
                                        {isSharedCopied ? <Check size={18} strokeWidth={2.5} className="text-emerald-600" /> : <Share2 size={18} strokeWidth={2.2} />}
                                    </button>
                                </div>

                                <div className="w-full h-full overflow-y-auto md:overflow-hidden flex flex-col md:flex-row pb-[100px] md:pb-0 no-scrollbar">

                                    {/* 1. STUDIO GALLERY */}
                                    <div className="w-full md:w-[45%] h-auto md:h-full flex flex-col shrink-0 bg-[var(--store-surface)]/30 border-b md:border-b-0 md:border-r border-[var(--store-border)]/40">

                                        <div className="w-full flex-1 p-6 md:p-10 flex items-center justify-center min-h-[350px] md:min-h-0">
                                            <div
                                                className="relative w-full h-auto flex items-center justify-center group overflow-hidden cursor-zoom-in rounded-xl border border-[var(--store-border)]/20 shadow-xs"
                                                style={{
                                                    aspectRatio: aspectRatioValue, maxHeight: '100%',
                                                    backgroundColor: activeTheme.layout?.card_media?.bg_color || 'var(--store-surface)'
                                                }}
                                                onMouseMove={handleZoomMove}
                                                onMouseEnter={handleZoomEnter}
                                                onMouseLeave={() => setZoomData(prev => ({ ...prev, show: false }))}
                                                onClick={() => { setIsLightboxOpen(true); setLightboxIndex(galleryIndex); }}
                                            >
                                                {currentGallery.length > 0 ? (
                                                    <>
                                                        <Image id="modal-main-image" src={getOptimizedUrl(currentGallery[galleryIndex])} alt={product?.name || "Producto"} fill sizes="(max-width: 768px) 100vw, 50vw" className={`object-${isContainFit ? 'contain p-4' : 'cover'} transition-transform duration-700 ease-out ${!zoomData.show ? 'group-hover:scale-105' : ''}`} />

                                                        {zoomData.show && (
                                                            <div className="hidden md:block absolute pointer-events-none bg-black/5 border border-white/40 shadow-sm z-20 rounded-xl" style={{ width: '24%', height: '24%', left: `${zoomData.mouseX}%`, top: `${zoomData.mouseY}%`, transform: 'translate(-50%, -50%)' }} />
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-sm font-bold text-[var(--store-surface-text)]">{storeConfig?.name || 'Catálogo'}</span>
                                                )}
                                            </div>
                                        </div>

                                        {currentGallery.length > 1 && (
                                            <div className="w-full h-[80px] md:h-[100px] border-t border-[var(--store-border)]/40 bg-[var(--store-bg)] flex gap-2.5 p-2.5 md:p-3 overflow-x-auto no-scrollbar snap-x shrink-0">
                                                {currentGallery.map((img, idx) => (
                                                    <button
                                                        key={`thumb-${idx}`}
                                                        onClick={(e) => { e.stopPropagation(); setGalleryIndex(idx); }}
                                                        className={`relative h-full aspect-square rounded-[var(--radius-card)] overflow-hidden shrink-0 snap-start transition-all duration-300 active:scale-95 border-2 ${idx === galleryIndex ? 'border-[var(--store-text-main)] shadow-sm opacity-100' : 'border-transparent opacity-50 hover:opacity-100 bg-white/50'}`}
                                                    >
                                                        <Image src={getOptimizedUrl(img)} alt={`Miniatura ${idx + 1}`} fill sizes="80px" className="object-contain p-1.5" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. PANEL DE DETALLES */}
                                    <div className="w-full h-auto md:h-full md:w-[55%] flex flex-col relative bg-[var(--store-bg)]">
                                        <div className="flex-1 overflow-visible md:overflow-y-auto p-6 md:p-10 space-y-6 no-scrollbar pb-6 md:pb-[140px]">

                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-wider">
                                                            {resolvedCategoryLabel}
                                                        </span>
                                                        {isCompletelyOutOfStock && (
                                                            <span className="bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] text-[9px] font-bold uppercase px-2 py-0.5 rounded shadow-xs">
                                                                Agotado
                                                            </span>
                                                        )}
                                                    </div>
                                                    {product?.sku && (
                                                        <span className="text-[10px] font-mono font-medium text-[var(--store-surface-text)]">
                                                            REF: {product.sku}
                                                        </span>
                                                    )}
                                                </div>

                                                <h2 className="text-2xl md:text-3xl font-black text-[var(--store-text-main)] leading-tight tracking-tight mb-4">
                                                    {product?.name}
                                                </h2>
                                                {renderRatingAnchorPill(false, false)}

                                                {pricing.promoBadgeText && (
                                                    <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--store-badge-discount-bg)]/10 text-[var(--store-badge-discount-bg)] rounded-md border border-[var(--store-badge-discount-bg)]/20 text-[10px] font-bold tracking-wide">
                                                        <Tag size={12} /> {pricing.promoBadgeText}
                                                    </div>
                                                )}

                                                <div className="flex items-baseline gap-3">
                                                    <span className={`text-4xl font-black leading-none tracking-tighter ${pricing.isPromo ? 'text-[var(--store-badge-discount-bg)]' : 'text-[var(--store-text-main)]'}`}>
                                                        {formatUSD(pricing.listPrice)}
                                                    </span>
                                                    {pricing.isPromo && (
                                                        <span className="text-sm font-medium text-[var(--store-surface-text)] line-through decoration-[var(--store-border)]">
                                                            {formatUSD(pricing.compareAt)}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="mt-1.5 flex items-center justify-between border-b border-[var(--store-border)]/40 pb-4">
                                                    <span className="text-xs font-medium text-[var(--store-surface-text)] tabular-nums tracking-wide">
                                                        {formatVES(pricing.priceInBs)}
                                                    </span>
                                                    {storeConfig?.show_tax_in_catalog && storeConfig?.fiscal_profile !== 'informal' && !product?.is_tax_exempt && (
                                                        <span className="text-[9px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest">
                                                            + {formatUSD(pricing.listPrice * ((storeConfig?.default_tax_percentage || 16) / 100))} IVA
                                                        </span>
                                                    )}
                                                </div>

                                                {renderForeignCurrencyIncentive('modular_tech')}
                                            </div>

                                            {/* Matriz B2B Interactiva 1-Tap */}
                                            {renderWholesaleMatrix('modular_tech')}

                                            {/* Selector de Variantes Universal */}
                                            {!loading && variants.length > 0 && !isCompletelyOutOfStock && (
                                                <div className="space-y-5">
                                                    {!isSingleSizeOnlyGroup && (
                                                        <motion.div ref={colorSectionRef} animate={errorShake === 'color' ? { x: [-5, 5, -5, 5, 0] } : {}} className={`transition-colors duration-300 ${!selectedColor ? 'border border-dashed border-[var(--store-primary)]/50 bg-[var(--store-primary)]/5 p-4 rounded-2xl -mx-4' : ''}`}>
                                                            <div className="flex items-center justify-between mb-3">
                                                                <span className="text-xs font-bold text-[var(--store-text-main)]">
                                                                    {isModelOption ? 'Opción' : 'Color'} <span className="text-[var(--store-surface-text)] font-medium ml-1">{selectedColor}</span>
                                                                </span>
                                                                {!selectedColor && <span className="text-[10px] font-bold text-[var(--store-primary)]">Seleccionar</span>}
                                                            </div>
                                                            <div className="flex flex-wrap gap-2.5">
                                                                {availableColors.map((c: any) => (
                                                                    <button
                                                                        key={c.name}
                                                                        onClick={() => { if (c.isAvailable) { setSelectedColor(c.name); const s = variants.filter(v => v.color_name === c.name); setSelectedSize(s.length === 1 ? s[0].size : null); setErrorShake(null); } }}
                                                                        disabled={!c.isAvailable}
                                                                        className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-all ${selectedColor === c.name ? 'bg-[var(--store-surface)] border-[var(--store-primary)] shadow-[0_0_0_1px_var(--store-primary)] text-[var(--store-text-main)]' : 'bg-[var(--store-surface)] border-[var(--store-border)]/60 text-[var(--store-surface-text)] hover:border-[var(--store-text-main)]/40 hover:text-[var(--store-text-main)]'} ${!c.isAvailable ? 'opacity-30 cursor-not-allowed' : ''}`}
                                                                    >
                                                                        {c.name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </motion.div>
                                                    )}

                                                    {shouldShowSizeSelector && (
                                                        <motion.div ref={sizeSectionRef} animate={errorShake === 'size' ? { x: [-5, 5, -5, 5, 0] } : {}} className={`transition-colors duration-300 ${!selectedSize && selectedColor ? 'border border-dashed border-[var(--store-primary)]/50 bg-[var(--store-primary)]/5 p-4 rounded-2xl -mx-4' : ''}`}>
                                                            <div className="flex justify-between items-center mb-3">
                                                                <span className="text-xs font-bold text-[var(--store-text-main)]">{isSingleSizeOnlyGroup ? 'Talla / Medida' : 'Variante / Medida'}</span>
                                                                {selectedSize && currentMaxStock > 0 && <span className="text-[10px] font-medium text-[var(--store-surface-text)]">Disponibles: {currentMaxStock}</span>}
                                                            </div>
                                                            {!selectedColor ? (
                                                                <div className="text-xs text-[var(--store-surface-text)] flex items-center gap-2 bg-[var(--store-surface)] p-3 rounded-lg border border-[var(--store-border)]/40"><AlertCircle size={14} /> Selecciona una opción primero</div>
                                                            ) : (
                                                                <div className="flex flex-wrap gap-2.5">
                                                                    {availableSizes.map((v) => (
                                                                        <button
                                                                            key={v.id || v.size}
                                                                            onClick={() => { if (v.stock > 0) { setSelectedSize(v.size); setErrorShake(null); } }}
                                                                            disabled={v.stock <= 0}
                                                                            className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-all ${selectedSize === v.size ? 'bg-[var(--store-surface)] border-[var(--store-primary)] shadow-[0_0_0_1px_var(--store-primary)] text-[var(--store-text-main)]' : v.stock <= 0 ? 'opacity-30 cursor-not-allowed border-[var(--store-border)]' : 'bg-[var(--store-surface)] border-[var(--store-border)]/60 text-[var(--store-surface-text)] hover:border-[var(--store-text-main)]/40 hover:text-[var(--store-text-main)]'}`}
                                                                        >
                                                                            {v.size}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </motion.div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Descripción / Detalles Estructurados */}
                                            {rawDescription && (
                                                <div className="mt-6 pt-6 border-t border-[var(--store-border)]/30">
                                                    <h3 className="text-base md:text-lg font-black tracking-tight text-[var(--store-text-main)] mb-4">
                                                        Detalles del producto
                                                    </h3>

                                                    {hasSpecs ? (
                                                        <div className="flex flex-col gap-3">
                                                            {specLines.map((line: string, i: number) => {
                                                                const separatorIdx = line.indexOf(':');
                                                                if (separatorIdx !== -1) {
                                                                    const key = line.slice(0, separatorIdx).trim();
                                                                    const val = line.slice(separatorIdx + 1).trim();
                                                                    return (
                                                                        <div key={i} className="flex items-start gap-3">
                                                                            <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--store-primary)] shrink-0" />
                                                                            <div className="flex flex-col sm:flex-row sm:items-start sm:gap-2 flex-1">
                                                                                <span className="text-xs md:text-sm font-bold text-[var(--store-text-main)]">{key}:</span>
                                                                                <span className="text-xs md:text-sm font-medium text-[var(--store-surface-text)]">{val}</span>
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                }
                                                                return (
                                                                    <div key={i} className="flex items-start gap-3">
                                                                        <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--store-primary)] shrink-0" />
                                                                        <span className="text-xs md:text-sm font-medium text-[var(--store-surface-text)] leading-relaxed">{line}</span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line">
                                                            {rawDescription}
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            {/* Bento Logística Basada en Datos Reales */}
                                            {realLogisticsInfo && (
                                                <div className="mt-4 pt-4 border-t border-[var(--store-border)]/30">
                                                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] block mb-1">
                                                        Envío y Entrega
                                                    </span>
                                                    {renderUnifiedShippingContent(false)}
                                                </div>
                                            )}
                                            {/* Métodos de Pago Reales */}
                                            {renderRealPaymentPills(false)}
                                            {renderProductReviewsBlock(false)}

                                            {/* Botón de Consulta Directa WhatsApp */}
                                            <button
                                                type="button"
                                                onClick={handleInquiryWhatsApp}
                                                className="w-full py-3 px-4 rounded-xl bg-[var(--store-surface)] border border-[var(--store-border)]/70 text-[11px] font-bold uppercase tracking-wider text-[var(--store-text-main)] hover:border-[var(--store-text-main)]/40 transition-colors flex items-center justify-center gap-2 active:scale-[0.99]"
                                            >
                                                <MessageCircle size={15} /> Consultar sobre este artículo por WhatsApp
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <AnimatePresence>
                                    {zoomData.show && currentGallery.length > 0 && (
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ duration: 0.25, ease: "easeOut" }}
                                            className="hidden md:block absolute top-6 right-6 w-[280px] h-[380px] z-[100] bg-[var(--store-surface)] pointer-events-none overflow-hidden border border-[var(--store-border)]/40 rounded-[var(--radius-card)] shadow-[0_20px_50px_rgba(0,0,0,0.1)]"
                                        >
                                            <div className="w-full h-full bg-[var(--store-surface)]" style={{ backgroundImage: `url(${getOptimizedUrl(currentGallery[galleryIndex])})`, backgroundPosition: `${zoomData.bgX}% ${zoomData.bgY}%`, backgroundSize: '300%', backgroundRepeat: 'no-repeat' }} />
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="absolute bottom-0 left-0 right-0 md:left-auto md:right-0 md:w-[55%] w-full p-4 md:p-6 bg-[var(--store-bg)]/85 backdrop-blur-2xl border-t border-[var(--store-border)]/40 z-50 flex items-center gap-3">
                                    <StockNudge show={showStockNudge} max={currentMaxStock} />
                                    <div className="flex items-center rounded-[var(--radius-btn)] p-1 border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] shrink-0 bg-[var(--store-surface)]">
                                        <button onClick={decreaseQty} disabled={isCompletelyOutOfStock || quantity <= 1} className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-bg)] disabled:opacity-30 transition-colors active:scale-95"><Minus size={16} strokeWidth={2} /></button>
                                        <span className="font-bold text-sm w-8 text-center text-[var(--store-text-main)] tabular-nums">{quantity}</span>
                                        <button onClick={increaseQty} disabled={isCompletelyOutOfStock || (variants.length > 0 && !selectedSize)} className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)] hover:bg-[var(--store-bg)] disabled:opacity-30 transition-colors active:scale-95"><Plus size={16} strokeWidth={2} /></button>
                                    </div>
                                    <motion.button
                                        whileTap={!isCompletelyOutOfStock && (variants.length === 0 || (selectedColor && selectedSize)) ? { scale: 0.98 } : {}}
                                        onClick={handleAddToCart}
                                        disabled={isCompletelyOutOfStock || isAdding}
                                        className={`flex-1 h-12 rounded-[var(--radius-btn)] font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 relative overflow-hidden ${isCompletelyOutOfStock ? 'bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] cursor-not-allowed shadow-none border-transparent' : (variants.length > 0 && (!selectedColor || !selectedSize)) ? 'bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] text-[var(--store-text-main)]' : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-[var(--shadow-ui)] hover:opacity-90 border border-transparent'}`}
                                    >
                                        {isAdding ? <Loader2 size={16} className="animate-spin" /> : <><ShoppingCart size={16} strokeWidth={2.5} /> {buttonText === 'Agregar' ? 'AÑADIR A LA BOLSA' : buttonText}</>}
                                    </motion.button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <LightboxViewer
                    isOpen={isLightboxOpen}
                    onClose={() => setIsLightboxOpen(false)}
                    images={currentGallery}
                    currentIndex={lightboxIndex}
                    setIndex={setLightboxIndex}
                    cardStyle={activeTheme.layout?.card_style}
                />
                {shareSheetNode}
            </>
        );
    }

    // =========================================================================
    // 🌟 VARIANTE: TEMA 1 & 2 (STANDARD / UNIVERSAL & DENSE HARDWARE MODAL)
    // =========================================================================
    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <div key="modal-universal-portal" className="fixed inset-0 z-60 flex items-end md:items-stretch justify-end">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: { duration: 0.4, ease: "easeOut" } }}
                            exit={{ opacity: 0, transition: { duration: 0.3, ease: "easeIn" } }}
                            onClick={onClose}
                            className={`absolute inset-0 bg-black/60 backdrop-blur-sm will-change-[opacity] transition-opacity duration-200 cursor-pointer ${isHiding ? 'opacity-0' : 'opacity-100'}`}
                        />

                        <motion.div
                            variants={modalVariants}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className={`relative bg-[var(--store-bg)] w-full md:w-[600px] lg:w-[800px] h-[100dvh] max-h-[100dvh] md:h-full rounded-t-[32px] md:rounded-none flex flex-col md:flex-row overflow-hidden shadow-2xl md:border-l border-[var(--store-border)] will-change-transform transition-opacity duration-200 ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
                        >
                            <button onClick={onClose} className="absolute top-4 right-4 z-50 bg-[var(--store-surface)]/90 p-2 rounded-full hover:bg-[var(--store-bg)] transition-colors backdrop-blur border border-[var(--store-border)] text-[var(--store-text-main)] active:scale-95">
                                <X size={20} strokeWidth={2} />
                            </button>

                            <div className="absolute top-4 left-4 z-50 flex items-center gap-2">
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        document.dispatchEvent(new CustomEvent('toggleFavorite', { detail: product }));
                                    }}
                                    className={`p-2 rounded-full transition-colors backdrop-blur border active:scale-95 ${isFavorite
                                        ? 'text-[var(--store-action-favorite)] border-transparent'
                                        : 'bg-[var(--store-surface)]/90 border-[var(--store-border)] text-[var(--store-surface-text)] hover:bg-[var(--store-bg)] hover:text-[var(--store-action-favorite)]'
                                        }`}
                                    style={isFavorite ? { backgroundColor: 'color-mix(in srgb, var(--store-action-favorite) 15%, transparent)', borderColor: 'color-mix(in srgb, var(--store-action-favorite) 30%, transparent)' } : {}}
                                    aria-label="Favorito"
                                >
                                    <Heart size={20} strokeWidth={2} className={isFavorite ? "fill-current" : ""} />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleShareProduct}
                                    className="bg-[var(--store-surface)]/90 p-2 rounded-full hover:bg-[var(--store-bg)] transition-colors backdrop-blur border border-[var(--store-border)] text-[var(--store-text-main)] active:scale-95 cursor-pointer"
                                    aria-label="Compartir producto"
                                    title="Compartir producto"
                                >
                                    {isSharedCopied ? <Check size={19} strokeWidth={2.2} className="text-emerald-600" /> : <Share2 size={19} strokeWidth={2} />}
                                </button>
                            </div>

                            {/* SCROLL CONTAINER */}
                            <div className="w-full h-full overflow-y-auto md:overflow-hidden flex flex-col md:flex-row pb-[140px] md:pb-0 no-scrollbar">

                                {/* 1. IMAGEN */}
                                <div className="w-full md:w-1/2 h-auto md:h-full flex flex-col shrink-0 bg-[var(--store-bg)] border-b md:border-b-0 md:border-r border-[var(--store-border)]/30">

                                    <div className="w-full flex-1 p-6 md:p-10 flex items-center justify-center min-h-[350px] md:min-h-0">
                                        <div
                                            className="relative w-full h-auto flex items-center justify-center group overflow-hidden cursor-zoom-in border border-[var(--store-border)]/20 rounded-[var(--radius-card)] shadow-[var(--shadow-ui)]"
                                            style={{
                                                aspectRatio: aspectRatioValue, maxHeight: '100%',
                                                backgroundColor: activeTheme.layout?.card_media?.bg_color || 'var(--store-surface)'
                                            }}
                                            onMouseMove={handleZoomMove}
                                            onMouseEnter={handleZoomEnter}
                                            onMouseLeave={() => setZoomData(prev => ({ ...prev, show: false }))}
                                            onClick={() => { setIsLightboxOpen(true); setLightboxIndex(galleryIndex); }}
                                        >
                                            {currentGallery.length > 0 ? (
                                                <>
                                                    <Image id="modal-main-image" src={getOptimizedUrl(currentGallery[galleryIndex])} alt={product?.name || "Producto"} fill sizes="(max-width: 768px) 100vw, 50vw" className={`object-${isContainFit ? 'contain p-4' : 'cover'} transition-transform duration-700 ease-out ${!zoomData.show ? 'group-hover:scale-105' : ''}`} />

                                                    {zoomData.show && (
                                                        <div className="hidden md:block absolute pointer-events-none bg-black/5 border border-white/40 backdrop-blur-[2px] shadow-[0_10px_30px_rgba(0,0,0,0.15)] z-20 rounded-xl" style={{ width: '24%', height: '24%', left: `${zoomData.mouseX}%`, top: `${zoomData.mouseY}%`, transform: 'translate(-50%, -50%)' }} />
                                                    )}
                                                </>
                                            ) : (
                                                <span className="text-2xl font-black text-[var(--store-border)]">{storeConfig?.name || 'Catálogo'}</span>
                                            )}
                                        </div>
                                    </div>

                                    {currentGallery.length > 1 && (
                                        <div className="w-full h-[80px] md:h-[100px] border-t border-[var(--store-border)]/30 bg-[var(--store-surface)] flex gap-2 p-2 md:p-3 overflow-x-auto no-scrollbar snap-x shrink-0">
                                            {currentGallery.map((img, idx) => (
                                                <button
                                                    key={`thumb-${idx}`}
                                                    onClick={(e) => { e.stopPropagation(); setGalleryIndex(idx); }}
                                                    className={`relative h-full aspect-square rounded-[var(--radius-card)] overflow-hidden shrink-0 snap-start transition-all duration-300 active:scale-95 border-[length:var(--border-width-ui)] ${idx === galleryIndex ? 'border-[var(--store-primary)] shadow-[var(--shadow-ui)] opacity-100' : 'border-[var(--store-border)]/40 opacity-50 hover:opacity-100 hover:border-[var(--store-primary)]/50'}`}
                                                >
                                                    <Image src={getOptimizedUrl(img)} alt={`Miniatura ${idx + 1}`} fill sizes="80px" className="object-cover" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* 2. DETALLES */}
                                <div className="w-full h-auto md:h-full md:w-1/2 flex flex-col relative bg-[var(--store-surface)]">
                                    <div className="flex-1 overflow-visible md:overflow-y-auto p-6 md:p-8 space-y-6 no-scrollbar pb-6 md:pb-[140px]">
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest leading-none block">
                                                    {resolvedCategoryLabel}
                                                </span>

                                            </div>

                                            <h2 className="text-xl md:text-3xl font-black text-[var(--store-text-main)] leading-tight tracking-tight">
                                                {product?.name}
                                            </h2>
                                            {renderRatingAnchorPill(activeTheme.layout?.card_style === 'dense_hardware', false)}

                                            <AnimatePresence>
                                                {pricing.promoBadgeText && (
                                                    <motion.div
                                                        initial={{ opacity: 0, y: -10 }}
                                                        animate={{ opacity: 1, y: 0, transition: { type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.4 } }}
                                                        exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
                                                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--store-primary)]/10 text-[var(--store-text-main)]/85 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-primary)]/20 shadow-[var(--shadow-ui)] text-xs font-black tracking-wide transition-all origin-bottom"
                                                    >
                                                        <Tag size={14} className="shrink-0" /> {pricing.promoBadgeText}
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>

                                            <div className="flex items-end gap-3 md:gap-4 mt-5">
                                                <div className="flex flex-col">
                                                    {pricing.isPromo && (
                                                        <span className="text-sm md:text-base font-bold text-[var(--store-surface-text)] line-through decoration-[var(--store-border)] mb-0.5">
                                                            {formatUSD(pricing.compareAt)}
                                                        </span>
                                                    )}
                                                    <span className={`text-4xl md:text-[40px] font-black tracking-tighter leading-none transition-colors ${pricing.isPromo ? 'text-[var(--store-badge-discount-bg)]' : 'text-[var(--store-text-main)]'}`}>
                                                        {formatUSD(pricing.listPrice)}
                                                    </span>
                                                </div>
                                                <span className="text-sm md:text-base font-bold text-[var(--store-surface-text)] mb-1 tabular-nums">
                                                    {formatVES(pricing.priceInBs)}
                                                </span>
                                            </div>
                                            {renderForeignCurrencyIncentive(
                                                activeTheme.layout?.card_style === 'dense_hardware'
                                                    ? 'dense_hardware'
                                                    : 'universal'
                                            )}

                                            {isCompletelyOutOfStock && (
                                                <div className="mt-3">
                                                    <span className="inline-flex bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-badge-soldout-bg)] shadow-[var(--shadow-ui)]">
                                                        Agotado
                                                    </span>
                                                </div>
                                            )}

                                            {storeConfig?.show_tax_in_catalog && storeConfig?.fiscal_profile !== 'informal' && !product?.is_tax_exempt && (
                                                <div className="mt-3">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-btn)] bg-[var(--store-surface-text)]/10 text-[var(--store-surface-text)] text-[10px] font-black uppercase tracking-widest">
                                                        <Receipt size={12} /> + {formatUSD(pricing.listPrice * ((storeConfig?.default_tax_percentage || 16) / 100))} IVA ({(storeConfig?.default_tax_percentage || 16)}%)
                                                    </span>
                                                </div>
                                            )}

                                     {/* Matriz B2B Interactiva / Bulk Curve Picker */}
                                            {(hasWholesaleOffer || isWholesaleView) && (
                                                <div className="mt-5">
                                                    {renderWholesaleMatrix('universal')}
                                                </div>
                                            )}
                                        </div>

                                        {/* Variantes */}
                                        {loading ? (
                                            <div className="flex items-center justify-center py-10">
                                                <Loader2 className="animate-spin text-[var(--store-surface-text)]" size={32} />
                                            </div>
                                        ) : (
                                            <div className="space-y-6 pb-4">
                                                {variants.length > 0 && !isCompletelyOutOfStock && (
                                                    <>
                                                        {!isSingleSizeOnlyGroup && (
                                                            <motion.div
                                                                ref={colorSectionRef}
                                                                animate={errorShake === 'color' ? { x: [-8, 8, -8, 8, 0], transition: { duration: 0.4 } } : {}}
                                                                className={`space-y-3 p-3 -mx-3 rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] transition-colors duration-300 ${errorShake === 'color' ? 'border-[var(--store-badge-discount-bg)] bg-[var(--store-badge-discount-bg)]/5' : (!selectedColor ? 'border-[var(--store-primary)]/30 bg-[var(--store-primary)]/5' : 'border-transparent')}`}
                                                            >
                                                                <div className="flex justify-between items-center">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest">
                                                                            1. {isModelOption ? 'Opción' : 'Color'}
                                                                        </span>
                                                                        {!selectedColor && (
                                                                            <span className="inline-flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-[var(--store-primary)] bg-[var(--store-primary)]/10 px-2 py-0.5 rounded-full border border-[var(--store-primary)]/20">
                                                                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--store-primary)]" />
                                                                                Seleccionar
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <span className="text-xs font-bold text-[var(--store-text-main)]">{selectedColor}</span>
                                                                </div>
                                                                <div className="flex flex-wrap gap-3">
                                                                    {availableColors.map((c: any, idx: number) => (
                                                                        <button
                                                                            key={c.name || `universal-col-${idx}`}
                                                                            onClick={() => {
                                                                                if (c.isAvailable) {
                                                                                    setSelectedColor(c.name);
                                                                                    const sizesForColor = variants.filter(v => v.color_name === c.name);
                                                                                    if (sizesForColor.length === 1) setSelectedSize(sizesForColor[0].size);
                                                                                    else setSelectedSize(null);
                                                                                    setErrorShake(null);
                                                                                }
                                                                            }}
                                                                            disabled={!c.isAvailable}
                                                                            className={`transition-all relative flex items-center justify-center overflow-hidden ${c.hex && c.hex !== 'transparent' && c.hex !== '#transparent'
                                                                                ? `w-10 h-10 rounded-full border ${selectedColor === c.name ? 'border ring-[var(--store-primary)] border-[var(--store-primary)] ring-offset-2 scale-110' : 'border-2 active:scale-110 hover:scale-105 border-[var(--store-border)]'}`
                                                                                : `px-4 py-2.5 rounded-[var(--radius-btn)] text-xs font-bold border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] ${selectedColor === c.name ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]' : 'bg-[var(--store-surface)] text-[var(--store-surface-text)] border-[var(--store-border)] hover:border-[var(--store-primary)]'}`
                                                                                } ${!c.isAvailable ? 'opacity-30 cursor-not-allowed grayscale' : (!selectedColor ? 'ring-2 ring-[var(--store-primary)]/30' : '')}`}
                                                                            style={c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? getVariantSwatchStyle(c.hex) : {}}
                                                                            title={!c.isAvailable ? 'Agotado' : c.name}
                                                                        >
                                                                            {c.hex && c.hex !== 'transparent' && c.hex !== '#transparent' ? (
                                                                                <>
                                                                                    {selectedColor === c.name && <Check size={16} className="text-white/80 mix-blend-difference" strokeWidth={3} />}
                                                                                    {!c.isAvailable && <div className="absolute inset-0 w-full h-px bg-[var(--store-badge-discount-bg)] top-1/2 -rotate-45" />}
                                                                                </>
                                                                            ) : (
                                                                                <>
                                                                                    <span>{c.name}</span>
                                                                                    {!c.isAvailable && <div className="absolute inset-0 w-full h-px bg-[var(--store-badge-discount-bg)] top-1/2 -rotate-20" />}
                                                                                </>
                                                                            )}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </motion.div>
                                                        )}

                                                        {shouldShowSizeSelector && (
                                                            <motion.div
                                                                ref={sizeSectionRef}
                                                                animate={errorShake === 'size' ? { x: [-8, 8, -8, 8, 0], transition: { duration: 0.4 } } : {}}
                                                                className={`space-y-3 p-3 -mx-3 rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] transition-colors duration-300 ${errorShake === 'size' ? 'border-[var(--store-badge-discount-bg)] bg-[var(--store-badge-discount-bg)]/5' : (!selectedSize && selectedColor ? 'border-[var(--store-primary)]/30 bg-[var(--store-primary)]/5' : 'border-transparent')}`}
                                                            >
                                                                <div className="flex justify-between items-end">
                                                                    <span className="text-[10px] font-bold text-[var(--store-surface-text)] uppercase tracking-widest block">
                                                                        {isSingleSizeOnlyGroup ? 'Selecciona tu Talla / Medida' : '2. Talla / Medida'}
                                                                    </span>
                                                                    {selectedSize && currentMaxStock > 0 && (
                                                                        <span className="text-[10px] font-bold text-[var(--store-incentive)] bg-[var(--store-incentive)]/10 px-2 py-0.5 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] border-[var(--store-incentive)]/20">
                                                                            {currentMaxStock} disponibles
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {!selectedColor ? (
                                                                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--store-surface-text)] bg-[var(--store-bg)] p-3 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)]">
                                                                        <AlertCircle size={16} /> Selecciona {isModelOption ? 'una opción' : 'un color'} primero
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {availableSizes.map((v, idx) => {
                                                                            const isOutOfStock = v.stock <= 0;
                                                                            return (
                                                                                <button
                                                                                    key={v.id || v.size || `univ-size-${idx}`}
                                                                                    onClick={() => { if (!isOutOfStock) { setSelectedSize(v.size); setErrorShake(null); } }}
                                                                                    disabled={isOutOfStock}
                                                                                    className={`relative min-w-12 px-3 py-2.5 rounded-[var(--radius-btn)] text-xs font-bold border-[length:var(--border-width-ui)] shadow-[var(--shadow-ui)] transition-all overflow-hidden ${selectedSize === v.size
                                                                                        ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[var(--store-primary)]'
                                                                                        : isOutOfStock
                                                                                            ? 'bg-[var(--store-bg)] text-[var(--store-surface-text)] border-[var(--store-border)] cursor-not-allowed opacity-60 line-through'
                                                                                            : 'bg-[var(--store-surface)] text-[var(--store-text-main)] border-[var(--store-border)] hover:border-[var(--store-primary)]'
                                                                                        }`}
                                                                                >
                                                                                    {v.size}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </motion.div>
                                                        )}
                                                    </>
                                                )}

                                                {/* Acordeones / Desplegados Basados en Datos Reales */}
                                                {product?.description && (
                                                    <div className="border-t border-[var(--store-border)]/40 mt-6 pt-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <div className="flex items-center gap-2.5 mb-3">
                                                                    <Eye size={16} className="text-[var(--store-surface-text)]" />
                                                                    <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)]">Descripción</span>
                                                                </div>
                                                                <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line pb-4">
                                                                    {product.description}
                                                                </p>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setIsDescriptionOpen(!isDescriptionOpen)}
                                                                    className="w-full flex items-center justify-between py-2 text-[var(--store-text-main)] hover:text-[var(--store-primary)] transition-colors text-left"
                                                                >
                                                                    <div className="flex items-center gap-2.5">
                                                                        <Eye size={16} className="text-[var(--store-surface-text)] transition-colors" />
                                                                        <span className="text-[11px] font-black uppercase tracking-wider">Descripción</span>
                                                                    </div>
                                                                    <motion.div
                                                                        animate={{ rotate: isDescriptionOpen ? (activeTheme.layout?.card_style === 'dense_hardware' ? 180 : 45) : 0 }}
                                                                        transition={{ duration: 0.25, ease: "easeInOut" }}
                                                                        className="text-[var(--store-surface-text)] shrink-0"
                                                                    >
                                                                        {activeTheme.layout?.card_style === 'dense_hardware' ? <ChevronDown size={16} /> : <Plus size={16} />}
                                                                    </motion.div>
                                                                </button>

                                                                <motion.div
                                                                    initial={false}
                                                                    animate={{ height: isDescriptionOpen ? "auto" : 0, opacity: isDescriptionOpen ? 1 : 0 }}
                                                                    transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
                                                                    className="overflow-hidden"
                                                                >
                                                                    <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed whitespace-pre-line pb-4 pt-2">
                                                                        {product.description}
                                                                    </p>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                {realLogisticsInfo && (
                                                    <div className="border-t border-[var(--store-border)]/40 pt-4">
                                                        {activeTheme.shapes.info_layout === 'expanded' ? (
                                                            <div>
                                                                <div className="flex items-center gap-2.5 mb-1">
                                                                    <Truck size={16} className="text-[var(--store-surface-text)]" />
                                                                    <span className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)]">Envío y Entrega</span>
                                                                </div>
                                                                {renderUnifiedShippingContent(activeTheme.layout?.card_style === 'dense_hardware')}
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setIsShippingOpen(!isShippingOpen)}
                                                                    className="w-full flex items-center justify-between py-2 text-[var(--store-text-main)] hover:text-[var(--store-primary)] transition-colors text-left"
                                                                >
                                                                    <div className="flex items-center gap-2.5">
                                                                        <Truck size={16} className="text-[var(--store-surface-text)] transition-colors" />
                                                                        <span className="text-[11px] font-black uppercase tracking-wider">Envío y Entrega</span>
                                                                    </div>
                                                                    <motion.div
                                                                        animate={{ rotate: isShippingOpen ? (activeTheme.layout?.card_style === 'dense_hardware' ? 180 : 45) : 0 }}
                                                                        transition={{ duration: 0.25, ease: "easeInOut" }}
                                                                        className="text-[var(--store-surface-text)] shrink-0"
                                                                    >
                                                                        {activeTheme.layout?.card_style === 'dense_hardware' ? <ChevronDown size={16} /> : <Plus size={16} />}
                                                                    </motion.div>
                                                                </button>

                                                                <motion.div
                                                                    initial={false}
                                                                    animate={{ height: isShippingOpen ? "auto" : 0, opacity: isShippingOpen ? 1 : 0 }}
                                                                    transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
                                                                    className="overflow-hidden"
                                                                >
                                                                    {renderUnifiedShippingContent(activeTheme.layout?.card_style === 'dense_hardware')}
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Métodos de Pago Reales */}
                                                {renderRealPaymentPills(activeTheme.layout?.card_style === 'dense_hardware')}
                                                {renderProductReviewsBlock(activeTheme.layout?.card_style === 'dense_hardware')}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* 3. PROYECCIÓN DESKTOP & FOOTER */}
                            <AnimatePresence>
                                {zoomData.show && currentGallery.length > 0 && (
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ duration: 0.25, ease: "easeOut" }}
                                        className="hidden md:block absolute top-6 right-6 w-[280px] h-[380px] z-[100] bg-[var(--store-bg)] pointer-events-none overflow-hidden border border-[var(--store-border)]/50 rounded-2xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)]"
                                    >
                                        <div className="w-full h-full" style={{ backgroundImage: `url(${getOptimizedUrl(currentGallery[galleryIndex])})`, backgroundPosition: `${zoomData.bgX}% ${zoomData.bgY}%`, backgroundSize: '300%', backgroundRepeat: 'no-repeat' }} />
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <div className="absolute bottom-0 left-0 right-0 md:left-auto md:w-1/2 w-full p-4 md:p-6 bg-[var(--store-surface)]/85 backdrop-blur-2xl border-t border-[var(--store-border)] z-20 flex flex-col gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.02)]">
                                <StockNudge show={showStockNudge} max={currentMaxStock} />
                                <div className="flex gap-3 md:gap-4">
                                    <div className="flex items-center rounded-[var(--radius-btn)] p-1 border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] shrink-0 bg-[var(--store-bg)]/50">
                                        <button onClick={decreaseQty} disabled={isCompletelyOutOfStock || quantity <= 1} className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)] hover:border-[var(--store-primary)] transition-all disabled:opacity-50">
                                            <Minus size={16} strokeWidth={2.5} />
                                        </button>
                                        <span className="font-bold text-sm w-8 text-center text-[var(--store-text-main)] tabular-nums">{quantity}</span>
                                        <button onClick={increaseQty} disabled={isCompletelyOutOfStock || (variants.length > 0 && !selectedSize)} className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)] hover:border-[var(--store-primary)] transition-all disabled:opacity-50">
                                            <Plus size={16} strokeWidth={2.5} />
                                        </button>
                                    </div>

                                    <motion.button
                                        whileTap={!isCompletelyOutOfStock && (variants.length === 0 || (selectedColor && selectedSize)) ? { scale: 0.98 } : {}}
                                        onClick={handleAddToCart}
                                        disabled={isCompletelyOutOfStock || isAdding}
                                        className={`flex-1 rounded-[var(--radius-btn)] border border-[var(--store-border)] shadow-[var(--shadow-ui)] font-bold uppercase tracking-widest text-xs transition-colors flex items-center justify-center h-12 relative overflow-hidden ${isCompletelyOutOfStock
                                            ? 'bg-[var(--store-badge-soldout-bg)] text-[var(--store-badge-soldout-text)] border-transparent'
                                            : (variants.length > 0 && (!selectedColor || !selectedSize))
                                                ? 'bg-[var(--store-bg)] text-[var(--store-text-main)] border border-[var(--store-border)]'
                                                : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-[var(--store-primary)]/20'
                                            }`}
                                    >
                                        <AnimatePresence mode="wait">
                                            {isAdding ? (
                                                <motion.div
                                                    key="loading"
                                                    initial={{ opacity: 0, y: 15 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0, y: -15 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="absolute inset-0 flex items-center justify-center"
                                                >
                                                    <Loader2 size={18} className="animate-spin" />
                                                </motion.div>
                                            ) : (
                                                <motion.div
                                                    key="content"
                                                    initial={{ opacity: 0, y: 15 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0, y: -15 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="flex items-center gap-2"
                                                >
                                                    <ShoppingBag size={18} className="pointer-events-none mb-0.5 shrink-0" />
                                                    <span className="block whitespace-nowrap">{buttonText}</span>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </motion.button>
                                </div>

                                <button
                                    onClick={handleInquiryWhatsApp}
                                    className="w-full py-2 text-[11px] font-bold uppercase tracking-widest text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors flex items-center justify-center gap-1.5"
                                >
                                    <MessageCircle size={14} /> Consultar sobre este artículo por WhatsApp
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <LightboxViewer
                isOpen={isLightboxOpen}
                onClose={() => setIsLightboxOpen(false)}
                images={currentGallery}
                currentIndex={lightboxIndex}
                setIndex={setLightboxIndex}
                cardStyle={activeTheme.layout?.card_style}
            />
             {shareSheetNode}
        </>
    );
}
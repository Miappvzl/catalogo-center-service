// components/restaurant/RestaurantInterface.tsx
'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { AnimatePresence, motion, useScroll, useTransform, useAnimation } from 'framer-motion'
import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { feedback } from '@/app/store/useFeedBackStore'
import { getSupabase } from '@/lib/supabase-client'
import CustomerAuth from '@/components/passport/CustomerAuth'
import { getTenantHref } from '@/utils/navigation'
import { isValidUUID } from '@/utils/validations'
import { Search, SlidersHorizontal, ArrowRight, Home, User, Heart, ShoppingBag, X, Utensils, RotateCcw, Package, Layers, ChevronRight, ChevronLeft, MapPin, MessageCircle, ArrowUpRight, Clock, Truck, Store } from 'lucide-react'
import { Icon as IconifyIcon } from '@iconify/react'
import { normalizeThemeConfig, generateCssVariables } from '@/utils/themeAdapter'
import { evaluateStoreHours } from '@/utils/storeHours'
import { getOptimizedUrl } from '@/utils/cdn'
import { useCart } from '@/app/store/useCart'
import FoodDishCard from './FoodDishCard'
import RestaurantHeader from './RestaurantHeader'
import RestaurantCategoryRail from './RestaurantCategoryRail'
import ProductFoodModal from '@/components/ui/ProductFoodModal'
import FloatingCheckout from '@/components/FloatingCheckout'
import RestaurantFilterModal, { DEFAULT_FILTERS, RestaurantFiltersState } from './RestaurantFilterModal'
import BCVLogo from '@/components/icons/BCVLogo'
import { memo } from 'react'
import ComboCustomizerModal from './ComboCustomizerModal'

// 🚀 PERF FIX: Sub-componente aislado. Evita que TODA la pantalla del restaurante
// se re-renderice al agregar/quitar platos. Solo este pequeño nodo escucha a Zustand.
const CartBottomNavigationButton = memo(({ activeRate, cartControls }: { activeRate: number, cartControls: any }) => {
    const items = useCart(state => state.items)
    const totalItems = items.reduce((acc, item) => acc + item.quantity, 0)
    const cartTotalUSD = items.reduce((acc, item) => acc + (item.price * item.quantity), 0)
    const cartTotalBS = cartTotalUSD * activeRate

    return (
        <motion.button
            data-cart-target="true"
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => document.dispatchEvent(new CustomEvent('toggleCartDrawer'))}
            className="w-auto shrink-0 h-11 px-3 sm:px-4 rounded-[var(--radius-btn,9999px)] bg-[var(--store-primary)] text-[var(--store-primary-text)] flex items-center justify-between gap-2.5 shadow-[0_8px_20px_-4px_rgba(0,0,0,0.25)] border border-white/10 select-none active:opacity-95 transition-all ml-1"
        >
            <div className="flex flex-col items-start leading-none text-left">
                <span className="font-mono font-black text-xs sm:text-sm tracking-tight leading-none">
                    ${cartTotalUSD.toFixed(2)}
                </span>
                <span className="font-mono text-[9px] font-medium opacity-75 tabular-nums mt-1 leading-none">
                    Bs. {cartTotalBS.toLocaleString('es-VE', { maximumFractionDigits: 2 })}
                </span>
            </div>

            <div className="w-[1px] h-4 bg-white/20 shrink-0" />

            <motion.div
                animate={cartControls}
                className="relative flex items-center justify-center shrink-0 origin-center"
            >
                <ShoppingBag size={18} strokeWidth={2.2} />
                {totalItems > 0 && (
                    <span
                        className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full font-mono text-[8px] font-black flex items-center justify-center border-2 shadow-xs"
                        style={{
                            backgroundColor: 'var(--store-primary-text)',
                            color: 'var(--store-primary)',
                            borderColor: 'var(--store-primary)'
                        }}
                    >
                        {totalItems}
                    </span>
                )}
            </motion.div>
        </motion.button>
    )
})

interface RestaurantInterfaceProps {
    store: any
    products: any[]
    rates: { usd_rate: number; eur_rate: number }
    promotions?: any[]
    collections?: any[] // 🚀 INYECCIÓN DE COMBOS & ESPECIALES
    initialProductId?: string | null
}

export default function RestaurantInterface({
    store,
    products,
    rates,
    promotions = [],
    collections = [],
    initialProductId = null
}: RestaurantInterfaceProps) {

    // 1. Sincronización en vivo con el Customizador
    const [liveConfig, setLiveConfig] = useState<any>(() => normalizeThemeConfig(store?.theme_config))
    const activeTheme = useMemo(() => normalizeThemeConfig(liveConfig), [liveConfig])
    const activeThemeVariables = useMemo(() => generateCssVariables(activeTheme), [activeTheme])
    const scheduleStatus = useMemo(() => evaluateStoreHours(store?.store_hours), [store?.store_hours])
// 🛡️ AISLAMIENTO MULTI-INQUILINO DE LA BOLSA (FoodTech): Jamás mezcla platos de otras tiendas
    useEffect(() => {
        if (!store?.id) return
        useCart.getState().setActiveStore(store.id)
        const unsubHydration = useCart.persist.onFinishHydration(() => {
            useCart.getState().setActiveStore(store.id)
        })
        return () => {
            if (typeof unsubHydration === 'function') unsubHydration()
        }
    }, [store?.id])



    // FÍSICA PARALLAX DE ALTO RENDIMIENTO (COMPOSITOR THREAD)
    const { scrollY } = useScroll()
    const heroY = useTransform(scrollY, [0, 220], [0, 35])
    const heroScale = useTransform(scrollY, [0, 220], [1, 0.96])
    const heroOpacity = useTransform(scrollY, [0, 200], [1, 0.88])

    // CONTROLADOR DE IMPACTO TÁCTIL (Squash & Stretch en la Bolsa)
    const cartControls = useAnimation()

    useEffect(() => {
        const handleImpact = () => {
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(15)
            }
            cartControls.start({
                y: [0, 4, -2, 0],
                scale: [1, 0.88, 1.12, 1],
                transition: { duration: 0.35, ease: "easeInOut", times: [0, 0.25, 0.65, 1] }
            })
        }

        // MOTOR PARABÓLICO EN EL HILO DEL COMPOSITOR (Web Animations API)
        const handleFly = (e: any) => {
            const targets = document.querySelectorAll('[data-cart-target="true"]')
            let destNode = targets[0]
            for (let i = 0; i < targets.length; i++) {
                const rect = targets[i].getBoundingClientRect()
                if (rect.width > 0 && rect.height > 0) {
                    destNode = targets[i]
                    break
                }
            }

            if (!destNode) {
                handleImpact()
                return
            }

            const startRect = e.detail.startRect
            if (!startRect) {
                handleImpact()
                return
            }

            const destRect = destNode.getBoundingClientRect()
            // Clamping de tamaño para evitar redibujados masivos si el hero del modal era grande
            const size = Math.min(startRect.width, startRect.height, 70)
            const offsetX = startRect.left + (startRect.width - size) / 2
            const offsetY = startRect.top + (startRect.height - size) / 2

            const wrapper = document.createElement('div')
            wrapper.style.position = 'fixed'
            wrapper.style.top = `${offsetY}px`
            wrapper.style.left = `${offsetX}px`
            wrapper.style.width = `${size}px`
            wrapper.style.height = `${size}px`
            wrapper.style.zIndex = '999999'
            wrapper.style.pointerEvents = 'none'
            wrapper.style.transformOrigin = 'center center'

            const img = document.createElement('img')
            img.src = e.detail.src || '/pezisologo.png'
            img.style.width = '100%'
            img.style.height = '100%'
            img.style.borderRadius = '50%'
            img.style.objectFit = 'cover'
            img.style.boxShadow = '0 12px 28px rgba(0,0,0,0.35)'
            img.style.backgroundColor = '#ffffff'
            img.style.border = '2px solid white'

            wrapper.appendChild(img)
            document.body.appendChild(wrapper)

            const startCenterX = offsetX + size / 2
            const startCenterY = offsetY + size / 2
            const destCenterX = destRect.left + destRect.width / 2
            const destCenterY = destRect.top + destRect.height / 2
            const deltaX = destCenterX - startCenterX
            const deltaY = destCenterY - startCenterY

            // 1. Traslación en Eje X (Aceleración lineal pura)
            wrapper.animate([
                { transform: 'translate(0px, 0px)' },
                { transform: `translate(${deltaX}px, 0px)` }
            ], { duration: 480, easing: 'linear', fill: 'forwards' })

            // 2. Parábola en Eje Y con gravedad, rotación y desvanecimiento final
            const yAnim = img.animate([
                { transform: 'translateY(0px) scale(1) rotate(0deg)', opacity: 1 },
                { transform: `translateY(${deltaY * 0.35}px) scale(0.85) rotate(-18deg)`, opacity: 0.95, offset: 0.45 },
                { transform: `translateY(${deltaY}px) scale(0.2) rotate(0deg)`, opacity: 0.1 }
            ], { duration: 480, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' })

            yAnim.onfinish = () => {
                wrapper.remove()
                handleImpact()
            }
        }

        document.addEventListener('cartImpact', handleImpact)
        document.addEventListener('flyToCart', handleFly)
        return () => {
            document.removeEventListener('cartImpact', handleImpact)
            document.removeEventListener('flyToCart', handleFly)
        }
    }, [cartControls])




    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const origin = event.origin || ''
            const isAllowed = origin.includes('localhost') || origin.includes('127.0.0.1') || origin.includes('vercel.app') || origin.includes('preziso')
            if (!isAllowed) return
            if (event.data?.type === 'UPDATE_THEME') {
                setLiveConfig(normalizeThemeConfig(event.data.config))
            }
        }
        window.addEventListener('message', handleMessage)
        return () => window.removeEventListener('message', handleMessage)
    }, [])

    const isEur = store?.currency_type === 'eur'
    const activeRate = isEur ? Number(rates?.eur_rate || 0) : Number(rates?.usd_rate || 0)

    // Estados de navegación y filtros
    const [searchQuery, setSearchQuery] = useState('')
    const [activeCategory, setActiveCategory] = useState<string>('Todos')
    const [bottomTab, setBottomTab] = useState<'home' | 'favorites'>('home')

    // 💎 CONTROLADOR DE SCROLL DEL CARRUSEL DE COMBOS EN DESKTOP
    const desktopCollectionsScrollRef = useRef<HTMLDivElement>(null)
    const [collectionsScrollStatus, setCollectionsScrollStatus] = useState({ left: false, right: false })

    const checkCollectionsScrollStatus = useCallback(() => {
        if (!desktopCollectionsScrollRef.current) return
        const { scrollLeft, scrollWidth, clientWidth } = desktopCollectionsScrollRef.current
        setCollectionsScrollStatus({
            left: scrollLeft > 5,
            right: scrollLeft + clientWidth < scrollWidth - 5
        })
    }, [])

    const scrollCollections = (dir: 'left' | 'right') => {
        if (!desktopCollectionsScrollRef.current) return
        const container = desktopCollectionsScrollRef.current
        const scrollAmount = container.clientWidth * 0.75
        container.scrollBy({
            left: dir === 'left' ? -scrollAmount : scrollAmount,
            behavior: 'smooth'
        })
    }

    useEffect(() => {
        const timer = setTimeout(checkCollectionsScrollStatus, 300)
        window.addEventListener('resize', checkCollectionsScrollStatus)
        return () => {
            clearTimeout(timer)
            window.removeEventListener('resize', checkCollectionsScrollStatus)
        }
    }, [collections, checkCollectionsScrollStatus])

    // 🚀 CONTROL REACTIVO DE COMBO / ESPECIAL ACTIVO
    const [activeCollectionSlug, setActiveCollectionSlug] = useState<string | null>(null)

    const selectedCollectionData = useMemo(() => {
        if (!activeCollectionSlug || !collections || collections.length === 0) return null
        return collections.find((c: any) => String(c.slug).toLowerCase() === String(activeCollectionSlug).toLowerCase()) || null
    }, [activeCollectionSlug, collections])

    // 🚀 POOL DE PLATOS FILTRADOS (IDÉNTICO A RETAIL):
    // Si hay un combo activo, el origen de datos se reduce exclusivamente a los platos de ese combo
    const sourceProducts = useMemo(() => {
        if (!selectedCollectionData || !Array.isArray(selectedCollectionData.collection_items)) {
            return products
        }

        const allowedProductIds = new Set<string>()
        const allowedCategories = new Set<string>()

        selectedCollectionData.collection_items.forEach((it: any) => {
            if (it.item_type === 'product' && it.product_id) {
                allowedProductIds.add(String(it.product_id))
            }
            if (it.item_type === 'category' && it.category_name) {
                allowedCategories.add(String(it.category_name).toLowerCase().trim())
            }
        })

        return products.filter((p: any) => {
            const pid = String(p.id)
            const pcat = String(p.category || '').toLowerCase().trim()
            return allowedProductIds.has(pid) || allowedCategories.has(pcat)
        })
    }, [products, selectedCollectionData])
   const [isRateModalOpen, setIsRateModalOpen] = useState(false)
    const [isFoodModalOpen, setIsFoodModalOpen] = useState(false)
    const [selectedProductForModal, setSelectedProductForModal] = useState<any>(null)
    const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set())

    // 💎 ESTADOS DEL ASISTENTE "ARMA TU COMBO" (Scope Global del Componente)
    const [isComboCustomizerOpen, setIsComboCustomizerOpen] = useState(false)
    const [comboToCustomize, setComboToCustomize] = useState<any>(null)

    const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)
    const [filters, setFilters] = useState<RestaurantFiltersState>(DEFAULT_FILTERS)

    // Control de scroll para el header inteligente
    const [isStickyHeaderVisible, setIsStickyHeaderVisible] = useState(true)
    const lastScrollY = useRef(0)
    const isManualScrolling = useRef(false)
    // Router y Supabase
    const router = useRouter()
    const searchParams = useSearchParams()
    const supabase = useMemo(() => getSupabase(), [])

    // Estados de Passport y Usuario
    const [currentUser, setCurrentUser] = useState<any>(null)
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)

    // 1. Escucha de sesión de usuario en tiempo real
    useEffect(() => {
        supabase.auth.getUser().then(({ data }: { data: any }) => setCurrentUser(data.user))
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
            setCurrentUser(session?.user || null)
        })
        return () => subscription.unsubscribe()
    }, [supabase])

   // 🛡️ 2. Carga segura de favoritos (Sin onboard_customer pasivo en visitas de lectura)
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
                console.error('Error sincronizando favoritos:', err)
            }
        }

        loadCustomerFavorites()
    }, [currentUser, store?.id, supabase])

    // 3. Candado de seguridad en favoritos: Si no hay usuario, abre el modal de registro
    useEffect(() => {
        const handleToggleFavorite = async (e: any) => {
            const product = e.detail

            // Si el cliente no ha iniciado sesión, bloquea la acción y abre Passport
            if (!currentUser) {
                setIsAuthModalOpen(true)
                return
            }

            const productId = String(product.id)
            const isFav = favoriteIds.has(productId)

            // Actualización optimista de UI
            setFavoriteIds(prev => {
                const next = new Set(prev)
                if (isFav) next.delete(productId)
                else next.add(productId)
                return next
            })

            try {
                if (isFav) {
                    await supabase
                        .from('favorites')
                        .delete()
                        .eq('store_id', store.id)
                        .eq('customer_id', currentUser.id)
                        .eq('product_id', product.id)
                } else {
                    await supabase
                        .from('favorites')
                        .insert({
                            store_id: store.id,
                            customer_id: currentUser.id,
                            product_id: product.id
                        })
                }
            } catch (error) {
                console.error('Error mutando favorito:', error)
                // Revertir estado si hay fallo de red
                setFavoriteIds(prev => {
                    const next = new Set(prev)
                    if (isFav) next.add(productId)
                    else next.delete(productId)
                    return next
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


    const handleProfileClick = () => {
        if (currentUser) {
            router.push(getTenantHref('/passport', store.slug))
        } else {
            setIsAuthModalOpen(true)
        }
    }

    // 🚀 Control de visibilidad del Header en Scroll (Aislado de variables no declaradas)
    useEffect(() => {
        let ticking = false
        const handleScroll = () => {
            if (!ticking) {
                window.requestAnimationFrame(() => {
                    const currentScrollY = window.scrollY
                    setIsStickyHeaderVisible((prev) => {
                        if (currentScrollY < 120) return true
                        if (currentScrollY > lastScrollY.current + 5) return false
                        if (currentScrollY < lastScrollY.current - 5) return true
                        return prev
                    })
                    lastScrollY.current = currentScrollY
                    ticking = false
                })
                ticking = true
            }
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])
    // Variables de identidad
    const greetingText = activeTheme.layout?.greeting_text || 'Bienvenido a'
    const sloganText = activeTheme.layout?.slogan_text || store.description || 'Delicioso. Todos los días.'
    const heroBtnText = activeTheme.layout?.hero_button_text || 'Ordenar Ahora'
    const isPngLogo = activeTheme.layout?.logo_type === 'png_transparent'


    const resolvedDesktopHeroUrl = activeTheme.layout?.hero_desktop_url || store?.hero_url || activeTheme.layout?.hero_mobile_url
    const resolvedMobileHeroUrl = activeTheme.layout?.hero_mobile_url || store?.hero_url || activeTheme.layout?.hero_desktop_url

    // 🚀 PERF FIX: Suscripción a useCart ELIMINADA de la raíz.
    // El renderizado masivo ha sido mitigado.

    // Favoritos
    useEffect(() => {
        const handleToggleFav = (e: any) => {
            const id = String(e.detail.id)
            setFavoriteIds(prev => {
                const next = new Set(prev)
                if (next.has(id)) next.delete(id)
                else next.add(id)
                return next
            })
        }
        document.addEventListener('toggleFavorite', handleToggleFav)
        return () => document.removeEventListener('toggleFavorite', handleToggleFav)
    }, [])

    // Categorías ordenadas
    const categories = useMemo(() => {
        const rawCats = products.map(p => p.category?.trim()).filter(Boolean) as string[]
        const uniqueCats = Array.from(new Set(rawCats))
        const savedOrder: string[] = store?.categories_order || []
        return uniqueCats.sort((a, b) => {
            const idxA = savedOrder.indexOf(a)
            const idxB = savedOrder.indexOf(b)
            if (idxA !== -1 && idxB !== -1) return idxA - idxB
            if (idxA !== -1) return -1
            if (idxB !== -1) return 1
            return a.localeCompare(b)
        })
    }, [products, store?.categories_order])

    // Miniaturas para categorías
    const categoryImages = useMemo(() => {
        const customImages = store?.category_images || {}
        const map: Record<string, string> = { ...customImages }
        if (products && Array.isArray(products)) {
            categories.forEach(cat => {
                if (map[cat]) return
                const catClean = cat.trim().toLowerCase()
                const catProducts = products.filter(p => p.category?.trim().toLowerCase() === catClean && p.status === 'active')
                const sorted = [...catProducts].sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))
                const productWithImage = sorted.find((p: any) => p.image_url)
                if (productWithImage?.image_url) map[cat] = productWithImage.image_url
            })
        }
        return map
    }, [store?.category_images, categories, products])

    const featuredProducts = useMemo(() => products.filter(p => p.is_featured && p.status === 'active'), [products])
    const favoriteProducts = useMemo(() => products.filter(p => favoriteIds.has(String(p.id)) && p.status === 'active'), [products, favoriteIds])

    // 🚀 AHORA LAS CATEGORÍAS SE ALIMENTAN DE sourceProducts (Si hay combo, solo muestra los platos del combo)
    const productsByCategory = useMemo(() => {
        const map: Record<string, any[]> = {}
        categories.forEach(cat => {
            map[cat] = sourceProducts.filter(p => p.category?.trim().toLowerCase() === cat.toLowerCase() && p.status === 'active')
        })
        return map
    }, [sourceProducts, categories])

    // Filtros calculados
    const activeFiltersCount = useMemo(() => {
        let count = 0
        if (filters.sortBy !== 'default') count++
        if (filters.maxPrepTime !== null) count++
        if (filters.priceRange !== 'all') count++
        if (filters.onlyPromos) count++
        return count
    }, [filters])

    const filteredProductsList = useMemo(() => {
        let list = [...sourceProducts].filter(p => p.status === 'active')
        if (searchQuery.trim() !== '') {
            const q = searchQuery.toLowerCase().trim()
            list = list.filter(p => p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q))
        }

        if (searchQuery.trim() !== '') {
            const q = searchQuery.toLowerCase().trim()
            list = list.filter(p => p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q))
        }
        if (filters.onlyPromos) {
            list = list.filter(p => Number(p.compare_at_usd || 0) > Number(p.usd_cash_price || 0))
        }
        if (filters.maxPrepTime !== null) {
            list = list.filter(p => {
                if (!p.shipping_badge_title) return false
                const match = p.shipping_badge_title.match(/\d+/)
                if (!match) return true
                return parseInt(match[0], 10) <= filters.maxPrepTime!
            })
        }
        if (filters.priceRange === 'budget') {
            list = list.filter(p => Number(p.usd_cash_price || 0) < 10)
        } else if (filters.priceRange === 'medium') {
            list = list.filter(p => Number(p.usd_cash_price || 0) >= 10 && Number(p.usd_cash_price || 0) <= 20)
        } else if (filters.priceRange === 'premium') {
            list = list.filter(p => Number(p.usd_cash_price || 0) > 20)
        }
        if (filters.sortBy === 'popular') {
            list.sort((a, b) => (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0))
        } else if (filters.sortBy === 'price_asc') {
            list.sort((a, b) => Number(a.usd_cash_price || 0) - Number(b.usd_cash_price || 0))
        } else if (filters.sortBy === 'price_desc') {
            list.sort((a, b) => Number(b.usd_cash_price || 0) - Number(a.usd_cash_price || 0))
        }
        return list
    }, [sourceProducts, searchQuery, filters])

    const isFilteringActive = searchQuery.trim() !== '' || activeFiltersCount > 0 || !!selectedCollectionData

    const handleResetAllFilters = () => {
        setFilters(DEFAULT_FILTERS)
        setSearchQuery('')
        setActiveCollectionSlug(null)
    }
    const handleOpenDishModal = useCallback((product: any) => {
        const rawGroups = product.product_modifier_groups
            ? [...product.product_modifier_groups]
                .sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))
                .map((pmg: any) => pmg.modifier_groups)
                .filter(Boolean)
            : []

        const foodProduct = {
            ...product,
            modifier_groups: rawGroups
        }
        setSelectedProductForModal(foodProduct)
        setIsFoodModalOpen(true)
    }, [])

    // 🔗 DEEP-LINK DE PLATO COMPARTIDO (/p/[id] o ?p=[id]) EN MODO RESTAURANTE
    const hasHandledDeepLinkRef = useRef<string | null>(null)

    const cleanSharedDishUrl = useCallback(() => {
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

    const handleCloseDishModal = useCallback(() => {
        setIsFoodModalOpen(false)
        cleanSharedDishUrl()
    }, [cleanSharedDishUrl])

    useEffect(() => {
        const targetId = initialProductId || searchParams?.get('p') || null
        if (!targetId || hasHandledDeepLinkRef.current === String(targetId)) return
        if (!products || products.length === 0) return

        hasHandledDeepLinkRef.current = String(targetId)
        const foundDish = products.find((p: any) => String(p.id) === String(targetId))

        if (foundDish) {
            handleOpenDishModal(foundDish)
        } else {
            feedback.toast.info('Plato no disponible', 'Este plato ya no está activo en el menú.')
            cleanSharedDishUrl()
        }
    }, [initialProductId, searchParams, products, handleOpenDishModal, cleanSharedDishUrl])

    // 🛡️ CANDADO DE INVENTARIO: Evalúa si todos los componentes de un combo tienen stock disponible
    const isComboOutOfStock = useCallback((collection: any) => {
        if (!collection || !Array.isArray(collection.collection_items)) return false
        const qtyMap = collection.settings?.items_quantities || {}

        return collection.collection_items.some((it: any) => {
            if (it.item_type !== 'product' || !it.product_id) return false
            const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
            if (!p) return true
            const requiredQty = Number(qtyMap[String(it.product_id)] || 1)
            const currentStock = Number(p.stock ?? 0)
            return currentStock < requiredQty
        })
    }, [products])

   // 💎 ACCIÓN DEL ASISTENTE: Confirma la selección de modificadores y añade el combo a la bolsa
    const handleConfirmCustomizedCombo = useCallback((configuredItems: any[], totalExtraCost: number) => {
        if (!comboToCustomize) return

        const basePrice = Number(comboToCustomize.settings?.combo_price_usd || 0)
        const finalComboPrice = basePrice + totalExtraCost

        useCart.getState().addBundle(
            {
                collectionId: comboToCustomize.id,
                name: comboToCustomize.name,
                comboPriceUSD: finalComboPrice
            },
            configuredItems
        )

        document.dispatchEvent(new CustomEvent('cartImpact'))
    }, [comboToCustomize])

    // 💎 BIFURCACIÓN INTELIGENTE: Si algún plato tiene extras abre el asistente; si no, 1-Click directo
    const handleAddComboToCart = useCallback((collection: any, e?: React.MouseEvent) => {
        if (!collection || !Array.isArray(collection.collection_items)) return

        const quantitiesMap = collection.settings?.items_quantities || {}

        // 1. Resolver los platos incluidos
        const bundleItems = collection.collection_items
            .filter((it: any) => it.item_type === 'product' && it.product_id)
            .map((it: any) => {
                const prod = products.find((p: any) => String(p.id) === String(it.product_id))
                if (!prod) return null
                const itemQty = Number(quantitiesMap[String(it.product_id)] || 1)
                return {
                    product: prod,
                    quantity: itemQty,
                    variant: null,
                    foodModifiers: [],
                    foodNotes: ''
                }
            })
            .filter(Boolean)

        if (bundleItems.length === 0) return

        // 2. Evaluamos si algún plato del combo tiene modificadores asignados
        const hasCustomizableDishes = bundleItems.some(
            (it: any) => it.product.product_modifier_groups && it.product.product_modifier_groups.length > 0
        )

        if (hasCustomizableDishes) {
            // 🛡️ CASO CON EXTRAS: Abrimos el asistente "Arma tu Combo"
            setComboToCustomize(collection)
            setIsComboCustomizerOpen(true)
            return
        }

        // 🛡️ CASO SIMPLE (Sin extras): 1-Click directo a la bolsa con animación
        const nominalSum = bundleItems.reduce((acc: number, item: any) => acc + (Number(item.product.usd_cash_price || 0) * item.quantity), 0)
        const customPrice = collection.settings?.combo_price_usd ? Number(collection.settings.combo_price_usd) : null
        const finalComboPrice = customPrice && customPrice > 0 ? customPrice : nominalSum

        useCart.getState().addBundle(
            {
                collectionId: collection.id,
                name: collection.name,
                comboPriceUSD: finalComboPrice
            },
            bundleItems
        )

        const targetEl = e?.currentTarget as HTMLElement | null
        const rect = targetEl ? targetEl.getBoundingClientRect() : null

        document.dispatchEvent(new CustomEvent('flyToCart', {
            detail: {
                startRect: rect,
                src: collection.image_url || bundleItems[0]?.product?.image_url || null
            }
        }))
        document.dispatchEvent(new CustomEvent('cartImpact'))
    }, [products])

    // 🚀 MOTOR SCROLL-SPY DE ALTA FIDELIDAD (Algoritmo de Ocupación Visual Dominante)
    useEffect(() => {
        if (isFilteringActive) return

        let ticking = false

        const updateActiveCategoryOnScroll = () => {
            if (isManualScrolling.current) {
                ticking = false
                return
            }

            const scrollY = window.scrollY
            const isDesktop = window.innerWidth >= 768

            // 1. Caso Tope: Primeros 50px de scroll
            if (scrollY < 50) {
                const initialCategory = isDesktop ? (categories[0] || 'Todos') : 'Todos'
                setActiveCategory(prev => prev === initialCategory ? prev : initialCategory)
                ticking = false
                return
            }

            // 2. Caso Suelo: Fin del documento
            const isAtBottom = window.innerHeight + scrollY >= document.documentElement.scrollHeight - 70
            if (isAtBottom && categories.length > 0) {
                const lastCat = categories[categories.length - 1]
                setActiveCategory(prev => prev === lastCat ? prev : lastCat)
                ticking = false
                return
            }

            // 3. Ventana Focal de Lectura (El área que el cerebro humano está procesando en pantalla)
            // Del límite del header (100px) hasta el 60% del alto del viewport
            const focalTop = isDesktop ? 100 : 90
            const focalBottom = window.innerHeight * 0.60

            const sections = document.querySelectorAll('section[data-category-name]')
            const visibleSections = Array.from(sections).filter(
                (el) => (el as HTMLElement).offsetParent !== null
            ) as HTMLElement[]

            let dominantCategory: string | null = null
            let maxOverlap = 0

            for (let i = 0; i < visibleSections.length; i++) {
                const section = visibleSections[i]
                const rect = section.getBoundingClientRect()

                // Calculamos cuántos píxeles verticales de esta categoría intersectan la ventana focal
                const overlapStart = Math.max(rect.top, focalTop)
                const overlapEnd = Math.min(rect.bottom, focalBottom)
                const overlapHeight = Math.max(0, overlapEnd - overlapStart)

                if (overlapHeight > maxOverlap) {
                    maxOverlap = overlapHeight
                    dominantCategory = section.getAttribute('data-category-name')
                }
            }

            // Fallback reactivo si hay espacios en blanco
            if (!dominantCategory && visibleSections.length > 0) {
                let minDistance = Infinity
                visibleSections.forEach(s => {
                    const rect = s.getBoundingClientRect()
                    const dist = Math.abs(rect.top - focalTop)
                    if (dist < minDistance) {
                        minDistance = dist
                        dominantCategory = s.getAttribute('data-category-name')
                    }
                })
            }

            if (dominantCategory) {
                // 🚀 TYPE FIX: Asignamos a constante inmutable para que TypeScript 
                // garantice el tipo 'string' estricto sin ensanchar a 'null'.
                const nextCategory = dominantCategory
                setActiveCategory((prev) => (prev === nextCategory ? prev : nextCategory))
            }

            ticking = false
        }

        const onScroll = () => {
            if (!ticking) {
                window.requestAnimationFrame(updateActiveCategoryOnScroll)
                ticking = true
            }
        }

        updateActiveCategoryOnScroll()

        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll, { passive: true })

        return () => {
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
        }
    }, [categories, isFilteringActive])

    // 🚀 REFERENCIA AL INDICADOR GPU MÓVIL (0% CPU en gama baja)
    const mobileIndicatorRef = useRef<HTMLSpanElement>(null)

    useEffect(() => {
        if (isFilteringActive || !activeCategory) return

        const targetId = activeCategory === 'Todos'
            ? 'rail-cat-todos'
            : `rail-cat-${activeCategory.toLowerCase().replace(/\s+/g, '-')}`

        const container = document.getElementById('mobile-categories-rail')
        const targetBtn = document.getElementById(targetId)

        if (container && targetBtn) {
            // 🚀 UI FIX: Pastilla reducida proporcionalmente al nuevo carril compacto
            const pillWidth = 20
            const targetLeft = targetBtn.offsetLeft + (targetBtn.offsetWidth - pillWidth) / 2

            if (mobileIndicatorRef.current) {
                mobileIndicatorRef.current.style.transform = `translate3d(${targetLeft}px, 0, 0)`
                mobileIndicatorRef.current.style.width = `${pillWidth}px`
                mobileIndicatorRef.current.style.opacity = '1'
            }

            const targetScrollLeft = targetBtn.offsetLeft - (container.clientWidth / 2) + (targetBtn.offsetWidth / 2)
            container.scrollTo({
                left: Math.max(0, targetScrollLeft),
                behavior: 'smooth'
            })
        }
    }, [activeCategory, isFilteringActive])

    const handleScrollToSection = (category: string) => {
        setActiveCategory(category)
        isManualScrolling.current = true
        if (category === 'Todos') {
            window.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
            // 🚀 FIX: Buscamos entre todas las secciones coincidentes aquella que esté VISIBLE en pantalla
            const candidates = document.querySelectorAll(`section[data-category-name="${category}"]`)
            const element = (Array.from(candidates).find(el => (el as HTMLElement).offsetParent !== null) || candidates[0]) as HTMLElement

            if (element) {
                const isDesktop = window.innerWidth >= 768
                const yOffset = isDesktop ? -90 : -165
                const y = element.getBoundingClientRect().top + window.scrollY + yOffset
                window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
            }
        }
        setTimeout(() => {
            isManualScrolling.current = false
        }, 800)
    }

    return (
        <div
            className="min-h-screen pb-36 font-sans antialiased selection:bg-[var(--store-primary)] selection:text-[var(--store-primary-text)]"
            style={{
                ...activeThemeVariables,
                backgroundColor: 'var(--store-bg)',
                color: 'var(--store-text-main)',
                fontFamily: 'var(--font-body, var(--font-inter), sans-serif)'
            }}
        >
            <style dangerouslySetInnerHTML={{
                __html: `
                @media (max-width: 768px) {
                    #floating-checkout-trigger { display: none !important; }
                }
            `}} />

            {/* ========================================================================= */}
            {/* VISTA MÓVIL NATIVA CON PARALLAX Y DOCKING MAGNÉTICO                       */}
            {/* ========================================================================= */}
           <div className="block md:hidden pb-8">
                {/* 1. IDENTIDAD DE CABECERA (Se desplaza con velocidad natural) */}
                <header className="px-5 pt-5 pb-2 bg-[var(--store-bg)]">
                    <div className="flex justify-between items-center gap-3">
                        <div className="flex flex-col min-w-0 pr-2">
                            <span className="text-[10px] sm:text-[11px] text-[var(--store-surface-text)] font-semibold truncate mb-0.5">
                                {activeTheme.layout?.greeting_text || "Bienvenido a"}
                            </span>

                            <div className="flex items-center gap-2.5">
                                {store?.logo_url && (
                                    activeTheme.layout?.logo_type === 'png_transparent' ? (
                                        // 🚀 UI FIX: Aumentada la altura máxima y el ancho para logos horizontales transparentes
                                        <div className="h-12 w-auto max-w-[180px] relative shrink-0 flex items-center">
                                            <Image
                                                src={getOptimizedUrl(store.logo_url)}
                                                alt={store.name}
                                                width={180}
                                                height={48}
                                                className="object-contain max-h-12 w-auto"
                                                priority
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-10 h-10 aspect-square rounded-full overflow-hidden border border-[var(--store-border)]/60 bg-[var(--store-surface)] shrink-0 shadow-2xs flex items-center justify-center p-0.5">
                                            <Image
                                                src={getOptimizedUrl(store.logo_url)}
                                                alt={store.name}
                                                width={40}
                                                height={40}
                                                className="object-contain rounded-full"
                                            />
                                        </div>
                                    )
                                )}

                                {activeTheme.layout?.logo_type !== 'png_transparent' && (
                                    <span className="font-black text-lg sm:text-xl text-[var(--store-text-main)] tracking-tight leading-none truncate">
                                        {store.name}
                                    </span>
                                )}
                            </div>

                            <span className="text-[10px] text-[var(--store-surface-text)] mt-1 font-medium truncate opacity-85">
                                {activeTheme.layout?.slogan_text || store.description || "Delicioso. Todos los días."}
                            </span>
                        </div>

                        <div className="flex flex-col items-end justify-center border-l border-[var(--store-border)]/50 pl-3.5 h-8 shrink-0">
                            <span className="text-[8px] font-bold text-[var(--store-surface-text)] tracking-widest uppercase font-mono">TASA BCV</span>
                            <span className="text-xs sm:text-sm font-black text-[var(--store-text-main)] font-mono tabular-nums leading-none mt-0.5">
                                Bs. {activeRate.toFixed(2)}
                            </span>
                        </div>
                    </div>
                </header>

                {/* 2. BUSCADOR Y FILTROS FIJOS EN EL TOPE (Sticky Nivel 1: top-0 z-30) */}
                <div className="sticky top-0 z-30 w-full bg-[var(--store-bg)]/98 backdrop-blur-sm border-b border-[var(--store-border)]/30 px-5 py-2.5 transition-colors transform-gpu"
                >
                    <div className="flex items-center gap-2.5 max-w-lg mx-auto">
                        <div
                            className="flex-1 bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] flex items-center px-4 py-2.5 focus-within:border-[var(--store-primary)] transition-colors h-11"
                            style={{ borderRadius: 'var(--radius-search, 999px)' }}
                        >
                            <Search size={15} className="text-[var(--store-surface-text)] mr-2 shrink-0" />
                            <input
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar plato o ingrediente..."
                                className="bg-transparent w-full text-xs font-semibold outline-none text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/60"
                            />
                            {searchQuery && (
                                <button type="button" onClick={() => setSearchQuery('')} className="p-0.5 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)]">
                                    <X size={13} />
                                </button>
                            )}
                        </div>

                        {/* Botón de Filtros con Reseteo Integrado */}
                        <button
                            type="button"
                            onClick={() => {
                                if (activeFiltersCount > 0) {
                                    handleResetAllFilters()
                                } else {
                                    setIsFilterModalOpen(true)
                                }
                            }}
                            className={`w-11 h-11 flex items-center justify-center active:scale-95 shrink-0 transition-all ${activeFiltersCount > 0
                                ? 'btext-[var(--store-text-main)] hover:text-[var(--store-text-main)]/80'
                                : 'text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/80'
                                }`}
                            style={{ borderRadius: 'var(--radius-btn, 12px)' }}
                            title={activeFiltersCount > 0 ? "Limpiar filtros" : "Filtrar menú"}
                        >
                            {activeFiltersCount > 0 ? (
                                <RotateCcw size={21} strokeWidth={2.5} />
                            ) : (
                                <SlidersHorizontal size={21} strokeWidth={2.2} />
                            )}
                        </button>
                    </div>
                </div>

                {/* 3. HERO BANNER CON PARALLAX (Pasa físicamente por debajo del buscador) */}
                {resolvedMobileHeroUrl && (
                    <motion.div
                        style={{ y: heroY, scale: heroScale, opacity: heroOpacity }}
                        className="px-5 py-3 relative z-10 will-change-transform transform-gpu"
                    >

                        <div
                            className="relative w-full aspect-[3/2] overflow-hidden bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)]"
                            style={{ borderRadius: 'var(--radius-card, 24px)' }}
                        >
                            <Image
                                src={getOptimizedUrl(resolvedMobileHeroUrl)}
                                alt="Portada gastronómica"
                                fill
                                priority
                                className="object-cover"
                            />
                            <button
                                type="button"
                                onClick={() => categories[0] && handleScrollToSection(categories[0])}
                                className="absolute bottom-4 left-4 px-4 py-2 border-2 border-[var(--store-primary)] text-[var(--store-primary)] font-black text-xs bg-[var(--store-surface)]/90 backdrop-blur-md active:scale-95 shadow-[var(--shadow-ui)] flex items-center gap-1.5 uppercase tracking-wide transition-transform"
                                style={{ borderRadius: 'var(--radius-btn, 999px)' }}
                            >
                                {activeTheme.layout?.hero_button_text || "Ordenar Ahora"} <ArrowRight size={13} strokeWidth={3} />
                            </button>
                        </div>
                    </motion.div>
                )}

                {/* 4. CARRIL DE CATEGORÍAS (Sticky Nivel 2: Se fusiona en top-[59px] con el buscador) */}
                {!isFilteringActive && (
                    <div className="sticky top-[59px] z-20 w-full bg-[var(--store-bg)]/98 backdrop-blur-sm border-b border-[var(--store-border)]/30 transition-colors transform-gpu">

                        <nav
                            aria-label="Selector de categorías"
                            className="w-full py-2 overflow-hidden"
                        >
                            {/* 🚀 CARRIL MÓVIL COMPACTO Y DE ALTO RENDIMIENTO (Escala 48px) */}
                            <div
                                id="mobile-categories-rail"
                                className="relative flex items-start gap-3 sm:gap-4 overflow-x-auto no-scrollbar pl-4 pr-4 pt-1 pb-3 snap-x snap-mandatory scroll-pl-4"
                            >
                                <button
                                    type="button"
                                    id="rail-cat-todos"
                                    onClick={() => handleScrollToSection('Todos')}
                                    className="flex flex-col items-center gap-1 shrink-0 snap-start outline-none group active:scale-95 transition-transform select-none"
                                >
                                    <div
                                        className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 bg-[var(--store-surface)] shadow-2xs ${activeCategory === 'Todos'
                                            ? 'border-2 border-[var(--store-primary)] ring-2 ring-[var(--store-primary)]/15 scale-105'
                                            : 'border-[length:var(--border-width-ui)] border-[var(--store-border)] group-hover:border-[var(--store-text-main)]/30'
                                            }`}
                                    >
                                        <Utensils
                                            size={16}
                                            strokeWidth={2}
                                            className={activeCategory === 'Todos' ? 'text-[var(--store-primary)]' : 'text-[var(--store-surface-text)]'}
                                        />
                                    </div>
                                    <div className="flex flex-col items-center">
                                        <span className={`text-[10px] tracking-tight leading-tight transition-colors duration-200 ${activeCategory === 'Todos'
                                            ? 'text-[var(--store-primary)] font-black'
                                            : 'text-[var(--store-surface-text)] font-semibold'
                                            }`}>
                                            Todos
                                        </span>
                                    </div>
                                </button>

                                {categories.map(cat => {
                                    const isActive = activeCategory === cat
                                    const imgUrl = categoryImages[cat]

                                    return (
                                        <button
                                            key={cat}
                                            type="button"
                                            id={`rail-cat-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                                            onClick={() => handleScrollToSection(cat)}
                                            className="flex flex-col items-center gap-1 shrink-0 snap-start outline-none group active:scale-95 transition-transform select-none"
                                        >
                                            <div
                                                className={`w-12 h-12 rounded-full flex items-center justify-center overflow-hidden transition-all duration-200 relative bg-[var(--store-surface)] shadow-2xs ${isActive
                                                    ? 'border-2 border-[var(--store-primary)] ring-2 ring-[var(--store-primary)]/15 scale-105'
                                                    : 'border-[length:var(--border-width-ui)] border-[var(--store-border)] group-hover:border-[var(--store-text-main)]/30'
                                                    }`}
                                            >
                                                {imgUrl ? (
                                                    <Image
                                                        src={getOptimizedUrl(imgUrl)}
                                                        alt={cat}
                                                        fill
                                                        sizes="48px"
                                                        className="object-cover p-1 rounded-full"
                                                    />
                                                ) : (
                                                    <span className="text-[9px] font-black uppercase text-[var(--store-surface-text)] opacity-40 tracking-wider">
                                                        {cat.substring(0, 3)}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-col items-center max-w-[58px]">
                                                <span className={`text-[10px] tracking-tight truncate w-full text-center leading-tight transition-colors duration-200 ${isActive
                                                    ? 'text-[var(--store-primary)] font-black'
                                                    : 'text-[var(--store-surface-text)] font-semibold'
                                                    }`}>
                                                    {cat}
                                                </span>
                                            </div>
                                        </button>
                                    )
                                })}

                                {/* 🚀 PASTILLA MAGNÉTICA GPU COMPACTA */}
                                <span
                                    ref={mobileIndicatorRef}
                                    className="absolute bottom-0.5 h-0.5 bg-[var(--store-primary)] rounded-full transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] will-change-transform pointer-events-none opacity-0"
                                    style={{ left: 0 }}
                                />
                            </div>
                        </nav>
                    </div>
                )}

                {/* 🚀 ANCLA PERMANENTE PARA DESPLAZAMIENTO SUAVE */}
                <div id="restaurant-menu-anchor" className="w-full h-px scroll-mt-28" />

                {/* 4. CUERPO DEL MENÚ */}
                {bottomTab === 'favorites' ? (
                    <div className="px-5 py-6">
                        <h2 className="text-xl font-black text-[var(--store-text-main)] mb-1">Tus Favoritos</h2>
                        <p className="text-xs text-[var(--store-surface-text)] mb-6">Platos guardados para pedir rápidamente.</p>

                        {favoriteProducts.length === 0 ? (
                            <div className="text-center py-20 bg-[var(--store-surface)] rounded-3xl border border-[var(--store-border)]/50 p-6 space-y-3">
                                <Heart size={30} className="mx-auto text-[var(--store-surface-text)] opacity-40" />
                                <p className="text-sm font-bold text-[var(--store-text-main)]">Sin platos favoritos guardados</p>
                                <p className="text-xs text-[var(--store-surface-text)]">Toca el corazón en cualquier plato del menú para guardarlo aquí.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                {favoriteProducts.map((dish, idx) => (
                                    <FoodDishCard key={dish.id} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={true} isOutOfStock={Number(dish.stock ?? 0) <= 0} />
                                ))}
                            </div>
                        )}
                    </div>
                ) : isFilteringActive ? (
                    <div className="px-5 py-6 space-y-4">

                        {/* 🚀 BANNER HERO POLIMÓRFICO (COMBO VS COLECCIÓN) EN MÓVIL */}
                        {selectedCollectionData && (() => {
                            const isCombo = selectedCollectionData.settings?.entity_type === 'combo' || Boolean(selectedCollectionData.settings?.combo_price_usd)
                            const quantitiesMap = selectedCollectionData.settings?.items_quantities || {}
                            const nominalSum = (selectedCollectionData.collection_items || []).reduce((acc: number, it: any) => {
                                if (it.item_type === 'product' && it.product_id) {
                                    const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                    const qty = Number(quantitiesMap[String(it.product_id)] || 1)
                                    return acc + (Number(p?.usd_cash_price || 0) * qty)
                                }
                                return acc
                            }, 0)
                            const customPrice = selectedCollectionData.settings?.combo_price_usd ? Number(selectedCollectionData.settings.combo_price_usd) : null
                            const finalPrice = isCombo && customPrice && customPrice > 0 ? customPrice : nominalSum
                            const savings = isCombo && nominalSum > finalPrice ? nominalSum - finalPrice : 0
                            const itemCount = selectedCollectionData.collection_items?.length || 0

                            return (
                                <div id="restaurant-combo-view-anchor" className="p-5 rounded-[var(--radius-card)] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] text-left space-y-4">

                                    {/* Header: Título, Descripción y Botón de Cierre Integrado */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="space-y-1">
                                            <h2 className="text-lg font-black text-[var(--store-text-main)] tracking-tight leading-tight">
                                                {selectedCollectionData.name}
                                            </h2>
                                            {selectedCollectionData.description && (
                                                <p className="text-xs text-[var(--store-surface-text)] leading-relaxed line-clamp-2">
                                                    {selectedCollectionData.description}
                                                </p>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setActiveCollectionSlug(null)}
                                            className="p-1.5 rounded-full text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:bg-[var(--store-border)]/30 transition-colors shrink-0"
                                            aria-label="Ver todo el menú"
                                        >
                                            <X size={16} strokeWidth={2.5} />
                                        </button>
                                    </div>

                                    {/* Pie de Tarjeta: Combo (Compra 1 Clic) o Colección (Contador Curado) */}
                                    <div className="pt-3 border-t border-[var(--store-border)]/40 flex items-center justify-between gap-4">
                                        {isCombo ? (
                                            <>
                                                <div className="flex flex-col">
                                                    <div className="flex items-baseline gap-2">
                                                        <span className="text-lg font-black font-mono text-[var(--store-text-main)] tracking-tight">
                                                            ${finalPrice.toFixed(2)}
                                                        </span>
                                                        {savings > 0 && (
                                                            <span className="text-xs font-mono line-through text-[var(--store-surface-text)] opacity-75">
                                                                ${nominalSum.toFixed(2)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-[10px] font-mono text-[var(--store-surface-text)] font-medium">
                                                        Bs. {(finalPrice * activeRate).toLocaleString('es-VE', { maximumFractionDigits: 2 })}
                                                    </span>
                                                </div>

                                                {(() => {
                                                    const outOfStock = isComboOutOfStock(selectedCollectionData)

                                                    return (
                                                        <button
                                                            type="button"
                                                            disabled={outOfStock}
                                                            onClick={(e) => !outOfStock && handleAddComboToCart(selectedCollectionData, e)}
                                                            className={`px-5 py-2.5 rounded-[var(--radius-btn,999px)] font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition-all duration-200 shrink-0 ${outOfStock
                                                                    ? 'bg-[var(--store-primary)]/40 text-[var(--store-primary-text)] cursor-not-allowed opacity-80'
                                                                    : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] shadow-md hover:opacity-95 active:scale-95'
                                                                }`}
                                                        >
                                                            <ShoppingBag size={14} strokeWidth={2.5} />
                                                            <span>{outOfStock ? 'Agotado' : 'Pedir Combo'}</span>
                                                        </button>
                                                    )
                                                })()}
                                            </>
                                        ) : (
                                            <div className="flex items-center justify-between w-full text-xs font-mono text-[var(--store-surface-text)] py-1">
                                                <span className="font-medium">{itemCount} platos disponibles</span>
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--store-primary)]/10 text-[var(--store-primary)] uppercase tracking-wider">
                                                    Colección
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        })()}

                        <div className="flex items-center justify-between border-b border-[var(--store-border)]/40 pb-2">
                            <h2 className="text-base font-black text-[var(--store-text-main)]">
                                {selectedCollectionData
                                    ? 'Platos incluidos en este combo'
                                    : searchQuery
                                        ? `Resultados para "${searchQuery}"`
                                        : 'Platos Filtrados'}
                            </h2>
                            <span className="text-xs font-mono text-[var(--store-surface-text)]">
                                {filteredProductsList.length} encontrados
                            </span>
                        </div>

                        {filteredProductsList.length === 0 ? (
                            <div className="text-center py-16 bg-[var(--store-surface)] rounded-3xl border border-[var(--store-border)]/50 p-8 space-y-4 shadow-xs">
                                <div className="w-12 h-12 rounded-full bg-[var(--store-bg)] flex items-center justify-center mx-auto text-[var(--store-surface-text)]">
                                    <SlidersHorizontal size={20} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-[var(--store-text-main)]">No encontramos platos con estos filtros</h3>
                                    <p className="text-xs text-[var(--store-surface-text)] mt-1 max-w-xs mx-auto leading-relaxed">
                                        Prueba cambiando el rango de precio, el tiempo de cocina o limpia los filtros activos.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleResetAllFilters}
                                    className="px-5 py-2.5 rounded-full bg-[var(--store-primary)] text-[var(--store-primary-text)] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                                >
                                    <RotateCcw size={13} />
                                    <span>Restablecer Filtros</span>
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                {filteredProductsList.map((dish, idx) => (
                                    <FoodDishCard key={dish.id} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(dish.id))} isOutOfStock={Number(dish.stock ?? 0) <= 0} />
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Lo Más Pedido */}
                        {featuredProducts.length > 0 && (
                            <div className="py-3">
                                <div className="px-5 flex justify-between items-end mb-3.5">
                                    <h2 className="text-lg font-black text-[var(--store-text-main)] tracking-tight">Más Populares</h2>
                                    <button
                                        type="button"
                                        onClick={() => categories[0] && handleScrollToSection(categories[0])}
                                        className="text-[11px] font-bold text-[var(--store-primary)] flex items-center gap-1 active:scale-95"
                                    >
                                        Ver Todo <ArrowRight size={12} strokeWidth={3} />
                                    </button>
                                </div>
                                <div className="flex gap-3 overflow-x-auto no-scrollbar ml-4 px-5 pb-5 snap-x snap-mandatory items-stretch">
                                    {featuredProducts.map((p, idx) => (
                                        <div key={`feat-${p.id}`} className="w-[45vw] shrink-0 snap-start flex">
                                            <FoodDishCard product={p} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(p.id))} />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 1.7 PROMOCIONES GASTRONÓMICAS EN MÓVIL (CARRUSEL HORIZONTAL FLUIDO) */}
                        {promotions.filter(p => p.is_active).length > 0 && (
                            <div className="py-0">
                                {promotions.filter(p => p.is_active).length === 1 ? (
                                    // 🚀 CASO 1 PROMO: Ocupa el ancho completo con márgenes nativos
                                    <div className="px-5">
                                        {promotions.filter(p => p.is_active).map((promo: any) => {
                                            const textColor = promo.text_color || '#ffffff';
                                            const bgColor = promo.bg_color || 'var(--store-primary)';

                                            return (
                                                <div
                                                    key={promo.id}
                                                    style={{ backgroundColor: bgColor }}
                                                    className="w-full rounded-[var(--radius-card,24px)] p-5 shadow-[var(--shadow-ui)] border border-black/5 flex items-center justify-between gap-4 overflow-hidden relative"
                                                >
                                                    <div className="flex-1 min-w-0 z-10 space-y-1.5 text-left">
                                                        {promo.tagline && (
                                                            <span
                                                                className="text-[9px] font-mono font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full inline-block"
                                                                style={{
                                                                    backgroundColor: 'rgba(255,255,255,0.25)',
                                                                    color: textColor
                                                                }}
                                                            >
                                                                {promo.tagline}
                                                            </span>
                                                        )}
                                                        <h3
                                                            className="text-base sm:text-lg font-black leading-tight tracking-tight line-clamp-2"
                                                            style={{ color: textColor }}
                                                        >
                                                            {promo.title}
                                                        </h3>
                                                        {promo.discount_percentage > 0 && (
                                                            <p
                                                                className="text-xs font-bold font-mono opacity-90"
                                                                style={{ color: textColor }}
                                                            >
                                                                {promo.discount_percentage}% de descuento aplicado
                                                            </p>
                                                        )}
                                                    </div>

                                                    {promo.image_url && (
                                                        <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 relative">
                                                            <Image
                                                                src={getOptimizedUrl(promo.image_url)}
                                                                alt={promo.title}
                                                                fill
                                                                sizes="96px"
                                                                className="object-contain drop-shadow-md"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    // 🚀 CASO MÚLTIPLES PROMOS: Carrusel Horizontal con Peek & Snap Magnético
                                    <div className="flex gap-3.5 overflow-x-auto no-scrollbar pl-5 pr-5 pb-3 pt-1 snap-x snap-mandatory scroll-pl-5 items-stretch">
                                        {promotions.filter(p => p.is_active).map((promo: any) => {
                                            const textColor = promo.text_color || '#ffffff';
                                            const bgColor = promo.bg_color || 'var(--store-primary)';

                                            return (
                                                <div
                                                    key={promo.id}
                                                    style={{ backgroundColor: bgColor }}
                                                    className="w-[84vw] max-w-[360px] shrink-0 snap-start rounded-[var(--radius-card,24px)] p-5 shadow-[var(--shadow-ui)] border border-black/5 flex items-center justify-between gap-4 overflow-hidden relative select-none active:scale-[0.99] transition-transform"
                                                >
                                                    <div className="flex-1 min-w-0 z-10 space-y-1.5 text-left">
                                                        {promo.tagline && (
                                                            <span
                                                                className="text-[9px] font-mono font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full inline-block"
                                                                style={{
                                                                    backgroundColor: 'rgba(255,255,255,0.25)',
                                                                    color: textColor
                                                                }}
                                                            >
                                                                {promo.tagline}
                                                            </span>
                                                        )}
                                                        <h3
                                                            className="text-base sm:text-lg font-black leading-tight tracking-tight line-clamp-2"
                                                            style={{ color: textColor }}
                                                        >
                                                            {promo.title}
                                                        </h3>
                                                        {promo.discount_percentage > 0 && (
                                                            <p
                                                                className="text-xs font-bold font-mono opacity-90"
                                                                style={{ color: textColor }}
                                                            >
                                                                {promo.discount_percentage}% de descuento
                                                            </p>
                                                        )}
                                                    </div>

                                                    {promo.image_url && (
                                                        <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 relative">
                                                            <Image
                                                                src={getOptimizedUrl(promo.image_url)}
                                                                alt={promo.title}
                                                                fill
                                                                sizes="96px"
                                                                className="object-contain drop-shadow-md"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 🍔 SECCIÓN: COMBOS & COLECCIONES GASTRONÓMICAS (MÓVIL) */}
                        {collections && collections.length > 0 && !isFilteringActive && (
                            <div className="px-5 pb-3">
                                <div className="mb-3 border-b border-[var(--store-border)]/40 pb-2 flex items-center justify-between">
                                    <h3 className="text-base font-black text-[var(--store-text-main)] tracking-tight">
                                        Combos & Colecciones
                                    </h3>
                                    <span className="text-[10px] font-mono text-[var(--store-surface-text)]">
                                        {collections.length} disponibles
                                    </span>
                                </div>

                                <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">
                                    {collections.map((col: any) => {
                                        const isCombo = col.settings?.entity_type === 'combo' || Boolean(col.settings?.combo_price_usd)
                                        const itemCount = col.collection_items?.length || 0

                                        const nominalTotalUSD = (col.collection_items || []).reduce((acc: number, it: any) => {
                                            if (it.item_type === 'product' && it.product_id) {
                                                const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                                return acc + Number(p?.usd_cash_price || 0)
                                            }
                                            return acc
                                        }, 0)

                                        const customPriceUSD = col.settings?.combo_price_usd ? Number(col.settings.combo_price_usd) : null
                                        const finalPriceUSD = isCombo && customPriceUSD && customPriceUSD > 0 ? customPriceUSD : nominalTotalUSD
                                        const formattedBs = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2 }).format(finalPriceUSD * activeRate)

                                        const dishThumbs = (col.collection_items || [])
                                            .filter((it: any) => it.item_type === 'product' && it.product_id)
                                            .slice(0, 3)
                                            .map((it: any) => {
                                                const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                                return p?.image_url || null
                                            })
                                            .filter(Boolean) as string[]

                                        return (
                                            <div
                                                key={col.id}
                                                onClick={() => {
                                                    setActiveCollectionSlug(col.slug)
                                                    setTimeout(() => {
                                                        const anchor = document.getElementById('restaurant-menu-anchor')
                                                        if (anchor) {
                                                            const yOffset = -120
                                                            const y = anchor.getBoundingClientRect().top + window.scrollY + yOffset
                                                            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
                                                        }
                                                    }, 50)
                                                }}
                                                className="w-[84vw] max-w-[340px] shrink-0 snap-start p-4.5 rounded-[var(--radius-card)] bg-neutral-950 border border-neutral-800 shadow-lg flex flex-col justify-between gap-3.5 active:scale-[0.98] transition-transform cursor-pointer relative overflow-hidden text-left"
                                            >
                                                {/* Portada con Gradiente Cinemático */}
                                                {col.image_url ? (
                                                    <div className="absolute inset-0 z-0">
                                                        <Image
                                                            src={getOptimizedUrl(col.image_url)}
                                                            alt={col.name}
                                                            fill
                                                            sizes="340px"
                                                            className="object-cover opacity-65"
                                                        />
                                                        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/25" />
                                                    </div>
                                                ) : (
                                                    <div className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black opacity-95" />
                                                )}

                                                {/* Capa Superior: Badge de Contraste con Bloqueo de Stock */}
                                                <div className="relative z-10 flex items-center justify-between gap-2">
                                                    {isCombo ? (
                                                        isComboOutOfStock(col) ? (
                                                            <span className="text-[9px] font-mono font-black uppercase tracking-wider bg-rose-500 text-white px-2.5 py-0.5 rounded shadow-xs flex items-center gap-1">
                                                                AGOTADO
                                                            </span>
                                                        ) : (
                                                            <span className="text-[9px] font-mono font-black uppercase tracking-wider bg-white text-neutral-950 px-2.5 py-0.5 rounded shadow-xs flex items-center gap-1">
                                                                <Package size={10} strokeWidth={2.5} />
                                                                <span>{col.settings?.badge_text || 'COMBO'}</span>
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/90 bg-white/10 backdrop-blur-md px-2 py-0.5 rounded border border-white/15 flex items-center gap-1">
                                                            <Layers size={10} strokeWidth={2.2} />
                                                            <span>{col.settings?.badge_text || 'COLECCIÓN'}</span>
                                                        </span>
                                                    )}

                                                    {dishThumbs.length > 0 && (
                                                        <div className="flex -space-x-2 overflow-hidden py-0.5">
                                                            {dishThumbs.map((src, i) => (
                                                                <div key={i} className="inline-block h-6 w-6 rounded-full ring-2 ring-black/80 overflow-hidden relative bg-neutral-800 shrink-0 shadow-sm">
                                                                    <Image src={getOptimizedUrl(src)} alt="" fill className="object-cover" />
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Título y Descripción */}
                                                <div className="relative z-10 space-y-1">
                                                    <h4 className="font-black text-base text-white leading-tight drop-shadow-xs line-clamp-1">
                                                        {col.name}
                                                    </h4>
                                                    {col.description && (
                                                        <p className="text-xs text-neutral-300 line-clamp-2 leading-relaxed">
                                                            {col.description}
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Pie: Precios (Combo) vs Contador de Platos (Colección) */}
                                                <div className="relative z-10 pt-2.5 border-t border-white/15 flex items-center justify-between">
                                                    {isCombo && finalPriceUSD > 0 ? (
                                                        <div className="flex flex-col text-left">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-base font-black font-mono text-white leading-none">
                                                                    ${finalPriceUSD.toFixed(2)}
                                                                </span>
                                                                {customPriceUSD && nominalTotalUSD > finalPriceUSD && (
                                                                    <span className="text-[10px] font-mono line-through text-white/50">
                                                                        ${nominalTotalUSD.toFixed(2)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <span className="text-[10px] font-mono text-neutral-300 mt-1 leading-none">
                                                                Bs. {formattedBs}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs font-mono text-neutral-300">
                                                            {itemCount} {itemCount === 1 ? 'plato' : 'platos'}
                                                        </span>
                                                    )}

                                                    <span className="text-xs font-bold text-white flex items-center gap-1">
                                                        {isCombo ? 'Ver Combo →' : 'Explorar →'}
                                                    </span>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        )}
                        {/* Menú por Categorías */}
                        <div className="px-5 space-y-9 pt-1">
                            {categories.map((catName) => {
                                const sectionId = `section-${catName.toLowerCase().replace(/\s+/g, '-')}`
                                const dishes = productsByCategory[catName] || []
                                if (dishes.length === 0) return null

                                return (
                                    <section key={catName} id={sectionId} data-category-name={catName} className="scroll-mt-44">
                                        <div className="mb-3 border-b border-[var(--store-border)]/40 pb-2">
                                            <h3 className="text-lg font-black text-[var(--store-text-main)] tracking-tight">{catName}</h3>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                            {dishes.map((dish, idx) => (
                                                <FoodDishCard key={dish.id} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(dish.id))} isOutOfStock={Number(dish.stock ?? 0) <= 0} />
                                            ))}
                                        </div>
                                    </section>
                                )
                            })}
                        </div>
                    </div>
                )}

                {/* 5. APP BOTTOM NAVIGATION */}
                <nav
                    aria-label="Navegación principal de la aplicación"
                    className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--store-surface)]/95 backdrop-blur-2xl border-t border-[var(--store-border)]/40 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 px-3 sm:px-5 shadow-[0_-8px_30px_rgba(0,0,0,0.04)] transition-colors"
                >
                    <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-1 sm:gap-2 max-w-lg mx-auto w-full">
                        <motion.button
                            whileTap={{ scale: 0.92 }}
                            type="button"
                            onClick={() => setBottomTab('home')}
                            className={`flex flex-col items-center justify-center py-1 transition-colors select-none w-full ${bottomTab === 'home'
                                ? 'text-[var(--store-text-main)] font-bold'
                                : 'text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] font-medium'
                                }`}
                        >
                            <div
                                className="px-3 py-1 rounded-full transition-colors flex items-center justify-center"
                                style={{
                                    backgroundColor: bottomTab === 'home'
                                        ? 'color-mix(in srgb, var(--store-text-main) 8%, transparent)'
                                        : 'transparent'
                                }}
                            >
                                <Home size={19} strokeWidth={bottomTab === 'home' ? 2.5 : 2} className="shrink-0" />
                            </div>
                            <span className="text-[10px] tracking-tight mt-0.5 leading-none">Inicio</span>
                        </motion.button>

                        <motion.button
                            whileTap={{ scale: 0.92 }}
                            type="button"
                            onClick={handleProfileClick}
                            className="flex flex-col items-center justify-center py-1 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors select-none font-medium w-full"
                        >
                            <div className="px-3 py-1 rounded-full flex items-center justify-center">
                                <User size={19} strokeWidth={2} className="shrink-0" />
                            </div>
                            <span className="text-[10px] tracking-tight mt-0.5 leading-none">Perfil</span>
                        </motion.button>

                        <motion.button
                            whileTap={{ scale: 0.92 }}
                            type="button"
                            onClick={() => setBottomTab('favorites')}
                            className={`flex flex-col items-center justify-center py-1 transition-colors select-none w-full ${bottomTab === 'favorites'
                                ? 'text-rose-500 font-bold'
                                : 'text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] font-medium'
                                }`}
                        >
                            <div
                                className="px-3 py-1 rounded-full transition-colors flex items-center justify-center"
                                style={{
                                    backgroundColor: bottomTab === 'favorites'
                                        ? 'color-mix(in srgb, #f43f5e 10%, transparent)'
                                        : 'transparent'
                                }}
                            >
                                <Heart size={19} strokeWidth={bottomTab === 'favorites' ? 2.5 : 2} className={bottomTab === 'favorites' ? 'fill-current shrink-0' : 'shrink-0'} />
                            </div>
                            <span className="text-[10px] tracking-tight mt-0.5 leading-none">Favoritos</span>
                        </motion.button>

                        {/* 🚀 PERF FIX: Renderizado del botón aislado */}
                        <CartBottomNavigationButton activeRate={activeRate} cartControls={cartControls} />
                    </div>
                </nav>
            </div>

            {/* ==================================================================================== */}
            {/* 💻 EXPERIENCIA DESKTOP AWWWARDS (Editorial Split-View) - Oculto en Móvil             */}
            {/* ==================================================================================== */}
            <div className="hidden md:flex flex-col bg-[var(--store-bg)]">

                {/* 1. THE QUIET HEADER (Cabecera Minimalista) */}
                <header className="sticky top-0 z-40 bg-[var(--store-bg)]/80 backdrop-blur-2xl border-b border-[var(--store-border)]/40 transition-all shadow-[0_4px_30px_rgba(0,0,0,0.02)]">
                    <div className="max-w-[1400px] mx-auto px-8 h-20 flex items-center justify-between gap-10">

                        {/* Identidad Visual (Izquierda) */}
                        <div className="flex items-center gap-3.5 shrink-0 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
                            {store?.logo_url && (
                                activeTheme.layout?.logo_type === 'png_transparent' ? (
                                    // 🚀 UI FIX: Header Desktop liberado. Espacio masivo para logos horizontales.
                                    <div className="h-16 w-auto max-w-[220px] relative flex items-center">
                                        <Image src={getOptimizedUrl(store.logo_url)} alt={store.name} width={220} height={64} className="object-contain max-h-16 w-auto" priority />
                                    </div>
                                ) : (
                                    <div className="w-11 h-11 rounded-full bg-[var(--store-surface)] border border-[var(--store-border)]/60 overflow-hidden shadow-sm flex items-center justify-center p-0.5">
                                        <Image src={getOptimizedUrl(store.logo_url)} alt={store.name} width={44} height={44} className="object-contain rounded-full" />
                                    </div>
                                )
                            )}
                            {activeTheme.layout?.logo_type !== 'png_transparent' && (
                                <span className="font-black text-xl text-[var(--store-text-main)] tracking-tight truncate max-w-[200px]">
                                    {store.name}
                                </span>
                            )}
                        </div>

                        {/* Buscador Central Expansivo + Filtros */}
                        <div className="flex-1 max-w-2xl mx-auto flex items-center justify-center gap-3">
                            <div
                                className="relative w-full group transition-all duration-300 focus-within:max-w-[100%] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] focus-within:border-[var(--store-primary)] h-12"
                                style={{ borderRadius: 'var(--radius-search, 999px)' }}
                            >
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--store-surface-text)] group-focus-within:text-[var(--store-primary)] transition-colors" size={16} strokeWidth={2.5} />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Buscar plato, ingrediente o antojo..."
                                    className="w-full h-full bg-transparent pl-11 pr-11 text-sm font-semibold text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/70 outline-none transition-colors"
                                />
                                {searchQuery ? (
                                    <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors">
                                        <X size={15} strokeWidth={2.5} />
                                    </button>
                                ) : (
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-1 opacity-40 pointer-events-none">
                                        <span className="text-[10px] font-mono border border-[var(--store-border)] rounded px-1.5 py-0.5 font-bold">⌘</span>
                                        <span className="text-[10px] font-mono border border-[var(--store-border)] rounded px-1.5 py-0.5 font-bold">K</span>
                                    </div>
                                )}
                            </div>

                            {/* BOTÓN DE FILTROS DESKTOP */}
                            <button
                                type="button"
                                onClick={() => {
                                    if (activeFiltersCount > 0) handleResetAllFilters()
                                    else setIsFilterModalOpen(true)
                                }}
                                className={`w-12 h-12 shrink-0 flex items-center justify-center transition-all  active:scale-95 ${activeFiltersCount > 0
                                    ? 'text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/80'
                                    : ' text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/80'
                                    }`}
                                style={{ borderRadius: 'var(--radius-btn, 12px)' }}
                                title={activeFiltersCount > 0 ? "Limpiar filtros" : "Filtrar menú"}
                            >
                                {activeFiltersCount > 0 ? (
                                    <RotateCcw size={22} strokeWidth={2.5} />
                                ) : (
                                    <SlidersHorizontal size={22} strokeWidth={2.2} />
                                )}
                            </button>
                        </div>

                        {/* Controles Derecha (Tasa, Perfil) */}
                        <div className="flex items-center gap-6 shrink-0">
                            <button onClick={() => setIsRateModalOpen(true)} className="flex flex-col items-end group outline-none">
                                <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)] transition-colors">
                                    Tasa {isEur ? 'EUR' : 'BCV'}
                                </span>
                                <span className="text-sm font-mono font-black text-[var(--store-text-main)] tabular-nums leading-none mt-0.5">
                                    Bs. {activeRate.toFixed(2)}
                                </span>
                            </button>

                            <div className="w-px h-8 bg-[var(--store-border)]/50" />

                            <button onClick={() => document.dispatchEvent(new CustomEvent('openAuthModal'))} className="flex items-center gap-2text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/80 transition-opacity active:scale-95 group outline-none">
                                <div className="w-11 h-11 rounded-full flex items-center justify-center group-hover:border-[var(--store-primary)] transition-colors">
                                    <User size={22} strokeWidth={2.5} />
                                </div>
                            </button>
                        </div>
                    </div>
                </header>

                {/* 2. SPLIT-VIEW MASTER LAYOUT */}
                <div className="flex-1 w-full max-w-[1400px] mx-auto px-8 py-10 relative">
                    <div className="flex items-start gap-12 lg:gap-16">

                        {/* 2.1 ÍNDICE MAGNÉTICO GASTRONÓMICO (Sticky Left Sidebar) */}
                        {!searchQuery && !selectedCollectionData && (
                            <aside className="hidden lg:block w-[240px] shrink-0 sticky top-28 select-none">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between px-3">
                                        <h3 className="text-[11px] font-black uppercase tracking-wider text-[var(--store-text-main)]">
                                            Menú por Rubros
                                        </h3>
                                        <span className="text-[10px] font-mono text-[var(--store-surface-text)]">
                                            {categories.length}
                                        </span>
                                    </div>

                                    <nav className="space-y-1 relative">
                                        {categories.map((cat) => {
                                            const isActive = activeCategory === cat
                                            const count = (productsByCategory[cat] || []).length

                                            return (
                                                <button
                                                    key={cat}
                                                    type="button"
                                                    onClick={() => handleScrollToSection(cat)}
                                                    className="w-full flex items-center justify-between py-2.5 px-3 rounded-[var(--radius-btn,12px)] text-left outline-none cursor-pointer relative group select-none transition-colors"
                                                >
                                                    {/* 🚀 PERF FIX: Píldora Deslizante en GPU (Zero Jank) */}
                                                    {isActive && (
                                                        <motion.div
                                                            layoutId="activeDesktopCategoryPill"
                                                            className="absolute inset-0 bg-[var(--store-surface)] border border-[var(--store-primary)]/40 shadow-xs z-0"
                                                            style={{ borderRadius: 'var(--radius-btn, 12px)' }}
                                                            transition={{
                                                                type: "spring",
                                                                stiffness: 420,
                                                                damping: 32,
                                                                mass: 0.8
                                                            }}
                                                        />
                                                    )}

                                                    {/* Contenido (Encima de la píldora animada) */}
                                                    <div className="flex items-center gap-2.5 min-w-0 pr-2 relative z-10">
                                                        <div className="w-1.5 h-1.5 flex items-center justify-center shrink-0">
                                                            {isActive ? (
                                                                <motion.span
                                                                    layoutId="activeDesktopCategoryDot"
                                                                    className="w-1.5 h-1.5 rounded-full bg-[var(--store-primary)]"
                                                                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                                                                />
                                                            ) : (
                                                                <span className="w-1.5 h-1.5 rounded-full bg-transparent group-hover:bg-[var(--store-border)] transition-colors" />
                                                            )}
                                                        </div>

                                                        <span
                                                            className={`text-xs truncate transition-colors duration-200 ${isActive
                                                                ? 'font-black text-[var(--store-text-main)]'
                                                                : 'font-semibold text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)]'
                                                                }`}
                                                        >
                                                            {cat}
                                                        </span>
                                                    </div>

                                                    <span
                                                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded transition-all duration-200 shrink-0 relative z-10 ${isActive
                                                            ? 'bg-[var(--store-text-main)] text-[var(--store-bg)] font-bold shadow-2xs'
                                                            : 'text-[var(--store-surface-text)] opacity-75 group-hover:opacity-100 bg-[var(--store-bg)]/40'
                                                            }`}
                                                    >
                                                        {count}
                                                    </span>
                                                </button>
                                            )
                                        })}
                                    </nav>
                                </div>
                            </aside>
                        )}
                        {/* 2.2 CONTENT FEED (Bento Grid + Crave-Grid) */}
                        <main className="flex-1 min-w-0 space-y-16 pb-12">
                            <div id="restaurant-desktop-content-anchor" className="w-full h-px" />

                            {/* 🚀 BANNER HERO POLIMÓRFICO (COMBO VS COLECCIÓN) EN DESKTOP */}
                            {selectedCollectionData && (() => {
                                const isCombo = selectedCollectionData.settings?.entity_type === 'combo' || Boolean(selectedCollectionData.settings?.combo_price_usd)
                                const quantitiesMap = selectedCollectionData.settings?.items_quantities || {}
                                const nominalSum = (selectedCollectionData.collection_items || []).reduce((acc: number, it: any) => {
                                    if (it.item_type === 'product' && it.product_id) {
                                        const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                        const qty = Number(quantitiesMap[String(it.product_id)] || 1)
                                        return acc + (Number(p?.usd_cash_price || 0) * qty)
                                    }
                                    return acc
                                }, 0)
                                const customPrice = selectedCollectionData.settings?.combo_price_usd ? Number(selectedCollectionData.settings.combo_price_usd) : null
                                const finalPrice = isCombo && customPrice && customPrice > 0 ? customPrice : nominalSum
                                const savings = isCombo && nominalSum > finalPrice ? nominalSum - finalPrice : 0
                                const itemCount = selectedCollectionData.collection_items?.length || 0

                                return (
                                   <div id="restaurant-combo-view-anchor" className="p-6 md:p-8 rounded-[var(--radius-card)] bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] flex flex-col md:flex-row md:items-center justify-between gap-6 md:gap-8 text-left animate-in fade-in duration-200">
    
    {/* Izquierda: Metadata, Badge y Título */}
    <div className="space-y-3 max-w-xl">
        <div className="flex items-center gap-2.5">
            {isCombo ? (
                <span className="text-[10px] font-mono font-black uppercase tracking-wider bg-[var(--store-text-main)] text-[var(--store-primary-text)] px-3 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                    <Package size={12} strokeWidth={2.5} />
                    <span>{selectedCollectionData.settings?.badge_text || 'Combo Especial'}</span>
                </span>
            ) : (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--store-border)]/40 text-[var(--store-primary-text)] px-3 py-1 rounded-full flex items-center gap-1.5">
                    <Layers size={12} strokeWidth={2.2} />
                    <span>{selectedCollectionData.settings?.badge_text || 'Colección Temática'}</span>
                </span>
            )}
            <span className="text-xs font-mono text-[var(--store-surface-text)] font-medium">
                ({itemCount} {itemCount === 1 ? 'plato' : 'platos'})
            </span>
        </div>

        <div className="space-y-1">
            <h2 className="text-2xl md:text-3xl font-black text-[var(--store-text-main)] tracking-tight leading-tight">
                {selectedCollectionData.name}
            </h2>
            {selectedCollectionData.description && (
                <p className="text-xs md:text-sm text-[var(--store-surface-text)] leading-relaxed line-clamp-2">
                    {selectedCollectionData.description}
                </p>
            )}
        </div>
    </div>

    {/* Derecha: Precios, Acción de Compra y Botón de Cierre */}
    <div className="flex items-center justify-between md:justify-end gap-5 shrink-0 pt-4 md:pt-0 border-t md:border-t-0 border-[var(--store-border)]/40">
        {isCombo ? (
            <>
                <div className="text-right leading-none space-y-1">
                    <div className="flex items-center justify-end gap-2">
                        <span className="text-xl md:text-2xl font-black font-mono text-[var(--store-text-main)] tracking-tight">
                            ${finalPrice.toFixed(2)}
                        </span>
                        {savings > 0 && (
                            <span className="text-xs font-mono line-through text-[var(--store-surface-text)] opacity-75">
                                ${nominalSum.toFixed(2)}
                            </span>
                        )}
                    </div>
                    <span className="text-xs font-mono text-[var(--store-surface-text)] font-medium block">
                        Bs. {(finalPrice * activeRate).toLocaleString('es-VE', { maximumFractionDigits: 2 })}
                    </span>
                </div>

                {(() => {
                    const outOfStock = isComboOutOfStock(selectedCollectionData)

                    return (
                        <button
                            type="button"
                            disabled={outOfStock}
                            onClick={(e) => !outOfStock && handleAddComboToCart(selectedCollectionData, e)}
                            className={`px-6 py-3 rounded-[var(--radius-btn,999px)] text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                                outOfStock
                                    ? 'bg-[var(--store-primary)]/40 text-[var(--store-primary-text)] cursor-not-allowed opacity-80'
                                    : 'bg-[var(--store-primary)] text-[var(--store-primary-text)] hover:opacity-95 active:scale-95 shadow-md'
                            }`}
                        >
                            <ShoppingBag size={15} strokeWidth={2.5} />
                            <span>{outOfStock ? 'Agotado' : 'Pedir Combo'}</span>
                        </button>
                    )
                })()}
            </>
        ) : (
            <div className="hidden md:flex items-center gap-2 text-xs font-mono text-[var(--store-surface-text)] bg-[var(--store-border)]/20 px-3.5 py-2 rounded-xl">
                <span className="w-2 h-2 rounded-full bg-[var(--store-primary)] animate-pulse"></span>
                <span>Explorando selección de menú</span>
            </div>
        )}

        <button
            type="button"
            onClick={() => setActiveCollectionSlug(null)}
            className="p-2.5 rounded-full text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] hover:bg-[var(--store-border)]/30 transition-colors shrink-0"
            aria-label="Cerrar vista de colección"
            title="Cerrar vista"
        >
            <X size={20} strokeWidth={2.5} />
        </button>
    </div>
</div>
                                )
                            })()}
                            {/* 🍔 CARRUSEL FLUIDO DE COMBOS & COLECCIONES EN DESKTOP (CHASIS CINEMÁTICO IDÉNTICO A MÓVIL) */}
                            {collections && collections.length > 0 && !isFilteringActive && (
                                <section className="space-y-4 animate-in fade-in">
                                    <div className="border-b border-[var(--store-border)]/40 pb-3 flex items-end justify-between">
                                        <div>
                                            <h2 className="text-xl font-black tracking-tight text-[var(--store-text-main)]">
                                                Combos & Colecciones del Menú
                                            </h2>
                                            <p className="text-xs text-[var(--store-surface-text)] mt-0.5">
                                                Paquetes con precio especial y curadurías temáticas preparadas por la cocina
                                            </p>
                                        </div>

                                        {/* Botones de Navegación del Carrusel en Desktop */}
                                        <div className="hidden md:flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => scrollCollections('left')}
                                                disabled={!collectionsScrollStatus.left}
                                                className="w-8 h-8 rounded-full border border-[var(--store-border)]/80 bg-[var(--store-surface)] text-[var(--store-text-main)] flex items-center justify-center disabled:opacity-20 hover:border-[var(--store-primary)] transition-all active:scale-90 shadow-2xs cursor-pointer disabled:cursor-not-allowed"
                                                title="Anterior"
                                            >
                                                <ChevronLeft size={16} strokeWidth={2.5} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => scrollCollections('right')}
                                                disabled={!collectionsScrollStatus.right}
                                                className="w-8 h-8 rounded-full border border-[var(--store-border)]/80 bg-[var(--store-surface)] text-[var(--store-text-main)] flex items-center justify-center disabled:opacity-20 hover:border-[var(--store-primary)] transition-all active:scale-90 shadow-2xs cursor-pointer disabled:cursor-not-allowed"
                                                title="Siguiente"
                                            >
                                                <ChevronRight size={16} strokeWidth={2.5} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Carrusel Deslizable en una sola fila (Snap-X) */}
                                    <div
                                        ref={desktopCollectionsScrollRef}
                                        onScroll={checkCollectionsScrollStatus}
                                        className="flex gap-4 overflow-x-auto no-scrollbar pb-3 snap-x snap-mandatory scroll-smooth items-stretch"
                                    >
                                        {collections.map((col: any) => {
                                            const isCombo = col.settings?.entity_type === 'combo' || Boolean(col.settings?.combo_price_usd)
                                            const itemCount = col.collection_items?.length || 0
                                            const quantitiesMap = col.settings?.items_quantities || {}

                                            const nominalTotalUSD = (col.collection_items || []).reduce((acc: number, it: any) => {
                                                if (it.item_type === 'product' && it.product_id) {
                                                    const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                                    const qty = Number(quantitiesMap[String(it.product_id)] || 1)
                                                    return acc + (Number(p?.usd_cash_price || 0) * qty)
                                                }
                                                return acc
                                            }, 0)

                                            const customPriceUSD = col.settings?.combo_price_usd ? Number(col.settings.combo_price_usd) : null
                                            const finalPriceUSD = isCombo && customPriceUSD && customPriceUSD > 0 ? customPriceUSD : nominalTotalUSD
                                            const formattedBs = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2 }).format(finalPriceUSD * activeRate)

                                            const dishThumbs = (col.collection_items || [])
                                                .filter((it: any) => it.item_type === 'product' && it.product_id)
                                                .slice(0, 4)
                                                .map((it: any) => {
                                                    const p = products.find((prod: any) => String(prod.id) === String(it.product_id))
                                                    return p?.image_url || null
                                                })
                                                .filter(Boolean) as string[]

                                            return (
                                                <div
                                                    key={`desktop-col-${col.id}`}
                                                    onClick={() => {
                                                        setActiveCollectionSlug(col.slug)
                                                        setTimeout(() => {
                                                            const anchor = document.getElementById('restaurant-desktop-content-anchor')
                                                            if (anchor) {
                                                                const yOffset = -90
                                                                const y = anchor.getBoundingClientRect().top + window.scrollY + yOffset
                                                                window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
                                                            }
                                                        }, 40)
                                                    }}
                                                    className="w-[320px] md:w-[360px] shrink-0 snap-start p-5 rounded-[var(--radius-card)] bg-neutral-950 border border-neutral-800 shadow-lg flex flex-col justify-between gap-4 cursor-pointer relative overflow-hidden text-left group active:scale-[0.99] transition-all"
                                                >
                                                    {/* 🍔 FONDO CINEMÁTICO UNIFICADO: Con foto o con Gradiente Negro Carbón */}
                                                    {col.image_url ? (
                                                        <div className="absolute inset-0 z-0">
                                                            <Image
                                                                src={getOptimizedUrl(col.image_url)}
                                                                alt={col.name}
                                                                fill
                                                                sizes="380px"
                                                                className="object-cover opacity-60 group-hover:scale-105 transition-transform duration-700 ease-out"
                                                            />
                                                            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/25" />
                                                        </div>
                                                    ) : (
                                                        <div className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black opacity-95 group-hover:opacity-100 transition-opacity" />
                                                    )}

                                                    {/* Capa Superior: Badge de Contraste + Miniaturas */}
                                                    <div className="relative z-10 flex items-center justify-between gap-2">
                                                        {isCombo ? (
                                                            isComboOutOfStock(col) ? (
                                                                <span className="text-[9px] font-mono font-black uppercase tracking-wider bg-rose-500 text-white px-2.5 py-0.5 rounded shadow-xs flex items-center gap-1">
                                                                    AGOTADO
                                                                </span>
                                                            ) : (
                                                                <span className="text-[9px] font-mono font-black uppercase tracking-wider bg-white text-neutral-950 px-2.5 py-0.5 rounded shadow-xs flex items-center gap-1">
                                                                    <Package size={10} strokeWidth={2.5} />
                                                                    <span>{col.settings?.badge_text || 'COMBO'}</span>
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/90 bg-white/10 backdrop-blur-md px-2 py-0.5 rounded border border-white/15 flex items-center gap-1">
                                                                <Layers size={10} strokeWidth={2.2} />
                                                                <span>{col.settings?.badge_text || 'COLECCIÓN'}</span>
                                                            </span>
                                                        )}

                                                        {dishThumbs.length > 0 && (
                                                            <div className="flex -space-x-2 overflow-hidden py-0.5">
                                                                {dishThumbs.map((img, i) => (
                                                                    <div key={i} className="inline-block h-6 w-6 rounded-full ring-2 ring-black/80 overflow-hidden relative bg-neutral-800 shrink-0 shadow-sm">
                                                                        <Image src={getOptimizedUrl(img)} alt="" fill className="object-cover" />
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Título y Descripción con Tipografía Blanca de Alto Contraste */}
                                                    <div className="relative z-10 space-y-1">
                                                        <h4 className="font-black text-base md:text-lg text-white group-hover:text-amber-300 transition-colors line-clamp-1 leading-snug drop-shadow-xs">
                                                            {col.name}
                                                        </h4>
                                                        {col.description && (
                                                            <p className="text-xs text-neutral-300 line-clamp-2 leading-relaxed font-normal">
                                                                {col.description}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Pie: Precios en Blanco Puro y Llamado a la Acción */}
                                                    <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-between gap-3 mt-auto">
                                                        {isCombo && finalPriceUSD > 0 ? (
                                                            <div className="flex flex-col text-left">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="text-base font-black font-mono text-white leading-none">
                                                                        ${finalPriceUSD.toFixed(2)}
                                                                    </span>
                                                                    {customPriceUSD && nominalTotalUSD > finalPriceUSD && (
                                                                        <span className="text-[10px] font-mono line-through text-white/50">
                                                                            ${nominalTotalUSD.toFixed(2)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <span className="text-[10px] font-mono text-neutral-300 mt-1 leading-none tabular-nums">
                                                                    Bs. {formattedBs}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs font-mono text-neutral-300">
                                                                {itemCount} {itemCount === 1 ? 'plato' : 'platos'}
                                                            </span>
                                                        )}

                                                        <span className="text-xs font-bold text-white flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                                                            {isCombo ? 'Ver Combo →' : 'Explorar →'}
                                                        </span>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </section>
                            )}

                            {/* BENTO SHOWCASE (Se oculta automáticamente si hay búsqueda o si un combo está activo) */}
                            {(resolvedDesktopHeroUrl || promotions.filter(p => p.is_active).length > 0) && !searchQuery && !selectedCollectionData && (
                                <section className="grid grid-cols-12 gap-5 items-stretch">

                                    {/* Bloque 1: Hero Principal (Ocupa 8 cols si hay promos, o 12 cols si no hay) */}
                                    {resolvedDesktopHeroUrl && (
                                        <div
                                            className={`relative overflow-hidden bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] group ${promotions.filter(p => p.is_active).length > 0 ? 'col-span-8' : 'col-span-12'
                                                }`}
                                            style={{ borderRadius: 'calc(var(--radius-card, 24px) + 4px)', minHeight: '320px' }}
                                        >
                                            <Image
                                                src={getOptimizedUrl(resolvedDesktopHeroUrl)}
                                                alt="Especialidad del Chef"
                                                fill
                                                priority
                                                className="object-cover transition-transform duration-[1.5s] ease-[cubic-bezier(0.25,1,0.5,1)] group-hover:scale-105"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent pointer-events-none" />

                                            <div className="absolute inset-0 p-10 flex flex-col justify-center items-start text-left z-10 w-2/3">
                                                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/10 text-white border border-white/20 font-mono mb-4 backdrop-blur-md">
                                                    Selección del Chef
                                                </span>
                                                <h2 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.1] mb-4 drop-shadow-md">
                                                    {sloganText}
                                                </h2>
                                                <button
                                                    onClick={() => categories[0] && handleScrollToSection(categories[0])}
                                                    className="px-6 py-3 bg-[var(--store-primary)] text-[var(--store-primary-text)] rounded-[var(--radius-btn)] font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg hover:opacity-90 active:scale-95 transition-all"
                                                >
                                                    {heroBtnText} <ArrowRight size={14} strokeWidth={3} />
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Bloque 2: Bento Promociones Laterales (Columna de 4 slots apilados) */}
                                    {promotions.filter(p => p.is_active).length > 0 && (
                                        <div className={`flex flex-col gap-4 ${resolvedDesktopHeroUrl ? 'col-span-4' : 'col-span-12 grid grid-cols-2'}`}>
                                            {promotions.filter(p => p.is_active).slice(0, 2).map((promo: any) => {
                                                const textColor = promo.text_color || '#ffffff';
                                                const bgColor = promo.bg_color || 'var(--store-primary)';

                                                return (
                                                    <div
                                                        key={promo.id}
                                                        style={{ backgroundColor: bgColor }}
                                                        className="flex-1 rounded-3xl p-6 relative overflow-hidden flex items-center justify-between shadow-[var(--shadow-ui)] border border-black/10 group cursor-pointer"
                                                        onClick={() => categories[0] && handleScrollToSection(categories[0])}
                                                    >
                                                        <div className="flex-1 min-w-0 pr-3 z-10 text-left space-y-1">
                                                            {promo.tagline && (
                                                                <span
                                                                    className="text-[9px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded-full inline-block mb-1"
                                                                    style={{ backgroundColor: 'rgba(255,255,255,0.2)', color: textColor }}
                                                                >
                                                                    {promo.tagline}
                                                                </span>
                                                            )}
                                                            <h4
                                                                className="text-lg font-black leading-tight tracking-tight line-clamp-2"
                                                                style={{ color: textColor }}
                                                            >
                                                                {promo.title}
                                                            </h4>
                                                            <span
                                                                className="text-[11px] font-bold underline underline-offset-4 block pt-2 transition-transform group-hover:translate-x-1"
                                                                style={{ color: textColor }}
                                                            >
                                                                Aprovechar oferta &rarr;
                                                            </span>
                                                        </div>

                                                        {promo.image_url && (
                                                            <div className="w-24 h-24 shrink-0 relative">
                                                                <Image
                                                                    src={getOptimizedUrl(promo.image_url)}
                                                                    alt={promo.title}
                                                                    fill
                                                                    sizes="96px"
                                                                    className="object-contain group-hover:scale-105 transition-transform duration-300"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                </section>
                            )}

                            {/* VISTA A: BÚSQUEDA ACTIVA O COMBO SELECCIONADO */}
                            {(searchQuery.trim() !== '' || selectedCollectionData) ? (
                                <section className="space-y-6 animate-in fade-in">
                                    <div className="flex items-end justify-between border-b border-[var(--store-border)]/40 pb-3">
                                        <div>
                                            <h2 className="text-2xl font-black tracking-tight text-[var(--store-text-main)]">
                                                Resultados para &quot;{searchQuery}&quot;
                                            </h2>
                                        </div>
                                        <span className="text-sm font-bold text-[var(--store-surface-text)] bg-[var(--store-surface)] px-3 py-1 rounded-lg border border-[var(--store-border)]">
                                            {filteredProductsList.length} platos
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
                                        {filteredProductsList.map((dish: any, idx: number) => (
                                            <FoodDishCard key={dish.id} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(dish.id))} isOutOfStock={Number(dish.stock ?? 0) <= 0} />
                                        ))}
                                    </div>
                                </section>
                            ) : (
                                /* VISTA B: EL MENÚ CONTINUO (CRAVE-GRID) */
                                <>
                                    {/* LO MÁS PEDIDO */}
                                    {featuredProducts.length > 0 && (
                                        <section className="space-y-6">
                                            <div className="border-b border-[var(--store-border)]/40 pb-3">
                                                <h2 className="text-2xl font-black tracking-tight text-[var(--store-text-main)]">
                                                    Popular Picks
                                                </h2>
                                                <p className="text-sm text-[var(--store-surface-text)] font-medium mt-1">
                                                    Los favoritos indiscutibles de nuestra comunidad
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
                                                {featuredProducts.map((dish, idx) => (
                                                    <FoodDishCard key={`featured-${dish.id}`} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(dish.id))} />
                                                ))}
                                            </div>
                                        </section>
                                    )}

                                    {/* SECCIONES DEL MENÚ */}
                                    {categories.map((catName) => {
                                        const sectionId = `section-${catName.toLowerCase().replace(/\s+/g, '-')}`
                                        const dishes = productsByCategory[catName] || []
                                        if (dishes.length === 0) return null

                                        return (
                                            <section key={catName} id={sectionId} data-category-name={catName} className="space-y-6 scroll-mt-32">
                                                <div className="border-b border-[var(--store-border)]/40 pb-3 flex items-end justify-between">
                                                    <h3 className="text-2xl font-black tracking-tight text-[var(--store-text-main)]">
                                                        {catName}
                                                    </h3>
                                                    <span className="text-xs font-bold text-[var(--store-surface-text)] font-mono">
                                                        {dishes.length} opciones
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
                                                    {dishes.map((dish, idx) => (
                                                        <FoodDishCard key={dish.id} product={dish} activeRate={activeRate} onOpenModal={handleOpenDishModal} index={idx} layoutVariant="grid" isFavorite={favoriteIds.has(String(dish.id))} isOutOfStock={Number(dish.stock ?? 0) <= 0} />
                                                    ))}
                                                </div>
                                            </section>
                                        )
                                    })}
                                </>
                            )}
                        </main>
                    </div>
                </div>
            </div>

            {/* ========================================================================= */}
            {/* 💎 FOOTER ARQUITECTÓNICO GASTRONÓMICO (Watermark Monumental & Datos FoodTech) */}
            {/* ========================================================================= */}
            {(() => {
                const sc = store?.shipping_config || {}
                const sm = sc.methods || {}
                const pc = store?.payment_config || {}
                const isFormalTax = store?.fiscal_profile && store.fiscal_profile !== 'informal'

                // Detección de luminancia para contraste adaptativo del Watermark
                const isRestaurantDark = (() => {
                    try {
                        const rawBg = activeTheme.colors?.background || '#ffffff'
                        if (rawBg.toLowerCase() === 'black' || rawBg.includes('0, 0, 0')) return true
                        const bgHex = rawBg.replace('#', '')
                        const r = parseInt(bgHex.length === 3 ? bgHex[0] + bgHex[0] : bgHex.substring(0, 2), 16)
                        const g = parseInt(bgHex.length === 3 ? bgHex[1] + bgHex[1] : bgHex.substring(2, 4), 16)
                        const b = parseInt(bgHex.length === 3 ? bgHex[2] + bgHex[2] : bgHex.substring(4, 6), 16)
                        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
                            return (r * 0.299 + g * 0.587 + b * 0.114) < 128
                        }
                    } catch {}
                    return false
                })()

                // 1. Métodos de Pago Activos en el Restaurante
                const activePayments: { label: string; icon: string }[] = []
                if (pc.pago_movil?.active || pc.skylink?.active || pc.pago_flash?.active) {
                    activePayments.push({ label: 'Pago Móvil', icon: 'fluent:phone-checkmark-24-regular' })
                }
                if (pc.zelle?.active) activePayments.push({ label: 'Zelle', icon: 'simple-icons:zelle' })
                if (pc.binance?.active) activePayments.push({ label: 'Binance', icon: 'simple-icons:binance' })
                if (pc.cash?.active) activePayments.push({ label: 'Efectivo', icon: 'bi:cash' })
                if (pc.transferencia?.active) activePayments.push({ label: 'Transferencia', icon: 'ph:bank-bold' })
                if (pc.zinli?.active) activePayments.push({ label: 'Zinli', icon: 'mdi:wallet-bifold' })
                if (pc.wally?.active) activePayments.push({ label: 'Wally', icon: 'solar:wallet-bold' })
                if (pc.paypal?.active) activePayments.push({ label: 'PayPal', icon: 'simple-icons:paypal' })

                // 2. Modalidades Gastronómicas Activas (Mesas, Pick-up, Delivery Local)
                const hasPickup = Boolean(sm.pickup ?? sc.pickup ?? true)
                const hasLocalDelivery = Boolean(sm.delivery ?? sc.delivery)
                const deliveryZonesCount = Array.isArray(sc.delivery_zones) ? sc.delivery_zones.length : 0

                const physicalAddress =
                    sc.main_address?.trim() ||
                    (Array.isArray(sc.pickup_locations) && sc.pickup_locations[0]?.trim()) ||
                    (isFormalTax ? store?.fiscal_address?.trim() : '')
                const cleanPhone = (store?.phone || '').replace(/\D/g, '')
                const footerLogoUrl = activeTheme.layout?.logo_url || store?.logo_url || ''

                return (
                    <footer className="w-full border-t border-[var(--store-border)]/40 mt-6 bg-[var(--store-bg)]">
                        <div className="max-w-[1400px] mx-auto px-5 md:px-8">
                            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--store-border)]/35">

                                {/* COLUMNA 1: IDENTIDAD GASTRONÓMICA, WATERMARK MONUMENTAL, HORARIO EN VIVO Y DIRECCIÓN */}
                                <div className="relative overflow-hidden md:col-span-5 py-8 md:py-10 md:pr-8">
                                    {/* 💎 WATERMARK MONUMENTAL DE IDENTIDAD (Alta Nitidez Retina) */}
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
                                            className={`pointer-events-none select-none absolute z-0 transition-opacity duration-500 ${
                                                isPngLogo
                                                    ? 'right-1 sm:right-4 md:right-6 bottom-1 md:bottom-auto md:top-1/2 md:-translate-y-1/2 w-[240px] sm:w-[300px] md:w-[350px] lg:w-[400px] h-[100px] sm:h-[120px] md:h-[145px]'
                                                    : 'right-2 md:right-6 bottom-1 md:bottom-auto md:top-1/2 md:-translate-y-1/2 w-36 h-36 md:w-44 md:h-44 rounded-full overflow-hidden'
                                            } ${
                                                isRestaurantDark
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
                                    <div className="relative z-10 space-y-4 text-left">
                                        <div className="flex items-center flex-wrap gap-3">
                                            <span className="text-base md:text-lg font-bold tracking-tight text-[var(--store-text-main)]">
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

                                        {/* Estado de Cocina y Horario Operativo en Vivo */}
                                        <div className="flex items-center gap-2 text-xs">
                                            <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{
                                                    backgroundColor: scheduleStatus.isOpen ? '#10b981' : '#f43f5e'
                                                }}
                                            />
                                            <span className="font-semibold text-[var(--store-text-main)]">
                                                {scheduleStatus.isOpen ? 'Cocina en servicio' : 'Cocina cerrada'}
                                            </span>
                                            {scheduleStatus.detailLabel && (
                                                <span className="text-[var(--store-surface-text)]">
                                                    · {scheduleStatus.detailLabel}
                                                </span>
                                            )}
                                        </div>

                                        {physicalAddress && (
                                            <div className="flex items-start gap-2 text-xs text-[var(--store-surface-text)] leading-relaxed max-w-[275px] sm:max-w-[310px]">
                                                <MapPin size={14} strokeWidth={1.75} className="shrink-0 mt-0.5 text-[var(--store-text-main)] opacity-80" />
                                                <span>{physicalAddress}</span>
                                            </div>
                                        )}

                                        {isFormalTax && (store?.legal_name || store?.legal_id) && (
                                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[var(--store-surface-text)]">
                                                {store?.legal_name && (
                                                    <span className="font-medium text-[var(--store-text-main)]">
                                                        {store.legal_name}
                                                    </span>
                                                )}
                                                {store?.legal_name && store?.legal_id && <span className="opacity-40">·</span>}
                                                {store?.legal_id && <span className="font-mono">RIF: {store.legal_id}</span>}
                                            </div>
                                        )}

                                        {cleanPhone && (
                                            <div className="pt-1">
                                                <a
                                                    href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hola, vengo de su menú digital (${store?.name}) y quisiera realizar una consulta.`)}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--store-text-main)] hover:opacity-75 transition-opacity group"
                                                >
                                                    <MessageCircle size={14} strokeWidth={2} className="shrink-0" />
                                                    <span className="border-b border-[var(--store-text-main)]/35 group-hover:border-[var(--store-text-main)] pb-0.5 transition-colors">
                                                        Atención y pedidos por WhatsApp
                                                    </span>
                                                    <ArrowUpRight size={13} className="text-[var(--store-surface-text)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* COLUMNA 2: MODALIDADES DE SERVICIO GASTRONÓMICO */}
                                <div className="md:col-span-3 py-8 md:py-10 md:px-8 space-y-4 text-left">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)]">
                                            Modalidades de Servicio
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3.5">
                                        <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)]">
                                            <Utensils size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                            <span>Consumo en local / Mesas</span>
                                        </div>

                                        {hasPickup && (
                                            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)]">
                                                <Store size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                                <span>Para llevar (Pick-up)</span>
                                            </div>
                                        )}

                                        {hasLocalDelivery && (
                                            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)]">
                                                <Truck size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                                <span>
                                                    Delivery a domicilio
                                                    {deliveryZonesCount > 0 ? ` (${deliveryZonesCount} ${deliveryZonesCount === 1 ? 'zona' : 'zonas'})` : ''}
                                                </span>
                                            </div>
                                        )}

                                        <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--store-surface-text)]">
                                            <Clock size={15} strokeWidth={1.75} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                            <span>{scheduleStatus.statusLabel}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* COLUMNA 3: MÉTODOS DE PAGO ACEPTADOS */}
                                <div className="md:col-span-4 py-8 md:py-10 md:pl-8 space-y-4 text-left">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--store-surface-text)] block">
                                        Métodos de Pago
                                    </span>

                                    {activePayments.length > 0 ? (
                                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3.5">
                                            {activePayments.map((pm) => (
                                                <div
                                                    key={pm.label}
                                                    className="inline-flex items-center gap-2 text-xs font-medium text-[var(--store-text-main)]"
                                                >
                                                    <IconifyIcon icon={pm.icon} width={16} height={16} className="text-[var(--store-text-main)] opacity-85 shrink-0" />
                                                    <span>{pm.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-[var(--store-surface-text)]">
                                            Pago Móvil, Efectivo y Transferencia en caja.
                                        </p>
                                    )}
                                </div>

                            </div>
                        </div>
                    </footer>
                )
            })()}

           {/* MODALES GLOBALES */}
        <ProductFoodModal
                isOpen={isFoodModalOpen}
                onClose={handleCloseDishModal}
                product={selectedProductForModal}
                activeRate={activeRate}
                storeSlug={store?.slug}
                storeName={store?.name}
            />
          {/* 💎 ASISTENTE DE COMBOS CON EXTRAS Y MODIFICADORES (100% DINÁMICO) */}
            <ComboCustomizerModal
                isOpen={isComboCustomizerOpen}
                onClose={() => setIsComboCustomizerOpen(false)}
                combo={comboToCustomize}
                products={products}
                activeRate={activeRate}
                onConfirm={handleConfirmCustomizedCombo}
                themeVariables={activeThemeVariables}
            />
            <FloatingCheckout
                rates={{ usd: Number(rates?.usd_rate || 0), eur: Number(rates?.eur_rate || 0) }}
                currency={isEur ? 'eur' : 'usd'}
                phone={store.phone || '584120000000'}
                storeName={store.name}
                storeId={store.id}
                storeConfig={{ ...store, theme_config: activeTheme }}
                products={products}
                promotions={promotions}
            />

            <RestaurantFilterModal
                isOpen={isFilterModalOpen}
                onClose={() => setIsFilterModalOpen(false)}
                filters={filters}
                setFilters={setFilters}
                totalResults={filteredProductsList.length}
            />

            {isRateModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs"
                    onClick={() => setIsRateModalOpen(false)}
                >
                    <div
                        className="bg-white border border-neutral-200 rounded-3xl p-6 max-w-xs w-full text-center space-y-3 shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-12 h-12 rounded-full bg-neutral-50 border border-neutral-200 flex items-center justify-center mx-auto">
                            <BCVLogo className="w-6 h-auto" />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-wider text-neutral-900">
                            Tasa Oficial de Cambio
                        </h4>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Los precios en Bolívares se calculan automáticamente con base en la tasa oficial {isEur ? 'EUR' : 'USD'} del Banco Central de Venezuela.
                        </p>
                        <div className="pt-2 border-t border-neutral-100">
                            <span className="text-2xl font-black font-mono text-neutral-900">
                                Bs. {activeRate.toFixed(2)}
                            </span>
                        </div>
                    </div>
                </div>
            )}
            {/* MODAL GLOBAL DE REGISTRO Y LOGIN (PREZISO PASSPORT) */}
            <AnimatePresence>
                {isAuthModalOpen && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/40 backdrop-blur-xs"
                            onClick={() => setIsAuthModalOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 15 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 15 }}
                            className="relative w-full max-w-md z-10"
                        >
                            <div className="absolute top-4 right-4 z-20">
                                <button
                                    type="button"
                                    onClick={() => setIsAuthModalOpen(false)}
                                    className="p-2 bg-neutral-100 hover:bg-neutral-200 rounded-full text-neutral-500 transition-colors active:scale-95"
                                    aria-label="Cerrar modal de autenticación"
                                >
                                    <X size={16} strokeWidth={2.5} />
                                </button>
                            </div>
                            <CustomerAuth storeName={store.name} onSuccess={() => setIsAuthModalOpen(false)} />
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    )
}
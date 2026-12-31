'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { ArrowLeft, Search, AlertTriangle, CheckCircle2, XCircle, Package, Save, Loader2, ArrowUpRight, Receipt, Star, GripVertical, X, Zap, ChevronRight, Barcode, ArrowUpDown, ChevronDown, Check, Eye, EyeOff, Trash2, Tag, ArrowUp, Megaphone, Layers, DollarSign, Share2, Plus } from 'lucide-react'
import { AnimatePresence, motion, Reorder } from 'framer-motion'
import Link from 'next/link'
import { getSupabase } from '@/lib/supabase-client'
import Swal from 'sweetalert2'
import { revalidateStoreCache, checkAndTriggerStockAlert } from '@/app/admin/actions'
import Image from 'next/image'
import { getOptimizedUrl } from '@/utils/cdn'
import { Zain } from 'next/font/google'
import TaxCatalogToggle from '@/components/admin/TaxCatalogToggle'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'
import { deleteStoreDemoProducts } from '@/app/admin/orders/action'
import { formatUSD } from '@/utils/currency'
import QuickPricingModal, { QuickPricingProductPayload, QuickPricingStoreContext, QuickPricingSaveResult } from '@/components/admin/QuickPricingModal'
import ProductShareModal, { ShareableAdminProduct } from '@/components/admin/ProductShareModal'

type InventorySortOption = 'recent' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc' | 'margin_asc' | 'margin_desc';
type InventoryFilterStatus = 'all' | 'active' | 'draft' | 'featured' | 'discounted' | 'below_cost' | 'campaign' | 'collection' | 'low' | 'out';

const INVENTORY_SORT_OPTIONS: { value: InventorySortOption; label: string; shortLabel: string }[] = [
    { value: 'recent', label: 'Más recientes', shortLabel: 'Recientes' },
    { value: 'price_asc', label: 'Precio: menor a mayor', shortLabel: 'Menor precio' },
    { value: 'price_desc', label: 'Precio: mayor a menor', shortLabel: 'Mayor precio' },
    { value: 'margin_asc', label: 'Margen: menor a mayor', shortLabel: 'Menor margen' },
    { value: 'margin_desc', label: 'Margen: mayor a menor', shortLabel: 'Mayor margen' },
    { value: 'stock_asc', label: 'Stock: menor a mayor', shortLabel: 'Menor stock' },
    { value: 'stock_desc', label: 'Stock: mayor a menor', shortLabel: 'Mayor stock' },
];

interface CampaignSummary {
    id: string;
    title: string;
    tagline: string | null;
    imageUrl: string | null;
    bgColor: string;
    textColor: string;
    isActive: boolean;
    isExpired: boolean;
    typeLabel: string;
    productIds: Set<string>;
}

interface CollectionSummary {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    badgeText: string | null;
    isActive: boolean;
    isExpired: boolean;
    productIds: Set<string>;
}

interface InventoryItem {
    rowId: string;
    productId: string;
    name: string;
    image: string | null;
    category: string;
    variantId: string | null;
    color: string;
    hex: string;
    size: string;
    sku: string | null;
    stock: number;
    status: 'active' | 'draft';
    cashPrice: number;
    listPrice: number;
    compareAtPrice: number | null;
    hasActiveDiscount: boolean;
    discountLabel: string | null;
    unitCost: number | null;
    profitUsd: number | null;
    marginPct: number | null;
    isBelowCost: boolean;
    baseCashPrice: number;
    basePenalty: number;
    baseCompareAt: number | null;
    baseCost: number | null;
    wholesaleActive: boolean;
    wholesaleMinQty: number;
    wholesaleDiscountPct: number;
    overridePrice: number | null;
    overridePenalty: number | null;
    overrideCompareAt: number | null;
    overrideCost: number | null;
    isTaxExempt: boolean;
    isFeatured: boolean;
    displayOrder: number;
    requiresShipping: boolean;
    hasModifiers?: boolean;
}
export default function InventoryPage() {
    const supabase = getSupabase()
    const [loading, setLoading] = useState(true)
    const [items, setItems] = useState<InventoryItem[]>([])
    const [search, setSearch] = useState('')

    const [storeId, setStoreId] = useState<string | null>(null)
    const [isReordering, setIsReordering] = useState(false)
    const [reorderList, setReorderList] = useState<any[]>([])
    const [isSavingOrder, setIsSavingOrder] = useState(false)

    const [demoProductIds, setDemoProductIds] = useState<string[]>([]);
    const [isCleaningDemos, setIsCleaningDemos] = useState(false);

    // Nombres oficiales de los productos pre-cargados en la academia
    const DEMO_TITLES = useMemo(() => [
        'Hamburguesa Doble Smash Clásica',
        'Pizza Especial de Champiñones',
        'Hamburguesa Especial Bacon BBQ',
        'Pizza Familiar Cuatro Quesos',
        'Parrilla Mixta Mar y Tierra',
        'Franela Oversize Streetwear',
        'Zapatos Nike Air Max (Prueba)',
        'Reloj Inteligente Pro',
        'Perfume Importado Premium',
    ], []);

    // Detectar si existen productos de prueba en el inventario actual
    const detectedDemoIds = useMemo(() => {
        const ids = new Set<string>(demoProductIds);
        items.forEach((item) => {
            if (
                DEMO_TITLES.includes(item.name) ||
                (item.sku && item.sku.startsWith('DEMO-'))
            ) {
                ids.add(String(item.productId));
            }
        });
        return Array.from(ids);
    }, [items, demoProductIds, DEMO_TITLES]);

    const hasDemoProducts = detectedDemoIds.length > 0;

    const handleCleanDemoProducts = async () => {
        if (!storeId || detectedDemoIds.length === 0) return;

        const result = await Swal.fire({
            title: '¿Limpiar productos de prueba?',
            text: `Se eliminarán permanentemente los ${detectedDemoIds.length} artículos creados durante tus misiones de la Academia para dejar tu catálogo limpio.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#e11d48',
            cancelButtonColor: '#171717',
            confirmButtonText: 'Sí, limpiar catálogo',
            cancelButtonText: 'Cancelar',
            customClass: {
                popup: 'rounded-xl font-sans text-xs p-6 border border-neutral-200/60 shadow-xl',
                confirmButton: 'rounded-xl text-xs font-semibold px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white',
                cancelButton: 'rounded-xl text-xs font-semibold px-4 py-2.5 bg-neutral-100 text-neutral-700 border border-neutral-200',
            },
        });

        if (!result.isConfirmed) return;

        setIsCleaningDemos(true);
        try {
            const res = await deleteStoreDemoProducts(storeId, detectedDemoIds);
            if (!res.success) throw new Error(res.error || 'Error al eliminar');

            // Actualización atómica en memoria (La tabla se vacía de inmediato sin recargar)
            const demoIdSet = new Set(detectedDemoIds);
            setItems((prev) => prev.filter((item) => !demoIdSet.has(String(item.productId))));
            setDemoProductIds([]);

            const Toast = Swal.mixin({
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2000,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' },
            });
            Toast.fire({ icon: 'success', title: 'Catálogo de prueba limpiado con éxito' });
        } catch (err: any) {
            Swal.fire({
                title: 'Error',
                text: err.message || 'No se pudieron eliminar los artículos.',
                icon: 'error',
                confirmButtonColor: '#171717',
            });
        } finally {
            setIsCleaningDemos(false);
        }
    };
    const [editingIndex, setEditingIndex] = useState<string | null>(null)

    const [storeType, setStoreType] = useState<'retail' | 'restaurant'>('retail')
    const isRestaurant = storeType === 'restaurant'

    const openReorderModal = () => {
        const allProducts = Array.from(new Map(
            items.map(i => [i.productId, {
                id: i.productId,
                name: i.name,
                image: i.image,
                displayOrder: i.displayOrder,
                isFeatured: i.isFeatured
            }])
        ).values()).sort((a, b) => a.displayOrder - b.displayOrder)

        setReorderList(allProducts)
        setIsReordering(true)
    }

    const handleQuantumLeap = (productId: string, newPosStr: string) => {
        const newPos = parseInt(newPosStr)
        if (isNaN(newPos) || newPos < 1) return;

        const currentIndex = reorderList.findIndex(p => p.id === productId)
        if (currentIndex === -1) return;

        let targetIndex = newPos - 1
        if (targetIndex > reorderList.length - 1) targetIndex = reorderList.length - 1

        const newList = [...reorderList]
        const [movedItem] = newList.splice(currentIndex, 1)
        newList.splice(targetIndex, 0, movedItem)

        setReorderList(newList)
    }

    const saveReorder = async () => {
        setIsSavingOrder(true)
        try {
            const updates = reorderList.map((item, index) => ({
                id: item.id,
                display_order: index + 1
            }))

            await Promise.all(updates.map(u =>
                supabase.from('products').update({ display_order: u.display_order }).eq('id', u.id)
            ))

            setItems(prev => prev.map(item => {
                const match = updates.find(u => u.id === item.productId)
                return match ? { ...item, displayOrder: match.display_order } : item
            }))

            await revalidateStoreCache()

            setIsReordering(false)
            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 2000,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            })
            Toast.fire({ icon: 'success', title: 'Escaparate Reorganizado' })
        } catch (e) {
            Swal.fire({ title: 'Error', text: 'No se pudo guardar el orden', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
        } finally {
            setIsSavingOrder(false)
        }
    }
    // 🚀 ESTADOS DETERMINISTAS EN SSR Y CLIENTE (Cero Hydration Mismatch)
    const [filterStatus, setFilterStatus] = useState<InventoryFilterStatus>('all')
    const [sortBy, setSortBy] = useState<InventorySortOption>('recent')
    const [selectedCampaignId, setSelectedCampaignId] = useState<string>('ALL')
    const [selectedCollectionId, setSelectedCollectionId] = useState<string>('ALL')
    const [selectedCategory, setSelectedCategory] = useState<string>('ALL')
    const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false)

    const [campaignsList, setCampaignsList] = useState<CampaignSummary[]>([])
    const [collectionsList, setCollectionsList] = useState<CollectionSummary[]>([])
    const [selectorModalType, setSelectorModalType] = useState<'campaign' | 'collection' | null>(null)

    const [isSortOpen, setIsSortOpen] = useState(false)
    const sortDropdownRef = useRef<HTMLDivElement>(null)
    const [recentlyEditedProductId, setRecentlyEditedProductId] = useState<string | null>(null)
    const isFilterStorageHydratedRef = useRef(false)

    // 1. Hidratar filtros guardados desde sessionStorage DESPUÉS del montaje inicial
    useEffect(() => {
        try {
            const savedFilter = sessionStorage.getItem('pz_inv_filter_status') as InventoryFilterStatus | null
            const savedSort = sessionStorage.getItem('pz_inv_sort_by') as InventorySortOption | null
            const savedSearch = sessionStorage.getItem('pz_inv_search')
            const savedCampaign = sessionStorage.getItem('pz_inv_campaign_id')
            const savedCollection = sessionStorage.getItem('pz_inv_collection_id')
            const savedCat = sessionStorage.getItem('pz_inv_category')

            if (savedFilter) setFilterStatus(savedFilter)
            if (savedSort) setSortBy(savedSort)
            if (savedSearch) setSearch(savedSearch)
            if (savedCampaign) setSelectedCampaignId(savedCampaign)
            if (savedCollection) setSelectedCollectionId(savedCollection)
            if (savedCat) setSelectedCategory(savedCat)
        } catch { }
        isFilterStorageHydratedRef.current = true
    }, [])

    // 2. Persistir cambios en sessionStorage solo una vez completada la hidratación
    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_filter_status', filterStatus)
    }, [filterStatus])

    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_sort_by', sortBy)
    }, [sortBy])

    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_search', search)
    }, [search])

    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_campaign_id', selectedCampaignId)
    }, [selectedCampaignId])

    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_collection_id', selectedCollectionId)
    }, [selectedCollectionId])

    useEffect(() => {
        if (!isFilterStorageHydratedRef.current) return
        sessionStorage.setItem('pz_inv_category', selectedCategory)
    }, [selectedCategory])

    const [pendingChanges, setPendingChanges] = useState<{ [key: string]: number | '' }>({})
    const [savingButtons, setSavingButtons] = useState<{ [key: string]: boolean }>({})
    const [fiscalProfile, setFiscalProfile] = useState<string | null>(null)
    const [showTaxInCatalog, setShowTaxInCatalog] = useState(false)
    const [pricingStoreContext, setPricingStoreContext] = useState<QuickPricingStoreContext | null>(null)
    const [productActiveCampaignMap, setProductActiveCampaignMap] = useState<Record<string, QuickPricingProductPayload['activeCampaign']>>({})
    const [pricingModalTarget, setPricingModalTarget] = useState<{ productId: string; variantId: string | null } | null>(null)
    const [storeName, setStoreName] = useState<string>('')
    const [shareModalTarget, setShareModalTarget] = useState<ShareableAdminProduct | null>(null)

    useEffect(() => {
        if (!isSortOpen) return
        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
                setIsSortOpen(false)
            }
        }
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsSortOpen(false)
        }
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('touchstart', handleClickOutside)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('touchstart', handleClickOutside)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [isSortOpen])

    useEffect(() => {
        const fetchInventory = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser()
                if (!user) return

                const { data: store } = await supabase
                    .from('stores')
                    .select('id, slug, name, currency_type, fiscal_profile, default_tax_percentage, show_tax_in_catalog, store_type, onboarding_missions, wholesale_config, affiliate_config')
                    .eq('user_id', user.id)
                    .single();
                if (!store) return

                setStoreId(store.id)
                setStoreName(store.name || '')
                setFiscalProfile(store.fiscal_profile)
                setShowTaxInCatalog(store.show_tax_in_catalog || false)
                setStoreType(store.store_type || 'retail')

                if (store.onboarding_missions?.demo_product_ids) {
                    setDemoProductIds(store.onboarding_missions.demo_product_ids.map(String));
                }

                // 🚀 CONSULTA PARALELA CUÁDRUPLE (0ms extra): Productos + Campañas + Colecciones + Tasas BCV/Euro
                const [productsRes, promosRes, collectionsRes, configRes] = await Promise.all([
                    supabase
                        .from('products')
                        .select('id, name, image_url, category, stock, sku, status, usd_cash_price, usd_penalty, compare_at_usd, cost_usd, wholesale_active, wholesale_min_qty, wholesale_discount_pct, display_order, is_tax_exempt, is_featured, requires_shipping, product_variants(*), product_modifier_groups(group_id)')
                        .eq('store_id', store.id)
                        .order('created_at', { ascending: false }),
                    supabase
                        .from('promotions')
                        .select('id, title, tagline, image_url, bg_color, text_color, is_active, expires_at, linked_products, promo_type, discount_percentage, bogo_buy, bogo_pay')
                        .eq('store_id', store.id)
                        .order('created_at', { ascending: false }),
                    supabase
                        .from('collections')
                        .select('id, name, slug, description, image_url, is_active, valid_until, settings, display_order, collection_items(item_type, product_id, promotion_id, category_name)')
                        .eq('store_id', store.id)
                        .order('display_order', { ascending: true }),
                    supabase
                        .from('app_config')
                        .select('usd_rate, eur_rate')
                        .eq('id', 1)
                        .single()
                ]);

                const isEur = store.currency_type === 'eur'
                const usdRate = Number(configRes.data?.usd_rate || 0)
                const eurRate = Number(configRes.data?.eur_rate || 0)
                setPricingStoreContext({
                    storeId: store.id,
                    storeSlug: store.slug || '',
                    currency: isEur ? 'eur' : 'usd',
                    activeRate: isEur ? eurRate : usdRate,
                    rateLabel: isEur ? 'Tasa Euro' : 'Tasa BCV',
                    fiscalProfile: store.fiscal_profile || 'informal',
                    defaultTaxPercentage: Number(store.default_tax_percentage ?? 16),
                    wholesaleConfig: store.wholesale_config || null,
                    affiliateConfig: store.affiliate_config || null
                })

                const products = productsRes.data || [];
                const allPromos = promosRes.data || [];
                const allCollections = collectionsRes.data || [];
                const nowMs = Date.now();

                // 1. Construir Resumen de Campañas (Banners)
                const parsedCampaigns: CampaignSummary[] = allPromos.map((p: any) => {
                    const isExpired = Boolean(p.expires_at && new Date(p.expires_at).getTime() <= nowMs);
                    const pIds = new Set<string>((p.linked_products || []).map((id: any) => String(id)));
                    const typeLabel = p.promo_type === 'percentage' && Number(p.discount_percentage) > 0
                        ? `Descuento -${Number(p.discount_percentage)}%`
                        : p.promo_type === 'bogo' && Number(p.bogo_buy) > 0
                            ? `Promoción ${p.bogo_buy}x${p.bogo_pay}`
                            : 'Banner Visual';

                    return {
                        id: String(p.id),
                        title: p.title || 'Campaña sin título',
                        tagline: p.tagline || null,
                        imageUrl: p.image_url || null,
                        bgColor: p.bg_color || '#171717',
                        textColor: p.text_color || '#ffffff',
                        isActive: Boolean(p.is_active),
                        isExpired,
                        typeLabel,
                        productIds: pIds
                    };
                });
                setCampaignsList(parsedCampaigns);

                // 2. Construir Resumen Polimórfico de Colecciones
                const parsedCollections: CollectionSummary[] = allCollections.map((col: any) => {
                    const isExpired = Boolean(col.valid_until && new Date(col.valid_until).getTime() <= nowMs);
                    const allowedProductIds = new Set<string>();
                    const allowedCategories = new Set<string>();
                    const allowedPromoIds = new Set<string>();

                    (col.collection_items || []).forEach((it: any) => {
                        if (it.item_type === 'product' && it.product_id !== null && it.product_id !== undefined) {
                            allowedProductIds.add(String(it.product_id));
                        } else if (it.item_type === 'category' && it.category_name) {
                            allowedCategories.add(String(it.category_name).toLowerCase().trim());
                        } else if (it.item_type === 'promotion' && it.promotion_id) {
                            allowedPromoIds.add(String(it.promotion_id));
                        }
                    });

                    allPromos.forEach((pr: any) => {
                        if (allowedPromoIds.has(String(pr.id))) {
                            (pr.linked_products || []).forEach((pid: any) => allowedProductIds.add(String(pid)));
                        }
                    });

                    const resolvedProductIds = new Set<string>();
                    let fallbackCoverUrl: string | null = null;

                    products.forEach((prod: any) => {
                        const pid = String(prod.id);
                        const pcat = String(prod.category || '').toLowerCase().trim();
                        if (allowedProductIds.has(pid) || (pcat && allowedCategories.has(pcat))) {
                            resolvedProductIds.add(pid);
                            if (!fallbackCoverUrl && prod.image_url) {
                                fallbackCoverUrl = prod.image_url;
                            }
                        }
                    });

                    return {
                        id: String(col.id),
                        name: col.name || 'Colección',
                        slug: col.slug || '',
                        description: col.description || null,
                        imageUrl: col.image_url || fallbackCoverUrl,
                        badgeText: col.settings?.badge_text || null,
                        isActive: Boolean(col.is_active),
                        isExpired,
                        productIds: resolvedProductIds
                    };
                });
                setCollectionsList(parsedCollections);

                // 3. Mapa O(1) de descuentos por campaña activa para cada producto
                const activeDiscountPromos = allPromos.filter((p: any) => {
                    if (!p.is_active) return false;
                    if (p.expires_at && new Date(p.expires_at).getTime() <= nowMs) return false;
                    return (p.promo_type === 'percentage' && Number(p.discount_percentage) > 0) ||
                        (p.promo_type === 'bogo' && Number(p.bogo_buy) > 0);
                });

                const productPromoLabelMap = new Map<string, string>();
                const productPromoEffDiscountMap = new Map<string, number>();
                const bestCampaignByProduct: Record<string, QuickPricingProductPayload['activeCampaign']> = {};

                activeDiscountPromos.forEach((p: any) => {
                    const label = p.promo_type === 'percentage'
                        ? `-${Number(p.discount_percentage)}% (${p.title})`
                        : `${p.bogo_buy}x${p.bogo_pay} (${p.title})`;
                    const effPct = p.promo_type === 'percentage'
                        ? Number(p.discount_percentage || 0)
                        : (Number(p.bogo_buy) > 0 ? ((Number(p.bogo_buy) - Number(p.bogo_pay)) / Number(p.bogo_buy)) * 100 : 0);

                    (p.linked_products || []).forEach((pid: any) => {
                        const key = String(pid);
                        productPromoLabelMap.set(key, label);
                        const prevPct = productPromoEffDiscountMap.get(key) || 0;
                        if (effPct >= prevPct) {
                            productPromoEffDiscountMap.set(key, effPct);
                            bestCampaignByProduct[key] = {
                                id: String(p.id),
                                title: p.title || 'Campaña',
                                promo_type: p.promo_type,
                                discount_percentage: Number(p.discount_percentage || 0),
                                bogo_buy: Number(p.bogo_buy || 0),
                                bogo_pay: Number(p.bogo_pay || 0)
                            };
                        }
                    });
                });
                setProductActiveCampaignMap(bestCampaignByProduct);

                const flatInventory: InventoryItem[] = []
                const globalWholesalePct = store.wholesale_config?.active ? Number(store.wholesale_config.discount_percentage || 0) : 0

                products.forEach((prod: any) => {
                    const isExempt = prod.is_tax_exempt || false
                    const isFeat = prod.is_featured || false
                    const dOrder = prod.display_order || 0
                    const reqShipping = prod.requires_shipping ?? true
                    const prodStatus: 'active' | 'draft' = prod.status === 'draft' ? 'draft' : 'active'
                    const baseCash = Number(prod.usd_cash_price || 0)
                    const basePenalty = Number(prod.usd_penalty || 0)
                    const baseCompareAt = prod.compare_at_usd !== null && prod.compare_at_usd !== undefined && Number(prod.compare_at_usd) > 0
                        ? Number(prod.compare_at_usd)
                        : null
                    const baseCost = prod.cost_usd !== null && prod.cost_usd !== undefined && Number(prod.cost_usd) > 0
                        ? Number(prod.cost_usd)
                        : null
                    const wActive = Boolean(prod.wholesale_active)
                    const wMinQty = Number(prod.wholesale_min_qty || 6)
                    const wDiscountPct = Number(prod.wholesale_discount_pct || 0)

                    const campaignLabel = productPromoLabelMap.get(String(prod.id)) || null
                    const campaignEffPct = productPromoEffDiscountMap.get(String(prod.id)) || 0
                    const wholesalePct = wActive ? wDiscountPct : globalWholesalePct
                    const maxActiveDiscountPct = Math.max(campaignEffPct, wholesalePct)

                    if (prod.product_variants && prod.product_variants.length > 0) {
                        prod.product_variants.forEach((variant: any) => {
                            const ovPrice = variant.override_usd_price !== null && variant.override_usd_price !== undefined && Number(variant.override_usd_price) > 0
                                ? Number(variant.override_usd_price)
                                : null
                            const ovPenalty = variant.override_usd_penalty !== null && variant.override_usd_penalty !== undefined
                                ? Number(variant.override_usd_penalty)
                                : null
                            const ovCompareAt = variant.override_compare_at_usd !== null && variant.override_compare_at_usd !== undefined && Number(variant.override_compare_at_usd) > 0
                                ? Number(variant.override_compare_at_usd)
                                : null
                            const ovCost = variant.override_cost_usd !== null && variant.override_cost_usd !== undefined && Number(variant.override_cost_usd) > 0
                                ? Number(variant.override_cost_usd)
                                : null

                            const vCash = ovPrice !== null ? ovPrice : baseCash
                            const vPenalty = ovPenalty !== null ? ovPenalty : basePenalty
                            const vCompareAt = ovCompareAt !== null ? ovCompareAt : (baseCompareAt || 0)
                            const vCost = ovCost !== null ? ovCost : baseCost

                            const vListPrice = vCash + vPenalty
                            const hasCompareDiscount = vCompareAt > vListPrice && vListPrice > 0
                            const comparePct = hasCompareDiscount ? Math.round(((vCompareAt - vListPrice) / vCompareAt) * 100) : 0
                            const hasActiveDiscount = hasCompareDiscount || Boolean(campaignLabel)
                            const discountLabel = campaignLabel || (hasCompareDiscount ? `-${comparePct}%` : null)

                            const netEffectiveCash = Number((vCash * (1 - maxActiveDiscountPct / 100)).toFixed(2))
                            const profitUsd = vCost !== null ? Number((vCash - vCost).toFixed(2)) : null
                            const marginPct = vCost !== null && vCash > 0
                                ? Number((((vCash - vCost) / vCash) * 100).toFixed(1))
                                : null
                            const isBelowCost = vCost !== null && (vCash < vCost || netEffectiveCash < vCost)

                            flatInventory.push({
                                rowId: variant.id,
                                productId: prod.id,
                                name: prod.name,
                                image: variant.variant_image || prod.image_url,
                                category: prod.category,
                                variantId: variant.id,
                                color: variant.color_name,
                                hex: variant.color_hex,
                                size: variant.size,
                                sku: variant.sku || prod.sku || null,
                                stock: variant.stock,
                                status: prodStatus,
                                cashPrice: vCash,
                                listPrice: vListPrice,
                                compareAtPrice: hasCompareDiscount ? vCompareAt : null,
                                hasActiveDiscount,
                                discountLabel,
                                unitCost: vCost,
                                profitUsd,
                                marginPct,
                                isBelowCost,
                                baseCashPrice: baseCash,
                                basePenalty,
                                baseCompareAt,
                                baseCost,
                                wholesaleActive: wActive,
                                wholesaleMinQty: wMinQty,
                                wholesaleDiscountPct: wDiscountPct,
                                overridePrice: ovPrice,
                                overridePenalty: ovPenalty,
                                overrideCompareAt: ovCompareAt,
                                overrideCost: ovCost,
                                isTaxExempt: isExempt,
                                isFeatured: isFeat,
                                displayOrder: dOrder,
                                requiresShipping: reqShipping
                            })
                        })
                    } else {
                        const pListPrice = baseCash + basePenalty
                        const rawCmp = baseCompareAt || 0
                        const hasCompareDiscount = rawCmp > pListPrice && pListPrice > 0
                        const comparePct = hasCompareDiscount ? Math.round(((rawCmp - pListPrice) / rawCmp) * 100) : 0
                        const hasActiveDiscount = hasCompareDiscount || Boolean(campaignLabel)
                        const discountLabel = campaignLabel || (hasCompareDiscount ? `-${comparePct}%` : null)

                        const netEffectiveCash = Number((baseCash * (1 - maxActiveDiscountPct / 100)).toFixed(2))
                        const profitUsd = baseCost !== null ? Number((baseCash - baseCost).toFixed(2)) : null
                        const marginPct = baseCost !== null && baseCash > 0
                            ? Number((((baseCash - baseCost) / baseCash) * 100).toFixed(1))
                            : null
                        const isBelowCost = baseCost !== null && (baseCash < baseCost || netEffectiveCash < baseCost)

                        flatInventory.push({
                            rowId: prod.id,
                            productId: prod.id,
                            name: prod.name,
                            image: prod.image_url,
                            category: prod.category,
                            variantId: null,
                            color: 'Único',
                            hex: '#000000',
                            size: 'U',
                            sku: prod.sku || null,
                            stock: prod.stock || 0,
                            status: prodStatus,
                            cashPrice: baseCash,
                            listPrice: pListPrice,
                            compareAtPrice: hasCompareDiscount ? rawCmp : null,
                            hasActiveDiscount,
                            discountLabel,
                            unitCost: baseCost,
                            profitUsd,
                            marginPct,
                            isBelowCost,
                            baseCashPrice: baseCash,
                            basePenalty,
                            baseCompareAt,
                            baseCost,
                            wholesaleActive: wActive,
                            wholesaleMinQty: wMinQty,
                            wholesaleDiscountPct: wDiscountPct,
                            overridePrice: null,
                            overridePenalty: null,
                            overrideCompareAt: null,
                            overrideCost: null,
                            isTaxExempt: isExempt,
                            isFeatured: isFeat,
                            displayOrder: dOrder,
                            requiresShipping: reqShipping,
                            hasModifiers: Boolean(prod.product_modifier_groups && prod.product_modifier_groups.length > 0)
                        })
                    }
                })

                setItems(flatInventory)
            } catch (error) { console.error(error) } finally { setLoading(false) }
        }
        fetchInventory()
    }, [supabase])

    const handleStockChange = (id: string, newVal: string) => {
        if (newVal === '') { setPendingChanges(prev => ({ ...prev, [id]: '' })); return }
        const val = parseInt(newVal)
        if (isNaN(val) || val < 0) return
        setPendingChanges(prev => ({ ...prev, [id]: val }))
    }

    const saveStock = async (row: InventoryItem) => {
        const pendingVal = pendingChanges[row.rowId]
        if (pendingVal === undefined) return
        const newStock = pendingVal === '' ? 0 : pendingVal
        setSavingButtons(prev => ({ ...prev, [row.rowId]: true }))
        try {
            if (row.variantId) {
                const { error } = await supabase.from('product_variants').update({ stock: newStock }).eq('id', row.variantId)
                if (error) throw error
            } else {
                const { error } = await supabase.from('products').update({ stock: newStock }).eq('id', row.productId)
                if (error) throw error
            }

            setItems(prev => prev.map(item => item.rowId === row.rowId ? { ...item, stock: newStock } : item))
            await revalidateStoreCache()

            if (newStock <= 3 && storeId) {
                const isGenericColor = !row.color || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(row.color.trim().toLowerCase());
                const isGenericSize = !row.size || ['única', 'unica', 'u'].includes(row.size.trim().toLowerCase());
                const cleanVariantName = !row.variantId ? null
                    : (isGenericColor && !isGenericSize) ? `Talla ${row.size}`
                        : (!isGenericColor && isGenericSize) ? row.color
                            : `${row.color} / Talla ${row.size}`;

                checkAndTriggerStockAlert({
                    storeId,
                    productId: Number(row.productId),
                    productName: row.name,
                    newStock,
                    variantName: cleanVariantName
                }).catch(err => console.error("Error al disparar alerta de stock:", err));
            }

            const remaining = { ...pendingChanges }
            delete remaining[row.rowId]
            setPendingChanges(remaining)

            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 1500,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            })
            Toast.fire({ icon: 'success', title: 'Stock Sincronizado' })
        } catch (error) {
            Swal.fire({ title: 'Error', text: 'No se pudo actualizar el inventario.', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
        } finally {
            setSavingButtons(prev => ({ ...prev, [row.rowId]: false }))
        }
    }

    const toggleTaxExempt = async (productId: string, currentStatus: boolean) => {
        const newStatus = !currentStatus
        setItems(prev => prev.map(item => item.productId === productId ? { ...item, isTaxExempt: newStatus } : item))

        try {
            const { error } = await supabase.from('products').update({ is_tax_exempt: newStatus }).eq('id', productId)
            if (error) throw error

            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 2000,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            })
            Toast.fire({ icon: 'success', title: newStatus ? 'Producto Exento de IVA' : 'IVA Activado' })
        } catch (error) {
            setItems(prev => prev.map(item => item.productId === productId ? { ...item, isTaxExempt: currentStatus } : item))
            Swal.fire({ title: 'Error', text: 'No se pudo actualizar la configuración fiscal.', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
        }
    }

    const toggleFeatured = async (productId: string, currentStatus: boolean) => {
        const newStatus = !currentStatus
        setItems(prev => prev.map(item => item.productId === productId ? { ...item, isFeatured: newStatus } : item))

        try {
            const { error } = await supabase.from('products').update({ is_featured: newStatus }).eq('id', productId)
            if (error) throw error
            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 2000,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            })
            Toast.fire({ icon: 'success', title: newStatus ? 'Fijado en Lo Más Vendido' : 'Removido de Lo Más Vendido' })
        } catch (error) {
            setItems(prev => prev.map(item => item.productId === productId ? { ...item, isFeatured: currentStatus } : item))
            Swal.fire({ title: 'Error', text: 'No se pudo actualizar el estado de exhibición.', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
        }
    }

    const toggleRequiresShipping = async (productId: string, currentStatus: boolean) => {
        const newStatus = !currentStatus;
        setItems(prev => prev.map(item => item.productId === productId ? { ...item, requiresShipping: newStatus } : item));

        try {
            const { error } = await supabase.from('products').update({ requires_shipping: newStatus }).eq('id', productId);
            if (error) throw error;

            await revalidateStoreCache();
            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 2000,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            });
            Toast.fire({ icon: 'success', title: newStatus ? 'Logística: Producto Físico' : 'Logística: Servicio/Digital' });
        } catch (error) {
            setItems(prev => prev.map(item => item.productId === productId ? { ...item, requiresShipping: currentStatus } : item));
            Swal.fire({ title: 'Error', text: 'No se pudo actualizar el tipo de logística.', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
        }
    }

    const [visibilityModalTarget, setVisibilityModalTarget] = useState<InventoryItem | null>(null)
    const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false)

    const confirmToggleProductStatus = async () => {
        if (!visibilityModalTarget) return;
        const { productId, status: currentStatus } = visibilityModalTarget;
        const newStatus: 'active' | 'draft' = currentStatus === 'active' ? 'draft' : 'active';

        setIsUpdatingVisibility(true);
        try {
            const { error } = await supabase.from('products').update({ status: newStatus }).eq('id', productId);
            if (error) throw error;

            setItems(prev => prev.map(item => item.productId === productId ? { ...item, status: newStatus } : item));
            await revalidateStoreCache();

            setVisibilityModalTarget(null);

            const Toast = Swal.mixin({
                toast: true, position: 'top-end', showConfirmButton: false, timer: 2200,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            });
            Toast.fire({
                icon: 'success',
                title: newStatus === 'active' ? 'Producto publicado en la Vitrina' : 'Producto ocultado en Borradores'
            });
        } catch (error) {
            Swal.fire({ title: 'Error', text: 'No se pudo cambiar la visibilidad del producto.', icon: 'error', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } });
        } finally {
            setIsUpdatingVisibility(false);
        }
    };

    // Conjuntos O(1) de todos los productos vinculados a cualquier campaña o colección
    const allCampaignProductIds = useMemo(() => {
        const set = new Set<string>();
        campaignsList.forEach(c => c.productIds.forEach(pid => set.add(pid)));
        return set;
    }, [campaignsList]);

    const allCollectionProductIds = useMemo(() => {
        const set = new Set<string>();
        collectionsList.forEach(c => c.productIds.forEach(pid => set.add(pid)));
        return set;
    }, [collectionsList]);

    const activeCampaignObj = useMemo(() => {
        if (selectedCampaignId === 'ALL') return null;
        return campaignsList.find(c => c.id === selectedCampaignId) || null;
    }, [campaignsList, selectedCampaignId]);

    const activeCollectionObj = useMemo(() => {
        if (selectedCollectionId === 'ALL') return null;
        return collectionsList.find(c => c.id === selectedCollectionId) || null;
    }, [collectionsList, selectedCollectionId]);

    // Bloqueo de scroll de fondo cuando cualquier modal está abierto
    const isAnyModalOpen = Boolean(isReordering || visibilityModalTarget || selectorModalType || isCategoryMenuOpen || pricingModalTarget || shareModalTarget);

    // Construye el payload completo del producto y todas sus variantes desde la memoria RAM en 0ms
    const activePricingProductPayload = useMemo<QuickPricingProductPayload | null>(() => {
        if (!pricingModalTarget) return null
        const siblingRows = items.filter(i => String(i.productId) === String(pricingModalTarget.productId))
        if (siblingRows.length === 0) return null

        const first = siblingRows[0]
        const hasVars = siblingRows.some(r => r.variantId !== null)

        const variantsList = hasVars
            ? siblingRows
                .filter(r => r.variantId !== null)
                .map(r => ({
                    variantId: String(r.variantId),
                    color: r.color,
                    hex: r.hex,
                    size: r.size,
                    sku: r.sku,
                    stock: r.stock,
                    image: r.image,
                    overridePrice: r.overridePrice,
                    overridePenalty: r.overridePenalty,
                    overrideCompareAt: r.overrideCompareAt,
                    overrideCost: r.overrideCost
                }))
            : []

        return {
            productId: String(first.productId),
            name: first.name,
            category: first.category,
            image: first.image,
            basePrice: first.baseCashPrice,
            basePenalty: first.basePenalty,
            baseCompareAt: first.baseCompareAt,
            baseCost: first.baseCost,
            isTaxExempt: first.isTaxExempt,
            wholesaleActive: first.wholesaleActive,
            wholesaleMinQty: first.wholesaleMinQty,
            wholesaleDiscountPct: first.wholesaleDiscountPct,
            variants: variantsList,
            activeCampaign: productActiveCampaignMap[String(first.productId)] || null
        }
    }, [pricingModalTarget, items, productActiveCampaignMap])

    const handleQuickPricingSaved = (result: QuickPricingSaveResult) => {
        const globalWholesalePct = pricingStoreContext?.wholesaleConfig?.active
            ? Number(pricingStoreContext.wholesaleConfig.discount_percentage || 0)
            : 0
        const activeCamp = productActiveCampaignMap[String(result.productId)]
        const campEffPct = activeCamp
            ? (activeCamp.promo_type === 'percentage'
                ? Number(activeCamp.discount_percentage || 0)
                : (Number(activeCamp.bogo_buy) > 0 ? ((Number(activeCamp.bogo_buy) - Number(activeCamp.bogo_pay)) / Number(activeCamp.bogo_buy)) * 100 : 0))
            : 0
        const campLabel = activeCamp
            ? (activeCamp.promo_type === 'percentage'
                ? `-${Number(activeCamp.discount_percentage)}% (${activeCamp.title})`
                : `${activeCamp.bogo_buy}x${activeCamp.bogo_pay} (${activeCamp.title})`)
            : null

        const wholesalePct = result.wholesaleActive ? result.wholesaleDiscountPct : globalWholesalePct
        const maxActiveDiscPct = Math.max(campEffPct, wholesalePct)

        const variantMap = new Map(result.updatedVariants.map(v => [String(v.variantId), v]))

        setItems(prev =>
            prev.map(item => {
                if (String(item.productId) !== String(result.productId)) return item

                const vNode = item.variantId ? variantMap.get(String(item.variantId)) : null
                const ovPrice = vNode ? vNode.overridePrice : null
                const ovPenalty = vNode ? vNode.overridePenalty : null
                const ovCompare = vNode ? vNode.overrideCompareAt : null
                const ovCost = vNode ? vNode.overrideCost : null

                const effCash = ovPrice !== null && ovPrice > 0 ? ovPrice : result.basePrice
                const effPenalty = ovPenalty !== null ? ovPenalty : result.basePenalty
                const effCompare = ovCompare !== null && ovCompare > 0 ? ovCompare : (result.baseCompareAt || 0)
                const effCost = ovCost !== null && ovCost > 0 ? ovCost : result.baseCost

                const effList = Number((effCash + effPenalty).toFixed(2))
                const hasCompareDisc = effCompare > effList && effList > 0
                const comparePct = hasCompareDisc ? Math.round(((effCompare - effList) / effCompare) * 100) : 0
                const hasActiveDiscount = hasCompareDisc || Boolean(campLabel)
                const discountLabel = campLabel || (hasCompareDisc ? `-${comparePct}%` : null)

                const netEffectiveCash = Number((effCash * (1 - maxActiveDiscPct / 100)).toFixed(2))
                const profitUsd = effCost !== null ? Number((effCash - effCost).toFixed(2)) : null
                const marginPct = effCost !== null && effCash > 0
                    ? Number((((effCash - effCost) / effCash) * 100).toFixed(1))
                    : null
                const isBelowCost = effCost !== null && (effCash < effCost || netEffectiveCash < effCost)

                return {
                    ...item,
                    cashPrice: effCash,
                    listPrice: effList,
                    compareAtPrice: hasCompareDisc ? effCompare : null,
                    hasActiveDiscount,
                    discountLabel,
                    unitCost: effCost,
                    profitUsd,
                    marginPct,
                    isBelowCost,
                    baseCashPrice: result.basePrice,
                    basePenalty: result.basePenalty,
                    baseCompareAt: result.baseCompareAt,
                    baseCost: result.baseCost,
                    wholesaleActive: result.wholesaleActive,
                    wholesaleDiscountPct: result.wholesaleDiscountPct,
                    overridePrice: ovPrice,
                    overridePenalty: ovPenalty,
                    overrideCompareAt: ovCompare,
                    overrideCost: ovCost
                }
            })
        )

        setPricingModalTarget(null)
        setRecentlyEditedProductId(String(result.productId))
        setTimeout(() => setRecentlyEditedProductId(null), 3500)

        const Toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 2000,
            customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
        })
        Toast.fire({ icon: 'success', title: 'Precios y margen sincronizados' })
    }


    useEffect(() => {
        if (isAnyModalOpen) {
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
    }, [isAnyModalOpen]);

    // Directorio Suizo de Categorías extraído en vivo del inventario
    const categoriesDirectory = useMemo(() => {
        const map = new Map<string, { name: string; rowCount: number; productIds: Set<string>; outCount: number }>();

        items.forEach(item => {
            const rawCat = (item.category || '').trim();
            if (!rawCat) return;
            const normalized = rawCat.charAt(0).toUpperCase() + rawCat.slice(1);
            const key = normalized.toLowerCase();

            if (!map.has(key)) {
                map.set(key, { name: normalized, rowCount: 0, productIds: new Set(), outCount: 0 });
            }
            const entry = map.get(key)!;
            entry.rowCount += 1;
            entry.productIds.add(String(item.productId));
            if (item.stock === 0) entry.outCount += 1;
        });

        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [items]);

    const filteredItems = useMemo(() => {
        const term = search.toLowerCase().trim();
        const activeCatLower = selectedCategory !== 'ALL' ? selectedCategory.toLowerCase().trim() : null;

        const baseFiltered = items.filter(item => {
            const textMatch =
                !term ||
                item.name.toLowerCase().includes(term) ||
                item.color.toLowerCase().includes(term) ||
                item.size.toLowerCase().includes(term) ||
                (item.sku && item.sku.toLowerCase().includes(term)) ||
                (item.category && item.category.toLowerCase().includes(term));

            const categoryMatch = !activeCatLower || (item.category && item.category.toLowerCase().trim() === activeCatLower);

            const pidStr = String(item.productId);
            let statusMatch = true;

            if (filterStatus === 'active') statusMatch = item.status === 'active';
            else if (filterStatus === 'draft') statusMatch = item.status === 'draft';
            else if (filterStatus === 'featured') statusMatch = item.isFeatured === true;
            else if (filterStatus === 'discounted') statusMatch = item.hasActiveDiscount === true;
            else if (filterStatus === 'below_cost') statusMatch = item.isBelowCost === true;
            else if (filterStatus === 'campaign') {
                statusMatch = activeCampaignObj
                    ? activeCampaignObj.productIds.has(pidStr)
                    : allCampaignProductIds.has(pidStr);
            } else if (filterStatus === 'collection') {
                statusMatch = activeCollectionObj
                    ? activeCollectionObj.productIds.has(pidStr)
                    : allCollectionProductIds.has(pidStr);
            } else if (filterStatus === 'low') statusMatch = item.stock > 0 && item.stock <= 3;
            else if (filterStatus === 'out') statusMatch = item.stock === 0;

            return textMatch && categoryMatch && statusMatch;
        });

        if (sortBy === 'recent') return baseFiltered;

        return [...baseFiltered].sort((a, b) => {
            if (sortBy === 'price_asc') return a.listPrice - b.listPrice;
            if (sortBy === 'price_desc') return b.listPrice - a.listPrice;
            if (sortBy === 'margin_asc') return (a.marginPct ?? 9999) - (b.marginPct ?? 9999);
            if (sortBy === 'margin_desc') return (b.marginPct ?? -9999) - (a.marginPct ?? -9999);
            if (sortBy === 'stock_asc') return a.stock - b.stock;
            if (sortBy === 'stock_desc') return b.stock - a.stock;
            return 0;
        });
    }, [items, search, selectedCategory, filterStatus, sortBy, activeCampaignObj, activeCollectionObj, allCampaignProductIds, allCollectionProductIds]);

    const stats = useMemo(() => ({
        total: items.length,
        active: items.filter(i => i.status === 'active').length,
        draft: items.filter(i => i.status === 'draft').length,
        featured: items.filter(i => i.isFeatured).length,
        discounted: items.filter(i => i.hasActiveDiscount).length,
        belowCost: items.filter(i => i.isBelowCost).length,
        campaignRows: activeCampaignObj
            ? items.filter(i => activeCampaignObj.productIds.has(String(i.productId))).length
            : items.filter(i => allCampaignProductIds.has(String(i.productId))).length,
        collectionRows: activeCollectionObj
            ? items.filter(i => activeCollectionObj.productIds.has(String(i.productId))).length
            : items.filter(i => allCollectionProductIds.has(String(i.productId))).length,
        low: items.filter(i => i.stock > 0 && i.stock <= 3).length,
        out: items.filter(i => i.stock === 0).length
    }), [items, activeCampaignObj, activeCollectionObj, allCampaignProductIds, allCollectionProductIds]);

    // 1. SENSOR DE SCROLL HORIZONTAL DE LA TABLA (Activa la miniatura flotante a 120 FPS vía atributo DOM sin re-renderizar filas)
    const tableScrollRef = useRef<HTMLDivElement>(null)
    const [isScrolledToEnd, setIsScrolledToEnd] = useState(false)
    const [isScrollable, setIsScrollable] = useState(false)

    const checkScroll = () => {
        const el = tableScrollRef.current
        if (!el) return
        const { scrollLeft, scrollWidth, clientWidth } = el
        const canScroll = scrollWidth > clientWidth
        const atEnd = Math.ceil(scrollLeft + clientWidth) >= scrollWidth - 5

        setIsScrollable(prev => (prev === canScroll ? prev : canScroll))
        setIsScrolledToEnd(prev => (prev === atEnd ? prev : atEnd))

        // 🚀 ATRIBUTO DOM DIRECTO: Muestra la miniatura flotante en el instante exacto en que la 1ra columna se oculta (scrollLeft >= 145px)
        const isFirstColHidden = scrollLeft >= 145
        const currentAttr = el.getAttribute('data-first-col-hidden') === 'true'
        if (currentAttr !== isFirstColHidden) {
            el.setAttribute('data-first-col-hidden', isFirstColHidden ? 'true' : 'false')
        }
    }

    const scrollRight = (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        if (tableScrollRef.current) {
            tableScrollRef.current.scrollBy({ left: 180, behavior: 'smooth' })
        }
    }

    // 2. SENSOR DE DESVANECIDO LATERAL DEL RIEL DE FILTROS (Mobile & Desktop)
    const filterRailRef = useRef<HTMLDivElement>(null)
    const [filterMaskState, setFilterMaskState] = useState<'none' | 'left' | 'right' | 'both'>('none')

    const checkFilterRailScroll = () => {
        const el = filterRailRef.current
        if (!el) return
        const { scrollLeft, scrollWidth, clientWidth } = el
        const canLeft = scrollLeft > 6
        const canRight = Math.ceil(scrollLeft + clientWidth) < scrollWidth - 6
        const nextMask = canLeft && canRight ? 'both' : canLeft ? 'left' : canRight ? 'right' : 'none'
        setFilterMaskState(prev => (prev === nextMask ? prev : nextMask))
    }

    const filterRailMaskStyle = useMemo((): React.CSSProperties => {
        if (filterMaskState === 'none') return {}
        const leftStop = filterMaskState === 'left' || filterMaskState === 'both' ? 'transparent 0px, #000 28px' : '#000 0px'
        const rightStop = filterMaskState === 'right' || filterMaskState === 'both' ? '#000 calc(100% - 28px), transparent 100%' : '#000 100%'
        const gradient = `linear-gradient(to right, ${leftStop}, ${rightStop})`
        return { WebkitMaskImage: gradient, maskImage: gradient }
    }, [filterMaskState])

    useEffect(() => {
        checkScroll()
        checkFilterRailScroll()
        const handleResize = () => {
            checkScroll()
            checkFilterRailScroll()
        }
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [filteredItems])

    // 3. SENSOR UNIVERSAL DE SCROLL VERTICAL (Fase de Captura: detecta scroll en window o en contenedores internos del Admin Layout)
    const [showScrollTop, setShowScrollTop] = useState(false)
    const verticalScrollerRef = useRef<HTMLElement | Window | null>(null)
    const lastKnownScrollTopRef = useRef<number>(0)

    useEffect(() => {
        let ticking = false

        const handleAnyScroll = (e: Event) => {
            const target = e.target
            // Ignoramos los scrolls horizontales internos de la tabla y del riel de filtros
            if (target === tableScrollRef.current || target === filterRailRef.current) return

            if (!ticking) {
                window.requestAnimationFrame(() => {
                    let currentY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0

                    if (target && target !== document && target !== window && 'scrollTop' in (target as HTMLElement)) {
                        const el = target as HTMLElement
                        if (el.scrollTop > currentY) {
                            currentY = el.scrollTop
                            verticalScrollerRef.current = el
                        }
                    } else {
                        verticalScrollerRef.current = window
                    }

                    lastKnownScrollTopRef.current = currentY
                    const shouldShow = currentY > 240
                    setShowScrollTop(prev => (prev === shouldShow ? prev : shouldShow))
                    ticking = false
                })
                ticking = true
            }
        }

        window.addEventListener('scroll', handleAnyScroll, { capture: true, passive: true })
        return () => window.removeEventListener('scroll', handleAnyScroll, { capture: true })
    }, [])

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        document.documentElement.scrollTo({ top: 0, behavior: 'smooth' })
        if (verticalScrollerRef.current && verticalScrollerRef.current !== window && 'scrollTo' in verticalScrollerRef.current) {
            (verticalScrollerRef.current as HTMLElement).scrollTo({ top: 0, behavior: 'smooth' })
        }
    }

    // 4. GUARDADO Y RESTAURACIÓN EXACTA DE POSICIÓN AL EDITAR UN PRODUCTO
    const recordInventoryReturnPoint = (productId: string, rowId: string) => {
        try {
            sessionStorage.setItem('pz_inv_return_snapshot', JSON.stringify({
                productId: String(productId),
                rowId: String(rowId),
                scrollTop: lastKnownScrollTopRef.current || window.scrollY || document.documentElement.scrollTop || 0,
                timestamp: Date.now()
            }))
        } catch { }
    }

    const hasRestoredScrollRef = useRef(false)

    useEffect(() => {
        if (loading || items.length === 0 || hasRestoredScrollRef.current) return
        hasRestoredScrollRef.current = true

        const rawSnapshot = sessionStorage.getItem('pz_inv_return_snapshot')
        if (!rawSnapshot) return

        try {
            const snapshot = JSON.parse(rawSnapshot)
            sessionStorage.removeItem('pz_inv_return_snapshot')

            // Solo restauramos si la edición ocurrió en los últimos 30 minutos
            if (!snapshot.timestamp || Date.now() - snapshot.timestamp > 30 * 60 * 1000) return

            setRecentlyEditedProductId(String(snapshot.productId))
            setTimeout(() => {
                setRecentlyEditedProductId(null)
            }, 4000)

            // Esperamos dos frames para garantizar que la tabla filtrada y sus alturas estén 100% pintadas en el DOM
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    const targetRow =
                        document.getElementById(`inv-row-${snapshot.rowId}`) ||
                        document.querySelector(`[data-product-id="${snapshot.productId}"]`)

                    if (targetRow) {
                        targetRow.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'center' })
                    } else if (typeof snapshot.scrollTop === 'number' && snapshot.scrollTop > 0) {
                        // Fallback si el producto cambió de estado y salió del filtro actual: va a la misma altura para ver el siguiente producto
                        window.scrollTo({ top: snapshot.scrollTop, behavior: 'instant' as ScrollBehavior })
                        if (verticalScrollerRef.current && verticalScrollerRef.current !== window && 'scrollTo' in verticalScrollerRef.current) {
                            (verticalScrollerRef.current as HTMLElement).scrollTo({ top: snapshot.scrollTop, behavior: 'instant' as ScrollBehavior })
                        }
                    }
                })
            })
        } catch { }
    }, [loading, items.length])

    return (
        <div className="min-h-screen bg-[#FAFAFB] pb-28 font-sans text-neutral-950 flex flex-col antialiased selection:bg-neutral-950 selection:text-white">

            {/* 1. LIENZO PRINCIPAL EDITORIAL (Misma arquitectura madura que /admin/wholesale) */}
            <div className="w-full max-w-[100vw] flex-1 relative">
                <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 md:pt-8 space-y-7">

                    {/* CABECERA EDITORIAL + COMANDO PRINCIPAL (CERO CAJAS ENVOLVENTES) */}
                    <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 lg:gap-6">
                        <div className="space-y-3 min-w-0">
                            <div className="flex items-center gap-3 flex-wrap">
                                <Link
                                    href="/admin"
                                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white border border-neutral-200/80 hover:border-neutral-400 text-[11px] font-medium text-neutral-600 hover:text-neutral-950 transition-colors"
                                >
                                    <ArrowLeft size={12} strokeWidth={1.75} />
                                    <span>Panel</span>
                                </Link>

                                <span className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                                    <span className="tabular-nums">{stats.active} en vitrina</span>
                                    {stats.draft > 0 && (
                                        <>
                                            <span>·</span>
                                            <span className="tabular-nums">{stats.draft} borradores</span>
                                        </>
                                    )}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3">
                                <h1 className="text-3xl sm:text-[34px] font-medium tracking-[-0.035em] text-neutral-950 leading-none truncate">
                                    {isRestaurant ? 'Menú e Inventario' : 'Inventario'}
                                </h1>

                                {/* Acciones compactas Mobile: SKUs + Menú de Categorías (3 rayas) */}
                                <div className="flex md:hidden items-center gap-2 shrink-0">
                                    {!isRestaurant && (
                                        <Link
                                            href="/admin/inventory/skus"
                                            className="h-10 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
                                        >
                                            <Barcode size={14} strokeWidth={1.75} className="text-neutral-500" />
                                            <span>SKUs</span>
                                        </Link>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => setIsCategoryMenuOpen(true)}
                                        aria-label="Abrir categorías"
                                        title="Filtrar por categoría"
                                        className={`relative w-10 h-10 rounded-full border flex flex-col items-center justify-center gap-[3.5px] transition-all active:scale-95 cursor-pointer shrink-0 ${selectedCategory !== 'ALL'
                                            ? 'bg-neutral-950 border-neutral-950 text-white'
                                            : 'bg-white border-neutral-200/90 text-neutral-900 hover:border-neutral-400'
                                            }`}
                                    >
                                        <span className="w-4 h-[1.5px] bg-current rounded-full" />
                                        <span className="w-4 h-[1.5px] bg-current rounded-full" />
                                        <span className="w-4 h-[1.5px] bg-current rounded-full" />
                                        {selectedCategory !== 'ALL' && (
                                            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-neutral-950 ring-2 ring-[#FAFAFB]" />
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* BOTONES ESCULTÓRICOS DE ALTA JERARQUÍA (En móvil: 2 botones simétricos 50/50) */}
                        <div className="flex items-center gap-2.5 shrink-0">
                            <Link
                                href="/admin/product/new"
                                className="group h-11 px-5 sm:px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] shadow-[0_1px_2px_rgba(0,0,0,0.08)] flex-1 sm:flex-none whitespace-nowrap"
                            >
                                <Plus size={15} strokeWidth={2} />
                                <span>{isRestaurant ? 'Nuevo plato' : 'Nuevo producto'}</span>
                            </Link>

                            {items.length > 1 && (
                                <button
                                    type="button"
                                    onClick={openReorderModal}
                                    className="h-11 px-4 sm:px-5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-900 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer flex-1 sm:flex-none whitespace-nowrap"
                                >
                                    <GripVertical size={14} strokeWidth={1.75} className="text-neutral-500" />
                                    <span>Ordenar vitrina</span>
                                </button>
                            )}

                            {!isRestaurant && (
                                <Link
                                    href="/admin/inventory/skus"
                                    className="hidden md:inline-flex h-11 px-4.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-700 hover:text-neutral-950 text-[13px] font-medium items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] whitespace-nowrap"
                                >
                                    <Barcode size={15} strokeWidth={1.75} className="text-neutral-500" />
                                    <span>SKUs</span>
                                </Link>
                            )}

                            <button
                                type="button"
                                onClick={() => setIsCategoryMenuOpen(true)}
                                className={`hidden md:inline-flex h-11 px-4.5 rounded-full border text-[13px] font-medium items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer whitespace-nowrap ${selectedCategory !== 'ALL'
                                    ? 'bg-neutral-950 border-neutral-950 text-white'
                                    : 'bg-white hover:bg-neutral-50 border-neutral-200/90 hover:border-neutral-950 text-neutral-700 hover:text-neutral-950'
                                    }`}
                            >
                                <span>{selectedCategory !== 'ALL' ? selectedCategory : 'Categorías'}</span>
                            </button>
                        </div>
                    </header>
                    {/* 2. CINTA DE TELEMETRÍA ABIERTA (SIN CAJAS — LÍNEAS CAPILARES CLICKEABLES) */}
                    <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-neutral-200/70 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/70">
                        <button
                            type="button"
                            onClick={() => setFilterStatus('all')}
                            className="py-5 pr-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Total Referencias
                            </span>
                            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
                                {stats.total}
                                <span className="text-xs font-normal text-neutral-400 ml-2">
                                    · {stats.active} activas
                                </span>
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('out')}
                            className="py-5 pl-4 lg:px-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Agotados
                            </span>
                            <p className={`text-xl sm:text-2xl font-medium tracking-[-0.025em] mt-1.5 tabular-nums flex items-center gap-2 group-hover:translate-x-0.5 transition-transform ${stats.out > 0 ? 'text-rose-600' : 'text-neutral-950'}`}>
                                {stats.out > 0 && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />}
                                <span>{stats.out}</span>
                                <span className="text-xs font-normal text-neutral-400">
                                    sin stock
                                </span>
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('low')}
                            className="py-5 pr-6 lg:px-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Stock Crítico
                            </span>
                            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums flex items-center gap-2 group-hover:translate-x-0.5 transition-transform">
                                {stats.low > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
                                <span>{stats.low}</span>
                                <span className="text-xs font-normal text-neutral-400">
                                    ≤ 3 und
                                </span>
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus(stats.belowCost > 0 ? 'below_cost' : 'featured')}
                            className="py-5 pl-4 lg:pl-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                {stats.belowCost > 0 ? 'Alerta de Margen' : 'Destacados'}
                            </span>
                            <p className={`text-xl sm:text-2xl font-medium tracking-[-0.025em] mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform ${stats.belowCost > 0 ? 'text-rose-600' : 'text-neutral-950'}`}>
                                {stats.belowCost > 0 ? (
                                    <>
                                        {stats.belowCost}
                                        <span className="text-xs font-normal text-rose-500/80 ml-2">bajo costo</span>
                                    </>
                                ) : (
                                    <>
                                        {stats.featured}
                                        {stats.discounted > 0 && (
                                            <span className="text-xs font-normal text-neutral-400 ml-2">
                                                · {stats.discounted} en oferta
                                            </span>
                                        )}
                                    </>
                                )}
                            </p>
                        </button>
                    </section>

                    {/* TOGGLE GLOBAL DE IVA (Sin modificar lógica) */}
                    {storeId && fiscalProfile && fiscalProfile !== 'informal' && !loading && (
                        <TaxCatalogToggle
                            storeId={storeId}
                            initialState={showTaxInCatalog}
                            fiscalProfile={fiscalProfile}
                        />
                    )}

                    {/* 3. BARRA DE CONTROLES ABIERTA (SIN CAJAS ANIDADAS) */}
                    <div className="space-y-4">
                      <div className="flex flex-row items-center justify-between gap-2 sm:gap-3">
                            {/* Buscador Pill */}
                            <div className="relative group flex-1 sm:max-w-md min-w-0">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-neutral-950 transition-colors" size={14} strokeWidth={1.75} />
                                <input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={isRestaurant ? "Filtrar plato, categoría o SKU..." : "Filtrar producto, SKU, talla o color..."}
                                    className="w-full h-10 bg-white border border-neutral-200/80 hover:border-neutral-300 focus:border-neutral-950 rounded-full pl-9 pr-9 text-xs font-normal text-neutral-950 placeholder:text-neutral-400 outline-none transition-colors"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch('')}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-950 transition-colors cursor-pointer"
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </div>

                            {/* Selector de Ordenamiento: Circular compacto (40px) al lado en Mobile · Pill completo en Desktop */}
                            <div ref={sortDropdownRef} className="relative shrink-0 z-20">
                                {(() => {
                                    const activeSort = INVENTORY_SORT_OPTIONS.find(o => o.value === sortBy) || INVENTORY_SORT_OPTIONS[0];
                                    const isCustomSort = sortBy !== 'recent';

                                    return (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => setIsSortOpen(prev => !prev)}
                                                aria-label={`Ordenar: ${activeSort.label}`}
                                                title={`Orden: ${activeSort.label}`}
                                                className={`relative h-10 w-10 sm:w-auto sm:px-4 rounded-full border bg-white text-xs flex items-center justify-center sm:justify-between gap-2 transition-all cursor-pointer active:scale-[0.96] ${isCustomSort || isSortOpen
                                                    ? 'border-neutral-950 text-neutral-950'
                                                    : 'border-neutral-200/80 hover:border-neutral-400 text-neutral-700'
                                                    }`}
                                            >
                                                <ArrowUpDown size={14} strokeWidth={1.75} className={isCustomSort ? 'text-neutral-950' : 'text-neutral-500'} />
                                                <span className="text-neutral-400 font-normal hidden sm:inline">Orden:</span>
                                                <span className="font-medium text-neutral-950 whitespace-nowrap hidden sm:inline">
                                                    {activeSort.label}
                                                </span>
                                                <ChevronDown
                                                    size={13}
                                                    className={`hidden sm:block text-neutral-400 transition-transform duration-200 ${isSortOpen ? 'rotate-180 text-neutral-950' : ''}`}
                                                />
                                                {isCustomSort && (
                                                    <span className="sm:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-neutral-950 ring-2 ring-[#FAFAFB]" />
                                                )}
                                            </button>

                                            <AnimatePresence>
                                                {isSortOpen && (
                                                    <motion.div
                                                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                                        className="absolute right-0 mt-2 w-56 bg-white border border-neutral-200/80 rounded-2xl p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.08)] z-30"
                                                    >
                                                        <div className="px-3 py-1.5 border-b border-neutral-100 mb-1">
                                                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                                Ordenar por
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-col gap-0.5">
                                                            {INVENTORY_SORT_OPTIONS.map(option => {
                                                                const isSelected = sortBy === option.value;
                                                                return (
                                                                    <button
                                                                        key={option.value}
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setSortBy(option.value);
                                                                            setIsSortOpen(false);
                                                                        }}
                                                                        className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                                                            ? 'bg-neutral-950 text-white font-medium'
                                                                            : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100/70 font-normal'
                                                                            }`}
                                                                    >
                                                                        <span>{option.label}</span>
                                                                        {isSelected && <Check size={13} strokeWidth={2} />}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Riel de Filtros Abierto (Sin Caja Gris) */}
                        <div className="relative w-full">
                            <div
                                ref={filterRailRef}
                                onScroll={checkFilterRailScroll}
                                style={filterRailMaskStyle}
                                className="flex overflow-x-auto no-scrollbar w-full gap-1.5 items-center py-0.5"
                            >
                                {[
                                    { id: 'all', label: 'Todo', count: stats.total, isModalTrigger: false },
                                    { id: 'active', label: 'En vitrina', count: stats.active, isModalTrigger: false },
                                    { id: 'draft', label: 'Borradores', count: stats.draft, isModalTrigger: false },
                                    { id: 'featured', label: 'Destacados', count: stats.featured, isModalTrigger: false },
                                    { id: 'discounted', label: 'En oferta', count: stats.discounted, isModalTrigger: false },
                                    ...(stats.belowCost > 0
                                        ? [{ id: 'below_cost', label: 'Bajo costo', count: stats.belowCost, isModalTrigger: false }]
                                        : []),
                                    {
                                        id: 'campaign',
                                        label: filterStatus === 'campaign'
                                            ? (activeCampaignObj ? activeCampaignObj.title : 'Campañas')
                                            : 'Campañas',
                                        count: stats.campaignRows,
                                        isModalTrigger: true
                                    },
                                    {
                                        id: 'collection',
                                        label: filterStatus === 'collection'
                                            ? (activeCollectionObj ? activeCollectionObj.name : 'Colecciones')
                                            : 'Colecciones',
                                        count: stats.collectionRows,
                                        isModalTrigger: true
                                    },
                                    { id: 'low', label: 'Stock bajo', count: stats.low, isModalTrigger: false },
                                    { id: 'out', label: 'Agotados', count: stats.out, isModalTrigger: false }
                                ].map(tab => {
                                    const isActive = filterStatus === tab.id;
                                    const isDangerTab = tab.id === 'below_cost' || (tab.id === 'out' && tab.count > 0 && isActive);
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => {
                                                if (tab.id === 'campaign') {
                                                    setSelectorModalType('campaign');
                                                } else if (tab.id === 'collection') {
                                                    setSelectorModalType('collection');
                                                } else {
                                                    setFilterStatus(tab.id as InventoryFilterStatus);
                                                }
                                            }}
                                            className={`shrink-0 h-8 px-3.5 rounded-full text-xs transition-all whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${isActive
                                                ? isDangerTab
                                                    ? 'bg-rose-600 text-white font-medium'
                                                    : 'bg-neutral-950 text-white font-medium'
                                                : tab.id === 'below_cost'
                                                    ? 'bg-rose-50/80 text-rose-700 hover:bg-rose-100/70 font-medium'
                                                    : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
                                                }`}
                                        >
                                            <span className="max-w-[150px] truncate">{tab.label}</span>
                                            {tab.isModalTrigger && (
                                                <ChevronDown size={11} className={isActive ? 'text-white/70 -ml-0.5' : 'text-neutral-400 -ml-0.5'} />
                                            )}
                                            <span className={`font-mono text-[10px] tabular-nums ${isActive
                                                ? 'text-white/70'
                                                : tab.id === 'below_cost'
                                                    ? 'text-rose-600'
                                                    : 'text-neutral-400'
                                                }`}>
                                                {tab.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Indicadores Contextuales Limpios (Línea abierta sin caja pesada) */}
                        <AnimatePresence>
                            {(filterStatus === 'campaign' || filterStatus === 'collection' || selectedCategory !== 'ALL') && (
                                <motion.div
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    transition={{ duration: 0.16 }}
                                    className="flex flex-wrap items-center gap-2 pt-1"
                                >
                                    {(filterStatus === 'campaign' || filterStatus === 'collection') && (
                                        <div className="inline-flex items-center gap-2 h-8 pl-3.5 pr-2 rounded-full bg-white border border-neutral-200/80 text-xs">
                                            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                                {filterStatus === 'campaign' ? 'Campaña' : 'Colección'}
                                            </span>
                                            <span className="font-medium text-neutral-950 truncate max-w-[200px]">
                                                {filterStatus === 'campaign'
                                                    ? (activeCampaignObj ? activeCampaignObj.title : 'Todas')
                                                    : (activeCollectionObj ? activeCollectionObj.name : 'Todas')}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setSelectorModalType(filterStatus === 'campaign' ? 'campaign' : 'collection')}
                                                className="text-[11px] text-neutral-500 hover:text-neutral-950 underline underline-offset-2 ml-1 cursor-pointer"
                                            >
                                                Cambiar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setFilterStatus('all')}
                                                className="w-5 h-5 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-400 hover:text-neutral-950 cursor-pointer"
                                                title="Quitar filtro"
                                            >
                                                <X size={12} />
                                            </button>
                                        </div>
                                    )}

                                    {selectedCategory !== 'ALL' && (
                                        <div className="inline-flex items-center gap-2 h-8 pl-3.5 pr-2 rounded-full bg-white border border-neutral-200/80 text-xs">
                                            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                                Categoría
                                            </span>
                                            <span className="font-medium text-neutral-950 truncate max-w-[180px]">
                                                {selectedCategory}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setIsCategoryMenuOpen(true)}
                                                className="text-[11px] text-neutral-500 hover:text-neutral-950 underline underline-offset-2 ml-1 cursor-pointer"
                                            >
                                                Cambiar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedCategory('ALL')}
                                                className="w-5 h-5 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-400 hover:text-neutral-950 cursor-pointer"
                                                title="Ver todas las categorías"
                                            >
                                                <X size={12} />
                                            </button>
                                        </div>
                                    )}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* 4. TABLA EDITORIAL (Flujo Natural, Paleta Monocromática Sobria, Cero Ruido Visual) */}
                    <div className="bg-white rounded-2xl border border-neutral-200/70 w-full max-w-full relative overflow-hidden">
                        {loading ? (
                            <div className="py-24 flex flex-col items-center justify-center gap-3">
                                <Loader2 className="animate-spin text-neutral-400" size={20} strokeWidth={1.5} />
                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                    Cargando inventario
                                </span>
                            </div>
                        ) : filteredItems.length === 0 ? (
                            <div className="py-20 px-6 text-center flex flex-col items-center gap-2.5">
                                <Package size={22} strokeWidth={1.5} className="text-neutral-300" />
                                <p className="text-neutral-600 font-medium text-sm">Sin artículos en esta vista</p>
                                <p className="text-neutral-400 text-xs">Ajusta el buscador o los filtros activos.</p>
                            </div>
                        ) : (
                            <div className="relative w-full max-w-full">
                                {/* Indicador de scroll lateral Mobile */}
                                <div
                                    className={`absolute right-0 top-0 h-full w-12 bg-gradient-to-l from-white via-white/80 to-transparent pointer-events-none z-10 md:hidden transition-opacity duration-300 ${isScrollable && !isScrolledToEnd ? 'opacity-100' : 'opacity-0'}`}
                                >
                                    <div
                                        onClick={scrollRight}
                                        className="sticky top-[50vh] ml-auto mr-1.5 w-7 h-7 flex items-center justify-center bg-white border border-neutral-200/80 rounded-full shadow-xs pointer-events-auto cursor-pointer active:scale-95 transition-transform"
                                    >
                                        <ChevronRight size={14} className="text-neutral-700" />
                                    </div>
                                </div>

                                <div
                                    ref={tableScrollRef}
                                    onScroll={checkScroll}
                                    data-first-col-hidden="false"
                                    className="group/table overflow-x-auto w-full max-w-full no-scrollbar relative z-0"
                                >
                                    <table className="w-full text-left border-collapse min-w-[760px]">
                                        <thead className="border-b border-neutral-200/60 bg-neutral-50/40 text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest">
                                            <tr>
                                                <th className="px-5 py-3.5 md:px-6">{isRestaurant ? 'Plato' : 'Producto'}</th>
                                                <th className="sticky left-0 z-20 w-0 p-0 border-0" aria-hidden="true" />
                                                <th className="px-4 py-3.5 hidden md:table-cell">{isRestaurant ? 'Tipo' : 'Variante'}</th>
                                                <th className="px-4 py-3.5 text-center">Stock y ajustes</th>
                                                <th className="px-3 py-3.5 text-center">Destacado</th>
                                                <th className="px-5 py-3.5 md:px-6 text-right">Estado</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100">
                                            {filteredItems.map((item) => {
                                                const isPending = pendingChanges[item.rowId] !== undefined
                                                const currentStockDisplay = isPending ? pendingChanges[item.rowId] : item.stock
                                                const isSaving = savingButtons[item.rowId]

                                                let statusDot = 'bg-emerald-600'
                                                let statusTextClass = 'text-neutral-500'
                                                let statusText = 'Disponible'

                                                if (currentStockDisplay === 0 || currentStockDisplay === '') {
                                                    statusDot = 'bg-rose-500'
                                                    statusTextClass = 'text-rose-600 font-medium'
                                                    statusText = 'Agotado'
                                                } else if (currentStockDisplay <= 3) {
                                                    statusDot = 'bg-amber-500'
                                                    statusTextClass = 'text-amber-700 font-medium'
                                                    statusText = 'Stock bajo'
                                                }

                                                const isRecentlyEdited = recentlyEditedProductId === String(item.productId)

                                                return (
                                                    <tr
                                                        key={item.rowId}
                                                        id={`inv-row-${item.rowId}`}
                                                        data-product-id={item.productId}
                                                        className={`group transition-colors duration-300 ${isRecentlyEdited
                                                            ? 'bg-neutral-100/80'
                                                            : 'hover:bg-neutral-50/50'
                                                            }`}
                                                    >
                                                        {/* 1. PRODUCTO + PRECIO/MARGEN SILENCIOSO */}
                                                        <td className="px-5 py-4 md:px-6 align-middle">
                                                            <div className="flex items-center gap-3.5 min-w-0">
                                                                <Link
                                                                    href={`/admin/product/edit/${item.productId}`}
                                                                    prefetch={false}
                                                                    onClick={() => recordInventoryReturnPoint(item.productId, item.rowId)}
                                                                    className={`w-11 h-11 rounded-xl bg-neutral-100/70 overflow-hidden shrink-0 relative transition-all block ${isRecentlyEdited ? 'ring-2 ring-neutral-950/20' : ''}`}
                                                                    title="Editar producto"
                                                                >
                                                                    {item.image ? (
                                                                        <Image
                                                                            src={getOptimizedUrl(item.image)}
                                                                            alt={item.name}
                                                                            fill
                                                                            sizes="44px"
                                                                            className="object-cover mix-blend-multiply group-hover:scale-105 transition-transform duration-500"
                                                                        />
                                                                    ) : (
                                                                        <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                                            <Package size={15} strokeWidth={1.5} />
                                                                        </div>
                                                                    )}
                                                                </Link>

                                                                <div className="min-w-0 flex-1 space-y-1">
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <Link
                                                                            href={`/admin/product/edit/${item.productId}`}
                                                                            prefetch={false}
                                                                            onClick={() => recordInventoryReturnPoint(item.productId, item.rowId)}
                                                                            className="font-medium text-[13px] text-neutral-950 hover:opacity-70 transition-opacity leading-snug truncate tracking-[-0.01em]"
                                                                        >
                                                                            {item.name}
                                                                        </Link>
                                                                        {item.status === 'draft' && (
                                                                            <span className="shrink-0 text-[10px] font-mono text-neutral-400 bg-neutral-100 px-1.5 py-0.5 rounded">
                                                                                Borrador
                                                                            </span>
                                                                        )}
                                                                        {isRecentlyEdited && (
                                                                            <span className="shrink-0 text-[9px] font-mono uppercase tracking-wider bg-neutral-950 text-white px-1.5 py-0.5 rounded-full">
                                                                                Actualizado
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {/* Fila de Precio + Margen + Metadatos (Cero spam de colores) */}
                                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.preventDefault()
                                                                                e.stopPropagation()
                                                                                setPricingModalTarget({
                                                                                    productId: String(item.productId),
                                                                                    variantId: item.variantId ? String(item.variantId) : null
                                                                                })
                                                                            }}
                                                                            title="Editar precio, costo y margen"
                                                                            className="inline-flex items-center gap-1.5 -ml-1.5 px-1.5 py-0.5 rounded-md hover:bg-neutral-100 transition-colors cursor-pointer group/pricebtn"
                                                                        >
                                                                            <span className="font-mono text-xs font-medium text-neutral-950 tabular-nums leading-none">
                                                                                {formatUSD(item.listPrice)}
                                                                            </span>
                                                                            {item.compareAtPrice && item.compareAtPrice > item.listPrice && (
                                                                                <span className="font-mono text-[10px] text-neutral-400 line-through tabular-nums leading-none">
                                                                                    {formatUSD(item.compareAtPrice)}
                                                                                </span>
                                                                            )}
                                                                            {item.unitCost !== null ? (
                                                                                item.isBelowCost ? (
                                                                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-rose-600 tabular-nums leading-none">
                                                                                        <AlertTriangle size={10} />
                                                                                        <span>{formatUSD(item.profitUsd || 0)}</span>
                                                                                    </span>
                                                                                ) : item.marginPct !== null ? (
                                                                                    <span className="font-mono text-[10px] text-neutral-500 tabular-nums leading-none">
                                                                                        +{formatUSD(item.profitUsd || 0)} ({item.marginPct}%)
                                                                                    </span>
                                                                                ) : null
                                                                            ) : (
                                                                                <span className="font-mono text-[10px] text-neutral-400 group-hover/pricebtn:text-neutral-900 transition-colors leading-none">
                                                                                    + costo
                                                                                </span>
                                                                            )}
                                                                        </button>

                                                                        {item.hasActiveDiscount && item.discountLabel && (
                                                                            <span className="font-mono text-[10px] text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded leading-none">
                                                                                {item.discountLabel}
                                                                            </span>
                                                                        )}

                                                                        {item.category && (
                                                                            <span className="text-[11px] text-neutral-400 hidden md:inline truncate max-w-[140px]">
                                                                                · {item.category}
                                                                            </span>
                                                                        )}

                                                                        {item.sku && (
                                                                            <span className="hidden md:inline font-mono text-[10px] text-neutral-400 tabular-nums uppercase">
                                                                                · {item.sku}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {/* Sub-metadata compacta en Mobile */}
                                                                    {!isRestaurant ? (
                                                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-neutral-400 md:hidden">
                                                                            {!item.variantId ? (
                                                                                <span>Único</span>
                                                                            ) : (
                                                                                <>
                                                                                    {item.color && !['talla', 'tallas', 'medida', 'medidas'].includes(item.color.trim().toLowerCase()) && (
                                                                                        <span className="inline-flex items-center gap-1 text-neutral-600">
                                                                                            {item.hex && item.hex !== 'transparent' && item.hex !== '#transparent' && (
                                                                                                <span
                                                                                                    className="w-2 h-2 rounded-full shrink-0 border border-neutral-300"
                                                                                                    style={getVariantSwatchStyle(item.hex)}
                                                                                                />
                                                                                            )}
                                                                                            <span className="truncate max-w-[80px]">{item.color}</span>
                                                                                        </span>
                                                                                    )}
                                                                                    {item.size && !['única', 'unica', 'u'].includes(item.size.trim().toLowerCase()) && (
                                                                                        <span>Talla {item.size}</span>
                                                                                    )}
                                                                                </>
                                                                            )}
                                                                            {item.sku && <span>· {item.sku}</span>}
                                                                        </div>
                                                                    ) : (
                                                                        <div className="text-[10px] font-mono text-neutral-400 md:hidden">
                                                                            {item.hasModifiers ? 'Con modificadores' : 'Plato directo'}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>

                                                        {/* CELDA ANCLA STICKY (0px): Miniatura flotante en scroll lateral Mobile */}
                                                        <td className="sticky left-0 z-20 w-0 p-0 border-0 align-middle">
                                                            <div className="relative flex items-center">
                                                                <Link
                                                                    href={`/admin/product/edit/${item.productId}`}
                                                                    prefetch={false}
                                                                    title={`${item.name}${item.variantId ? ` (${item.color} / ${item.size})` : ''}`}
                                                                    className="ml-2 flex items-center gap-2 p-1 pr-2.5 rounded-full bg-white/95 backdrop-blur-md border border-neutral-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.08)] opacity-0 -translate-x-3 scale-95 pointer-events-none group-data-[first-col-hidden=true]/table:opacity-100 group-data-[first-col-hidden=true]/table:translate-x-0 group-data-[first-col-hidden=true]/table:scale-100 group-data-[first-col-hidden=true]/table:pointer-events-auto transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform-gpu"
                                                                >
                                                                    <div className="w-7 h-7 rounded-full bg-neutral-100 overflow-hidden shrink-0 relative">
                                                                        {item.image ? (
                                                                            <Image
                                                                                src={getOptimizedUrl(item.image)}
                                                                                alt={item.name}
                                                                                fill
                                                                                sizes="28px"
                                                                                className="object-cover"
                                                                            />
                                                                        ) : (
                                                                            <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                                                <Package size={11} />
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex flex-col min-w-0 max-w-[68px]">
                                                                        <span className="font-medium text-[10px] text-neutral-950 truncate leading-tight">
                                                                            {item.name}
                                                                        </span>
                                                                        <span className="font-mono text-[9px] text-neutral-400 truncate leading-none mt-0.5">
                                                                            {item.variantId && item.size && !['única', 'unica', 'u'].includes(item.size.trim().toLowerCase())
                                                                                ? item.size
                                                                                : formatUSD(item.listPrice)}
                                                                        </span>
                                                                    </div>
                                                                </Link>
                                                            </div>
                                                        </td>

                                                        {/* 2. VARIANTE (Desktop) */}
                                                        <td className="px-4 py-4 hidden md:table-cell align-middle">
                                                            {!item.variantId ? (
                                                                <span className="text-xs text-neutral-400">
                                                                    {isRestaurant ? (item.hasModifiers ? 'Modificadores' : 'Directo') : 'Único'}
                                                                </span>
                                                            ) : (
                                                                <div className="flex items-center gap-2 text-xs text-neutral-600">
                                                                    {item.color && !['talla', 'tallas', 'medida', 'medidas'].includes(item.color.trim().toLowerCase()) && (
                                                                        <span className="inline-flex items-center gap-1.5 max-w-[115px]">
                                                                            {item.hex && item.hex !== 'transparent' && item.hex !== '#transparent' && (
                                                                                <span
                                                                                    className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                                                                                    style={getVariantSwatchStyle(item.hex)}
                                                                                />
                                                                            )}
                                                                            <span className="truncate font-medium text-neutral-800">{item.color}</span>
                                                                        </span>
                                                                    )}
                                                                    {item.size && (
                                                                        <span className="font-mono text-[11px] text-neutral-500 bg-neutral-100/80 px-2 py-0.5 rounded-md leading-none">
                                                                            {item.size}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>

                                                        {/* 3. STOCK Y CONTROLES COMPACTOS (Input silencioso + fila horizontal sobria) */}
                                                        <td className="px-4 py-4 align-middle">
                                                            <div className="flex flex-col items-center justify-center gap-2">
                                                                <div className="flex items-center gap-1.5">
                                                                    <input
                                                                        type="text"
                                                                        inputMode="numeric"
                                                                        value={currentStockDisplay}
                                                                        onChange={(e) => handleStockChange(item.rowId, e.target.value)}
                                                                        className={`w-16 h-8 text-center font-mono font-medium text-xs rounded-xl border transition-all outline-none tabular-nums ${isPending
                                                                            ? 'border-neutral-950 bg-white text-neutral-950'
                                                                            : 'border-transparent bg-neutral-100/70 hover:bg-neutral-100 hover:border-neutral-200 focus:bg-white focus:border-neutral-950 text-neutral-900'
                                                                            }`}
                                                                    />
                                                                    {isPending && (
                                                                        <button
                                                                            onClick={() => saveStock(item)}
                                                                            disabled={isSaving}
                                                                            className="h-8 px-2.5 rounded-full bg-neutral-950 text-white hover:bg-black transition-all active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
                                                                            title="Guardar Stock"
                                                                        >
                                                                            {isSaving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                                                                            <span className="hidden md:inline text-[11px] font-medium">Guardar</span>
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                {/* Micro-acciones monocromáticas horizontales (Sin pila de cajas) */}
                                                                <div className="flex flex-wrap items-center justify-center gap-1">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setPricingModalTarget({
                                                                                productId: String(item.productId),
                                                                                variantId: item.variantId ? String(item.variantId) : null
                                                                            })
                                                                        }
                                                                        className={`h-6 px-2 rounded-full text-[10px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${item.isBelowCost
                                                                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                                                            : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100'
                                                                            }`}
                                                                        title="Configurar precios, costo y margen"
                                                                    >
                                                                        <DollarSign size={10} />
                                                                        <span>{item.unitCost !== null ? 'Margen' : 'Precio'}</span>
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setVisibilityModalTarget(item)}
                                                                        className={`h-6 px-2 rounded-full text-[10px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${item.status === 'draft'
                                                                            ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/70'
                                                                            : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100'
                                                                            }`}
                                                                        title="Cambiar visibilidad del producto"
                                                                    >
                                                                        {item.status === 'active' ? (
                                                                            <><Eye size={10} /><span>Vitrina</span></>
                                                                        ) : (
                                                                            <><EyeOff size={10} /><span>Oculto</span></>
                                                                        )}
                                                                    </button>

                                                                    {fiscalProfile !== 'informal' && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleTaxExempt(item.productId, item.isTaxExempt)}
                                                                            className={`h-6 px-2 rounded-full text-[10px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${item.isTaxExempt
                                                                                ? 'text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100'
                                                                                : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100'
                                                                                }`}
                                                                            title="Alternar exención de IVA"
                                                                        >
                                                                            <Receipt size={10} />
                                                                            <span>{item.isTaxExempt ? 'Exento' : 'IVA'}</span>
                                                                        </button>
                                                                    )}

                                                                    {!isRestaurant && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleRequiresShipping(item.productId, item.requiresShipping)}
                                                                            className={`h-6 px-2 rounded-full text-[10px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${item.requiresShipping
                                                                                ? 'text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100'
                                                                                : 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200/70'
                                                                                }`}
                                                                            title="Alternar entre Producto Físico o Servicio"
                                                                        >
                                                                            {item.requiresShipping ? (
                                                                                <><Package size={10} /><span>Físico</span></>
                                                                            ) : (
                                                                                <><Zap size={10} /><span>Servicio</span></>
                                                                            )}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>

                                                        {/* 4. DESTACADO */}
                                                        <td className="px-3 py-4 align-middle text-center">
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleFeatured(item.productId, item.isFeatured)}
                                                                className={`w-8 h-8 rounded-full transition-all active:scale-90 inline-flex items-center justify-center cursor-pointer ${item.isFeatured
                                                                    ? 'text-amber-500 bg-amber-50/80 hover:bg-amber-100/70'
                                                                    : 'text-neutral-300 hover:text-neutral-700 hover:bg-neutral-100'
                                                                    }`}
                                                                title="Destacar en la tienda (Lo más vendido)"
                                                            >
                                                                <Star size={15} fill={item.isFeatured ? "currentColor" : "none"} strokeWidth={1.75} />
                                                            </button>
                                                        </td>

                                                        {/* 5. ESTADO SOBRIO + ACCIONES GHOST */}
                                                        <td className="px-5 py-4 md:px-6 text-right align-middle">
                                                            <div className="flex justify-end items-center gap-2.5">
                                                                <div className={`inline-flex items-center gap-1.5 text-[11px] shrink-0 ${statusTextClass}`}>
                                                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
                                                                    <span className="hidden sm:inline">{statusText}</span>
                                                                </div>

                                                                <div className="flex items-center gap-1 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const isGenericColor = !item.color || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(item.color.trim().toLowerCase())
                                                                            const isGenericSize = !item.size || ['única', 'unica', 'u'].includes(item.size.trim().toLowerCase())
                                                                            const cleanVar = !item.variantId
                                                                                ? null
                                                                                : [
                                                                                    !isGenericColor ? item.color : null,
                                                                                    !isGenericSize ? `Talla ${item.size}` : null
                                                                                ].filter(Boolean).join(' · ') || null

                                                                            setShareModalTarget({
                                                                                productId: String(item.productId),
                                                                                name: item.name,
                                                                                image: item.image,
                                                                                listPrice: item.listPrice,
                                                                                cashPrice: item.cashPrice,
                                                                                compareAtPrice: item.compareAtPrice,
                                                                                status: item.status,
                                                                                stock: item.stock,
                                                                                variantLabel: cleanVar
                                                                            })
                                                                        }}
                                                                        className="w-8 h-8 rounded-full text-neutral-400 hover:text-neutral-950 hover:bg-neutral-100 flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                                                                        title="Compartir enlace o ficha de este producto"
                                                                        aria-label={`Compartir ${item.name}`}
                                                                    >
                                                                        <Share2 size={14} strokeWidth={1.75} />
                                                                    </button>

                                                                    <Link
                                                                        href={`/admin/product/edit/${item.productId}`}
                                                                        prefetch={false}
                                                                        onClick={() => recordInventoryReturnPoint(item.productId, item.rowId)}
                                                                        className="hidden md:flex w-8 h-8 rounded-full text-neutral-400 hover:text-neutral-950 hover:bg-neutral-100 items-center justify-center transition-colors"
                                                                        title="Editar producto completo"
                                                                    >
                                                                        <ArrowUpRight size={15} strokeWidth={1.75} />
                                                                    </Link>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ENLACE EDITORIAL: LIMPIEZA DE PRODUCTOS DEL TUTORIAL */}
                    {hasDemoProducts && !loading && (
                        <div className="pt-2 flex items-center justify-center sm:justify-end">
                            <button
                                type="button"
                                onClick={handleCleanDemoProducts}
                                disabled={isCleaningDemos}
                                className="text-xs font-normal text-neutral-400 hover:text-rose-600 underline underline-offset-4 decoration-neutral-300 hover:decoration-rose-400 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                {isCleaningDemos && <Loader2 size={12} className="animate-spin text-rose-500" />}
                                <span>Limpiar productos de prueba del tutorial ({detectedDemoIds.length})</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

        {/* 💎 PANEL LATERAL EDITORIAL: CATEGORÍAS (Lenguaje Unificado Preziso) */}
            <AnimatePresence>
                {isCategoryMenuOpen && (
                    <div className="fixed inset-0 z-[9999] flex justify-end">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="absolute inset-0 bg-neutral-950/30 backdrop-blur-xs"
                            onClick={() => setIsCategoryMenuOpen(false)}
                        />

                        <motion.aside
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                            className="relative w-[88vw] max-w-[360px] h-dvh bg-[#FAFAFB] rounded-l-3xl border-l border-neutral-200/80 shadow-[-16px_0_48px_rgba(0,0,0,0.08)] flex flex-col z-10 select-none overflow-hidden"
                        >
                            {/* Cabecera Limpia */}
                            <div className="px-6 pt-7 pb-5 border-b border-neutral-200/70 flex items-start justify-between gap-3 shrink-0 bg-white">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        {categoriesDirectory.length} {categoriesDirectory.length === 1 ? 'categoría' : 'categorías'} · {items.length} ref.
                                    </span>
                                    <h3 className="text-2xl font-medium tracking-[-0.03em] text-neutral-950 leading-none">
                                        Categorías
                                    </h3>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setIsCategoryMenuOpen(false)}
                                    aria-label="Cerrar categorías"
                                    className="w-9 h-9 rounded-full bg-white border border-neutral-200/90 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
                                >
                                    <X size={15} strokeWidth={1.75} />
                                </button>
                            </div>

                            {/* Lista de Píldoras Suaves y Espaciadas */}
                            <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar p-4 space-y-1">
                                {(() => {
                                    const isAllSelected = selectedCategory === 'ALL';
                                    return (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedCategory('ALL');
                                                setIsCategoryMenuOpen(false);
                                            }}
                                            className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer active:scale-[0.99] ${isAllSelected
                                                ? 'bg-neutral-950 text-white'
                                                : 'text-neutral-700 hover:text-neutral-950 hover:bg-white'
                                                }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {isAllSelected && <Check size={14} strokeWidth={2} className="shrink-0" />}
                                                <span className={`text-[13px] tracking-[-0.01em] truncate ${isAllSelected ? 'font-medium' : 'font-normal'}`}>
                                                    Todas las categorías
                                                </span>
                                            </div>
                                            <span className={`font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-full shrink-0 ${isAllSelected
                                                ? 'bg-white/15 text-white'
                                                : 'text-neutral-400'
                                                }`}>
                                                {items.length}
                                            </span>
                                        </button>
                                    );
                                })()}

                                <div className="my-2 border-t border-neutral-200/60" />

                                {categoriesDirectory.map((cat) => {
                                    const isSelected = selectedCategory.toLowerCase() === cat.name.toLowerCase();

                                    return (
                                        <button
                                            key={cat.name}
                                            type="button"
                                            onClick={() => {
                                                setSelectedCategory(cat.name);
                                                setIsCategoryMenuOpen(false);
                                            }}
                                            className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer active:scale-[0.99] ${isSelected
                                                ? 'bg-neutral-950 text-white'
                                                : 'text-neutral-700 hover:text-neutral-950 hover:bg-white'
                                                }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {isSelected && <Check size={14} strokeWidth={2} className="shrink-0" />}
                                                <span className={`text-[13px] tracking-[-0.01em] truncate ${isSelected ? 'font-medium' : 'font-normal'}`}>
                                                    {cat.name}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                {cat.outCount > 0 && (
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-rose-400' : 'bg-rose-500'}`}
                                                        title={`${cat.outCount} agotados en esta categoría`}
                                                    />
                                                )}
                                                <span className={`font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-full ${isSelected
                                                    ? 'bg-white/15 text-white'
                                                    : 'text-neutral-400'
                                                    }`}>
                                                    {cat.rowCount}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Pie Minimalista */}
                            <div className="px-6 py-4 border-t border-neutral-200/70 bg-white flex items-center justify-between gap-3 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                                <span className="inline-flex items-center gap-2 text-[11px] text-neutral-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    <span>Con agotados</span>
                                </span>

                                {selectedCategory !== 'ALL' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedCategory('ALL');
                                            setIsCategoryMenuOpen(false);
                                        }}
                                        className="h-8 px-3.5 rounded-full border border-neutral-200/90 hover:border-neutral-950 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer"
                                    >
                                        Restablecer
                                    </button>
                                )}
                            </div>
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL EDITORIAL SELECTOR DE CAMPAÑA O COLECCIÓN */}
            <AnimatePresence>
                {selectorModalType && (() => {
                    const isCampaignMode = selectorModalType === 'campaign';
                    const entities = isCampaignMode ? campaignsList : collectionsList;
                    const currentSelectedId = isCampaignMode ? selectedCampaignId : selectedCollectionId;
                    const isCurrentFilterTypeActive = filterStatus === selectorModalType;
                    const allAssociatedRowsCount = isCampaignMode
                        ? items.filter(i => allCampaignProductIds.has(String(i.productId))).length
                        : items.filter(i => allCollectionProductIds.has(String(i.productId))).length;

                    const handleSelectEntity = (id: string) => {
                        if (isCampaignMode) {
                            setSelectedCampaignId(id);
                            setFilterStatus('campaign');
                        } else {
                            setSelectedCollectionId(id);
                            setFilterStatus('collection');
                        }
                        setSelectorModalType(null);
                    };

                    return (
                        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                                onClick={() => setSelectorModalType(null)}
                            />

                            <motion.div
                                initial={{ opacity: 0, scale: 0.98, y: 12 }}
                                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } }}
                                exit={{ opacity: 0, scale: 0.98, y: 10, transition: { duration: 0.16 } }}
                                className="relative bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.18)] border border-neutral-200/70 flex flex-col max-h-[82vh] z-10"
                            >
                                {/* Cabecera */}
                                <div className="px-6 py-5 border-b border-neutral-200/70 flex items-center justify-between gap-3 shrink-0">
                                    <div>
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                            {isCampaignMode ? 'Filtro · Campañas' : 'Filtro · Colecciones'}
                                        </span>
                                        <h3 className="font-medium text-lg text-neutral-950 tracking-[-0.02em] mt-0.5 leading-none">
                                            {isCampaignMode ? 'Seleccionar campaña' : 'Seleccionar colección'}
                                        </h3>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setSelectorModalType(null)}
                                        className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                        <X size={14} strokeWidth={1.75} />
                                    </button>
                                </div>

                                {/* Cuerpo en Lista Limpia (Sin Cajas Anidadas) */}
                                <div className="flex-1 overflow-y-auto no-scrollbar">
                                    {entities.length === 0 ? (
                                        <div className="py-16 px-6 text-center flex flex-col items-center gap-3">
                                            <div className="w-11 h-11 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400">
                                                {isCampaignMode ? <Megaphone size={18} strokeWidth={1.5} /> : <Layers size={18} strokeWidth={1.5} />}
                                            </div>
                                            <div className="space-y-1 max-w-xs">
                                                <p className="font-medium text-sm text-neutral-950">
                                                    {isCampaignMode ? 'Sin campañas creadas' : 'Sin colecciones creadas'}
                                                </p>
                                                <p className="text-xs text-neutral-400 leading-relaxed">
                                                    {isCampaignMode
                                                        ? 'Crea campañas promocionales para auditar su stock desde el inventario.'
                                                        : 'Agrupa productos en colecciones para filtrarlos rápidamente.'}
                                                </p>
                                            </div>
                                            <Link
                                                href={isCampaignMode ? '/admin/promotions' : '/admin/collections'}
                                                className="mt-2 h-10 px-5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium transition-colors inline-flex items-center gap-1.5"
                                            >
                                                <span>{isCampaignMode ? 'Ir a campañas' : 'Ir a colecciones'}</span>
                                                <ArrowUpRight size={13} />
                                            </Link>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-neutral-100">
                                            {/* Vista combinada */}
                                            <button
                                                type="button"
                                                onClick={() => handleSelectEntity('ALL')}
                                                className={`w-full px-6 py-4 text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${isCurrentFilterTypeActive && currentSelectedId === 'ALL'
                                                    ? 'bg-neutral-950 text-white'
                                                    : 'bg-white text-neutral-950 hover:bg-neutral-50'
                                                    }`}
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-medium text-[13px] truncate">
                                                        {isCampaignMode ? 'Todas las campañas' : 'Todas las colecciones'}
                                                    </p>
                                                    <p className={`text-[11px] font-mono mt-0.5 tabular-nums ${isCurrentFilterTypeActive && currentSelectedId === 'ALL' ? 'text-neutral-400' : 'text-neutral-400'}`}>
                                                        {entities.length} registradas · {allAssociatedRowsCount} referencias
                                                    </p>
                                                </div>
                                                {isCurrentFilterTypeActive && currentSelectedId === 'ALL' && (
                                                    <Check size={15} strokeWidth={2} className="shrink-0" />
                                                )}
                                            </button>

                                            {/* Lista individual */}
                                            {entities.map((entity: any) => {
                                                const isSelected = isCurrentFilterTypeActive && currentSelectedId === entity.id;
                                                const entityTitle = isCampaignMode ? entity.title : entity.name;
                                                const matchingRows = items.filter(i => entity.productIds.has(String(i.productId)));
                                                const outOfStockRows = matchingRows.filter(i => i.stock === 0).length;
                                                const lowStockRows = matchingRows.filter(i => i.stock > 0 && i.stock <= 3).length;

                                                return (
                                                    <button
                                                        key={entity.id}
                                                        type="button"
                                                        onClick={() => handleSelectEntity(entity.id)}
                                                        className={`w-full px-6 py-4 text-left transition-colors flex items-center justify-between gap-3.5 cursor-pointer ${isSelected
                                                            ? 'bg-neutral-950 text-white'
                                                            : 'bg-white text-neutral-950 hover:bg-neutral-50'
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                                            <div
                                                                className="w-10 h-10 rounded-xl overflow-hidden shrink-0 relative flex items-center justify-center bg-neutral-100"
                                                                style={isCampaignMode && !entity.imageUrl ? { backgroundColor: entity.bgColor, color: entity.textColor } : undefined}
                                                            >
                                                                {entity.imageUrl ? (
                                                                    <Image src={getOptimizedUrl(entity.imageUrl)} alt={entityTitle} fill sizes="40px" className="object-cover" />
                                                                ) : isCampaignMode ? (
                                                                    <Megaphone size={14} strokeWidth={1.75} />
                                                                ) : (
                                                                    <Layers size={14} strokeWidth={1.75} className="text-neutral-400" />
                                                                )}
                                                            </div>

                                                            <div className="min-w-0 flex-1 space-y-1">
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-medium text-[13px] truncate">{entityTitle}</p>
                                                                    <span className="inline-flex items-center gap-1 text-[10px] font-mono shrink-0">
                                                                        <span
                                                                            className={`w-1.5 h-1.5 rounded-full ${entity.isExpired
                                                                                ? 'bg-rose-500'
                                                                                : entity.isActive
                                                                                    ? 'bg-emerald-600'
                                                                                    : 'bg-neutral-300'
                                                                                }`}
                                                                        />
                                                                        <span className={isSelected ? 'text-neutral-300' : 'text-neutral-400'}>
                                                                            {entity.isExpired ? 'Expirada' : entity.isActive ? 'Activa' : 'Oculta'}
                                                                        </span>
                                                                    </span>
                                                                </div>

                                                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                                                                    <span className={isSelected ? 'text-neutral-400' : 'text-neutral-400'}>
                                                                        {entity.productIds.size} {entity.productIds.size === 1 ? 'producto' : 'productos'}
                                                                    </span>
                                                                    {outOfStockRows > 0 && (
                                                                        <span className={isSelected ? 'text-rose-300' : 'text-rose-600'}>
                                                                            · {outOfStockRows} agotados
                                                                        </span>
                                                                    )}
                                                                    {outOfStockRows === 0 && lowStockRows > 0 && (
                                                                        <span className={isSelected ? 'text-amber-300' : 'text-amber-700'}>
                                                                            · {lowStockRows} bajo stock
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {isSelected ? (
                                                            <Check size={15} strokeWidth={2} className="shrink-0" />
                                                        ) : (
                                                            <ChevronRight size={15} strokeWidth={1.5} className="text-neutral-300 shrink-0" />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        </div>
                    );
                })()}
            </AnimatePresence>

            {/* MODAL EDITORIAL DE CONFIRMACIÓN DE VISIBILIDAD (VITRINA ⇄ BORRADOR) */}
            <AnimatePresence>
                {visibilityModalTarget && (() => {
                    const isCurrentlyActive = visibilityModalTarget.status === 'active';
                    const siblingRows = items.filter(i => i.productId === visibilityModalTarget.productId);
                    const totalProductStock = siblingRows.reduce((acc, r) => acc + (Number(r.stock) || 0), 0);
                    const variantCount = siblingRows.length;

                    return (
                        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                                onClick={() => !isUpdatingVisibility && setVisibilityModalTarget(null)}
                            />

                            <motion.div
                                initial={{ opacity: 0, scale: 0.98, y: 12 }}
                                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] } }}
                                exit={{ opacity: 0, scale: 0.98, y: 10, transition: { duration: 0.16 } }}
                                className="relative bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.18)] border border-neutral-200/70 z-10"
                            >
                                {/* Cabecera */}
                                <div className="px-6 py-5 border-b border-neutral-200/70 flex items-start justify-between gap-3">
                                    <div>
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                            {isCurrentlyActive ? 'Vitrina → Borrador' : 'Borrador → Vitrina'}
                                        </span>
                                        <h3 className="font-medium text-lg text-neutral-950 tracking-[-0.02em] mt-1 leading-snug">
                                            {isCurrentlyActive ? 'Ocultar de la tienda' : 'Publicar en la vitrina'}
                                        </h3>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={isUpdatingVisibility}
                                        onClick={() => setVisibilityModalTarget(null)}
                                        className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                    >
                                        <X size={14} strokeWidth={1.75} />
                                    </button>
                                </div>

                                {/* Resumen Sin Caja Anidada */}
                                <div className="px-6 py-5 space-y-5">
                                    <div className="flex items-center gap-3.5 pb-5 border-b border-neutral-100">
                                        <div className="w-12 h-12 rounded-xl bg-neutral-100 overflow-hidden shrink-0 relative">
                                            {visibilityModalTarget.image ? (
                                                <Image src={getOptimizedUrl(visibilityModalTarget.image)} alt={visibilityModalTarget.name} fill sizes="48px" className="object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                    <Package size={16} strokeWidth={1.5} />
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="font-medium text-sm text-neutral-950 truncate">{visibilityModalTarget.name}</p>
                                            <div className="flex items-center gap-2 mt-1 text-xs font-mono text-neutral-500 tabular-nums">
                                                <span className="text-neutral-900">{formatUSD(visibilityModalTarget.listPrice)}</span>
                                                <span>·</span>
                                                <span>{totalProductStock} und</span>
                                                {variantCount > 1 && (
                                                    <>
                                                        <span>·</span>
                                                        <span>{variantCount} variantes</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <p className="text-xs text-neutral-500 leading-relaxed">
                                        {isCurrentlyActive
                                            ? `Este artículo${variantCount > 1 ? ` y sus ${variantCount} variantes dejarán` : ' dejará'} de mostrarse en tu tienda pública. Su inventario y precios quedarán intactos.`
                                            : `Este artículo${variantCount > 1 ? ` y sus ${variantCount} variantes serán` : ' será'} visible de inmediato para tus clientes.`}
                                    </p>

                                    {!isCurrentlyActive && (totalProductStock <= 0 || visibilityModalTarget.listPrice <= 0) && (
                                        <div className="flex items-start gap-2.5 pt-3 border-t border-neutral-100 text-xs text-amber-700">
                                            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                                            <span>
                                                {visibilityModalTarget.listPrice <= 0
                                                    ? 'Este artículo tiene precio $0,00. Revisa su precio antes de publicarlo.'
                                                    : 'Este artículo tiene 0 unidades y se mostrará como agotado.'}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* Footer con Botón Escultórico Monocromático */}
                                <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 flex items-center justify-end gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                                    <button
                                        type="button"
                                        disabled={isUpdatingVisibility}
                                        onClick={() => setVisibilityModalTarget(null)}
                                        className="h-10 px-4 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        Cancelar
                                    </button>

                                    <button
                                        type="button"
                                        disabled={isUpdatingVisibility}
                                        onClick={confirmToggleProductStatus}
                                        className="h-10 px-5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium transition-all flex items-center gap-2 cursor-pointer active:scale-[0.97] disabled:opacity-50"
                                    >
                                        {isUpdatingVisibility ? (
                                            <Loader2 size={13} className="animate-spin" />
                                        ) : isCurrentlyActive ? (
                                            <EyeOff size={13} />
                                        ) : (
                                            <Eye size={13} />
                                        )}
                                        <span>
                                            {isCurrentlyActive ? 'Ocultar producto' : 'Publicar ahora'}
                                        </span>
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    );
                })()}
            </AnimatePresence>

            {/* MODAL EDITORIAL: ORDENAR VITRINA (VISUAL MERCHANDISING) */}
            <AnimatePresence>
                {isReordering && (
                    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                            onClick={() => setIsReordering(false)}
                        />

                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } }}
                            exit={{ opacity: 0, scale: 0.98, y: 10, transition: { duration: 0.16 } }}
                            className="relative bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.18)] flex flex-col max-h-[86vh] border border-neutral-200/70 z-10"
                        >
                            {/* Cabecera */}
                            <div className="px-6 py-5 border-b border-neutral-200/70 flex items-start justify-between gap-3 shrink-0">
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        Merchandising · {reorderList.length} artículos
                                    </span>
                                    <h3 className="font-medium text-lg text-neutral-950 tracking-[-0.02em] mt-0.5 leading-none">
                                        Ordenar vitrina
                                    </h3>
                                    <p className="text-xs text-neutral-400 mt-1.5">
                                        Arrastra o toca el número para fijar su posición exacta.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsReordering(false)}
                                    className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                >
                                    <X size={14} strokeWidth={1.75} />
                                </button>
                            </div>

                            {/* Lista Arrastrable con Líneas Capilares */}
                            <div className="flex-1 overflow-y-auto no-scrollbar">
                                <Reorder.Group axis="y" values={reorderList} onReorder={setReorderList} className="divide-y divide-neutral-100">
                                    {reorderList.map((item, index) => (
                                        <Reorder.Item
                                            key={item.id}
                                            value={item}
                                            className="bg-white px-6 py-3 flex items-center gap-3.5 cursor-grab active:cursor-grabbing relative group hover:bg-neutral-50/70 transition-colors"
                                        >
                                            {/* Salto Cuántico */}
                                            <div className="shrink-0 flex items-center justify-center">
                                                {editingIndex === item.id ? (
                                                    <input
                                                        autoFocus
                                                        type="number"
                                                        min="1"
                                                        max={reorderList.length}
                                                        className="w-10 h-7 text-center font-mono font-medium text-xs bg-white border border-neutral-950 rounded-lg outline-none text-neutral-950"
                                                        onBlur={(e) => { setEditingIndex(null); handleQuantumLeap(item.id, e.target.value) }}
                                                        onKeyDown={(e) => { if (e.key === 'Enter') { setEditingIndex(null); handleQuantumLeap(item.id, e.currentTarget.value) } }}
                                                    />
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingIndex(item.id)}
                                                        className="w-10 h-7 flex items-center justify-center font-mono text-xs text-neutral-500 hover:text-neutral-950 bg-neutral-100/70 hover:bg-neutral-200/70 rounded-lg transition-colors cursor-pointer tabular-nums"
                                                        title="Toca para asignar posición exacta"
                                                    >
                                                        {String(index + 1).padStart(2, '0')}
                                                    </button>
                                                )}
                                            </div>

                                            {/* Miniatura */}
                                            <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 relative">
                                                {item.image ? (
                                                    <Image src={getOptimizedUrl(item.image)} alt={item.name} fill sizes="40px" className="object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                        <Package size={14} strokeWidth={1.5} />
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex-1 min-w-0 pr-2">
                                                <div className="flex items-center gap-1.5">
                                                    <p className="font-medium text-[13px] text-neutral-950 truncate">{item.name}</p>
                                                    {item.isFeatured && (
                                                        <Star size={11} className="fill-amber-500 text-amber-500 shrink-0" />
                                                    )}
                                                </div>
                                                {item.isFeatured && (
                                                    <span className="text-[10px] font-mono text-neutral-400">
                                                        Destacado
                                                    </span>
                                                )}
                                            </div>

                                            <div className="text-neutral-300 group-hover:text-neutral-700 transition-colors shrink-0">
                                                <GripVertical size={15} />
                                            </div>
                                        </Reorder.Item>
                                    ))}
                                </Reorder.Group>
                            </div>

                            {/* Footer de Guardado Escultórico */}
                            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                                <button
                                    type="button"
                                    onClick={saveReorder}
                                    disabled={isSavingOrder}
                                    className="w-full h-11 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white font-medium text-[13px] flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isSavingOrder ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                    <span>Guardar orden de vitrina</span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL DE EDICIÓN RÁPIDA DE PRECIOS, COSTOS Y MARGEN */}
            <AnimatePresence>
                {pricingModalTarget && activePricingProductPayload && pricingStoreContext && (
                    <QuickPricingModal
                        product={activePricingProductPayload}
                        initialVariantId={pricingModalTarget.variantId}
                        storeContext={pricingStoreContext}
                        onClose={() => setPricingModalTarget(null)}
                        onSaved={handleQuickPricingSaved}
                    />
                )}
            </AnimatePresence>

            {/* MODAL DE COMPARTIDO RÁPIDO DE PRODUCTO */}
            <AnimatePresence>
                {shareModalTarget && pricingStoreContext?.storeSlug && (
                    <ProductShareModal
                        product={shareModalTarget}
                        storeSlug={pricingStoreContext.storeSlug}
                        storeName={storeName}
                        activeRate={pricingStoreContext.activeRate}
                        rateLabel={pricingStoreContext.rateLabel}
                        onClose={() => setShareModalTarget(null)}
                    />
                )}
            </AnimatePresence>

            {/* BOTÓN FLOTANTE DISCRETO: VOLVER ARRIBA (Respeta MobileBottomBar) */}
            <AnimatePresence>
                {showScrollTop && !isReordering && !visibilityModalTarget && !selectorModalType && (
                    <motion.button
                        type="button"
                        onClick={scrollToTop}
                        initial={{ opacity: 0, scale: 0.85, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.85, y: 12 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        aria-label="Volver al principio"
                        title="Volver arriba"
                        className="fixed bottom-20 right-5 lg:bottom-8 lg:right-8 z-[40] w-10 h-10 rounded-full bg-neutral-950/90 backdrop-blur-md hover:bg-neutral-950 text-white border border-white/10 shadow-[0_12px_28px_rgba(0,0,0,0.2)] flex items-center justify-center cursor-pointer active:scale-90 transition-colors"
                    >
                        <ArrowUp size={15} strokeWidth={2} />
                    </motion.button>
                )}
            </AnimatePresence>
        </div>
    )
}
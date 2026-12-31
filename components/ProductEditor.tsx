'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import {
    ArrowLeft,
    Upload,
    Plus,
    Save,
    Loader2,
    DollarSign,
    Trash2,
    X,
    Box,
    AlertTriangle,
    ImageIcon,
    ChevronDown,
    ChevronUp,
    ImagePlus,
    Receipt,
    Star,
    FileText,
    Percent,
    Eye,
    Copy,
    Gift,
    Check
} from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import MissionTour from '@/components/MissionTour'
import { getSupabase } from '@/lib/supabase-client'
import { revalidateStoreCache } from '@/app/admin/actions'
import { compressImage } from '@/utils/imageOptimizer'
import Swal from 'sweetalert2'
import { AnimatePresence, motion } from 'framer-motion'
import Image from 'next/image'
import { getOptimizedUrl } from '@/utils/cdn'
import { NumberInput } from './NumberInput'
import ProductWholesaleConfig from '@/components/admin/ProductWholesaleConfig';
import {
    normalizeCatalogVisibility,
    toPositiveNumberOrNull,
    type CatalogVisibility
} from '@/utils/wholesale'
import FoodModifierManager from './admin/FoodModifierManager';
import { generateSmartSKU } from '@/utils/skuGenerator';
import EliteVariantColorPicker from './admin/EliteVariantColorPicker'
import { revalidateAdminDashboard } from '@/app/admin/orders/action';



interface ProductEditorProps {
    productId?: string
    rates: { usd: number, eur: number }
    storeSettings?: {
        id: string
        currency: string
        fiscalProfile: string
        storeType: string
        defaultTaxActive?: boolean
        defaultTaxPercentage?: number
        showTaxInCatalog?: boolean
        wholesaleConfig?: { active?: boolean, min_items?: number, discount_percentage?: number } | null
        affiliateConfig?: { active?: boolean, buyer_discount_pct?: number, global_commission_pct?: number } | null
    }
}

const COMMON_SIZES = ['S', 'M', 'L', 'XL', '38', '40', '42', 'Única']
export default function ProductEditor({ productId, rates, storeSettings }: ProductEditorProps) {
    const router = useRouter()
    const searchParams = useSearchParams()
    const supabase = getSupabase()

    // --- LÓGICA DE MISIONES (SPOTLIGHT ENGINE) ---
    const mission = searchParams.get('mission')
    const isMission1 = mission === '1'
    const isMission2 = mission === '2'
    const isMission3 = mission === '3'
    const isMission4 = mission === '4'
    const [tourStep, setTourStep] = useState(1)

    const isRestaurant = storeSettings?.storeType === 'restaurant'

    // 🚀 DICCIONARIO DECLARATIVO MAESTRO: Mapea cada paso con su ID exacto
    // 🚀 DICCIONARIO DECLARATIVO MAESTRO
    const getActiveTargetId = (missionNum: string | null, step: number, isRest: boolean): string | null => {
        if (!missionNum) return null

        if (isRest) {
            // Dominio Gastronómico (FoodTech)
            switch (missionNum) {
                case '1':
                    return step === 1 ? 'tour-step-1-name' :
                        step === 2 ? 'tour-step-1-image' :
                            step === 3 ? 'tour-step-1-price' : 'tour-save-btn'
                case '2':
                    return step === 1 ? 'tour-preset-sizes-btn' :
                        step === 2 ? 'tour-modifier-options-sizes' :
                            step === 3 ? 'tour-preset-extras-btn' :
                                step === 4 ? 'tour-modifier-rules-extras' : 'tour-save-btn'
                case '3':
                    return step === 1 ? 'tour-step-3-pricing-grid' :
                        step === 2 ? 'tour-food-time' :
                            step === 3 ? 'tour-step-3-featured' : 'tour-save-btn'
                case '4':
                    return step === 1 ? 'tour-step-4-penalty' :
                        step === 2 ? 'tour-step-4-card' : 'tour-save-btn'
                default:
                    return null
            }
        } else {
            // Dominio Comercio Minorista (Retail)
            switch (missionNum) {
                case '1':
                    return step === 1 ? 'tour-step-1-name' :
                        step === 2 ? 'tour-step-1-image' :
                            step === 3 ? 'tour-step-1-price' : 'tour-save-btn'
                case '2':
                    // 🚀 AHORA INCLUYE EL PASO 5 PARA INSPECCIONAR LA MATRIZ GENERADA
                    return step === 1 ? 'tour-step-2-has-variants' :
                        step === 2 ? 'tour-step-2-color' :
                            step === 3 ? 'tour-step-2-sizes' :
                                step === 4 ? 'tour-step-2-generate' :
                                    step === 5 ? 'tour-step-2-matrix' : 'tour-save-btn'
                case '3':
                    // 🚀 PASO 1 ILUMINA TODA LA GRILLA DE PRECIOS (PRECIO BASE + TACHADO)
                    return step === 1 ? 'tour-step-3-pricing-grid' :
                        step === 2 ? 'tour-step-3-wholesale' :
                            step === 3 ? 'tour-step-3-featured' : 'tour-save-btn'
                case '4':
                    return step === 1 ? 'tour-step-4-penalty' :
                        step === 2 ? 'tour-step-4-card' : 'tour-save-btn'
                default:
                    return null
            }
        }
    }

    const currentTargetId = getActiveTargetId(mission, tourStep, isRestaurant)

    // 🚀 ÚNICO MOTOR MAESTRO DE AUTO-DESPLAZAMIENTO NATIVO (100% AUTOMATIZADO)
    useEffect(() => {
        if (!mission) return

        const targetId = getActiveTargetId(mission, tourStep, isRestaurant)
        if (!targetId) return

        if (targetId === 'tour-save-btn') {
            window.scrollTo({ top: 0, behavior: 'smooth' })
            return
        }

        let attempts = 0
        const maxAttempts = 15

        const executeScroll = () => {
            const el = document.getElementById(targetId)
            if (el) {
                // Utiliza la API nativa de scroll del navegador respetando el scroll-margin-top
                el.scrollIntoView({ behavior: 'smooth', block: 'start' })
            } else if (attempts < maxAttempts) {
                attempts++
                setTimeout(executeScroll, 80)
            }
        }

        const timer = setTimeout(executeScroll, 100)
        return () => clearTimeout(timer)
    }, [mission, tourStep, isRestaurant])

    // Función universal para aplicar la elevación sin alterar los colores naturales
    const getUniversalSpotlightClass = (elementId: string) => {
        if (!mission || elementId !== currentTargetId) return 'transition-all duration-300'
        return 'relative z-[60] ring-4 ring-white/95 shadow-2xl pointer-events-auto transition-all duration-300'
    }

    // 🚀 ÚNICO AUTO-PRELLENADO DE DATOS (CERO DUPLICACIONES)
    useEffect(() => {
        if (!productId) {
            if (isRestaurant) {
                if (isMission1) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Hamburguesa Doble Smash Clásica',
                        category: 'Hamburguesas',
                        price: 9.5,
                        description: 'Dos carnes smash de 100g, doble queso cheddar fundido, cebolla crispy y salsa secreta en pan brioche.',
                        image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=600'
                    }))
                }
                if (isMission2) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Pizza Especial de Champiñones',
                        category: 'Pizzas',
                        price: 10,
                        description: 'Masa madre tradicional, salsa pomodoro italiana, mozzarella fresca y champiñones salteados.',
                        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?q=80&w=600'
                    }))
                    setFoodModifiers([]) // 🚀 Cero grupos inyectados: arranca totalmente limpia
                }
                if (isMission3) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Pizza Familiar Cuatro Quesos',
                        category: 'Pizzas',
                        price: 15,
                        compareAt: 19,
                        shipping_badge_title: '⏱️ 15-20 min',
                        shipping_badge_desc: 'Horneada al momento a la piedra',
                        is_featured: true,
                        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?q=80&w=600'
                    }))
                }
                if (isMission4) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Parrilla Mixta Mar y Tierra',
                        category: 'Parrillas',
                        price: 25,
                        penalty: 3,
                        image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=600'
                    }))
                }
            } else {
                if (isMission1) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Franela Oversize Streetwear',
                        category: 'Ropa',
                        price: 25,
                        image_url: 'https://images.unsplash.com/photo-1727129289434-c0f0589a7b50?q=80&w=687&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D'
                    }))
                }
                if (isMission2) {
                    setFormData(prev => ({ ...prev, name: 'Zapatos Nike Air Max (Prueba)', category: 'Calzado', price: 120, image_url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=600' }))
                }
                if (isMission3) {
                    setFormData(prev => ({ ...prev, name: 'Reloj Inteligente Pro', category: 'Electrónica', price: 45, image_url: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?q=80&w=600' }))
                }
                if (isMission4) {
                    setFormData(prev => ({ ...prev, name: 'Perfume Importado Premium', category: 'Belleza', price: 50, image_url: 'https://images.unsplash.com/photo-1587017539504-67cfbddac569?q=80&w=735&auto=format&fit=crop' }))
                }
            }
        }
    }, [isMission1, isMission2, isMission3, isMission4, productId, isRestaurant])

    const mainImageInputRef = useRef<HTMLInputElement>(null)
    const productGalleryInputRef = useRef<HTMLInputElement>(null)
    const variantImageInputRef = useRef<HTMLInputElement>(null)

    const [loading, setLoading] = useState(!!productId)
    const [saving, setSaving] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [isDirty, setIsDirty] = useState(false)

    const [foodModifiers, setFoodModifiers] = useState<any[]>([])
    const [isPreviewZoomOpen, setIsPreviewZoomOpen] = useState(false)

    const isEur = storeSettings?.currency === 'eur'
    const activeRate = isEur ? rates.eur : rates.usd
    const rateLabel = isEur ? 'Tasa Euro' : 'Tasa BCV'
    const [formData, setFormData] = useState({
        name: '',
        sku: '',
        category: '',
        description: '',
        image_url: '',
        price: '' as number | '',
        penalty: '' as number | '',
        compareAt: '' as number | '',
        cost: '' as number | '',
        status: 'active',
        shipping_badge_title: '',
        shipping_badge_desc: '',
        is_tax_exempt: false,
        is_featured: false,
        display_order: 0 as number | '',
        wholesale_active: false,
        wholesale_min_qty: 6,
        wholesale_discount_pct: 0,
        wholesale_price_usd: null as number | null,
        catalog_visibility: 'both' as CatalogVisibility,
    })

    const [productGallery, setProductGallery] = useState<string[]>([])
    const [variants, setVariants] = useState<any[]>([])
    const [deletedVariantIds, setDeletedVariantIds] = useState<string[]>([])

    const [useColor, setUseColor] = useState(true)
    const [variantMode, setVariantMode] = useState<'sizes_only' | 'color' | 'model'>('color')
    const [variantInput, setVariantInput] = useState({
        colorName: '',
        colorHex: '#000000',
        defaultStock: 10 as number | '',
        priceOverride: '' as number | '',
        penaltyOverride: '' as number | '',
        compareAtOverride: '' as number | '',
        costOverride: '' as number | '',
        images: [] as string[]
    })

    // 💎 Estados UI Mobile-First: Desplegable de Costo, Ayudas (?) y Guía "¿Qué hacer?"
    const [isCostPanelOpen, setIsCostPanelOpen] = useState(false)
    const [activePriceHelp, setActivePriceHelp] = useState<'base' | 'penalty' | 'compare' | null>(null)
    const [openWhatToDoId, setOpenWhatToDoId] = useState<string | null>(null)

    const [hasVariants, setHasVariants] = useState(false)
    const [simpleStock, setSimpleStock] = useState<number | ''>(10)
    const [sizeInputValue, setSizeInputValue] = useState('')
    const [sizeTags, setSizeTags] = useState<string[]>([])
    // 🚀 ELITE: Divulgación Progresiva para precios de variantes y paquetes de tallas
    const [showVariantPricing, setShowVariantPricing] = useState(false)

    const handleAddSizePack = (packSizes: string[]) => {
        const cleanPacks = packSizes.map(s => s.toUpperCase());
        const combined = Array.from(new Set([...sizeTags, ...cleanPacks]));
        setSizeTags(combined);
        setIsDirty(true);
    }
    const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null)

    const [existingCategories, setExistingCategories] = useState<string[]>([])
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false)
    const categoryDropdownRef = useRef<HTMLDivElement>(null)
    const [storeSlug, setStoreSlug] = useState<string>('');
    const [copiedMagicLink, setCopiedMagicLink] = useState(false);

    useEffect(() => {
        if (!storeSettings?.id) return;
        supabase
            .from('stores')
            .select('slug')
            .eq('id', storeSettings.id)
            .single()
            .then(({ data }: { data: { slug: string } | null }) => {
                if (data?.slug) setStoreSlug(data.slug);
            });
    }, [storeSettings?.id, supabase]);

    useEffect(() => {
        const fetchCategories = async () => {
            if (!storeSettings?.id) return
            const { data } = await supabase.from('products').select('category').eq('store_id', storeSettings.id)
            if (data) {
                const uniqueCategories = Array.from(new Set(data.map((p: any) => p.category).filter(Boolean))) as string[]
                setExistingCategories(uniqueCategories.sort())
            }
        }
        fetchCategories()
    }, [storeSettings?.id, supabase])

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
                setIsCategoryDropdownOpen(false)
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])









    // AUTO-PRELLENADO Y AUTO-SCROLL DE LA ACADEMIA PREZISO (POLIMÓRFICO FOODTECH / RETAIL)
    useEffect(() => {
        if (!productId) {
            if (isRestaurant) {
                // Dominio Gastronómico (Appetite-First)
                if (isMission1) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Hamburguesa Doble Smash Clásica',
                        category: 'Hamburguesas',
                        price: 9.5,
                        description: 'Dos carnes smash de 100g, doble queso cheddar fundido, cebolla crispy y salsa secreta en pan brioche artesanal.',
                        image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=600'
                    }))
                }
                if (isMission2) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Hamburguesa Especial Bacon BBQ',
                        category: 'Hamburguesas',
                        price: 12,
                        description: 'Doble carne angus, tocineta ahumada crujiente, queso americano y salsa BBQ de la casa.',
                        image_url: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?q=80&w=600'
                    }))
                    setFoodModifiers([
                        {
                            id: `temp-group-${Date.now()}`,
                            name: 'Punto de Cocción de la Carne',
                            is_required: true,
                            min_selections: 1,
                            max_selections: 1,
                            modifier_options: [
                                { id: `temp-opt-1`, name: 'Término Medio (Jugosa)', price_adjustment_usd: 0 },
                                { id: `temp-opt-2`, name: 'Bien Cocida', price_adjustment_usd: 0 }
                            ]
                        }
                    ])
                    setTimeout(() => document.getElementById('tour-food-modifiers')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
                if (isMission3) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Pizza Familiar Cuatro Quesos',
                        category: 'Pizzas',
                        price: 15,
                        compareAt: 19,
                        shipping_badge_title: '⏱️ 15-20 min',
                        shipping_badge_desc: 'Horneada al momento a la piedra',
                        is_featured: true,
                        image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?q=80&w=600'
                    }))
                    setTimeout(() => document.getElementById('tour-step-3-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
                if (isMission4) {
                    setFormData(prev => ({
                        ...prev,
                        name: 'Parrilla Mixta Mar y Tierra',
                        category: 'Parrillas',
                        price: 25,
                        penalty: 3,
                        image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=600'
                    }))
                    setTimeout(() => document.getElementById('tour-step-4-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
            } else {
                // Dominio Retail (Moda, Calzado, Tecnología)
                if (isMission2) {
                    setFormData(prev => ({ ...prev, name: 'Zapatos Nike Air Max (Prueba)', category: 'Calzado', price: 120, image_url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=600' }))
                    setTimeout(() => document.getElementById('tour-step-2-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
                if (isMission3) {
                    setFormData(prev => ({ ...prev, name: 'Reloj Inteligente Pro', category: 'Electrónica', price: 45, image_url: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?q=80&w=600' }))
                    setTimeout(() => document.getElementById('tour-step-3-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
                if (isMission4) {
                    setFormData(prev => ({ ...prev, name: 'Perfume Importado Premium', category: 'Belleza', price: 50, image_url: 'https://images.unsplash.com/photo-1587017539504-67cfbddac569?q=80&w=735&auto=format&fit=crop' }))
                    setTimeout(() => document.getElementById('tour-step-4-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 800)
                }
            }
        }
    }, [isMission1, isMission2, isMission3, isMission4, productId, isRestaurant])


    const addSizeFromInput = (value: string = sizeInputValue) => {
        const cleanValue = value.replace(/,/g, '').trim().toUpperCase()
        if (cleanValue && !sizeTags.includes(cleanValue)) {
            setSizeTags(prev => [...prev, cleanValue])
            setSizeInputValue('')
            setIsDirty(true)
        }
    }

    const handleSizeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            addSizeFromInput()
        }
    }

    const handleSizeBlur = () => { if (sizeInputValue.trim() !== '') addSizeFromInput() }

    const handleQuickPillClick = (e: React.MouseEvent, size: string) => {
        e.preventDefault()
        if (!sizeTags.includes(size.toUpperCase())) {
            setSizeTags([...sizeTags, size.toUpperCase()])
            setIsDirty(true)
        }
    }

    const handleSizeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value
        if (val.endsWith(',')) addSizeFromInput(val)
        else setSizeInputValue(val)
    }

    const removeSizeTag = (sizeToRemove: string) => {
        setSizeTags(sizeTags.filter(s => s !== sizeToRemove))
        setIsDirty(true)
    }

    const updateForm = (field: string, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }))
        setIsDirty(true)
    }

    const updateVariantInput = (field: string, value: any) => {
        setVariantInput(prev => ({ ...prev, [field]: value }))
        setIsDirty(true)
    }



    // 💎 SANEAMIENTO AUTOMÁTICO: Si el usuario vacía el input o pone 0, se resetea a null para que herede
    const updateVariantOverride = (id: string, field: string, value: any) => {
        let sanitizedValue = value;
        if (field.startsWith('override_')) {
            const num = Number(value);
            if (value === '' || value === null || value === undefined || isNaN(num) || num <= 0) {
                sanitizedValue = null; // Vuelve a heredar el precio base
            } else {
                sanitizedValue = num;
            }
        }

        setVariants(variants.map(v => {
            if (v.id === id) return { ...v, [field]: sanitizedValue }
            return v
        }))
        setIsDirty(true)
    }

    // 🚀 ELITE: Sincronizador de Colorway a nivel de Grupo completo
    const updateVariantGroupColor = (oldColorName: string, newColorName: string, newColorHex: string) => {
        setVariants(prev => prev.map(v => {
            if (v.color_name === oldColorName) {
                return {
                    ...v,
                    color_name: newColorName,
                    color_hex: newColorHex
                }
            }
            return v
        }))
        setIsDirty(true)
        const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, customClass: { popup: 'bg-neutral-900 text-white rounded-lg text-xs font-semibold' } })
        Toast.fire({ icon: 'success', title: `Color actualizado en todas las tallas de "${oldColorName}"` })
    }

    // 🚀 ELITE: Interceptor con alerta de confirmación para evitar desincronizaciones accidentales
    const handleVariantColorChangeWithGuard = (targetVariant: any, newName: string, newHex: string) => {
        // Si no hay cambios reales de valor, ignorar
        if (targetVariant.color_name === newName && targetVariant.color_hex === newHex) return;

        const siblings = variants.filter(item => item.color_name === targetVariant.color_name);

        // Si existen múltiples tallas compartiendo este color, exigimos confirmación estricta
        if (siblings.length > 1) {
            Swal.fire({
                title: '¿Sincronizar todo el grupo?',
                html: `Se detectaron <b>${siblings.length} tallas</b> asociadas al color <b>${targetVariant.color_name}</b>.<br><br>¿Deseas aplicar este nuevo color a todas las tallas del grupo o cancelar la acción?`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#0a0a0a',
                cancelButtonColor: '#737373',
                confirmButtonText: 'Sí, aplicar a todas',
                cancelButtonText: 'Cancelar',
                reverseButtons: true,
                customClass: {
                    popup: 'rounded-2xl font-sans text-xs p-6 shadow-xl border border-neutral-200/60',
                    confirmButton: 'rounded-xl text-xs font-bold px-4 py-2.5 bg-neutral-950 text-white',
                    cancelButton: 'rounded-xl text-xs font-bold px-4 py-2.5 bg-neutral-100 text-neutral-700 border border-neutral-200'
                }
            }).then((result) => {
                if (result.isConfirmed) {
                    // OK: Se le cambia a todos automáticamente
                    updateVariantGroupColor(targetVariant.color_name, newName, newHex);
                } else {
                    // CANCELAR O CLIC FUERA: No cambia nada
                    // Forzamos un re-render suave para que el selector visual revierta al color original
                    setVariants([...variants]);
                }
            });
        } else {
            // Si es un SKU con color exclusivo (sin tallas hermanas), actualiza directo
            updateVariantOverride(targetVariant.id, 'color_name', newName);
            updateVariantOverride(targetVariant.id, 'color_hex', newHex);
        }
    };

    // 🚀 DETECTOR DE CAMPAÑAS PROMOCIONALES ACTIVAS VINCULADAS A ESTE PRODUCTO
    const [linkedActivePromos, setLinkedActivePromos] = useState<any[]>([])
    const [isUnlinkingPromo, setIsUnlinkingPromo] = useState(false)

    useEffect(() => {
        if (!productId || !storeSettings?.id) return
        const fetchLinkedPromos = async () => {
            const { data } = await supabase
                .from('promotions')
                .select('id, title, promo_type, discount_percentage, bogo_buy, bogo_pay, is_active, expires_at, linked_products')
                .eq('store_id', storeSettings.id)
                .eq('is_active', true)

            if (data) {
                const nowMs = Date.now()
                const matching = data.filter((p: any) => {
                    if (p.expires_at && new Date(p.expires_at).getTime() <= nowMs) return false
                    return Array.isArray(p.linked_products) && p.linked_products.some((id: any) => String(id) === String(productId))
                })
                setLinkedActivePromos(matching)
            }
        }
        fetchLinkedPromos()
    }, [productId, storeSettings?.id, supabase])

    const bestActiveCampaign = useMemo(() => {
        if (linkedActivePromos.length === 0) return null
        const getEff = (p: any) =>
            p.promo_type === 'percentage'
                ? Number(p.discount_percentage || 0)
                : p.promo_type === 'bogo' && Number(p.bogo_buy) > 0
                    ? ((Number(p.bogo_buy) - Number(p.bogo_pay)) / Number(p.bogo_buy)) * 100
                    : 0
        return linkedActivePromos.reduce((best, curr) => (getEff(curr) > getEff(best) ? curr : best), linkedActivePromos[0])
    }, [linkedActivePromos])

    const handleUnlinkFromCampaign = async (promoToUnlink: any) => {
        if (!productId || !promoToUnlink?.id) return
        setIsUnlinkingPromo(true)
        try {
            const updatedLinked = (promoToUnlink.linked_products || []).filter((id: any) => String(id) !== String(productId))
            const { error } = await supabase
                .from('promotions')
                .update({ linked_products: updatedLinked })
                .eq('id', promoToUnlink.id)

            if (error) throw error

            setLinkedActivePromos(prev => prev.filter(p => p.id !== promoToUnlink.id))
            await revalidateStoreCache(storeSlug, storeSettings?.id)

            const Toast = Swal.mixin({
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2200,
                customClass: { popup: 'bg-neutral-900 text-white rounded-xl text-xs font-semibold border border-neutral-800' }
            })
            Toast.fire({ icon: 'success', title: `Excluido de "${promoToUnlink.title}"` })
        } catch {
            Swal.fire({ title: 'Error', text: 'No se pudo desvincular de la campaña.', icon: 'error', confirmButtonColor: '#171717' })
        } finally {
            setIsUnlinkingPromo(false)
        }
    }

    const math = useMemo(() => {
        const cashPrice = Number(formData.price) || 0
        const markup = Number(formData.penalty) || 0
        const listPrice = Number((cashPrice + markup).toFixed(2))
        const rawCompareAt = Number(formData.compareAt) || 0

        // Costo Unitario Real: Solo se activa cuando el usuario ingresa un costo mayor a 0 (Evita el falso 100% cuando está vacío o en 0.00)
        const rawCostNum = Number(formData.cost)
        const hasCost = formData.cost !== '' && formData.cost !== null && formData.cost !== undefined && !isNaN(rawCostNum) && rawCostNum > 0
        const unitCost = hasCost ? Number(rawCostNum.toFixed(2)) : null

        const isCompareAtValid = rawCompareAt > listPrice && listPrice > 0
        const isCompareAtInvalid = rawCompareAt > 0 && rawCompareAt <= listPrice

        // Precio tachado sugerido: +15% fijo sobre el precio de vitrina redondeado a entero (No salta mientras el usuario escribe)
        const suggestedCompareAt = Math.ceil(listPrice * 1.15)

        // Impacto si el producto está dentro de una Campaña Activa (Porcentual o BOGO 2x1 / 3x2)
        const campaignDiscountPct =
            bestActiveCampaign && bestActiveCampaign.promo_type === 'percentage' && Number(bestActiveCampaign.discount_percentage) > 0
                ? Number(bestActiveCampaign.discount_percentage)
                : 0

        const bogoEffectiveDiscountPct =
            bestActiveCampaign && bestActiveCampaign.promo_type === 'bogo' && Number(bestActiveCampaign.bogo_buy) > 0 && Number(bestActiveCampaign.bogo_pay) > 0 && Number(bestActiveCampaign.bogo_buy) > Number(bestActiveCampaign.bogo_pay)
                ? Number((((Number(bestActiveCampaign.bogo_buy) - Number(bestActiveCampaign.bogo_pay)) / Number(bestActiveCampaign.bogo_buy)) * 100).toFixed(2))
                : 0

        const hasCampaignOverride = campaignDiscountPct > 0
        const finalStoreListPrice = hasCampaignOverride
            ? Number((listPrice * (1 - campaignDiscountPct / 100)).toFixed(2))
            : listPrice
        const finalStoreCashPrice = hasCampaignOverride
            ? Number((cashPrice * (1 - campaignDiscountPct / 100)).toFixed(2))
            : cashPrice
        const finalStoreCompareAt = hasCampaignOverride
            ? listPrice
            : (isCompareAtValid ? rawCompareAt : 0)

        const promoDiscountPercent = hasCampaignOverride
            ? Math.round(campaignDiscountPct)
            : (isCompareAtValid ? Math.round(((rawCompareAt - listPrice) / rawCompareAt) * 100) : 0)

        const effectiveFxSavings = Number((finalStoreListPrice - finalStoreCashPrice).toFixed(2))
        const discountPercent = finalStoreListPrice > 0 ? Math.round((effectiveFxSavings / finalStoreListPrice) * 100) : 0
        const refBs = finalStoreListPrice * activeRate

        // 1. CÁLCULO FISCAL: Solo aplica si el perfil en Configuración es Contribuyente Ordinario o Especial
        const isTaxableStore = storeSettings?.fiscalProfile === 'ordinary' || storeSettings?.fiscalProfile === 'special'
        const taxRatePct = isTaxableStore && !formData.is_tax_exempt ? Number(storeSettings?.defaultTaxPercentage ?? 16) : 0
        const taxAmountOnCash = Number((cashPrice * (taxRatePct / 100)).toFixed(2))
        const cashPriceWithTax = Number((cashPrice + taxAmountOnCash).toFixed(2))
        const taxAmountOnList = Number((listPrice * (taxRatePct / 100)).toFixed(2))
        const listPriceWithTax = Number((listPrice + taxAmountOnList).toFixed(2))

        // 2. RENTABILIDAD SOBRE PRECIO BASE (SIN IVA)
        const netProfitCash = unitCost !== null ? Number((cashPrice - unitCost).toFixed(2)) : null
        const grossMarginCashPct = unitCost !== null && cashPrice > 0
            ? Number((((cashPrice - unitCost) / cashPrice) * 100).toFixed(1))
            : null
        const markupOnCostPct = unitCost !== null && unitCost > 0
            ? Number((((cashPrice - unitCost) / unitCost) * 100).toFixed(1))
            : null

        const netProfitList = unitCost !== null ? Number((listPrice - unitCost).toFixed(2)) : null
        const grossMarginListPct = unitCost !== null && listPrice > 0
            ? Number((((listPrice - unitCost) / listPrice) * 100).toFixed(1))
            : null

        // 3. DIAGNÓSTICO INTELIGENTE DE PÉRDIDAS CON GUÍA "¿QUÉ HACER?"
        interface ErosionScenario {
            id: string
            title: string
            summary: string
            whatToDo: string
            suggestedBasePrice: number | null
            suggestedWholesalePct?: number | null
            netRevenueUsd: number
            profitUsd: number
            marginPct: number
            status: 'loss' | 'critical' | 'healthy'
        }

        const erosionScenarios: ErosionScenario[] = []

        if (unitCost !== null && cashPrice > 0) {
            const safeBasePrice20 = Math.ceil(unitCost / 0.8)

            // CASO RAÍZ: Si el Precio de Venta ya es menor al costo, mostramos SOLO esta alerta raíz
            if (cashPrice < unitCost) {
                const lossUsd = Number((unitCost - cashPrice).toFixed(2))
                erosionScenarios.push({
                    id: 'base_cash_loss',
                    title: 'Tu precio de venta es menor a tu costo',
                    summary: `Lo vendes en $${cashPrice.toFixed(2)}, pero a ti te cuesta $${unitCost.toFixed(2)}. Pierdes $${lossUsd.toFixed(2)} en cada venta.`,
                    whatToDo: `Para no perder dinero, sube el "1. Precio de Venta" por encima de $${unitCost.toFixed(2)} (por ejemplo a $${safeBasePrice20.toFixed(2)} para ganar un 20% libre), o revisa si escribiste mal el costo.`,
                    suggestedBasePrice: safeBasePrice20,
                    netRevenueUsd: cashPrice,
                    profitUsd: -lossUsd,
                    marginPct: -100,
                    status: 'loss'
                })
            } else {
                // Si el precio base es saludable (>= costo), auditamos si algún descuento activo perfora el costo
                const checkDiscountChannel = (
                    id: string,
                    title: string,
                    discountDesc: string,
                    netRev: number,
                    whatToDo: string,
                    minSafeBasePrice: number | null = null,
                    safeWholesalePct: number | null = null
                ) => {
                    const cleanRev = Number(netRev.toFixed(2))
                    const prof = Number((cleanRev - unitCost).toFixed(2))
                    const marg = cleanRev > 0 ? Number(((prof / cleanRev) * 100).toFixed(1)) : -100
                    if (cleanRev < unitCost) {
                        erosionScenarios.push({
                            id,
                            title,
                            summary: `Con ${discountDesc}, recibes $${cleanRev.toFixed(2)} y pierdes $${Math.abs(prof).toFixed(2)} por unidad (tu costo es $${unitCost.toFixed(2)}).`,
                            whatToDo,
                            suggestedBasePrice: minSafeBasePrice,
                            suggestedWholesalePct: safeWholesalePct,
                            netRevenueUsd: cleanRev,
                            profitUsd: prof,
                            marginPct: marg,
                            status: 'loss'
                        })
                    }
                }

                // Canal A: Campaña Promocional Activa (Porcentaje o BOGO)
                if (bestActiveCampaign) {
                    if (campaignDiscountPct > 0) {
                        const neededBase = Math.ceil(unitCost / (1 - campaignDiscountPct / 100))
                        checkDiscountChannel(
                            'active_campaign',
                            `Pérdida en campaña "${bestActiveCampaign.title}"`,
                            `el descuento de -${campaignDiscountPct}%`,
                            finalStoreCashPrice,
                            `El descuento de esta campaña (-${campaignDiscountPct}%) supera tu margen de ganancia. Puedes tocar el botón "Excluir de esta campaña" aquí abajo, o subir el Precio de Venta al menos a $${neededBase.toFixed(2)}.`,
                            neededBase
                        )
                    } else if (bogoEffectiveDiscountPct > 0) {
                        const bogoUnitRev = cashPrice * (Number(bestActiveCampaign.bogo_pay) / Number(bestActiveCampaign.bogo_buy))
                        const neededBase = Math.ceil(unitCost * (Number(bestActiveCampaign.bogo_buy) / Number(bestActiveCampaign.bogo_pay)))
                        checkDiscountChannel(
                            'active_bogo',
                            `Pérdida en promoción ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay} "${bestActiveCampaign.title}"`,
                            `la promoción ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay}`,
                            bogoUnitRev,
                            `En un ${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay} entregas ${bestActiveCampaign.bogo_buy} unidades pero cobras ${bestActiveCampaign.bogo_pay}. Excluye este producto de la campaña o sube su Precio de Venta por encima de $${neededBase.toFixed(2)}.`,
                            neededBase
                        )
                    }
                }

                // Canal B: Regla Mayorista (Precio Fijo / Individual / Global de la Tienda)
                if (formData.catalog_visibility !== 'retail_only') {
                    const fixedWholesale = toPositiveNumberOrNull(formData.wholesale_price_usd)
                    const isIndividualWholesale = formData.wholesale_active && Number(formData.wholesale_discount_pct) > 0
                    const isGlobalWholesale = !formData.wholesale_active && Boolean(storeSettings?.wholesaleConfig?.active) && Number(storeSettings?.wholesaleConfig?.discount_percentage) > 0
                    const activeWholesalePct = isIndividualWholesale
                        ? Number(formData.wholesale_discount_pct)
                        : isGlobalWholesale
                            ? Number(storeSettings?.wholesaleConfig?.discount_percentage)
                            : 0

                    if (fixedWholesale !== null && fixedWholesale < unitCost) {
                        checkDiscountChannel(
                            'wholesale',
                            'Pérdida en tu Precio Fijo al Mayor',
                            `tu precio fijo mayorista ($${fixedWholesale.toFixed(2)})`,
                            fixedWholesale,
                            `Tu precio fijo al mayor ($${fixedWholesale.toFixed(2)}) está por debajo de tu costo ($${unitCost.toFixed(2)}). Súbelo en el bloque "Catálogo Mayorista" por encima de $${unitCost.toFixed(2)}.`,
                            null,
                            null
                        )
                    } else if (fixedWholesale === null && activeWholesalePct > 0 && activeWholesalePct < 100) {
                        const wholesaleRev = cashPrice * (1 - activeWholesalePct / 100)
                        const maxSafePct = Math.max(0, Math.floor(((cashPrice - unitCost) / cashPrice) * 100))
                        const recommendedSafeWholesalePct = Math.max(5, Math.min(15, Math.floor(maxSafePct * 0.7)))
                        checkDiscountChannel(
                            'wholesale',
                            isIndividualWholesale ? 'Pérdida en tu Regla Mayorista Individual' : 'Pérdida con tu Descuento Mayorista Global',
                            `tu descuento al mayor de -${activeWholesalePct}%`,
                            wholesaleRev,
                            isIndividualWholesale
                                ? `Con tu precio actual ($${cashPrice.toFixed(2)}) y costo ($${unitCost.toFixed(2)}), el descuento al mayor máximo sin perder dinero es ${maxSafePct}%. Toca el botón para bajarlo a un ${recommendedSafeWholesalePct}% seguro.`
                                : `Tienes un descuento al mayor global de -${activeWholesalePct}% en tu tienda. Toca el botón para asignarle a este producto una regla individual segura del ${recommendedSafeWholesalePct}%, o baja el descuento general en Configuración > Reglas de Negocio.`,
                            null,
                            recommendedSafeWholesalePct
                        )
                    }
                }

                // Canal C: Programa de Afiliados / Promotores
                if (storeSettings?.affiliateConfig?.active) {
                    const buyerDisc = Number(storeSettings.affiliateConfig.buyer_discount_pct || 0)
                    const commPct = Number(storeSettings.affiliateConfig.global_commission_pct || 0)
                    if (buyerDisc + commPct > 0) {
                        const pricePaidByBuyer = cashPrice * (1 - buyerDisc / 100)
                        const commissionUsd = pricePaidByBuyer * (commPct / 100)
                        const netAfterAffiliate = pricePaidByBuyer - commissionUsd
                        checkDiscountChannel(
                            'affiliate',
                            'Pérdida en ventas con Código de Afiliado',
                            `el -${buyerDisc}% al cliente y -${commPct}% de comisión al promotor`,
                            netAfterAffiliate,
                            `Cuando venden con código de afiliado se descuenta un ${buyerDisc}% al comprador y pagas ${commPct}% de comisión. Sube ligeramente el Precio de Venta o reduce los porcentajes de afiliados en Configuración > Reglas de Negocio.`
                        )
                    }
                }
            }
        }

        // 4. AUDITORÍA DE VARIANTES EN RIESGO
        const variantsBelowCost = hasVariants
            ? variants.filter(v => {
                const vPrice = v.override_usd_price !== null && v.override_usd_price !== undefined && v.override_usd_price !== ''
                    ? Number(v.override_usd_price)
                    : cashPrice
                const vCost = v.override_cost_usd !== null && v.override_cost_usd !== undefined && v.override_cost_usd !== ''
                    ? Number(v.override_cost_usd)
                    : unitCost
                return vCost !== null && vPrice > 0 && vPrice < vCost
            })
            : []

        const lossScenarios = erosionScenarios.filter(s => s.status === 'loss')
        const criticalScenarios = erosionScenarios.filter(s => s.status === 'critical')

        return {
            cashPrice,
            markup,
            listPrice,
            rawCompareAt,
            hasCost,
            unitCost,
            isCompareAtValid,
            isCompareAtInvalid,
            suggestedCompareAt,
            hasCampaignOverride,
            campaignDiscountPct,
            bogoEffectiveDiscountPct,
            finalStoreListPrice,
            finalStoreCashPrice,
            finalStoreCompareAt,
            effectiveFxSavings,
            promoDiscountPercent,
            discountPercent,
            refBs,
            isTaxableStore,
            taxRatePct,
            taxAmountOnCash,
            cashPriceWithTax,
            taxAmountOnList,
            listPriceWithTax,
            netProfitCash,
            grossMarginCashPct,
            markupOnCostPct,
            netProfitList,
            grossMarginListPct,
            erosionScenarios,
            lossScenarios,
            criticalScenarios,
            variantsBelowCost
        }
    }, [
        formData.price,
        formData.penalty,
        formData.compareAt,
        formData.cost,
        formData.is_tax_exempt,
        formData.wholesale_active,
        formData.wholesale_min_qty,
        formData.wholesale_discount_pct,
        formData.wholesale_price_usd,
        formData.catalog_visibility,
        activeRate,
        bestActiveCampaign,
        storeSettings,
        hasVariants,
        variants
    ])

    // 🛡️ MEMORIA DE PRECIO BASE ORIGINAL (Para saber si el usuario lo modificó en esta sesión)
    const initialBasePriceRef = useRef<number | null>(null);

    // Solo cuenta como precio propio si es estrictamente un número mayor a 0
    const variantsWithCustomPrice = useMemo(() => {
        if (!hasVariants || !variants || variants.length === 0) return []
        return variants.filter(v => Number(v.override_usd_price || 0) > 0)
    }, [hasVariants, variants])

    // 💎 DETECTOR DE INTENCIÓN: Solo es true si el comerciante cambió el precio base original
    const isBasePriceModified = useMemo(() => {
        if (initialBasePriceRef.current === null) return false;
        const current = Number(formData.price || 0);
        return current !== initialBasePriceRef.current;
    }, [formData.price]);

    const scrollToVariantMatrix = () => {
        const el = document.getElementById('tour-step-2-matrix')
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
            // Abrimos la primera variante con precio desacoplado para edición inmediata
            if (variantsWithCustomPrice.length > 0) {
                setExpandedVariantId(variantsWithCustomPrice[0].id)
            }
        }
    }

    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (isDirty) { e.preventDefault(); e.returnValue = ''; }
        }
        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => window.removeEventListener('beforeunload', handleBeforeUnload)
    }, [isDirty])

    useEffect(() => {
        if (productId) {
            const fetchProduct = async () => {
                const { data: product, error } = await supabase
                    .from('products')
                    .select(`
        *, 
        product_variants(*),
        product_modifier_groups(
          modifier_groups(
            *,
            modifier_options(*)
          )
        )
    `)
                    .eq('id', productId)
                    .single()

                if (product.product_modifier_groups) {
                    const rawModifiers = product.product_modifier_groups.map((pmg: any) => pmg.modifier_groups).filter(Boolean)
                    setFoodModifiers(rawModifiers)
                }
                if (error || !product) {
                    Swal.fire({
                        title: 'Error',
                        text: 'El producto solicitado no existe.',
                        icon: 'error',
                        confirmButtonColor: '#171717',
                        customClass: { popup: 'rounded-xl font-sans text-xs' }
                    })
                    router.push('/admin/inventory')
                    return
                }
                // 🚀 Memorizamos el precio base original para el centinela reactivo
                initialBasePriceRef.current = Number(product.usd_cash_price || 0);

                setFormData({
                    name: product.name,
                    sku: product.sku || '',
                    category: product.category,
                    description: product.description || '',
                    image_url: product.image_url || '',
                    price: product.usd_cash_price || 0,
                    penalty: product.usd_penalty || 0,
                    compareAt: product.compare_at_usd || '',
                    cost: product.cost_usd !== null && product.cost_usd !== undefined ? Number(product.cost_usd) : '',
                    status: product.status || 'active',
                    shipping_badge_title: product.shipping_badge_title || '',
                    shipping_badge_desc: product.shipping_badge_desc || '',
                    is_tax_exempt: product.is_tax_exempt || false,
                    is_featured: product.is_featured || false,
                    display_order: product.display_order || 0,
                    wholesale_active: product.wholesale_active || false,
                    wholesale_min_qty: product.wholesale_min_qty || 6,
                    wholesale_discount_pct: product.wholesale_discount_pct || 0,
                    wholesale_price_usd: toPositiveNumberOrNull(product.wholesale_price_usd),
                    catalog_visibility: normalizeCatalogVisibility(product.catalog_visibility),
                })

                setProductGallery(product.gallery || [])

                if (product.product_variants && product.product_variants.length > 0) {
                    setVariants(product.product_variants.sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)))
                    setHasVariants(true)
                } else {
                    setVariants([])
                    setHasVariants(false)
                    setSimpleStock(product.stock || 0)
                }
                setLoading(false)
                setIsDirty(false)
            }
            fetchProduct()
        } else {
            setLoading(false)
        }
    }, [productId, router, supabase])

    const handleExit = (e?: React.MouseEvent) => {
        if (e) e.preventDefault()
        if (!isDirty) return router.back()

        Swal.fire({
            title: '¿Salir sin guardar?',
            text: 'Tienes cambios pendientes de registrar.',
            icon: 'warning',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'Descartar cambios',
            denyButtonText: 'Guardar cambios',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#dc2626',
            denyButtonColor: '#171717',
            customClass: {
                popup: 'rounded-xl font-sans p-6 shadow-sm',
                confirmButton: 'rounded-lg text-xs font-semibold px-4 py-2',
                denyButton: 'rounded-lg text-xs font-semibold px-4 py-2',
                cancelButton: 'rounded-lg text-xs font-semibold px-4 py-2'
            }
        }).then((result) => {
            if (result.isConfirmed) { setIsDirty(false); router.back() }
            else if (result.isDenied) { handleSave() }
        })
    }

    const handleImageUpload = async (files: FileList | File[], target: 'main' | 'productGallery' | 'variant', variantId?: string) => {
        const fileArray = Array.from(files)
        if (fileArray.length === 0) return

        try {
            setUploading(true)

            if (target === 'main') {
                const file = fileArray[0]
                if (!file.type.startsWith('image/')) throw new Error('Solo se permiten archivos de imagen')
                const compressedFile = await compressImage(file, 1080, 0.8)
                const fileName = `main-${Date.now()}-${Math.random().toString(36).substring(2)}.jpg`
                const { error } = await supabase.storage.from('variants').upload(fileName, compressedFile)
                if (error) throw error
                const { data: { publicUrl } } = supabase.storage.from('variants').getPublicUrl(fileName)
                updateForm('image_url', publicUrl)
            }
            else if (target === 'productGallery') {
                const currentSlots = 3 - productGallery.length
                if (currentSlots <= 0) return Swal.fire({ title: 'Límite alcanzado', text: 'Máximo 3 fotos para la galería principal', icon: 'warning', confirmButtonColor: '#171717' })
                const filesToUpload = fileArray.slice(0, currentSlots)

                const uploadPromises = filesToUpload.map(async (file) => {
                    if (!file.type.startsWith('image/')) return null
                    const compressedFile = await compressImage(file, 800, 0.7)
                    const fileName = `pgal-${Date.now()}-${Math.random().toString(36).substring(2)}.jpg`
                    const { error } = await supabase.storage.from('variants').upload(fileName, compressedFile)
                    if (!error) {
                        const { data: { publicUrl } } = supabase.storage.from('variants').getPublicUrl(fileName)
                        return publicUrl
                    }
                    return null
                })

                const newUrls = (await Promise.all(uploadPromises)).filter(Boolean) as string[]
                setProductGallery(prev => [...prev, ...newUrls])
                setIsDirty(true)
            }
            else if (target === 'variant') {
                if (variantId) {
                    const file = fileArray[0]
                    if (!file.type.startsWith('image/')) throw new Error('Solo se permiten archivos de imagen')
                    const compressedFile = await compressImage(file, 800, 0.7)
                    const fileName = `var-${Date.now()}-${Math.random().toString(36).substring(2)}.jpg`
                    const { error } = await supabase.storage.from('variants').upload(fileName, compressedFile)
                    if (error) throw error
                    const { data: { publicUrl } } = supabase.storage.from('variants').getPublicUrl(fileName)

                    setVariants(prev => prev.map(v => {
                        if (v.id === variantId) {
                            return { ...v, variant_image: publicUrl, gallery: [publicUrl] }
                        }
                        return v
                    }))
                    setIsDirty(true)

                } else {
                    const currentSlots = 3 - variantInput.images.length
                    if (currentSlots <= 0) return Swal.fire({ title: 'Límite alcanzado', text: 'Máximo 3 fotos por variante de producto', icon: 'warning', confirmButtonColor: '#171717' })
                    const filesToUpload = fileArray.slice(0, currentSlots)

                    const uploadPromises = filesToUpload.map(async (file) => {
                        if (!file.type.startsWith('image/')) return null
                        const compressedFile = await compressImage(file, 800, 0.7)
                        const fileName = `var-${Date.now()}-${Math.random().toString(36).substring(2)}.jpg`
                        const { error } = await supabase.storage.from('variants').upload(fileName, compressedFile)
                        if (!error) {
                            const { data: { publicUrl } } = supabase.storage.from('variants').getPublicUrl(fileName)
                            return publicUrl
                        }
                        return null
                    })

                    const newUrls = (await Promise.all(uploadPromises)).filter(Boolean) as string[]
                    setVariantInput(prev => ({ ...prev, images: [...prev.images, ...newUrls] }))
                    setIsDirty(true)
                }
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Ocurrió un error inesperado';
            Swal.fire({ title: 'Error', text: errorMessage, icon: 'error', confirmButtonColor: '#171717' });
        } finally {
            setUploading(false)
            if (target === 'main' && mainImageInputRef.current) mainImageInputRef.current.value = ''
            if (target === 'productGallery' && productGalleryInputRef.current) productGalleryInputRef.current.value = ''
            if (target === 'variant' && variantImageInputRef.current) variantImageInputRef.current.value = ''
        }
    }

    const removeImageFromGallery = (index: number) => {
        const newImages = [...productGallery]
        newImages.splice(index, 1)
        setProductGallery(newImages)
        setIsDirty(true)
    }

    const removeImageFromVariantInput = (index: number) => {
        const newImages = [...variantInput.images]
        newImages.splice(index, 1)
        updateVariantInput('images', newImages)
    }

    const addVariantGroup = () => {
        if (sizeInputValue.trim() !== '') addSizeFromInput()

        const rawTags = sizeInputValue.trim() !== '' && !sizeTags.includes(sizeInputValue.trim().toUpperCase())
            ? [...sizeTags, sizeInputValue.trim().toUpperCase().replace(/,/g, '')]
            : sizeTags;

        const cleanColorName = variantInput.colorName.trim();

        // Validación inteligente 1D / 2D
        if (useColor && !cleanColorName) {
            return Swal.fire({ title: 'Falta el Color', text: 'Escriba un nombre para el color o desactive la casilla "Con color" si el producto solo tiene tallas.', icon: 'warning', confirmButtonColor: '#171717' })
        }
        if (!useColor && !cleanColorName && rawTags.length === 0) {
            return Swal.fire({ title: 'Faltan Datos', text: 'Agregue al menos una talla (ej: 28, 30, M) o escriba un nombre de opción.', icon: 'warning', confirmButtonColor: '#171717' })
        }

        // Si desactivó el color y dejó el nombre vacío, es un producto de "Solo Tallas" -> asignamos 'Talla'
        const resolvedColorName = cleanColorName || 'Talla';
        // Si puso un Color u Opción pero no puso tallas, es un producto de "Solo Color/Opción" -> asignamos 'ÚNICA'
        const tagsToUse = rawTags.length > 0 ? rawTags : ['ÚNICA'];

        const stockToApply = Number(variantInput.defaultStock) || 0
        const finalHex = useColor ? variantInput.colorHex : 'transparent'

        const newVariants = tagsToUse.map(s => ({
            id: `temp-${crypto.randomUUID()}`,
            color_name: resolvedColorName,
            color_hex: finalHex,
            size: s,
            stock: stockToApply,
            sku: generateSmartSKU(formData.category, `${formData.name || 'PRD'} ${resolvedColorName === 'Talla' ? '' : resolvedColorName} ${s}`),
            gallery: variantInput.images,
            variant_image: variantInput.images[0] || '',
            override_usd_price: variantInput.priceOverride !== '' ? Number(variantInput.priceOverride) : null,
            override_usd_penalty: variantInput.penaltyOverride !== '' ? Number(variantInput.penaltyOverride) : null,
            override_compare_at_usd: variantInput.compareAtOverride !== '' ? Number(variantInput.compareAtOverride) : null,
            override_cost_usd: variantInput.costOverride !== '' ? Number(variantInput.costOverride) : null,
        }))

        setVariants([...variants, ...newVariants])
        setVariantInput({ colorName: '', colorHex: '#000000', defaultStock: 10, priceOverride: '', penaltyOverride: '', compareAtOverride: '', costOverride: '', images: [] })
        setSizeTags([])
        setSizeInputValue('')
        setIsDirty(true)

        const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, customClass: { popup: 'bg-neutral-900 text-white rounded-lg text-xs font-semibold' } })
        Toast.fire({ icon: 'success', title: 'Variantes Generadas' })

        // 🚀 AVANCE AUTOMÁTICO AL PASO DE REVISIÓN DE MATRIZ EN RETAIL
        if (isMission2 && !isRestaurant && tourStep === 4) {
            setTourStep(5);
        }
    }

    const removeVariant = (id: string) => {
        if (!id.startsWith('temp-')) setDeletedVariantIds(prev => [...prev, id])
        setVariants(variants.filter(v => v.id !== id))
        setIsDirty(true)
    }

    const handleDeleteProduct = async () => {
        if (!productId) return;
        const confirm = await Swal.fire({
            title: '¿Eliminar producto?',
            text: 'Esta acción no se puede deshacer de forma directa.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            cancelButtonColor: '#171717',
            confirmButtonText: 'Confirmar Eliminación',
            cancelButtonText: 'Cancelar',
            customClass: { popup: 'rounded-xl font-sans text-xs' }
        });

        if (!confirm.isConfirmed) return;
        setSaving(true);
        try {
            const { data: orderItems, error: orderError } = await supabase.from('order_items').select('id').eq('product_id', productId).limit(1);
            if (orderError) throw orderError;

            if (orderItems && orderItems.length > 0) {
                await Swal.fire({
                    title: 'Historial detectado',
                    text: 'Este artículo tiene órdenes registradas. Por seguridad, se cambiará a estado "Borrador" (Oculto) para no alterar sus estadísticas históricas.',
                    icon: 'info',
                    confirmButtonColor: '#171717',
                    customClass: { popup: 'rounded-xl font-sans text-xs' }
                });
                const { error: updateError } = await supabase.from('products').update({ status: 'draft' }).eq('id', productId);
                if (updateError) throw updateError;
                return router.push('/admin/inventory');
            }

            const { error: varError } = await supabase.from('product_variants').delete().eq('product_id', productId);
            if (varError) throw varError;
            const { error: prodError } = await supabase.from('products').delete().eq('id', productId);
            if (prodError) throw prodError;
            await revalidateStoreCache(storeSlug, storeSettings?.id)

            setIsDirty(false);
            Swal.fire({ title: 'Eliminado', text: 'El producto se ha removido de su inventario.', icon: 'success', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } });
            router.push('/admin/inventory');
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Ocurrió un error inesperado';
            Swal.fire({ title: 'Error', text: errorMessage, icon: 'error', confirmButtonColor: '#171717' });
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async () => {
        if (hasVariants && sizeInputValue.trim() !== '') addSizeFromInput()
        if (!formData.name) return Swal.fire({ title: 'Falta información', text: 'El producto debe tener un nombre descriptivo.', icon: 'warning', confirmButtonColor: '#171717' });

        const priceNum = Number(formData.price);
        if (String(formData.price).trim() === '' || isNaN(priceNum) || priceNum < 0) {
            return Swal.fire({
                title: 'Precio Inválido',
                text: 'El valor monetario del producto no puede ser negativo.',
                icon: 'warning',
                confirmButtonColor: '#171717',
                customClass: { popup: 'rounded-xl font-sans text-xs' }
            });
        }

        // 🛡️ GUARDIÁN DE PRECIO TACHADO: Previene guardar una oferta invisible cuando compareAt <= Precio Base + Margen
        let resolvedCompareAt: number | null = formData.compareAt !== '' ? Number(formData.compareAt) : null;

        if (math.isCompareAtInvalid && !mission) {
            const confirmFix = await Swal.fire({
                title: 'Precio Tachado menor al Precio en Vitrina',
                html: `Tu producto se muestra en la tienda a <b>$${math.listPrice.toFixed(2)}</b> ($${math.cashPrice.toFixed(2)} base + $${math.markup.toFixed(2)} de margen).<br><br>Como el Precio Anterior Tachado (<b>$${math.rawCompareAt.toFixed(2)}</b>) es menor o igual a <b>$${math.listPrice.toFixed(2)}</b>, el descuento no se verá en la tienda.<br><br>¿Deseas ajustarlo automáticamente a <b>$${math.suggestedCompareAt.toFixed(2)}</b> (sumándole el margen) para que la oferta sea visible?`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#0a0a0a',
                cancelButtonColor: '#737373',
                confirmButtonText: `Sí, ajustar a $${math.suggestedCompareAt.toFixed(2)} y Guardar`,
                cancelButtonText: 'Volver a revisar',
                customClass: {
                    popup: 'rounded-2xl font-sans text-xs p-6 shadow-xl border border-neutral-200/60',
                    confirmButton: 'rounded-xl text-xs font-bold px-4 py-2.5 bg-neutral-950 text-white',
                    cancelButton: 'rounded-xl text-xs font-bold px-4 py-2.5 bg-neutral-100 text-neutral-700 border border-neutral-200'
                }
            });

            if (!confirmFix.isConfirmed) return;
            resolvedCompareAt = math.suggestedCompareAt;
            updateForm('compareAt', math.suggestedCompareAt);
        }

        setSaving(true)
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) throw new Error("Acceso no autorizado.")

            const baseSkuResolved = formData.sku?.trim() || generateSmartSKU(formData.category, formData.name);

            const payload = {
                name: formData.name,
                sku: baseSkuResolved,
                category: formData.category,
                description: formData.description,
                image_url: formData.image_url,
                gallery: productGallery,
                usd_cash_price: Number(formData.price) || 0,
                usd_penalty: Number(formData.penalty) || 0,
                compare_at_usd: resolvedCompareAt,
                status: formData.status,
                user_id: user.id,
                store_id: storeSettings!.id,
                stock: hasVariants ? 0 : (Number(simpleStock) || 0),
                shipping_badge_title: formData.shipping_badge_title || null,
                shipping_badge_desc: formData.shipping_badge_desc || null,
                is_tax_exempt: formData.is_tax_exempt,
                is_featured: formData.is_featured,
                cost_usd: formData.cost !== '' && !isNaN(Number(formData.cost)) ? Number(formData.cost) : null,
                wholesale_active: formData.catalog_visibility === 'retail_only' ? false : formData.wholesale_active,
                wholesale_min_qty: formData.wholesale_min_qty,
                wholesale_discount_pct: formData.wholesale_discount_pct,
                wholesale_price_usd: formData.catalog_visibility === 'retail_only' ? null : toPositiveNumberOrNull(formData.wholesale_price_usd),
                catalog_visibility: normalizeCatalogVisibility(formData.catalog_visibility)
            }

            let currentId = productId
            if (currentId) {
                const { error } = await supabase.from('products').update(payload).eq('id', currentId)
                if (error) throw error
            } else {
                const { data, error } = await supabase.from('products').insert(payload).select().single()
                if (error) throw error
                currentId = data.id
            }

            if (currentId) {
                // 🚀 BIFURCACIÓN FOODTECH VS RETAIL
                if (storeSettings?.storeType === 'restaurant') {

                    await supabase.from('product_modifier_groups').delete().eq('product_id', currentId);

                    for (let i = 0; i < foodModifiers.length; i++) {
                        const group = foodModifiers[i];
                        let finalGroupId = group.id;

                        if (group.id.startsWith('temp-group-')) {
                            const { data: newGroup, error: groupErr } = await supabase
                                .from('modifier_groups')
                                .insert({
                                    store_id: storeSettings.id,
                                    name: group.name,
                                    is_required: group.is_required,
                                    min_selections: group.min_selections,
                                    max_selections: group.max_selections,
                                    selection_type: group.selection_type || 'single' // 🚀 FIX: Persistencia en BD
                                })
                                .select()
                                .single();

                            if (groupErr) throw groupErr;
                            finalGroupId = newGroup.id;

                            // 🚀 INCLUSIÓN DE image_url EN NUEVAS OPCIONES
                            if (group.modifier_options && group.modifier_options.length > 0) {
                                const optionsPayload = group.modifier_options.map((opt: any, optIdx: number) => ({
                                    group_id: finalGroupId,
                                    name: opt.name,
                                    price_adjustment_usd: Number(opt.price_adjustment_usd) || 0,
                                    image_url: opt.image_url || null, // 👈 AQUÍ
                                    is_available: true,
                                    display_order: optIdx
                                }));
                                const { error: optErr } = await supabase.from('modifier_options').insert(optionsPayload);
                                if (optErr) throw optErr;
                            }
                        } else {
                            const { error: updateErr } = await supabase
                                .from('modifier_groups')
                                .update({
                                    name: group.name,
                                    is_required: group.is_required,
                                    min_selections: group.min_selections,
                                    max_selections: group.max_selections,
                                    selection_type: group.selection_type || 'single' // 🚀 FIX: Persistencia en BD
                                })
                                .eq('id', group.id);

                            if (updateErr) throw updateErr;

                            await supabase.from('modifier_options').delete().eq('group_id', group.id);

                            // 🚀 INCLUSIÓN DE image_url EN OPCIONES ACTUALIZADAS
                            if (group.modifier_options && group.modifier_options.length > 0) {
                                const optionsPayload = group.modifier_options.map((opt: any, optIdx: number) => ({
                                    group_id: group.id,
                                    name: opt.name,
                                    price_adjustment_usd: Number(opt.price_adjustment_usd) || 0,
                                    image_url: opt.image_url || null, // 👈 AQUÍ
                                    is_available: true,
                                    display_order: optIdx
                                }));
                                await supabase.from('modifier_options').insert(optionsPayload);
                            }
                        }

                        await supabase.from('product_modifier_groups').insert({
                            product_id: currentId,
                            group_id: finalGroupId,
                            display_order: i
                        });
                    }
                } else {
                    // --- LÓGICA ORIGINAL DE RETAIL (ROPA / ACCESORIOS) ---
                    if (!hasVariants) {
                        await supabase.from('product_variants').delete().eq('product_id', currentId)
                    } else {
                        if (deletedVariantIds.length > 0) {
                            await supabase.from('product_variants').delete().in('id', deletedVariantIds)
                        }

                        const toInsert: any[] = []
                        const toUpdate: any[] = []

                        variants.forEach(v => {
                            const variantSkuResolved = v.sku?.trim() || generateSmartSKU(formData.category, `${formData.name || 'PRD'} ${v.color_name} ${v.size}`);
                            const vPayload = {
                                product_id: currentId,
                                sku: variantSkuResolved,
                                color_name: v.color_name,
                                color_hex: v.color_hex,
                                size: v.size,
                                stock: v.stock,
                                variant_image: v.variant_image,
                                gallery: v.gallery,
                                override_usd_price: v.override_usd_price ?? null,
                                override_usd_penalty: v.override_usd_penalty ?? null,
                                override_compare_at_usd: v.override_compare_at_usd ?? null,
                                override_cost_usd: v.override_cost_usd ?? null,
                                override_wholesale_price_usd: v.override_wholesale_price_usd ?? null
                            }
                            if (v.id.startsWith('temp-')) toInsert.push(vPayload)
                            else toUpdate.push({ ...vPayload, id: v.id })
                        })

                        if (toInsert.length > 0) await supabase.from('product_variants').insert(toInsert)
                        if (toUpdate.length > 0) await supabase.from('product_variants').upsert(toUpdate)
                    }

                    // 🚀 CALIBRACIÓN LOGÍSTICA MULTIMODAL NON-BLOCKING (TrueWeight™ AI - Gemini 2.5 Flash)
                    // Analiza en segundo plano la foto (image_url) + título + variantes sin retrasar el guardado
                    fetch('/api/ai/logistics-enricher', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        keepalive: true,
                        body: JSON.stringify({
                            storeId: storeSettings!.id,
                            productIds: [Number(currentId)],
                        }),
                    }).catch(() => { });
                }
            }
            if (isMission1 || isMission2 || isMission3 || isMission4) {
                const { data: st } = await supabase.from('stores').select('onboarding_missions').eq('id', storeSettings!.id).single();
                const currentMissions = st?.onboarding_missions || { mission_1: false, mission_2: false, mission_3: false, mission_4: false };

                const missionKey = isMission1 ? 'mission_1' : isMission2 ? 'mission_2' : isMission3 ? 'mission_3' : 'mission_4';

                // 🚀 Trazabilidad: Guardamos el ID del producto demo en la tienda para borrado seguro futuro
                const prevDemoIds = Array.isArray(currentMissions.demo_product_ids) ? currentMissions.demo_product_ids : [];
                const updatedDemoIds = Array.from(new Set([...prevDemoIds, String(currentId)]));

                const missionPayload = {
                    ...currentMissions,
                    [missionKey]: true,
                    demo_product_ids: updatedDemoIds,
                };

                await supabase.from('stores').update({ onboarding_missions: missionPayload }).eq('id', storeSettings!.id);

                // 🚀 Purgar caché de servidor con tags
                await revalidateAdminDashboard();
                await revalidateStoreCache(storeSlug, storeSettings?.id);

                setIsDirty(false);

                await Swal.fire({
                    title: '¡Misión Completada!',
                    text: 'Felicidades. Tu avance ha quedado registrado en tu panel.',
                    icon: 'success',
                    confirmButtonColor: '#171717',
                    customClass: { popup: 'rounded-xl font-sans text-xs' }
                });

                // 🚀 Purgar caché del cliente y navegar (Se actualiza inmediatamente sin presionar F5)
                router.refresh();
                router.push('/admin');
                return;
            }
            await revalidateStoreCache(storeSlug, storeSettings?.id)

            setIsDirty(false)
            Swal.fire({ title: '¡Guardado con éxito!', icon: 'success', confirmButtonColor: '#171717', customClass: { popup: 'rounded-xl font-sans text-xs' } })
            router.push('/admin/inventory')
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Ocurrió un error inesperado';
            Swal.fire({ title: 'Error', text: errorMessage, icon: 'error', confirmButtonColor: '#171717' });
        } finally {
            setSaving(false)
        }


    }

    const [isHeaderVisible, setIsHeaderVisible] = useState(true);
    const lastScrollY = useRef(0);

    useEffect(() => {
        const handleScroll = () => {
            const currentScrollY = window.scrollY;

            if (currentScrollY < 50) {
                setIsHeaderVisible(true);
            } else if (currentScrollY > lastScrollY.current) {
                setIsHeaderVisible(false);
            } else {
                setIsHeaderVisible(true);
            }

            lastScrollY.current = currentScrollY;
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    if (loading) return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAFC] gap-3">
            <Loader2 className="animate-spin text-neutral-400" size={24} />
            <p className="text-xs font-bold text-neutral-600 uppercase tracking-wider font-mono">Cargando ficha de producto...</p>
        </div>
    )

    const renderVariantColor = (hex: string) => {
        if (!hex || hex === 'transparent' || hex === '#transparent') return null;
        if (hex.includes(',')) {
            const [c1, c2] = hex.split(',');
            return (
                <div
                    className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0 shadow-xs"
                    style={{ background: `linear-gradient(135deg, ${c1} 50%, ${c2} 50%)` }}
                    title="Bicolor"
                />
            );
        }
        return (
            <div
                className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0 shadow-xs"
                style={{ backgroundColor: hex }}
            />
        );
    };


    return (
        <div className={`min-h-screen bg-[#FAFAFB] font-sans text-neutral-950 selection:bg-neutral-950 selection:text-white overflow-x-clip w-full max-w-[100vw] antialiased ${mission ? 'pb-80 md:pb-52' : 'pb-32'}`}>

            {/* 🚀 BARRA STICKY EDITORIAL (Preserva comportamiento smart-scroll y tour-save-btn) */}
            <header
                className={`h-[64px] px-4 sm:px-6 lg:px-10 flex justify-between items-center border-b border-neutral-200/70 sticky top-0 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${isHeaderVisible || currentTargetId === 'tour-save-btn' ? 'translate-y-0' : '-translate-y-full'
                    } ${currentTargetId === 'tour-save-btn'
                        ? 'z-[60] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.08)] ring-4 ring-neutral-950/10'
                        : 'z-40 bg-white/85 backdrop-blur-xl'
                    }`}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={handleExit}
                        className="w-9 h-9 bg-white rounded-full flex items-center justify-center border border-neutral-200/90 hover:border-neutral-950 text-neutral-600 hover:text-neutral-950 transition-all shrink-0 active:scale-95 cursor-pointer"
                        title="Volver"
                    >
                        <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                    </button>

                    <div className="min-w-0 flex items-center gap-2.5">
                        <h1 className="font-medium text-base sm:text-lg tracking-[-0.02em] leading-none truncate text-neutral-950">
                            {productId ? 'Editar producto' : 'Nuevo producto'}
                        </h1>
                        {isDirty && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-700 bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 rounded-full shrink-0 leading-none">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                <span className="hidden sm:inline">Sin guardar</span>
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-2">
                    <button
                        type="button"
                        onClick={handleExit}
                        className="hidden sm:inline-flex h-10 px-4 rounded-full items-center justify-center text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        id="tour-save-btn"
                        className={`h-10 px-5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white font-medium text-xs sm:text-[13px] active:scale-[0.97] inline-flex items-center gap-2 disabled:opacity-60 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${currentTargetId === 'tour-save-btn'
                            ? 'relative z-[70] ring-4 ring-neutral-950/20 scale-105 pointer-events-auto'
                            : ''
                            }`}
                    >
                        {saving ? <Loader2 className="animate-spin w-3.5 h-3.5" /> : <Save strokeWidth={1.85} className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">Guardar producto</span>
                        <span className="sm:hidden">Guardar</span>
                    </button>
                </div>
            </header>

            {/* CONTENEDOR EDITORIAL DE LIENZO ABIERTO (Máxima claridad y espacio respirable) */}
            <div className="max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-8 divide-y divide-neutral-200/70">

                {/* ================================================================= */}
                {/* 01. INFORMACIÓN BÁSICA Y VISIBILIDAD                              */}
                {/* ================================================================= */}
                <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                    <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            01 · Identidad
                        </span>
                        <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                            Información básica
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Nombre, categoría y visibilidad tal como los verá tu cliente al entrar a la tienda.
                        </p>
                    </div>

                    <div className="lg:col-span-8 space-y-5">
                        {/* Nombre */}
                        <div
                            id="tour-step-1-name"
                            className={`scroll-mt-28 md:scroll-mt-32 rounded-2xl ${currentTargetId === 'tour-step-1-name' ? `p-2.5 -m-2.5 bg-white ${getUniversalSpotlightClass('tour-step-1-name')}` : ''}`}
                        >
                            <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                {isRestaurant ? 'Nombre del plato *' : 'Nombre del producto *'}
                            </label>
                            <input
                                value={formData.name}
                                onChange={e => updateForm('name', e.target.value)}
                                placeholder={isRestaurant ? "Ej: Hamburguesa Doble Bacon BBQ" : "Ej: Zapatillas Deportivas Run Pro"}
                                className="w-full h-11 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl px-4 text-sm font-normal text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                            />
                        </div>

                        {/* Categoría + Estado en Píldoras Intuitivas */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative" ref={categoryDropdownRef}>
                                <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                    Categoría
                                </label>
                                <input
                                    value={formData.category}
                                    onChange={e => { updateForm('category', e.target.value); setIsCategoryDropdownOpen(true) }}
                                    onFocus={() => setIsCategoryDropdownOpen(true)}
                                    placeholder={isRestaurant ? "Ej: Hamburguesas, Pizzas, Bebidas" : "Ej: Calzado, Ropa, Accesorios"}
                                    className="w-full h-10 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-normal text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                />

                                <AnimatePresence>
                                    {isCategoryDropdownOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 4 }}
                                            transition={{ duration: 0.16 }}
                                            className="absolute z-50 w-full mt-1.5 bg-white border border-neutral-200/80 rounded-2xl shadow-[0_14px_36px_rgba(0,0,0,0.08)] overflow-hidden max-h-60 flex flex-col"
                                        >
                                            {existingCategories.filter(c => c.toLowerCase().includes(formData.category.toLowerCase())).length > 0 && (
                                                <div className="p-1.5 overflow-y-auto no-scrollbar">
                                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 px-3 py-1.5 block">
                                                        Categorías creadas
                                                    </span>
                                                    {existingCategories.filter(c => c.toLowerCase().includes(formData.category.toLowerCase())).map(cat => (
                                                        <button
                                                            key={cat}
                                                            type="button"
                                                            onClick={(e) => { e.preventDefault(); updateForm('category', cat); setIsCategoryDropdownOpen(false); }}
                                                            className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-neutral-700 hover:bg-neutral-100/80 hover:text-neutral-950 transition-colors cursor-pointer"
                                                        >
                                                            {cat}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            {formData.category.trim() !== '' && !existingCategories.some(c => c.toLowerCase() === formData.category.trim().toLowerCase()) && (
                                                <div className="p-1.5 border-t border-neutral-100 bg-[#FAFAFB] shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.preventDefault(); setIsCategoryDropdownOpen(false) }}
                                                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-neutral-950 flex items-center gap-1.5 hover:bg-white transition-colors cursor-pointer"
                                                    >
                                                        <Plus size={13} strokeWidth={2} />
                                                        <span>Crear &quot;{formData.category}&quot;</span>
                                                    </button>
                                                </div>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            <div>
                                <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                    Visibilidad en tienda
                                </label>
                                <div className="grid grid-cols-2 p-1 h-10 bg-neutral-100/90 rounded-xl">
                                    <button
                                        type="button"
                                        onClick={() => updateForm('status', 'active')}
                                        className={`rounded-lg text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${formData.status === 'active'
                                            ? 'bg-white text-neutral-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                                            : 'text-neutral-500 hover:text-neutral-900 font-normal'
                                            }`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full ${formData.status === 'active' ? 'bg-emerald-600' : 'bg-neutral-300'}`} />
                                        <span>En vitrina</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateForm('status', 'draft')}
                                        className={`rounded-lg text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${formData.status === 'draft'
                                            ? 'bg-white text-neutral-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                                            : 'text-neutral-500 hover:text-neutral-900 font-normal'
                                            }`}
                                    >
                                        <span>Borrador</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Descripción */}
                        <div>
                            <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                Descripción <span className="text-neutral-400 font-normal">· Opcional</span>
                            </label>
                            <textarea
                                value={formData.description}
                                onChange={e => updateForm('description', e.target.value)}
                                placeholder={isRestaurant ? "Ingredientes principales, tamaño de porción o notas de preparación..." : "Materiales, medidas, cuidados o detalles clave para convencer al comprador..."}
                                className="w-full bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl px-4 py-3 text-xs font-normal text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 min-h-[92px] resize-none leading-relaxed"
                            />
                        </div>

                        {/* Destacar en Carrusel Principal (Integrado aquí sin tarjeta redundante) */}
                        <div
                            id="tour-step-3-featured"
                            className={`scroll-mt-28 md:scroll-mt-32 pt-4 border-t border-neutral-200/60 rounded-xl ${currentTargetId === 'tour-step-3-featured' ? `p-3 -mx-3 bg-white ${getUniversalSpotlightClass('tour-step-3-featured')}` : ''}`}
                        >
                            <div
                                onClick={() => updateForm('is_featured', !formData.is_featured)}
                                className="flex items-center justify-between gap-4 cursor-pointer group"
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border transition-colors mt-0.5 ${formData.is_featured ? 'bg-amber-50 border-amber-200/80 text-amber-500' : 'bg-white border-neutral-200/80 text-neutral-400 group-hover:text-neutral-700'}`}>
                                        <Star size={14} className={formData.is_featured ? 'fill-amber-500' : ''} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-neutral-950">
                                            Destacar en &quot;Lo más vendido&quot;
                                        </p>
                                        <p className="text-xs text-neutral-400 mt-0.5 leading-snug">
                                            Fija este artículo en el carrusel superior de tu tienda para darle más visibilidad.
                                        </p>
                                    </div>
                                </div>

                                <div className={`w-10 h-5.5 rounded-full flex items-center px-0.5 shrink-0 transition-colors duration-200 ${formData.is_featured ? 'bg-neutral-950 justify-end' : 'bg-neutral-200/90 justify-start'}`}>
                                    <motion.div layout transition={{ type: "spring", stiffness: 550, damping: 32 }} className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]" />
                                </div>
                            </div>
                        </div>

                        {/* Etiqueta de Tiempo de Cocina (Restaurante) o Mensaje de Entrega Personalizado (Retail) */}
                        <div className="pt-4 border-t border-neutral-200/60">
                            {isRestaurant ? (
                                <div id="tour-food-time" className={`space-y-4 rounded-xl scroll-mt-28 md:scroll-mt-32 ${currentTargetId === 'tour-food-time' ? `p-3 -mx-3 bg-white ${getUniversalSpotlightClass('tour-food-time')}` : ''}`}>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[13px] font-medium text-neutral-950">
                                                Tiempo estimado de cocina <span className="text-neutral-400 font-normal text-xs">· Opcional</span>
                                            </p>
                                            <p className="text-xs text-neutral-400 mt-0.5">
                                                Ayuda al comensal a saber cuánto tarda en salir este plato.
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap gap-1.5 shrink-0">
                                            {[
                                                { title: '⚡ Inmediato', desc: 'Listo para servir o despachar' },
                                                { title: '⏱️ 15-20 min', desc: 'Preparado fresco al momento' },
                                                { title: '🔥 25-35 min', desc: 'Cocción lenta a la plancha / horno' },
                                                { title: '📅 Por Encargo', desc: 'Requiere 24h de anticipación' },
                                            ].map((preset) => (
                                                <button
                                                    key={preset.title}
                                                    type="button"
                                                    onClick={() => {
                                                        updateForm('shipping_badge_title', preset.title)
                                                        updateForm('shipping_badge_desc', preset.desc)
                                                    }}
                                                    className={`h-7 px-3 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${formData.shipping_badge_title === preset.title
                                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                                        : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-950 hover:text-neutral-950'
                                                        }`}
                                                >
                                                    {preset.title}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <input
                                            maxLength={25}
                                            value={formData.shipping_badge_title}
                                            onChange={e => updateForm('shipping_badge_title', e.target.value)}
                                            placeholder="Etiqueta corta (Ej: ⏱️ 15-20 min)"
                                            className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl px-3.5 text-xs text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                        />
                                        <input
                                            maxLength={60}
                                            value={formData.shipping_badge_desc}
                                            onChange={e => updateForm('shipping_badge_desc', e.target.value)}
                                            placeholder="Detalle (Ej: Horneada al momento)"
                                            className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl px-3.5 text-xs text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3.5">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-[13px] font-medium text-neutral-950">
                                                Nota de entrega personalizada <span className="text-neutral-400 font-normal text-xs">· Opcional</span>
                                            </p>
                                            <p className="text-xs text-neutral-400 mt-0.5">
                                                Úsalo solo si este producto tiene un plazo distinto al general (ej. bajo pedido).
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setIsPreviewZoomOpen(true)}
                                            className="h-7 px-3 rounded-full bg-white border border-neutral-200/90 hover:border-neutral-950 text-[11px] font-medium text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                                        >
                                            <Eye size={12} />
                                            <span>Ver ejemplo</span>
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <input
                                            maxLength={20}
                                            value={formData.shipping_badge_title}
                                            onChange={e => updateForm('shipping_badge_title', e.target.value)}
                                            placeholder="Título breve (Ej: Sobre pedido)"
                                            className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl px-3.5 text-xs text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                        />
                                        <input
                                            maxLength={50}
                                            value={formData.shipping_badge_desc}
                                            onChange={e => updateForm('shipping_badge_desc', e.target.value)}
                                            placeholder="Detalle (Ej: Entrega de 2 a 5 días hábiles)"
                                            className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl px-3.5 text-xs text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* ================================================================= */}
                {/* 02. IMÁGENES Y GALERÍA                                            */}
                {/* ================================================================= */}
                <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                    <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            02 · Medios
                        </span>
                        <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                            Fotos del producto
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            La foto de portada es la que aparece en tu catálogo. Puedes sumar hasta 3 tomas adicionales.
                        </p>
                    </div>

                    <div className="lg:col-span-8 flex flex-col sm:flex-row gap-5 items-start">
                        {/* Foto Principal */}
                        <div
                            id="tour-step-1-image"
                            className={`w-full sm:w-44 shrink-0 scroll-mt-28 md:scroll-mt-32 rounded-2xl ${currentTargetId === 'tour-step-1-image' ? `p-2 -m-2 bg-white ${getUniversalSpotlightClass('tour-step-1-image')}` : ''}`}
                        >
                            <span className="text-[11px] font-medium text-neutral-700 mb-2 block">
                                Portada principal
                            </span>
                            <input type="file" ref={mainImageInputRef} className="hidden" accept="image/*" onChange={(e) => e.target.files && handleImageUpload(e.target.files, 'main')} />

                            <div
                                onClick={() => mainImageInputRef.current?.click()}
                                className={`aspect-square bg-white rounded-2xl border border-dashed ${uploading ? 'animate-pulse border-neutral-400 bg-neutral-100' : 'border-neutral-300 hover:border-neutral-950'} flex flex-col items-center justify-center overflow-hidden relative group cursor-pointer transition-colors`}
                            >
                                {formData.image_url ? (
                                    <>
                                        <Image
                                            src={getOptimizedUrl(formData.image_url)}
                                            alt="Portada del producto"
                                            fill
                                            sizes="200px"
                                            className="object-contain p-2 mix-blend-multiply group-hover:scale-[1.03] transition-transform duration-300"
                                        />
                                        <div className="absolute inset-x-2 bottom-2 py-1.5 rounded-full bg-neutral-950/80 text-white text-[10px] font-medium text-center opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-xs">
                                            Cambiar foto
                                        </div>
                                    </>
                                ) : (
                                    <div className="text-center p-4 flex flex-col items-center gap-2">
                                        <div className="w-9 h-9 bg-[#FAFAFB] rounded-full flex items-center justify-center text-neutral-500 border border-neutral-200/80">
                                            {uploading ? <Loader2 className="animate-spin" size={15} /> : <ImageIcon size={15} strokeWidth={1.65} />}
                                        </div>
                                        <span className="text-xs font-medium text-neutral-700">Subir portada</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Galería Adicional */}
                        <div className="flex-1 w-full space-y-2 min-w-0">
                            <div className="flex justify-between items-center text-[11px] font-medium text-neutral-700">
                                <span>Tomas de apoyo <span className="text-neutral-400 font-normal">· Opcional</span></span>
                                <span className="font-mono text-[10px] text-neutral-400 tabular-nums">{productGallery.length} / 3</span>
                            </div>

                            <input type="file" multiple ref={productGalleryInputRef} className="hidden" accept="image/*" onChange={(e) => e.target.files && handleImageUpload(e.target.files, 'productGallery')} />

                            <div className="grid grid-cols-3 gap-3">
                                {productGallery.map((img, idx) => (
                                    <div key={idx} className="relative aspect-square rounded-2xl border border-neutral-200/70 overflow-hidden group bg-white">
                                        <Image
                                            src={getOptimizedUrl(img)}
                                            alt={`Galería ${idx + 1}`}
                                            fill
                                            sizes="140px"
                                            className="object-cover"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeImageFromGallery(idx)}
                                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-neutral-950/75 hover:bg-neutral-950 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                            aria-label="Eliminar foto"
                                        >
                                            <X size={12} />
                                        </button>
                                    </div>
                                ))}

                                {productGallery.length < 3 && (
                                    <button
                                        type="button"
                                        onClick={() => productGalleryInputRef.current?.click()}
                                        disabled={uploading}
                                        className="aspect-square rounded-2xl border border-dashed border-neutral-300 hover:border-neutral-950 bg-white flex flex-col gap-1.5 items-center justify-center transition-colors disabled:opacity-50 text-neutral-400 hover:text-neutral-950 cursor-pointer"
                                    >
                                        {uploading ? (
                                            <Loader2 className="animate-spin" size={16} />
                                        ) : (
                                            <>
                                                <ImagePlus size={16} strokeWidth={1.65} />
                                                <span className="text-[11px] font-medium">Añadir</span>
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </section>

           {/* ================================================================= */}
                {/* 03. PRECIOS, RENTABILIDAD Y VISTA PREVIA EN CATÁLOGO              */}
                {/* ================================================================= */}
                <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                    <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            03 · Finanzas
                        </span>
                        <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                            Precios y ganancia
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            Define tu precio base en divisas. El margen operativo, precio tachado y costo unitario son opcionales.
                        </p>
                    </div>

                    <div className="lg:col-span-8 space-y-5">
                        {/* GRILLA SIMÉTRICA DE 3 CAMPOS */}
                        <div
                            id="tour-step-3-pricing-grid"
                            className={`grid grid-cols-1 sm:grid-cols-3 gap-4 scroll-mt-28 md:scroll-mt-32 rounded-2xl transition-all ${currentTargetId === 'tour-step-3-pricing-grid'
                                ? 'relative z-[60] bg-white p-3 -m-3 ring-4 ring-neutral-950/15 shadow-2xl pointer-events-auto'
                                : ''
                                }`}
                        >
                            {/* 1. PRECIO DE VENTA */}
                            <div
                                id="tour-step-1-price"
                                className={`rounded-xl ${currentTargetId === 'tour-step-1-price' ? `p-2 -m-2 bg-white ${getUniversalSpotlightClass('tour-step-1-price')}` : ''}`}
                            >
                                <div className="flex items-center justify-between gap-1 mb-1.5">
                                    <label className="text-[11px] font-medium text-neutral-700 truncate">
                                        1. Precio de venta *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setActivePriceHelp(activePriceHelp === 'base' ? null : 'base')}
                                        className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] font-mono transition-colors shrink-0 cursor-pointer border ${activePriceHelp === 'base'
                                            ? 'bg-neutral-950 text-white border-neutral-950'
                                            : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        title="¿Qué es el Precio de venta?"
                                    >
                                        ?
                                    </button>
                                </div>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                    <NumberInput
                                        min="0"
                                        value={formData.price}
                                        onChangeValue={(val) => updateForm('price', val)}
                                        placeholder="0.00"
                                        className="w-full h-10 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl pl-7 pr-3 text-sm font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                    />
                                </div>
                                <span className="text-[11px] text-neutral-400 mt-1.5 block truncate">
                                    Precio principal en {isEur ? 'EUR' : 'USD'}
                                </span>
                            </div>

                            {/* 2. MARGEN OPERATIVO */}
                            <div
                                id="tour-step-4-penalty"
                                className={`rounded-xl ${currentTargetId === 'tour-step-4-penalty' ? `p-2 -m-2 bg-white ${getUniversalSpotlightClass('tour-step-4-penalty')}` : ''}`}
                            >
                                <div className="flex items-center justify-between gap-1 mb-1.5">
                                    <label className="text-[11px] font-medium text-neutral-700 truncate">
                                        2. Margen operativo
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setActivePriceHelp(activePriceHelp === 'penalty' ? null : 'penalty')}
                                        className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] font-mono transition-colors shrink-0 cursor-pointer border ${activePriceHelp === 'penalty'
                                            ? 'bg-neutral-950 text-white border-neutral-950'
                                            : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        title="¿Qué es el Margen operativo?"
                                    >
                                        ?
                                    </button>
                                </div>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                    <NumberInput
                                        min="0"
                                        value={formData.penalty}
                                        onChangeValue={(val) => updateForm('penalty', val)}
                                        placeholder="Opcional"
                                        className="w-full h-10 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl pl-7 pr-3 text-sm font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                    />
                                </div>
                                <span className="text-[11px] text-neutral-400 mt-1.5 block truncate">
                                    {math.markup > 0
                                        ? <>Lista: <strong className="font-mono font-medium text-neutral-700">${math.listPrice.toFixed(2)}</strong></>
                                        : 'Diferencial para Bs / BCV'}
                                </span>
                            </div>

                            {/* 3. PRECIO TACHADO */}
                            <div id="tour-step-3-compare-at" className="rounded-xl">
                                <div className="flex items-center justify-between gap-1 mb-1.5">
                                    <label className="text-[11px] font-medium text-neutral-700 truncate">
                                        3. Precio tachado
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setActivePriceHelp(activePriceHelp === 'compare' ? null : 'compare')}
                                        className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] font-mono transition-colors shrink-0 cursor-pointer border ${activePriceHelp === 'compare'
                                            ? 'bg-neutral-950 text-white border-neutral-950'
                                            : 'bg-white hover:border-neutral-950 text-neutral-400 border-neutral-200'
                                            }`}
                                        title="¿Qué es el Precio tachado?"
                                    >
                                        ?
                                    </button>
                                </div>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                    <NumberInput
                                        min="0"
                                        value={formData.compareAt}
                                        onChangeValue={(val) => updateForm('compareAt', val)}
                                        placeholder="Opcional"
                                        className={`w-full h-10 bg-white border hover:border-neutral-300 rounded-xl pl-7 pr-14 text-sm font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums ${math.isCompareAtInvalid
                                            ? 'border-amber-400 focus:border-amber-500'
                                            : 'border-neutral-200/90 focus:border-neutral-950'
                                            }`}
                                    />
                                    {math.isCompareAtValid && !math.hasCampaignOverride && (
                                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-neutral-100 text-neutral-700 font-mono text-[10px] font-medium">
                                            -{math.promoDiscountPercent}%
                                        </span>
                                    )}
                                </div>
                                <span className="text-[11px] text-neutral-400 mt-1.5 block truncate">
                                    {math.listPrice > 0
                                        ? <>Mayor a <strong className="font-mono font-medium text-neutral-700">${math.listPrice.toFixed(2)}</strong> para oferta</>
                                        : 'Para mostrar rebaja visual'}
                                </span>
                            </div>
                        </div>

                        {/* AYUDA CONTEXTUAL (?) */}
                        <AnimatePresence initial={false}>
                            {activePriceHelp && (
                                <motion.div
                                    key={activePriceHelp}
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                    className="overflow-hidden"
                                >
                                    <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 flex items-start justify-between gap-3 text-xs">
                                        <p className="text-neutral-600 leading-relaxed">
                                            {activePriceHelp === 'base' && (
                                                <>
                                                    <strong className="font-medium text-neutral-950">Precio de venta:</strong> Es el valor base de tu producto. Si no usas margen operativo, será el único precio para cualquier método de pago (convertido automáticamente a tasa BCV).
                                                </>
                                            )}
                                            {activePriceHelp === 'penalty' && (
                                                <>
                                                    <strong className="font-medium text-neutral-950">Margen operativo:</strong> Úsalo si manejas un precio de lista mayor para pagos en Bolívares y deseas mostrar un ahorro al pagar en divisas. Si manejas un solo precio, déjalo vacío.
                                                </>
                                            )}
                                            {activePriceHelp === 'compare' && (
                                                <>
                                                    <strong className="font-medium text-neutral-950">Precio tachado:</strong> Precio anterior para mostrar una rebaja visual (ej. Antes $40, Ahora $30). Debe superar al precio en vitrina (<strong className="font-mono">${math.listPrice.toFixed(2)}</strong>).
                                                </>
                                            )}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setActivePriceHelp(null)}
                                            className="text-neutral-400 hover:text-neutral-950 transition-colors shrink-0 cursor-pointer"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* CALCULADORA DESPLEGABLE DE COSTO Y MARGEN (LIMPIA Y SOBRIA) */}
                        <div className="bg-white rounded-2xl border border-neutral-200/80 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setIsCostPanelOpen(prev => !prev)}
                                className="flex items-center justify-between w-full px-4 py-3.5 text-left transition-colors cursor-pointer group/cost hover:bg-neutral-50/60"
                            >
                                <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-wrap sm:flex-nowrap">
                                    <span className="w-5 h-5 rounded-full bg-neutral-100 group-hover/cost:bg-neutral-200/80 text-neutral-700 flex items-center justify-center font-mono text-xs shrink-0 transition-colors">
                                        {isCostPanelOpen ? '−' : '+'}
                                    </span>
                                    <span className="text-xs font-medium text-neutral-950 truncate">
                                        Costo y margen de ganancia
                                    </span>

                                    {!isCostPanelOpen ? (
                                        math.hasCost && math.cashPrice > 0 && math.netProfitCash !== null ? (
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className={`inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums ${math.netProfitCash < 0 ? 'text-rose-600 font-medium' : 'text-neutral-600'}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${math.netProfitCash < 0 ? 'bg-rose-500' : 'bg-emerald-600'}`} />
                                                    <span>
                                                        {math.netProfitCash >= 0 ? `+$${math.netProfitCash.toFixed(2)}` : `-$${Math.abs(math.netProfitCash).toFixed(2)}`}
                                                        {math.grossMarginCashPct !== null && math.grossMarginCashPct >= 0 ? ` (${math.grossMarginCashPct}%)` : ' · Pérdida'}
                                                    </span>
                                                </span>
                                                {math.netProfitCash >= 0 && (math.lossScenarios.length > 0 || math.variantsBelowCost.length > 0) && (
                                                    <span className="text-[10px] font-mono text-rose-600">
                                                        · Revisar alerta
                                                    </span>
                                                )}
                                            </div>
                                        ) : !math.hasCost && math.variantsBelowCost.length > 0 ? (
                                            <span className="text-[11px] font-mono text-rose-600 shrink-0">
                                                {math.variantsBelowCost.length} {math.variantsBelowCost.length === 1 ? 'variante bajo costo' : 'variantes bajo costo'}
                                            </span>
                                        ) : math.hasCost && math.cashPrice === 0 ? (
                                            <span className="text-[11px] font-mono text-amber-700 shrink-0">
                                                Costo ${math.unitCost?.toFixed(2)}
                                            </span>
                                        ) : (
                                            <span className="text-[11px] text-neutral-400 truncate">
                                                Privado · Opcional
                                            </span>
                                        )
                                    ) : (
                                        <span className="text-[11px] text-neutral-400 truncate">
                                            Solo visible para ti
                                        </span>
                                    )}
                                </div>

                                <span className="text-[11px] font-medium text-neutral-500 group-hover/cost:text-neutral-950 transition-colors shrink-0">
                                    {isCostPanelOpen ? 'Cerrar' : 'Calcular'}
                                </span>
                            </button>

                            <AnimatePresence initial={false}>
                                {isCostPanelOpen && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                        className="overflow-hidden"
                                    >
                                        <div className="p-4 border-t border-neutral-100 bg-[#FAFAFB] grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                                            <div>
                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1.5">
                                                    Costo por unidad
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                    <NumberInput
                                                        min="0"
                                                        value={formData.cost}
                                                        onChangeValue={(val) => updateForm('cost', val)}
                                                        placeholder="0.00"
                                                        className="w-full h-10 bg-white border border-neutral-200/90 focus:border-neutral-950 rounded-xl pl-6 pr-3 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors text-left tabular-nums"
                                                    />
                                                </div>
                                            </div>

                                            <div className="sm:pl-4 sm:border-l border-neutral-200/70">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                    Ganancia libre
                                                </span>
                                                {math.hasCost && math.cashPrice > 0 && math.netProfitCash !== null ? (
                                                    <>
                                                        <div className="flex items-center gap-1.5 mt-1.5">
                                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${math.netProfitCash < 0 ? 'bg-rose-500' : math.netProfitCash === 0 ? 'bg-neutral-300' : 'bg-emerald-600'}`} />
                                                            <span className={`font-mono text-xl font-medium tabular-nums leading-none ${math.netProfitCash < 0 ? 'text-rose-600' : 'text-neutral-950'}`}>
                                                                {math.netProfitCash >= 0 ? `+$${math.netProfitCash.toFixed(2)}` : `-$${Math.abs(math.netProfitCash).toFixed(2)}`}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] text-neutral-400 mt-1 block">
                                                            sobre ${math.cashPrice.toFixed(2)}
                                                        </span>
                                                    </>
                                                ) : math.hasCost && math.cashPrice === 0 ? (
                                                    <span className="text-xs font-medium text-amber-700 mt-1.5 block">
                                                        Indica el precio arriba
                                                    </span>
                                                ) : (
                                                    <span className="text-lg font-mono text-neutral-300 mt-1 block">—</span>
                                                )}
                                            </div>

                                            <div className="sm:pl-4 sm:border-l border-neutral-200/70">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                    Margen
                                                </span>
                                                {math.hasCost && math.cashPrice > 0 && math.grossMarginCashPct !== null ? (
                                                    <>
                                                        <span className={`font-mono text-xl font-medium tabular-nums leading-none mt-1.5 block ${math.grossMarginCashPct < 0
                                                            ? 'text-rose-600'
                                                            : math.grossMarginCashPct < 10
                                                                ? 'text-amber-700'
                                                                : 'text-neutral-950'
                                                            }`}>
                                                            {math.grossMarginCashPct > 0 ? `${math.grossMarginCashPct}%` : math.grossMarginCashPct === 0 ? '0%' : 'Pérdida'}
                                                        </span>
                                                        <span className="text-[10px] text-neutral-400 mt-1 block truncate">
                                                            {math.isTaxableStore ? (formData.is_tax_exempt ? 'Exento de IVA' : 'Calculado sin IVA') : 'Porcentaje libre'}
                                                        </span>
                                                    </>
                                                ) : math.hasCost && math.cashPrice === 0 && math.unitCost ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateForm('price', Math.ceil(math.unitCost! / 0.8))}
                                                        className="mt-1.5 h-8 px-3 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono transition-colors cursor-pointer"
                                                    >
                                                        Sugerir ${Math.ceil(math.unitCost / 0.8).toFixed(2)}
                                                    </button>
                                                ) : (
                                                    <span className="text-lg font-mono text-neutral-300 mt-1 block">—</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Alertas de Pérdida */}
                                        {(math.lossScenarios.length > 0 || math.variantsBelowCost.length > 0) && (
                                            <div className="px-4 py-3.5 bg-rose-50/60 border-t border-rose-200/70 space-y-2.5">
                                                {math.lossScenarios.map(sc => {
                                                    const isGuideOpen = openWhatToDoId === sc.id
                                                    return (
                                                        <div key={sc.id} className="space-y-1.5">
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-900">
                                                                <div className="flex items-start gap-2">
                                                                    <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                                    <p className="leading-snug flex-1">
                                                                        <strong className="font-medium">{sc.title}:</strong> {sc.summary}{' '}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setOpenWhatToDoId(isGuideOpen ? null : sc.id)}
                                                                            className="underline underline-offset-2 text-rose-700 hover:text-neutral-950 cursor-pointer whitespace-nowrap ml-1"
                                                                        >
                                                                            {isGuideOpen ? 'Ocultar' : '¿Qué hacer?'}
                                                                        </button>
                                                                    </p>
                                                                </div>

                                                                {sc.suggestedBasePrice && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const newBase = sc.suggestedBasePrice!
                                                                            updateForm('price', newBase)
                                                                            const newList = newBase + math.markup
                                                                            if (math.rawCompareAt > 0 && math.rawCompareAt <= newList) {
                                                                                updateForm('compareAt', Math.ceil(newList * 1.15))
                                                                            }
                                                                            setOpenWhatToDoId(null)
                                                                        }}
                                                                        className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                                                    >
                                                                        Subir a ${sc.suggestedBasePrice.toFixed(2)}
                                                                    </button>
                                                                )}

                                                                {sc.suggestedWholesalePct !== null && sc.suggestedWholesalePct !== undefined && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setFormData(prev => ({
                                                                                ...prev,
                                                                                wholesale_active: true,
                                                                                wholesale_discount_pct: sc.suggestedWholesalePct!
                                                                            }))
                                                                            setIsDirty(true)
                                                                            setOpenWhatToDoId(null)
                                                                        }}
                                                                        className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                                                    >
                                                                        Mayorista en {sc.suggestedWholesalePct}%
                                                                    </button>
                                                                )}
                                                            </div>

                                                            <AnimatePresence initial={false}>
                                                                {isGuideOpen && (
                                                                    <motion.div
                                                                        initial={{ height: 0, opacity: 0 }}
                                                                        animate={{ height: 'auto', opacity: 1 }}
                                                                        exit={{ height: 0, opacity: 0 }}
                                                                        transition={{ duration: 0.16 }}
                                                                        className="overflow-hidden"
                                                                    >
                                                                        <p className="ml-5 pt-1 text-[11px] text-neutral-600 leading-relaxed">
                                                                            {sc.whatToDo}
                                                                        </p>
                                                                    </motion.div>
                                                                )}
                                                            </AnimatePresence>
                                                        </div>
                                                    )
                                                })}

                                                {math.variantsBelowCost.length > 0 && (() => {
                                                    const firstBadVar = math.variantsBelowCost[0]
                                                    const firstBadPrice = Number(firstBadVar?.override_usd_price || math.cashPrice || 0)
                                                    const firstBadCost = Number(firstBadVar?.override_cost_usd || math.unitCost || 0)
                                                    return (
                                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-rose-900">
                                                            <div className="flex items-start gap-2">
                                                                <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                                                <p className="leading-snug">
                                                                    {math.variantsBelowCost.length === 1
                                                                        ? <>La variante <strong className="font-medium">&quot;{firstBadVar.color_name} ({firstBadVar.size})&quot;</strong> se vende a ${firstBadPrice.toFixed(2)} pero cuesta ${firstBadCost.toFixed(2)}.</>
                                                                        : <>Tienes <strong className="font-medium">{math.variantsBelowCost.length} variantes</strong> con precio menor a su costo.</>}
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const el = document.getElementById('tour-step-2-matrix')
                                                                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                                                    if (firstBadVar?.id) setExpandedVariantId(firstBadVar.id)
                                                                }}
                                                                className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                                            >
                                                                Ver variante ↓
                                                            </button>
                                                        </div>
                                                    )
                                                })()}
                                            </div>
                                        )}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* ALERTAS PREVENTIVAS (Margen > Precio / Campaña Activa / Tachado Inválido / Variantes con Precio Propio) */}
                        <AnimatePresence initial={false}>
                            {math.cashPrice > 0 && math.markup > math.cashPrice && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                >
                                    <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-2.5 text-xs text-amber-900">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                El margen operativo (${math.markup.toFixed(2)}) supera al precio base (${math.cashPrice.toFixed(2)}). Recuerda escribirlo en dólares ($), no en Bolívares.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => updateForm('penalty', '')}
                                            className="h-8 px-3.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Quitar margen
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <AnimatePresence initial={false}>
                            {bestActiveCampaign && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                >
                                    <div className="p-4 bg-white border border-neutral-200/90 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0 mt-0.5">
                                                <Percent size={14} />
                                            </div>
                                            <div className="space-y-0.5 min-w-0">
                                                <p className="text-xs font-medium text-neutral-950">
                                                    Incluido en campaña &quot;{bestActiveCampaign.title}&quot;
                                                    {bestActiveCampaign.promo_type === 'percentage' && ` (-${bestActiveCampaign.discount_percentage}%)`}
                                                    {bestActiveCampaign.promo_type === 'bogo' && ` (${bestActiveCampaign.bogo_buy}x${bestActiveCampaign.bogo_pay})`}
                                                </p>
                                                <p className="text-[11px] text-neutral-500">
                                                    {math.hasCampaignOverride
                                                        ? `Descuento automático aplicado: queda en $${math.finalStoreListPrice.toFixed(2)} en vitrina.`
                                                        : 'Participa actualmente en esta campaña promocional.'}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            disabled={isUnlinkingPromo}
                                            onClick={() => handleUnlinkFromCampaign(bestActiveCampaign)}
                                            className="h-8 px-3.5 rounded-full bg-white border border-neutral-200/90 hover:border-neutral-950 text-neutral-700 hover:text-neutral-950 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                                        >
                                            {isUnlinkingPromo ? 'Excluyendo...' : 'Excluir'}
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <AnimatePresence initial={false}>
                            {math.isCompareAtInvalid && !math.hasCampaignOverride && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                >
                                    <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-2.5 text-xs text-amber-900">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                El precio tachado (<span className="font-mono">${math.rawCompareAt.toFixed(2)}</span>) debe superar al precio en vitrina (<span className="font-mono">${math.listPrice.toFixed(2)}</span>) para mostrar la oferta.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => updateForm('compareAt', math.suggestedCompareAt)}
                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Ajustar a ${math.suggestedCompareAt.toFixed(2)}
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <AnimatePresence initial={false}>
                            {isBasePriceModified && variantsWithCustomPrice.length > 0 && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="overflow-hidden"
                                >
                                    <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-2.5 text-xs text-amber-900">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                            <p className="leading-relaxed">
                                                {variantsWithCustomPrice.length === 1
                                                    ? `La variante "${variantsWithCustomPrice[0].color_name}" tiene precio propio ($${Number(variantsWithCustomPrice[0].override_usd_price).toFixed(2)}) y no cambiará con el precio base.`
                                                    : `Tienes ${variantsWithCustomPrice.length} variantes con precio propio que no heredarán este cambio.`}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={scrollToVariantMatrix}
                                            className="h-8 px-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                            Ver variantes ↓
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* EXENCIÓN FISCAL SENIAT (Sobrio monocromático) */}
                        {math.isTaxableStore && (
                            <div
                                onClick={() => updateForm('is_tax_exempt', !formData.is_tax_exempt)}
                                className="flex items-center justify-between gap-4 py-3 border-t border-neutral-200/60 cursor-pointer group"
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-white border border-neutral-200/80 flex items-center justify-center shrink-0 text-neutral-500 mt-0.5">
                                        <Receipt size={14} strokeWidth={1.65} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-neutral-950">
                                            Producto exento de IVA (0%)
                                        </p>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Actívalo si este artículo no cobra IVA según normativa SENIAT.
                                        </p>
                                    </div>
                                </div>
                                <div className={`w-10 h-5.5 rounded-full flex items-center px-0.5 shrink-0 transition-colors duration-200 ${formData.is_tax_exempt ? 'bg-neutral-950 justify-end' : 'bg-neutral-200/90 justify-start'}`}>
                                    <motion.div layout transition={{ type: "spring", stiffness: 550, damping: 32 }} className="w-4.5 h-4.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]" />
                                </div>
                            </div>
                        )}

                        {/* 💎 VISTA PREVIA EDITORIAL EN CATÁLOGO (Cero bloque negro pesado — Preserva tour-step-4-card) */}
                        <div
                            id="tour-step-4-card"
                            className={`scroll-mt-28 md:scroll-mt-32 rounded-2xl ${currentTargetId === 'tour-step-4-card' ? `p-2 -m-2 bg-white ${getUniversalSpotlightClass('tour-step-4-card')}` : ''}`}
                        >
                            <div className="bg-white rounded-2xl border border-neutral-200/80 overflow-hidden">
                                <div className="px-5 py-3 border-b border-neutral-100 bg-[#FAFAFB] flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 truncate">
                                            Así lo ve tu cliente en tienda
                                        </span>
                                        {math.hasCampaignOverride && bestActiveCampaign && (
                                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-950 text-white">
                                                -{math.campaignDiscountPct}%
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
                                        {rateLabel} · Bs. {activeRate.toFixed(2)}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
                                    <div className="p-5 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                Precio en vitrina
                                            </span>
                                            {math.promoDiscountPercent > 0 && (
                                                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800">
                                                    -{math.promoDiscountPercent}%
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-baseline gap-2.5 flex-wrap pt-1">
                                            <span className="text-2xl sm:text-3xl font-medium font-mono tracking-[-0.03em] text-neutral-950 tabular-nums leading-none">
                                                ${math.finalStoreListPrice.toFixed(2)}
                                            </span>
                                            {math.finalStoreCompareAt > math.finalStoreListPrice && (
                                                <span className="text-sm font-mono text-neutral-400 line-through tabular-nums">
                                                    ${math.finalStoreCompareAt.toFixed(2)}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs font-mono text-neutral-500 tabular-nums">
                                            Bs. {math.refBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </p>
                                    </div>

                                    <div className="p-5 flex flex-col justify-between space-y-2">
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                            {math.markup > 0 ? 'Incentivo en divisas' : 'Modalidad de cobro'}
                                        </span>

                                        {math.markup > 0 ? (
                                            <div className="space-y-1">
                                                <p className="text-xl font-medium font-mono tracking-[-0.02em] text-neutral-950 tabular-nums leading-none">
                                                    ${math.finalStoreCashPrice.toFixed(2)}
                                                </p>
                                                {math.effectiveFxSavings > 0 && (
                                                    <p className="text-xs text-neutral-500">
                                                        Ahorro de <strong className="font-mono font-medium text-neutral-900">${math.effectiveFxSavings.toFixed(2)}</strong> (-{math.discountPercent}%) al pagar en divisas.
                                                    </p>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="space-y-1">
                                                <p className="text-sm font-medium text-neutral-900">
                                                    Precio único (${math.finalStoreCashPrice.toFixed(2)})
                                                </p>
                                                <p className="text-xs text-neutral-400">
                                                    Sin recargos ni etiquetas adicionales entre métodos de pago.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ================================================================= */}
                {/* 03B. CATÁLOGO MAYORISTA Y PRECIOS POR VOLUMEN                     */}
                {/* ================================================================= */}
                {!isRestaurant && (
                    <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                        <div className="lg:col-span-4 space-y-1.5">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Canal B2B
                            </span>
                            <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                                Catálogo mayorista
                            </h2>
                            <p className="text-xs text-neutral-500 leading-relaxed">
                                Elige si este producto aparece en tu portal mayorista y fija su tarifa por volumen si lo deseas.
                            </p>
                        </div>

                        <div
                            id="tour-step-3-wholesale"
                            className={`lg:col-span-8 scroll-mt-28 md:scroll-mt-32 rounded-2xl ${currentTargetId === 'tour-step-3-wholesale' ? `p-2 -m-2 bg-white ${getUniversalSpotlightClass('tour-step-3-wholesale')}` : ''}`}
                        >
                            <ProductWholesaleConfig
                                initialActive={formData.wholesale_active}
                                initialMinQty={formData.wholesale_min_qty}
                                initialDiscountPct={formData.wholesale_discount_pct}
                                initialWholesalePriceUsd={formData.wholesale_price_usd}
                                initialCatalogVisibility={formData.catalog_visibility}
                                globalDiscountPct={
                                    storeSettings?.wholesaleConfig?.active
                                        ? Number(storeSettings?.wholesaleConfig?.discount_percentage || 0)
                                        : 0
                                }
                                basePrice={Number(formData.price) || 0}
                                unitCost={math.unitCost}
                                onChange={(wholesaleData) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        wholesale_active: wholesaleData.wholesale_active,
                                        wholesale_min_qty: wholesaleData.wholesale_min_qty,
                                        wholesale_discount_pct: wholesaleData.wholesale_discount_pct,
                                        wholesale_price_usd: wholesaleData.wholesale_price_usd,
                                        catalog_visibility: wholesaleData.catalog_visibility
                                    }));
                                    setIsDirty(true);
                                }}
                            />
                        </div>
                    </section>
                )}
               {/* ================================================================= */}
                {/* 04. INVENTARIO, VARIANTES / MODIFICADORES                         */}
                {/* ================================================================= */}
                <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                    <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            04 · {isRestaurant ? 'Personalización' : 'Inventario'}
                        </span>
                        <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                            {isRestaurant ? 'Opciones y extras' : 'Stock y variantes'}
                        </h2>
                        <p className="text-xs text-neutral-500 leading-relaxed">
                            {isRestaurant
                                ? 'Define tamaños, términos de cocción o ingredientes extra para este plato.'
                                : 'Controla existencias directas o genera combinaciones de tallas, colores y SKUs independientes.'}
                        </p>
                    </div>

                    <div className="lg:col-span-8 space-y-6">
                        {isRestaurant ? (
                            <div id="tour-food-modifiers" className="rounded-2xl">
                                <FoodModifierManager
                                    groups={foodModifiers}
                                    tourStep={tourStep}
                                    isMission2={isMission2 && isRestaurant}
                                    onPresetAdded={(type) => {
                                        if (isMission2 && isRestaurant) {
                                            if (type === 'sizes' && tourStep === 1) {
                                                setTourStep(2);
                                            } else if (type === 'extras' && tourStep === 3) {
                                                setTourStep(4);
                                            }
                                        }
                                    }}
                                    onChange={(newGroups) => {
                                        setFoodModifiers(newGroups)
                                        setIsDirty(true)
                                    }}
                                />
                            </div>
                        ) : (
                            <>
                                {/* Selector de Modalidad: Producto Único vs Con Variantes */}
                                <div
                                    id="tour-step-2-has-variants"
                                    className={`inline-flex p-1 bg-neutral-100/90 rounded-full w-full sm:w-auto ${getUniversalSpotlightClass('tour-step-2-has-variants')}`}
                                >
                                    <button
                                        type="button"
                                        onClick={(e) => { e.preventDefault(); setHasVariants(false); setIsDirty(true); }}
                                        className={`flex-1 sm:flex-none h-8 px-5 rounded-full text-xs transition-all cursor-pointer ${!hasVariants
                                            ? 'bg-neutral-950 text-white font-medium'
                                            : 'text-neutral-500 hover:text-neutral-950 font-normal'
                                            }`}
                                    >
                                        Producto único
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.preventDefault(); setHasVariants(true); setIsDirty(true); }}
                                        className={`flex-1 sm:flex-none h-8 px-5 rounded-full text-xs transition-all cursor-pointer ${hasVariants
                                            ? 'bg-neutral-950 text-white font-medium'
                                            : 'text-neutral-500 hover:text-neutral-950 font-normal'
                                            }`}
                                    >
                                        Con variantes
                                    </button>
                                </div>

                                {!hasVariants ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                                Stock disponible
                                            </label>
                                            <NumberInput
                                                min="0"
                                                value={simpleStock}
                                                onChangeValue={(val) => { setSimpleStock(val); setIsDirty(true) }}
                                                className="w-full h-10 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl px-3.5 text-sm font-mono font-medium text-neutral-950 outline-none transition-colors tabular-nums"
                                            />
                                            <p className="text-[11px] text-neutral-400 mt-1.5">
                                                Unidades físicas disponibles para venta directa.
                                            </p>
                                        </div>

                                        <div>
                                            <div className="flex justify-between items-center mb-1.5">
                                                <label className="text-[11px] font-medium text-neutral-700">
                                                    Código SKU <span className="text-neutral-400 font-normal">· Opcional</span>
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => updateForm('sku', generateSmartSKU(formData.category, formData.name))}
                                                    className="text-[11px] font-mono text-neutral-500 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                                                >
                                                    Autogenerar
                                                </button>
                                            </div>
                                            <input
                                                type="text"
                                                value={formData.sku}
                                                onChange={(e) => updateForm('sku', e.target.value.toUpperCase())}
                                                placeholder="Ej: ZAP-RUN-01"
                                                className="w-full h-10 bg-white border border-neutral-200/90 hover:border-neutral-300 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-mono font-medium tabular-nums uppercase tracking-wider text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans"
                                            />
                                            <p className="text-[11px] text-neutral-400 mt-1.5">
                                                Si lo dejas vacío, se genera automáticamente al guardar.
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-6 w-full">
                                        {/* CREADOR RÁPIDO DE VARIANTES */}
                                        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-neutral-200/80 space-y-5 w-full">
                                            <input type="file" multiple ref={variantImageInputRef} className="hidden" accept="image/*" onChange={(e) => e.target.files && handleImageUpload(e.target.files, 'variant')} />

                                            {/* Modo de Variante */}
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-4 border-b border-neutral-100">
                                                <span className="text-xs font-medium text-neutral-900">
                                                    ¿Cómo varía este producto?
                                                </span>
                                                <div className="inline-flex p-0.5 bg-neutral-100/90 rounded-full overflow-x-auto no-scrollbar">
                                                    {[
                                                        {
                                                            id: 'sizes_only' as const,
                                                            label: 'Solo tallas',
                                                            onSelect: () => {
                                                                setVariantMode('sizes_only');
                                                                setUseColor(false);
                                                                updateVariantInput('colorName', '');
                                                                updateVariantInput('images', []);
                                                            }
                                                        },
                                                        {
                                                            id: 'color' as const,
                                                            label: 'Color + tallas',
                                                            onSelect: () => {
                                                                setVariantMode('color');
                                                                setUseColor(true);
                                                                if (variantInput.colorName === 'Talla') updateVariantInput('colorName', '');
                                                            }
                                                        },
                                                        {
                                                            id: 'model' as const,
                                                            label: 'Modelo / estilo',
                                                            onSelect: () => {
                                                                setVariantMode('model');
                                                                setUseColor(false);
                                                                if (variantInput.colorName === 'Talla') updateVariantInput('colorName', '');
                                                            }
                                                        },
                                                    ].map(m => (
                                                        <button
                                                            key={m.id}
                                                            type="button"
                                                            onClick={m.onSelect}
                                                            className={`px-3 py-1 rounded-full text-[11px] transition-all cursor-pointer whitespace-nowrap ${variantMode === m.id
                                                                ? 'bg-white text-neutral-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                                                                : 'text-neutral-500 hover:text-neutral-950 font-normal'
                                                                }`}
                                                        >
                                                            {m.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Fila 1: Color / Modelo + Fotos */}
                                            {(variantMode !== 'sizes_only' || isMission2) && (
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch w-full">
                                                    <div id="tour-step-2-color" className={`lg:col-span-7 w-full min-w-0 rounded-2xl ${getUniversalSpotlightClass('tour-step-2-color')}`}>
                                                        <EliteVariantColorPicker
                                                            useColor={variantMode === 'color'}
                                                            onToggleColor={(val: boolean) => {
                                                                setUseColor(val);
                                                                setVariantMode(val ? 'color' : 'model');
                                                                setIsDirty(true);
                                                            }}
                                                            colorName={variantInput.colorName}
                                                            colorHex={variantInput.colorHex}
                                                            onChange={(name: string, hex: string) => {
                                                                updateVariantInput('colorName', name);
                                                                updateVariantInput('colorHex', hex);
                                                            }}
                                                        />
                                                    </div>

                                                    <div className="lg:col-span-5 bg-[#FAFAFB] p-3.5 rounded-2xl border border-neutral-200/70 flex flex-col justify-between w-full min-w-0 gap-2.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-[11px] font-medium text-neutral-700">
                                                                {variantMode === 'color' ? 'Fotos del color' : 'Fotos del modelo'}
                                                            </span>
                                                            <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                                                                {variantInput.images.length}/3
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center gap-2 h-9 w-full">
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                {variantInput.images.map((imgUrl, slotIdx) => (
                                                                    <div key={slotIdx} className="relative w-9 h-9 rounded-xl border border-neutral-200/80 bg-white overflow-hidden shrink-0 group">
                                                                        <Image src={getOptimizedUrl(imgUrl)} alt="" fill sizes="36px" className="object-cover" />
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => removeImageFromVariantInput(slotIdx)}
                                                                            className="absolute inset-0 bg-neutral-950/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                                                                            title="Eliminar"
                                                                        >
                                                                            <X size={11} />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            {variantInput.images.length < 3 ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => variantImageInputRef.current?.click()}
                                                                    disabled={uploading}
                                                                    className="flex-1 h-full rounded-xl border border-dashed border-neutral-300 hover:border-neutral-950 bg-white flex items-center justify-center gap-1.5 text-neutral-500 hover:text-neutral-950 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                                                                >
                                                                    {uploading ? <Loader2 size={12} className="animate-spin" /> : <Plus size={13} />}
                                                                    <span className="truncate">
                                                                        {variantInput.images.length === 0 ? 'Subir fotos' : 'Añadir'}
                                                                    </span>
                                                                </button>
                                                            ) : (
                                                                <span className="flex-1 text-center text-[10px] font-mono text-neutral-400">
                                                                    Máximo 3
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Fila 2: Tallas + Stock Inicial */}
                                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                                                <div id="tour-step-2-sizes" className={`lg:col-span-8 space-y-2.5 rounded-2xl ${currentTargetId === 'tour-step-2-sizes' ? `p-2.5 -m-2.5 bg-white ${getUniversalSpotlightClass('tour-step-2-sizes')}` : ''}`}>
                                                    <div className="flex justify-between items-center">
                                                        <label className="text-[11px] font-medium text-neutral-700">
                                                            Tallas o medidas
                                                        </label>
                                                        {sizeTags.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => { setSizeTags([]); setIsDirty(true); }}
                                                                className="text-[11px] text-neutral-400 hover:text-rose-600 transition-colors cursor-pointer"
                                                            >
                                                                Limpiar
                                                            </button>
                                                        )}
                                                    </div>

                                                    <div className="w-full bg-[#FAFAFB] border border-neutral-200/80 focus-within:border-neutral-950 focus-within:bg-white rounded-xl p-2 min-h-10 flex flex-wrap items-center gap-1.5 transition-colors">
                                                        {sizeTags.map(tag => (
                                                            <span key={tag} className="inline-flex items-center gap-1 bg-neutral-950 text-white px-2.5 py-0.5 rounded-full text-[11px] font-mono">
                                                                {tag}
                                                                <button type="button" onClick={() => removeSizeTag(tag)} className="text-white/70 hover:text-white cursor-pointer">
                                                                    <X size={10} />
                                                                </button>
                                                            </span>
                                                        ))}
                                                        <input
                                                            placeholder={sizeTags.length === 0 ? "Escribe tallas y presiona Enter..." : ""}
                                                            value={sizeInputValue}
                                                            onChange={handleSizeInputChange}
                                                            onKeyDown={handleSizeKeyDown}
                                                            onBlur={handleSizeBlur}
                                                            className="flex-1 min-w-[110px] bg-transparent outline-none text-xs text-neutral-950 placeholder:text-neutral-400"
                                                        />
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {[
                                                            { label: 'S – XL', sizes: ['S', 'M', 'L', 'XL'] },
                                                            { label: 'XS – 2XL', sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL'] },
                                                            { label: '28 – 38', sizes: ['28', '30', '32', '34', '36', '38'] },
                                                            { label: '36 – 39', sizes: ['36', '37', '38', '39'] },
                                                            { label: '40 – 44', sizes: ['40', '41', '42', '43', '44'] },
                                                            { label: '35 – 45', sizes: ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45'] },
                                                            { label: 'Única', sizes: ['Única'] },
                                                        ].map(pack => (
                                                            <button
                                                                key={pack.label}
                                                                type="button"
                                                                onClick={() => handleAddSizePack(pack.sizes)}
                                                                className="h-6 px-2.5 rounded-full text-[10px] font-mono bg-[#FAFAFB] hover:bg-neutral-950 hover:text-white border border-neutral-200/80 hover:border-neutral-950 text-neutral-600 transition-colors cursor-pointer"
                                                            >
                                                                + {pack.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div className="lg:col-span-4">
                                                    <label className="text-[11px] font-medium text-neutral-700 mb-1.5 block">
                                                        Stock por talla
                                                    </label>
                                                    <NumberInput
                                                        min="0"
                                                        value={variantInput.defaultStock}
                                                        onChangeValue={(val) => updateVariantInput('defaultStock', val)}
                                                        className="w-full h-10 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3 text-sm font-mono font-medium text-neutral-950 outline-none text-center tabular-nums"
                                                    />
                                                    <span className="text-[10px] text-neutral-400 mt-1.5 block">
                                                        Unidades iniciales
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Divulgación Progresiva: Precios y Costo por Lote */}
                                            <div className="border-t border-neutral-100 pt-3.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowVariantPricing(!showVariantPricing)}
                                                    className="flex items-center justify-between w-full text-left cursor-pointer group/price"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="w-5 h-5 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center font-mono text-xs shrink-0">
                                                            {showVariantPricing ? '−' : '+'}
                                                        </span>
                                                        <span className="text-xs font-medium text-neutral-800 truncate">
                                                            Precios y costo específicos para este lote
                                                        </span>
                                                        <span className="text-[11px] text-neutral-400 hidden sm:inline">
                                                            · Opcional
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] font-medium text-neutral-400 group-hover/price:text-neutral-950 transition-colors shrink-0">
                                                        {showVariantPricing ? 'Cerrar' : 'Personalizar'}
                                                    </span>
                                                </button>

                                                <AnimatePresence initial={false}>
                                                    {showVariantPricing && (() => {
                                                        const bPrice = variantInput.priceOverride !== '' ? Number(variantInput.priceOverride) : math.cashPrice
                                                        const bMarkup = variantInput.penaltyOverride !== '' ? Number(variantInput.penaltyOverride) : math.markup
                                                        const bList = Number((bPrice + bMarkup).toFixed(2))
                                                        const bHasCustomCompare = variantInput.compareAtOverride !== '' && Number(variantInput.compareAtOverride) > 0
                                                        const bCompare = bHasCustomCompare ? Number(variantInput.compareAtOverride) : math.rawCompareAt
                                                        const bCompareValid = bCompare > bList && bList > 0
                                                        const bCompareInvalid = bHasCustomCompare && bCompare <= bList
                                                        const bSuggestedCompare = Math.ceil(bList * 1.15)
                                                        const bPromoPct = bCompareValid ? Math.round(((bCompare - bList) / bCompare) * 100) : 0

                                                        const bHasCustomCost = variantInput.costOverride !== '' && Number(variantInput.costOverride) > 0
                                                        const bCost = bHasCustomCost ? Number(variantInput.costOverride) : math.unitCost
                                                        const bProfit = bCost !== null && bPrice > 0 ? Number((bPrice - bCost).toFixed(2)) : null
                                                        const bMarginPct = bCost !== null && bPrice > 0 ? Number((((bPrice - bCost) / bPrice) * 100).toFixed(1)) : null
                                                        const bSafePrice20 = bCost !== null ? Math.ceil(bCost / 0.8) : null

                                                        return (
                                                            <motion.div
                                                                initial={{ opacity: 0, height: 0 }}
                                                                animate={{ opacity: 1, height: 'auto' }}
                                                                exit={{ opacity: 0, height: 0 }}
                                                                transition={{ duration: 0.18 }}
                                                                className="overflow-hidden"
                                                            >
                                                                <div className="pt-4 space-y-3">
                                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                                                        <div>
                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1 block">Precio $</label>
                                                                            <div className="relative">
                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                <NumberInput min="0" placeholder={`$${math.cashPrice.toFixed(2)}`} value={variantInput.priceOverride} onChangeValue={(val) => updateVariantInput('priceOverride', val)} className="w-full h-9 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                            </div>
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1 block">Margen $</label>
                                                                            <div className="relative">
                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                <NumberInput min="0" placeholder={`$${math.markup.toFixed(2)}`} value={variantInput.penaltyOverride} onChangeValue={(val) => updateVariantInput('penaltyOverride', val)} className="w-full h-9 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                            </div>
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1 block">Tachado $</label>
                                                                            <div className="relative">
                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                <NumberInput min="0" placeholder={math.rawCompareAt > 0 ? `$${math.rawCompareAt.toFixed(2)}` : 'Opcional'} value={variantInput.compareAtOverride} onChangeValue={(val) => updateVariantInput('compareAtOverride', val)} className={`w-full h-9 bg-[#FAFAFB] focus:bg-white border rounded-xl pl-6 pr-12 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums ${bCompareInvalid ? 'border-amber-400' : 'border-neutral-200/80 focus:border-neutral-950'}`} />
                                                                                {bCompareValid && <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-neutral-500">-{bPromoPct}%</span>}
                                                                            </div>
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1 block">Costo $</label>
                                                                            <div className="relative">
                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                <NumberInput min="0" placeholder={math.unitCost !== null ? `$${math.unitCost.toFixed(2)}` : 'Opcional'} value={variantInput.costOverride} onChangeValue={(val) => updateVariantInput('costOverride', val)} className="w-full h-9 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {(bPrice > 0 || bCost !== null) && (
                                                                        <div className="py-2.5 border-y border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                                            <span className="text-neutral-500">
                                                                                Vitrina: <strong className="font-mono font-medium text-neutral-950">${bList.toFixed(2)}</strong>
                                                                                {bMarkup > 0 && <> · Divisas: <strong className="font-mono font-medium text-neutral-950">${bPrice.toFixed(2)}</strong></>}
                                                                            </span>
                                                                            {bProfit !== null && bMarginPct !== null && (
                                                                                <span className={`font-mono text-xs font-medium ${bProfit < 0 ? 'text-rose-600' : 'text-neutral-700'}`}>
                                                                                    {bProfit >= 0 ? `+$${bProfit.toFixed(2)} (${bMarginPct}%)` : `-$${Math.abs(bProfit).toFixed(2)} · Pérdida`}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}

                                                                    {bProfit !== null && bProfit < 0 && bCost !== null && bSafePrice20 !== null && (
                                                                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-rose-900">
                                                                            <span>Precio (${bPrice.toFixed(2)}) menor al costo (${bCost.toFixed(2)}).</span>
                                                                            <button type="button" onClick={() => updateVariantInput('priceOverride', bSafePrice20)} className="h-7 px-3 rounded-full bg-neutral-950 text-white text-[11px] font-medium shrink-0 cursor-pointer">
                                                                                Subir a ${bSafePrice20.toFixed(2)}
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    {bCompareInvalid && (
                                                                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-900">
                                                                            <span>El tachado (${bCompare.toFixed(2)}) debe superar a ${bList.toFixed(2)}.</span>
                                                                            <button type="button" onClick={() => updateVariantInput('compareAtOverride', bSuggestedCompare)} className="h-7 px-3 rounded-full bg-neutral-950 text-white text-[11px] font-medium shrink-0 cursor-pointer">
                                                                                Ajustar a ${bSuggestedCompare.toFixed(2)}
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </motion.div>
                                                        )
                                                    })()}
                                                </AnimatePresence>
                                            </div>

                                            {/* Botón Escultórico Generador */}
                                            <button
                                                type="button"
                                                id="tour-step-2-generate"
                                                onClick={addVariantGroup}
                                                className={`w-full h-11 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] font-medium text-[13px] flex items-center justify-center gap-2 cursor-pointer ${getUniversalSpotlightClass('tour-step-2-generate')}`}
                                            >
                                                <Plus size={15} strokeWidth={2} />
                                                <span>
                                                    {sizeTags.length > 0 ? `Generar ${sizeTags.length} variantes` : 'Generar variantes'}
                                                </span>
                                            </button>
                                        </div>

                                        {/* MATRIZ DE VARIANTES / SKUs (Lista Blanca Unificada con Líneas Capilares) */}
                                        <div
                                            id="tour-step-2-matrix"
                                            className={`space-y-3 scroll-mt-28 md:scroll-mt-32 rounded-2xl transition-all ${currentTargetId === 'tour-step-2-matrix'
                                                ? 'relative z-[60] bg-white p-3 -m-3 ring-4 ring-neutral-950/15 shadow-2xl pointer-events-auto'
                                                : ''
                                                }`}
                                        >
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                    Variantes creadas
                                                </span>
                                                <span className="font-mono text-xs text-neutral-500 tabular-nums">
                                                    {variants.length}
                                                </span>
                                            </div>

                                            {variants.length === 0 ? (
                                                <div className="py-12 border border-dashed border-neutral-200 rounded-2xl bg-white flex flex-col items-center justify-center gap-2 text-center">
                                                    <Box size={20} strokeWidth={1.5} className="text-neutral-300" />
                                                    <p className="text-xs text-neutral-400">Aún no has generado variantes.</p>
                                                </div>
                                            ) : (
                                                <div className="bg-white rounded-2xl border border-neutral-200/80 divide-y divide-neutral-100 overflow-hidden">
                                                    {variants.map((v, i) => {
                                                        const hasCustomPrice = Number(v.override_usd_price || 0) > 0
                                                        const hasCustomPenalty = v.override_usd_penalty !== null && v.override_usd_penalty !== undefined && v.override_usd_penalty !== ''
                                                        const hasCustomCompare = Number(v.override_compare_at_usd || 0) > 0
                                                        const hasCustomCost = Number(v.override_cost_usd || 0) > 0

                                                        const vCashPrice = hasCustomPrice ? Number(v.override_usd_price) : math.cashPrice
                                                        const vMarkup = hasCustomPenalty ? Number(v.override_usd_penalty) : math.markup
                                                        const vListPrice = Number((vCashPrice + vMarkup).toFixed(2))
                                                        const vCompareAt = hasCustomCompare ? Number(v.override_compare_at_usd) : math.rawCompareAt

                                                        const vIsCompareValid = vCompareAt > vListPrice && vListPrice > 0
                                                        const vIsCompareInvalid = vCompareAt > 0 && vCompareAt <= vListPrice && (hasCustomCompare || hasCustomPrice || hasCustomPenalty)
                                                        const vSuggestedCompareAt = Math.ceil(vListPrice * 1.15)
                                                        const vPromoPct = vIsCompareValid ? Math.round(((vCompareAt - vListPrice) / vCompareAt) * 100) : 0

                                                        const vUnitCost = hasCustomCost ? Number(v.override_cost_usd) : math.unitCost
                                                        const vNetProfit = vUnitCost !== null && vCashPrice > 0 ? Number((vCashPrice - vUnitCost).toFixed(2)) : null
                                                        const vMarginPct = vUnitCost !== null && vCashPrice > 0 ? Number((((vCashPrice - vUnitCost) / vCashPrice) * 100).toFixed(1)) : null
                                                        const vSafePrice20 = vUnitCost !== null ? Math.ceil(vUnitCost / 0.8) : null

                                                        const activeWholesalePct = formData.wholesale_active && Number(formData.wholesale_discount_pct) > 0
                                                            ? Number(formData.wholesale_discount_pct)
                                                            : (!formData.wholesale_active && storeSettings?.wholesaleConfig?.active && Number(storeSettings?.wholesaleConfig?.discount_percentage) > 0)
                                                                ? Number(storeSettings.wholesaleConfig.discount_percentage)
                                                                : 0
                                                        const maxDiscOnVarPct = Math.max(math.campaignDiscountPct, math.bogoEffectiveDiscountPct, activeWholesalePct)
                                                        const vDiscountedRev = Number((vCashPrice * (1 - maxDiscOnVarPct / 100)).toFixed(2))
                                                        const vHasDiscountLoss = vUnitCost !== null && vCashPrice >= vUnitCost && maxDiscOnVarPct > 0 && vDiscountedRev < vUnitCost
                                                        const vDiscountLossUsd = vHasDiscountLoss && vUnitCost !== null ? Number((vUnitCost - vDiscountedRev).toFixed(2)) : 0

                                                        const isExpanded = expandedVariantId === v.id
                                                        const isSizeOnly = (!v.color_hex || v.color_hex === 'transparent' || v.color_hex === '#transparent') && v.color_name === 'Talla'

                                                        return (
                                                            <div key={v.id || i} className="transition-colors">
                                                                {/* Fila Resumen */}
                                                                <div
                                                                    onClick={() => setExpandedVariantId(isExpanded ? null : v.id)}
                                                                    className={`px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer select-none transition-colors ${isExpanded ? 'bg-[#FAFAFB]' : 'hover:bg-neutral-50/60'}`}
                                                                >
                                                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                        <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 flex items-center justify-center relative">
                                                                            {v.variant_image ? (
                                                                                <Image src={getOptimizedUrl(v.variant_image)} alt="" fill sizes="40px" className="object-cover" />
                                                                            ) : (!v.color_hex || v.color_hex === 'transparent' || v.color_hex === '#transparent') ? (
                                                                                <span className="text-[11px] font-mono font-medium text-neutral-600 uppercase">{v.size}</span>
                                                                            ) : (
                                                                                <div className="w-full h-full" style={{ backgroundColor: v.color_hex }} />
                                                                            )}
                                                                        </div>

                                                                        <div className="min-w-0 space-y-1">
                                                                            <div className="flex items-center gap-2 min-w-0">
                                                                                {renderVariantColor(v.color_hex)}
                                                                                <p className="font-medium text-[13px] text-neutral-950 truncate">
                                                                                    {isSizeOnly ? `Talla ${v.size}` : v.color_name}
                                                                                </p>
                                                                                {!isSizeOnly && (
                                                                                    <span className="text-[11px] font-mono text-neutral-600 bg-neutral-100 px-2 py-0.5 rounded-md leading-none shrink-0">
                                                                                        {v.size}
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-neutral-400">
                                                                                <span className={hasCustomPrice ? 'text-neutral-950 font-medium' : ''}>
                                                                                    ${vCashPrice.toFixed(2)}
                                                                                </span>
                                                                                {v.sku && <span>· {v.sku}</span>}
                                                                                {vNetProfit !== null && (
                                                                                    <span className={vNetProfit < 0 ? 'text-rose-600 font-medium' : 'text-neutral-500'}>
                                                                                        · {vNetProfit >= 0 ? `+$${vNetProfit.toFixed(2)} (${vMarginPct}%)` : `Pérdida -$${Math.abs(vNetProfit).toFixed(2)}`}
                                                                                    </span>
                                                                                )}
                                                                                {vIsCompareInvalid && (
                                                                                    <span className="text-amber-700">· Tachado inválido</span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <span className="text-xs font-mono text-neutral-500 tabular-nums hidden sm:inline">
                                                                            {v.stock} und
                                                                        </span>
                                                                        <span className="w-7 h-7 rounded-full hover:bg-neutral-200/60 flex items-center justify-center text-neutral-500">
                                                                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => { e.stopPropagation(); removeVariant(v.id) }}
                                                                            className="w-7 h-7 rounded-full text-neutral-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                                                                            aria-label="Eliminar variante"
                                                                        >
                                                                            <Trash2 size={14} />
                                                                        </button>
                                                                    </div>
                                                                </div>

                                                                {/* Panel Expandible de Edición Fina */}
                                                                <AnimatePresence initial={false}>
                                                                    {isExpanded && (
                                                                        <motion.div
                                                                            initial={{ height: 0, opacity: 0 }}
                                                                            animate={{ height: 'auto', opacity: 1 }}
                                                                            exit={{ height: 0, opacity: 0 }}
                                                                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                                                            className="border-t border-neutral-100 bg-[#FAFAFB] overflow-hidden"
                                                                        >
                                                                            <div className="p-4 sm:p-5 space-y-4">
                                                                                <div className="flex flex-col sm:flex-row gap-4">
                                                                                    {/* Foto */}
                                                                                    <div className="shrink-0 space-y-1.5">
                                                                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">Foto</span>
                                                                                        <input type="file" id={`file-${v.id}`} className="hidden" accept="image/*" onChange={(e) => e.target.files && handleImageUpload(e.target.files, 'variant', v.id)} />
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => document.getElementById(`file-${v.id}`)?.click()}
                                                                                            className="relative w-14 h-14 rounded-xl border border-dashed border-neutral-300 hover:border-neutral-950 bg-white overflow-hidden flex items-center justify-center text-neutral-400 hover:text-neutral-950 transition-colors cursor-pointer group"
                                                                                        >
                                                                                            {v.variant_image ? (
                                                                                                <>
                                                                                                    <Image src={getOptimizedUrl(v.variant_image)} alt="" fill sizes="56px" className="object-cover" />
                                                                                                    <div className="absolute inset-0 bg-neutral-950/55 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                                                                                        {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={14} />}
                                                                                                    </div>
                                                                                                </>
                                                                                            ) : uploading ? (
                                                                                                <Loader2 size={14} className="animate-spin" />
                                                                                            ) : (
                                                                                                <ImagePlus size={16} />
                                                                                            )}
                                                                                        </button>
                                                                                    </div>

                                                                                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                                                                                        <div>
                                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5 block">Talla</label>
                                                                                            <input type="text" value={v.size} onChange={(e) => updateVariantOverride(v.id, 'size', e.target.value)} className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3 text-xs font-medium text-neutral-950 outline-none" />
                                                                                        </div>
                                                                                        <div>
                                                                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5 block">Stock</label>
                                                                                            <NumberInput min="0" value={v.stock} onChangeValue={(val) => updateVariantOverride(v.id, 'stock', val)} className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                                        </div>
                                                                                        <div>
                                                                                            <div className="flex justify-between items-center mb-1.5">
                                                                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">SKU</label>
                                                                                                <button type="button" onClick={() => updateVariantOverride(v.id, 'sku', generateSmartSKU(formData.category, `${formData.name || 'PRD'} ${v.color_name} ${v.size}`))} className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer">
                                                                                                    Generar
                                                                                                </button>
                                                                                            </div>
                                                                                            <input type="text" value={v.sku || ''} onChange={(e) => updateVariantOverride(v.id, 'sku', e.target.value.toUpperCase())} placeholder="AUTO" className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3 text-xs font-mono font-medium uppercase tracking-wider text-neutral-950 outline-none" />
                                                                                        </div>

                                                                                        {(v.color_name !== 'Talla' || (v.color_hex && v.color_hex !== 'transparent' && v.color_hex !== '#transparent')) && (
                                                                                            <div className="sm:col-span-3 pt-1">
                                                                                                <EliteVariantColorPicker
                                                                                                    useColor={v.color_hex !== 'transparent' && v.color_hex !== '#transparent'}
                                                                                                    onToggleColor={(checked: boolean) => updateVariantOverride(v.id, 'color_hex', checked ? '#000000' : 'transparent')}
                                                                                                    colorName={v.color_name}
                                                                                                    colorHex={v.color_hex === 'transparent' || v.color_hex === '#transparent' ? '#000000' : v.color_hex}
                                                                                                    onChange={(name: string, hex: string) => handleVariantColorChangeWithGuard(v, name, hex)}
                                                                                                />
                                                                                            </div>
                                                                                        )}
                                                                                    </div>
                                                                                </div>

                                                                                {/* Precios y Costo Propio del SKU */}
                                                                                <div className="pt-3.5 border-t border-neutral-200/60 space-y-3">
                                                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                                                                                        <div>
                                                                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                                                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">Precio propio</label>
                                                                                                {hasCustomPrice && (
                                                                                                    <button type="button" onClick={() => updateVariantOverride(v.id, 'override_usd_price', null)} className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer">Heredar</button>
                                                                                                )}
                                                                                            </div>
                                                                                            <div className="relative">
                                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                                <NumberInput min="0" placeholder={`$${math.cashPrice.toFixed(2)}`} value={v.override_usd_price ?? ''} onChangeValue={(val) => updateVariantOverride(v.id, 'override_usd_price', val)} className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                                            </div>
                                                                                        </div>

                                                                                        <div>
                                                                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                                                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">Margen propio</label>
                                                                                                {hasCustomPenalty && (
                                                                                                    <button type="button" onClick={() => updateVariantOverride(v.id, 'override_usd_penalty', null)} className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer">Heredar</button>
                                                                                                )}
                                                                                            </div>
                                                                                            <div className="relative">
                                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                                <NumberInput min="0" placeholder={`$${math.markup.toFixed(2)}`} value={v.override_usd_penalty ?? ''} onChangeValue={(val) => updateVariantOverride(v.id, 'override_usd_penalty', val)} className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                                            </div>
                                                                                        </div>

                                                                                        <div>
                                                                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                                                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">Tachado</label>
                                                                                                {hasCustomCompare && (
                                                                                                    <button type="button" onClick={() => updateVariantOverride(v.id, 'override_compare_at_usd', null)} className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer">Limpiar</button>
                                                                                                )}
                                                                                            </div>
                                                                                            <div className="relative">
                                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                                <NumberInput min="0" placeholder={math.rawCompareAt > 0 ? `$${math.rawCompareAt.toFixed(2)}` : 'Opcional'} value={v.override_compare_at_usd ?? ''} onChangeValue={(val) => updateVariantOverride(v.id, 'override_compare_at_usd', val)} className={`w-full h-9 bg-white border rounded-xl pl-6 pr-12 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums ${vIsCompareInvalid ? 'border-amber-400' : 'border-neutral-200/80 focus:border-neutral-950'}`} />
                                                                                                {vIsCompareValid && <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-neutral-500">-{vPromoPct}%</span>}
                                                                                            </div>
                                                                                        </div>

                                                                                        <div>
                                                                                            <div className="h-4 flex items-center justify-between gap-1 mb-1.5">
                                                                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">Costo propio</label>
                                                                                                {hasCustomCost && (
                                                                                                    <button type="button" onClick={() => updateVariantOverride(v.id, 'override_cost_usd', null)} className="text-[10px] font-mono text-neutral-400 hover:text-neutral-950 underline cursor-pointer">Limpiar</button>
                                                                                                )}
                                                                                            </div>
                                                                                            <div className="relative">
                                                                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">$</span>
                                                                                                <NumberInput min="0" placeholder={math.unitCost !== null ? `$${math.unitCost.toFixed(2)}` : 'Opcional'} value={v.override_cost_usd ?? ''} onChangeValue={(val) => updateVariantOverride(v.id, 'override_cost_usd', val)} className="w-full h-9 bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl pl-6 pr-2.5 text-xs font-mono font-medium text-neutral-950 outline-none tabular-nums" />
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>

                                                                                    <div className="py-2.5 border-y border-neutral-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                                                        <span className="text-neutral-500">
                                                                                            Vitrina: <strong className="font-mono font-medium text-neutral-950">${vListPrice.toFixed(2)}</strong>
                                                                                            <span className="text-[11px] font-mono text-neutral-400 ml-1.5">
                                                                                                Bs. {(vListPrice * activeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                                            </span>
                                                                                        </span>
                                                                                        {vNetProfit !== null && vMarginPct !== null ? (
                                                                                            <span className={`font-mono text-xs font-medium ${vNetProfit < 0 ? 'text-rose-600' : 'text-neutral-800'}`}>
                                                                                                {vNetProfit >= 0 ? `+$${vNetProfit.toFixed(2)}` : `-$${Math.abs(vNetProfit).toFixed(2)}`} ({vMarginPct > 0 ? `${vMarginPct}%` : 'Pérdida'})
                                                                                            </span>
                                                                                        ) : (
                                                                                            <span className="text-[11px] text-neutral-400">Sin costo definido</span>
                                                                                        )}
                                                                                    </div>

                                                                                    {vNetProfit !== null && vNetProfit < 0 && vUnitCost !== null && vSafePrice20 !== null && (
                                                                                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-rose-900">
                                                                                            <span>Esta variante se vende (${vCashPrice.toFixed(2)}) por debajo de su costo (${vUnitCost.toFixed(2)}).</span>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => {
                                                                                                    const nextListPrice = vSafePrice20 + vMarkup
                                                                                                    const needsCompareBump = vCompareAt > 0 && vCompareAt <= nextListPrice
                                                                                                    setVariants(prev => prev.map(item => {
                                                                                                        if (item.id !== v.id) return item
                                                                                                        return {
                                                                                                            ...item,
                                                                                                            override_usd_price: vSafePrice20,
                                                                                                            ...(needsCompareBump ? { override_compare_at_usd: Math.ceil(nextListPrice * 1.15) } : {})
                                                                                                        }
                                                                                                    }))
                                                                                                    setIsDirty(true)
                                                                                                }}
                                                                                                className="h-7 px-3 rounded-full bg-neutral-950 text-white text-[11px] font-medium shrink-0 cursor-pointer"
                                                                                            >
                                                                                                Subir a ${vSafePrice20.toFixed(2)}
                                                                                            </button>
                                                                                        </div>
                                                                                    )}

                                                                                    {vHasDiscountLoss && vUnitCost !== null && (
                                                                                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/70 text-xs text-rose-900">
                                                                                            Con el descuento activo (-{maxDiscOnVarPct}%), el ingreso neto (${vDiscountedRev.toFixed(2)}) cae por debajo del costo (${vUnitCost.toFixed(2)}).
                                                                                        </div>
                                                                                    )}

                                                                                    {hasCustomPenalty && vCashPrice > 0 && vMarkup > vCashPrice && (
                                                                                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-900">
                                                                                            <span>El margen propio (${vMarkup.toFixed(2)}) supera al precio de venta (${vCashPrice.toFixed(2)}).</span>
                                                                                            <button type="button" onClick={() => updateVariantOverride(v.id, 'override_usd_penalty', null)} className="h-7 px-3 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-medium shrink-0 cursor-pointer">
                                                                                                Restablecer margen
                                                                                            </button>
                                                                                        </div>
                                                                                    )}

                                                                                    {vIsCompareInvalid && (
                                                                                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-900">
                                                                                            <span>El tachado (${vCompareAt.toFixed(2)}) debe superar al precio en vitrina (${vListPrice.toFixed(2)}).</span>
                                                                                            <button type="button" onClick={() => updateVariantOverride(v.id, 'override_compare_at_usd', vSuggestedCompareAt)} className="h-7 px-3 rounded-full bg-neutral-950 text-white text-[11px] font-medium shrink-0 cursor-pointer">
                                                                                                Ajustar a ${vSuggestedCompareAt.toFixed(2)}
                                                                                            </button>
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </motion.div>
                                                                    )}
                                                                </AnimatePresence>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </section>
             {/* ================================================================= */}
                {/* 05. ENLACE MÁGICO GIVEAWAY (SOLO PRODUCTOS EN $0.00 CON STOCK)    */}
                {/* ================================================================= */}
                {productId && Number(formData.price) === 0 && (hasVariants ? variants.some(v => v.stock > 0) : Number(simpleStock) > 0) && (
                    <section className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
                        <div className="lg:col-span-4 space-y-1.5">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Giveaway · $0.00
                            </span>
                            <h2 className="text-base font-medium tracking-[-0.02em] text-neutral-950">
                                Enlace mágico
                            </h2>
                            <p className="text-xs text-neutral-500 leading-relaxed">
                                Al abrir este enlace, el artículo se añade automáticamente a la bolsa del cliente. Se desactiva al agotarse el stock.
                            </p>
                        </div>

                        <div className="lg:col-span-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 self-center">
                            <div className="flex-1 h-10 bg-white border border-neutral-200/90 rounded-full px-4 flex items-center min-w-0">
                                <span className="text-xs font-mono text-neutral-600 truncate select-all">
                                    {(() => {
                                        if (typeof window === 'undefined') return 'Cargando enlace...';
                                        const host = window.location.host.replace('www.', '');
                                        const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
                                        return isLocal
                                            ? `${window.location.protocol}//${host}/${storeSlug || 'tienda'}?add=${productId}`
                                            : `https://${storeSlug || 'tienda'}.${host}/?add=${productId}`;
                                    })()}
                                </span>
                            </div>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.preventDefault();
                                    const host = window.location.host.replace('www.', '');
                                    const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
                                    const magicUrl = isLocal
                                        ? `${window.location.protocol}//${host}/${storeSlug || 'tienda'}?add=${productId}`
                                        : `https://${storeSlug || 'tienda'}.${host}/?add=${productId}`;

                                    navigator.clipboard.writeText(magicUrl);
                                    setCopiedMagicLink(true);
                                    setTimeout(() => setCopiedMagicLink(false), 2000);

                                    const Toast = Swal.mixin({
                                        toast: true,
                                        position: 'top-end',
                                        showConfirmButton: false,
                                        timer: 1500,
                                        customClass: { popup: 'bg-neutral-950 text-white rounded-xl text-xs font-medium' }
                                    });
                                    Toast.fire({ icon: 'success', title: 'Enlace mágico copiado' });
                                }}
                                className="h-10 px-5 bg-neutral-950 hover:bg-neutral-800 active:scale-[0.97] text-white rounded-full text-xs font-medium transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                            >
                                {copiedMagicLink ? (
                                    <>
                                        <Check size={13} strokeWidth={2.2} />
                                        <span>Copiado</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={13} strokeWidth={1.75} />
                                        <span>Copiar enlace</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </section>
                )}

            </div>


            {/* MOTOR DE ACADEMIA PREZISO */}
            <MissionTour
                isActive={isMission1 || isMission2 || isMission3 || isMission4}
                currentStep={tourStep}
                totalSteps={
                    isMission1 ? 4 :
                        isMission2 ? (isRestaurant ? 5 : 6) :
                            isMission3 ? 4 : 3
                }
                title={
                    isRestaurant ? (
                        isMission1 ? (
                            tourStep === 1 ? "1. Bautiza tu Plato" :
                                tourStep === 2 ? "2. La Foto Abre el Apetito" :
                                    tourStep === 3 ? "3. Precio Dual Automático" :
                                        "4. ¡Publica en tu Menú!"
                        ) : isMission2 ? (
                            tourStep === 1 ? "1. Inserta los Tamaños" :
                                tourStep === 2 ? "2. Precios Escalonados (+ $)" :
                                    tourStep === 3 ? "3. Agrega Toppings Extras" :
                                        tourStep === 4 ? "4. Reglas: Múltiples y Opcionales" :
                                            "5. ¡Guarda tu Pizza Creada!"
                        ) : isMission3 ? (
                            tourStep === 1 ? "1. El Plato en Oferta" :
                                tourStep === 2 ? "2. Tiempo de Preparación" :
                                    tourStep === 3 ? "3. El Plato Insignia" :
                                        "4. Guarda la Estrategia"
                        ) : (
                            tourStep === 1 ? "1. Margen de Conversión" :
                                tourStep === 2 ? "2. Incentivo en Efectivo/Divisas" :
                                    "3. ¡Misión 4 Completada!"
                        )
                    ) : (
                        // 👕 GUIÓN RETAIL CON 6 PASOS
                        isMission1 ? (
                            tourStep === 1 ? "1. Nombra tu Creación" :
                                tourStep === 2 ? "2. La Primera Impresión" :
                                    tourStep === 3 ? "3. La Magia de Preziso" :
                                        "4. ¡Lanza tu Producto!"
                        ) : isMission2 ? (
                            tourStep === 1 ? "1. Activar Variantes" :
                                tourStep === 2 ? "2. Define un Atributo" :
                                    tourStep === 3 ? "3. Añade las Tallas" :
                                        tourStep === 4 ? "4. ¡Crea la Magia!" :
                                            tourStep === 5 ? "5. Matriz de SKUs Generada" :
                                                "6. Guarda tu Catálogo"
                        ) : isMission3 ? (
                            tourStep === 1 ? "1. El Efecto Oferta" :
                                tourStep === 2 ? "2. Venta al Mayor" :
                                    tourStep === 3 ? "3. El Escaparate" :
                                        "4. Guarda la Estrategia"
                        ) : (
                            tourStep === 1 ? "1. El Margen de Protección" :
                                tourStep === 2 ? "2. El Descuento Mágico" :
                                    "3. ¡Misión 4 Completada!"
                        )
                    )
                }
                description={
                    isRestaurant ? (
                        isMission1 ? (
                            tourStep === 1 ? "Escribe un nombre provocativo para tu plato (Ej: Hamburguesa Doble Smash)." :
                                tourStep === 2 ? "Sube una imagen de alta calidad de tu plato terminado. Una buena foto incrementa el ticket promedio." :
                                    tourStep === 3 ? `Indica el valor en ${isEur ? 'Euros' : 'Dólares'}. Preziso calculará la conversión exacta en Bolívares a tasa oficial.` :
                                        "¡Excelente! Haz clic en Guardar para estrenar tu menú digital."
                        ) : isMission2 ? (
                            tourStep === 1 ? "En comida los tamaños son modificadores obligatorios. Haz clic en el botón '🍕 Tamaño / Porción' enfocado." :
                                tourStep === 2 ? "Observa cómo la Mediana es $0 (precio base) y la Grande suma +$3.50. Haz clic en Siguiente." :
                                    tourStep === 3 ? "Toda pizza necesita ingredientes extra. Haz clic en el botón '🧀 Extras / Toppings' enfocado." :
                                        tourStep === 4 ? "Los extras son 'Opcionales' y permiten elegir 'Varias opciones'. Haz clic en Siguiente." :
                                            "¡Tu receta quedó armada con porciones y extras! Haz clic en el botón 'Guardar Producto' en la cabecera."
                        ) : isMission3 ? (
                            tourStep === 1 ? "Ingresa un precio anterior más alto que el precio base para simular una oferta atractiva para el comensal." :
                                tourStep === 2 ? "Indica los minutos estimados de cocina (ej: ⏱️ 15-20 min) para reducir la ansiedad del comensal al ordenar." :
                                    tourStep === 3 ? "Activa la estrella para que este plato lidere el carrusel de recomendados de la casa." :
                                        "Guarda los cambios para aplicar esta configuración a tu cocina."
                        ) : (
                            tourStep === 1 ? "Agrega un margen extra al pago en moneda local para proteger tus compras de insumos." :
                                tourStep === 2 ? "Si el comensal te paga en divisas o efectivo, Preziso le descontará este margen de forma automática." :
                                    "¡Dominio total! Guarda el producto para graduarte en la Academia Preziso."
                        )
                    ) : (
                        isMission1 ? (
                            tourStep === 1 ? "Escribe un nombre corto y llamativo para tu primer producto. Ej: Franela Oversize." :
                                tourStep === 2 ? "Sube la mejor foto que tengas. Una buena imagen es el 80% de la venta." :
                                    tourStep === 3 ? `¿Cuánto cuesta en ${isEur ? 'Euros' : 'Dólares'}? Escríbelo y mira cómo calculamos los Bolívares.` :
                                        "¡Todo listo! Haz clic en Guardar para publicar tu primer producto y completar la misión."
                        ) : isMission2 ? (
                            tourStep === 1 ? "Vamos a simular que vendes unos Zapatos. Haz clic en 'Con Variantes' para abrir el organizador." :
                                tourStep === 2 ? "Aquí defines el color (Ej: Rojo). Fíjate en el interruptor '¿Lleva Color?': si fuera un software, lo apagarías." :
                                    tourStep === 3 ? "Añade las tallas del zapato (Ej: 40, 42) y presiona Enter, o usa los botones rápidos de abajo." :
                                        tourStep === 4 ? "Preziso cruzará el Color con las Tallas para crear tu inventario ordenado. ¡Haz clic en 'Generar Matriz de Variantes'!" :
                                            tourStep === 5 ? "¡Observa abajo cómo se creó la matriz! Cada combinación tiene su SKU y stock independiente. Haz clic en Siguiente." :
                                                "¡Inventario multivariable listo! Haz clic en 'Guardar Producto' en la cabecera para completar tu misión."
                        ) : isMission3 ? (
                            tourStep === 1 ? "Fíjate que tu precio base es de $45. Escribe un precio tachado más alto (ej: 60) para simular una oferta real." :
                                tourStep === 2 ? "Enciende esto si quieres dar un descuento automático a los clientes que te compren al por mayor." :
                                    tourStep === 3 ? "Enciende la estrellita para que este producto aparezca de primero en tu tienda como 'Destacado'." :
                                        "¡Estrategia lista! Haz clic en Guardar Producto para aplicar estos ganchos de venta."
                        ) : (
                            tourStep === 1 ? "Añade un margen extra (Ej: 10). Este monto se sumará al precio en Bolívares para protegerte de la inflación." :
                                tourStep === 2 ? "Mira la tarjeta negra. Si el cliente te paga en Divisas, Preziso le descontará ese margen como incentivo." :
                                    "¡Has dominado el secreto de las divisas! Guarda el producto para finalizar la Academia Preziso."
                        )
                    )
                }
                onNext={() => {
                    // Validaciones Misión 1
                    if (isMission1) {
                        if (tourStep === 1 && !formData.name) return Swal.fire({ title: 'Falta el nombre', text: 'Escribe un nombre para continuar', icon: 'info', confirmButtonColor: '#171717' })
                        if (tourStep === 2 && !formData.image_url) return Swal.fire({ title: 'Falta la foto', text: 'Sube una foto para continuar', icon: 'info', confirmButtonColor: '#171717' })
                        if (tourStep === 3 && Number(formData.price) <= 0) return Swal.fire({ title: 'Falta el precio', text: 'Coloca un precio válido', icon: 'info', confirmButtonColor: '#171717' })
                    }

                    // Validaciones Misión 2
                    if (isMission2) {
                        if (!isRestaurant) {
                            if (tourStep === 1 && !hasVariants) return Swal.fire({ title: 'Acción requerida', text: 'Haz clic en el botón "Con Variantes" resaltado.', icon: 'info', confirmButtonColor: '#171717' })
                            if (tourStep === 2 && useColor && !variantInput.colorName) return Swal.fire({ title: 'Acción requerida', text: 'Escribe el nombre del color.', icon: 'info', confirmButtonColor: '#171717' })
                            if (tourStep === 3 && sizeTags.length === 0 && sizeInputValue.trim() === '') return Swal.fire({ title: 'Acción requerida', text: 'Añade al menos una talla (ej: M).', icon: 'info', confirmButtonColor: '#171717' })
                            // Si el usuario da a Siguiente en paso 4 sin haber generado, lo forzamos limpiamente
                            if (tourStep === 4 && variants.length === 0) {
                                addVariantGroup();
                                return;
                            }
                        } else {
                            if (tourStep === 1 && foodModifiers.length === 0) {
                                const sizesGroup = {
                                    id: `temp-group-sizes-${Date.now()}`,
                                    name: 'Tamaño de la Pizza / Porción',
                                    is_required: true,
                                    min_selections: 1,
                                    max_selections: 1,
                                    modifier_options: [
                                        { id: `temp-opt-s1`, name: 'Mediana (8 Porciones)', price_adjustment_usd: 0, is_available: true },
                                        { id: `temp-opt-s2`, name: 'Grande (10 Porciones)', price_adjustment_usd: 3.5, is_available: true },
                                        { id: `temp-opt-s3`, name: 'Familiar (12 Porciones)', price_adjustment_usd: 6.0, is_available: true },
                                    ]
                                };
                                setFoodModifiers([sizesGroup]);
                                setIsDirty(true);
                            }
                            if (tourStep === 3 && foodModifiers.length < 2) {
                                const extrasGroup = {
                                    id: `temp-group-extras-${Date.now()}`,
                                    name: 'Extras y Toppings Adicionales',
                                    is_required: false,
                                    min_selections: 0,
                                    max_selections: 5,
                                    modifier_options: [
                                        { id: `temp-opt-e1`, name: 'Extra Queso Mozzarella', price_adjustment_usd: 1.5, is_available: true },
                                        { id: `temp-opt-e2`, name: 'Tocineta Ahumada', price_adjustment_usd: 2.0, is_available: true },
                                        { id: `temp-opt-e3`, name: 'Borde Relleno de Queso', price_adjustment_usd: 2.5, is_available: true },
                                    ]
                                };
                                setFoodModifiers(prev => [...prev, extrasGroup]);
                                setIsDirty(true);
                            }
                        }
                    }

                    // 🚀 VALIDACIÓN SIN BLOQUEO EN MISIÓN 3 (FAIL-SAFE DE OFERTA)
                    if (isMission3) {
                        if (tourStep === 1) {
                            const currentPrice = Number(formData.price) || 45;
                            const currentCompareAt = Number(formData.compareAt) || 0;
                            // Si no colocó nada o colocó un monto menor/igual, auto-asignamos 60 sin bloquearlo
                            if (currentCompareAt <= currentPrice) {
                                updateForm('compareAt', 60);
                            }
                        }
                      if (!isRestaurant) {
                            const hasWholesaleConfigured =
                                formData.wholesale_active ||
                                (formData.wholesale_price_usd !== null && Number(formData.wholesale_price_usd) > 0)
                            if (tourStep === 2 && !hasWholesaleConfigured) return Swal.fire({ title: 'Acción requerida', text: 'Configura un precio al mayor o activa el mínimo individual para continuar.', icon: 'info', confirmButtonColor: '#171717' })
                        } else {
                            if (tourStep === 2 && !formData.shipping_badge_title) return Swal.fire({ title: 'Acción requerida', text: 'Elige o escribe un tiempo estimado de cocina.', icon: 'info', confirmButtonColor: '#171717' })
                        }
                        if (tourStep === 3 && !formData.is_featured) return Swal.fire({ title: 'Acción requerida', text: 'Enciende la estrella para destacar el plato/producto.', icon: 'info', confirmButtonColor: '#171717' })
                    }

                    // Validaciones Misión 4
                    if (isMission4) {
                        if (tourStep === 1 && Number(formData.penalty) <= 0) return Swal.fire({ title: 'Acción requerida', text: 'Añade un margen mayor a 0 (Ej: 3) para observar la fórmula de incentivo.', icon: 'info', confirmButtonColor: '#171717' })
                    }

                    const maxSteps = isMission1 ? 4 : isMission2 ? (isRestaurant ? 5 : 6) : isMission3 ? 4 : 3;
                    if (tourStep < maxSteps) {
                        setTourStep(tourStep + 1);
                    } else {
                        handleSave();
                    }
                }}
                onCancel={() => router.push('/admin')}
            />
           {/* ZONA DE PELIGRO (Abierta con línea capilar, sin cajas rojas pesadas) */}
            {productId && (
                <div className="max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12">
                    <div className="pt-8 border-t border-neutral-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 max-w-xl">
                            <h3 className="text-sm font-medium text-rose-600 flex items-center gap-1.5">
                                <AlertTriangle size={14} strokeWidth={1.85} />
                                <span>Eliminar producto</span>
                            </h3>
                            <p className="text-xs text-neutral-500 leading-relaxed">
                                Retira este artículo de tu catálogo. Si ya tiene ventas registradas, se archivará como borrador para proteger tu historial.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); handleDeleteProduct(); }}
                            disabled={saving}
                            className="shrink-0 h-10 px-5 rounded-full bg-white border border-rose-200/90 text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600 font-medium text-xs transition-all active:scale-[0.97] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                        >
                            <Trash2 size={13} strokeWidth={1.75} />
                            <span>Eliminar producto</span>
                        </button>
                    </div>
                </div>
            )}

            {/* LIGHTBOX DE PREVISUALIZACIÓN DE LOGÍSTICA */}
            <AnimatePresence>
                {isPreviewZoomOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-10">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsPreviewZoomOpen(false)}
                            className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs cursor-zoom-out"
                        />

                        <motion.div
                            initial={{ scale: 0.98, opacity: 0, y: 8 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.98, opacity: 0, y: 8 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="relative bg-white w-full max-w-2xl rounded-2xl border border-neutral-200/80 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col max-h-[85vh] z-10"
                        >
                            <div className="px-6 py-4 flex justify-between items-center border-b border-neutral-200/70 shrink-0">
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        Referencia visual
                                    </span>
                                    <span className="text-sm font-medium text-neutral-950">
                                        Nota de entrega en catálogo
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsPreviewZoomOpen(false)}
                                    className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer"
                                    aria-label="Cerrar vista previa"
                                >
                                    <X size={14} strokeWidth={1.75} />
                                </button>
                            </div>

                            <div className="flex-1 p-6 md:p-8 overflow-y-auto flex items-center justify-center bg-[#FAFAFB] min-h-[300px]">
                                <div className="relative w-full h-full min-h-[260px] md:min-h-[420px] aspect-square">
                                    <Image
                                        src="/shipping-badge-preview.webp"
                                        alt="Ejemplo de mensaje de envío ampliado"
                                        fill
                                        className="object-contain"
                                        priority
                                    />
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    )
}
'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { 
    ArrowLeft, 
    Search, 
    Zap, 
    Check, 
    Loader2, 
    AlertCircle, 
    Package,
    HelpCircle,
    X
} from 'lucide-react'
import { getSupabase } from '@/lib/supabase-client'
import { getOptimizedUrl } from '@/utils/cdn'
import { generateSmartSKU } from '@/utils/skuGenerator'
import Swal from 'sweetalert2'
import SkuFeatureModal from '@/components/admin/SkuFeatureModal'
import SkuHelpBanner from '@/components/admin/SkuHelpBanner'
import { getVariantSwatchStyle } from '@/utils/ColorUtils'

interface SkuRow {
    key: string
    type: 'product' | 'variant'
    id: string | number
    name: string
    category: string
    image: string
    variantLabel: string | null
    sku: string
    stock: number
    colorHex?: string | null
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export default function SkuMatrixPage() {
    const router = useRouter()
    const supabase = getSupabase()

    const [loading, setLoading] = useState(true)
    const [storeId, setStoreId] = useState<string | null>(null)
    const [rows, setRows] = useState<SkuRow[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [filterOnlyMissing, setFilterOnlyMissing] = useState(false)
    const [isGeneratingBulk, setIsGeneratingBulk] = useState(false)
    const [isHelpOpen, setIsHelpOpen] = useState(false)

    // Estados de guardado por celda
    const [cellStatuses, setCellStatuses] = useState<Record<string, SaveStatus>>({})
    
    // Refs para navegación por teclado (Desktop)
    const inputRefs = useRef<(HTMLInputElement | null)[]>([])

    // Carga inicial de datos
    const loadInventoryData = async () => {
        try {
            setLoading(true)
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) {
                router.push('/login')
                return
            }

            const { data: store } = await supabase
                .from('stores')
                .select('id')
                .eq('user_id', user.id)
                .single()

            if (!store) return

            setStoreId(store.id)

            const { data: products, error } = await supabase
                .from('products')
                .select(`
                    id, name, category, image_url, stock, sku,
                    product_variants (
                        id, size, color_name, color_hex, variant_image, stock, sku
                    )
                `)
                .eq('store_id', store.id)
                .order('name', { ascending: true })

            if (error) throw error

            const flattened: SkuRow[] = []
            products?.forEach((p: any) => {
                if (!p.product_variants || p.product_variants.length === 0) {
                    flattened.push({
                        key: `prod-${p.id}`,
                        type: 'product',
                        id: p.id,
                        name: p.name,
                        category: p.category || 'General',
                        image: p.image_url || '',
                        variantLabel: null,
                        sku: p.sku || '',
                        stock: p.stock || 0
                        
                    })
          
                  } else {
                    p.product_variants.forEach((v: any) => {
                        const rawColor = (v.color_name || '').trim()
                        const rawSize = (v.size || '').trim()
                        const isGenericColor = !rawColor || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(rawColor.toLowerCase())
                        const isGenericSize = !rawSize || ['única', 'unica', 'u'].includes(rawSize.toLowerCase())

                        let cleanLabel = 'Variante'
                        if (isGenericColor && !isGenericSize) cleanLabel = `Talla: ${rawSize}`
                        else if (!isGenericColor && isGenericSize) cleanLabel = rawColor
                        else if (isGenericColor && isGenericSize) cleanLabel = rawSize || rawColor || 'Variante'
                        else cleanLabel = `${rawColor} / ${rawSize}`

                        flattened.push({
                            key: `var-${v.id}`,
                            type: 'variant',
                            id: v.id,
                            name: p.name,
                            category: p.category || 'General',
                            image: v.variant_image || p.image_url || '',
                            variantLabel: cleanLabel,
                            sku: v.sku || '',
                            stock: v.stock || 0,
                            colorHex: v.color_hex || null
                        })
                    })
                }
            })

            setRows(flattened)
        } catch (error: any) {
            Swal.fire({
                title: 'Error de carga',
                text: error.message || 'No se pudo obtener el inventario.',
                icon: 'error',
                confirmButtonColor: '#171717',
                customClass: { popup: 'rounded-xl font-sans text-xs' }
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadInventoryData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Filtrado interactivo
    const filteredRows = useMemo(() => {
        return rows.filter(row => {
            const matchesSearch = 
                row.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                row.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
                row.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (row.variantLabel && row.variantLabel.toLowerCase().includes(searchQuery.toLowerCase()))

            if (filterOnlyMissing) {
                return matchesSearch && (!row.sku || row.sku.trim() === '')
            }
            return matchesSearch
        })
    }, [rows, searchQuery, filterOnlyMissing])

    const missingCount = useMemo(() => {
        return rows.filter(r => !r.sku || r.sku.trim() === '').length
    }, [rows])

    // Actualización local de SKU
    const handleSkuChange = (key: string, value: string) => {
        setRows(prev => prev.map(r => r.key === key ? { ...r, sku: value.toUpperCase() } : r))
    }

    // Persistencia quirúrgica a base de datos
    const saveSkuToDatabase = async (row: SkuRow) => {
        const cleanSku = row.sku.trim().toUpperCase()
        setCellStatuses(prev => ({ ...prev, [row.key]: 'saving' }))

        try {
            if (row.type === 'product') {
                const { error } = await supabase
                    .from('products')
                    .update({ sku: cleanSku ? cleanSku : null })
                    .eq('id', row.id)
                if (error) throw error
            } else {
                const { error } = await supabase
                    .from('product_variants')
                    .update({ sku: cleanSku ? cleanSku : null })
                    .eq('id', row.id)
                if (error) throw error
            }

            setCellStatuses(prev => ({ ...prev, [row.key]: 'saved' }))
            setTimeout(() => {
                setCellStatuses(prev => ({ ...prev, [row.key]: 'idle' }))
            }, 1500)
        } catch (error) {
            setCellStatuses(prev => ({ ...prev, [row.key]: 'error' }))
        }
    }

    // Navegación fluida por teclado
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, currentIndex: number, row: SkuRow) => {
        if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault()
            saveSkuToDatabase(row)
            const nextIndex = currentIndex + 1
            if (nextIndex < filteredRows.length && inputRefs.current[nextIndex]) {
                inputRefs.current[nextIndex]?.focus()
                inputRefs.current[nextIndex]?.select()
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            saveSkuToDatabase(row)
            const prevIndex = currentIndex - 1
            if (prevIndex >= 0 && inputRefs.current[prevIndex]) {
                inputRefs.current[prevIndex]?.focus()
                inputRefs.current[prevIndex]?.select()
            }
        }
    }

    // Generador masivo
    const handleBulkGenerate = async (overwrite = false) => {
        if (!storeId) return

        const result = await Swal.fire({
            title: overwrite ? '¿Sobrescribir todos los SKUs?' : '¿Autogenerar SKUs faltantes?',
            text: overwrite 
                ? 'Esto reemplazará los códigos de todo el catálogo por nuevos identificadores inteligentes.'
                : `Se asignarán códigos a los ${missingCount} artículos que actualmente no tienen SKU.`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#171717',
            cancelButtonColor: '#f5f5f5',
            confirmButtonText: overwrite ? 'Sobrescribir todo' : 'Generar faltantes',
            cancelButtonText: 'Cancelar',
            customClass: { 
                popup: 'rounded-xl font-sans text-xs',
                cancelButton: 'text-neutral-700'
            }
        })

        if (!result.isConfirmed) return

        setIsGeneratingBulk(true)
        try {
            const { data, error } = await supabase.rpc('bulk_generate_store_skus', {
                p_store_id: storeId,
                p_overwrite: overwrite
            })

            if (error) throw error

            await loadInventoryData()

            Swal.fire({
                title: 'Catálogo Sincronizado',
                text: `Se asignaron identificadores a ${data?.total_updated || 0} artículos con éxito.`,
                icon: 'success',
                confirmButtonColor: '#171717',
                customClass: { popup: 'rounded-xl font-sans text-xs' }
            })
        } catch (error: any) {
            Swal.fire({
                title: 'Error de proceso',
                text: error.message || 'No se pudieron generar los SKUs.',
                icon: 'error',
                confirmButtonColor: '#171717',
                customClass: { popup: 'rounded-xl font-sans text-xs' }
            })
        } finally {
            setIsGeneratingBulk(false)
        }
    }

   if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAFB] gap-3 antialiased">
                <Loader2 className="animate-spin text-neutral-400" size={20} strokeWidth={1.5} />
                <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest">
                    Cargando matriz de SKUs
                </p>
            </div>
        )
    }

    const assignedCount = Math.max(0, rows.length - missingCount)
    const coveragePct = rows.length > 0 ? Math.round((assignedCount / rows.length) * 100) : 0

    return (
        <div className="min-h-screen bg-[#FAFAFB] pb-32 md:pb-24 font-sans text-neutral-950 selection:bg-neutral-950 selection:text-white antialiased overflow-x-hidden w-full max-w-[100vw]">

            {/* MODAL DE PRIMER USO (Lógica intacta) */}
            <SkuFeatureModal onQuickGenerate={() => handleBulkGenerate(false)} />

            {/* LIENZO EDITORIAL PRINCIPAL */}
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 md:pt-8 space-y-7">

                {/* 1. CABECERA EDITORIAL + ACCIONES ESCULTÓRICAS */}
                <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 lg:gap-6">
                    <div className="space-y-3 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                            <button
                                type="button"
                                onClick={() => router.push('/admin/inventory')}
                                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white border border-neutral-200/80 hover:border-neutral-400 text-[11px] font-medium text-neutral-600 hover:text-neutral-950 transition-colors cursor-pointer"
                            >
                                <ArrowLeft size={12} strokeWidth={1.75} />
                                <span>Inventario</span>
                            </button>

                            <span className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 tabular-nums">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${missingCount === 0 ? 'bg-emerald-600' : 'bg-amber-500'}`} />
                                <span>{assignedCount} / {rows.length} con código</span>
                            </span>
                        </div>

                        <h1 className="text-3xl sm:text-[34px] font-medium tracking-[-0.035em] text-neutral-950 leading-none">
                            Matriz de SKUs
                        </h1>
                    </div>

                    {/* Botones Principales Escultóricos */}
                    <div className="flex items-center gap-2.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => handleBulkGenerate(false)}
                            disabled={isGeneratingBulk || missingCount === 0}
                            className="h-11 px-5 sm:px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 disabled:opacity-40 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] shadow-[0_1px_2px_rgba(0,0,0,0.08)] cursor-pointer flex-1 sm:flex-none whitespace-nowrap"
                        >
                            {isGeneratingBulk ? (
                                <Loader2 size={14} className="animate-spin" />
                            ) : (
                                <Zap size={14} strokeWidth={1.75} />
                            )}
                            <span>
                                {missingCount > 0 ? `Autogenerar (${missingCount})` : 'Todo asignado'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsHelpOpen(!isHelpOpen)}
                            className={`h-11 px-4.5 rounded-full border text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer shrink-0 ${
                                isHelpOpen
                                    ? 'bg-neutral-950 text-white border-neutral-950'
                                    : 'bg-white hover:bg-neutral-50 text-neutral-800 border-neutral-200/90 hover:border-neutral-950'
                            }`}
                            title="¿Cómo funciona?"
                        >
                            <HelpCircle size={15} strokeWidth={1.75} className={isHelpOpen ? 'text-white' : 'text-neutral-500'} />
                            <span>Guía</span>
                        </button>
                    </div>
                </header>

                {/* 2. CINTA DE TELEMETRÍA ABIERTA (SIN CAJAS — LÍNEAS CAPILARES) */}
                <section className="grid grid-cols-3 border-y border-neutral-200/70 divide-x divide-neutral-200/70">
                    <button
                        type="button"
                        onClick={() => setFilterOnlyMissing(false)}
                        className="py-5 pr-4 sm:pr-6 text-left group cursor-pointer"
                    >
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            Referencias
                        </span>
                        <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
                            {rows.length}
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setFilterOnlyMissing(false)}
                        className="py-5 px-4 sm:px-6 text-left group cursor-pointer"
                    >
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            Cobertura
                        </span>
                        <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
                            {coveragePct}%
                            <span className="hidden sm:inline text-xs font-normal text-neutral-400 ml-2">
                                · {assignedCount} listos
                            </span>
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setFilterOnlyMissing(true)}
                        className="py-5 pl-4 sm:pl-6 text-left group cursor-pointer"
                    >
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                            Pendientes
                        </span>
                        <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums flex items-center gap-2 group-hover:translate-x-0.5 transition-transform">
                            {missingCount > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
                            <span>{missingCount}</span>
                            <span className="hidden sm:inline text-xs font-normal text-neutral-400">
                                sin SKU
                            </span>
                        </p>
                    </button>
                </section>

                {/* BANNER DE AYUDA DESPLEGABLE (Lógica intacta) */}
                <SkuHelpBanner isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

                {/* 3. BARRA DE BÚSQUEDA Y FILTROS EN LIENZO ABIERTO */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 sm:max-w-md min-w-0">
                        <Search size={14} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filtrar artículo, SKU o talla..."
                            className="w-full h-10 bg-white border border-neutral-200/80 hover:border-neutral-300 focus:border-neutral-950 rounded-full pl-9 pr-9 text-xs font-normal text-neutral-950 placeholder:text-neutral-400 outline-none transition-colors"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-950 transition-colors cursor-pointer"
                                aria-label="Limpiar búsqueda"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setFilterOnlyMissing(false)}
                            className={`h-8 px-3.5 rounded-full text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                                !filterOnlyMissing
                                    ? 'bg-neutral-950 text-white font-medium'
                                    : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
                            }`}
                        >
                            <span>Todos</span>
                            <span className={`font-mono text-[10px] tabular-nums ${!filterOnlyMissing ? 'text-white/70' : 'text-neutral-400'}`}>
                                {rows.length}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterOnlyMissing(true)}
                            className={`h-8 px-3.5 rounded-full text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                                filterOnlyMissing
                                    ? 'bg-neutral-950 text-white font-medium'
                                    : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
                            }`}
                        >
                            <span>Sin SKU</span>
                            <span className={`font-mono text-[10px] tabular-nums ${filterOnlyMissing ? 'text-white/70' : 'text-neutral-400'}`}>
                                {missingCount}
                            </span>
                        </button>
                    </div>
                </div>

                {/* 4A. VISTA MÓVIL Y TABLET (< 1024px) — LISTA UNIFICADA CON LÍNEAS CAPILARES (CERO BOX-ITIS) */}
                <div className="lg:hidden bg-white rounded-2xl border border-neutral-200/70 overflow-hidden divide-y divide-neutral-100">
                    {filteredRows.length === 0 ? (
                        <div className="py-16 px-6 text-center space-y-2">
                            <Package size={22} strokeWidth={1.5} className="mx-auto text-neutral-300" />
                            <p className="text-sm font-medium text-neutral-600">Sin resultados en esta vista</p>
                        </div>
                    ) : (
                        filteredRows.map((row) => {
                            const status = cellStatuses[row.key] || 'idle'

                            return (
                                <div key={row.key} className="p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-3 min-w-0">
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className="w-10 h-10 rounded-xl bg-neutral-100/80 overflow-hidden shrink-0 relative">
                                                {row.image ? (
                                                    <Image
                                                        src={getOptimizedUrl(row.image)}
                                                        alt=""
                                                        fill
                                                        sizes="40px"
                                                        className="object-cover mix-blend-multiply"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                        <Package size={14} strokeWidth={1.5} />
                                                    </div>
                                                )}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="font-medium text-[13px] text-neutral-950 truncate leading-snug tracking-[-0.01em]">
                                                    {row.name}
                                                </p>
                                                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-neutral-400 min-w-0">
                                                    <span className="truncate">{row.category}</span>
                                                    {row.variantLabel && (
                                                        <>
                                                            <span>·</span>
                                                            <span className="inline-flex items-center gap-1 text-neutral-600 font-mono text-[10px] shrink-0">
                                                                {row.colorHex && row.colorHex !== 'transparent' && row.colorHex !== '#transparent' && (
                                                                    <span
                                                                        className="w-2 h-2 rounded-full border border-neutral-300 shrink-0"
                                                                        style={getVariantSwatchStyle(row.colorHex)}
                                                                    />
                                                                )}
                                                                <span>{row.variantLabel}</span>
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <span className="text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
                                            {row.stock} und
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <div className="relative flex-1 min-w-0">
                                            <input
                                                type="text"
                                                value={row.sku}
                                                onChange={(e) => handleSkuChange(row.key, e.target.value)}
                                                onBlur={() => saveSkuToDatabase(row)}
                                                placeholder="Escribir código SKU..."
                                                className={`w-full h-9 border rounded-xl px-3 text-xs font-mono font-medium tabular-nums uppercase tracking-wider outline-none transition-colors ${
                                                    status === 'error'
                                                        ? 'border-rose-300 bg-rose-50/40 text-rose-700'
                                                        : row.sku
                                                            ? 'border-neutral-200/80 bg-white focus:border-neutral-950 text-neutral-950'
                                                            : 'border-neutral-200/60 bg-[#FAFAFB] focus:bg-white focus:border-neutral-950 text-neutral-950 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-neutral-400'
                                                }`}
                                            />
                                        </div>

                                        {!row.sku && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const cleanAttr = (row.variantLabel || '').replace(/^Talla:\s*/i, '')
                                                    const auto = generateSmartSKU(row.category, `${row.name} ${cleanAttr}`)
                                                    handleSkuChange(row.key, auto)
                                                    saveSkuToDatabase({ ...row, sku: auto })
                                                }}
                                                className="h-9 px-3.5 rounded-full bg-neutral-100 hover:bg-neutral-950 hover:text-white text-neutral-700 text-[11px] font-medium active:scale-95 transition-all shrink-0 cursor-pointer"
                                            >
                                                Auto
                                            </button>
                                        )}

                                        {status === 'saving' && <Loader2 size={14} className="animate-spin text-neutral-400 shrink-0" />}
                                        {status === 'saved' && <Check size={14} className="text-neutral-950 shrink-0" strokeWidth={2.2} />}
                                        {status === 'error' && <AlertCircle size={14} className="text-rose-600 shrink-0" />}
                                    </div>
                                </div>
                            )
                        })
                    )}
                </div>

                {/* 4B. VISTA DESKTOP (>= 1024px) — SPREADSHEET EDITORIAL SILENCIOSO */}
                <div className="hidden lg:block bg-white border border-neutral-200/70 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-neutral-200/60 bg-neutral-50/40 text-[10px] font-mono font-medium text-neutral-400 uppercase tracking-widest">
                                    <th className="py-3.5 pl-6 pr-3 w-12">#</th>
                                    <th className="py-3.5 px-4">Artículo</th>
                                    <th className="py-3.5 px-4">Variante</th>
                                    <th className="py-3.5 px-4 text-right">Stock</th>
                                    <th className="py-3.5 px-4 min-w-[280px]">Código SKU</th>
                                    <th className="py-3.5 pl-4 pr-6 w-28 text-right">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100 text-xs">
                                {filteredRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-20 text-center text-neutral-500 font-medium text-sm">
                                            Sin resultados en esta vista
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRows.map((row, index) => {
                                        const status = cellStatuses[row.key] || 'idle'

                                        return (
                                            <tr key={row.key} className="hover:bg-neutral-50/50 transition-colors group">
                                                <td className="py-3.5 pl-6 pr-3 font-mono text-[11px] text-neutral-400 tabular-nums">
                                                    {String(index + 1).padStart(2, '0')}
                                                </td>

                                                <td className="py-3.5 px-4">
                                                    <div className="flex items-center gap-3.5 min-w-0">
                                                        <div className="w-10 h-10 rounded-xl bg-neutral-100/80 overflow-hidden shrink-0 relative">
                                                            {row.image ? (
                                                                <Image
                                                                    src={getOptimizedUrl(row.image)}
                                                                    alt=""
                                                                    fill
                                                                    sizes="40px"
                                                                    className="object-cover mix-blend-multiply"
                                                                />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                                    <Package size={14} strokeWidth={1.5} />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-[13px] text-neutral-950 truncate leading-snug tracking-[-0.01em]">
                                                                {row.name}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                                                                {row.category}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="py-3.5 px-4">
                                                    {row.variantLabel ? (
                                                        <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
                                                            {row.colorHex && row.colorHex !== 'transparent' && row.colorHex !== '#transparent' && (
                                                                <span
                                                                    className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                                                                    style={getVariantSwatchStyle(row.colorHex)}
                                                                />
                                                            )}
                                                            <span className="font-mono text-[11px] bg-neutral-100/80 text-neutral-700 px-2 py-0.5 rounded-md leading-none">
                                                                {row.variantLabel}
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-neutral-400">
                                                            Único
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="py-3.5 px-4 text-right font-mono text-xs text-neutral-500 tabular-nums">
                                                    {row.stock}
                                                </td>

                                                <td className="py-2.5 px-4">
                                                    <div className="relative flex items-center">
                                                        <input
                                                            ref={el => { inputRefs.current[index] = el }}
                                                            type="text"
                                                            value={row.sku}
                                                            onChange={(e) => handleSkuChange(row.key, e.target.value)}
                                                            onBlur={() => saveSkuToDatabase(row)}
                                                            onKeyDown={(e) => handleKeyDown(e, index, row)}
                                                            placeholder="Sin código"
                                                            className={`w-full h-9 border rounded-xl px-3 pr-14 text-xs font-mono font-medium tabular-nums uppercase tracking-wider outline-none transition-all ${
                                                                status === 'error'
                                                                    ? 'border-rose-300 bg-rose-50/40 text-rose-700'
                                                                    : row.sku
                                                                        ? 'border-transparent bg-transparent hover:bg-neutral-100/70 hover:border-neutral-200/70 focus:bg-white focus:border-neutral-950 text-neutral-950'
                                                                        : 'border-neutral-200/70 bg-[#FAFAFB] hover:border-neutral-300 focus:bg-white focus:border-neutral-950 text-neutral-950 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-neutral-400'
                                                            }`}
                                                        />

                                                        {!row.sku && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const cleanAttr = (row.variantLabel || '').replace(/^Talla:\s*/i, '')
                                                                    const auto = generateSmartSKU(row.category, `${row.name} ${cleanAttr}`)
                                                                    handleSkuChange(row.key, auto)
                                                                    saveSkuToDatabase({ ...row, sku: auto })
                                                                }}
                                                                className="absolute right-1.5 h-6 px-2.5 rounded-full text-[10px] font-medium text-neutral-500 hover:text-white bg-neutral-100 hover:bg-neutral-950 transition-colors cursor-pointer"
                                                                title="Autogenerar código inteligente"
                                                            >
                                                                Auto
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="py-3.5 pl-4 pr-6 text-right">
                                                    {status === 'saving' && (
                                                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-400">
                                                            <Loader2 size={11} className="animate-spin" />
                                                            <span>Guardando</span>
                                                        </span>
                                                    )}
                                                    {status === 'saved' && (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-950">
                                                            <Check size={12} strokeWidth={2.2} />
                                                            <span>Guardado</span>
                                                        </span>
                                                    )}
                                                    {status === 'error' && (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-rose-600">
                                                            <AlertCircle size={12} />
                                                            <span>Error</span>
                                                        </span>
                                                    )}
                                                    {status === 'idle' && (
                                                        <span className="inline-flex items-center justify-end gap-1.5 text-[11px] text-neutral-400">
                                                            <span className={`w-1.5 h-1.5 rounded-full ${row.sku ? 'bg-emerald-600' : 'bg-neutral-300'}`} />
                                                            <span>{row.sku ? 'Listo' : 'Pendiente'}</span>
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* ATAJOS DE TECLADO (DESKTOP — LÍNEA EDITORIAL SUTIL) */}
                <div className="hidden lg:flex items-center justify-between gap-3 text-[11px] text-neutral-400 px-1 pt-1">
                    <div className="flex items-center gap-5">
                        <span className="flex items-center gap-1.5">
                            <kbd className="bg-white border border-neutral-200/80 text-neutral-700 px-1.5 py-0.5 rounded-md font-mono text-[10px]">↵ Enter</kbd>
                            <span>Guardar y bajar</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                            <kbd className="bg-white border border-neutral-200/80 text-neutral-700 px-1.5 py-0.5 rounded-md font-mono text-[10px]">↑ / ↓</kbd>
                            <span>Navegar celdas</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                            <kbd className="bg-white border border-neutral-200/80 text-neutral-700 px-1.5 py-0.5 rounded-md font-mono text-[10px]">Tab</kbd>
                            <span>Siguiente</span>
                        </span>
                    </div>

                    <p className="text-[10px] font-mono text-neutral-400">
                        Guardado automático al salir de cada celda
                    </p>
                </div>

            </div>
        </div>
    )
}
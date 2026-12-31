'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
    ArrowLeft, Search, CheckCircle2, Clock, Truck, XCircle, Package,
    DollarSign, MapPin, Loader2, Copy, Check, ArrowUpRight, FileText,
    Gift, Printer, PrinterCheck, Store, Zap, PenSquare, ScanLine,
    RefreshCcw, AlertTriangle, X, SlidersHorizontal, ShieldCheck,
    Star, Sparkles
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { getSupabase } from '@/lib/supabase-client'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'framer-motion'
import Image from 'next/image'
import { getOptimizedUrl } from '@/utils/cdn'
import IssueVirtualChangeModal from '@/components/admin/IssueVirtualChangeModal'
import FiscalOrderPanel from '@/components/admin/FiscalOrderPanel'
import WhatsAppIcon from '@/components/icons/WhatsAppIcon'
import { formatUSD, formatVES } from '@/utils/currency'
import {
    getOrderReviewStatusAction,
    getOrCreateOrderReviewInvitationAction,
    OrderInvitationSummary
} from '@/app/actions/review-actions'
import { buildWhatsAppReviewMessage, formatIncentiveLabel } from '@/lib/reviews/constants'
//import ZoomTicketScannerModal from '@/components/admin/ZoomTicketScannerModal'

// 🛡️ FEATURE FLAG: Mantiene la suite avanzada de ZOOM oculta hasta concluir pruebas y subirla a producción
const ENABLE_ZOOM_LOGISTICS_SUITE = false

interface SelectedModifier {
    optionId?: string
    name: string
    priceAdjustment?: number
}

interface OrderItem {
    id: string
    product_name: string
    variant_info: string | null
    quantity: number
    sku?: string | null
    modifiers_selected?: SelectedModifier[] | null
    customer_notes?: string | null
    products?: {
        image_url?: string | null
        sku?: string | null
    } | null
    product_variants?: {
        variant_image?: string | null
        sku?: string | null
    } | null
}

interface Order {
    id: string
    order_number: number
    created_at: string
    paid_at?: string | null
    converted_at?: string | null
    status: 'quote' | 'pending' | 'paid' | 'shipped' | 'completed' | 'cancelled' | string
    customer_name: string
    customer_phone: string | null
    customer_dni?: string | null
    customer_address?: string | null
    total_usd: number
    total_bs: number | null
    exchange_rate: number | null
    payment_method: string
    shipping_method: string
    shipping_details?: any
    delivery_info: string | null
    tracking_number?: string | null
    receipt_url?: string | null
    split_payments?: any[] | null
    shipping_cost?: number
    discount_amount?: number
    order_items: OrderItem[]
    is_quote?: boolean
    source?: string
    currency_type?: string
    subtotal_usd?: number
    tax_amount_usd?: number
    iva_retention_pct?: number
    iva_retention_usd?: number
    liquid_amount_usd?: number
    customer_id?: string | null
    vuelto_processed?: boolean
    fulfillment_type?: string | null
    table_number?: string | null
    tip_amount_usd?: number
    customer_email?: string | null
    fiscal_status?: string | null
    igtf_amount_usd?: number
}

// ============================================================================
// HELPERS PUROS DE ZONA HORARIA, LOGÍSTICA Y CONCILIACIÓN
// ============================================================================

// Calcula 00:00:00 del día actual en hora de Venezuela (UTC-4) para evitar reinicios a las 8:00 PM
const getCaracasTodayStartISO = () => {
    const VET_OFFSET_MS = 4 * 60 * 60 * 1000
    const vetNow = new Date(Date.now() - VET_OFFSET_MS)
    const yyyy = vetNow.getUTCFullYear()
    const mm = String(vetNow.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(vetNow.getUTCDate()).padStart(2, '0')
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00-04:00`).toISOString()
}

// Resuelve la modalidad real de entrega (blindado contra órdenes POS antiguas sin fulfillment_type)
const resolveOrderFulfillment = (
    order: Partial<Order> | null
): 'dine_in' | 'pickup' | 'delivery' | 'shipping' => {
    if (!order) return 'pickup'
    const sm = (order.shipping_method || '').toLowerCase()
    const ft = (order.fulfillment_type || '').toLowerCase()

    if (ft === 'dine_in' || sm === 'dine_in') return 'dine_in'
    if (sm === 'pickup') return 'pickup'
    if (sm === 'local_delivery' || sm === 'delivery') return 'delivery'
    if (sm === 'courier' || sm === 'mrw' || sm === 'zoom' || sm === 'tealca') return 'shipping'
    if (ft === 'pickup' || ft === 'delivery' || ft === 'shipping') return ft as any
    return 'pickup'
}

// Detecta la agencia nacional real (ZOOM, MRW o Tealca)
const resolveCourierBrand = (order: Partial<Order> | null): 'Zoom' | 'MRW' | 'Tealca' | null => {
    if (!order) return null
    const rawCourier = order.shipping_details?.courier || order.shipping_details?.agency || ''
    const text = `${rawCourier} ${order.delivery_info || ''}`.toLowerCase()
    if (text.includes('zoom')) return 'Zoom'
    if (text.includes('mrw')) return 'MRW'
    if (text.includes('tealca')) return 'Tealca'
    return null
}

// Determina si la orden YA trae un método de pago real seleccionado por el cliente (1-clic sin modal)
const hasConfirmedPaymentMethod = (order: Partial<Order> | null): boolean => {
    if (!order) return false
    if (order.status === 'quote') return false
    if (Array.isArray(order.split_payments) && order.split_payments.length > 0) return true
    const pm = (order.payment_method || '').trim()
    // Si está vacío o trae múltiples métodos separados por coma (formato proforma sin elegir), requiere conciliación
    return Boolean(pm && !pm.includes(','))
}

const getBsAmount = (order: Partial<Order>) => {
    if (order.total_bs && Number(order.total_bs) > 0) return Number(order.total_bs)
    return Number(order.total_usd || 0) * Number(order.exchange_rate || 0)
}

const isEditableQuote = (order: Partial<Order> | null) => {
    if (!order) return false
    const isQuoteOrder = Boolean(order.is_quote || order.status === 'quote')
    const isEditableStatus = order.status === 'quote' || order.status === 'pending'
    return isQuoteOrder && isEditableStatus
}

const StatusBadge = ({ status }: { status: string }) => {
    const config: Record<string, { dot: string; text: string; label: string }> = {
        quote: { dot: 'bg-neutral-400', text: 'text-neutral-600', label: 'Cotización' },
        pending: { dot: 'bg-amber-500', text: 'text-amber-700 font-medium', label: 'Pendiente' },
        paid: { dot: 'bg-emerald-600', text: 'text-neutral-800 font-medium', label: 'Pagado' },
        shipped: { dot: 'bg-neutral-950', text: 'text-neutral-800 font-medium', label: 'Enviado' },
        completed: { dot: 'bg-neutral-300', text: 'text-neutral-500', label: 'Entregado' },
        cancelled: { dot: 'bg-rose-500', text: 'text-rose-600 font-medium', label: 'Cancelado' }
    }

    const current = config[status] || config.pending

    return (
        <span className={`inline-flex items-center gap-1.5 text-[11px] leading-none shrink-0 whitespace-nowrap ${current.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${current.dot}`} />
            <span>{current.label}</span>
        </span>
    )
}

export default function OrdersPage() {
    const supabase = getSupabase()
    const searchParams = useSearchParams()

    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [orders, setOrders] = useState<Order[]>([])
    const [page, setPage] = useState(0)
    const [hasMore, setHasMore] = useState(true)
    const ITEMS_PER_PAGE = 20

    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [filterStatus, setFilterStatus] = useState('all')

    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
    const selectedOrderIdRef = useRef<string | null>(null)
    useEffect(() => {
        selectedOrderIdRef.current = selectedOrder?.id || null
    }, [selectedOrder?.id])

    const [isDrawerOpen, setIsDrawerOpen] = useState(false)
    const [updatingId, setUpdatingId] = useState<string | null>(null)

    const [trackingInput, setTrackingInput] = useState('')
    const [isEditingTracking, setIsEditingTracking] = useState(false)
    const [copiedQuote, setCopiedQuote] = useState<string | null>(null)

    // Modal de Conciliación (Solo para Cotizaciones o ajustes B2B de Retención IVA)
    const [reconcileModal, setReconcileModal] = useState<{
        isOpen: boolean
        orderId: string
        method: string
        customMethod: string
        reference: string
        targetStatus: string
        retentionPct: number
        fulfillmentType: 'pickup' | 'delivery' | 'shipping'
        courier: string
        deliveryDetail: string
        showDeliverySection: boolean
        isManualB2BEdit: boolean
    }>({
        isOpen: false,
        orderId: '',
        method: 'Pago Móvil',
        customMethod: '',
        reference: '',
        targetStatus: 'paid',
        retentionPct: 0,
        fulfillmentType: 'pickup',
        courier: '',
        deliveryDetail: '',
        showDeliverySection: false,
        isManualB2BEdit: false
    })

    // Modal Nativo de Confirmación Segura para Cancelar Pedido
    const [cancelModal, setCancelModal] = useState<{ isOpen: boolean; order: Order | null }>({
        isOpen: false,
        order: null
    })

    const [creditModalOpen, setCreditModalOpen] = useState(false)
    /*
   const [zoomScannerModal, setZoomScannerModal] = useState<{ isOpen: boolean; targetOrder: Order | null }>({
       isOpen: false,
       targetOrder: null
   })
   const [syncingZoomTrackingId, setSyncingZoomTrackingId] = useState<string | null>(null)

   const handleSyncSingleZoomTracking = async (orderId: string) => {
       setSyncingZoomTrackingId(orderId)
       try {
           const res: Response = await fetch(`/api/cron/zoom-tracking?order_id=${orderId}`, { method: 'POST' })
           const data: { results?: Array<{ currentStatus: string }> } = await res.json()
           const { data: refreshed } = await supabase.from('orders').select('*, order_items(*, products(image_url, sku), product_variants(variant_image, sku))').eq('id', orderId).single()
           if (refreshed) {
               setOrders(prev => prev.map(o => (o.id === orderId ? (refreshed as Order) : o)))
               setSelectedOrder(refreshed as Order)
           }
           const statusText = data.results?.[0]?.currentStatus || 'Sincronizado con Wscanguroazul'
           toast.info(`ZOOM: ${statusText}`)
       } catch {
           toast.warning('No se pudo consultar el estatus en ZOOM en este momento.')
       } finally {
           setSyncingZoomTrackingId(null)
       }
   }
*/
    const [kpiStats, setKpiStats] = useState({ total: 0, pending: 0, salesTodayUSD: 0, salesTodayBs: 0 })

    const [storeId, setStoreId] = useState<string | null>(null)
    const [storeSlug, setStoreSlug] = useState<string | null>(null)
    const [storeName, setStoreName] = useState<string>('Mi Tienda')
    const [storeType, setStoreType] = useState<string>('retail')
    const [digitalInvoicingActive, setDigitalInvoicingActive] = useState<boolean>(false)

    useEffect(() => {
        const initStore = async () => {
            const {
                data: { user }
            } = await supabase.auth.getUser()
            if (user) {
                const { data: store } = await supabase
                    .from('stores')
                    .select('id, name, slug, store_type, digital_invoicing_active')
                    .eq('user_id', user.id)
                    .single()
                if (store) {
                    setStoreId(store.id)
                    setStoreSlug(store.slug)
                    setStoreName(store.name || store.slug || 'Mi Tienda')
                    setStoreType(store.store_type || 'retail')
                    setDigitalInvoicingActive(Boolean(store.digital_invoicing_active))
                }
            }
        }
        initStore()
    }, [supabase])

    // Debounce de 300ms para búsqueda Server-Side sin saturar Postgres
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search)
        }, 300)
        return () => clearTimeout(timer)
    }, [search])

    const getQuoteLink = (orderId: string) => {
        if (!storeSlug) return ''
        const host = window.location.host.replace('www.', '')
        return `${window.location.protocol}//${storeSlug}.${host}/quote/${orderId}`
    }

    const handleCopyQuote = (e: React.MouseEvent, orderId: string) => {
        e.stopPropagation()
        const link = getQuoteLink(orderId)
        navigator.clipboard.writeText(link)
        setCopiedQuote(orderId)
        setTimeout(() => setCopiedQuote(null), 2000)
        toast.success('Enlace copiado al portapapeles')
    }

    // 🌟 ESTADO Y ACCIONES DEL MOTOR DE RESEÑAS POST-VENTA
    const [orderReviewStatus, setOrderReviewStatus] = useState<OrderInvitationSummary | null>(null)
    const [loadingReviewStatus, setLoadingReviewStatus] = useState(false)
    const [generatingReviewLink, setGeneratingReviewLink] = useState(false)
    const [copiedReviewLink, setCopiedReviewLink] = useState(false)

    const buildReviewUrl = useCallback(
        (shortCode: string, slugOverride?: string) => {
            const targetSlug = slugOverride || storeSlug
            if (!targetSlug) return ''
            const host = window.location.host.replace('www.', '')
            return `${window.location.protocol}//${targetSlug}.${host}/review/${shortCode}`
        },
        [storeSlug]
    )

    useEffect(() => {
        if (
            !isDrawerOpen ||
            !selectedOrder ||
            !['paid', 'shipped', 'completed'].includes(selectedOrder.status)
        ) {
            setOrderReviewStatus(null)
            return
        }

        let cancelled = false
        setLoadingReviewStatus(true)
        getOrderReviewStatusAction(selectedOrder.id)
            .then(res => {
                if (!cancelled && res.success && res.data) {
                    setOrderReviewStatus(res.data)
                }
            })
            .finally(() => {
                if (!cancelled) setLoadingReviewStatus(false)
            })

        return () => {
            cancelled = true
        }
    }, [isDrawerOpen, selectedOrder?.id, selectedOrder?.status])

    const handleRequestReviewWhatsApp = async (order: Order) => {
        if (!order.customer_phone) {
            toast.info('Este pedido no tiene teléfono registrado. Usa "Copiar Link".')
            return
        }

        // Abrimos pestaña síncronamente antes del await para evitar bloqueo de popups en iOS Safari
        const waWindow = window.open('', '_blank')
        setGeneratingReviewLink(true)

        try {
            const res = await getOrCreateOrderReviewInvitationAction(order.id)
            if (!res.success || !res.data) {
                waWindow?.close()
                toast.error(res.error || 'No se pudo generar el enlace de reseña.')
                return
            }

            const reviewUrl = buildReviewUrl(res.data.shortCode, res.data.storeSlug)
            const message = buildWhatsAppReviewMessage({
                customerName: res.data.customerName,
                storeName: res.data.storeName,
                storeType: res.data.storeType,
                orderNumber: res.data.orderNumber,
                reviewUrl,
                incentive: res.data.incentive
            })

            const cleanPhone = order.customer_phone.replace(/\D/g, '')
            const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`

            setOrderReviewStatus(prev => ({
                exists: true,
                shortCode: res.data!.shortCode,
                sentAt: res.data!.sentAt,
                openedAt: prev?.openedAt || null,
                completedAt: res.data!.alreadyCompleted ? prev?.completedAt || new Date().toISOString() : null,
                reviewsCount: prev?.reviewsCount || 0,
                issuedCouponCode: prev?.issuedCouponCode || null,
                incentive: res.data!.incentive,
                storeName: res.data!.storeName,
                storeSlug: res.data!.storeSlug,
                storeType: res.data!.storeType
            }))

            if (waWindow && !waWindow.closed) {
                waWindow.location.href = waUrl
            } else {
                window.location.href = waUrl
            }
        } catch {
            waWindow?.close()
            toast.error('Error al preparar la solicitud por WhatsApp.')
        } finally {
            setGeneratingReviewLink(false)
        }
    }

    const handleCopyReviewLink = async (order: Order) => {
        setGeneratingReviewLink(true)
        try {
            const res = await getOrCreateOrderReviewInvitationAction(order.id)
            if (!res.success || !res.data) {
                toast.error(res.error || 'No se pudo generar el enlace.')
                return
            }
            const reviewUrl = buildReviewUrl(res.data.shortCode, res.data.storeSlug)
            await navigator.clipboard.writeText(reviewUrl)
            setCopiedReviewLink(true)
            setTimeout(() => setCopiedReviewLink(false), 2200)
            toast.success('Enlace mágico de reseña copiado')

            setOrderReviewStatus(prev => ({
                exists: true,
                shortCode: res.data!.shortCode,
                sentAt: res.data!.sentAt,
                openedAt: prev?.openedAt || null,
                completedAt: res.data!.alreadyCompleted ? prev?.completedAt || new Date().toISOString() : null,
                reviewsCount: prev?.reviewsCount || 0,
                issuedCouponCode: prev?.issuedCouponCode || null,
                incentive: res.data!.incentive,
                storeName: res.data!.storeName,
                storeSlug: res.data!.storeSlug,
                storeType: res.data!.storeType
            }))
        } catch {
            toast.error('No se pudo copiar el enlace.')
        } finally {
            setGeneratingReviewLink(false)
        }
    }

    // 📊 KPIs EN HORA VENEZUELA (America/Caracas) + CONTEOS O(1) SIN DESCARGAR FILAS HISTÓRICAS
    const fetchKPIs = useCallback(async () => {
        if (!storeId) return

        const todayStartISO = getCaracasTodayStartISO()

        const [totalCountRes, pendingCountRes, todayOrdersRes] = await Promise.all([
            supabase
                .from('orders')
                .select('id', { count: 'exact', head: true })
                .eq('store_id', storeId),
            supabase
                .from('orders')
                .select('id', { count: 'exact', head: true })
                .eq('store_id', storeId)
                .eq('status', 'pending'),
            supabase
                .from('orders')
                .select('total_usd, liquid_amount_usd, total_bs, exchange_rate')
                .eq('store_id', storeId)
                .gte('created_at', todayStartISO)
                .in('status', ['paid', 'shipped', 'completed'])
        ])

        const todayRows = todayOrdersRes.data || []

        setKpiStats({
            total: totalCountRes.count || 0,
            pending: pendingCountRes.count || 0,
            salesTodayUSD: todayRows.reduce(
                (acc: number, o: any) =>
                    acc + (Number(o.liquid_amount_usd) > 0 ? Number(o.liquid_amount_usd) : Number(o.total_usd || 0)),
                0
            ),
            salesTodayBs: todayRows.reduce((acc: number, o: any) => acc + getBsAmount(o), 0)
        })
    }, [supabase, storeId])

    // 🔍 CONSULTA SERVER-SIDE CON FILTRO DE ESTADO Y BÚSQUEDA MULTI-CAMPO
    const fetchOrders = useCallback(
        async (pageNumber = 0, isRefresh = false) => {
            if (!storeId) return
            if (isRefresh) {
                setLoading(true)
                setPage(0)
            } else {
                setLoadingMore(true)
            }

            const from = pageNumber * ITEMS_PER_PAGE
            const to = from + ITEMS_PER_PAGE - 1

            try {
                let query = supabase
                    .from('orders')
                    .select('*, order_items(*, products(image_url, sku), product_variants(variant_image, sku))', { count: 'exact' })
                    .eq('store_id', storeId)

                if (filterStatus !== 'all') {
                    query = query.eq('status', filterStatus)
                }

                const cleanQuery = debouncedSearch.trim()
                if (cleanQuery) {
                    const safeText = cleanQuery.replace(/[,()]/g, ' ').trim()
                    const numericOnly = safeText.replace(/^#/, '')

                    if (/^\d+$/.test(numericOnly)) {
                        query = query.or(
                            `order_number.eq.${numericOnly},customer_phone.ilike.%${numericOnly}%,tracking_number.ilike.%${numericOnly}%`
                        )
                    } else if (safeText) {
                        query = query.or(
                            `customer_name.ilike.%${safeText}%,customer_phone.ilike.%${safeText}%,tracking_number.ilike.%${safeText}%`
                        )
                    }
                }

                const { data, error, count } = await query
                    .order('created_at', { ascending: false })
                    .range(from, to)

                if (error) throw error
                const formattedData = (data as Order[]) || []

                if (isRefresh) setOrders(formattedData)
                else setOrders(prev => [...prev, ...formattedData])

                setHasMore(count ? from + formattedData.length < count : false)
            } catch (error) {
                console.error(error)
            } finally {
                setLoading(false)
                setLoadingMore(false)
            }
        },
        [supabase, storeId, filterStatus, debouncedSearch]
    )

    // Carga inicial + Recarga automática al cambiar filtro o término buscado
    useEffect(() => {
        if (!storeId) return
        fetchOrders(0, true)
    }, [fetchOrders, storeId])

    // KPIs y Deeplinking Seguro (acotado estrictamente por store_id)
    useEffect(() => {
        if (!storeId) return
        fetchKPIs()

        const targetOrderId = searchParams.get('drawer')
        if (targetOrderId) {
            supabase
                .from('orders')
                .select('*, order_items(*, products(image_url, sku), product_variants(variant_image, sku))')
                .eq('id', targetOrderId)
                .eq('store_id', storeId)
                .maybeSingle()
                .then(({ data }: { data: Order | null }) => {
                    if (data) {
                        setSelectedOrder(data)
                        setTrackingInput(data.tracking_number || '')
                        setIsEditingTracking(!data.tracking_number)
                        setIsDrawerOpen(true)
                        window.history.replaceState(null, '', '/admin/orders')
                    }
                })
        }
    }, [fetchKPIs, storeId, searchParams, supabase])

    // 🛡️ WEBSOCKET REALTIME ESTABLE (Desacoplado de selectedOrder mediante Ref: 0 reconexiones al abrir pedidos)
    useEffect(() => {
        if (!storeId) return
        const channel = supabase
            .channel(`realtime-orders-${storeId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'orders', filter: `store_id=eq.${storeId}` },
                async (payload: any) => {
                    const { data: newOrder } = await supabase
                        .from('orders')
                        .select('*, order_items(*, products(image_url, sku), product_variants(variant_image, sku))')
                        .eq('id', payload.new.id)
                        .single()
                    if (newOrder) {
                        toast.info(`¡Nuevo pedido #${newOrder.order_number} de ${newOrder.customer_name}!`)
                        setOrders(prev => [newOrder as Order, ...prev])
                        fetchKPIs()
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'orders', filter: `store_id=eq.${storeId}` },
                (payload: any) => {
                    setOrders(prev => prev.map(o => (o.id === payload.new.id ? { ...o, ...payload.new } : o)))
                    if (selectedOrderIdRef.current === payload.new.id) {
                        setSelectedOrder(prev => (prev ? { ...prev, ...payload.new } : null))
                    }
                    fetchKPIs()
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [supabase, fetchKPIs, storeId])

    // Abre manualmente el modal solo cuando se desea conciliar una cotización o ajustar retención IVA B2B
    const openConciliationModal = useCallback((order: Order, targetStatus: string, isManualB2BEdit = false) => {
        const rawPm = (order.payment_method || '').trim()
        const allowedList = rawPm
            .split(',')
            .map(m => m.trim())
            .filter(Boolean)

        const knownMethods = ['Pago Móvil', 'Transferencia', 'Zelle', 'Efectivo', 'Binance', 'Zinli', 'WallyTech', 'PayPal']
        const initialMethod =
            allowedList.length === 1 && knownMethods.includes(allowedList[0])
                ? allowedList[0]
                : allowedList.length > 1 && knownMethods.includes(allowedList[0])
                    ? allowedList[0]
                    : rawPm && !rawPm.includes(',') && !knownMethods.includes(rawPm)
                        ? 'Otro'
                        : 'Pago Móvil'

        const resolvedFulfillment = resolveOrderFulfillment(order)
        const modalFulfillment: 'pickup' | 'delivery' | 'shipping' =
            resolvedFulfillment === 'dine_in' ? 'pickup' : resolvedFulfillment

        const rawInfo = (order.delivery_info || '').split(' | Ref:')[0].trim()
        const isPlaceholderInfo =
            !rawInfo ||
            rawInfo.includes('Venta en Mostrador') ||
            rawInfo.includes('Por definir') ||
            rawInfo.includes('Retiro Personal')

        setReconcileModal({
            isOpen: true,
            orderId: order.id,
            method: initialMethod,
            customMethod: initialMethod === 'Otro' ? rawPm : '',
            reference: '',
            targetStatus,
            retentionPct: Number(order.iva_retention_pct || 0),
            fulfillmentType: modalFulfillment,
            courier: resolveCourierBrand(order) || '',
            deliveryDetail: isPlaceholderInfo ? '' : rawInfo.replace(/^Envío a:\s*/i, ''),
            showDeliverySection: !isManualB2BEdit && (order.status === 'quote' || Boolean(order.is_quote)),
            isManualB2BEdit
        })
    }, [])

    // 🚀 MOTOR DE TRANSICIÓN INTELIGENTE (1-Clic para Pedidos Web / Modal exclusivo para Cotizaciones)
    const handleStatusClick = (orderId: string, targetStatus: string) => {
        const targetOrder =
            selectedOrder?.id === orderId ? selectedOrder : orders.find(o => o.id === orderId) || null

        if (!targetOrder) return

        // 1. Candado de Cancelación Segura (Pide confirmación porque devuelve el stock en SQL)
        if (targetStatus === 'cancelled' && targetOrder.status !== 'cancelled') {
            setCancelModal({ isOpen: true, order: targetOrder })
            return
        }

        // 2. Si es una Cotización ('quote') o una orden huérfana sin método de pago real:
        // abrimos el Modal de Conciliación (Método de pago + Entrega)
        const requiresQuoteConciliation =
            (targetOrder.status === 'quote' || !hasConfirmedPaymentMethod(targetOrder)) &&
            ['paid', 'shipped', 'completed'].includes(targetStatus)

        if (requiresQuoteConciliation) {
            openConciliationModal(targetOrder, targetStatus, false)
            return
        }

        // 3. Si es un Pedido Web / POS / QuickLink en 'pending' que YA tiene su método de pago elegido:
        // Transición directa en 1 CLIC preservando intacto su payment_method y split_payments
        updateStatus(orderId, targetStatus)
    }

    const updateStatus = async (orderId: string, newStatus: string, overrideTracking?: string) => {
        setUpdatingId(orderId)
        const previousOrders = [...orders]
        const targetOrder =
            selectedOrder?.id === orderId ? selectedOrder : orders.find(o => o.id === orderId) || null

        try {
            const nowISO = new Date().toISOString()
            const payload: any = { status: newStatus }

            if (newStatus === 'shipped' || overrideTracking !== undefined) {
                const finalGuide = (overrideTracking ?? trackingInput).trim()
                payload.tracking_number = finalGuide || targetOrder?.tracking_number || null
            }

            if (['paid', 'shipped', 'completed'].includes(newStatus) && !targetOrder?.paid_at) {
                payload.paid_at = nowISO
            }

            if (targetOrder?.status === 'quote' && newStatus !== 'quote' && newStatus !== 'cancelled') {
                payload.converted_at = nowISO
            }

            setOrders(prev => prev.map(o => (o.id === orderId ? { ...o, ...payload } : o)))
            if (selectedOrder?.id === orderId) {
                setSelectedOrder(prev => (prev ? { ...prev, ...payload } : null))
            }

            const { error } = await supabase.from('orders').update(payload).eq('id', orderId)
            if (error) throw error

            const statusSuccessMsg =
                newStatus === 'paid'
                    ? 'Pago confirmado en caja'
                    : newStatus === 'shipped'
                        ? 'Pedido marcado como enviado'
                        : newStatus === 'completed'
                            ? 'Pedido entregado y completado'
                            : newStatus === 'cancelled'
                                ? 'Pedido cancelado e inventario restaurado'
                                : 'Estado actualizado'

            toast.success(statusSuccessMsg)
            if (newStatus === 'shipped' || overrideTracking !== undefined) setIsEditingTracking(false)
            fetchKPIs()
        } catch (error) {
            setOrders(previousOrders)
            toast.error('No se pudo actualizar el estado del pedido.')
        } finally {
            setUpdatingId(null)
        }
    }

    const processReconciliation = async () => {
        const finalMethod =
            reconcileModal.method === 'Otro'
                ? reconcileModal.customMethod.trim() || 'Otro'
                : reconcileModal.method

        setUpdatingId(reconcileModal.orderId)
        try {
            const { data: rates } = await supabase.from('app_config').select('usd_rate, eur_rate').single()
            const targetOrder =
                selectedOrder?.id === reconcileModal.orderId
                    ? selectedOrder
                    : orders.find(o => o.id === reconcileModal.orderId)

            const activeRate = targetOrder?.currency_type === 'eur' ? rates?.eur_rate : rates?.usd_rate
            const totalBs = Number(targetOrder?.total_usd || 0) * (activeRate || 0)

            const taxAmount = Number(targetOrder?.tax_amount_usd || 0)
            const retentionAmountUsd = taxAmount * (reconcileModal.retentionPct / 100)
            const liquidAmountUsd = Number(targetOrder?.total_usd || 0) - retentionAmountUsd
            const nowISO = new Date().toISOString()

            const payload: any = {
                status: reconcileModal.targetStatus,
                iva_retention_pct: reconcileModal.retentionPct,
                iva_retention_usd: Number(retentionAmountUsd.toFixed(2)),
                liquid_amount_usd: Number(liquidAmountUsd.toFixed(2))
            }

            // Si es conciliación normal (cotización o sin pago), guardamos método elegido, paid_at y converted_at
            if (!reconcileModal.isManualB2BEdit) {
                payload.payment_method = finalMethod
                if (!targetOrder?.paid_at) payload.paid_at = nowISO
                if (targetOrder?.status === 'quote') payload.converted_at = nowISO
            }

            // Guardamos la modalidad de entrega configurada para la cotización
            if (reconcileModal.showDeliverySection) {
                const strictFulfillment = reconcileModal.fulfillmentType
                const strictShippingMethod =
                    strictFulfillment === 'shipping'
                        ? 'courier'
                        : strictFulfillment === 'delivery'
                            ? 'local_delivery'
                            : 'pickup'

                let resolvedDeliveryInfo =
                    strictFulfillment === 'pickup'
                        ? reconcileModal.deliveryDetail.trim() || 'Retiro en Tienda Física'
                        : strictFulfillment === 'shipping'
                            ? `${reconcileModal.courier ? `${reconcileModal.courier} - ` : ''}${reconcileModal.deliveryDetail.trim() || 'Envío Nacional por definir'}`
                            : `Delivery: ${reconcileModal.deliveryDetail.trim() || 'Dirección por confirmar'}`

                if (reconcileModal.reference.trim()) {
                    resolvedDeliveryInfo += ` | Ref: ${reconcileModal.reference.trim()}`
                }

                payload.fulfillment_type = strictFulfillment
                payload.shipping_method = strictShippingMethod
                payload.delivery_info = resolvedDeliveryInfo
                payload.shipping_details = {
                    ...(targetOrder?.shipping_details || {}),
                    deliveryType: strictShippingMethod,
                    courier: strictFulfillment === 'shipping' ? reconcileModal.courier || null : null,
                    addressDetail: reconcileModal.deliveryDetail.trim() || null
                }
            } else if (reconcileModal.reference.trim()) {
                payload.delivery_info =
                    (targetOrder?.delivery_info || '') + ` | Ref: ${reconcileModal.reference.trim()}`
            }

            if (!targetOrder?.exchange_rate && activeRate) {
                payload.exchange_rate = activeRate
                payload.total_bs = totalBs
            }

            setOrders(prev => prev.map(o => (o.id === reconcileModal.orderId ? { ...o, ...payload } : o)))
            if (selectedOrder?.id === reconcileModal.orderId) {
                setSelectedOrder(prev => (prev ? { ...prev, ...payload } : null))
            }

            const { error } = await supabase.from('orders').update(payload).eq('id', reconcileModal.orderId)
            if (error) throw error

            toast.success(
                reconcileModal.isManualB2BEdit
                    ? 'Retención de IVA actualizada'
                    : 'Cotización conciliada y registrada en caja'
            )
            fetchKPIs()
        } catch (e) {
            console.error(e)
            toast.error('No se pudo conciliar el pago.')
        } finally {
            setUpdatingId(null)
            setReconcileModal(prev => ({ ...prev, isOpen: false }))
        }
    }

    const openDrawer = (order: Order) => {
        setSelectedOrder(order)
        setTrackingInput(order.tracking_number || '')
        setIsEditingTracking(!order.tracking_number)
        setIsDrawerOpen(true)
    }

    const filteredOrders = orders

    const vueltoMatch = useMemo(() => {
        if (!selectedOrder) return null
        return (
            selectedOrder.delivery_info?.match(
                /⚠️ VUELTO VIRTUAL: \$([0-9.]+) \(Entregó: \$([0-9.]+) \| Correo: ([^)]+)\)/
            ) || null
        )
    }, [selectedOrder])
    interface EnrichedOrderItem extends OrderItem {
        cleanVariantInfo: string | null
        itemRatio: number
        resolvedImage: string | null
        resolvedSku: string | null
    }

    interface GroupedOrderDisplay {
        type: 'single' | 'combo'
        comboName?: string
        quantity: number
        items: EnrichedOrderItem[]
    }

    const groupedOrderItems = useMemo(() => {
        if (!selectedOrder?.order_items) return []

        const groups: GroupedOrderDisplay[] = []
        const comboMap = new Map<string, { items: EnrichedOrderItem[]; ratio: number }>()
        const comboRegex = /\[Combo:\s*([^\](]+?)(?:\s*\(x(\d+)\))?\]/i

        selectedOrder.order_items.forEach(item => {
            const match = item.variant_info ? item.variant_info.match(comboRegex) : null
            const rawCleanVariant = item.variant_info
                ? item.variant_info.replace(comboRegex, '').replace(/^[•\s-]+|[•\s-]+$/g, '').trim()
                : ''
            // 🛡️ Erradica "N/A" histórico y cadenas vacías
            const cleanVariant =
                rawCleanVariant && rawCleanVariant.toUpperCase() !== 'N/A' ? rawCleanVariant : null

            const resolvedImage =
                item.product_variants?.variant_image || item.products?.image_url || null
            const resolvedSku =
                item.sku || item.product_variants?.sku || item.products?.sku || null

            if (match) {
                const comboName = match[1].trim()
                const ratio = match[2] ? parseInt(match[2], 10) : 1
                const enrichedItem: EnrichedOrderItem = {
                    ...item,
                    cleanVariantInfo: cleanVariant,
                    itemRatio: ratio,
                    resolvedImage,
                    resolvedSku
                }

                if (!comboMap.has(comboName)) {
                    comboMap.set(comboName, { items: [], ratio })
                }
                comboMap.get(comboName)!.items.push(enrichedItem)
            } else {
                groups.push({
                    type: 'single',
                    quantity: item.quantity,
                    items: [
                        {
                            ...item,
                            cleanVariantInfo: cleanVariant,
                            itemRatio: 1,
                            resolvedImage,
                            resolvedSku
                        }
                    ]
                })
            }
        })

        comboMap.forEach(({ items: comboItems, ratio }, comboName) => {
            const firstQty = comboItems[0]?.quantity || 1
            const realComboQuantity = Math.max(1, Math.round(firstQty / ratio))

            groups.push({
                type: 'combo',
                comboName,
                quantity: realComboQuantity,
                items: comboItems
            })
        })

        return groups
    }, [selectedOrder?.order_items])

    const totalUnitsInSelectedOrder = useMemo(() => {
        if (!selectedOrder?.order_items) return 0
        return selectedOrder.order_items.reduce((acc, it) => acc + Number(it.quantity || 0), 0)
    }, [selectedOrder?.order_items])
   return (
        <div className="min-h-screen bg-[#FAFAFB] pb-28 font-sans text-neutral-950 flex flex-col antialiased selection:bg-neutral-950 selection:text-white">

            {/* LIENZO PRINCIPAL EDITORIAL */}
            <div className="w-full max-w-[100vw] overflow-x-hidden flex-1">
                <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 md:pt-8 space-y-7">

                    {/* 1. CABECERA EDITORIAL + COMANDO PRINCIPAL (SIN CAJAS ENVOLVENTES) */}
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

                                <span className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 tabular-nums">
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${kpiStats.pending > 0 ? 'bg-amber-500' : 'bg-emerald-600'}`} />
                                    <span>
                                        {kpiStats.pending > 0
                                            ? `${kpiStats.pending} por confirmar`
                                            : 'Todo al día'}
                                    </span>
                                </span>
                            </div>

                            <h1 className="text-3xl sm:text-[34px] font-medium tracking-[-0.035em] text-neutral-950 leading-none">
                                Pedidos
                            </h1>
                        </div>

                        {/* Acciones Escultóricas */}
                        <div className="flex items-center gap-2.5 shrink-0">
                            <Link
                                href="/admin/pos"
                                className="h-11 px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] shadow-[0_1px_2px_rgba(0,0,0,0.08)] flex-1 sm:flex-none whitespace-nowrap"
                            >
                                <span>Punto de venta</span>
                                <ArrowUpRight size={14} strokeWidth={2} />
                            </Link>

                            <button
                                type="button"
                                onClick={() => {
                                    fetchOrders(0, true)
                                    fetchKPIs()
                                }}
                                className="h-11 w-11 sm:w-auto sm:px-5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 hover:text-neutral-950 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] shrink-0 cursor-pointer"
                                title="Sincronizar pedidos"
                            >
                                <RefreshCcw size={14} strokeWidth={1.75} className={`text-neutral-500 ${loading ? 'animate-spin' : ''}`} />
                                <span className="hidden sm:inline">Actualizar</span>
                            </button>
                        </div>
                    </header>

                    {/* 2. CINTA DE TELEMETRÍA ABIERTA (SIN CAJAS — LÍNEAS CAPILARES CLICKEABLES) */}
                    <section className="grid grid-cols-2 md:grid-cols-3 border-y border-neutral-200/70 divide-y md:divide-y-0 md:divide-x divide-neutral-200/70">
                        <button
                            type="button"
                            onClick={() => setFilterStatus('pending')}
                            className="py-5 pr-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Por Confirmar
                            </span>
                            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums flex items-center gap-2 group-hover:translate-x-0.5 transition-transform">
                                {kpiStats.pending > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
                                <span>{kpiStats.pending}</span>
                                <span className="text-xs font-normal text-neutral-400">
                                    pendientes
                                </span>
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('paid')}
                            className="py-5 pl-4 md:px-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Cobrado Hoy
                            </span>
                            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform truncate">
                                {formatUSD(kpiStats.salesTodayUSD)}
                            </p>
                            <span className="text-[11px] font-mono text-neutral-400 tabular-nums block mt-0.5 truncate">
                                {formatVES(kpiStats.salesTodayBs)}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('all')}
                            className="col-span-2 md:col-span-1 py-5 md:pl-6 text-left group cursor-pointer"
                        >
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                Total Histórico
                            </span>
                            <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-neutral-950 mt-1.5 tabular-nums group-hover:translate-x-0.5 transition-transform">
                                {kpiStats.total}
                                <span className="text-xs font-normal text-neutral-400 ml-2">
                                    órdenes
                                </span>
                            </p>
                        </button>
                    </section>

                    {/* 3. BARRA DE BÚSQUEDA Y FILTROS EN LIENZO ABIERTO */}
                    <div className="flex flex-col lg:flex-row gap-3.5 justify-between items-stretch lg:items-center w-full">
                        {/* Riel de Filtros Abierto (Sin caja gris) */}
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full lg:w-auto py-0.5">
                            {[
                                { id: 'all', label: 'Todos' },
                                { id: 'pending', label: 'Pendientes' },
                                { id: 'quote', label: 'Cotizaciones' },
                                { id: 'paid', label: 'Pagados' },
                                { id: 'shipped', label: 'Enviados' },
                                { id: 'completed', label: 'Entregados' },
                                { id: 'cancelled', label: 'Cancelados' }
                            ].map(tab => {
                                const isActive = filterStatus === tab.id
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setFilterStatus(tab.id)}
                                        className={`shrink-0 h-8 px-3.5 rounded-full text-xs transition-all whitespace-nowrap cursor-pointer ${isActive
                                            ? 'bg-neutral-950 text-white font-medium'
                                            : 'text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 font-normal'
                                            }`}
                                    >
                                        {tab.label}
                                    </button>
                                )
                            })}
                        </div>

                        {/* Buscador Pill */}
                        <div className="relative group w-full lg:w-80 shrink-0">
                            <Search
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-neutral-950 transition-colors"
                                size={14}
                                strokeWidth={1.75}
                            />
                            <input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Buscar #pedido, cliente, tlf o guía..."
                                className="w-full h-10 bg-white border border-neutral-200/80 hover:border-neutral-300 focus:border-neutral-950 rounded-full pl-9 pr-9 text-xs font-normal text-neutral-950 placeholder:text-neutral-400 outline-none transition-colors"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-950 cursor-pointer"
                                    aria-label="Limpiar búsqueda"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* 4. LISTADO DE PEDIDOS */}
                    {loading && orders.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-neutral-200/70 py-24 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="animate-spin text-neutral-400" size={20} strokeWidth={1.5} />
                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                Cargando pedidos
                            </span>
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-neutral-200/70 py-20 px-6 text-center flex flex-col items-center gap-2.5">
                            <Package size={22} strokeWidth={1.5} className="text-neutral-300" />
                            <p className="text-neutral-600 font-medium text-sm">
                                Sin pedidos en esta vista
                            </p>
                            {(filterStatus !== 'all' || search.trim() !== '') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterStatus('all')
                                        setSearch('')
                                    }}
                                    className="mt-1 h-9 px-4 rounded-full border border-neutral-200/90 hover:border-neutral-950 text-xs font-medium text-neutral-800 hover:text-neutral-950 transition-colors cursor-pointer"
                                >
                                    Ver todos los pedidos
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* VISTA MÓVIL: LISTA UNIFICADA CON LÍNEAS CAPILARES (CERO BOX-ITIS) */}
                            <div className="md:hidden bg-white rounded-2xl border border-neutral-200/70 overflow-hidden divide-y divide-neutral-100 w-full">
                                {filteredOrders.map(order => {
                                    const fulfillment = resolveOrderFulfillment(order)
                                    const courierBrand = resolveCourierBrand(order)
                                    const isWholesale = Boolean(order.shipping_details?.is_wholesale)

                                    const channelLabel = order.is_quote
                                        ? 'Cotización'
                                        : order.source === 'quick_link'
                                            ? 'Cobro rápido'
                                            : order.source === 'pos'
                                                ? 'POS'
                                                : 'Web'

                                    const deliveryLabel =
                                        fulfillment === 'dine_in'
                                            ? `Mesa ${order.table_number || 'N/A'}`
                                            : fulfillment === 'pickup'
                                                ? storeType === 'restaurant'
                                                    ? 'Para llevar'
                                                    : 'Retiro'
                                                : fulfillment === 'shipping'
                                                    ? courierBrand || 'Envío'
                                                    : 'Delivery'

                                    return (
                                        <div
                                            key={order.id}
                                            onClick={() => openDrawer(order)}
                                            className="p-4 active:bg-neutral-50 transition-colors cursor-pointer space-y-2.5"
                                        >
                                            {/* Fila 1: Número + Fecha | Estado */}
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-mono text-xs font-medium text-neutral-950 tabular-nums">
                                                        #{order.order_number}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-neutral-400">
                                                        {new Date(order.created_at).toLocaleDateString('es-VE')}
                                                    </span>
                                                    {isWholesale && (
                                                        <span className="text-[10px] font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded">
                                                            Mayor
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    {isEditableQuote(order) && (
                                                        <Link
                                                            href={`/admin/pos?edit_quote=${order.id}`}
                                                            onClick={e => e.stopPropagation()}
                                                            className="h-6 px-2.5 rounded-full border border-neutral-200/90 hover:border-neutral-950 text-[10px] font-medium text-neutral-700 inline-flex items-center gap-1"
                                                        >
                                                            <PenSquare size={10} />
                                                            <span>Editar</span>
                                                        </Link>
                                                    )}
                                                    <StatusBadge status={order.status} />
                                                </div>
                                            </div>

                                            {/* Fila 2: Cliente | Monto Principal */}
                                            <div className="flex items-baseline justify-between gap-3">
                                                <p className="font-medium text-[13.5px] text-neutral-950 truncate tracking-[-0.01em]">
                                                    {order.customer_name}
                                                </p>

                                                <div className="text-right shrink-0">
                                                    <p className="font-mono text-sm font-medium text-neutral-950 tabular-nums leading-none">
                                                        {Number(order.iva_retention_usd || 0) > 0
                                                            ? formatUSD(order.liquid_amount_usd)
                                                            : formatUSD(order.total_usd)}
                                                    </p>
                                                    <p className="font-mono text-[10px] text-neutral-400 mt-1 tabular-nums leading-none">
                                                        {formatVES(getBsAmount(order))}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Fila 3: Metadatos Limpios en una sola línea (Sin sopa de colores) */}
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-neutral-400">
                                                <span>{channelLabel}</span>
                                                <span>·</span>
                                                <span>{deliveryLabel}</span>
                                                {order.payment_method && !order.payment_method.includes(',') && (
                                                    <>
                                                        <span>·</span>
                                                        <span className="truncate max-w-[140px]">{order.payment_method}</span>
                                                    </>
                                                )}
                                                {order.fiscal_status === 'issued' && (
                                                    <>
                                                        <span>·</span>
                                                        <span className="text-neutral-700 font-medium">Fiscal</span>
                                                    </>
                                                )}
                                                {(order.fiscal_status === 'credit_note_full' || order.fiscal_status === 'credit_note_partial') && (
                                                    <>
                                                        <span>·</span>
                                                        <span className="text-amber-700 font-medium">Nota Crédito</span>
                                                    </>
                                                )}
                                                {order.delivery_info?.includes('⚠️ VUELTO VIRTUAL') && !order.vuelto_processed && (
                                                    <>
                                                        <span>·</span>
                                                        <span className="text-amber-700 font-medium">Vuelto pendiente</span>
                                                    </>
                                                )}
                                                {Number(order.iva_retention_usd || 0) > 0 && (
                                                    <>
                                                        <span>·</span>
                                                        <span className="text-rose-600 font-mono">
                                                            Ret. -{formatUSD(order.iva_retention_usd)}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            {/* VISTA DESKTOP: TABLA EDITORIAL SOBRIA */}
                            <div className="hidden md:block bg-white rounded-2xl overflow-hidden w-full max-w-full border border-neutral-200/70">
                                <div className="overflow-x-auto w-full">
                                    <table className="w-full text-left border-collapse">
                                        <thead className="bg-neutral-50/40 border-b border-neutral-200/60 text-[10px] font-mono uppercase tracking-widest text-neutral-400 font-medium">
                                            <tr>
                                                <th className="px-6 py-3.5">Pedido</th>
                                                <th className="px-4 py-3.5">Fecha</th>
                                                <th className="px-4 py-3.5">Cliente</th>
                                                <th className="px-4 py-3.5">Operación</th>
                                                <th className="px-4 py-3.5">Estado</th>
                                                <th className="px-6 py-3.5 text-right">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100">
                                            {filteredOrders.map(order => {
                                                const fulfillment = resolveOrderFulfillment(order)
                                                const courierBrand = resolveCourierBrand(order)
                                                const isWholesale = Boolean(order.shipping_details?.is_wholesale)

                                                const channelLabel = order.is_quote
                                                    ? 'Cotización'
                                                    : order.source === 'quick_link'
                                                        ? 'Cobro rápido'
                                                        : order.source === 'pos'
                                                            ? 'POS'
                                                            : 'Web'

                                                const deliveryLabel =
                                                    fulfillment === 'dine_in'
                                                        ? `Mesa ${order.table_number || 'N/A'}`
                                                        : fulfillment === 'pickup'
                                                            ? 'Retiro'
                                                            : fulfillment === 'delivery'
                                                                ? 'Delivery'
                                                                : courierBrand || 'Envío'

                                                return (
                                                    <tr
                                                        key={order.id}
                                                        onClick={() => openDrawer(order)}
                                                        className="hover:bg-neutral-50/50 transition-colors cursor-pointer group"
                                                    >
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-mono text-xs font-medium text-neutral-950 tabular-nums">
                                                                    #{order.order_number}
                                                                </span>
                                                                {isWholesale && (
                                                                    <span className="text-[10px] font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded">
                                                                        Mayor
                                                                    </span>
                                                                )}
                                                                {order.fiscal_status === 'issued' && (
                                                                    <span className="text-[10px] font-mono text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded">
                                                                        Fiscal
                                                                    </span>
                                                                )}
                                                                {(order.fiscal_status === 'credit_note_full' || order.fiscal_status === 'credit_note_partial') && (
                                                                    <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                                                        NC
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-4 whitespace-nowrap font-mono text-neutral-400 text-[11px] tabular-nums">
                                                            {new Date(order.created_at).toLocaleDateString('es-VE')}
                                                        </td>

                                                        <td className="px-4 py-4 min-w-[180px]">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-medium text-[13px] text-neutral-950 truncate block tracking-[-0.01em]">
                                                                    {order.customer_name}
                                                                </span>
                                                                {order.delivery_info?.includes('⚠️ VUELTO VIRTUAL') && !order.vuelto_processed && (
                                                                    <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full shrink-0">
                                                                        Vuelto pendiente
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                                                                <span>{channelLabel}</span>
                                                                <span className="text-neutral-300">·</span>
                                                                <span>{deliveryLabel}</span>
                                                                {order.payment_method && !order.payment_method.includes(',') && (
                                                                    <>
                                                                        <span className="text-neutral-300">·</span>
                                                                        <span className="truncate max-w-[130px] text-neutral-400">
                                                                            {order.payment_method}
                                                                        </span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>

                                                        <td className="px-4 py-4 whitespace-nowrap">
                                                            <div className="inline-flex items-center gap-2.5">
                                                                <StatusBadge status={order.status} />
                                                                {isEditableQuote(order) && (
                                                                    <Link
                                                                        href={`/admin/pos?edit_quote=${order.id}`}
                                                                        onClick={e => e.stopPropagation()}
                                                                        className="h-6 px-2.5 rounded-full border border-neutral-200/90 hover:border-neutral-950 text-[10px] font-medium text-neutral-700 hover:text-neutral-950 inline-flex items-center gap-1 transition-colors"
                                                                        title="Editar cotización en POS"
                                                                    >
                                                                        <PenSquare size={10} />
                                                                        <span>Editar</span>
                                                                    </Link>
                                                                )}
                                                            </div>
                                                        </td>

                                                        <td className="px-6 py-4 whitespace-nowrap text-right">
                                                            <p className="font-mono text-[13px] font-medium tabular-nums flex items-center justify-end gap-1.5">
                                                                {Number(order.iva_retention_usd || 0) > 0 ? (
                                                                    <>
                                                                        <span className="text-neutral-300 line-through text-[11px]">
                                                                            {formatUSD(order.total_usd)}
                                                                        </span>
                                                                        <span className="text-neutral-950">
                                                                            {formatUSD(order.liquid_amount_usd)}
                                                                        </span>
                                                                    </>
                                                                ) : (
                                                                    <span className="text-neutral-950">
                                                                        {formatUSD(order.total_usd)}
                                                                    </span>
                                                                )}
                                                                <span className="text-[10px] text-neutral-400 font-sans">
                                                                    {order.currency_type === 'eur' ? 'EUR' : 'USD'}
                                                                </span>
                                                            </p>
                                                            {Number(order.iva_retention_usd || 0) > 0 ? (
                                                                <p className="text-[10px] text-rose-600 font-mono mt-0.5 tabular-nums">
                                                                    Ret. -{formatUSD(order.iva_retention_usd)}
                                                                </p>
                                                            ) : (
                                                                <p className="text-[10px] font-mono text-neutral-400 mt-0.5 tabular-nums">
                                                                    {formatVES(getBsAmount(order))}
                                                                </p>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* CARGAR MÁS PEDIDOS */}
                            {hasMore && (
                                <div className="flex justify-center pt-4">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextPage = page + 1
                                            setPage(nextPage)
                                            fetchOrders(nextPage)
                                        }}
                                        disabled={loadingMore}
                                        className="h-10 px-6 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 hover:text-neutral-950 text-xs font-medium transition-all flex items-center gap-2 shrink-0 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                                    >
                                        {loadingMore ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <ArrowLeft size={13} className="-rotate-90 text-neutral-400" />
                                        )}
                                        <span>Cargar más pedidos</span>
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

{/* ===================================================================== */}
            {/* SLIDE-OVER DRAWER EDITORIAL (LIENZO BLANCO ABIERTO + LÍNEAS CAPILARES)*/}
            {/* ===================================================================== */}
            <AnimatePresence>
                {isDrawerOpen && selectedOrder && (() => {
                    const effectiveFulfillment = resolveOrderFulfillment(selectedOrder)
                    const courierBrand = resolveCourierBrand(selectedOrder)
                    const isQuoteOrder = selectedOrder.status === 'quote'
                    const needsQuoteModal = isQuoteOrder || !hasConfirmedPaymentMethod(selectedOrder)

                    const nextStepAction: { label: string; status: string } | null =
                        selectedOrder.status === 'quote'
                            ? { label: 'Conciliar pago y convertir', status: 'paid' }
                            : selectedOrder.status === 'pending'
                                ? { label: 'Confirmar pago recibido', status: 'paid' }
                                : selectedOrder.status === 'paid'
                                    ? effectiveFulfillment === 'pickup' || effectiveFulfillment === 'dine_in'
                                        ? { label: 'Marcar como entregado', status: 'completed' }
                                        : { label: 'Marcar como enviado', status: 'shipped' }
                                    : selectedOrder.status === 'shipped'
                                        ? { label: 'Marcar como entregado', status: 'completed' }
                                        : null

                    return (
                        <div className="fixed inset-0 z-[100] flex justify-end">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="absolute inset-0 bg-neutral-950/30 backdrop-blur-xs"
                                onClick={() => setIsDrawerOpen(false)}
                            />

                            <motion.div
                                initial={{ x: '100%' }}
                                animate={{ x: 0 }}
                                exit={{ x: '100%' }}
                                transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                                className="relative w-full md:w-[500px] bg-white h-full flex flex-col shadow-[-16px_0_48px_rgba(0,0,0,0.08)] border-l border-neutral-200/80 md:rounded-l-3xl overflow-hidden"
                            >
                                {/* 1. HEADER EDITORIAL */}
                                <div className="px-6 py-5 border-b border-neutral-200/70 flex items-start justify-between gap-4 shrink-0">
                                    <div className="min-w-0 space-y-1.5">
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <h2 className="text-xl font-medium text-neutral-950 font-mono tracking-[-0.02em] leading-none">
                                                #{selectedOrder.order_number}
                                            </h2>
                                            <StatusBadge status={selectedOrder.status} />
                                        </div>
                                        <p className="text-[11px] font-mono text-neutral-400">
                                            {new Date(selectedOrder.created_at).toLocaleString('es-VE')}
                                            {selectedOrder.source === 'quick_link' ? ' · Cobro rápido' : selectedOrder.source === 'pos' ? ' · POS' : ''}
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsDrawerOpen(false)}
                                        aria-label="Cerrar detalle"
                                        className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors shrink-0 cursor-pointer active:scale-95"
                                    >
                                        <X size={14} strokeWidth={1.75} />
                                    </button>
                                </div>

                                {/* 2. CUERPO ABIERTO SEPARADO POR LÍNEAS CAPILARES */}
                                <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-neutral-200/70">

                                    {/* SECCIÓN A: CLIENTE, TOTAL Y ACCIONES DE DOCUMENTO */}
                                    <section className="px-6 py-6 space-y-5">
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="min-w-0 space-y-1">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                    Cliente
                                                </span>
                                                <p className="text-base font-medium text-neutral-950 tracking-[-0.015em] wrap-break-word leading-snug">
                                                    {selectedOrder.customer_name}
                                                </p>
                                                {selectedOrder.customer_dni && (
                                                    <p className="text-[11px] font-mono text-neutral-400">
                                                        CI/RIF: {selectedOrder.customer_dni}
                                                    </p>
                                                )}
                                                {selectedOrder.customer_phone && (
                                                    <a
                                                        href={`https://wa.me/${selectedOrder.customer_phone.replace(/\D/g, '')}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1.5 h-7 px-3 mt-1.5 rounded-full bg-[#FAFAFB] hover:bg-neutral-100 border border-neutral-200/80 text-[11px] font-mono text-neutral-700 hover:text-neutral-950 transition-colors"
                                                    >
                                                        <WhatsAppIcon size={11} className="shrink-0 fill-current text-neutral-500" />
                                                        <span>{selectedOrder.customer_phone}</span>
                                                    </a>
                                                )}
                                            </div>

                                            <div className="text-right shrink-0">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block mb-1">
                                                    {Number(selectedOrder?.iva_retention_usd || 0) > 0 ? 'Facturado' : 'Total'}
                                                </span>
                                                <p
                                                    className={`font-mono text-2xl font-medium tracking-[-0.02em] leading-none tabular-nums ${Number(selectedOrder?.iva_retention_usd || 0) > 0
                                                        ? 'text-neutral-300 line-through text-base'
                                                        : 'text-neutral-950'
                                                        }`}
                                                >
                                                    {formatUSD(selectedOrder?.total_usd)}
                                                </p>

                                                {Number(selectedOrder?.tip_amount_usd || 0) > 0 && (
                                                    <p className="text-[11px] font-mono text-neutral-500 mt-1 tabular-nums">
                                                        Propina +{formatUSD(selectedOrder?.tip_amount_usd)}
                                                    </p>
                                                )}

                                                {Number(selectedOrder?.iva_retention_usd || 0) > 0 && (
                                                    <div className="mt-1.5 space-y-0.5 text-right">
                                                        <p className="text-[11px] font-mono text-rose-600 tabular-nums">
                                                            Ret. ({selectedOrder?.iva_retention_pct}%) -{formatUSD(selectedOrder?.iva_retention_usd)}
                                                        </p>
                                                        <p className="font-mono text-2xl font-medium text-neutral-950 leading-none tabular-nums pt-0.5">
                                                            {formatUSD(selectedOrder?.liquid_amount_usd)}
                                                        </p>
                                                    </div>
                                                )}

                                                <p className="text-[11px] font-mono text-neutral-400 mt-1.5 tabular-nums">
                                                    {formatVES(getBsAmount(selectedOrder || {}))}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Tira Compacta de Acciones de Documento */}
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                            {isEditableQuote(selectedOrder) && (
                                                <Link
                                                    href={`/admin/pos?edit_quote=${selectedOrder.id}`}
                                                    className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-xs font-medium text-neutral-800 inline-flex items-center gap-1.5 transition-colors"
                                                >
                                                    <PenSquare size={12} />
                                                    <span>Editar</span>
                                                </Link>
                                            )}

                                            <button
                                                type="button"
                                                onClick={e => handleCopyQuote(e, selectedOrder.id)}
                                                className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-xs font-medium text-neutral-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                            >
                                                {copiedQuote === selectedOrder.id ? (
                                                    <Check size={12} strokeWidth={2} />
                                                ) : (
                                                    <Copy size={12} className="text-neutral-500" />
                                                )}
                                                <span>{copiedQuote === selectedOrder.id ? 'Copiado' : 'Copiar link'}</span>
                                            </button>

                                            <a
                                                href={getQuoteLink(selectedOrder.id)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-xs font-medium text-neutral-800 inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                <span>Ver PDF</span>
                                                <ArrowUpRight size={12} className="text-neutral-500" />
                                            </a>

                                            <button
                                                type="button"
                                                onClick={() => window.print()}
                                                className="h-8 px-3.5 rounded-full bg-[#FAFAFB] hover:bg-neutral-100 border border-neutral-200/80 text-xs font-medium text-neutral-700 hover:text-neutral-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                                title={storeType === 'restaurant' ? 'Imprimir comanda térmica 80mm' : 'Imprimir ticket de despacho 80mm'}
                                            >
                                                <PrinterCheck size={12} className="text-neutral-500" />
                                                <span>Ticket 80mm</span>
                                            </button>
                                        </div>
                                    </section>

                                    {/* SECCIÓN B: DESGLOSE DE PAGOS */}
                                    {selectedOrder.status !== 'quote' && (
                                        <section className="px-6 py-5 space-y-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                    Pagos
                                                </span>
                                                {(Number(selectedOrder.tax_amount_usd || 0) > 0 ||
                                                    !hasConfirmedPaymentMethod(selectedOrder)) && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openConciliationModal(
                                                                    selectedOrder,
                                                                    selectedOrder.status,
                                                                    hasConfirmedPaymentMethod(selectedOrder)
                                                                )
                                                            }
                                                            className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                                                        >
                                                            {Number(selectedOrder.tax_amount_usd || 0) > 0
                                                                ? 'Retención IVA (B2B)'
                                                                : 'Definir método'}
                                                        </button>
                                                    )}
                                            </div>

                                            {selectedOrder.split_payments && selectedOrder.split_payments.length > 0 ? (
                                                <div className="divide-y divide-neutral-100">
                                                    {selectedOrder.split_payments.map((payment: any, index: number) => (
                                                        <div
                                                            key={index}
                                                            className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <div className="w-9 h-9 bg-neutral-100 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                                                                    {payment.receipt_url && payment.receipt_url.startsWith('http') ? (
                                                                        <Image
                                                                            src={getOptimizedUrl(payment.receipt_url)}
                                                                            alt="Comprobante"
                                                                            width={72}
                                                                            height={72}
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                    ) : (
                                                                        <DollarSign size={14} strokeWidth={1.75} className="text-neutral-500" />
                                                                    )}
                                                                </div>
                                                                <div className="min-w-0">
                                                                    <p className="font-medium text-xs text-neutral-950 truncate">
                                                                        {payment.method}
                                                                        {payment.reference ? ` · #${payment.reference}` : ''}
                                                                    </p>
                                                                    <p className="text-[11px] font-mono text-neutral-500 tabular-nums mt-0.5">
                                                                        {payment.currency === 'usd'
                                                                            ? formatUSD(payment.amount_usd)
                                                                            : formatVES(payment.amount_bs)}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            {payment.receipt_url && payment.receipt_url.startsWith('http') ? (
                                                                <a
                                                                    href={payment.receipt_url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="h-7 px-3 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-[11px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                                                                >
                                                                    <span>Capture</span>
                                                                    <ArrowUpRight size={11} />
                                                                </a>
                                                            ) : payment.receipt_url === 'Vuelto Virtual (Sistema)' ? (
                                                                <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500 shrink-0">
                                                                    <Check size={12} className="text-neutral-950" />
                                                                    <span>Validado</span>
                                                                </span>
                                                            ) : (
                                                                <span className="text-[11px] text-neutral-400 shrink-0">
                                                                    Sin capture
                                                                </span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : selectedOrder.receipt_url ? (
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-10 h-10 bg-neutral-100 rounded-xl overflow-hidden shrink-0">
                                                            <Image
                                                                src={getOptimizedUrl(selectedOrder.receipt_url)}
                                                                alt="Comprobante"
                                                                width={80}
                                                                height={80}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-medium text-neutral-950 truncate">
                                                                {selectedOrder.payment_method}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-400">
                                                                Pago único
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <a
                                                        href={selectedOrder.receipt_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="h-8 px-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-[11px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                                                    >
                                                        <span>Ver capture</span>
                                                        <ArrowUpRight size={12} />
                                                    </a>
                                                </div>
                                            ) : selectedOrder.payment_method ? (
                                                <div className="flex items-center justify-between gap-3">
                                                    <span className="text-xs font-medium text-neutral-950">
                                                        {selectedOrder.payment_method}
                                                    </span>
                                                    <span className="text-[11px] text-neutral-400">
                                                        Sin capture adjunto
                                                    </span>
                                                </div>
                                            ) : (
                                                <p className="text-xs text-neutral-400">
                                                    Sin método de pago registrado.
                                                </p>
                                            )}
                                        </section>
                                    )}

                                    {/* SECCIÓN C: FACTURACIÓN DIGITAL (Lógica y componente intactos) */}
                                    {storeId && (
                                        <section className="px-6 py-5">
                                            <FiscalOrderPanel
                                                storeId={storeId}
                                                storeName={storeName}
                                                digitalInvoicingActive={digitalInvoicingActive}
                                                order={selectedOrder}
                                                onFiscalStatusChange={(newStatus) => {
                                                    setOrders((prev) =>
                                                        prev.map((o) =>
                                                            o.id === selectedOrder.id
                                                                ? { ...o, fiscal_status: newStatus }
                                                                : o
                                                        )
                                                    )
                                                    setSelectedOrder((prev) =>
                                                        prev ? { ...prev, fiscal_status: newStatus } : null
                                                    )
                                                }}
                                            />
                                        </section>
                                    )}

                                    {/* SECCIÓN D: ENTREGA, GUÍA Y VUELTO VIRTUAL */}
                                    <section className="px-6 py-5 space-y-4">
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                            {effectiveFulfillment === 'dine_in'
                                                ? 'Servicio en sala'
                                                : effectiveFulfillment === 'pickup'
                                                    ? storeType === 'restaurant'
                                                        ? 'Para llevar'
                                                        : 'Retiro personal'
                                                    : effectiveFulfillment === 'shipping'
                                                        ? `Envío nacional${courierBrand ? ` · ${courierBrand}` : ''}`
                                                        : 'Delivery local'}
                                        </span>

                                        <div className="flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-[#FAFAFB] border border-neutral-200/80 flex items-center justify-center shrink-0 text-neutral-600">
                                                {effectiveFulfillment === 'dine_in' ? (
                                                    <MapPin size={15} strokeWidth={1.75} />
                                                ) : effectiveFulfillment === 'pickup' ? (
                                                    <Store size={15} strokeWidth={1.75} />
                                                ) : (
                                                    <Truck size={15} strokeWidth={1.75} />
                                                )}
                                            </div>

                                            <div className="text-xs text-neutral-600 leading-relaxed flex-1 min-w-0 wrap-break-word">
                                                {effectiveFulfillment === 'dine_in' ? (
                                                    <>
                                                        <p className="font-medium text-neutral-950">Comer en el local</p>
                                                        <p className="text-neutral-500 mt-0.5">
                                                            Mesa <strong className="font-mono text-neutral-950">{selectedOrder.table_number || 'Sin indicar'}</strong>
                                                        </p>
                                                    </>
                                                ) : effectiveFulfillment === 'pickup' ? (
                                                    <>
                                                        <p className="font-medium text-neutral-950">
                                                            {storeType === 'restaurant' ? 'Retiro en barra' : 'Retiro en tienda física'}
                                                        </p>
                                                        <p className="text-neutral-500 mt-0.5">
                                                            {selectedOrder.delivery_info?.split(' | ⚠️ ')[0] || 'El cliente retirará su pedido personalmente.'}
                                                        </p>
                                                    </>
                                                ) : (
                                                    <p className="text-neutral-800">
                                                        {selectedOrder.delivery_info?.split(' | ⚠️ ')[0] || 'Detalles por confirmar'}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Aviso WhatsApp 1-Clic Contextual (Sobrio monocromático) */}
                                        {(effectiveFulfillment === 'pickup' || effectiveFulfillment === 'delivery') &&
                                            selectedOrder.customer_phone &&
                                            selectedOrder.status !== 'cancelled' &&
                                            selectedOrder.status !== 'quote' && (
                                                <a
                                                    href={`https://wa.me/${selectedOrder.customer_phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                                        effectiveFulfillment === 'pickup'
                                                            ? `¡Hola ${selectedOrder.customer_name}! Tu pedido #${selectedOrder.order_number} ya está *LISTO PARA RETIRAR* en nuestra tienda.`
                                                            : `¡Hola ${selectedOrder.customer_name}! Tu pedido #${selectedOrder.order_number} ya salió en *DELIVERY* hacia tu dirección.`
                                                    )}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="w-full h-10 px-4 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-900 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
                                                >
                                                    <WhatsAppIcon size={13} className="fill-current text-neutral-600" />
                                                    <span>
                                                        {effectiveFulfillment === 'pickup'
                                                            ? 'Avisar que está listo para retirar'
                                                            : 'Avisar que el delivery va en camino'}
                                                    </span>
                                                </a>
                                            )}

                                        {/* Tracking de Envío Nacional */}
                                        {effectiveFulfillment === 'shipping' && (() => {
                                            const savedTracking = (selectedOrder.tracking_number || '').trim()
                                            const draftTracking = trackingInput.trim()
                                            const hasTrackingChanged = draftTracking.length > 0 && draftTracking !== savedTracking
                                            const targetStatusOnSave = selectedOrder.status === 'completed' ? 'completed' : 'shipped'

                                            return (
                                                <div className="pt-2 space-y-3">
                                                    {savedTracking && !isEditingTracking ? (
                                                        <div className="p-4 rounded-2xl bg-[#FAFAFB] border border-neutral-200/70 space-y-3">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="min-w-0">
                                                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                                        Guía {courierBrand || 'Envío'}
                                                                    </span>
                                                                    <span className="text-sm font-mono font-medium text-neutral-950 truncate block mt-0.5">
                                                                        #{savedTracking}
                                                                    </span>
                                                                </div>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setTrackingInput(savedTracking)
                                                                        setIsEditingTracking(true)
                                                                    }}
                                                                    className="h-8 px-3 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                                                                >
                                                                    <PenSquare size={11} />
                                                                    <span>Editar</span>
                                                                </button>
                                                            </div>

                                                            {selectedOrder.customer_phone && (
                                                                <a
                                                                    href={`https://wa.me/${selectedOrder.customer_phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                                                        `¡Hola ${selectedOrder.customer_name}! Tu pedido #${selectedOrder.order_number} fue enviado${courierBrand ? ` por *${courierBrand}*` : ''}.\n\n*N° de Guía:* ${savedTracking}`
                                                                    )}`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="w-full h-10 px-4 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
                                                                >
                                                                    <WhatsAppIcon size={13} className="shrink-0 fill-current" />
                                                                    <span className="truncate">Enviar guía por WhatsApp</span>
                                                                </a>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="text"
                                                                value={trackingInput}
                                                                onChange={e => setTrackingInput(e.target.value)}
                                                                placeholder={courierBrand ? `N° Guía ${courierBrand}...` : 'Número de guía / tracking...'}
                                                                className="flex-1 min-w-0 h-10 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-full px-4 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => updateStatus(selectedOrder.id, targetStatusOnSave, draftTracking)}
                                                                disabled={!hasTrackingChanged || updatingId === selectedOrder.id}
                                                                className="h-10 px-4 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium disabled:bg-neutral-200 disabled:text-neutral-400 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                                                            >
                                                                {updatingId === selectedOrder.id ? 'Guardando' : 'Guardar'}
                                                            </button>
                                                            {savedTracking && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setTrackingInput(savedTracking)
                                                                        setIsEditingTracking(false)
                                                                    }}
                                                                    className="w-10 h-10 rounded-full border border-neutral-200/90 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center shrink-0 cursor-pointer"
                                                                    title="Cancelar edición"
                                                                >
                                                                    <X size={13} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })()}

                                        {/* Alerta de Vuelto Virtual */}
                                        {(() => {
                                            if (selectedOrder.vuelto_processed) {
                                                return (
                                                    <div className="pt-2 flex items-center gap-2 text-xs text-neutral-500">
                                                        <Check size={13} className="text-neutral-950 shrink-0" />
                                                        <span>Vuelto virtual acreditado en la cuenta del cliente.</span>
                                                    </div>
                                                )
                                            }

                                            if (vueltoMatch) {
                                                const [_, expectedChange, tenderedAmount, userEmail] = vueltoMatch
                                                return (
                                                    <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-3">
                                                        <div className="space-y-1">
                                                            <span className="text-[10px] font-mono uppercase tracking-widest text-amber-700 block">
                                                                Vuelto pendiente
                                                            </span>
                                                            <p className="text-xs text-neutral-900 leading-relaxed">
                                                                Pagó con <strong className="font-mono">${tenderedAmount}</strong> en efectivo. Corresponde acreditar <strong className="font-mono">${expectedChange}</strong> a <span className="font-mono text-neutral-600">{userEmail}</span>.
                                                            </p>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCreditModalOpen(true)}
                                                            className="w-full h-10 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                                        >
                                                            <Gift size={13} />
                                                            <span>Otorgar vuelto de ${expectedChange}</span>
                                                        </button>
                                                    </div>
                                                )
                                            }
                                            return null
                                        })()}
                                    </section>

                                    {/* SECCIÓN E: POST-VENTA / RESEÑA VERIFICADA */}
                                    {['paid', 'shipped', 'completed'].includes(selectedOrder.status) && (
                                        <section className="px-6 py-5 space-y-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                        Reseña verificada
                                                    </span>
                                                    <p className="text-xs font-medium text-neutral-950 mt-0.5 truncate">
                                                        {orderReviewStatus?.completedAt
                                                            ? 'Calificación completada'
                                                            : orderReviewStatus?.sentAt
                                                                ? orderReviewStatus.openedAt
                                                                    ? 'Enlace abierto por el cliente'
                                                                    : 'Solicitud enviada'
                                                                : 'Solicitar calificación del pedido'}
                                                    </p>
                                                </div>

                                                {loadingReviewStatus ? (
                                                    <Loader2 size={13} className="animate-spin text-neutral-400 shrink-0" />
                                                ) : orderReviewStatus?.completedAt ? (
                                                    <Link
                                                        href="/admin/reviews"
                                                        className="h-7 px-3 rounded-full bg-[#FAFAFB] border border-neutral-200/80 hover:border-neutral-950 text-[11px] font-medium text-neutral-800 inline-flex items-center gap-1 shrink-0"
                                                    >
                                                        <Star size={11} className="fill-amber-400 text-amber-400" />
                                                        <span>Ver ({orderReviewStatus.reviewsCount})</span>
                                                    </Link>
                                                ) : null}
                                            </div>

                                            {orderReviewStatus?.completedAt ? (
                                                <p className="text-xs text-neutral-500">
                                                    Calificó {orderReviewStatus.reviewsCount} {orderReviewStatus.reviewsCount === 1 ? 'artículo' : 'artículos'}
                                                    {orderReviewStatus.issuedCouponCode ? ` · Cupón emitido: ${orderReviewStatus.issuedCouponCode}` : ''}.
                                                </p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {orderReviewStatus?.incentive?.enabled && (
                                                        <p className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                                                            <Sparkles size={12} className="text-neutral-400 shrink-0" />
                                                            <span className="truncate">
                                                                Incentivo: {formatIncentiveLabel(orderReviewStatus.incentive)}
                                                                {orderReviewStatus.incentive.require_photo ? ' (con foto)' : ''}
                                                            </span>
                                                        </p>
                                                    )}

                                                    <div className="flex items-center gap-2">
                                                        {selectedOrder.customer_phone && (
                                                            <button
                                                                type="button"
                                                                disabled={generatingReviewLink}
                                                                onClick={() => handleRequestReviewWhatsApp(selectedOrder)}
                                                                className="flex-1 min-w-0 h-9 px-4 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                                                            >
                                                                {generatingReviewLink ? (
                                                                    <Loader2 size={13} className="animate-spin shrink-0" />
                                                                ) : (
                                                                    <WhatsAppIcon size={12} className="shrink-0 fill-current" />
                                                                )}
                                                                <span className="truncate">
                                                                    {orderReviewStatus?.sentAt ? 'Reenviar WhatsApp' : 'Pedir por WhatsApp'}
                                                                </span>
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            disabled={generatingReviewLink}
                                                            onClick={() => handleCopyReviewLink(selectedOrder)}
                                                            className={`${selectedOrder.customer_phone ? 'shrink-0 px-4' : 'flex-1'} h-9 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/90 hover:border-neutral-950 text-neutral-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer`}
                                                        >
                                                            {copiedReviewLink ? <Check size={12} /> : <Copy size={12} className="text-neutral-500" />}
                                                            <span>{copiedReviewLink ? 'Copiado' : 'Link'}</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </section>
                                    )}

                                    {/* SECCIÓN F: ARTÍCULOS / COMANDA */}
                                    <section className="px-6 py-5 space-y-3.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                {storeType === 'restaurant' ? 'Comanda' : 'Artículos'} ({groupedOrderItems.length})
                                            </span>
                                            <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                                                {totalUnitsInSelectedOrder} {totalUnitsInSelectedOrder === 1 ? 'unidad' : 'unidades'}
                                            </span>
                                        </div>

                                        <div className="divide-y divide-neutral-100">
                                            {groupedOrderItems.map((group, gIdx) => {
                                                if (group.type === 'combo') {
                                                    return (
                                                        <div key={`combo-group-${gIdx}`} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <span className="text-[10px] font-mono bg-neutral-950 text-white px-2 py-0.5 rounded-full shrink-0">
                                                                        Combo
                                                                    </span>
                                                                    <h4 className="font-medium text-xs text-neutral-950 truncate capitalize">
                                                                        {group.comboName}
                                                                    </h4>
                                                                </div>
                                                                <span className="font-mono text-xs font-medium text-neutral-950 tabular-nums shrink-0">
                                                                    ×{group.quantity}
                                                                </span>
                                                            </div>

                                                            <div className="pl-3 border-l border-neutral-200 space-y-2.5">
                                                                {group.items.map((subItem, sIdx) => {
                                                                    const hasModifiers = Array.isArray(subItem.modifiers_selected) && subItem.modifiers_selected.length > 0
                                                                    const hasCustomerNotes = Boolean(subItem.customer_notes && subItem.customer_notes.trim() !== '')

                                                                    return (
                                                                        <div key={subItem.id || sIdx} className="space-y-1">
                                                                            <div className="flex items-center justify-between gap-2">
                                                                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                                                    <div className="w-8 h-8 rounded-lg bg-neutral-100 overflow-hidden shrink-0 relative flex items-center justify-center">
                                                                                        {subItem.resolvedImage ? (
                                                                                            <Image src={getOptimizedUrl(subItem.resolvedImage)} alt={subItem.product_name} fill sizes="32px" className="object-cover" />
                                                                                        ) : (
                                                                                            <Package size={12} className="text-neutral-300" />
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="min-w-0">
                                                                                        <p className="text-xs font-medium text-neutral-900 truncate">
                                                                                            <span className="font-mono text-neutral-500 mr-1.5">{subItem.quantity}×</span>
                                                                                            {subItem.product_name}
                                                                                            {(subItem.itemRatio ?? 1) > 1 && (
                                                                                                <span className="text-[10px] font-mono text-neutral-400 ml-1">
                                                                                                    ({subItem.itemRatio}×/combo)
                                                                                                </span>
                                                                                            )}
                                                                                        </p>
                                                                                        {subItem.cleanVariantInfo && (
                                                                                            <span className="text-[11px] font-mono text-neutral-400 block truncate">
                                                                                                {subItem.cleanVariantInfo}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {subItem.resolvedSku && (
                                                                                    <span className="text-[10px] font-mono text-neutral-400 shrink-0 max-w-[90px] truncate">
                                                                                        {subItem.resolvedSku}
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            {hasModifiers && (
                                                                                <div className="pl-10 text-[11px] space-y-0.5 text-neutral-500">
                                                                                    {subItem.modifiers_selected!.map((mod, mIdx) => (
                                                                                        <p key={mIdx}>+ {mod.name}</p>
                                                                                    ))}
                                                                                </div>
                                                                            )}

                                                                            {hasCustomerNotes && (
                                                                                <p className="pl-10 text-[11px] text-amber-800">
                                                                                    Nota: &quot;{subItem.customer_notes}&quot;
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    )
                                                                })}
                                                            </div>
                                                        </div>
                                                    )
                                                }

                                                const item = group.items[0]
                                                const hasModifiers = Array.isArray(item.modifiers_selected) && item.modifiers_selected.length > 0
                                                const hasCustomerNotes = Boolean(item.customer_notes && item.customer_notes.trim() !== '')

                                                return (
                                                    <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                                                        <div className="flex items-center justify-between gap-3">
                                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 relative flex items-center justify-center">
                                                                    {item.resolvedImage ? (
                                                                        <Image src={getOptimizedUrl(item.resolvedImage)} alt={item.product_name} fill sizes="40px" className="object-cover" />
                                                                    ) : (
                                                                        <Package size={15} strokeWidth={1.5} className="text-neutral-300" />
                                                                    )}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="font-medium text-[13px] text-neutral-950 leading-snug line-clamp-2 tracking-[-0.01em]">
                                                                        {item.product_name}
                                                                    </p>
                                                                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono text-neutral-400">
                                                                        {!hasModifiers && item.cleanVariantInfo && (
                                                                            <span className="truncate">{item.cleanVariantInfo}</span>
                                                                        )}
                                                                        {item.resolvedSku && (
                                                                            <span className="truncate">
                                                                                {!hasModifiers && item.cleanVariantInfo ? '· ' : ''}
                                                                                {item.resolvedSku}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <span className="font-mono text-xs font-medium text-neutral-950 bg-neutral-100 px-2.5 py-1 rounded-full tabular-nums shrink-0">
                                                                ×{item.quantity}
                                                            </span>
                                                        </div>

                                                        {hasModifiers && (
                                                            <div className="pl-[52px] space-y-1">
                                                                {item.modifiers_selected!.map((mod, mIdx) => (
                                                                    <div key={mIdx} className="flex items-center justify-between text-[11px] text-neutral-500">
                                                                        <span>+ {mod.name}</span>
                                                                        {Number(mod.priceAdjustment || 0) > 0 && (
                                                                            <span className="font-mono text-[10px] text-neutral-400">
                                                                                +${Number(mod.priceAdjustment).toFixed(2)}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}

                                                        {hasCustomerNotes && (
                                                            <div className="pl-[52px] text-[11px] text-amber-800">
                                                                Nota: &quot;{item.customer_notes}&quot;
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </section>

                                    {/* SECCIÓN G: CAMBIO MANUAL DE ESTADO */}
                                    <section className="px-6 py-5 space-y-3">
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                            Cambiar estado
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {[
                                                { id: 'pending', label: 'Pendiente' },
                                                { id: 'paid', label: 'Pagado' },
                                                { id: 'shipped', label: 'Enviado' },
                                                { id: 'completed', label: 'Entregado' },
                                                { id: 'cancelled', label: 'Cancelar' }
                                            ].map(st => {
                                                const isCurrent = selectedOrder.status === st.id
                                                const isCancelBtn = st.id === 'cancelled'
                                                return (
                                                    <button
                                                        key={st.id}
                                                        type="button"
                                                        onClick={() => handleStatusClick(selectedOrder.id, st.id)}
                                                        disabled={updatingId === selectedOrder.id || (isCurrent && st.id !== 'shipped')}
                                                        className={`h-8 px-3.5 rounded-full text-xs transition-all inline-flex items-center justify-center cursor-pointer disabled:opacity-45 ${isCurrent
                                                            ? 'bg-neutral-950 text-white font-medium'
                                                            : isCancelBtn
                                                                ? 'bg-white text-rose-600 border border-rose-200/80 hover:bg-rose-50 font-normal'
                                                                : 'bg-white text-neutral-600 hover:text-neutral-950 border border-neutral-200/80 hover:border-neutral-400 font-normal'
                                                            }`}
                                                    >
                                                        {st.label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </section>
                                </div>

                                {/* 3. BARRA STICKY DE ACCIÓN PRIMARIA ESCULTÓRICA */}
                                {nextStepAction && (
                                    <div className="px-5 sm:px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 shrink-0 flex items-center gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                                        {selectedOrder.status !== 'cancelled' && (
                                            <button
                                                type="button"
                                                onClick={() => handleStatusClick(selectedOrder.id, 'cancelled')}
                                                disabled={updatingId === selectedOrder.id}
                                                className="h-11 px-4 rounded-full bg-white border border-neutral-200/90 hover:border-rose-300 hover:text-rose-600 text-neutral-600 text-xs font-medium transition-colors shrink-0 cursor-pointer"
                                                title="Cancelar pedido y devolver inventario"
                                            >
                                                Cancelar
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            disabled={updatingId === selectedOrder.id}
                                            onClick={() => handleStatusClick(selectedOrder.id, nextStepAction.status)}
                                            className="flex-1 min-w-0 h-11 px-5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white font-medium text-[13px] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                                        >
                                            {updatingId === selectedOrder.id ? (
                                                <Loader2 size={15} className="animate-spin shrink-0" />
                                            ) : needsQuoteModal ? (
                                                <SlidersHorizontal size={14} className="shrink-0" />
                                            ) : (
                                                <CheckCircle2 size={15} strokeWidth={1.75} className="shrink-0" />
                                            )}
                                            <span className="truncate">{nextStepAction.label}</span>
                                        </button>
                                    </div>
                                )}
                            </motion.div>
                        </div>
                    )
                })()}
            </AnimatePresence>
         {/* ===================================================================== */}
            {/* MODAL EDITORIAL DE CONCILIACIÓN (MÉTODO + ENTREGA + RETENCIÓN B2B)    */}
            {/* ===================================================================== */}
            <AnimatePresence>
                {reconcileModal.isOpen && (
                    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                            onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 14 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 12 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="relative bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.2)] flex flex-col max-h-[90dvh] border border-neutral-200/70"
                        >
                            {/* Cabecera */}
                            <div className="px-6 py-5 border-b border-neutral-200/70 flex items-start justify-between gap-3 shrink-0">
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                        {reconcileModal.isManualB2BEdit ? 'Ajuste fiscal' : 'Conciliación'}
                                    </span>
                                    <h3 className="font-medium text-lg text-neutral-950 tracking-[-0.02em] mt-0.5 leading-none">
                                        {reconcileModal.isManualB2BEdit
                                            ? 'Retención de IVA'
                                            : 'Conciliar cotización'}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                                    aria-label="Cerrar"
                                    className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 flex items-center justify-center text-neutral-500 hover:text-neutral-950 transition-colors cursor-pointer shrink-0"
                                >
                                    <X size={14} strokeWidth={1.75} />
                                </button>
                            </div>

                            {/* Cuerpo */}
                            <div className="px-6 py-5 space-y-6 overflow-y-auto no-scrollbar">
                                {!reconcileModal.isManualB2BEdit && (
                                    <>
                                        {/* 1. Método de Pago Real */}
                                        <div className="space-y-2.5">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                Método de pago
                                            </label>
                                            <div className="flex flex-wrap gap-1.5">
                                                {[
                                                    'Pago Móvil',
                                                    'Transferencia',
                                                    'Zelle',
                                                    'Efectivo',
                                                    'Binance',
                                                    'Zinli',
                                                    'WallyTech',
                                                    'PayPal',
                                                    'Otro'
                                                ].map(pm => (
                                                    <button
                                                        key={pm}
                                                        type="button"
                                                        onClick={() =>
                                                            setReconcileModal(prev => ({ ...prev, method: pm }))
                                                        }
                                                        className={`h-8 px-3.5 rounded-full text-xs transition-all border cursor-pointer ${reconcileModal.method === pm
                                                            ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                                            : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-400 hover:text-neutral-950 font-normal'
                                                            }`}
                                                    >
                                                        {pm}
                                                    </button>
                                                ))}
                                            </div>

                                            {reconcileModal.method === 'Otro' && (
                                                <input
                                                    type="text"
                                                    value={reconcileModal.customMethod}
                                                    onChange={e =>
                                                        setReconcileModal(prev => ({
                                                            ...prev,
                                                            customMethod: e.target.value
                                                        }))
                                                    }
                                                    placeholder="Especificar método de pago..."
                                                    className="mt-2 w-full h-10 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-normal text-neutral-950 outline-none transition-colors"
                                                />
                                            )}
                                        </div>

                                        {/* 2. Referencia Bancaria */}
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                Referencia · Opcional
                                            </label>
                                            <input
                                                type="text"
                                                value={reconcileModal.reference}
                                                onChange={e =>
                                                    setReconcileModal(prev => ({
                                                        ...prev,
                                                        reference: e.target.value
                                                    }))
                                                }
                                                placeholder="Ej: 123456"
                                                className="w-full h-10 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs font-mono font-medium text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                            />
                                        </div>

                                        {/* 3. Modalidad de Entrega (Para Cotizaciones) */}
                                        {reconcileModal.showDeliverySection && (
                                            <div className="pt-5 border-t border-neutral-200/70 space-y-3.5">
                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                                                    Modalidad de entrega
                                                </label>
                                                <div className="grid grid-cols-3 gap-1.5">
                                                    {[
                                                        { id: 'pickup', label: 'Retiro' },
                                                        { id: 'delivery', label: 'Delivery' },
                                                        { id: 'shipping', label: 'Encomienda' }
                                                    ].map(opt => (
                                                        <button
                                                            key={opt.id}
                                                            type="button"
                                                            onClick={() =>
                                                                setReconcileModal(prev => ({
                                                                    ...prev,
                                                                    fulfillmentType: opt.id as any
                                                                }))
                                                            }
                                                            className={`h-9 rounded-full text-xs border transition-all cursor-pointer ${reconcileModal.fulfillmentType === opt.id
                                                                ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                                                : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-400 hover:text-neutral-950 font-normal'
                                                                }`}
                                                        >
                                                            {opt.label}
                                                        </button>
                                                    ))}
                                                </div>

                                                {reconcileModal.fulfillmentType === 'shipping' && (
                                                    <div className="flex gap-1.5">
                                                        {['MRW', 'Zoom', 'Tealca'].map(c => (
                                                            <button
                                                                key={c}
                                                                type="button"
                                                                onClick={() =>
                                                                    setReconcileModal(prev => ({
                                                                        ...prev,
                                                                        courier: prev.courier === c ? '' : c
                                                                    }))
                                                                }
                                                                className={`flex-1 h-8 rounded-full text-xs font-mono border transition-all cursor-pointer ${reconcileModal.courier === c
                                                                    ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                                                    : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-400'
                                                                    }`}
                                                            >
                                                                {c}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}

                                                {reconcileModal.fulfillmentType !== 'pickup' && (
                                                    <input
                                                        type="text"
                                                        value={reconcileModal.deliveryDetail}
                                                        onChange={e =>
                                                            setReconcileModal(prev => ({
                                                                ...prev,
                                                                deliveryDetail: e.target.value
                                                            }))
                                                        }
                                                        placeholder={
                                                            reconcileModal.fulfillmentType === 'shipping'
                                                                ? 'Ciudad, Estado y agencia destino...'
                                                                : 'Dirección o zona de delivery...'
                                                        }
                                                        className="w-full h-10 bg-[#FAFAFB] focus:bg-white border border-neutral-200/80 focus:border-neutral-950 rounded-xl px-3.5 text-xs text-neutral-950 outline-none transition-colors placeholder:text-neutral-400"
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Retención de IVA B2B */}
                                {(() => {
                                    const targetOrder =
                                        selectedOrder?.id === reconcileModal.orderId
                                            ? selectedOrder
                                            : orders.find(o => o.id === reconcileModal.orderId)
                                    const hasTaxes = targetOrder && Number(targetOrder.tax_amount_usd || 0) > 0
                                    if (!hasTaxes) return null

                                    const taxAmount = Number(targetOrder.tax_amount_usd)
                                    const retentionUsd = taxAmount * (reconcileModal.retentionPct / 100)
                                    const liquidUsd = Number(targetOrder.total_usd) - retentionUsd

                                    return (
                                        <div className={`${!reconcileModal.isManualB2BEdit ? 'pt-5 border-t border-neutral-200/70' : ''} space-y-4`}>
                                            <div className="flex items-center justify-between">
                                                <label className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                                                    Retención IVA · B2B
                                                </label>
                                            </div>

                                            <div className="grid grid-cols-3 gap-1.5">
                                                {[0, 75, 100].map(pct => (
                                                    <button
                                                        key={pct}
                                                        type="button"
                                                        onClick={() =>
                                                            setReconcileModal(prev => ({ ...prev, retentionPct: pct }))
                                                        }
                                                        className={`h-9 rounded-full text-xs border transition-all cursor-pointer ${reconcileModal.retentionPct === pct
                                                            ? 'bg-neutral-950 text-white border-neutral-950 font-medium'
                                                            : 'bg-white text-neutral-600 border-neutral-200/80 hover:border-neutral-400 font-normal'
                                                            }`}
                                                    >
                                                        {pct === 0 ? 'No aplica' : `${pct}%`}
                                                    </button>
                                                ))}
                                            </div>

                                            <div className="py-3.5 border-y border-neutral-200/70 space-y-2 text-xs">
                                                <div className="flex justify-between text-neutral-500">
                                                    <span>Total facturado</span>
                                                    <span className="font-mono tabular-nums">{formatUSD(targetOrder.total_usd)}</span>
                                                </div>
                                                {reconcileModal.retentionPct > 0 && (
                                                    <div className="flex justify-between text-rose-600">
                                                        <span>Retenido (crédito fiscal)</span>
                                                        <span className="font-mono tabular-nums">-{formatUSD(retentionUsd)}</span>
                                                    </div>
                                                )}
                                                <div className="flex justify-between text-sm font-medium text-neutral-950 pt-2 border-t border-neutral-100">
                                                    <span>Líquido a recibir</span>
                                                    <span className="font-mono tabular-nums">{formatUSD(liquidUsd)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })()}
                            </div>

                            {/* Footer */}
                            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 flex items-center justify-end gap-2.5 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                                <button
                                    type="button"
                                    onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                                    className="h-10 px-4 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 transition-colors cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={processReconciliation}
                                    disabled={updatingId === reconcileModal.orderId}
                                    className="h-11 px-6 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white font-medium text-[13px] active:scale-[0.97] transition-all disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    {updatingId === reconcileModal.orderId ? (
                                        <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                        <ShieldCheck size={14} strokeWidth={1.75} />
                                    )}
                                    <span>
                                        {reconcileModal.isManualB2BEdit ? 'Guardar retención' : 'Confirmar pago'}
                                    </span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ===================================================================== */}
            {/* MODAL EDITORIAL DE CONFIRMACIÓN SEGURA DE CANCELACIÓN                 */}
            {/* ===================================================================== */}
            <AnimatePresence>
                {cancelModal.isOpen && cancelModal.order && (
                    <div className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-0 sm:p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xs"
                            onClick={() => setCancelModal({ isOpen: false, order: null })}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 14 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 12 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="relative bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.2)] border border-neutral-200/70"
                        >
                            <div className="px-6 py-5 border-b border-neutral-200/70 flex items-start justify-between gap-3">
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-widest text-rose-600 block">
                                        Acción destructiva
                                    </span>
                                    <h3 className="text-lg font-medium tracking-[-0.02em] text-neutral-950 mt-0.5 leading-snug">
                                        Cancelar pedido #{cancelModal.order.order_number}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setCancelModal({ isOpen: false, order: null })}
                                    className="w-8 h-8 rounded-full border border-neutral-200/80 hover:border-neutral-950 text-neutral-500 hover:text-neutral-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                >
                                    <X size={14} strokeWidth={1.75} />
                                </button>
                            </div>

                            <div className="px-6 py-5 space-y-4">
                                <p className="text-xs text-neutral-500 leading-relaxed">
                                    El pedido de <strong className="font-medium text-neutral-950">{cancelModal.order.customer_name}</strong> se marcará como cancelado y su inventario se devolverá automáticamente al catálogo.
                                </p>

                                {cancelModal.order.fiscal_status === 'issued' && (
                                    <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/70 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                                        <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                        <span>
                                            <strong className="font-medium">Aviso SENIAT:</strong> Este pedido tiene Factura Fiscal emitida. Cancelarlo aquí solo devuelve el stock; recuerda emitir la <strong className="font-medium">Nota de Crédito (02)</strong> en el panel fiscal.
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-neutral-200/70 flex items-center justify-end gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
                                <button
                                    type="button"
                                    onClick={() => setCancelModal({ isOpen: false, order: null })}
                                    className="h-10 px-4 rounded-full text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/50 transition-colors cursor-pointer"
                                >
                                    Volver
                                </button>
                                <button
                                    type="button"
                                    disabled={updatingId === cancelModal.order.id}
                                    onClick={async () => {
                                        const targetId = cancelModal.order!.id
                                        setCancelModal({ isOpen: false, order: null })
                                        await updateStatus(targetId, 'cancelled')
                                    }}
                                    className="h-11 px-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-medium transition-all active:scale-[0.97] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {updatingId === cancelModal.order.id && (
                                        <Loader2 size={13} className="animate-spin" />
                                    )}
                                    <span>Confirmar cancelación</span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL DE CRÉDITO DE TIENDA */}
            {selectedOrder && storeId && (
                <IssueVirtualChangeModal
                    isOpen={creditModalOpen}
                    onClose={() => setCreditModalOpen(false)}
                    orderId={selectedOrder.id}
                    storeId={storeId}
                    existingCustomerId={selectedOrder.customer_id}
                    orderNumber={selectedOrder.order_number}
                    defaultAmount={vueltoMatch ? parseFloat(vueltoMatch[1]) : 0}
                    onSuccess={() => {
                        setOrders(prev =>
                            prev.map(o => (o.id === selectedOrder.id ? { ...o, vuelto_processed: true } : o))
                        )
                        setSelectedOrder(prev => (prev ? { ...prev, vuelto_processed: true } : null))
                        fetchKPIs()
                    }}
                />
            )}
            {/* 
            {/* SUITE ESCÁNER ZOOM (Protegida bajo Feature Flag hasta despliegue final)
            {ENABLE_ZOOM_LOGISTICS_SUITE && storeId && (
                <ZoomTicketScannerModal
                    isOpen={zoomScannerModal.isOpen}
                    onClose={() => setZoomScannerModal({ isOpen: false, targetOrder: null })}
                    storeId={storeId}
                    targetOrder={zoomScannerModal.targetOrder}
                    onSuccess={updates => {
                        const map = new Map(updates.map(u => [u.orderId, u.trackingNumber]))
                        setOrders(prev =>
                            prev.map(o =>
                                map.has(o.id)
                                    ? { ...o, tracking_number: map.get(o.id)!, status: 'shipped' }
                                    : o
                            )
                        )
                        if (selectedOrder && map.has(selectedOrder.id)) {
                            const newGuide = map.get(selectedOrder.id)!
                            setTrackingInput(newGuide)
                            setSelectedOrder(prev =>
                                prev ? { ...prev, tracking_number: newGuide, status: 'shipped' } : null
                            )
                        }
                        fetchKPIs()
                    }}
                />
            )}
             */}
            {/* ========================================================================= */}
            {/* MOTOR DE IMPRESION TERMICA PARA COMANDAS Y COCINA (80mm / POS-80)        */}
            {/* ========================================================================= */}
            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                    @page {
                        size: 80mm auto;
                        margin: 0mm;
                    }
                    body, html {
                        background: #ffffff !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    /* Oculta toda la interfaz de la aplicacion */
                    body * {
                        visibility: hidden !important;
                    }
                    /* Muestra unicamente el ticket de comanda */
                    #thermal-receipt, #thermal-receipt * {
                        visibility: visible !important;
                    }
                    #thermal-receipt {
                        position: absolute !important;
                        left: 0 !important;
                        top: 0 !important;
                        width: 74mm !important;
                        max-width: 74mm !important;
                        margin: 0 !important;
                        padding: 2mm 3mm !important;
                        display: block !important;
                        background: #ffffff !important;
                        color: #000000 !important;
                        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
                        font-size: 11px !important;
                        line-height: 1.25 !important;
                    }
                }
                `
            }} />

            {selectedOrder && (
                <div id="thermal-receipt" className="hidden">
                    {/* Encabezado del Comercio */}
                    <div className="text-center pb-2 border-b-2 border-black">
                        <h2 className="text-sm font-black uppercase tracking-wider">{storeSlug || 'TIENDA'}</h2>
                        <p className="text-[10px] font-bold mt-0.5">
                            {storeType === 'restaurant' ? 'COMPROBANTE DE COCINA / DESPACHO' : 'RECIBO DE DESPACHO'}
                        </p>
                    </div>

                    {/* Ficha Destacada del Pedido */}
                    <div className="text-center py-2 border-b-2 border-dashed border-black my-1">
                        <p className="text-base font-black tracking-tight">*** ORDEN #{selectedOrder.order_number} ***</p>
                        <p className="text-[10px] mt-0.5">{new Date(selectedOrder.created_at).toLocaleString('es-VE')}</p>
                    </div>

                    {/* Modalidad de Servicio (Resaltada para el personal) */}
                    <div className="py-2 border-b-2 border-black my-1 text-left">
                        {selectedOrder.fulfillment_type === 'dine_in' ? (
                            <div>
                                <p className="text-xs font-black uppercase">SERVICIO EN MESA</p>
                                <p className="text-sm font-black mt-0.5">UBICACION: MESA {selectedOrder.table_number || 'N/A'}</p>
                            </div>
                        ) : selectedOrder.fulfillment_type === 'pickup' ? (
                            <div>
                                <p className="text-xs font-black uppercase">MODALIDAD: {storeType === 'restaurant' ? 'PARA LLEVAR' : 'RETIRO PERSONAL'}</p>
                                <p className="text-[10px] font-bold">{storeType === 'restaurant' ? 'RETIRO DIRECTO EN BARRA' : 'RETIRO EN TIENDA FISICA'}</p>
                            </div>
                        ) : selectedOrder.fulfillment_type === 'shipping' ? (
                            <div>
                                <p className="text-xs font-black uppercase">MODALIDAD: ENVIO NACIONAL</p>
                                <p className="text-[10px] leading-tight mt-0.5">{selectedOrder.delivery_info?.split(' | ⚠️ ')[0] || 'Direccion no provista'}</p>
                            </div>
                        ) : (
                            <div>
                                <p className="text-xs font-black uppercase">MODALIDAD: DELIVERY LOCAL</p>
                                <p className="text-[10px] leading-tight mt-0.5">{selectedOrder.delivery_info?.split(' | ⚠️ ')[0] || 'Direccion no provista'}</p>
                            </div>
                        )}
                        <p className="text-[10px] mt-1">CLIENTE: {selectedOrder.customer_name}</p>
                        {selectedOrder.customer_phone && <p className="text-[10px]">TLF: {selectedOrder.customer_phone}</p>}
                    </div>

                    {/* Desglose de Platos (Comanda Detallada) */}
                    <div className="py-2 border-b-2 border-black my-1">
                        <p className="text-[10px] font-black uppercase pb-1 border-b border-black mb-2">PLATOS Y MODIFICADORES</p>
                        <div className="space-y-2">
                            <div className="space-y-2">
                                {groupedOrderItems.map((group, gIdx) => {
                                    if (group.type === 'combo') {
                                        return (
                                            <div key={`print-combo-${gIdx}`} className="text-left space-y-1">
                                                <p className="text-xs font-black uppercase">
                                                    [{group.quantity}x] COMBO: {group.comboName}
                                                </p>
                                                <div className="pl-2 text-[10px] space-y-0.5">
                                                    {group.items.map((sub, sIdx) => {
                                                        const isLast = sIdx === group.items.length - 1
                                                        return (
                                                            <p key={sIdx}>
                                                                {isLast ? '└' : '├'} [{sub.quantity}x] {sub.product_name} {sub.cleanVariantInfo ? `(${sub.cleanVariantInfo})` : ''}
                                                            </p>
                                                        )
                                                    })}
                                                </div>
                                            </div>
                                        )
                                    }

                                    const item = group.items[0]
                                    const hasModifiers = Array.isArray(item.modifiers_selected) && item.modifiers_selected.length > 0

                                    return (
                                        <div key={item.id} className="text-left">
                                            <div className="flex justify-between items-start font-bold">
                                                <span className="text-xs">[{item.quantity}x] {item.product_name}</span>
                                            </div>

                                            {hasModifiers && (
                                                <div className="pl-3 text-[10px] space-y-0.5 mt-0.5">
                                                    {item.modifiers_selected!.map((mod, mIdx) => (
                                                        <p key={mIdx}>+ {mod.name}</p>
                                                    ))}
                                                </div>
                                            )}

                                            {item.customer_notes && (
                                                <div className="pl-3 mt-1 font-bold text-[10px] uppercase">
                                                    <p>&gt;&gt; NOTA: &quot;{item.customer_notes}&quot;</p>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Liquidacion Financiera */}
                    <div className="py-2 border-b-2 border-dashed border-black text-right text-[10px] space-y-1">
                        <div className="flex justify-between">
                            <span>SUBTOTAL:</span>
                            <span className="font-bold">{formatUSD(selectedOrder.total_usd - (selectedOrder.tip_amount_usd || 0))}</span>
                        </div>

                        {Number(selectedOrder.tip_amount_usd || 0) > 0 && (
                            <div className="flex justify-between font-bold">
                                <span>PROPINA:</span>
                                <span>+{formatUSD(selectedOrder.tip_amount_usd)}</span>
                            </div>
                        )}

                        <div className="flex justify-between text-xs font-black pt-1 border-t border-black">
                            <span>TOTAL USD:</span>
                            <span>{formatUSD(selectedOrder.total_usd)}</span>
                        </div>

                        <div className="flex justify-between text-[10px] pt-0.5">
                            <span>TOTAL BS ({formatVES(selectedOrder.exchange_rate, false)}):</span>
                            <span className="font-bold">{formatVES(selectedOrder.total_bs || (selectedOrder.total_usd * (selectedOrder.exchange_rate || 0)))}</span>
                        </div>

                        <div className="flex justify-between pt-1 border-t border-black/40">
                            <span>METODO DE PAGO:</span>
                            <span className="font-bold uppercase">{selectedOrder.payment_method}</span>
                        </div>
                    </div>

                    {/* Pie de Comanda */}
                    <div className="text-center pt-2 text-[9px]">
                        <p className="font-bold">PREZISO POS - {storeType === 'restaurant' ? 'SISTEMA GASTRONOMICO' : 'SISTEMA COMERCIAL'}</p>
                    </div>
                </div>
            )}
        </div>

    )
}
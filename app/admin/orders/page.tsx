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
    const styles: Record<string, string> = {
        quote: 'bg-purple-50 text-purple-700 border-purple-200/60',
        pending: 'bg-amber-50 text-amber-700 border-amber-200/60',
        paid: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
        shipped: 'bg-blue-50 text-blue-700 border-blue-200/60',
        completed: 'bg-neutral-100 text-neutral-800 border-neutral-300/70',
        cancelled: 'bg-rose-50 text-rose-700 border-rose-200/60'
    }

    const labels: Record<string, string> = {
        quote: 'Cotización',
        pending: 'Pendiente',
        paid: 'Pagado',
        shipped: 'Enviado',
        completed: 'Entregado',
        cancelled: 'Cancelado'
    }

    const Icon =
        status === 'quote'
            ? FileText
            : status === 'pending'
                ? Clock
                : status === 'paid'
                    ? DollarSign
                    : status === 'shipped'
                        ? Truck
                        : status === 'cancelled'
                            ? XCircle
                            : CheckCircle2

    return (
        <span className={`inline-flex items-center justify-center gap-1.5 px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider shrink-0 ${styles[status] || styles.pending}`}>
            <Icon size={10} strokeWidth={2.75} />
            {labels[status] || status}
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
        <div className="min-h-screen bg-[#F6F6F6] pb-20 font-sans text-neutral-900 flex flex-col antialiased selection:bg-neutral-900 selection:text-white">

            {/* 🚀 HEADER CLEANLOOK */}
            <div className="bg-[#F6F6F6]/95 backdrop-blur-md border-b border-neutral-200/50 sticky top-0 z-30 px-4 md:px-8 py-4 flex justify-between items-center transition-all">
                <div className="flex items-center gap-3">
                    <Link
                        href="/admin"
                        className="w-9 h-9 bg-white rounded-lg flex items-center justify-center border border-neutral-200/50 hover:border-neutral-300 transition-colors shrink-0 shadow-xs"
                    >
                        <ArrowLeft size={16} className="text-neutral-500 hover:text-neutral-900" />
                    </Link>
                    <div>
                        <h1 className="font-bold text-base tracking-tight leading-none text-neutral-900">
                            Gestión de Pedidos
                        </h1>
                        <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mt-1 font-mono">
                            Control Operativo
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {/* 
                    {ENABLE_ZOOM_LOGISTICS_SUITE && storeType !== 'restaurant' && (
                        <>
                            <Link
                                href="/admin/orders/zoom-print"
                                className="px-3 py-2 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-200/80 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-all"
                                title="Imprimir Pre-Guías Normativas 4x6 y Planilla de Taquilla ZOOM"
                            >
                                <Printer size={13} />
                                <span className="hidden sm:inline">Pre-Guías / Manifiesto ZOOM</span>
                            </Link>
                            <button
                                type="button"
                                onClick={() => setZoomScannerModal({ isOpen: true, targetOrder: null })}
                                className="px-3 py-2 bg-neutral-950 hover:bg-black text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                title="Escanear tickets físicos de taquilla ZOOM con cámara o foto grupal IA"
                            >
                                <ScanLine size={13} />
                                <span className="hidden sm:inline">Escanear Guías ZOOM</span>
                            </button>
                        </>
                    )}
                         */}
                    <button
                        type="button"
                        onClick={() => {
                            fetchOrders(0, true)
                            fetchKPIs()
                        }}
                        className="w-9 h-9 bg-white rounded-lg flex items-center justify-center border border-neutral-200/50 hover:border-neutral-300 hover:text-neutral-900 transition-all active:scale-95 shrink-0 shadow-xs cursor-pointer"
                        title="Sincronizar pedidos"
                    >
                        <RefreshCcw size={15} className={`text-neutral-500 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            <div className="w-full max-w-[100vw] overflow-x-hidden flex-1">
                <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6 md:space-y-8">

                    {/* 🚀 KPI CARDS (Hora Caracas + Ventas Cobradas Reales) */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 w-full">
                        <div className="bg-white p-5 rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.01)] border border-neutral-200/40 min-w-0 flex flex-col justify-between">
                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-2 truncate">
                                Por Confirmar
                            </p>
                            <span className="text-2xl md:text-3xl font-bold text-amber-600 font-mono tabular-nums truncate">
                                {kpiStats.pending}
                            </span>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.01)] border border-neutral-200/40 min-w-0 flex flex-col justify-between">
                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-2 truncate">
                                Cobrado Hoy
                            </p>
                            <p className="text-2xl md:text-3xl font-bold text-neutral-900 leading-none font-mono tabular-nums truncate">
                                {formatUSD(kpiStats.salesTodayUSD)}
                            </p>
                            <p className="text-[10px] font-mono font-semibold text-neutral-400 mt-1.5 truncate">
                                {formatVES(kpiStats.salesTodayBs)}
                            </p>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.01)] border border-neutral-200/40 min-w-0 flex flex-col justify-between col-span-2 md:col-span-1">
                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-2 truncate">
                                Total Histórico
                            </p>
                            <div className="flex items-baseline gap-1.5">
                                <p className="text-2xl md:text-3xl font-bold text-neutral-900 font-mono tabular-nums truncate">
                                    {kpiStats.total}
                                </p>
                                <span className="text-[10px] text-neutral-400 font-semibold uppercase tracking-wider">
                                    Pedidos
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* 🚀 FILTROS SERVER-SIDE Y BÚSQUEDA MULTI-CAMPO */}
                    <div className="flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center w-full">
                        <div className="flex bg-neutral-100/70 p-1 rounded-lg border border-neutral-200/60 shrink-0 w-full overflow-x-auto no-scrollbar lg:w-auto max-w-full">
                            {[
                                { id: 'all', label: 'Todos' },
                                { id: 'pending', label: 'Pendientes' },
                                { id: 'quote', label: 'Cotizaciones' },
                                { id: 'paid', label: 'Pagados' },
                                { id: 'shipped', label: 'Enviados' },
                                { id: 'completed', label: 'Entregados' },
                                { id: 'cancelled', label: 'Cancelados' }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setFilterStatus(tab.id)}
                                    className={`shrink-0 px-3.5 py-1.5 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${filterStatus === tab.id
                                        ? 'bg-white text-neutral-900 shadow-xs border border-neutral-200/50'
                                        : 'text-neutral-500 hover:text-neutral-900 border border-transparent hover:bg-neutral-50/50'
                                        }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="relative group w-full lg:w-80 shrink-0">
                            <Search
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors"
                                size={15}
                            />
                            <input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Buscar por #pedido, cliente, tlf o guía..."
                                className="w-full bg-white border border-neutral-200/70 focus:border-neutral-400 rounded-xl pl-9 pr-9 py-2.5 text-xs font-medium text-neutral-900 placeholder:text-neutral-400 outline-none transition-all"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>

                    {loading && orders.length === 0 ? (
                        <div className="text-center py-20">
                            <Loader2 className="animate-spin text-neutral-300 mx-auto" size={24} />
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="text-center py-20 bg-white rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-3">
                            <div className="w-12 h-12 bg-neutral-50 border border-neutral-100 rounded-xl flex items-center justify-center mx-auto text-neutral-300">
                                <Package size={20} />
                            </div>
                            <p className="text-neutral-500 font-semibold text-xs">
                                No se encontraron pedidos en esta vista.
                            </p>
                            {(filterStatus !== 'all' || search.trim() !== '') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterStatus('all')
                                        setSearch('')
                                    }}
                                    className="text-[11px] font-bold text-neutral-900 underline cursor-pointer"
                                >
                                    Ver todos los pedidos
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* 🚀 VISTA MÓVIL (Tarjetas Cleanlook con Resolución Logística Exacta) */}
                            <div className="md:hidden space-y-3 w-full">
                                {filteredOrders.map(order => {
                                    const fulfillment = resolveOrderFulfillment(order)
                                    const courierBrand = resolveCourierBrand(order)

                                    return (
                                        <div
                                            key={order.id}
                                            onClick={() => openDrawer(order)}
                                            className="bg-white rounded-xl border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)] hover:border-neutral-300 p-4.5 active:bg-neutral-50 transition-all cursor-pointer w-full relative"
                                        >
                                            <div className="flex justify-between items-start mb-3">
                                                <div className="min-w-0 pr-2">
                                                    <p className="text-xs font-bold text-neutral-900 truncate font-mono">
                                                        #{order.order_number}
                                                    </p>
                                                    <p className="text-[10px] text-neutral-400 font-mono truncate mb-2">
                                                        {new Date(order.created_at).toLocaleDateString('es-VE')}
                                                    </p>

                                                    <div className="flex gap-1.5 flex-wrap">
                                                        {order.is_quote ? (
                                                            <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-100/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                Cotización
                                                            </span>
                                                        ) : order.source === 'quick_link' ? (
                                                            <span className="px-1.5 py-0.5 bg-neutral-950 text-white border border-neutral-800 text-[8px] font-semibold uppercase tracking-wider rounded font-mono inline-flex items-center gap-1 shadow-2xs">
                                                                <Zap size={8} className="fill-current text-emerald-400" /> Cobro Rápido
                                                            </span>
                                                        ) : order.source === 'pos' ? (
                                                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-100/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                POS
                                                            </span>
                                                        ) : (
                                                            <span className="px-1.5 py-0.5 bg-neutral-100 text-neutral-600 border border-neutral-200/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                Web
                                                            </span>
                                                        )}

                                                        {fulfillment === 'dine_in' ? (
                                                            <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200/20 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                Mesa {order.table_number || 'N/A'}
                                                            </span>
                                                        ) : fulfillment === 'pickup' ? (
                                                            <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200/20 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                {storeType === 'restaurant' ? 'Para Llevar' : 'Retiro Local'}
                                                            </span>
                                                        ) : fulfillment === 'shipping' ? (
                                                            <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200/20 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                {courierBrand ? `Envío ${courierBrand}` : 'Envío Nacional'}
                                                            </span>
                                                        ) : (
                                                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200/20 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                Delivery
                                                            </span>
                                                        )}

                                                        {order.payment_method && !order.payment_method.includes(',') && (
                                                            <span className="px-1.5 py-0.5 bg-neutral-50 text-neutral-500 border border-neutral-200/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                {order.payment_method}
                                                            </span>
                                                        )}

                                                        {order.delivery_info?.includes('⚠️ VUELTO VIRTUAL') &&
                                                            (order.vuelto_processed ? (
                                                                <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                    Vuelto Otorgado
                                                                </span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-100/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                    Vuelto Pendiente
                                                                </span>
                                                            ))}
                                                        {order.fiscal_status === 'issued' && (
                                                            <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                Fiscal SENIAT
                                                            </span>
                                                        )}
                                                        {(order.fiscal_status === 'credit_note_full' || order.fiscal_status === 'credit_note_partial') && (
                                                            <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200/60 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                Nota Crédito
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    {isEditableQuote(order) && (
                                                        <Link
                                                            href={`/admin/pos?edit_quote=${order.id}`}
                                                            onClick={e => e.stopPropagation()}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-neutral-100 text-neutral-700 hover:text-neutral-950 border border-neutral-200/80 rounded text-[9px] font-bold uppercase tracking-wider transition-all shadow-2xs active:scale-95"
                                                            title="Editar cotización en POS"
                                                        >
                                                            <PenSquare size={10} strokeWidth={2.5} />
                                                            <span>Editar</span>
                                                        </Link>
                                                    )}
                                                    <StatusBadge status={order.status} />
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between">
                                                <p className="font-semibold text-xs text-neutral-900 truncate pr-4">
                                                    {order.customer_name}
                                                </p>
                                            </div>

                                            <div className="flex justify-between items-end mt-3 border-t border-neutral-100/60 pt-3">
                                                <div className="text-right shrink-0 ml-auto">
                                                    <p className="font-bold text-base flex items-center justify-end gap-1.5 leading-none font-mono tabular-nums">
                                                        {Number(order.iva_retention_usd || 0) > 0 ? (
                                                            <span className="text-emerald-700">
                                                                {formatUSD(order.liquid_amount_usd)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-neutral-900">
                                                                {formatUSD(order.total_usd)}
                                                            </span>
                                                        )}
                                                        <span className="text-[8px] text-neutral-400 px-1 py-0.5 font-sans font-semibold">
                                                            {order.currency_type === 'eur' ? 'EUR' : 'USD'}
                                                        </span>
                                                    </p>
                                                    {Number(order.iva_retention_usd || 0) > 0 && (
                                                        <p className="text-[9px] text-rose-600 font-semibold mt-1 text-right font-mono">
                                                            Retenido: -{formatUSD(order.iva_retention_usd)}
                                                        </p>
                                                    )}
                                                    <p className="text-[10px] text-neutral-400 font-mono mt-1 text-right">
                                                        {formatVES(getBsAmount(order))}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            {/* 🚀 VISTA DESKTOP (Tabla Ejecutiva) */}
                            <div className="hidden md:block bg-white rounded-xl overflow-hidden w-full max-w-full border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)]">
                                <div className="overflow-x-auto w-full">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-neutral-50/50 border-b border-neutral-200/50 text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                                            <tr>
                                                <th className="px-6 py-3.5">Pedido</th>
                                                <th className="px-6 py-3.5">Fecha</th>
                                                <th className="px-6 py-3.5">Cliente</th>
                                                <th className="px-6 py-3.5">Estado</th>
                                                <th className="px-6 py-3.5 text-right">Total Facturado</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100">
                                            {filteredOrders.map(order => {
                                                const fulfillment = resolveOrderFulfillment(order)
                                                const courierBrand = resolveCourierBrand(order)

                                                return (
                                                    <tr
                                                        key={order.id}
                                                        onClick={() => openDrawer(order)}
                                                        className="hover:bg-neutral-50/40 transition-colors cursor-pointer group"
                                                    >
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <span className="font-bold text-xs font-mono text-neutral-900 group-hover:text-black transition-colors block mb-2">
                                                                #{order.order_number}
                                                            </span>
                                                            <div className="flex gap-1.5 flex-wrap max-w-52">
                                                                {order.is_quote ? (
                                                                    <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-100/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                        Cotización
                                                                    </span>
                                                                ) : order.source === 'quick_link' ? (
                                                                    <span className="px-1.5 py-0.5 bg-neutral-950 text-white border border-neutral-800 text-[8px] font-semibold uppercase tracking-wider rounded font-mono inline-flex items-center gap-1 shadow-2xs">
                                                                        <Zap size={8} className="fill-current text-emerald-400" /> Cobro Rápido
                                                                    </span>
                                                                ) : order.source === 'pos' ? (
                                                                    <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-100/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                        POS
                                                                    </span>
                                                                ) : (
                                                                    <span className="px-1.5 py-0.5 bg-neutral-100 text-neutral-600 border border-neutral-200/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                        Web
                                                                    </span>
                                                                )}

                                                                <span className="px-1.5 py-0.5 bg-neutral-50 text-neutral-500 border border-neutral-200/40 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                    {fulfillment === 'dine_in'
                                                                        ? `Mesa ${order.table_number || 'N/A'}`
                                                                        : fulfillment === 'pickup'
                                                                            ? 'Retiro'
                                                                            : fulfillment === 'delivery'
                                                                                ? 'Delivery'
                                                                                : courierBrand || 'Envío'}
                                                                </span>

                                                                {order.payment_method && !order.payment_method.includes(',') && (
                                                                    <span className="px-1.5 py-0.5 bg-neutral-50 text-neutral-500 border border-neutral-200/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                        {order.payment_method}
                                                                    </span>
                                                                )}

                                                                {order.delivery_info?.includes('⚠️ VUELTO VIRTUAL') &&
                                                                    (order.vuelto_processed ? (
                                                                        <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                            Vuelto Otorgado
                                                                        </span>
                                                                    ) : (
                                                                        <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-100/20 text-[8px] font-semibold uppercase tracking-wider rounded font-mono">
                                                                            Vuelto Pendiente
                                                                        </span>
                                                                    ))}
                                                                {order.fiscal_status === 'issued' && (
                                                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                        Fiscal SENIAT
                                                                    </span>
                                                                )}
                                                                {(order.fiscal_status === 'credit_note_full' || order.fiscal_status === 'credit_note_partial') && (
                                                                    <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200/60 text-[8px] font-bold uppercase tracking-wider rounded font-mono">
                                                                        Nota Crédito
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap font-mono text-neutral-500 text-[11px]">
                                                            {new Date(order.created_at).toLocaleDateString('es-VE')}
                                                        </td>
                                                        <td className="px-6 py-4 min-w-50">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="font-semibold text-xs text-neutral-900 truncate block">
                                                                    {order.customer_name}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="inline-flex items-center gap-2">
                                                                <StatusBadge status={order.status} />
                                                                {isEditableQuote(order) && (
                                                                    <Link
                                                                        href={`/admin/pos?edit_quote=${order.id}`}
                                                                        onClick={e => e.stopPropagation()}
                                                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-neutral-100 text-neutral-700 hover:text-neutral-950 border border-neutral-200/80 rounded text-[9px] font-bold uppercase tracking-wider transition-all shadow-2xs active:scale-95"
                                                                        title="Editar cotización en POS"
                                                                    >
                                                                        <PenSquare size={10} strokeWidth={2.5} />
                                                                        <span>Editar</span>
                                                                    </Link>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap text-right">
                                                            <p className="font-bold text-sm font-mono tabular-nums flex items-center justify-end gap-1.5">
                                                                {Number(order.iva_retention_usd || 0) > 0 ? (
                                                                    <>
                                                                        <span className="text-neutral-300 line-through text-[10px]">
                                                                            {formatUSD(order.total_usd)}
                                                                        </span>
                                                                        <span className="text-emerald-700">
                                                                            {formatUSD(order.liquid_amount_usd)}
                                                                        </span>
                                                                    </>
                                                                ) : (
                                                                    <span className="text-neutral-900">
                                                                        {formatUSD(order.total_usd)}
                                                                    </span>
                                                                )}
                                                                <span className="text-[8px] text-neutral-400 px-1 py-0.5 rounded font-sans font-semibold">
                                                                    {order.currency_type === 'eur' ? 'EUR' : 'USD'}
                                                                </span>
                                                            </p>
                                                            {Number(order.iva_retention_usd || 0) > 0 && (
                                                                <p className="text-[9px] text-rose-600 font-semibold mt-0.5 text-right font-mono">
                                                                    Retenido: -{formatUSD(order.iva_retention_usd)}
                                                                </p>
                                                            )}
                                                            <p className="text-[10px] font-mono text-neutral-400 mt-1">
                                                                {formatVES(getBsAmount(order))}
                                                            </p>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 🚀 CARGAR MÁS PEDIDOS (Funciona en Todas las Pestañas y Búsquedas) */}
                            {hasMore && (
                                <div className="flex justify-center pt-6 pb-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextPage = page + 1
                                            setPage(nextPage)
                                            fetchOrders(nextPage)
                                        }}
                                        disabled={loadingMore}
                                        className="bg-white shadow-xs border border-neutral-200/70 text-neutral-700 font-semibold text-[11px] uppercase tracking-wider px-6 py-2.5 rounded-lg hover:bg-neutral-50 hover:text-neutral-900 transition-all flex items-center gap-2 shrink-0 active:scale-95 cursor-pointer"
                                    >
                                        {loadingMore ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <ArrowLeft size={14} className="-rotate-90" />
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
            {/* SLIDE-OVER DRAWER CON BARRA STICKY DE ACCIÓN PRIMARIA 1-CLIC          */}
            {/* ===================================================================== */}
            <AnimatePresence>
                {isDrawerOpen && selectedOrder && (() => {
                    const effectiveFulfillment = resolveOrderFulfillment(selectedOrder)
                    const courierBrand = resolveCourierBrand(selectedOrder)
                    const isQuoteOrder = selectedOrder.status === 'quote'
                    const needsQuoteModal = isQuoteOrder || !hasConfirmedPaymentMethod(selectedOrder)

                    // Determina la acción lógica siguiente según estado y modalidad
                    const nextStepAction: { label: string; status: string } | null =
                        selectedOrder.status === 'quote'
                            ? { label: 'Conciliar Pago y Convertir', status: 'paid' }
                            : selectedOrder.status === 'pending'
                                ? { label: 'Confirmar Pago Recibido', status: 'paid' }
                                : selectedOrder.status === 'paid'
                                    ? effectiveFulfillment === 'pickup' || effectiveFulfillment === 'dine_in'
                                        ? { label: 'Marcar como Entregado', status: 'completed' }
                                        : { label: 'Marcar como Enviado', status: 'shipped' }
                                    : selectedOrder.status === 'shipped'
                                        ? { label: 'Marcar como Entregado', status: 'completed' }
                                        : null

                    return (
                        <div className="fixed inset-0 z-[100] flex justify-end">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 bg-neutral-900/30 backdrop-blur-xs"
                                onClick={() => setIsDrawerOpen(false)}
                            />

                            <motion.div
                                initial={{ x: '100%' }}
                                animate={{ x: 0 }}
                                exit={{ x: '100%' }}
                                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                                className="relative w-full md:w-[480px] bg-[#FAFAFC] h-full flex flex-col shadow-2xl border-l border-neutral-200/50"
                            >
                                {/* Header del Drawer */}
                                <div className="p-5 md:p-6 border-b border-neutral-200/50 flex justify-between items-center bg-white shrink-0">
                                    <div className="min-w-0 pr-4 space-y-1">
                                        <div className="flex items-center gap-3">
                                            <h2 className="text-lg font-bold text-neutral-900 truncate font-mono tracking-tight">
                                                #{selectedOrder.order_number}
                                            </h2>
                                            <StatusBadge status={selectedOrder.status} />
                                        </div>
                                        <p className="text-[11px] font-mono text-neutral-400 font-medium">
                                            {new Date(selectedOrder.created_at).toLocaleString('es-VE')}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setIsDrawerOpen(false)}
                                        className="p-1.5 bg-neutral-50 rounded-full hover:bg-neutral-100 hover:text-neutral-900 text-neutral-400 transition-colors shrink-0 shadow-xs border border-neutral-200/50 active:scale-95 cursor-pointer"
                                    >
                                        <XCircle size={18} strokeWidth={2} />
                                    </button>
                                </div>

                                {/* Cuerpo Scrolleable */}
                                <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-6 no-scrollbar">

                                    {/* Tarjeta de Documento y Enlaces */}
                                    <div className="p-4 bg-white border border-neutral-200/50 rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.01)] flex flex-col gap-3.5">
                                        <div className="flex items-center gap-3.5">
                                            <div className="w-10 h-10 bg-neutral-50 border border-neutral-100 rounded-lg flex items-center justify-center shrink-0">
                                                {selectedOrder.status === 'pending' ? (
                                                    <Clock size={18} className="text-amber-500" />
                                                ) : (
                                                    <FileText size={18} className="text-neutral-700" />
                                                )}
                                            </div>
                                            <div className="space-y-0.5">
                                                <p className="text-[10px] font-bold text-neutral-900 uppercase tracking-wider leading-none">
                                                    {selectedOrder.status === 'quote'
                                                        ? 'Presupuesto Activo'
                                                        : selectedOrder.source === 'quick_link'
                                                            ? 'Cobro Rápido (Enlace Directo)'
                                                            : selectedOrder.status === 'pending'
                                                                ? 'Pago por Confirmar'
                                                                : (selectedOrder as any).document_type === 'invoice'
                                                                    ? 'Factura Comercial'
                                                                    : 'Nota de Entrega'}
                                                </p>
                                                <p className="text-[11px] text-neutral-500 font-medium leading-tight">
                                                    {selectedOrder.status === 'quote'
                                                        ? 'Comparte el enlace o concilia el pago abajo.'
                                                        : selectedOrder.status === 'pending'
                                                            ? hasConfirmedPaymentMethod(selectedOrder)
                                                                ? `Cliente reportó pago vía ${selectedOrder.payment_method}.`
                                                                : 'Especifica el método de pago para aprobar.'
                                                            : 'Documento confirmado y contabilizado en caja.'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <div className="flex gap-2">
                                                {isEditableQuote(selectedOrder) && (
                                                    <Link
                                                        href={`/admin/pos?edit_quote=${selectedOrder.id}`}
                                                        className="flex-1 py-2 bg-white border border-neutral-200/70 text-neutral-900 rounded-lg text-[10px] font-semibold uppercase tracking-wider hover:bg-neutral-50 transition-all flex items-center justify-center gap-1.5 shadow-xs active:scale-95"
                                                    >
                                                        <PenSquare size={13} strokeWidth={2.2} /> Editar
                                                    </Link>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={e => handleCopyQuote(e, selectedOrder.id)}
                                                    className="flex-1 py-2 bg-white border border-neutral-200/60 rounded-lg text-[10px] font-semibold uppercase tracking-wider hover:bg-neutral-50 transition-all flex items-center justify-center gap-1.5 text-neutral-700 active:scale-95 shadow-xs cursor-pointer"
                                                >
                                                    {copiedQuote === selectedOrder.id ? (
                                                        <Check size={14} className="text-emerald-500" />
                                                    ) : (
                                                        <Copy size={14} />
                                                    )}
                                                    <span>Copiar Link</span>
                                                </button>
                                                <a
                                                    href={getQuoteLink(selectedOrder.id)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex-1 py-2 bg-white border border-neutral-200/60 text-neutral-900 rounded-lg text-[10px] font-semibold uppercase tracking-wider hover:bg-neutral-50 transition-all flex items-center justify-center gap-1.5 shadow-xs active:scale-95"
                                                >
                                                    <span>Ver PDF</span>
                                                    <ArrowUpRight size={14} />
                                                </a>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => window.print()}
                                                className="w-full py-2 bg-neutral-100 hover:bg-neutral-200/80 text-neutral-800 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                                            >
                                                <PrinterCheck size={14} strokeWidth={2.2} />
                                                <span>
                                                    {storeType === 'restaurant'
                                                        ? 'Imprimir Comanda Térmica (80mm)'
                                                        : 'Imprimir Ticket de Despacho (80mm)'}
                                                </span>
                                            </button>
                                        </div>
                                    </div>

                                    {storeId && (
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
                                    )}

                                    {/* Desglose de Pagos */}
                                    {selectedOrder.status !== 'quote' && (
                                        <div className="space-y-2.5">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                                                    Desglose de Pagos
                                                </p>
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
                                                            className="text-[10px] font-semibold text-neutral-500 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                                                        >
                                                            {Number(selectedOrder.tax_amount_usd || 0) > 0
                                                                ? 'Retención IVA (B2B)'
                                                                : 'Editar método'}
                                                        </button>
                                                    )}
                                            </div>

                                            {selectedOrder.split_payments && selectedOrder.split_payments.length > 0 ? (
                                                <div className="grid grid-cols-1 gap-2">
                                                    {selectedOrder.split_payments.map((payment: any, index: number) => (
                                                        <div
                                                            key={index}
                                                            className="bg-white rounded-lg p-2.5 border border-neutral-200/50 shadow-[0_1px_2px_rgba(0,0,0,0.01)] flex items-center justify-between gap-3"
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <div className="w-9 h-9 bg-neutral-50 border border-neutral-100 rounded-md flex items-center justify-center shrink-0 overflow-hidden">
                                                                    {payment.receipt_url && payment.receipt_url.startsWith('http') ? (
                                                                        <Image
                                                                            src={getOptimizedUrl(payment.receipt_url)}
                                                                            alt="Comprobante"
                                                                            width={80}
                                                                            height={80}
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                    ) : (
                                                                        <DollarSign
                                                                            size={14}
                                                                            className="text-neutral-400"
                                                                            strokeWidth={2.5}
                                                                        />
                                                                    )}
                                                                </div>
                                                                <div className="flex flex-col min-w-0 space-y-0.5">
                                                                    <p className="font-semibold text-xs text-neutral-900 truncate tracking-tight">
                                                                        {payment.method}
                                                                        {payment.reference ? ` · Ref #${payment.reference}` : ''}
                                                                    </p>
                                                                    <p className="text-[10px] font-mono text-neutral-500 uppercase">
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
                                                                    className="shrink-0 p-1.5 bg-white text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border border-emerald-100/50 rounded-md transition-colors flex items-center gap-1 px-2.5 shadow-xs"
                                                                >
                                                                    <ArrowUpRight size={12} />{' '}
                                                                    <span className="text-[9px] font-bold uppercase tracking-wider hidden sm:block">
                                                                        Ver
                                                                    </span>
                                                                </a>
                                                            ) : payment.receipt_url === 'Vuelto Virtual (Sistema)' ? (
                                                                <span className="shrink-0 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-100/40 rounded text-[8px] font-bold uppercase tracking-wider flex items-center gap-1">
                                                                    <Check size={10} /> Validado
                                                                </span>
                                                            ) : (
                                                                <span className="text-[9px] font-semibold text-neutral-400 uppercase tracking-wider px-2 bg-neutral-50 rounded py-1 border border-neutral-200/50">
                                                                    Sin Capture
                                                                </span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : selectedOrder.receipt_url ? (
                                                <div className="bg-white rounded-lg p-2.5 border border-neutral-200/50 shadow-[0_1px_2px_rgba(0,0,0,0.01)] flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 overflow-hidden">
                                                        <div className="w-10 h-10 bg-neutral-50 rounded-md overflow-hidden shrink-0 border border-neutral-100">
                                                            <Image
                                                                src={getOptimizedUrl(selectedOrder.receipt_url)}
                                                                alt="Comprobante"
                                                                width={80}
                                                                height={80}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                        <div className="min-w-0 space-y-0.5">
                                                            <p className="text-xs font-semibold text-neutral-900 truncate">
                                                                {selectedOrder.payment_method}
                                                            </p>
                                                            <p className="text-[9px] font-medium text-neutral-400 uppercase tracking-wider">
                                                                Pago Único
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <a
                                                        href={selectedOrder.receipt_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="p-2 bg-white text-neutral-600 hover:text-neutral-900 border border-neutral-200/50 hover:bg-neutral-50 rounded-md mr-1 transition-colors shrink-0 shadow-xs"
                                                    >
                                                        <ArrowUpRight size={14} strokeWidth={2.5} />
                                                    </a>
                                                </div>
                                            ) : selectedOrder.payment_method ? (
                                                <div className="bg-white rounded-lg p-3 border border-neutral-200/50 flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <DollarSign size={14} className="text-neutral-500" />
                                                        <span className="text-xs font-semibold text-neutral-900">
                                                            {selectedOrder.payment_method}
                                                        </span>
                                                    </div>
                                                    <span className="text-[9px] font-mono font-semibold text-neutral-400 uppercase">
                                                        Sin capture adjunto
                                                    </span>
                                                </div>
                                            ) : (
                                                <div className="bg-neutral-50/50 border border-neutral-200/50 border-dashed rounded-lg p-4 flex flex-col items-center justify-center text-neutral-400">
                                                    <Clock size={16} className="mb-1.5 opacity-50" />
                                                    <p className="text-[9px] font-semibold uppercase tracking-wider text-center">
                                                        Sin método de pago registrado
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Resumen Financiero y Cliente */}
                                    <div
                                        className={`flex justify-between items-start pt-5 border-t border-neutral-200/50 ${selectedOrder.status === 'quote' ? 'mt-2' : ''
                                            }`}
                                    >
                                        <div className="min-w-0 pr-4 space-y-1">
                                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                                                Cliente
                                            </p>
                                            <p className="font-bold text-sm text-neutral-900 wrap-break-word">
                                                {selectedOrder.customer_name}
                                            </p>
                                            {selectedOrder.customer_dni && (
                                                <p className="text-[10px] font-mono text-neutral-500">
                                                    CI/RIF: {selectedOrder.customer_dni}
                                                </p>
                                            )}
                                            {selectedOrder.customer_phone && (
                                                <a
                                                    href={`https://wa.me/${selectedOrder.customer_phone.replace(/\D/g, '')}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 mt-1.5 w-fit bg-emerald-50 border border-emerald-100/40 px-2 py-1 rounded truncate transition-colors"
                                                >
                                                    <WhatsAppIcon size={12} className="shrink-0 fill-current" />
                                                    <span className="truncate font-mono">
                                                        {selectedOrder.customer_phone}
                                                    </span>
                                                </a>
                                            )}
                                        </div>

                                        <div className="text-right shrink-0">
                                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-1">
                                                Total Facturado
                                            </p>
                                            <p
                                                className={`font-bold text-xl leading-none font-mono tabular-nums ${Number(selectedOrder?.iva_retention_usd || 0) > 0
                                                    ? 'text-neutral-400 line-through'
                                                    : 'text-neutral-900'
                                                    }`}
                                            >
                                                {formatUSD(selectedOrder?.total_usd)}
                                            </p>

                                            {Number(selectedOrder?.tip_amount_usd || 0) > 0 && (
                                                <div className="mt-1.5 mb-1.5 flex flex-col items-end">
                                                    <div className="flex items-center gap-2 text-[10px]">
                                                        <span className="text-neutral-400 uppercase tracking-wider font-semibold">
                                                            Propina:
                                                        </span>
                                                        <span className="font-mono font-bold text-emerald-600">
                                                            +{formatUSD(selectedOrder?.tip_amount_usd)}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}

                                            {Number(selectedOrder?.iva_retention_usd || 0) > 0 && (
                                                <div className="mt-2 text-right">
                                                    <p className="text-[9px] font-semibold text-rose-500 uppercase tracking-wider mb-0.5">
                                                        Retenido ({selectedOrder?.iva_retention_pct}%)
                                                    </p>
                                                    <p className="font-bold text-xs text-rose-600 leading-none font-mono">
                                                        -{formatUSD(selectedOrder?.iva_retention_usd)}
                                                    </p>

                                                    <p className="text-[9px] font-semibold text-emerald-600 uppercase tracking-wider mt-2 mb-0.5">
                                                        Líquido a cobrar
                                                    </p>
                                                    <p className="font-bold text-xl text-emerald-700 leading-none font-mono tabular-nums">
                                                        {formatUSD(selectedOrder?.liquid_amount_usd)}
                                                    </p>
                                                </div>
                                            )}

                                            <p className="text-[10px] font-mono font-medium text-neutral-400 mt-1.5 text-right">
                                                {formatVES(getBsAmount(selectedOrder || {}))}
                                            </p>
                                        </div>
                                    </div>

                                    {/* MODALIDAD DE ENTREGA OMNICANAL ADAPTATIVA */}
                                    <div className="bg-white rounded-xl p-5 space-y-4 border border-neutral-200/50 shadow-[0_1px_3px_rgba(0,0,0,0.01)]">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                                                    {effectiveFulfillment === 'dine_in'
                                                        ? 'Servicio en Sala'
                                                        : effectiveFulfillment === 'pickup'
                                                            ? storeType === 'restaurant'
                                                                ? 'Para Llevar'
                                                                : 'Retiro Personal'
                                                            : effectiveFulfillment === 'shipping'
                                                                ? `Envío Nacional${courierBrand ? ` (${courierBrand})` : ''}`
                                                                : 'Delivery Local'}
                                                </p>
                                            </div>

                                            <div className="flex items-start gap-3 bg-neutral-50/50 p-3.5 rounded-lg border border-neutral-200/50">
                                                <div className="p-2 bg-white rounded-md border border-neutral-200 shadow-xs shrink-0 text-neutral-700">
                                                    {effectiveFulfillment === 'dine_in' ? (
                                                        <MapPin size={16} />
                                                    ) : effectiveFulfillment === 'pickup' ? (
                                                        <Store size={16} />
                                                    ) : (
                                                        <Truck size={16} />
                                                    )}
                                                </div>

                                                <div className="text-xs font-medium text-neutral-700 leading-snug flex-1 wrap-break-word">
                                                    {effectiveFulfillment === 'dine_in' ? (
                                                        <div className="flex flex-col gap-0.5">
                                                            <span className="font-black text-neutral-900 uppercase tracking-wide">
                                                                Comer en el Local
                                                            </span>
                                                            <span className="text-[11px] text-neutral-500">
                                                                Llevar a:{' '}
                                                                <strong className="text-neutral-900 font-mono text-xs">
                                                                    Mesa {selectedOrder.table_number || 'Sin indicar'}
                                                                </strong>
                                                            </span>
                                                        </div>
                                                    ) : effectiveFulfillment === 'pickup' ? (
                                                        <div className="flex flex-col gap-0.5">
                                                            <span className="font-black text-neutral-900 uppercase tracking-wide">
                                                                {storeType === 'restaurant'
                                                                    ? 'Retiro en Barra'
                                                                    : 'Retiro en Tienda Física'}
                                                            </span>
                                                            <span className="text-[11px] text-neutral-500">
                                                                {selectedOrder.delivery_info?.split(' | ⚠️ ')[0] ||
                                                                    'El cliente retirará su pedido personalmente.'}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <p className="mt-0.5">
                                                            {selectedOrder.delivery_info?.split(' | ⚠️ ')[0] ||
                                                                'Detalles por confirmar'}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Aviso WhatsApp 1-Clic Contextual para Retiro y Delivery Local */}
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
                                                    className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 border border-emerald-200/70 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                                                >
                                                    <WhatsAppIcon size={12} className="fill-current" />
                                                    <span>
                                                        {effectiveFulfillment === 'pickup'
                                                            ? 'Avisar que ya está listo para retirar'
                                                            : 'Avisar que el delivery va en camino'}
                                                    </span>
                                                </a>
                                            )}

                                        {/* Centro de Despacho para Envíos Nacionales */}
                                        {effectiveFulfillment === 'shipping' && (() => {
                                            const savedTracking = (selectedOrder.tracking_number || '').trim()
                                            const draftTracking = trackingInput.trim()
                                            const hasTrackingChanged =
                                                draftTracking.length > 0 && draftTracking !== savedTracking
                                            const targetStatusOnSave =
                                                selectedOrder.status === 'completed' ? 'completed' : 'shipped'

                                            return (
                                                <div className="pt-3 border-t border-neutral-100 space-y-3">

                                                    {/* {ENABLE_ZOOM_LOGISTICS_SUITE && courierBrand === 'Zoom' && (
                                                        <div className="flex flex-wrap gap-2">
                                                            <Link
                                                                href={`/admin/orders/zoom-print?orders=${selectedOrder.id}`}
                                                                className="flex-1 py-2 px-3 bg-neutral-100 hover:bg-neutral-200/80 text-neutral-900 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                                                            >
                                                                <Printer size={13} />
                                                                <span>Pre-Guía ZOOM 4x6&quot;</span>
                                                            </Link>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setZoomScannerModal({
                                                                        isOpen: true,
                                                                        targetOrder: selectedOrder
                                                                    })
                                                                }
                                                                className="flex-1 py-2 px-3 bg-neutral-950 hover:bg-black text-white rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                                            >
                                                                <ScanLine size={13} />
                                                                <span>Escanear Ticket ZOOM</span>
                                                            </button>
                                                        </div>
                                                    )}
*/}
                                                    {/* Modo Lectura de Guía Guardada (Con botón Editar explícito) */}
                                                    {savedTracking && !isEditingTracking ? (
                                                        <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200/80 space-y-3">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="flex flex-col min-w-0">
                                                                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                                                        Guía {courierBrand || 'Envío'}
                                                                    </span>
                                                                    <span className="text-xs font-mono font-bold text-neutral-950 truncate mt-0.5">
                                                                        #{savedTracking}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                    {/* Etiqueta gris suave con letras negras */}
                                                                    <span className="px-2 py-0.5 rounded bg-neutral-200/80 border border-neutral-300/60 text-neutral-900 font-mono text-[9px] font-bold uppercase tracking-wider">
                                                                        {selectedOrder.shipping_details?.zoom_tracking?.currentStatus ||
                                                                            'Despachado'}
                                                                    </span>

                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setTrackingInput(savedTracking)
                                                                            setIsEditingTracking(true)
                                                                        }}
                                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-800 text-[10px] font-semibold transition-colors cursor-pointer active:scale-95"
                                                                        title="Editar número de guía"
                                                                    >
                                                                        <PenSquare size={11} />
                                                                        <span>Editar</span>
                                                                    </button>
                                                                    {/* ENABLE_ZOOM_LOGISTICS_SUITE && courierBrand === 'Zoom' && (
    <button
        type="button"
        onClick={() =>
            handleSyncSingleZoomTracking(
                selectedOrder.id
            )
        }
        disabled={
            syncingZoomTrackingId ===
            selectedOrder.id
        }
        className="p-1.5 bg-white border border-neutral-200 text-neutral-800 rounded-md hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
        title="Consultar estatus actual en ZOOMTrack"
    >
        <RefreshCcw
            size={12}
            className={
                syncingZoomTrackingId ===
                    selectedOrder.id
                    ? 'animate-spin'
                    : ''
            }
        />
    </button>
) */}
                                                                </div>
                                                            </div>

                                                            {/* Botón Transparente, Borde Negro, Texto e Ícono Negros + Descripción Clara */}
                                                            {selectedOrder.customer_phone && (
                                                                <div className="space-y-1.5">
                                                                    <a
                                                                        href={`https://wa.me/${selectedOrder.customer_phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                                                            `¡Hola ${selectedOrder.customer_name}! Tu pedido #${selectedOrder.order_number} fue enviado${courierBrand ? ` por *${courierBrand}*` : ''}.\n\n*N° de Guía:* ${savedTracking}`
                                                                        )}`}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="w-full py-2.5 px-3.5 bg-transparent hover:bg-neutral-950/[0.04] text-neutral-950 border border-neutral-950 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                                                                    >
                                                                        <WhatsAppIcon
                                                                            size={14}
                                                                            className="shrink-0 fill-current text-neutral-950"
                                                                        />
                                                                        <span className="truncate">
                                                                            Enviar guía al cliente por WhatsApp
                                                                        </span>
                                                                    </a>
                                                                    <p className="text-[10px] text-neutral-500 text-center leading-snug">
                                                                        Abre WhatsApp con el mensaje listo y el N° de guía para que tu cliente rastree su paquete.
                                                                    </p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        /* Modo Ingreso o Edición de Guía (Guardar se desactiva si no hay cambios) */
                                                        <div className="space-y-1.5">
                                                            <div className="flex items-center gap-1.5">
                                                                <input
                                                                    type="text"
                                                                    value={trackingInput}
                                                                    onChange={e => setTrackingInput(e.target.value)}
                                                                    placeholder={
                                                                        courierBrand
                                                                            ? `N° Guía ${courierBrand}...`
                                                                            : 'N° de Guía / Tracking...'
                                                                    }
                                                                    className="flex-1 min-w-0 bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-neutral-900 outline-none focus:bg-white focus:border-neutral-900 transition-colors"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        updateStatus(
                                                                            selectedOrder.id,
                                                                            targetStatusOnSave,
                                                                            draftTracking
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        !hasTrackingChanged ||
                                                                        updatingId === selectedOrder.id
                                                                    }
                                                                    className="px-3.5 py-2 bg-neutral-950 hover:bg-black text-white rounded-lg text-[10px] font-bold uppercase tracking-wider disabled:bg-neutral-200 disabled:text-neutral-400 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                                                                >
                                                                    {updatingId === selectedOrder.id
                                                                        ? 'Guardando...'
                                                                        : 'Guardar'}
                                                                </button>
                                                                {savedTracking && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setTrackingInput(savedTracking)
                                                                            setIsEditingTracking(false)
                                                                        }}
                                                                        className="p-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-500 hover:text-neutral-900 shrink-0 cursor-pointer"
                                                                        title="Cancelar edición"
                                                                    >
                                                                        <X size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })()}

                                        {/* ALERTA INTELIGENTE DE VUELTO VIRTUAL */}
                                        {(() => {
                                            if (selectedOrder.vuelto_processed) {
                                                return (
                                                    <div className="mt-3 p-3.5 bg-emerald-50 border border-emerald-100/40 rounded-lg flex items-start gap-2.5">
                                                        <div className="p-1.5 bg-emerald-100/50 text-emerald-600 rounded-md shrink-0">
                                                            <Check size={14} strokeWidth={2.5} />
                                                        </div>
                                                        <div className="space-y-0.5">
                                                            <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">
                                                                Estado Contable
                                                            </p>
                                                            <p className="text-[11px] font-medium text-emerald-800 leading-tight">
                                                                El vuelto virtual para este pedido ya fue emitido en la cuenta del cliente.
                                                            </p>
                                                        </div>
                                                    </div>
                                                )
                                            }

                                            if (vueltoMatch) {
                                                const [_, expectedChange, tenderedAmount, userEmail] = vueltoMatch

                                                return (
                                                    <div className="mt-3 p-4 bg-white border border-amber-200/50 rounded-lg shadow-xs flex flex-col gap-3.5">
                                                        <div className="flex items-start gap-2.5">
                                                            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-md shrink-0 border border-amber-100/50">
                                                                <Gift size={14} />
                                                            </div>
                                                            <div className="space-y-0.5">
                                                                <p className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">
                                                                    Acción Requerida
                                                                </p>
                                                                <p className="text-xs font-semibold text-neutral-900 leading-snug">
                                                                    El cliente pagó con ${tenderedAmount} en efectivo. Requiere un vuelto de ${expectedChange}.
                                                                </p>
                                                                <p className="text-[10px] font-medium text-neutral-500 mt-1">
                                                                    Cuenta vinculada:{' '}
                                                                    <strong className="text-neutral-800 font-mono">
                                                                        {userEmail}
                                                                    </strong>
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            onClick={() => setCreditModalOpen(true)}
                                                            className="w-full bg-neutral-950 hover:bg-black text-white rounded-lg py-2.5 text-[11px] font-semibold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] cursor-pointer"
                                                        >
                                                            <Gift size={13} /> Otorgar Vuelto de ${expectedChange}
                                                        </button>
                                                    </div>
                                                )
                                            }
                                            return null
                                        })()}
                                    </div>

                                    {/* 🌟 POST-VENTA: SOLICITAR RESEÑA VERIFICADA POR WHATSAPP */}
                                    {['paid', 'shipped', 'completed'].includes(selectedOrder.status) && (
                                        <div className="bg-white rounded-xl p-4 border border-neutral-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.01)] space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-8 h-8 rounded-lg bg-neutral-50 border border-neutral-200/60 flex items-center justify-center shrink-0 text-neutral-700">
                                                        <Star size={14} className="fill-amber-400 text-amber-400" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-400 leading-none">
                                                            Prueba Social · Compra Verificada
                                                        </p>
                                                        <p className="text-xs font-bold text-neutral-900 mt-1 truncate">
                                                            {orderReviewStatus?.completedAt
                                                                ? 'Reseña completada por el cliente'
                                                                : orderReviewStatus?.sentAt
                                                                    ? orderReviewStatus.openedAt
                                                                        ? 'El cliente abrió el enlace'
                                                                        : 'Solicitud de reseña enviada'
                                                                    : 'Solicitar calificación del pedido'}
                                                        </p>
                                                    </div>
                                                </div>

                                                {loadingReviewStatus ? (
                                                    <Loader2 size={13} className="animate-spin text-neutral-400 shrink-0 mt-1" />
                                                ) : orderReviewStatus?.completedAt ? (
                                                    <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0">
                                                        {orderReviewStatus.reviewsCount > 0
                                                            ? `${orderReviewStatus.reviewsCount}★ Listo`
                                                            : 'Listo'}
                                                    </span>
                                                ) : orderReviewStatus?.sentAt ? (
                                                    <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200/70 text-neutral-600 font-mono text-[9px] font-bold uppercase tracking-wider shrink-0">
                                                        Enviado
                                                    </span>
                                                ) : null}
                                            </div>

                                            {orderReviewStatus?.completedAt ? (
                                                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200/50 text-[11px] text-emerald-800">
                                                    <span>
                                                        Calificó {orderReviewStatus.reviewsCount}{' '}
                                                        {orderReviewStatus.reviewsCount === 1 ? 'artículo' : 'artículos'}.
                                                        {orderReviewStatus.issuedCouponCode
                                                            ? ` Cupón: ${orderReviewStatus.issuedCouponCode}`
                                                            : ''}
                                                    </span>
                                                    <Link
                                                        href="/admin/reviews"
                                                        className="font-bold underline underline-offset-2 shrink-0"
                                                    >
                                                        Ver
                                                    </Link>
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {orderReviewStatus?.incentive?.enabled && (
                                                        <div className="flex items-center gap-1.5 text-[10px] font-medium text-emerald-700 bg-emerald-50/60 border border-emerald-200/50 rounded-lg px-2.5 py-1.5">
                                                            <Sparkles size={11} className="shrink-0" />
                                                            <span className="truncate">
                                                                Incentivo activo: {formatIncentiveLabel(orderReviewStatus.incentive)}
                                                                {orderReviewStatus.incentive.require_photo ? ' (con foto)' : ''}
                                                            </span>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center gap-2">
                                                        {selectedOrder.customer_phone && (
                                                            <button
                                                                type="button"
                                                                disabled={generatingReviewLink}
                                                                onClick={() => handleRequestReviewWhatsApp(selectedOrder)}
                                                                className="flex-1 min-w-0 h-9 px-3 bg-neutral-950 hover:bg-black text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                                                            >
                                                                {generatingReviewLink ? (
                                                                    <Loader2 size={13} className="animate-spin shrink-0" />
                                                                ) : (
                                                                    <WhatsAppIcon size={13} className="shrink-0 fill-current" />
                                                                )}
                                                                <span className="truncate">
                                                                    {orderReviewStatus?.sentAt
                                                                        ? 'Reenviar por WhatsApp'
                                                                        : 'Pedir por WhatsApp'}
                                                                </span>
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            disabled={generatingReviewLink}
                                                            onClick={() => handleCopyReviewLink(selectedOrder)}
                                                            className={`${selectedOrder.customer_phone ? 'shrink-0 px-3' : 'flex-1'
                                                                } h-9 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer`}
                                                            title="Copiar enlace mágico de reseña"
                                                        >
                                                            {copiedReviewLink ? (
                                                                <Check size={13} className="text-emerald-600" />
                                                            ) : (
                                                                <Copy size={13} />
                                                            )}
                                                            <span>{copiedReviewLink ? 'Copiado' : 'Copiar Link'}</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Artículos / Comanda Unificada con Conteo Exacto de Unidades */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2.5">
                                            <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                                                {storeType === 'restaurant' ? 'Comanda de Pedido' : 'Artículos del Pedido'} (
                                                {groupedOrderItems.length})
                                            </p>
                                            <span className="text-[10px] font-mono text-neutral-400">
                                                {totalUnitsInSelectedOrder}{' '}
                                                {totalUnitsInSelectedOrder === 1 ? 'unidad total' : 'unidades totales'}
                                            </span>
                                        </div>

                                        <div className="space-y-2.5 mb-2">
                                            {groupedOrderItems.map((group, gIdx) => {
                                                if (group.type === 'combo') {
                                                    return (
                                                        <div
                                                            key={`combo-group-${gIdx}`}
                                                            className="bg-neutral-50/80 rounded-xl p-3 border border-neutral-200/80 space-y-2.5 shadow-2xs"
                                                        >
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <span className="text-[9px] font-mono font-black uppercase tracking-wider bg-neutral-950 text-white px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0 shadow-2xs">
                                                                        <Package size={10} strokeWidth={2.5} />
                                                                        <span>COMBO</span>
                                                                    </span>
                                                                    <h4 className="font-black text-xs text-neutral-900 truncate leading-tight capitalize">
                                                                        {group.comboName}
                                                                    </h4>
                                                                </div>
                                                                <span className="font-mono font-black text-xs text-neutral-900 bg-white px-2.5 py-0.5 rounded-md border border-neutral-200/80 shadow-2xs shrink-0">
                                                                    x{group.quantity}
                                                                </span>
                                                            </div>

                                                            <div className="bg-white rounded-lg p-2.5 border border-neutral-200/60 divide-y divide-neutral-100 space-y-2">
                                                                {group.items.map((subItem, sIdx) => {
                                                                    const hasModifiers =
                                                                        Array.isArray(subItem.modifiers_selected) &&
                                                                        subItem.modifiers_selected.length > 0
                                                                    const hasCustomerNotes = Boolean(
                                                                        subItem.customer_notes &&
                                                                        subItem.customer_notes.trim() !== ''
                                                                    )

                                                                    return (
                                                                        <div key={subItem.id || sIdx} className="pt-2 first:pt-0 space-y-1">
                                                                            <div className="flex items-center justify-between gap-2">
                                                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                                                    <div className="w-7 h-7 rounded-md bg-neutral-100 border border-neutral-200/70 overflow-hidden shrink-0 relative flex items-center justify-center">
                                                                                        {subItem.resolvedImage ? (
                                                                                            <Image
                                                                                                src={getOptimizedUrl(subItem.resolvedImage)}
                                                                                                alt={subItem.product_name}
                                                                                                fill
                                                                                                sizes="28px"
                                                                                                className="object-cover"
                                                                                            />
                                                                                        ) : (
                                                                                            <Package size={12} className="text-neutral-400" />
                                                                                        )}
                                                                                    </div>
                                                                                    <span className="font-mono font-black text-[11px] text-neutral-900 bg-neutral-100 px-1.5 py-0.5 rounded border border-neutral-200/80 shrink-0">
                                                                                        {subItem.quantity}x
                                                                                    </span>
                                                                                    <div className="min-w-0">
                                                                                        <p className="font-bold text-xs text-neutral-800 truncate leading-snug">
                                                                                            {subItem.product_name}
                                                                                            {(subItem.itemRatio ?? 1) > 1 && (
                                                                                                <span className="text-[10px] font-mono text-neutral-400 font-normal ml-1.5">
                                                                                                    ({subItem.itemRatio}x/combo)
                                                                                                </span>
                                                                                            )}
                                                                                        </p>
                                                                                        {subItem.cleanVariantInfo && (
                                                                                            <span className="text-[10px] text-neutral-500 font-mono block truncate">
                                                                                                {subItem.cleanVariantInfo}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>

                                                                                {subItem.resolvedSku && (
                                                                                    <span className="text-[9px] font-mono font-medium text-neutral-500 bg-neutral-50 px-1.5 py-0.5 rounded border border-neutral-200/70 shrink-0 max-w-[95px] truncate">
                                                                                        {subItem.resolvedSku}
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            {hasModifiers && (
                                                                                <div className="pl-9 text-[11px] space-y-0.5 text-neutral-600">
                                                                                    {subItem.modifiers_selected!.map((mod, mIdx) => (
                                                                                        <p key={mIdx}>+ {mod.name}</p>
                                                                                    ))}
                                                                                </div>
                                                                            )}

                                                                            {hasCustomerNotes && (
                                                                                <div className="ml-9 mt-1 bg-amber-50/80 border border-amber-200/60 rounded px-2 py-1 text-[10px] text-amber-900 font-medium">
                                                                                    <span className="font-bold uppercase tracking-wider text-amber-700 mr-1 font-mono">
                                                                                        Nota:
                                                                                    </span>
                                                                                    &quot;{subItem.customer_notes}&quot;
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )
                                                                })}
                                                            </div>
                                                        </div>
                                                    )
                                                }

                                                const item = group.items[0]
                                                const hasModifiers =
                                                    Array.isArray(item.modifiers_selected) &&
                                                    item.modifiers_selected.length > 0
                                                const hasCustomerNotes = Boolean(
                                                    item.customer_notes && item.customer_notes.trim() !== ''
                                                )

                                                return (
                                                    <div
                                                        key={item.id}
                                                        className="bg-white p-3 rounded-lg border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.01)] space-y-2"
                                                    >
                                                        <div className="flex items-center justify-between gap-3">
                                                            {/* Izquierda: Miniatura + Nombre + Variante real (Cero N/A) */}
                                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                <div className="w-10 h-10 rounded-lg bg-neutral-100 border border-neutral-200/70 overflow-hidden shrink-0 relative flex items-center justify-center">
                                                                    {item.resolvedImage ? (
                                                                        <Image
                                                                            src={getOptimizedUrl(item.resolvedImage)}
                                                                            alt={item.product_name}
                                                                            fill
                                                                            sizes="44px"
                                                                            className="object-cover"
                                                                        />
                                                                    ) : (
                                                                        <Package size={15} className="text-neutral-400" />
                                                                    )}
                                                                </div>

                                                                <div className="min-w-0 flex-1">
                                                                    <p className="font-bold text-xs text-neutral-900 tracking-tight leading-snug line-clamp-2">
                                                                        {item.product_name}
                                                                    </p>
                                                                    {!hasModifiers && item.cleanVariantInfo && (
                                                                        <p className="text-[10px] text-neutral-500 font-mono mt-0.5 truncate">
                                                                            {item.cleanVariantInfo}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Costado Derecho: SKU (si tiene) + Cantidad */}
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                {item.resolvedSku && (
                                                                    <span
                                                                        className="text-[9px] font-mono font-medium text-neutral-500 bg-neutral-50 px-2 py-0.5 rounded border border-neutral-200/70 max-w-[105px] truncate"
                                                                        title={`SKU: ${item.resolvedSku}`}
                                                                    >
                                                                        {item.resolvedSku}
                                                                    </span>
                                                                )}
                                                                <span className="font-mono font-bold text-xs text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200/60">
                                                                    x{item.quantity}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {hasModifiers && (
                                                            <div className="pl-[52px] space-y-1 pt-0.5">
                                                                <div className="pl-2.5 border-l-2 border-neutral-200 space-y-1">
                                                                    {item.modifiers_selected!.map((mod, mIdx) => (
                                                                        <div
                                                                            key={mIdx}
                                                                            className="flex items-center justify-between text-[11px]"
                                                                        >
                                                                            <span className="text-neutral-700 font-medium leading-tight">
                                                                                + {mod.name}
                                                                            </span>
                                                                            {Number(mod.priceAdjustment || 0) > 0 && (
                                                                                <span className="text-neutral-400 font-mono text-[10px] shrink-0 ml-2">
                                                                                    +${Number(mod.priceAdjustment).toFixed(2)}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {hasCustomerNotes && (
                                                            <div className="bg-amber-50/80 border border-amber-200/70 rounded p-2 text-[11px] text-amber-900 font-medium">
                                                                <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 block mb-0.5 font-mono">
                                                                    Instrucción Especial:
                                                                </span>
                                                                &quot;{item.customer_notes}&quot;
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>

                                    {/* Cambio Manual de Estado (Secundario y Cancelación Segura) */}
                                    <div className="pt-5 border-t border-neutral-200/50 space-y-2.5">
                                        <p className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                                            Cambiar Estado Manualmente
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                                                        disabled={
                                                            updatingId === selectedOrder.id ||
                                                            (isCurrent && st.id !== 'shipped')
                                                        }
                                                        className={`px-3 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${isCurrent
                                                            ? 'bg-neutral-950 text-white shadow-xs'
                                                            : isCancelBtn
                                                                ? 'bg-rose-50/60 text-rose-700 border border-rose-200/60 hover:bg-rose-100/70'
                                                                : 'bg-white text-neutral-600 hover:text-neutral-900 border border-neutral-200/70 hover:bg-neutral-50'
                                                            }`}
                                                    >
                                                        {st.label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                    <div className="h-2 shrink-0" />
                                </div>

                                {/* 💎 BARRA STICKY DE ACCIÓN PRIMARIA CONTEXTUAL (Calibrada a 375px) */}
                                {nextStepAction && (
                                    <div className="p-3.5 sm:p-4 md:px-6 bg-white border-t border-neutral-200/80 shrink-0 flex items-center gap-2.5">
                                        {selectedOrder.status !== 'cancelled' && (
                                            <button
                                                type="button"
                                                onClick={() => handleStatusClick(selectedOrder.id, 'cancelled')}
                                                disabled={updatingId === selectedOrder.id}
                                                className="px-3.5 h-11 rounded-xl border border-neutral-200/90 hover:border-rose-300 hover:bg-rose-50 text-neutral-600 hover:text-rose-700 text-xs font-medium transition-colors shrink-0 cursor-pointer"
                                                title="Cancelar pedido y devolver inventario"
                                            >
                                                Cancelar
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            disabled={updatingId === selectedOrder.id}
                                            onClick={() => handleStatusClick(selectedOrder.id, nextStepAction.status)}
                                            className="flex-1 min-w-0 h-11 px-4 bg-neutral-950 hover:bg-black text-white rounded-xl font-semibold text-xs tracking-tight transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-xs"
                                        >
                                            {updatingId === selectedOrder.id ? (
                                                <Loader2 size={15} className="animate-spin shrink-0" />
                                            ) : needsQuoteModal ? (
                                                <SlidersHorizontal size={14} className="shrink-0" />
                                            ) : (
                                                <CheckCircle2 size={15} className="shrink-0" />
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
            {/* MODAL DE CONCILIACIÓN DE COTIZACIONES (MÉTODO + ENTREGA + RETENCIÓN)  */}
            {/* ===================================================================== */}
            <AnimatePresence>
                {reconcileModal.isOpen && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/40 backdrop-blur-xs"
                            onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 12 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="relative bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-[0_24px_60px_-15px_rgba(0,0,0,0.18)] flex flex-col max-h-[90dvh] border border-neutral-200/70"
                        >
                            <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between shrink-0">
                                <div>
                                    <h3 className="font-bold text-base text-neutral-950 tracking-tight">
                                        {reconcileModal.isManualB2BEdit
                                            ? 'Retención de IVA (B2B)'
                                            : 'Conciliar Cotización'}
                                    </h3>
                                    <p className="text-[11px] font-medium text-neutral-500 mt-0.5">
                                        {reconcileModal.isManualB2BEdit
                                            ? 'Ajusta el porcentaje de retención fiscal aplicado.'
                                            : 'Define cómo pagó el cliente y cómo se entregará el pedido.'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                                    className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 flex items-center justify-center text-neutral-500 hover:text-neutral-950 cursor-pointer"
                                >
                                    <X size={15} />
                                </button>
                            </div>

                            <div className="p-6 space-y-5 overflow-y-auto no-scrollbar">
                                {!reconcileModal.isManualB2BEdit && (
                                    <>
                                        {/* 1. Método de Pago Real */}
                                        <div>
                                            <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-2 block">
                                                1. Método con el que pagó el cliente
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
                                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${reconcileModal.method === pm
                                                            ? 'bg-neutral-950 text-white border-transparent shadow-xs'
                                                            : 'bg-neutral-50/70 text-neutral-600 border-neutral-200/70 hover:bg-neutral-100 hover:text-neutral-900'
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
                                                    className="mt-2.5 w-full bg-neutral-50 border border-neutral-200 focus:bg-white focus:border-neutral-900 rounded-lg px-3 py-2 text-xs font-medium outline-none"
                                                />
                                            )}
                                        </div>

                                        {/* 2. Referencia Bancaria */}
                                        <div>
                                            <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 block">
                                                Referencia o Nota de Pago (Opcional)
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
                                                className="w-full bg-neutral-50/70 border border-neutral-200/80 focus:bg-white focus:border-neutral-900 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-neutral-900 outline-none transition-all placeholder:text-neutral-400 font-mono"
                                            />
                                        </div>

                                        {/* 3. Modalidad de Entrega (Para Cotizaciones) */}
                                        {reconcileModal.showDeliverySection && (
                                            <div className="pt-4 border-t border-neutral-100 space-y-3">
                                                <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 block">
                                                    2. ¿Cómo se entregará este pedido?
                                                </label>
                                                <div className="grid grid-cols-3 gap-1.5 bg-neutral-100 p-1 rounded-xl">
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
                                                            className={`py-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${reconcileModal.fulfillmentType === opt.id
                                                                ? 'bg-white text-neutral-950 shadow-2xs'
                                                                : 'text-neutral-600 hover:text-neutral-900'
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
                                                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all cursor-pointer ${reconcileModal.courier === c
                                                                    ? 'bg-neutral-950 text-white border-neutral-950'
                                                                    : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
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
                                                        className="w-full bg-neutral-50/70 border border-neutral-200/80 focus:bg-white focus:border-neutral-900 rounded-lg px-3.5 py-2.5 text-xs text-neutral-900 outline-none transition-all placeholder:text-neutral-400"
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
                                        <div className="pt-4 border-t border-neutral-100">
                                            <div className="flex items-center justify-between mb-2.5">
                                                <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                                                    Retención IVA
                                                </label>
                                                <span className="text-[8px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-100/40 px-1.5 py-0.5 rounded">
                                                    Solo B2B
                                                </span>
                                            </div>
                                            <div className="flex gap-1.5 mb-3.5">
                                                {[0, 75, 100].map(pct => (
                                                    <button
                                                        key={pct}
                                                        type="button"
                                                        onClick={() =>
                                                            setReconcileModal(prev => ({ ...prev, retentionPct: pct }))
                                                        }
                                                        className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition-all border cursor-pointer ${reconcileModal.retentionPct === pct
                                                            ? 'bg-neutral-950 text-white border-transparent shadow-xs'
                                                            : 'bg-neutral-50/50 text-neutral-500 border-neutral-200/50 hover:bg-neutral-100'
                                                            }`}
                                                    >
                                                        {pct === 0 ? 'No Aplica' : `${pct}%`}
                                                    </button>
                                                ))}
                                            </div>

                                            <div className="bg-neutral-50/50 p-3.5 rounded-lg border border-neutral-200/50 space-y-1.5">
                                                <div className="flex justify-between text-[10px] font-semibold text-neutral-500">
                                                    <span>Total Facturado:</span>
                                                    <span className="font-mono">{formatUSD(targetOrder.total_usd)}</span>
                                                </div>
                                                {reconcileModal.retentionPct > 0 && (
                                                    <div className="flex justify-between text-[10px] font-semibold text-rose-500">
                                                        <span>Retenido (Crédito Fiscal):</span>
                                                        <span className="font-mono">-{formatUSD(retentionUsd)}</span>
                                                    </div>
                                                )}
                                                <div className="flex justify-between text-xs font-bold text-neutral-900 pt-1.5 border-t border-neutral-200/50 mt-1.5">
                                                    <span>A depositar en Banco:</span>
                                                    <span className="font-mono">{formatUSD(liquidUsd)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })()}
                            </div>

                            <div className="px-6 py-4 bg-neutral-50/60 border-t border-neutral-100 flex gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setReconcileModal(prev => ({ ...prev, isOpen: false }))}
                                    className="flex-1 bg-white border border-neutral-200/80 text-neutral-700 font-semibold text-[11px] py-2.5 rounded-xl hover:bg-neutral-50 transition-all cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={processReconciliation}
                                    disabled={updatingId === reconcileModal.orderId}
                                    className="flex-1 bg-neutral-950 text-white font-semibold text-[11px] py-2.5 rounded-xl shadow-xs hover:bg-black active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    {updatingId === reconcileModal.orderId ? (
                                        <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                        <ShieldCheck size={14} />
                                    )}
                                    <span>
                                        {reconcileModal.isManualB2BEdit ? 'Guardar Retención' : 'Confirmar Pago'}
                                    </span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ===================================================================== */}
            {/* MODAL NATIVO DE CONFIRMACIÓN SEGURA DE CANCELACIÓN                    */}
            {/* ===================================================================== */}
            <AnimatePresence>
                {cancelModal.isOpen && cancelModal.order && (
                    <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
                            onClick={() => setCancelModal({ isOpen: false, order: null })}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 12 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="relative bg-white w-full max-w-sm rounded-2xl p-6 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.2)] border border-neutral-200/70 space-y-5"
                        >
                            <div className="flex items-start gap-3.5">
                                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center shrink-0">
                                    <AlertTriangle size={18} />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-sm font-bold text-neutral-950">
                                        ¿Cancelar el pedido #{cancelModal.order.order_number}?
                                    </h3>
                                    <p className="text-xs text-neutral-500 leading-relaxed">
                                        El pedido de <strong className="text-neutral-800">{cancelModal.order.customer_name}</strong> pasará a estado Cancelado y su inventario se devolverá automáticamente al catálogo.
                                    </p>
                                    {cancelModal.order.fiscal_status === 'issued' && (
                                        <div className="mt-2.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 leading-snug">
                                            <strong>Aviso SENIAT:</strong> Este pedido ya posee una Factura Fiscal emitida. Cancelarlo aquí solo devuelve stock; recuerda emitir una <strong>Nota de Crédito (02)</strong> en el panel fiscal.
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setCancelModal({ isOpen: false, order: null })}
                                    className="flex-1 py-2.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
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
                                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    {updatingId === cancelModal.order.id && (
                                        <Loader2 size={13} className="animate-spin" />
                                    )}
                                    <span>Sí, Cancelar</span>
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
'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import {
    ShieldAlert,
    Store,
    Search,
    Loader2,
    ExternalLink,
    Clock,
    Trash2,
    ChevronDown,
    ChevronUp,
    DollarSign,
    Users,
    CheckCircle2,
    AlertCircle,
    Globe,
    Eye,
    Lock,
    ArrowUpRight,
    MessageCircle,
    Tag,
    Smartphone,
    SlidersHorizontal,
    ArrowLeftRight,
    Bell,
    BellRing,
    Check,
    Copy,
    X,
   Sparkles,
    ShieldCheck,
    Calendar,
    FileCheck2
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { getSupabase } from '@/lib/supabase-client'
import {
    PREZISO_BILLING,
    PREZISO_FISCAL_ADDON,
    evaluateStoreSubscription,
    StoreSubscriptionEvaluation
} from '@/lib/config/billing'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { triggerCommission } from '@/app/actions/affiliates'
import { getOptimizedUrl } from '@/utils/cdn'

const ADMIN_EMAIL = 'quanzosinc@gmail.com'

type BossFilterType = 'all' | 'active' | 'inactive' | 'paying' | 'trial' | 'grace'

type EnrichedStore = any & {
    referrerName: string | null
    subEval: StoreSubscriptionEvaluation
}

type BossToastState = {
    id: number
    title: string
    subtitle?: string
    tone: 'success' | 'error' | 'info'
} | null

type BossModalState =
    | {
          type: 'custom_price'
          store: EnrichedStore
          price: string
          reason: string
      }
    | {
          type: 'whatsapp_prompt'
          store: EnrichedStore
          phone: string
      }
    | {
          type: 'renew_days'
          store: EnrichedStore
          days: string
      }
    | {
          type: 'switch_tier'
          store: EnrichedStore
          targetTier: 'subscriber' | 'trial'
          days: string
      }
    | {
          type: 'impersonate'
          store: EnrichedStore
          loading: boolean
          url: string | null
          error: string | null
          copied: boolean
          connecting: boolean
      }
    | {
          type: 'pause_store'
          store: EnrichedStore
      }
    | {
          type: 'delete_store'
          store: EnrichedStore
          errorMsg: string | null
      }
    | {
          type: 'fiscal_addon'
          store: EnrichedStore
          action: 'activate' | 'trial' | 'suspend'
          days: string
          customPriceUsd: string
      }
    | null

function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
    const rawData = window.atob(base64)
    const outputArray = new Uint8Array(rawData.length)
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i)
    }
    return outputArray
}

export default function SuperAdminPage() {
    const supabase = getSupabase()
    const router = useRouter()

    const [loading, setLoading] = useState(true)
    const [stores, setStores] = useState<any[]>([])
    const [currentUserId, setCurrentUserId] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<BossFilterType>('all')
    const [isFilterOpen, setIsFilterOpen] = useState(false)
    const [isAuthorized, setIsAuthorized] = useState(false)
    const [expandedStoreId, setExpandedStoreId] = useState<string | null>(null)

const [fiscalConfigs, setFiscalConfigs] = useState<Record<string, any>>({})
    // Estados de Modales Nativos Graphite y Toasts (0 SweetAlert2)
    const [activeModal, setActiveModal] = useState<BossModalState>(null)
    const [modalSubmitting, setModalSubmitting] = useState(false)
    const [toast, setToast] = useState<BossToastState>(null)

    // Estado de Notificaciones Web Push en el dispositivo del Boss
    const [bossPushActive, setBossPushActive] = useState(false)
    const [subscribingPush, setSubscribingPush] = useState(false)

    const notifyToast = useCallback(
        (title: string, subtitle?: string, tone: 'success' | 'error' | 'info' = 'success') => {
            const id = Date.now()
            setToast({ id, title, subtitle, tone })
            setTimeout(() => {
                setToast((prev) => (prev?.id === id ? null : prev))
            }, 2800)
        },
        []
    )

    // 1. MOTOR DE DATOS: INGESTA O(1)
    const fetchStores = useCallback(async () => {
        setLoading(true)
        const [{ data: storesData }, { data: referralsData }] = await Promise.all([
            supabase.from('stores').select('*').order('created_at', { ascending: false }),
            supabase.from('saas_referrals').select(`
                referred_user_id,
                saas_affiliates (
                    user_id,
                    referral_code
                )
            `)
        ])

        if (storesData) {
            const userToStoreNameMap = new Map(storesData.map((s: any) => [s.user_id, s.name]))

            const enriched = storesData.map((st: any) => {
                const ref = referralsData?.find((r: any) => r.referred_user_id === st.user_id)
                let referrerName = null

                if (ref?.saas_affiliates) {
                    // @ts-ignore
                    const affUserId = ref.saas_affiliates.user_id
                    referrerName =
                        userToStoreNameMap.get(affUserId) ||
                        // @ts-ignore
                        ref.saas_affiliates.referral_code
                }

                return { ...st, referrerName }
            })
setStores(enriched)
        }
        try {
            const fiscalRes = await fetch('/api/boss/fiscal-addon', { cache: 'no-store' })
            if (fiscalRes.ok) {
                const fiscalData = await fiscalRes.json()
                setFiscalConfigs(fiscalData.configs || {})
            }
        } catch {}
        setLoading(false)
    }, [supabase])

    useEffect(() => {
        const verifyAndFetch = async () => {
            const {
                data: { user }
            } = await supabase.auth.getUser()

            if (!user || user.email !== ADMIN_EMAIL) {
                router.replace('/admin')
                return
            }

            setCurrentUserId(user.id)
            setIsAuthorized(true)
            await fetchStores()

            // Verificar si este dispositivo ya tiene suscripción Web Push activa
            if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
                try {
                    const reg = await navigator.serviceWorker.getRegistration()
                    const sub = await reg?.pushManager.getSubscription()
                    if (sub) setBossPushActive(true)
                } catch {}
            }
        }
        verifyAndFetch()
    }, [router, supabase, fetchStores])

    // ============================================================================
    // 2. VINCULACIÓN WEB PUSH DEL TELÉFONO DEL BOSS EN 1 CLIC
    // ============================================================================
    const handleEnableBossPush = async () => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            notifyToast('Navegador no compatible', 'Instala la PWA en tu teléfono para recibir alertas Push.', 'error')
            return
        }

        const bossStore =
            stores.find((s) => s.user_id === currentUserId) || stores[0]

        if (!bossStore) {
            notifyToast('Sin tienda base', 'Se requiere al menos una tienda registrada.', 'error')
            return
        }

        setSubscribingPush(true)
        try {
            const permission = await Notification.requestPermission()
            if (permission !== 'granted') {
                notifyToast('Permiso denegado', 'Habilita las notificaciones en los ajustes de tu navegador.', 'error')
                setSubscribingPush(false)
                return
            }

            const registration = await navigator.serviceWorker.register('/sw.js')
            await navigator.serviceWorker.ready

            const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
            if (!vapidPublicKey) throw new Error('Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY')

            const subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
            })

            const res = await fetch('/api/web-push/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    subscription,
                    storeId: bossStore.id,
                    isBoss: true
                })
            })

            if (!res.ok) throw new Error('Error guardando suscripción')

            setBossPushActive(true)
            notifyToast(
                'Alertas Boss Activadas',
                'Recibirás notificaciones Push de nuevos usuarios, pruebas y períodos de gracia.'
            )
        } catch (err: any) {
            notifyToast('Error al vincular Push', err.message || 'Intenta nuevamente.', 'error')
        } finally {
            setSubscribingPush(false)
        }
    }

    // ============================================================================
    // 3. COMANDOS DE DIOS (GOD MODE ACTIONS) - 100% NATIVOS GRAPHITE
    // ============================================================================
    const dispatchWhatsAppCobro = (store: EnrichedStore, rawPhone: string) => {
        const cleanPhone = rawPhone.replace(/\D/g, '')
        const price = store.subEval.effectivePriceUSD
        const isLocal = window.location.hostname.includes('localhost')
        const mainOrigin = isLocal
            ? `${window.location.protocol}//${window.location.host}`
            : 'https://www.preziso.shop'
        const magicLink = `${mainOrigin}/subscription?slug=${store.slug}&action=pay`

        const statusContext = store.subEval.isInGracePeriod
            ? `actualmente se encuentra en su período de gracia de 5 días (${store.subEval.graceDaysRemaining}d restantes)`
            : store.subEval.isTrial
              ? `se encuentra en fase de prueba gratuita`
              : `está próxima a procesarse o ha vencido`

        const message = `Hola! Tu plataforma de E-commerce y Punto de Venta Preziso requiere tu atención.\n\nTu suscripción de *${store.name}* (Plan $${price.toFixed(2)}) ${statusContext}.\n\nPuedes activar o renovar tu licencia rápidamente en el siguiente enlace seguro:\n\n${magicLink}\n\nGracias por confiar en Preziso.`

        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank')
    }

    const sendMagicLink = (store: EnrichedStore) => {
        const phone = store.owner_whatsapp || store.phone
        if (!phone) {
            setActiveModal({
                type: 'whatsapp_prompt',
                store,
                phone: ''
            })
            return
        }
        dispatchWhatsAppCobro(store, phone)
    }

    const openCustomPriceModal = (store: EnrichedStore) => {
        setActiveModal({
            type: 'custom_price',
            store,
            price:
                store.subscription_custom_price !== null &&
                store.subscription_custom_price !== undefined
                    ? String(store.subscription_custom_price)
                    : '',
            reason: store.subscription_custom_reason || ''
        })
    }

    const openRenewDaysModal = (store: EnrichedStore) => {
        setActiveModal({
            type: 'renew_days',
            store,
            days: '30'
        })
    }

    const openSwitchTierModal = (store: EnrichedStore) => {
        const nextTier = store.subEval.isTrial ? 'subscriber' : 'trial'
        setActiveModal({
            type: 'switch_tier',
            store,
            targetTier: nextTier,
            days: nextTier === 'subscriber' ? '30' : String(PREZISO_BILLING.trialDays)
        })
    }

    const openPauseStoreModal = (store: EnrichedStore) => {
        setActiveModal({
            type: 'pause_store',
            store
        })
    }

    const openDeleteStoreModal = (store: EnrichedStore) => {
        setActiveModal({
            type: 'delete_store',
            store,
            errorMsg: null
        })
    }

    const openFiscalAddonModal = (store: EnrichedStore) => {
        const current = fiscalConfigs[store.id]
        const isCurrentlyActive =
            current?.addon_status === 'active' || current?.addon_status === 'trial'
        setActiveModal({
            type: 'fiscal_addon',
            store,
            action: isCurrentlyActive ? 'activate' : 'trial',
            days: isCurrentlyActive ? '30' : String(PREZISO_FISCAL_ADDON.trialDays),
            customPriceUsd:
                current?.addon_custom_price_usd !== null &&
                current?.addon_custom_price_usd !== undefined
                    ? String(current.addon_custom_price_usd)
                    : ''
        })
    }

    const handleConfirmFiscalAddon = async () => {
        if (!activeModal || activeModal.type !== 'fiscal_addon') return
        setModalSubmitting(true)
        try {
            const res = await fetch('/api/boss/fiscal-addon', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    storeId: activeModal.store.id,
                    action: activeModal.action,
                    days: parseInt(activeModal.days, 10) || 30,
                    customPriceUsd:
                        activeModal.customPriceUsd.trim() !== ''
                            ? parseFloat(activeModal.customPriceUsd)
                            : null
                })
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Error actualizando Add-on fiscal')

            setFiscalConfigs((prev) => ({
                ...prev,
                [activeModal.store.id]: data.config
            }))
            setActiveModal(null)
            notifyToast(
                activeModal.action === 'suspend'
                    ? 'Add-on Fiscal Suspendido'
                    : activeModal.action === 'trial'
                      ? 'Prueba Fiscal Activada'
                      : 'Add-on Fiscal Activado',
                `${activeModal.store.name} actualizada correctamente.`
            )
        } catch (err: any) {
            notifyToast('Error Add-on Fiscal', err?.message || 'Intenta nuevamente.', 'error')
        } finally {
            setModalSubmitting(false)
        }
    }

    const openImpersonateModal = async (store: EnrichedStore) => {
        setActiveModal({
            type: 'impersonate',
            store,
            loading: true,
            url: null,
            error: null,
            copied: false,
            connecting: false
        })

        try {
            const res = await fetch('/api/admin/impersonate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: store.user_id })
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'No se pudo generar el token')

            setActiveModal((prev) =>
                prev && prev.type === 'impersonate'
                    ? { ...prev, loading: false, url: data.url }
                    : prev
            )
        } catch (err: any) {
            setActiveModal((prev) =>
                prev && prev.type === 'impersonate'
                    ? { ...prev, loading: false, error: err.message || 'Fallo de acceso' }
                    : prev
            )
        }
    }

    // Ejecutores de Confirmación de Modales Nativos
    const handleConfirmCustomPrice = async () => {
        if (!activeModal || activeModal.type !== 'custom_price') return
        setModalSubmitting(true)
        const { store, price, reason } = activeModal
        const finalPrice = price.trim() !== '' ? parseFloat(price) : null

        const { error } = await supabase
            .from('stores')
            .update({
                subscription_custom_price: finalPrice,
                subscription_custom_reason: reason.trim() || null
            })
            .eq('id', store.id)

        setModalSubmitting(false)
        if (!error) {
            setActiveModal(null)
            notifyToast(
                'Tarifa Actualizada',
                finalPrice !== null
                    ? `${store.name}: $${finalPrice.toFixed(2)}/mes`
                    : `${store.name}: Restablecida a $${PREZISO_BILLING.priceUSD}/mes`
            )
            fetchStores()
        } else {
            notifyToast('Error al guardar', error.message, 'error')
        }
    }

    const handleConfirmWhatsAppPrompt = async () => {
        if (!activeModal || activeModal.type !== 'whatsapp_prompt') return
        const cleanPhone = activeModal.phone.replace(/\D/g, '')
        if (cleanPhone.length < 10) {
            notifyToast('Número inválido', 'Ingresa un número de WhatsApp válido.', 'error')
            return
        }
        setModalSubmitting(true)
        const { store } = activeModal
        await supabase
            .from('stores')
            .update({ owner_whatsapp: cleanPhone })
            .eq('id', store.id)
        setModalSubmitting(false)
        setActiveModal(null)
        fetchStores()
        dispatchWhatsAppCobro(store, cleanPhone)
    }

    const handleConfirmRenewDays = async () => {
        if (!activeModal || activeModal.type !== 'renew_days') return
        const daysToAdd = parseInt(activeModal.days, 10)
        if (!daysToAdd || daysToAdd <= 0) {
            notifyToast('Valor inválido', 'Ingresa una cantidad de días mayor a 0.', 'error')
            return
        }

        setModalSubmitting(true)
        const { store } = activeModal
        const now = new Date()
        const currentEndDate = store.subEval.baseEndsAt
        const baseDate = currentEndDate > now ? currentEndDate : now
        const newDate = new Date(baseDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000)

        const { error } = await supabase
            .from('stores')
            .update({
                subscription_status: 'active',
                subscription_ends_at: newDate.toISOString()
            })
            .eq('id', store.id)

        setModalSubmitting(false)
        if (!error) {
            await triggerCommission(store.user_id).catch(console.error)
            setActiveModal(null)
            notifyToast(
                `+${daysToAdd} Días Añadidos`,
                `${store.name} activa como Suscriptor hasta el ${newDate.toLocaleDateString()}.`
            )
            fetchStores()
        } else {
            notifyToast('Error al renovar', error.message, 'error')
        }
    }

    // 🚀 CAMBIO BIDIRECCIONAL: PRUEBA GRATIS (7D SIN GRACIA) <-> SUSCRIPTOR (CON 5D DE GRACIA)
    const handleConfirmSwitchTier = async () => {
        if (!activeModal || activeModal.type !== 'switch_tier') return
        const durationDays = parseInt(activeModal.days, 10)
        if (!durationDays || durationDays <= 0) {
            notifyToast('Días inválidos', 'Ingresa una duración mayor a 0 días.', 'error')
            return
        }

        setModalSubmitting(true)
        const { store, targetTier } = activeModal
        const now = new Date()
        const targetEndDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString()

        const updatePayload =
            targetTier === 'subscriber'
                ? {
                      subscription_status: 'active',
                      subscription_ends_at: targetEndDate
                  }
                : {
                      subscription_status: 'trial',
                      subscription_ends_at: null, // Limpieza estricta para que rija trial_ends_at sin días de gracia
                      trial_ends_at: targetEndDate
                  }

        const { error } = await supabase
            .from('stores')
            .update(updatePayload)
            .eq('id', store.id)

        setModalSubmitting(false)
        if (!error) {
            if (targetTier === 'subscriber') {
                await triggerCommission(store.user_id).catch(console.error)
            }
            setActiveModal(null)
            notifyToast(
                targetTier === 'subscriber'
                    ? 'Convertido a Suscriptor'
                    : 'Convertido a Prueba Gratis',
                targetTier === 'subscriber'
                    ? `${store.name} ahora es Suscriptor (${durationDays}d + 5d de gracia al vencer).`
                    : `${store.name} ahora está en Prueba Gratis (${durationDays}d, sin período de gracia).`
            )
            fetchStores()
        } else {
            notifyToast('Error al cambiar modo', error.message, 'error')
        }
    }

    const handleConfirmPauseStore = async () => {
        if (!activeModal || activeModal.type !== 'pause_store') return
        setModalSubmitting(true)
        const { store } = activeModal
        const pastDate = new Date('2000-01-01T00:00:00.000Z').toISOString()

        const { error } = await supabase
            .from('stores')
            .update({
                subscription_status: 'expired',
                subscription_ends_at: store.subEval.isSubscriber ? pastDate : null,
                trial_ends_at: pastDate
            })
            .eq('id', store.id)

        setModalSubmitting(false)
        if (!error) {
            setActiveModal(null)
            notifyToast('Tienda Suspendida', `${store.name} fue bloqueada inmediatamente.`, 'info')
            fetchStores()
        } else {
            notifyToast('Error al suspender', error.message, 'error')
        }
    }

    const handleConfirmDeleteStore = async () => {
        if (!activeModal || activeModal.type !== 'delete_store') return
        setModalSubmitting(true)
        const { store } = activeModal

        const { error } = await supabase.from('stores').delete().eq('id', store.id)
        setModalSubmitting(false)

        if (error) {
            setActiveModal((prev) =>
                prev && prev.type === 'delete_store'
                    ? {
                          ...prev,
                          errorMsg:
                              'Esta tienda tiene productos, pedidos o registros vinculados. Vacía su catálogo antes de eliminarla.'
                      }
                    : prev
            )
        } else {
            setActiveModal(null)
            notifyToast('Tienda Eliminada', `${store.name} fue removida de la plataforma.`, 'info')
            fetchStores()
        }
    }

    // ============================================================================
    // 4. TELEMETRÍA FINANCIERA (MRR REAL SOLO DE SUSCRIPTORES) Y FILTRADO O(1)
    // ============================================================================
    const evaluatedStores: EnrichedStore[] = useMemo(() => {
        const now = new Date()
        return stores.map((store) => ({
            ...store,
            subEval: evaluateStoreSubscription(store, now)
        }))
    }, [stores])

    const { kpis, filterCounts } = useMemo(() => {
        let activeCount = 0
        let inactiveCount = 0
        let payingCount = 0
        let trialCount = 0
        let graceCount = 0
        let mrrValue = 0

        evaluatedStores.forEach((store) => {
            const ev = store.subEval
            if (ev.isOperational) {
                activeCount++
            } else {
                inactiveCount++
            }

            // 🚀 MRR REAL: Solo suma suscriptores pagando (activos o dentro de sus 5 días de gracia)
            if (ev.isPayingSubscriber) {
                payingCount++
                mrrValue += ev.effectivePriceUSD
            }

            if (ev.isTrial && ev.isOperational) {
                trialCount++
            }

            if (ev.isInGracePeriod) {
                graceCount++
            }
        })

        return {
            kpis: {
                total: evaluatedStores.length,
                active: activeCount,
                expired: inactiveCount,
                paying: payingCount,
                trial: trialCount,
                grace: graceCount,
                mrr: mrrValue.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                })
            },
            filterCounts: {
                all: evaluatedStores.length,
                active: activeCount,
                inactive: inactiveCount,
                paying: payingCount,
                trial: trialCount,
                grace: graceCount
            }
        }
    }, [evaluatedStores])

    const FILTER_OPTIONS: {
        id: BossFilterType
        label: string
        shortLabel: string
        dotColor: string
        count: number
    }[] = [
        { id: 'all', label: 'Todos los usuarios', shortLabel: 'Todos', dotColor: 'bg-neutral-400', count: filterCounts.all },
        { id: 'active', label: 'Usuarios Activos', shortLabel: 'Activos', dotColor: 'bg-[#c0de08]', count: filterCounts.active },
        { id: 'paying', label: 'Pagando (Suscriptores)', shortLabel: 'Pagando', dotColor: 'bg-emerald-400', count: filterCounts.paying },
        { id: 'trial', label: 'En Período de Prueba (7d)', shortLabel: 'En Prueba', dotColor: 'bg-sky-400', count: filterCounts.trial },
        { id: 'grace', label: 'En Período de Gracia (5d)', shortLabel: 'En Gracia (5d)', dotColor: 'bg-amber-400', count: filterCounts.grace },
        { id: 'inactive', label: 'Usuarios Inactivos / Vencidos', shortLabel: 'Inactivos', dotColor: 'bg-rose-500', count: filterCounts.inactive }
    ]

    const activeFilterMeta =
        FILTER_OPTIONS.find((f) => f.id === statusFilter) || FILTER_OPTIONS[0]

    const filteredStores = useMemo(() => {
        const term = search.trim().toLowerCase()
        return evaluatedStores.filter((s) => {
            const matchesSearch =
                !term ||
                s.name?.toLowerCase().includes(term) ||
                s.slug?.toLowerCase().includes(term) ||
                (s.owner_whatsapp && s.owner_whatsapp.includes(term)) ||
                (s.phone && s.phone.includes(term))

            if (!matchesSearch) return false

            const ev = s.subEval
            switch (statusFilter) {
                case 'active':
                    return ev.isOperational
                case 'inactive':
                    return ev.isExpired
                case 'paying':
                    return ev.isPayingSubscriber
                case 'trial':
                    return ev.isTrial && ev.isOperational
                case 'grace':
                    return ev.isInGracePeriod
                default:
                    return true
            }
        })
    }, [evaluatedStores, search, statusFilter])

    const toggleMobileStore = (id: string) => {
        setExpandedStoreId((prev) => (prev === id ? null : id))
    }

    if (!isAuthorized) return <div className="min-h-screen bg-[#121212]" />

    return (
        <div className="min-h-screen bg-[#121212] font-sans text-neutral-300 antialiased selection:bg-white selection:text-black">
          {/* HEADER GRAPHITE CON ACTIVADOR DE PUSH BOSS (BLINDADO A 1 LÍNEA EN MOBILE) */}
            <header className="sticky top-0 z-40 bg-[#121212]/95 backdrop-blur-md border-b border-neutral-800 px-3.5 sm:px-6 md:px-8 py-3">
                <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="bg-[#1A1A1A] w-8 h-8 rounded-lg border border-neutral-800 flex items-center justify-center text-white shrink-0">
                            <ShieldAlert size={15} strokeWidth={2.5} />
                        </div>
                        <div className="flex items-baseline gap-1.5 min-w-0">
                            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">
                                Consola Terminal
                            </h1>
                            <span className="hidden sm:inline text-[10px] font-mono text-neutral-500 uppercase tracking-widest whitespace-nowrap">
                                Master
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleEnableBossPush}
                            disabled={subscribingPush}
                            className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
                                bossPushActive
                                    ? 'bg-[#1A1A1A] border-[#c0de08]/40 text-[#c0de08] hover:bg-neutral-800'
                                    : 'bg-[#1A1A1A] border-neutral-800 text-neutral-300 hover:text-white hover:border-neutral-600'
                            }`}
                            title="Recibir notificaciones Push de nuevos usuarios, pruebas y períodos de gracia en este teléfono"
                        >
                            {subscribingPush ? (
                                <Loader2 size={12} className="animate-spin shrink-0" />
                            ) : bossPushActive ? (
                                <BellRing size={12} className="text-[#c0de08] shrink-0" />
                            ) : (
                                <Bell size={12} className="shrink-0" />
                            )}
                            <span className="hidden sm:inline">
                                {bossPushActive ? 'Push Boss Activo' : 'Activar Push Boss'}
                            </span>
                            <span className="sm:hidden">
                                {bossPushActive ? 'ON' : 'Push'}
                            </span>
                        </button>

                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white border border-neutral-800 bg-[#1A1A1A] hover:bg-neutral-800 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg transition-all whitespace-nowrap shrink-0"
                        >
                            <span>Abandonar</span>
                            <ArrowUpRight size={12} className="shrink-0" />
                        </Link>
                    </div>
                </div>
            </header>

            <main className="max-w-[1400px] mx-auto px-3.5 sm:px-6 md:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6">
                {/* 🚀 THE TELEMETRY MONOLITH (Graphite Bento Grid Responsive) */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    {/* CARD 1: INQUILINOS */}
                    <div className="bg-[#1A1A1A] p-3.5 sm:p-5 rounded-md border border-t-0 border-neutral-800 flex flex-col justify-between gap-3 shadow-xs min-w-0">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-neutral-500 truncate">
                                Inquilinos
                            </span>
                            <Store size={13} className="text-neutral-500 shrink-0" />
                        </div>
                        <div className="flex items-baseline justify-between gap-1.5">
                            <span className="text-xl sm:text-3xl font-light tracking-tighter text-white font-mono tabular-nums leading-none">
                                {kpis.total}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-mono text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 sm:px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                                {kpis.trial} Trial
                            </span>
                        </div>
                    </div>

                    {/* CARD 2: LICENCIAS ACTIVAS (Cero colisión de badge 'En Gracia') */}
                    <div className="relative bg-[#1A1A1A] p-3.5 sm:p-5 rounded-md border border-t-0 border-neutral-800 flex flex-col justify-between gap-3 shadow-xs overflow-hidden min-w-0 before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_top,_rgba(192,222,8,0.2)_0%,_rgba(192,222,8,0.05)_50%,_transparent_100%)] before:pointer-events-none">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 blur-[40px] rounded-full pointer-events-none" />
                        <div className="flex items-center justify-between gap-1.5 relative z-10">
                            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-neutral-500 truncate">
                                <span className="sm:hidden">Activas</span>
                                <span className="hidden sm:inline">Licencias Activas</span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                                {kpis.grace > 0 && (
                                    <span className="text-[8px] sm:text-[9px] font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/25 font-mono whitespace-nowrap">
                                        {kpis.grace} Gracia
                                    </span>
                                )}
                                <CheckCircle2 size={13} className="text-[#c0de08] shrink-0" />
                            </div>
                        </div>
                        <div className="flex items-baseline justify-between gap-1.5 relative z-10">
                            <span className="text-xl sm:text-3xl font-light tracking-tighter text-[#c0de08] font-mono tabular-nums leading-none">
                                {kpis.active}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-400 bg-[#121212] px-1.5 sm:px-2 py-0.5 rounded-md border border-neutral-800 font-mono whitespace-nowrap shrink-0">
                                {kpis.total > 0 ? `${Math.round((kpis.active / kpis.total) * 100)}%` : '0%'}
                            </span>
                        </div>
                    </div>

                    {/* CARD 3: INACTIVAS / VENCIDAS */}
                    <div className="relative bg-[#1A1A1A] p-3.5 sm:p-5 rounded-md border border-t-0 border-neutral-800 flex flex-col justify-between gap-3 shadow-xs overflow-hidden min-w-0 before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_top,_rgba(244,63,94,0.30)_0%,_rgba(244,63,94,0.06)_50%,_transparent_100%)] before:pointer-events-none">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-neutral-500 truncate">
                                <span className="sm:hidden">Inactivas</span>
                                <span className="hidden sm:inline">Inactivas / Vencidas</span>
                            </span>
                            <AlertCircle size={13} className="text-rose-500 shrink-0" />
                        </div>
                        <span className="text-xl sm:text-3xl font-light tracking-tighter text-neutral-400 font-mono tabular-nums leading-none">
                            {kpis.expired}
                        </span>
                    </div>

                    {/* CARD 4: MRR REAL */}
                    <div className="bg-[#1A1A1A] p-3.5 sm:p-5 rounded-md border border-neutral-800 border-t-0 flex flex-col justify-between gap-3 shadow-xs min-w-0">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-neutral-500 truncate">
                                MRR Real
                            </span>
                            <span className="text-[8px] sm:text-[9px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">
                                {kpis.paying} Pagando
                            </span>
                        </div>
                        <div className="flex items-baseline gap-1 min-w-0">
                            <span className="text-xl sm:text-3xl font-light tracking-tighter text-white font-mono tabular-nums leading-none truncate">
                                ${kpis.mrr}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-500 font-mono shrink-0">
                                USD
                            </span>
                        </div>
                    </div>
                </section>

                {/* THE COMMAND CAPSULE (Buscador + Botón de Filtros Mobile & Desktop) */}
                <section className="relative z-30">
                    <div className="flex items-center gap-2">
                        {/* Input de Búsqueda */}
                        <div className="relative flex-1 min-w-0 group">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                <Search className="text-neutral-500 group-focus-within:text-white transition-colors" size={15} />
                            </div>
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar tienda, slug o teléfono..."
                                className="w-full h-[2.6rem] bg-[#1A1A1A] border border-neutral-800 focus:border-neutral-600 rounded-lg border-b-[2.6px] border-t-0 pl-10 pr-8 text-xs sm:text-sm font-semibold text-white placeholder:text-neutral-600 outline-none transition-all shadow-xs"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-neutral-500 hover:text-white transition-colors cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {/* Botón de Filtros con Popover Adaptativo (Mobile & Desktop) */}
                        <div className="relative shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsFilterOpen((prev) => !prev)}
                                className={`h-[2.6rem] px-3 sm:px-4 rounded-lg border border-b-[2.6px] border-t-0 flex items-center gap-1.5 sm:gap-2 text-xs font-bold uppercase tracking-wider transition-all active:scale-95 whitespace-nowrap cursor-pointer ${
                                    statusFilter !== 'all'
                                        ? 'bg-white text-black border-white'
                                        : 'bg-[#1A1A1A] text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white'
                                }`}
                            >
                                <SlidersHorizontal size={13} className="shrink-0" />
                                <span className="hidden sm:inline">{activeFilterMeta.shortLabel}</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono leading-none ${
                                        statusFilter !== 'all'
                                            ? 'bg-black/15 text-black font-black'
                                            : 'bg-[#121212] text-neutral-400 border border-neutral-800'
                                    }`}
                                >
                                    {activeFilterMeta.count}
                                </span>
                                <ChevronDown
                                    size={13}
                                    className={`shrink-0 transition-transform duration-200 ${isFilterOpen ? 'rotate-180' : ''}`}
                                />
                            </button>

                            <AnimatePresence>
                                {isFilterOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-40"
                                            onClick={() => setIsFilterOpen(false)}
                                        />
                                        <motion.div
                                            initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 6, scale: 0.97 }}
                                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                            className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-28px)] bg-[#181818] border border-neutral-800 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.7)] p-2 z-50 space-y-1"
                                        >
                                            <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-neutral-800/80 mb-1">
                                                <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                                                    Filtrar Inquilinos
                                                </span>
                                                {statusFilter !== 'all' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setStatusFilter('all')
                                                            setIsFilterOpen(false)
                                                        }}
                                                        className="text-[9px] font-mono text-neutral-400 hover:text-white uppercase tracking-wider cursor-pointer"
                                                    >
                                                        Limpiar
                                                    </button>
                                                )}
                                            </div>

                                            {FILTER_OPTIONS.map((opt) => {
                                                const isSelected = statusFilter === opt.id
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setStatusFilter(opt.id)
                                                            setIsFilterOpen(false)
                                                        }}
                                                        className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between text-left transition-all cursor-pointer ${
                                                            isSelected
                                                                ? 'bg-white text-black font-bold'
                                                                : 'text-neutral-300 hover:bg-[#222222] hover:text-white font-medium'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <span
                                                                className={`w-2 h-2 rounded-full shrink-0 ${opt.dotColor}`}
                                                            />
                                                            <span className="text-xs truncate">{opt.label}</span>
                                                        </div>
                                                        <span
                                                            className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                                                                isSelected
                                                                    ? 'bg-black/10 text-black font-black'
                                                                    : 'bg-[#121212] text-neutral-400 border border-neutral-800'
                                                            }`}
                                                        >
                                                            {opt.count}
                                                        </span>
                                                    </button>
                                                )
                                            })}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </section>

               {/* 🚀 THE TENANT MATRIX (Listado de Tiendas) */}
                <section className="bg-[#1A1A1A] rounded-md border border-neutral-800 overflow-hidden shadow-xs">
                    {loading ? (
                        <div className="py-24 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="animate-spin text-neutral-600" size={24} />
                            <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 font-bold">
                                Compilando datos del clúster...
                            </p>
                        </div>
                    ) : filteredStores.length === 0 ? (
                        <div className="py-20 text-center space-y-3 flex flex-col items-center px-4">
                            <div className="w-12 h-12 rounded-xl bg-[#121212] border border-neutral-800 flex items-center justify-center text-neutral-600">
                                <Search size={20} />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-white tracking-tight">
                                    No hay inquilinos en esta vista
                                </p>
                                <p className="text-[11px] text-neutral-500 font-medium max-w-xs leading-relaxed">
                                    No se encontraron comercios para el filtro &ldquo;{activeFilterMeta.label}&rdquo;.
                                </p>
                            </div>
                            {(statusFilter !== 'all' || search.trim() !== '') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStatusFilter('all')
                                        setSearch('')
                                    }}
                                    className="mt-1 px-3.5 py-1.5 rounded-lg bg-[#121212] border border-neutral-800 hover:border-neutral-600 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-300 hover:text-white transition-colors cursor-pointer"
                                >
                                    Restablecer Filtros
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* TABLE VIEW (DESKTOP) */}
                            <div className="hidden md:block overflow-x-auto no-scrollbar">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-neutral-800 bg-[#121212]/50 text-[9px] font-bold text-neutral-500 uppercase tracking-widest font-mono">
                                            <th className="py-4 px-6">Inquilino (Tenant)</th>
                                            <th className="py-4 px-6">Ciclo de Vida & Facturación</th>
                                            <th className="py-4 px-6 text-right">Comandos de Administración</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-800/50 text-xs">
                                        {filteredStores.map((store) => {
                                            const ev = store.subEval
                                            const hasCustomPrice =
                                                store.subscription_custom_price !== null &&
                                                store.subscription_custom_price !== undefined
                                            const activePrice = ev.effectivePriceUSD

                                            // Configuración visual según el estado del ciclo de vida
                                            const statusDotClass = ev.isExpired
                                                ? 'bg-rose-500'
                                                : ev.isInGracePeriod
                                                  ? 'bg-amber-400 animate-pulse'
                                                  : ev.isTrial
                                                    ? 'bg-sky-400'
                                                    : 'bg-[#c0de08]'

                                            const statusTextClass = ev.isExpired
                                                ? 'text-rose-500'
                                                : ev.isInGracePeriod
                                                  ? 'text-amber-400'
                                                  : ev.isTrial
                                                    ? 'text-sky-400'
                                                    : 'text-[#c0de08]'

                                            const statusLabel = ev.isTrial
                                                ? ev.isExpired
                                                    ? 'Prueba Gratis Vencida (Sin Gracia)'
                                                    : ev.hoursRemaining <= 24
                                                      ? `Prueba Gratis (${ev.hoursRemaining}h restantes)`
                                                      : `Prueba Gratis (${ev.daysRemaining}d restantes)`
                                                : ev.isExpired
                                                  ? 'Suscripción Vencida (Fin de Gracia)'
                                                  : ev.isInGracePeriod
                                                    ? ev.graceHoursRemaining <= 24
                                                        ? `Período de Gracia (${ev.graceHoursRemaining}h para corte)`
                                                        : `Período de Gracia (${ev.graceDaysRemaining}d de 5d restantes)`
                                                    : `Suscriptor Activo (${ev.daysRemaining}d)`

                                            return (
                                                <tr
                                                    key={store.id}
                                                    className="hover:bg-white/[0.02] transition-colors group"
                                                >
                                                    {/* STORE LOGO, NAMES & PHONE */}
                                                    <td className="py-4 px-6 align-top">
                                                        <div className="flex items-start gap-3.5">
                                                            <div className="w-10 h-10 rounded-xl bg-none border border-neutral-800 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                                                                {store.logo_url ? (
                                                                    <Image
                                                                        src={getOptimizedUrl(store.logo_url)}
                                                                        alt={store.name}
                                                                        width={40}
                                                                        height={40}
                                                                        className="w-full h-full object-cover"
                                                                    />
                                                                ) : (
                                                                    <Store size={16} className="text-neutral-600" />
                                                                )}
                                                            </div>

                                                            <div className="space-y-1">
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <span className="font-bold text-sm text-white tracking-tight leading-none">
                                                                        {store.name}
                                                                    </span>

                                                                    {/* Badge de Modalidad: Trial vs Suscriptor */}
                                                                    <span
                                                                        className={`text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                                                                            ev.isTrial
                                                                                ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                                                                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                                                        }`}
                                                                    >
                                                                        {ev.isTrial ? 'Trial 7d' : 'Suscriptor'}
                                                                    </span>

                                                                    {store.referrerName && (
                                                                        <span className="inline-flex items-center gap-1 bg-indigo-500/10 text-indigo-400 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-indigo-500/20">
                                                                            <Users size={8} /> Afiliado: {store.referrerName}
                                                                        </span>
                                                                    )}

                                                                    {(fiscalConfigs[store.id]?.addon_status === 'active' ||
                                                                        fiscalConfigs[store.id]?.addon_status === 'trial') && (
                                                                        <span
                                                                            className={`inline-flex items-center gap-1 text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                                                                                fiscalConfigs[store.id]?.addon_status === 'active'
                                                                                    ? 'bg-[#c0de08]/10 text-[#c0de08] border-[#c0de08]/30'
                                                                                    : 'bg-sky-500/10 text-sky-400 border-sky-500/25'
                                                                            }`}
                                                                        >
                                                                            <FileCheck2 size={8} />
                                                                            {fiscalConfigs[store.id]?.addon_status === 'active'
                                                                                ? 'SENIAT'
                                                                                : 'SENIAT Trial'}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <Link
                                                                    href={`/${store.slug}`}
                                                                    target="_blank"
                                                                    className="inline-flex items-center gap-1 text-[10px] text-neutral-500 hover:text-neutral-300 transition-colors font-mono"
                                                                >
                                                                    <Globe size={10} className="opacity-70" />
                                                                    {store.slug}.preziso.shop
                                                                    <ExternalLink size={9} className="opacity-50" />
                                                                </Link>

                                                                <div className="flex items-center gap-1.5 text-[9px] font-mono text-neutral-500 pt-0.5">
                                                                    <Smartphone size={10} />
                                                                    <span>
                                                                        {store.owner_whatsapp ||
                                                                            store.phone ||
                                                                            'Sin número registrado'}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* STATUS, GRACE PERIOD & PRICE */}
                                                    <td className="py-4 px-6 align-top">
                                                        <div className="space-y-2">
                                                            <div className="flex items-center gap-2">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`}
                                                                />
                                                                <span
                                                                    className={`font-bold text-[10px] uppercase tracking-wider ${statusTextClass}`}
                                                                >
                                                                    {statusLabel}
                                                                </span>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-[10px] text-neutral-400 flex items-center gap-1 font-mono bg-[#121212] px-2 py-0.5 rounded border border-neutral-800">
                                                                    <Clock size={10} />
                                                                    {ev.isTrial ? 'Fin Prueba:' : 'Corte:'}{' '}
                                                                    {ev.baseEndsAt.toLocaleDateString()}
                                                                </span>

                                                                {ev.isSubscriber && ev.graceEndsAt && (
                                                                    <span
                                                                        className={`text-[10px] flex items-center gap-1 font-mono px-2 py-0.5 rounded border ${
                                                                            ev.isInGracePeriod
                                                                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 font-bold'
                                                                                : 'bg-[#121212] text-neutral-500 border-neutral-800'
                                                                        }`}
                                                                    >
                                                                        +5d Gracia: {ev.graceEndsAt.toLocaleDateString()}
                                                                    </span>
                                                                )}

                                                                <span
                                                                    className={`text-[10px] flex items-center gap-1 font-mono px-2 py-0.5 rounded border font-bold ${
                                                                        hasCustomPrice
                                                                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                                                            : 'bg-[#121212] text-neutral-400 border-neutral-800'
                                                                    }`}
                                                                >
                                                                    <DollarSign size={10} />
                                                                    {activePrice.toFixed(2)}/mes
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* COMMAND ACTIONS */}
                                                    <td className="py-4 px-6 align-top text-right">
                                                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                            {/* MAGIC LINK WHATSAPP */}
                                                            <button
                                                                type="button"
                                                                onClick={() => sendMagicLink(store)}
                                                                className="bg-[#000000]/10 hover:bg-[#4d4949aa] text-[#e7ede9] hover:text-white border border-[#fff5]/20 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                                                title="Enviar link de cobro"
                                                            >
                                                                <MessageCircle size={12} />
                                                                Cobrar
                                                            </button>

                                                            <div className="w-px h-4 bg-neutral-800 mx-0.5 hidden xl:block" />

                                                            {/* 🚀 CONMUTADOR BIDIRECCIONAL: TRIAL <-> SUSCRIPTOR */}
                                                            <button
                                                                type="button"
                                                                onClick={() => openSwitchTierModal(store)}
                                                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 border cursor-pointer ${
                                                                    ev.isTrial
                                                                        ? 'bg-[#121212] border-sky-500/30 text-sky-400 hover:bg-sky-500/10'
                                                                        : 'bg-[#121212] border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                                                                }`}
                                                                title={
                                                                    ev.isTrial
                                                                        ? 'Pasar de Prueba Gratis a Suscriptor Comercial'
                                                                        : 'Pasar de Suscriptor a Período de Prueba Gratis'
                                                                }
                                                            >
                                                                <ArrowLeftRight size={12} />
                                                                <span className="hidden xl:inline">
                                                                    {ev.isTrial ? 'A Suscriptor' : 'A Prueba'}
                                                                </span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openFiscalAddonModal(store)}
                                                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 border cursor-pointer ${
                                                                    fiscalConfigs[store.id]?.addon_status === 'active' ||
                                                                    fiscalConfigs[store.id]?.addon_status === 'trial'
                                                                        ? 'bg-[#121212] border-[#c0de08]/40 text-[#c0de08] hover:bg-[#c0de08]/10'
                                                                        : 'bg-[#121212] border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                                                                }`}
                                                                title="Gestionar Add-on Facturación Digital SENIAT"
                                                            >
                                                                <FileCheck2 size={12} />
                                                                <span className="hidden xl:inline">Fiscal</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openCustomPriceModal(store)}
                                                                className="bg-[#121212] border border-neutral-800 hover:bg-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                                                title="Editar Tarifa"
                                                            >
                                                                <Tag size={12} />
                                                                <span className="hidden xl:inline">Tarifa</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openRenewDaysModal(store)}
                                                                className="bg-[#121212] border border-neutral-800 hover:bg-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                                                title="Añadir días de suscripción"
                                                            >
                                                                <Clock size={12} />
                                                                <span className="hidden xl:inline">Renovar</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openImpersonateModal(store)}
                                                                className="bg-[#121212] border border-neutral-800 hover:bg-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                                                title="Sesión Soporte"
                                                            >
                                                                <Eye size={12} />
                                                            </button>

                                                            <div className="w-px h-4 bg-neutral-800 mx-0.5" />

                                                            <button
                                                                type="button"
                                                                onClick={() => openPauseStoreModal(store)}
                                                                className="bg-[#121212] border border-neutral-800 hover:bg-rose-950/50 hover:text-rose-500 hover:border-rose-900/50 text-neutral-500 px-2 py-1.5 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                                title="Suspender inmediatamente"
                                                            >
                                                                <Lock size={12} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openDeleteStoreModal(store)}
                                                                className="bg-[#121212] border border-neutral-800 hover:bg-red-950/50 hover:text-red-500 hover:border-red-900/50 text-neutral-600 px-2 py-1.5 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                                title="Eliminar Tienda"
                                                            >
                                                                <Trash2 size={12} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* MOBILE ACCORDION (COMPACT & TACTICAL UX) */}
                            <div className="block md:hidden divide-y divide-neutral-800">
                                {filteredStores.map((store) => {
                                    const ev = store.subEval
                                    const isExpanded = expandedStoreId === store.id
                                    const activePrice = ev.effectivePriceUSD

                                    const statusDotClass = ev.isExpired
                                        ? 'bg-rose-500'
                                        : ev.isInGracePeriod
                                          ? 'bg-amber-400 animate-pulse'
                                          : ev.isTrial
                                            ? 'bg-sky-400'
                                            : 'bg-[#c0de08]'

                                    const badgeText = ev.isExpired
                                        ? 'VENCIDA'
                                        : ev.isInGracePeriod
                                          ? `GRACIA ${ev.graceDaysRemaining}D`
                                          : ev.isTrial
                                            ? `TRIAL ${ev.daysRemaining}D`
                                            : `ACTIVA`

                                    const badgeClass = ev.isExpired
                                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                        : ev.isInGracePeriod
                                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                          : ev.isTrial
                                            ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                                            : 'bg-emerald-500/10 text-[#c0de08] border-[#c0de08]/20'

                                    return (
                                        <div key={store.id} className="transition-all">
                                           {/* HEADER FILA (Jerarquía de 2 columnas sin colisión con nombres largos) */}
                                            <div
                                                onClick={() => toggleMobileStore(store.id)}
                                                className="p-3.5 flex items-center justify-between gap-3 cursor-pointer active:bg-[#121212] transition-colors"
                                            >
                                                {/* Columna Izquierda: Logo + Nombre + Dominio */}
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                    <div className="w-9 h-9 rounded-lg bg-[#121212] border border-neutral-800 overflow-hidden flex items-center justify-center shrink-0">
                                                        {store.logo_url ? (
                                                            <Image
                                                                src={getOptimizedUrl(store.logo_url)}
                                                                alt=""
                                                                width={36}
                                                                height={36}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            <Store size={14} className="text-neutral-600" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <p className="font-bold text-white text-xs truncate leading-snug">
                                                                {store.name}
                                                            </p>
                                                            <span
                                                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`}
                                                            />
                                                        </div>

                                                        <Link
                                                            href={`/${store.slug}`}
                                                            target="_blank"
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="inline-flex items-center gap-1 text-[10px] text-neutral-500 hover:text-neutral-300 transition-colors font-mono max-w-full"
                                                        >
                                                            <Globe size={10} className="opacity-70 shrink-0" />
                                                            <span className="truncate">{store.slug}.preziso.shop</span>
                                                            <ExternalLink size={9} className="opacity-50 shrink-0" />
                                                        </Link>
                                                    </div>
                                                </div>

                                                {/* Columna Derecha: Precio arriba + Badge de Estado abajo + Chevron */}
                                                <div className="flex items-center gap-2.5 shrink-0">
                                                    <div className="flex flex-col items-end gap-1">
                                                        <span className="font-mono text-xs font-bold text-white tabular-nums leading-none">
                                                            ${activePrice.toFixed(2)}
                                                        </span>
                                                        <span
                                                            className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border leading-none whitespace-nowrap ${badgeClass}`}
                                                        >
                                                            {badgeText}
                                                        </span>
                                                    </div>
                                                    <div className="text-neutral-500">
                                                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* SECCIÓN DESPLEGABLE TÁCTICA */}
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: 'auto', opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        className="bg-[#121212]/50 px-4 pb-4 pt-1 space-y-4 border-t border-neutral-800 overflow-hidden"
                                                    >
                                                        <div className="space-y-2 text-[10px] text-neutral-400 font-mono pt-2">
                                                            <div className="flex justify-between items-center bg-[#1A1A1A] p-2 rounded-lg border border-neutral-800">
                                                                <span className="flex items-center gap-1.5">
                                                                    <Smartphone size={12} /> Contacto:
                                                                </span>
                                                                <span className="text-neutral-300">
                                                                    {store.owner_whatsapp || store.phone || 'No registrado'}
                                                                </span>
                                                            </div>
                                                            <div className="flex justify-between items-center bg-[#1A1A1A] p-2 rounded-lg border border-neutral-800">
                                                                <span className="flex items-center gap-1.5">
                                                                    <Clock size={12} />{' '}
                                                                    {ev.isTrial ? 'Fin de Prueba:' : 'Fecha de Corte:'}
                                                                </span>
                                                                <span
                                                                    className={
                                                                        ev.isExpired
                                                                            ? 'text-rose-500 font-bold'
                                                                            : ev.isInGracePeriod
                                                                              ? 'text-amber-400 font-bold'
                                                                              : 'text-emerald-400 font-bold'
                                                                    }
                                                                >
                                                                    {ev.baseEndsAt.toLocaleDateString()}
                                                                </span>
                                                            </div>
                                                            {ev.isSubscriber && ev.graceEndsAt && (
                                                                <div className="flex justify-between items-center bg-[#1A1A1A] p-2 rounded-lg border border-neutral-800">
                                                                    <span className="flex items-center gap-1.5">
                                                                        <ShieldCheck size={12} /> Fin Gracia (5d):
                                                                    </span>
                                                                    <span className="text-amber-300 font-bold">
                                                                        {ev.graceEndsAt.toLocaleDateString()}
                                                                    </span>
                                                                </div>
                                                            )}
                                                            {store.subscription_custom_reason && (
                                                                <div className="flex justify-between items-center bg-[#1A1A1A] p-2 rounded-lg border border-neutral-800">
                                                                    <span className="flex items-center gap-1.5">
                                                                        <Tag size={12} /> Nota Precio:
                                                                    </span>
                                                                    <span className="text-amber-400 truncate max-w-[160px]">
                                                                        {store.subscription_custom_reason}
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* BOTONERA MÓVIL */}
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => sendMagicLink(store)}
                                                                className="col-span-2 bg-[#1A1A1A] border border-[#34373a] text-white text-[11px] font-bold uppercase tracking-wider py-3 rounded-lg hover:bg-[#595e5b] transition-colors flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98]"
                                                            >
                                                                <MessageCircle size={14} />
                                                                <span>Cobrar vía WhatsApp</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openSwitchTierModal(store)}
                                                                className="col-span-2 bg-[#1A1A1A] border border-sky-500/30 text-sky-400 text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg hover:bg-sky-500/10 transition-colors flex items-center justify-center gap-1.5 active:scale-95"
                                                            >
                                                                <ArrowLeftRight size={12} />
                                                                <span>
                                                                    {ev.isTrial
                                                                        ? 'Cambiar de Prueba a Suscriptor'
                                                                        : 'Cambiar de Suscriptor a Prueba'}
                                                                </span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openFiscalAddonModal(store)}
                                                                className="col-span-2 bg-[#1A1A1A] border border-[#c0de08]/30 text-[#c0de08] text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg hover:bg-[#c0de08]/10 transition-colors flex items-center justify-center gap-1.5 active:scale-95"
                                                            >
                                                                <FileCheck2 size={12} />
                                                                <span>
                                                                    Add-on Facturación Digital (
                                                                    {fiscalConfigs[store.id]?.addon_status === 'active'
                                                                        ? 'Activo'
                                                                        : fiscalConfigs[store.id]?.addon_status === 'trial'
                                                                          ? 'Prueba'
                                                                          : 'Inactivo'}
                                                                    )
                                                                </span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => openCustomPriceModal(store)}
                                                                className="bg-[#1A1A1A] border border-neutral-800 text-neutral-300 text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg hover:bg-neutral-800 transition-colors flex flex-col items-center justify-center gap-1 active:scale-95"
                                                            >
                                                                <Tag size={12} /> Tarifa
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openRenewDaysModal(store)}
                                                                className="bg-[#1A1A1A] border border-neutral-800 text-neutral-300 text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg hover:bg-neutral-800 transition-colors flex flex-col items-center justify-center gap-1 active:scale-95"
                                                            >
                                                                <Clock size={12} /> Renovar
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openImpersonateModal(store)}
                                                                className="bg-[#1A1A1A] border border-neutral-800 text-neutral-300 text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg hover:bg-neutral-800 transition-colors flex flex-col items-center justify-center gap-1 active:scale-95"
                                                            >
                                                                <Eye size={12} /> Soporte
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openPauseStoreModal(store)}
                                                                className="bg-rose-950/30 border border-rose-900/50 text-rose-500 hover:text-rose-400 hover:bg-rose-900/50 text-[10px] font-bold uppercase tracking-wider py-2.5 rounded-lg transition-colors flex flex-col items-center justify-center gap-1 active:scale-95"
                                                            >
                                                                <Lock size={12} /> Pausar
                                                            </button>
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    )
                                })}
                            </div>
                        </>
                    )}
                </section>
            </main>

            {/* ========================================================================
                💎 MOTOR DE TOASTS & MODALES NATIVOS GRAPHITE (120 FPS / CERO SWEETALERT)
            ======================================================================== */}
            <AnimatePresence>
                {toast && (
                    <motion.div
                        key={toast.id}
                        initial={{ opacity: 0, y: -16, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -12, scale: 0.96 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="fixed top-5 right-5 z-[120] max-w-sm bg-[#181818]/95 backdrop-blur-xl border border-neutral-800 rounded-xl px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.6)] flex items-start gap-3"
                    >
                        <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                toast.tone === 'error'
                                    ? 'bg-rose-500'
                                    : toast.tone === 'info'
                                      ? 'bg-sky-400'
                                      : 'bg-[#c0de08]'
                            }`}
                        />
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-white tracking-tight">{toast.title}</p>
                            {toast.subtitle && (
                                <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                                    {toast.subtitle}
                                </p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {activeModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            onClick={() => !modalSubmitting && setActiveModal(null)}
                            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
                        />

                        <motion.div
                            initial={{ opacity: 0, y: 12, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.97 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="relative z-10 w-full max-w-md bg-[#161616] border border-neutral-800 rounded-2xl shadow-[0_25px_70px_rgba(0,0,0,0.75)] overflow-hidden transform-gpu"
                        >
                            {/* Halo superior Graphite */}
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

                            {/* Cabecera Común del Modal */}
                            <div className="px-6 py-4 border-b border-neutral-800/80 flex items-center justify-between bg-[#121212]/60">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-400 truncate">
                                        {activeModal.type === 'custom_price' && 'Tarifa Preferencial'}
                                        {activeModal.type === 'whatsapp_prompt' && 'Vincular WhatsApp'}
                                        {activeModal.type === 'renew_days' && 'Extender Licencia'}
                                        {activeModal.type === 'switch_tier' && 'Modo de Suscripción'}
                                        {activeModal.type === 'impersonate' && 'Acceso Criptográfico'}
                                        {activeModal.type === 'pause_store' && 'Suspensión Inmediata'}
                                        {activeModal.type === 'delete_store' && 'Destrucción de Registro'}
                                        {activeModal.type === 'fiscal_addon' && 'Add-on Facturación Digital'}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => !modalSubmitting && setActiveModal(null)}
                                    className="w-7 h-7 rounded-lg border border-neutral-800 hover:border-neutral-600 flex items-center justify-center text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            {/* 1. MODAL: TARIFA ESPECIAL */}
                            {activeModal.type === 'custom_price' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Tarifa base global: ${PREZISO_BILLING.priceUSD}/mes.
                                        </p>
                                    </div>

                                    <div className="space-y-4">
                                        <div>
                                            <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block mb-1.5">
                                                Precio Especial Mensual (USD)
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={activeModal.price}
                                                onChange={(e) =>
                                                    setActiveModal({ ...activeModal, price: e.target.value })
                                                }
                                                placeholder={`${PREZISO_BILLING.priceUSD} (Tarifa Estándar)`}
                                                className="w-full px-3.5 py-2.5 bg-[#101010] border border-neutral-800 focus:border-neutral-500 rounded-xl text-sm font-mono text-white outline-none transition-colors"
                                            />
                                            <p className="text-[10px] text-neutral-500 mt-1">
                                                Déjalo vacío para restablecer a ${PREZISO_BILLING.priceUSD}.
                                            </p>
                                        </div>

                                        <div>
                                            <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block mb-1.5">
                                                Motivo / Etiqueta Interna
                                            </label>
                                            <input
                                                type="text"
                                                value={activeModal.reason}
                                                onChange={(e) =>
                                                    setActiveModal({ ...activeModal, reason: e.target.value })
                                                }
                                                placeholder="Ej: Fundador, Alianza Comercial..."
                                                className="w-full px-3.5 py-2.5 bg-[#101010] border border-neutral-800 focus:border-neutral-500 rounded-xl text-xs text-white outline-none transition-colors"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 hover:border-neutral-700 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmCustomPrice}
                                            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Guardar Tarifa</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* 2. MODAL: WHATSAPP DEL DUEÑO */}
                            {activeModal.type === 'whatsapp_prompt' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            WhatsApp de {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Esta tienda no tiene teléfono registrado. Ingrésalo para guardarlo y abrir el chat de cobro.
                                        </p>
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block mb-1.5">
                                            Número de WhatsApp (con código de país o local)
                                        </label>
                                        <input
                                            type="text"
                                            autoFocus
                                            value={activeModal.phone}
                                            onChange={(e) =>
                                                setActiveModal({ ...activeModal, phone: e.target.value })
                                            }
                                            placeholder="Ej: 584141234567"
                                            className="w-full px-3.5 py-2.5 bg-[#101010] border border-neutral-800 focus:border-neutral-500 rounded-xl text-sm font-mono text-white outline-none transition-colors"
                                        />
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmWhatsAppPrompt}
                                            className="px-5 py-2.5 rounded-xl bg-[#c0de08] hover:brightness-110 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Guardar y Cobrar</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* 3. MODAL: RENOVAR DÍAS */}
                            {activeModal.type === 'renew_days' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            Renovar {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Al renovar, el comercio queda activo como Suscriptor Comercial con derecho a 5 días de gracia al vencer.
                                        </p>
                                    </div>

                                    <div className="space-y-3">
                                        <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block">
                                            Días a sumar a la licencia
                                        </label>

                                        <div className="grid grid-cols-5 gap-1.5">
                                            {['7', '15', '30', '90', '365'].map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() =>
                                                        setActiveModal({ ...activeModal, days: preset })
                                                    }
                                                    className={`py-2 rounded-lg font-mono text-xs font-bold border transition-all cursor-pointer ${
                                                        activeModal.days === preset
                                                            ? 'bg-white text-black border-white'
                                                            : 'bg-[#101010] text-neutral-400 border-neutral-800 hover:border-neutral-600'
                                                    }`}
                                                >
                                                    +{preset}d
                                                </button>
                                            ))}
                                        </div>

                                        <input
                                            type="number"
                                            min={1}
                                            value={activeModal.days}
                                            onChange={(e) =>
                                                setActiveModal({ ...activeModal, days: e.target.value })
                                            }
                                            className="w-full px-3.5 py-2.5 bg-[#101010] border border-neutral-800 focus:border-neutral-500 rounded-xl text-sm font-mono text-white text-center outline-none transition-colors"
                                        />
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmRenewDays}
                                            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Añadir +{activeModal.days || 0} Días</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* 4. MODAL: CAMBIO BIDIRECCIONAL TRIAL <-> SUSCRIPTOR */}
                            {activeModal.type === 'switch_tier' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            Cambiar Modalidad: {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Alterna entre Prueba Gratis (sin período de gracia) y Suscriptor Comercial (con 5 días de gracia automáticos).
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 p-1 bg-[#101010] border border-neutral-800 rounded-xl">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setActiveModal({
                                                    ...activeModal,
                                                    targetTier: 'subscriber',
                                                    days: '30'
                                                })
                                            }
                                            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                                activeModal.targetTier === 'subscriber'
                                                    ? 'bg-white text-black'
                                                    : 'text-neutral-400 hover:text-white'
                                            }`}
                                        >
                                            Suscriptor (+5d Gracia)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setActiveModal({
                                                    ...activeModal,
                                                    targetTier: 'trial',
                                                    days: '7'
                                                })
                                            }
                                            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                                activeModal.targetTier === 'trial'
                                                    ? 'bg-sky-400 text-black'
                                                    : 'text-neutral-400 hover:text-white'
                                            }`}
                                        >
                                            Prueba Gratis (0d Gracia)
                                        </button>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-[#101010] border border-neutral-800/90 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest">
                                                {activeModal.targetTier === 'subscriber'
                                                    ? 'Días de Suscripción Activa'
                                                    : 'Días de Prueba Gratis'}
                                            </label>
                                            <Calendar size={13} className="text-neutral-500" />
                                        </div>
                                        <input
                                            type="number"
                                            min={1}
                                            value={activeModal.days}
                                            onChange={(e) =>
                                                setActiveModal({ ...activeModal, days: e.target.value })
                                            }
                                            className="w-full px-3 py-2 bg-[#161616] border border-neutral-800 focus:border-neutral-500 rounded-lg text-sm font-mono text-white outline-none"
                                        />
                                        <p className="text-[10px] text-neutral-500 leading-relaxed">
                                            {activeModal.targetTier === 'subscriber'
                                                ? 'Se contabilizará en el MRR Real y al vencer su fecha de corte tendrá 5 días de gracia automáticos.'
                                                : 'No sumará al MRR Real y al concluir estos días de prueba se pausará inmediatamente sin días de gracia.'}
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmSwitchTier}
                                            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>
                                                Aplicar Modo{' '}
                                                {activeModal.targetTier === 'subscriber'
                                                    ? 'Suscriptor'
                                                    : 'Prueba'}
                                            </span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* 5. MODAL: TOKEN DE SOPORTE (IMPERSONATE) */}
                            {activeModal.type === 'impersonate' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            Soporte In-Situ: {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Llave de sesión temporal para auditar el panel del comerciante.
                                        </p>
                                    </div>

                                    {activeModal.loading ? (
                                        <div className="py-10 flex flex-col items-center justify-center gap-3">
                                            <Loader2 size={22} className="animate-spin text-white" />
                                            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                                Firmando token criptográfico...
                                            </span>
                                        </div>
                                    ) : activeModal.error ? (
                                        <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-900/50 text-xs text-rose-300">
                                            {activeModal.error}
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            <button
                                                type="button"
                                                disabled={activeModal.connecting}
                                                onClick={async () => {
                                                    if (!activeModal.url) return
                                                    setActiveModal({ ...activeModal, connecting: true })
                                                    await supabase.auth.signOut()
                                                    window.location.href = activeModal.url
                                                }}
                                                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                                            >
                                                {activeModal.connecting ? (
                                                    <>
                                                        <Loader2 size={14} className="animate-spin" />
                                                        <span>Conectando...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Sparkles size={14} />
                                                        <span>Iniciar Sesión In-Situ</span>
                                                    </>
                                                )}
                                            </button>

                                            <div className="space-y-1.5">
                                                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 block">
                                                    Link para Ventana de Incógnito:
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="text"
                                                        readOnly
                                                        value={activeModal.url || ''}
                                                        className="flex-1 px-3 py-2.5 rounded-xl bg-[#101010] border border-neutral-800 text-[10px] font-mono text-neutral-300 outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (!activeModal.url) return
                                                            navigator.clipboard.writeText(activeModal.url)
                                                            setActiveModal({ ...activeModal, copied: true })
                                                            notifyToast('Token Copiado', 'Pégalo en una ventana de incógnito.')
                                                        }}
                                                        className="px-3.5 py-2.5 rounded-xl bg-[#101010] border border-neutral-800 hover:border-neutral-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                                    >
                                                        {activeModal.copied ? (
                                                            <Check size={14} className="text-[#c0de08]" />
                                                        ) : (
                                                            <Copy size={14} />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 6. MODAL: SUSPENDER TIENDA */}
                            {activeModal.type === 'pause_store' && (
                                <div className="p-6 space-y-5">
                                    <div className="space-y-1.5">
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            ¿Suspender {activeModal.store.name}?
                                        </h3>
                                        <p className="text-xs text-neutral-400 leading-relaxed">
                                            Se omitirá cualquier período de gracia restante y el acceso tanto al panel como al catálogo público quedará restringido de inmediato.
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmPauseStore}
                                            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Sí, Suspender Ahora</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* 7. MODAL: ELIMINAR TIENDA */}
                            {activeModal.type === 'delete_store' && (
                                <div className="p-6 space-y-5">
                                    <div className="space-y-1.5">
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            ¿Eliminar definitivamente {activeModal.store.name}?
                                        </h3>
                                        <p className="text-xs text-neutral-400 leading-relaxed">
                                            Esta operación destruirá el registro de la tienda en la base de datos de manera irreversible.
                                        </p>
                                    </div>

                                    {activeModal.errorMsg && (
                                        <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-900/60 text-xs text-rose-300 leading-relaxed">
                                            {activeModal.errorMsg}
                                        </div>
                                    )}

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmDeleteStore}
                                            className="px-5 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-rose-100 border border-rose-700 text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Destruir Tienda</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                            {/* 8. MODAL: ADD-ON FACTURACIÓN DIGITAL (SENIAT / ABC DIGITAL) */}
                            {activeModal.type === 'fiscal_addon' && (
                                <div className="p-6 space-y-5">
                                    <div>
                                        <h3 className="text-base font-bold text-white tracking-tight">
                                            {activeModal.store.name}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-0.5">
                                            Controla el acceso al Add-on de Facturación Digital (${PREZISO_FISCAL_ADDON.priceUSD}/mes base).
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#101010] border border-neutral-800 rounded-xl">
                                        {[
                                            { id: 'activate', label: 'Activar', activeCls: 'bg-[#c0de08] text-black' },
                                            { id: 'trial', label: 'Prueba', activeCls: 'bg-sky-400 text-black' },
                                            { id: 'suspend', label: 'Suspender', activeCls: 'bg-rose-600 text-white' }
                                        ].map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() =>
                                                    setActiveModal({
                                                        ...activeModal,
                                                        action: opt.id as any,
                                                        days: opt.id === 'trial' ? '7' : '30'
                                                    })
                                                }
                                                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                                    activeModal.action === opt.id
                                                        ? opt.activeCls
                                                        : 'text-neutral-400 hover:text-white'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>

                                    {activeModal.action !== 'suspend' && (
                                        <div className="space-y-4">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block">
                                                    Duración (Días)
                                                </label>
                                                <div className="grid grid-cols-4 gap-1.5">
                                                    {['7', '30', '90', '365'].map((d) => (
                                                        <button
                                                            key={d}
                                                            type="button"
                                                            onClick={() =>
                                                                setActiveModal({ ...activeModal, days: d })
                                                            }
                                                            className={`py-1.5 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                                                                activeModal.days === d
                                                                    ? 'bg-white text-black border-white'
                                                                    : 'bg-[#101010] text-neutral-400 border-neutral-800'
                                                            }`}
                                                        >
                                                            +{d}d
                                                        </button>
                                                    ))}
                                                </div>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={activeModal.days}
                                                    onChange={(e) =>
                                                        setActiveModal({ ...activeModal, days: e.target.value })
                                                    }
                                                    className="w-full px-3.5 py-2 bg-[#101010] border border-neutral-800 rounded-xl text-sm font-mono text-white text-center outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest block mb-1.5">
                                                    Tarifa Especial Add-on USD (Opcional)
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={activeModal.customPriceUsd}
                                                    onChange={(e) =>
                                                        setActiveModal({
                                                            ...activeModal,
                                                            customPriceUsd: e.target.value
                                                        })
                                                    }
                                                    placeholder={`${PREZISO_FISCAL_ADDON.priceUSD} (Tarifa estándar)`}
                                                    className="w-full px-3.5 py-2 bg-[#101010] border border-neutral-800 rounded-xl text-xs font-mono text-white outline-none"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-end gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setActiveModal(null)}
                                            className="px-4 py-2.5 rounded-xl border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-400 hover:text-white cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={modalSubmitting}
                                            onClick={handleConfirmFiscalAddon}
                                            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                            {modalSubmitting && <Loader2 size={13} className="animate-spin" />}
                                            <span>Aplicar Cambios</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    )
}
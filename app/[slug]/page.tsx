// app/[slug]/page.tsx
import StoreInterface from '@/components/StoreInterface'
import StoreTracker from '@/components/StoreTracker'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import StoreLoadingSkeleton from './StoreLoadingSkeleton'
import RestaurantInterface from '@/components/restaurant/RestaurantInterface'
import { Metadata } from 'next'
import { Rocket } from 'lucide-react'
import PrezisoFeedbackProvider from '@/components/ui/PrezisoFeedbackProvider'
import { evaluateStoreSubscription } from '@/lib/config/billing'
import {
  getStoreData,
  getLiveStoreData,
  getPublicProductForMetadata,
  getStoreThemeShell,
  loadPublicStorePayload
} from '@/lib/store/loadPublicStore'
import { formatUSD } from '@/utils/currency'

export const revalidate = 60

export async function generateMetadata({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>,
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<Metadata> {
  const { slug } = await params
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const rawProductParam = typeof resolvedSearchParams?.p === 'string' ? resolvedSearchParams.p : null

  const store = await getStoreData(slug)
  if (!store) {
    return { title: 'Tienda no encontrada | Preziso', description: 'Esta tienda no existe.' }
  }

  const fallbackOg = store.hero_url || store.logo_url || 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1200&auto=format&fit=crop'

  // Soporte OpenGraph retrocompatible si alguien abre un enlace con ?p=ID
  if (rawProductParam) {
    const product = await getPublicProductForMetadata(store, rawProductParam)
    if (product) {
      const listPrice = Number(product.usd_cash_price || 0) + Number(product.usd_penalty || 0)
      const priceLabel = listPrice > 0 ? ` — ${formatUSD(listPrice)}` : ''
      const metaTitle = `${product.name}${priceLabel} | ${store.name}`
      const cleanDesc = (product.description || '').replace(/\s+/g, ' ').trim().slice(0, 145)
      const metaDescription = cleanDesc || `Disponible en ${store.name}. Haz tu pedido en línea al instante.`
      const ogImage = product.image_url || fallbackOg

      return {
        title: metaTitle,
        description: metaDescription,
        openGraph: {
          title: metaTitle,
          description: metaDescription,
          url: `https://${slug}.preziso.shop/p/${product.id}`,
          siteName: store.name,
          images: [{ url: ogImage, alt: product.name }],
          locale: 'es_VE',
          type: 'website',
        },
        twitter: {
          card: 'summary_large_image',
          title: metaTitle,
          description: metaDescription,
          images: [ogImage],
        },
        icons: { icon: store.logo_url || '/favicon.ico' }
      }
    }
  }

  const metaTitle = `${store.name} | Catálogo Oficial`
  const metaDescription = `Explora el catálogo de ${store.name}. Haz tu pedido en línea de forma rápida y segura.`

  return {
    title: metaTitle,
    description: metaDescription,
    openGraph: {
      title: metaTitle,
      description: metaDescription,
      url: `https://${slug}.preziso.shop`,
      siteName: store.name,
      images: [{ url: fallbackOg, width: 1200, height: 630, alt: metaTitle }],
      locale: 'es_VE',
      type: 'website',
    },
    icons: { icon: store.logo_url || '/favicon.ico' }
  }
}

export default async function StorePage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>,
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { slug } = await params
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const isPreview = resolvedSearchParams?.mode === 'preview'
  const initialProductId = typeof resolvedSearchParams?.p === 'string' ? resolvedSearchParams.p : null

  const store = isPreview ? await getLiveStoreData(slug) : await getStoreData(slug)
  if (!store) return notFound()

  // Escudo de Reputación / Suscripción (0 días de gracia en Trial, 5 días en Suscriptores)
  const subscriptionEval = evaluateStoreSubscription(store)

  if (subscriptionEval.isExpired) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-6 text-center font-sans relative overflow-hidden">
        <div className="bg-white p-10 md:p-14 rounded-3xl border border-gray-200 max-w-md w-full relative z-10">
          <div className="w-20 h-20 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-8">
            <Rocket size={32} strokeWidth={2} className="text-black" />
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight mb-3">Mantenimiento</h1>
          <p className="text-gray-500 text-sm font-medium leading-relaxed">
            La tienda <b className="text-black">{store.name}</b> está recibiendo mejoras estructurales.
          </p>
        </div>
      </div>
    )
  }

  const { isDark, themeVariables } = getStoreThemeShell(store)

  return (
    <div
      style={{ ...themeVariables, backgroundColor: 'var(--store-background)' }}
      className={`min-h-screen font-sans antialiased ${isDark ? 'dark text-neutral-50' : 'text-neutral-900'}`}
    >
      {/* 🚀 Ahorro de escrituras BD: Tracker desactivado en modo preview */}
      {!isPreview && <StoreTracker storeId={store.id} />}

      {/* 💎 MOTOR NATIVO DE ALERTAS Y TOASTS ADAPTATIVOS */}
      <PrezisoFeedbackProvider />

      <Suspense fallback={<StoreLoadingSkeleton />}>
        <DeferredStoreContent store={store} isPreview={isPreview} initialProductId={initialProductId} />
      </Suspense>
    </div>
  )
}

async function DeferredStoreContent({
  store,
  isPreview,
  initialProductId
}: {
  store: any,
  isPreview: boolean,
  initialProductId?: string | null
}) {
  const payload = await loadPublicStorePayload(store, isPreview)

  return store.store_type === 'restaurant'
    ? <RestaurantInterface {...payload} initialProductId={initialProductId} />
    : <StoreInterface {...payload} initialProductId={initialProductId} />
}
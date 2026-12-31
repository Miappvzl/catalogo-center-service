// app/[slug]/mayorista/page.tsx
import StoreInterface from '@/components/StoreInterface'
import StoreTracker from '@/components/StoreTracker'
import RestaurantInterface from '@/components/restaurant/RestaurantInterface'
import StoreLoadingSkeleton from '../StoreLoadingSkeleton'
import PrezisoFeedbackProvider from '@/components/ui/PrezisoFeedbackProvider'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Rocket } from 'lucide-react'
import { evaluateStoreSubscription } from '@/lib/config/billing'
import {
  getStoreData,
  getLiveStoreData,
  getStoreThemeShell,
  loadPublicStorePayload,
} from '@/lib/store/loadPublicStore'
import { normalizeWholesaleConfig } from '@/utils/wholesale'

export const revalidate = 60

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const store = await getStoreData(slug)

  if (!store) {
    return { title: 'Tienda no encontrada | Preziso', description: 'Esta tienda no existe.' }
  }

  const wholesale = normalizeWholesaleConfig(store.wholesale_config, store.store_type)
  const fallbackOg =
    store.hero_url ||
    store.logo_url ||
    'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1200&auto=format&fit=crop'

  const ruleText = wholesale.active
    ? wholesale.requirement_type === 'min_amount_usd'
      ? `Compra mínima $${wholesale.min_amount_usd} USD.`
      : `Mínimo ${wholesale.min_items} piezas surtidas.`
    : 'Precios al mayor publicados y actualizados.'

  const metaTitle = `${wholesale.headline} | ${store.name}`
  const metaDescription = `Explora el ${wholesale.headline.toLowerCase()} oficial de ${store.name}. ${ruleText} Arma tu pedido en línea al instante.`

  return {
    title: metaTitle,
    description: metaDescription,
    openGraph: {
      title: metaTitle,
      description: metaDescription,
      url: `https://${slug}.preziso.shop/mayorista`,
      siteName: store.name,
      images: [{ url: fallbackOg, width: 1200, height: 630, alt: metaTitle }],
      locale: 'es_VE',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: metaTitle,
      description: metaDescription,
      images: [fallbackOg],
    },
    icons: { icon: store.logo_url || '/favicon.ico' },
  }
}

export default async function WholesaleStorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { slug } = await params
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const isPreview = resolvedSearchParams?.mode === 'preview'
  const initialProductId =
    typeof resolvedSearchParams?.p === 'string' ? resolvedSearchParams.p : null

  const store = isPreview ? await getLiveStoreData(slug) : await getStoreData(slug)
  if (!store) return notFound()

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
      {!isPreview && <StoreTracker storeId={store.id} />}
      <PrezisoFeedbackProvider />

      <Suspense fallback={<StoreLoadingSkeleton />}>
        <DeferredWholesaleContent
          store={store}
          isPreview={isPreview}
          initialProductId={initialProductId}
        />
      </Suspense>
    </div>
  )
}

async function DeferredWholesaleContent({
  store,
  isPreview,
  initialProductId,
}: {
  store: any
  isPreview: boolean
  initialProductId?: string | null
}) {
  const payload = await loadPublicStorePayload(store, isPreview)

  if (store.store_type === 'restaurant') {
    return <RestaurantInterface {...payload} initialProductId={initialProductId} />
  }

  return (
    <StoreInterface
      {...payload}
      initialProductId={initialProductId}
      initialCatalogMode="wholesale"
    />
  )
}
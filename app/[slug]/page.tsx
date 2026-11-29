// app/[slug]/page.tsx
import { createPublicCachedClient } from '@/utils/supabaseServer'
import { createClient } from '@supabase/supabase-js'
import StoreInterface from '@/components/StoreInterface'
import StoreTracker from '@/components/StoreTracker'
import { notFound } from 'next/navigation'
import { Suspense, cache } from 'react'
import StoreLoadingSkeleton from './StoreLoadingSkeleton'
import RestaurantInterface from '@/components/restaurant/RestaurantInterface'
import { Metadata } from 'next'
import { Rocket } from 'lucide-react'
import PrezisoFeedbackProvider from '@/components/ui/PrezisoFeedbackProvider'
import { evaluateStoreSubscription } from '@/lib/config/billing'

export const revalidate = 60

// Helper para bypass de caché directo en previews
const createUncachedClient = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  )

const getStoreData = cache(async (slug: string) => {
  // 🛡️ ESCUDO ANTI-ARCHIVOS FANTASMA Y BOTS: Corta en 0ms si piden meta.json, favicon.ico, apple-touch-icon.png, etc.
  if (!slug || slug.includes('.')) return null

  const supabase = createPublicCachedClient([`store-${slug}`])
  const { data } = await supabase
    .from('stores')
    .select('*, payment_config, shipping_config, theme_config')
    .eq('slug', slug)
    .maybeSingle()
  return data
})

// Consulta Zero-Cache (Modo Live Preview)
async function getLiveStoreData(slug: string) {
  if (!slug || slug.includes('.')) return null

  const supabase = createUncachedClient()
  const { data } = await supabase
    .from('stores')
    .select('*, payment_config, shipping_config, theme_config')
    .eq('slug', slug)
    .maybeSingle()
  return data
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const store = await getStoreData(slug)

  if (!store) {
    return { title: 'Tienda no encontrada | Preziso', description: 'Esta tienda no existe.' }
  }

  const ogImage = store.hero_url || store.logo_url || 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?q=80&w=1200&auto=format&fit=crop'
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
      images: [{ url: ogImage, width: 1200, height: 630, alt: metaTitle }],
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

  // Tokens de diseño
  const theme = store.theme_config || {}
  const colors = theme.colors || {}
  const isRestaurant = store.store_type === 'restaurant'

  const dbBackground = colors.background || (isRestaurant ? '#fafafa' : '#ffffff')
  const bgHex = dbBackground.toLowerCase()
  const isDark = bgHex !== '#ffffff' && bgHex !== '#fafafa' && bgHex !== '#f8f9fa'

  const themeVariables = {
    '--store-background': dbBackground,
    '--store-surface': colors.surface || '#FFFFFF',
    '--store-border': colors.border || (isRestaurant ? 'transparent' : '#E4E4E7'),
    '--store-text-main': colors.text_main || '#000000',
    '--store-primary': colors.primary || '#000000',
  } as React.CSSProperties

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
        <DeferredStoreContent store={store} isPreview={isPreview} />
      </Suspense>
    </div>
  )
}
async function DeferredStoreContent({ store, isPreview }: { store: any, isPreview: boolean }) {
  const supabase = isPreview 
    ? createUncachedClient() 
    : createPublicCachedClient([`store-${store.slug}`, `store-${store.id}`])

  // 🚀 CONSULTA PARALELA O(1): 100% protegida por Data Cache para ahorro extremo de CPU en Vercel
  const [productsResponse, ratesResponse, promotionsResponse, collectionsResponse] = await Promise.all([
    supabase
      .from('products')
      .select(`
        *,
        product_variants(*),
        product_modifier_groups(
          display_order,
          modifier_groups(
            *,
            modifier_options(*)
          )
        )
      `)
      .eq('user_id', store.user_id)
      .eq('status', 'active')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false }),

    supabase.from('app_config').select('*').eq('id', 1).single(),
    supabase.from('promotions').select('*').eq('store_id', store.id).eq('is_active', true),
    supabase
      .from('collections')
      .select('*, collection_items(*)')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('display_order', { ascending: true })
  ])

  if (productsResponse.error) {
    console.error("🚨 ERROR DE PRODUCTOS SUPABASE:", productsResponse.error);
  }

  // 🚀 INYECCIÓN SÍNCRONA DIRECTA DESDE SUPABASE APP_CONFIG (0ms Latencia / Inmune a Vercel)
  const resolvedGoogleMapsKey = ratesResponse.data?.google_maps_api_key || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

  const storeWithMapsKey = {
    ...store,
    google_maps_api_key: resolvedGoogleMapsKey,
  };

  // 🛡️ ESCUDO ARITMÉTICO EN RAM (0ms CPU): Garantiza que jamás pase una tasa EUR truncada al cliente
  const rawUsd = Number(ratesResponse.data?.usd_rate || 0);
  const rawEur = Number(ratesResponse.data?.eur_rate || 0);
  const safeEur = rawEur > 0.9 && rawEur < 10 
    ? Number((rawEur * 1000).toFixed(4)) 
    : (rawUsd > 0 && rawEur < rawUsd * 0.85 ? Number((rawUsd * 1.1193).toFixed(4)) : rawEur);

// 🛡️ SANITIZACIÓN CONFIDENCIAL EN RAM (0ms CPU): Jamás serializar costos de proveedor al DOM público
  const sanitizedProducts = (productsResponse.data || []).map((prod: any) => {
    const { cost_usd, ...safeProduct } = prod;
    if (Array.isArray(safeProduct.product_variants)) {
      safeProduct.product_variants = safeProduct.product_variants.map((v: any) => {
        const { override_cost_usd, ...safeVariant } = v;
        return safeVariant;
      });
    }
    return safeProduct;
  });

  const props = {
    store: storeWithMapsKey,
    products: sanitizedProducts,
    rates: ratesResponse.data 
      ? { ...ratesResponse.data, usd_rate: rawUsd, eur_rate: safeEur } 
      : { usd_rate: 0, eur_rate: 0 },
    promotions: promotionsResponse.data || [],
    collections: collectionsResponse.data || []
  }

  return store.store_type === 'restaurant' 
    ? <RestaurantInterface {...props} /> 
    : <StoreInterface {...props} />
}
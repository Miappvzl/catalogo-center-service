'use server'
// 1. Asegúrate de tener esta importación al inicio de app/admin/actions.ts:
import { triggerCriticalStockAlert } from '@/utils/notificationTriggers';
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { revalidatePath, revalidateTag } from 'next/cache'
import { z } from 'zod'
import { TEMPLATES_REGISTRY } from '@/lib/templates-registry' // 🚀 IMPORTACIÓN CRÍTICA
import {
  normalizeCatalogVisibility,
  normalizeWholesaleConfig,
  toPositiveNumberOrNull,
  type CatalogVisibility,
} from '@/utils/wholesale'

export type ActionState = {
  success: boolean
  message: string
  timestamp?: number
}

// Validación simple: solo permitimos 'usd' o 'eur'
const CurrencySchema = z.object({
  currency: z.enum(['usd', 'eur']),
})

export async function updateStoreCurrency(prevState: ActionState, formData: FormData): Promise<ActionState> {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { }
        },
      },
    }
  )

  // 1. Auth Check
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'No autorizado' }

  // 2. Validación
  const currency = formData.get('currency')
  const validated = CurrencySchema.safeParse({ currency })

  if (!validated.success) {
    return { success: false, message: 'Moneda no válida' }
  }

  try {
    // 3. Actualizar la preferencia de la tienda y obtener slug/id para invalidar el caché del subdominio
    const { data: updatedStore, error } = await supabase
      .from('stores')
      .update({ currency_type: validated.data.currency })
      .eq('user_id', user.id)
      .select('id, slug')
      .single()

    if (error) throw error

    // 🚀 PURGADO PROFUNDO DE CACHÉ (Admin + Subdominio Público)
    await revalidateStoreCache(updatedStore?.slug, updatedStore?.id)

    return {
      success: true,
      message: `Moneda base cambiada a ${validated.data.currency.toUpperCase()}`,
      timestamp: Date.now()
    }

  } catch (error) {
    return { success: false, message: 'Error al actualizar preferencia' }
  }
}

// 2. Añade esta Server Action al final del archivo:
export async function checkAndTriggerStockAlert(data: {
  storeId: string;
  productId: number;
  productName: string;
  newStock: number;
  variantName?: string | null;
}) {
  await triggerCriticalStockAlert({
    storeId: data.storeId,
    productId: data.productId,
    productName: data.productName,
    newStock: data.newStock,
    variantName: data.variantName
  });
}

// 🚀 REVALIDADOR PROFUNDO CON CACHE-TAGS: Purgado de CDN en <100ms con compatibilidad Next.js 15
export async function revalidateStoreCache(slug?: string, storeId?: string) {
  revalidatePath('/', 'layout')
  revalidatePath('/[slug]', 'page')
  revalidatePath('/[slug]', 'layout')
  revalidatePath('/[slug]/mayorista', 'page')

  if (slug) {
    revalidatePath(`/${slug}`, 'page')
    revalidatePath(`/${slug}`, 'layout')
    revalidatePath(`/${slug}/mayorista`, 'page')
    try {
      (revalidateTag as any)(`store-${slug}`)
    } catch { }
  }

  if (storeId) {
    try {
      (revalidateTag as any)(`store-${storeId}`)
    } catch { }
  }
}
// 🚀 NUEVA ACCIÓN: Alternar visibilidad del IVA en el catálogo
export async function toggleCatalogTaxVisibility(storeId: string, showTax: boolean): Promise<ActionState> {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { }
        },
      },
    }
  )

  // 1. Auth Check (Gatekeeper)
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'No autorizado' }

  try {
    // 2. Mutación Zero-Trust: Actualizamos validando estrictamente el user_id
    const { error } = await supabase
      .from('stores')
      .update({ show_tax_in_catalog: showTax })
      .eq('id', storeId)
      .eq('user_id', user.id) // 🔒 CRÍTICO: Evita mutaciones cruzadas entre tenants

    if (error) throw error


    revalidatePath('/', 'layout')

    return {
      success: true,
      message: showTax ? 'Etiqueta de IVA activada' : 'Etiqueta de IVA oculta',
      timestamp: Date.now()
    }

  } catch (error) {
    return { success: false, message: 'Error al actualizar la configuración fiscal' }
  }
}

export async function switchStoreTypeAction(
  storeId: string,
  targetType: 'retail' | 'restaurant'
): Promise<ActionState> {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { }
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'No autorizado' }

  try {
    // 🚀 OBTENER TAMBIÉN EL SLUG PARA EL PURGADO DE RUTAS
    const { data: currentStore, error: fetchErr } = await supabase
      .from('stores')
      .select('id, theme_config, store_hours, store_type, slug')
      .eq('id', storeId)
      .eq('user_id', user.id)
      .single()

    if (fetchErr || !currentStore) {
      return { success: false, message: 'Tienda no encontrada o acceso denegado' }
    }

    if (currentStore.store_type === targetType) {
      return { success: true, message: 'El modelo de negocio ya está activo' }
    }

    const currentTheme = currentStore.theme_config || {}
    const currentLayout = currentTheme.layout || {}
    const currentColors = currentTheme.colors || {}

    let updatedStoreHours = currentStore.store_hours

    const targetTemplateId = targetType === 'restaurant' ? 'gourmet_flow' : 'classic'
    const targetTemplateDef = TEMPLATES_REGISTRY.find(t => t.id === targetTemplateId) || TEMPLATES_REGISTRY[0]
    const baseDefaultConfig = targetTemplateDef.default_config

    const updatedThemeConfig = {
      ...baseDefaultConfig,
      colors: currentColors && Object.keys(currentColors).length > 0 ? currentColors : baseDefaultConfig.colors,
      typography: currentTheme.typography || baseDefaultConfig.typography,
      shapes: baseDefaultConfig.shapes,
      layout: {
        ...baseDefaultConfig.layout,
        logo_url: currentLayout.logo_url || '',
        logo_type: currentLayout.logo_type || 'png_transparent',
        hero_desktop_url: currentLayout.hero_desktop_url || '',
        hero_mobile_url: currentLayout.hero_mobile_url || '',
        hero_subtitle: currentLayout.hero_subtitle || baseDefaultConfig.layout.hero_subtitle,
        greeting_text: currentLayout.greeting_text || baseDefaultConfig.layout.greeting_text,
        slogan_text: currentLayout.slogan_text || baseDefaultConfig.layout.slogan_text,
        hero_button_text: currentLayout.hero_button_text || baseDefaultConfig.layout.hero_button_text,
      }
    }

    if (targetType === 'restaurant') {
      if (!updatedStoreHours || !updatedStoreHours.schedule) {
        updatedStoreHours = {
          timezone: 'America/Caracas',
          is_temporarily_closed: false,
          schedule: {
            monday: { isOpen: true, open: '09:00', close: '22:00' },
            tuesday: { isOpen: true, open: '09:00', close: '22:00' },
            wednesday: { isOpen: true, open: '09:00', close: '22:00' },
            thursday: { isOpen: true, open: '09:00', close: '22:00' },
            friday: { isOpen: true, open: '09:00', close: '23:59' },
            saturday: { isOpen: true, open: '09:00', close: '23:59' },
            sunday: { isOpen: false, open: '00:00', close: '00:00' }
          }
        }
      }
    }

    const { error: updateErr } = await supabase
      .from('stores')
      .update({
        store_type: targetType,
        theme_config: updatedThemeConfig,
        store_hours: updatedStoreHours
      })
      .eq('id', storeId)
      .eq('user_id', user.id)

    if (updateErr) throw updateErr

    // 🚀 PURGADO COMPLETO DEL TENANT EN NEXT.JS
    await revalidateStoreCache(currentStore.slug)

    return {
      success: true,
      message: targetType === 'restaurant'
        ? 'Modo Restaurante activado con éxito'
        : 'Modo Comercio General activado con éxito',
      timestamp: Date.now()
    }

  } catch (error: any) {
    return { success: false, message: error.message || 'Error al cambiar modelo de negocio' }
  }
}

export async function saveWholesaleConfigAction(
  storeId: string,
  rawConfig: Record<string, any>
): Promise<ActionState> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { }
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'No autorizado' }

  try {
    const { data: store, error: storeErr } = await supabase
      .from('stores')
      .select('id, slug, store_type')
      .eq('id', storeId)
      .eq('user_id', user.id)
      .single()

    if (storeErr || !store) {
      return { success: false, message: 'Tienda no encontrada o sin permisos' }
    }

    if (store.store_type === 'restaurant') {
      return { success: false, message: 'El catálogo mayorista no está disponible en modo restaurante' }
    }

    const normalized = normalizeWholesaleConfig(rawConfig, store.store_type)

    const { error: updateErr } = await supabase
      .from('stores')
      .update({ wholesale_config: normalized })
      .eq('id', store.id)
      .eq('user_id', user.id)

    if (updateErr) throw updateErr

    await revalidateStoreCache(store.slug, store.id)

    return {
      success: true,
      message: 'Configuración mayorista guardada',
      timestamp: Date.now(),
    }
  } catch (error: any) {
    return { success: false, message: error.message || 'Error al guardar configuración mayorista' }
  }
}

export async function bulkUpdateWholesaleProductsAction(
  storeId: string,
  updates: Array<{
    id: number
    wholesale_price_usd: number | null
    catalog_visibility: CatalogVisibility
  }>
): Promise<ActionState> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch { }
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'No autorizado' }

  if (!Array.isArray(updates) || updates.length === 0) {
    return { success: true, message: 'Sin cambios pendientes' }
  }

  try {
    const { data: store, error: storeErr } = await supabase
      .from('stores')
      .select('id, slug, store_type')
      .eq('id', storeId)
      .eq('user_id', user.id)
      .single()

    if (storeErr || !store) {
      return { success: false, message: 'Acceso denegado a la tienda' }
    }

    // Lotes paralelos controlados (chunk de 20) para proteger conexiones de Supabase
    const CHUNK_SIZE = 20
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const chunk = updates.slice(i, i + CHUNK_SIZE)
      const results = await Promise.all(
        chunk.map((item) => {
          const visibility = normalizeCatalogVisibility(item.catalog_visibility)
          const cleanPrice =
            visibility === 'retail_only' ? null : toPositiveNumberOrNull(item.wholesale_price_usd)

          return supabase
            .from('products')
            .update({
              wholesale_price_usd: cleanPrice,
              catalog_visibility: visibility,
              ...(visibility === 'retail_only' ? { wholesale_active: false } : {}),
            })
            .eq('id', item.id)
            .eq('user_id', user.id)
        })
      )

      const firstError = results.find((r) => r.error)?.error
      if (firstError) throw firstError
    }

    await revalidateStoreCache(store.slug, store.id)

    return {
      success: true,
      message: `${updates.length} producto(s) actualizados`,
      timestamp: Date.now(),
    }
  } catch (error: any) {
    return { success: false, message: error.message || 'Error al actualizar precios mayoristas' }
  }
}
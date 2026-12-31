import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import {
  normalizeCatalogVisibility,
  toPositiveNumberOrNull,
  type CatalogVisibility,
} from '@/utils/wholesale'


export interface FoodSelectedModifier {
  optionId: string;
  name: string;
  priceAdjustment: number;
}

// 💎 CONTRATOS PARA COMBOS Y PAQUETES (FOODTECH)
export interface BundleConfig {
  collectionId: string;
  name: string;
  comboPriceUSD: number;
}

export interface BundleItemInput {
  product: any;
  variant?: any;
  quantity?: number;
  foodModifiers?: FoodSelectedModifier[];
  foodNotes?: string;
}

// --- TIPOS ---
export interface CartItem {
  id: string
  productId: string
  variantId: string | null
  name: string
  price: number
  basePrice: number
  penalty: number
  image: string
  quantity: number
  variantInfo: string | null
  category?: string
  maxStock?: number
  compareAtPrice?: number | null
  productWholesaleActive?: boolean
  productWholesaleMinQty?: number
  productWholesaleDiscountPct?: number
  productWholesalePriceUsd?: number | null
  catalogVisibility?: CatalogVisibility
  requiresShipping?: boolean
  isTaxExempt?: boolean
  sku?: string | null
  foodModifiers?: FoodSelectedModifier[] | null;
  foodNotes?: string | null;
  // 🚀 ATOMIC BUNDLE ENGINE (Vínculo de Combo)
  bundleInstanceId?: string | null;
  bundleId?: string | null;
  bundleName?: string | null;
  bundleItemRatio?: number; // 🚀 Ratio de unidades de este plato por cada 1 combo (ej: 5)
}

// 🚀 NUEVO TIPO: Contrato de Orden Histórica
export interface SavedOrder {
  id: string;
  number: number;
  date: string;
}

interface CartState {
  activeStoreId: string | null
  items: CartItem[]
  orderHistory: SavedOrder[]
  cartsByStore: Record<string, CartItem[]>
  orderHistoryByStore: Record<string, SavedOrder[]>
  setActiveStore: (storeId: string) => void
  addItem: (product: any, variant?: any, quantity?: number, foodModifiers?: FoodSelectedModifier[], foodNotes?: string) => void
  addItemsBatch: (entries: Array<{ product: any; variant?: any; quantity: number }>) => void
  addBundle: (bundle: BundleConfig, bundleItems: BundleItemInput[]) => void
  removeItem: (itemId: string) => void
  removeBundle: (bundleInstanceId: string) => void
  updateQuantity: (itemId: string, quantity: number) => void
  updateBundleQuantity: (bundleInstanceId: string, newBundleQty: number) => void
  clearCart: () => void
  addOrderToHistory: (order: Omit<SavedOrder, 'date'>) => void
  reconcilePrices: (freshProducts: any[]) => boolean
}

// Helper interno: sincroniza items activos en el diccionario aislado de la tienda actual
const syncItemsForActiveStore = (state: CartState, nextItems: CartItem[]) => ({
  items: nextItems,
  cartsByStore: state.activeStoreId
    ? { ...state.cartsByStore, [state.activeStoreId]: nextItems }
    : state.cartsByStore,
})

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      activeStoreId: null,
      items: [],
      orderHistory: [],
      cartsByStore: {},
      orderHistoryByStore: {},

      // 🛡️ CONMUTADOR MULTI-INQUILINO: Aísla 100% la bolsa y el historial por storeId
      setActiveStore: (storeId) => {
        if (!storeId) return
        set((state) => {
          if (state.activeStoreId === storeId) return state

          const nextCartsByStore = { ...state.cartsByStore }
          const nextHistoryByStore = { ...state.orderHistoryByStore }

          // Guardamos la bolsa de la tienda anterior antes de cambiar
          if (state.activeStoreId) {
            nextCartsByStore[state.activeStoreId] = state.items
            nextHistoryByStore[state.activeStoreId] = state.orderHistory
          }

          return {
            activeStoreId: storeId,
            items: nextCartsByStore[storeId] || [],
            orderHistory: nextHistoryByStore[storeId] || [],
            cartsByStore: nextCartsByStore,
            orderHistoryByStore: nextHistoryByStore,
          }
        })
      },

      // 🚀 MOTOR DE HISTORIAL AISLADO POR TIENDA (Máximo últimas 15 órdenes por tienda)
      addOrderToHistory: (order) => {
        set((state) => {
          if (state.orderHistory.some(o => o.id === order.id)) return state

          const newOrder: SavedOrder = { ...order, date: new Date().toISOString() }
          const newHistory = [newOrder, ...state.orderHistory].slice(0, 15)

          return {
            orderHistory: newHistory,
            orderHistoryByStore: state.activeStoreId
              ? { ...state.orderHistoryByStore, [state.activeStoreId]: newHistory }
              : state.orderHistoryByStore,
          }
        })
      },

      addItem: (product, variant = null, quantity = 1, foodModifiers = undefined, foodNotes = undefined) => {
        set((state) => {
          const variantId = variant ? variant.id : null
          const productId = product.id
          const currentMaxStock = variant ? Number(variant.stock) : Number(product.stock || 9999)

          const modifiersString = foodModifiers
            ? JSON.stringify(foodModifiers.map(m => `${m.optionId}-${m.name}`).sort())
            : 'base'
          const uniqueId = `${productId}-${variantId || 'base'}-${modifiersString}-${foodNotes || 'nonotes'}`

          const existingItemIndex = state.items.findIndex((i) => i.id === uniqueId)

          if (existingItemIndex > -1) {
            const newItems = [...state.items]
            const currentItem = newItems[existingItemIndex]
            const requestedQuantity = currentItem.quantity + quantity

            newItems[existingItemIndex] = {
              ...currentItem,
              quantity: Math.min(requestedQuantity, currentMaxStock),
            }

            return syncItemsForActiveStore(state, newItems)
          } else {
           const basePrice = toPositiveNumberOrNull(variant?.override_usd_price) ?? Number(product.usd_cash_price ?? 0)
            const extraCosts = foodModifiers ? foodModifiers.reduce((sum, mod) => sum + mod.priceAdjustment, 0) : 0
            const finalPrice = basePrice + extraCosts

            let displayVariantInfo: string | null = null
            if (variant) {
              const rawColor = (variant.color_name || '').trim()
              const rawSize = (variant.size || '').trim()
              const isGenericColor = !rawColor || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(rawColor.toLowerCase())
              const isGenericSize = !rawSize || ['única', 'unica', 'u'].includes(rawSize.toLowerCase())

              if (isGenericColor && !isGenericSize) displayVariantInfo = `Talla: ${rawSize}`
              else if (!isGenericColor && isGenericSize) displayVariantInfo = rawColor
              else if (isGenericColor && isGenericSize) displayVariantInfo = rawSize || rawColor || null
              else displayVariantInfo = `${rawColor} / ${rawSize}`
            }
            if (foodModifiers && foodModifiers.length > 0) {
              displayVariantInfo = foodModifiers.map(m => m.name).join(', ')
            }

            const newItem: CartItem = {
              id: uniqueId,
              productId: productId,
              variantId: variantId,
              name: product.name,
              price: finalPrice,
              basePrice: finalPrice,
              penalty: Number(variant?.override_usd_penalty ?? product.usd_penalty ?? 0),
              image: variant?.variant_image || product.image_url,
              quantity: Math.min(quantity, currentMaxStock),
              variantInfo: displayVariantInfo,
              category: product.category,
              maxStock: currentMaxStock,
              compareAtPrice: variant?.override_compare_at_usd !== undefined && variant?.override_compare_at_usd !== null
                ? Number(variant.override_compare_at_usd)
                : (product.compare_at_usd ? Number(product.compare_at_usd) : null),
              productWholesaleActive: product.wholesale_active || false,
              productWholesaleMinQty: Number(product.wholesale_min_qty || 6),
              productWholesaleDiscountPct: Number(product.wholesale_discount_pct || 0),
              productWholesalePriceUsd:
                toPositiveNumberOrNull(variant?.override_wholesale_price_usd) ??
                toPositiveNumberOrNull(product.wholesale_price_usd),
              catalogVisibility: normalizeCatalogVisibility(product.catalog_visibility),
              requiresShipping: product.requires_shipping ?? true,
              isTaxExempt: product.is_tax_exempt ?? false,
              sku: variant?.sku || product.sku || null,
              foodModifiers: foodModifiers,
              foodNotes: foodNotes,
            }

            return syncItemsForActiveStore(state, [...state.items, newItem])
          }
        })
      },

      // 🚀 INSERCIÓN ATÓMICA EN LOTE (Curvas de tallas/colores en 1 solo render)
      addItemsBatch: (entries) => {
        if (!Array.isArray(entries) || entries.length === 0) return

        set((state) => {
          const nextItems = [...state.items]

          for (const entry of entries) {
            const qty = Math.floor(Number(entry.quantity || 0))
            if (!entry.product || qty <= 0) continue

            const product = entry.product
            const variant = entry.variant || null
            const variantId = variant ? variant.id : null
            const productId = product.id
            const currentMaxStock = variant ? Number(variant.stock) : Number(product.stock || 9999)
            if (currentMaxStock <= 0) continue

            const uniqueId = `${productId}-${variantId || 'base'}-base-nonotes`
            const existingIdx = nextItems.findIndex((i) => i.id === uniqueId)

            if (existingIdx > -1) {
              const current = nextItems[existingIdx]
              nextItems[existingIdx] = {
                ...current,
                quantity: Math.min(current.quantity + qty, currentMaxStock),
              }
            } else {
            const finalPrice = toPositiveNumberOrNull(variant?.override_usd_price) ?? Number(product.usd_cash_price ?? 0)

              let displayVariantInfo: string | null = null
              if (variant) {
                const rawColor = (variant.color_name || '').trim()
                const rawSize = (variant.size || '').trim()
                const isGenericColor = !rawColor || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(rawColor.toLowerCase())
                const isGenericSize = !rawSize || ['única', 'unica', 'u'].includes(rawSize.toLowerCase())

                if (isGenericColor && !isGenericSize) displayVariantInfo = `Talla: ${rawSize}`
                else if (!isGenericColor && isGenericSize) displayVariantInfo = rawColor
                else if (isGenericColor && isGenericSize) displayVariantInfo = rawSize || rawColor || null
                else displayVariantInfo = `${rawColor} / ${rawSize}`
              }

              nextItems.push({
                id: uniqueId,
                productId,
                variantId,
                name: product.name,
                price: finalPrice,
                basePrice: finalPrice,
                penalty: Number(variant?.override_usd_penalty ?? product.usd_penalty ?? 0),
                image: variant?.variant_image || product.image_url,
                quantity: Math.min(qty, currentMaxStock),
                variantInfo: displayVariantInfo,
                category: product.category,
                maxStock: currentMaxStock,
                compareAtPrice:
                  variant?.override_compare_at_usd !== undefined && variant?.override_compare_at_usd !== null
                    ? Number(variant.override_compare_at_usd)
                    : product.compare_at_usd
                      ? Number(product.compare_at_usd)
                      : null,
                productWholesaleActive: product.wholesale_active || false,
                productWholesaleMinQty: Number(product.wholesale_min_qty || 6),
                productWholesaleDiscountPct: Number(product.wholesale_discount_pct || 0),
                productWholesalePriceUsd:
                  toPositiveNumberOrNull(variant?.override_wholesale_price_usd) ??
                  toPositiveNumberOrNull(product.wholesale_price_usd),
                catalogVisibility: normalizeCatalogVisibility(product.catalog_visibility),
                requiresShipping: product.requires_shipping ?? true,
                isTaxExempt: product.is_tax_exempt ?? false,
                sku: variant?.sku || product.sku || null,
              })
            }
          }

          return syncItemsForActiveStore(state, nextItems)
        })
      },

      addBundle: (bundle, bundleItems) => {
        if (!bundleItems || bundleItems.length === 0) return

        set((state) => {
          const itemCalculations = bundleItems.map((entry) => {
            const base = Number(entry.variant?.override_usd_price ?? entry.product.usd_cash_price ?? 0)
            const extra = entry.foodModifiers ? entry.foodModifiers.reduce((acc, m) => acc + m.priceAdjustment, 0) : 0
            const nominalUnit = base + extra
            const ratio = entry.quantity || 1
            return {
              ...entry,
              nominalUnit,
              nominalTotal: nominalUnit * ratio,
              ratio,
            }
          })

          const totalNominal = itemCalculations.reduce((sum, it) => sum + it.nominalTotal, 0)
          const bundlePrice = Number(bundle.comboPriceUSD)
          const hasDiscount = bundlePrice > 0 && totalNominal > 0
          const factor = hasDiscount ? bundlePrice / totalNominal : 1

          const bundleInstanceId = `bndl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`

          let distributedSum = 0
          const preprocessed = itemCalculations.map((entry) => {
            const rawUnit = hasDiscount ? Math.floor(entry.nominalUnit * factor * 100) / 100 : entry.nominalUnit
            distributedSum += rawUnit * entry.ratio
            return { ...entry, finalUnit: rawUnit }
          })

          let centsRemaining = hasDiscount ? Math.round((bundlePrice - distributedSum) * 100) : 0
          preprocessed.sort((a, b) => b.finalUnit - a.finalUnit)

          const finalItemsToAdd: CartItem[] = preprocessed.map((entry) => {
            let unitPrice = entry.finalUnit
            if (centsRemaining >= entry.ratio) {
              unitPrice = Number((unitPrice + 0.01).toFixed(2))
              centsRemaining -= entry.ratio
            }

            const variantId = entry.variant ? entry.variant.id : null
            const currentMaxStock = entry.variant ? Number(entry.variant.stock) : Number(entry.product.stock || 9999)
            const comboItemPenalty = 0

            let displayVariantInfo: string | null = null
            if (entry.variant) {
              const rawColor = (entry.variant.color_name || '').trim()
              const rawSize = (entry.variant.size || '').trim()
              const isGenericColor = !rawColor || ['talla', 'tallas', 'medida', 'medidas', 'único', 'unico', 'estándar', 'estandar'].includes(rawColor.toLowerCase())
              const isGenericSize = !rawSize || ['única', 'unica', 'u'].includes(rawSize.toLowerCase())

              if (isGenericColor && !isGenericSize) displayVariantInfo = `Talla: ${rawSize}`
              else if (!isGenericColor && isGenericSize) displayVariantInfo = rawColor
              else if (isGenericColor && isGenericSize) displayVariantInfo = rawSize || rawColor || null
              else displayVariantInfo = `${rawColor} / ${rawSize}`
            }
            if (entry.foodModifiers && entry.foodModifiers.length > 0) {
              const modsText = entry.foodModifiers.map(m => m.name).join(', ')
              displayVariantInfo = displayVariantInfo ? `${displayVariantInfo} • ${modsText}` : modsText
            }

            return {
              id: `${entry.product.id}-${variantId || 'base'}-${bundleInstanceId}-${Math.random().toString(36).substring(2, 5)}`,
              productId: String(entry.product.id),
              variantId: variantId,
              name: entry.product.name,
              price: unitPrice,
              basePrice: unitPrice,
              penalty: comboItemPenalty,
              image: entry.variant?.variant_image || entry.product.image_url,
              quantity: Math.min(entry.ratio, currentMaxStock),
              variantInfo: displayVariantInfo,
              category: entry.product.category,
              maxStock: currentMaxStock,
              compareAtPrice: entry.nominalUnit > unitPrice ? entry.nominalUnit : null,
              productWholesaleActive: false,
              productWholesaleMinQty: 6,
              productWholesaleDiscountPct: 0,
              requiresShipping: entry.product.requires_shipping ?? true,
              isTaxExempt: entry.product.is_tax_exempt ?? false,
              sku: entry.variant?.sku || entry.product.sku || null,
              foodModifiers: entry.foodModifiers || null,
              foodNotes: entry.foodNotes || null,
              bundleInstanceId: bundleInstanceId,
              bundleId: bundle.collectionId,
              bundleName: bundle.name,
              bundleItemRatio: entry.ratio,
            }
          })

          return syncItemsForActiveStore(state, [...state.items, ...finalItemsToAdd])
        })
      },

      removeItem: (itemId) => {
        set((state) => {
          const target = state.items.find((i) => i.id === itemId)
          const nextItems = target?.bundleInstanceId
            ? state.items.filter((i) => i.bundleInstanceId !== target.bundleInstanceId)
            : state.items.filter((i) => i.id !== itemId)
          return syncItemsForActiveStore(state, nextItems)
        })
      },

      removeBundle: (bundleInstanceId) => {
        set((state) => {
          const nextItems = state.items.filter((i) => i.bundleInstanceId !== bundleInstanceId)
          return syncItemsForActiveStore(state, nextItems)
        })
      },

      updateBundleQuantity: (bundleInstanceId, newBundleQty) => {
        set((state) => {
          const safeBundleQty = Math.max(1, newBundleQty)
          const nextItems = state.items.map((item) => {
            if (item.bundleInstanceId === bundleInstanceId) {
              const ratio = item.bundleItemRatio || 1
              const limit = item.maxStock ?? 9999
              const targetQuantity = Math.min(safeBundleQty * ratio, limit)
              return { ...item, quantity: targetQuantity }
            }
            return item
          })
          return syncItemsForActiveStore(state, nextItems)
        })
      },

      updateQuantity: (itemId, quantity) => {
        set((state) => {
          const target = state.items.find((item) => item.id === itemId)
          if (!target) return state

          if (target.bundleInstanceId) {
            const currentItemQty = target.quantity
            if (currentItemQty <= 0) return state
            const delta = quantity / currentItemQty

            const nextItems = state.items.map((item) => {
              if (item.bundleInstanceId === target.bundleInstanceId) {
                const limit = item.maxStock ?? 9999
                const newQty = Math.min(Math.max(1, Math.round(item.quantity * delta)), limit)
                return { ...item, quantity: newQty }
              }
              return item
            })
            return syncItemsForActiveStore(state, nextItems)
          }

          const limit = target.maxStock ?? 9999
          const newQuantity = Math.min(Math.max(1, quantity), limit)
          const nextItems = state.items.map((item) =>
            item.id === itemId ? { ...item, quantity: newQuantity } : item
          )
          return syncItemsForActiveStore(state, nextItems)
        })
      },

    reconcilePrices: (freshProducts: any[]) => {
        let hasChanges = false

        set((state) => {
          const newItems = state.items.map((item) => {
            if (item.bundleInstanceId) return item

            const fresh = freshProducts.find((p) => String(p.id) === String(item.productId))
            if (!fresh) return item

            let targetBasePrice = Number(fresh.usd_cash_price || 0)
            let targetPenalty = Number(fresh.usd_penalty || 0)
          const hasWholesalePayload =
              'wholesale_price_usd' in fresh ||
              'wholesale_active' in fresh ||
              'catalog_visibility' in fresh

            let targetWholesalePriceUsd = hasWholesalePayload
              ? toPositiveNumberOrNull(fresh.wholesale_price_usd)
              : (item.productWholesalePriceUsd ?? null)

            if (item.variantId && fresh.product_variants && fresh.product_variants.length > 0) {
              const v = fresh.product_variants.find((variant: any) => String(variant.id) === String(item.variantId))
              if (v) {
               if (v.override_usd_price !== null && v.override_usd_price !== undefined && Number(v.override_usd_price) > 0) {
                  targetBasePrice = Number(v.override_usd_price)
                }
                if (v.override_usd_penalty !== null && v.override_usd_penalty !== undefined) {
                  targetPenalty = Number(v.override_usd_penalty)
                }
                if ('override_wholesale_price_usd' in v) {
                  const variantWholesale = toPositiveNumberOrNull(v.override_wholesale_price_usd)
                  if (variantWholesale !== null) {
                    targetWholesalePriceUsd = variantWholesale
                  }
                }
              }
            }

            const extraCosts = item.foodModifiers ? item.foodModifiers.reduce((sum, mod) => sum + mod.priceAdjustment, 0) : 0
            const finalBasePrice = targetBasePrice + extraCosts

            const targetWholesaleActive = hasWholesalePayload
              ? Boolean(fresh.wholesale_active)
              : Boolean(item.productWholesaleActive)
            const targetWholesaleMinQty = hasWholesalePayload
              ? Number(fresh.wholesale_min_qty || 6)
              : Number(item.productWholesaleMinQty || 6)
            const targetWholesaleDiscountPct = hasWholesalePayload
              ? Number(fresh.wholesale_discount_pct || 0)
              : Number(item.productWholesaleDiscountPct || 0)
            const targetVisibility = hasWholesalePayload
              ? normalizeCatalogVisibility(fresh.catalog_visibility)
              : normalizeCatalogVisibility(item.catalogVisibility)
            const priceChanged =
              Math.abs(item.basePrice - finalBasePrice) > 0.009 ||
              Math.abs(item.penalty - targetPenalty) > 0.009

            const wholesaleChanged =
              Boolean(item.productWholesaleActive) !== targetWholesaleActive ||
              Number(item.productWholesaleMinQty || 6) !== targetWholesaleMinQty ||
              Number(item.productWholesaleDiscountPct || 0) !== targetWholesaleDiscountPct ||
              (item.productWholesalePriceUsd ?? null) !== targetWholesalePriceUsd ||
              normalizeCatalogVisibility(item.catalogVisibility) !== targetVisibility

            if (priceChanged || wholesaleChanged) {
              hasChanges = true
              return {
                ...item,
                basePrice: finalBasePrice,
                price: finalBasePrice,
                penalty: targetPenalty,
                productWholesaleActive: targetWholesaleActive,
                productWholesaleMinQty: targetWholesaleMinQty,
                productWholesaleDiscountPct: targetWholesaleDiscountPct,
                productWholesalePriceUsd: targetWholesalePriceUsd,
                catalogVisibility: targetVisibility,
              }
            }

            return item
          })

          return hasChanges ? syncItemsForActiveStore(state, newItems) : state
        })

        return hasChanges
      },

      clearCart: () => {
        set((state) => syncItemsForActiveStore(state, []))
      },
    }),
    {
      name: 'shopping-cart-storage',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // 🛡️ Purga defensiva en migración v1 -> v2: erradica cualquier producto legacy sin storeId
      migrate: (persistedState: any, version: number) => {
        if (version < 2) {
          return {
            activeStoreId: null,
            items: [],
            orderHistory: [],
            cartsByStore: {},
            orderHistoryByStore: {},
          }
        }
        return persistedState
      },
    }
  )
)
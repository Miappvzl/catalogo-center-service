// utils/wholesale.ts

export type CatalogVisibility = 'both' | 'retail_only' | 'wholesale_only';
export type CatalogMode = 'retail' | 'wholesale';
export type WholesaleRequirementType = 'min_items' | 'min_amount_usd';

export interface NormalizedWholesaleConfig {
  active: boolean;
  portal_enabled: boolean;
  requirement_type: WholesaleRequirementType;
  min_items: number;
  min_amount_usd: number;
  discount_percentage: number;
  show_retail_comparison: boolean;
  allow_coupons_with_wholesale: boolean;
  allow_retail_fallback_at_checkout: boolean;
  headline: string;
  conditions_note: string;
}

export interface ProductWholesaleResolution {
  visibility: CatalogVisibility;
  isEligible: boolean;
  usesIndividualRule: boolean;
  minQty: number | null;
  retailCashPrice: number;
  retailListPrice: number;
  wholesaleCashPrice: number;
  wholesaleListPrice: number;
  savingsCashUsd: number;
  savingsListUsd: number;
  effectiveDiscountPct: number;
  pricingSource:
    | 'variant_fixed'
    | 'product_fixed'
    | 'product_pct'
    | 'global_pct'
    | 'wholesale_only_net'
    | 'none';
}

export interface CartWholesaleSummary {
  isStoreWholesaleActive: boolean;
  requirementType: WholesaleRequirementType;
  target: number;
  current: number;
  missing: number;
  progressPct: number;
  isGlobalUnlocked: boolean;
  hasAnyWholesaleUnlocked: boolean;
  hasWholesaleOnlyItems: boolean;
  eligibleItemsCount: number;
  projectedSavingsCashUsd: number;
  projectedSavingsListUsd: number;
  appliedSavingsCashUsd: number;
  appliedSavingsListUsd: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const clampPct = (pct: number): number => {
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return pct > 100 ? 100 : pct;
};

export function toPositiveNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function normalizeCatalogVisibility(raw: unknown): CatalogVisibility {
  if (raw === 'retail_only' || raw === 'wholesale_only' || raw === 'both') {
    return raw;
  }
  return 'both';
}

/**
 * Normaliza `stores.wholesale_config` con retrocompatibilidad 100% para tiendas legacy
 * y bloqueo automático para tiendas tipo `restaurant`.
 */
export function normalizeWholesaleConfig(
  rawConfig: any,
  storeType?: string | null
): NormalizedWholesaleConfig {
  const isRestaurant = storeType === 'restaurant';
  const raw = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};

  const active = isRestaurant ? false : Boolean(raw.active);
  const portalEnabled = isRestaurant
    ? false
    : raw.portal_enabled !== undefined
      ? Boolean(raw.portal_enabled)
      : active;

  const requirementType: WholesaleRequirementType =
    raw.requirement_type === 'min_amount_usd' ? 'min_amount_usd' : 'min_items';

  const parsedMinItems = Number(raw.min_items);
  const minItems =
    Number.isFinite(parsedMinItems) && parsedMinItems >= 2 ? Math.floor(parsedMinItems) : 6;

  const parsedMinAmount = Number(raw.min_amount_usd);
  const minAmountUsd =
    Number.isFinite(parsedMinAmount) && parsedMinAmount > 0 ? round2(parsedMinAmount) : 100;

  const discountPercentage = clampPct(Number(raw.discount_percentage ?? 0));

  return {
    active,
    portal_enabled: portalEnabled,
    requirement_type: requirementType,
    min_items: minItems,
    min_amount_usd: minAmountUsd,
    discount_percentage: discountPercentage,
    show_retail_comparison:
      raw.show_retail_comparison !== undefined ? Boolean(raw.show_retail_comparison) : true,
    allow_coupons_with_wholesale: Boolean(raw.allow_coupons_with_wholesale ?? false),
    allow_retail_fallback_at_checkout:
      raw.allow_retail_fallback_at_checkout !== undefined
        ? Boolean(raw.allow_retail_fallback_at_checkout)
        : true,
    headline:
      typeof raw.headline === 'string' && raw.headline.trim().length > 0
        ? raw.headline.trim()
        : 'Catálogo Mayorista',
    conditions_note:
      typeof raw.conditions_note === 'string' ? raw.conditions_note.trim() : '',
  };
}

/**
 * Resuelve el precio mayorista de un producto/variante bajo la cascada determinista:
 * 1. variant.override_wholesale_price_usd
 * 2. product.wholesale_price_usd
 * 3. product.wholesale_active && product.wholesale_discount_pct
 * 4. catalog_visibility === 'wholesale_only' (precio neto sin doble descuento)
 * 5. store.wholesale_config.discount_percentage (si global active)
 */
export function resolveProductWholesalePricing(
  product: any,
  variant: any | null,
  config: NormalizedWholesaleConfig
): ProductWholesaleResolution {
  const visibility = normalizeCatalogVisibility(product?.catalog_visibility);
const retailCashPrice = Math.max(
    0,
    toPositiveNumberOrNull(variant?.override_usd_price) ?? Number(product?.usd_cash_price ?? 0)
  );
  const penalty = Math.max(
    0,
    Number(variant?.override_usd_penalty ?? product?.usd_penalty ?? 0)
  );
  const retailListPrice = round2(retailCashPrice + penalty);

  const usesIndividualRule = Boolean(product?.wholesale_active);
  const individualMinQty = Math.max(2, Number(product?.wholesale_min_qty || 6));

  if (visibility === 'retail_only') {
    return {
      visibility,
      isEligible: false,
      usesIndividualRule: false,
      minQty: null,
      retailCashPrice: round2(retailCashPrice),
      retailListPrice,
      wholesaleCashPrice: round2(retailCashPrice),
      wholesaleListPrice: retailListPrice,
      savingsCashUsd: 0,
      savingsListUsd: 0,
      effectiveDiscountPct: 0,
      pricingSource: 'none',
    };
  }

  const variantFixed = toPositiveNumberOrNull(variant?.override_wholesale_price_usd);
  const productFixed = toPositiveNumberOrNull(product?.wholesale_price_usd);
  const fixedCash = variantFixed ?? productFixed;

  let wholesaleCashPrice = retailCashPrice;
  let wholesaleListPrice = retailListPrice;
  let effectiveDiscountPct = 0;
  let pricingSource: ProductWholesaleResolution['pricingSource'] = 'none';
  let isEligible = false;

  if (fixedCash !== null) {
    isEligible = true;
    pricingSource = variantFixed !== null ? 'variant_fixed' : 'product_fixed';

    if (retailCashPrice > 0 && fixedCash < retailCashPrice) {
      wholesaleCashPrice = round2(fixedCash);
      effectiveDiscountPct = ((retailCashPrice - wholesaleCashPrice) / retailCashPrice) * 100;
      wholesaleListPrice = round2(retailListPrice * (1 - effectiveDiscountPct / 100));
    } else {
      wholesaleCashPrice = round2(fixedCash);
      wholesaleListPrice = round2(fixedCash + penalty);
      effectiveDiscountPct = 0;
    }
  } else if (usesIndividualRule && Number(product?.wholesale_discount_pct || 0) > 0) {
    isEligible = true;
    pricingSource = 'product_pct';
    effectiveDiscountPct = clampPct(Number(product.wholesale_discount_pct));
    wholesaleCashPrice = round2(retailCashPrice * (1 - effectiveDiscountPct / 100));
    wholesaleListPrice = round2(retailListPrice * (1 - effectiveDiscountPct / 100));
  } else if (visibility === 'wholesale_only') {
    isEligible = true;
    pricingSource = 'wholesale_only_net';
    wholesaleCashPrice = round2(retailCashPrice);
    wholesaleListPrice = retailListPrice;
    effectiveDiscountPct = 0;
  } else if (config.active && config.discount_percentage > 0) {
    isEligible = true;
    pricingSource = 'global_pct';
    effectiveDiscountPct = clampPct(config.discount_percentage);
    wholesaleCashPrice = round2(retailCashPrice * (1 - effectiveDiscountPct / 100));
    wholesaleListPrice = round2(retailListPrice * (1 - effectiveDiscountPct / 100));
  } else if (usesIndividualRule) {
    isEligible = true;
    pricingSource = 'product_pct';
  }

  const minQty = usesIndividualRule
    ? individualMinQty
    : config.active && config.requirement_type === 'min_items'
      ? config.min_items
      : null;

  return {
    visibility,
    isEligible,
    usesIndividualRule,
    minQty,
    retailCashPrice: round2(retailCashPrice),
    retailListPrice,
    wholesaleCashPrice,
    wholesaleListPrice,
    savingsCashUsd: round2(Math.max(0, retailCashPrice - wholesaleCashPrice)),
    savingsListUsd: round2(Math.max(0, retailListPrice - wholesaleListPrice)),
    effectiveDiscountPct: round2(effectiveDiscountPct),
    pricingSource,
  };
}

/**
 * Determina si un producto debe renderizarse en el modo de catálogo activo.
 */
export function isProductVisibleInCatalog(
  product: any,
  mode: CatalogMode,
  config: NormalizedWholesaleConfig
): boolean {
  const visibility = normalizeCatalogVisibility(product?.catalog_visibility);

  if (mode === 'retail') {
    return visibility !== 'wholesale_only';
  }

  // Modo 'wholesale': jamás mostrar productos exclusivos de detal
  if (visibility === 'retail_only') return false;
  if (visibility === 'wholesale_only') return true;

  // Para productos 'both', entran al catálogo mayorista si tienen precio/regla propia o regla global activa
  const hasFixedPrice =
    toPositiveNumberOrNull(product?.wholesale_price_usd) !== null ||
    (Array.isArray(product?.product_variants) &&
      product.product_variants.some(
        (v: any) => toPositiveNumberOrNull(v?.override_wholesale_price_usd) !== null
      ));

  const hasIndividualRule =
    Boolean(product?.wholesale_active) && Number(product?.wholesale_discount_pct || 0) > 0;

  return hasFixedPrice || hasIndividualRule || config.active;
}

/**
 * Determina si el Portal Mayorista debe mostrarse en el Storefront (UI defensiva).
 */
export function isWholesalePortalAvailable(store: any, products: any[]): boolean {
  if (!store || store.store_type === 'restaurant') return false;
  const config = normalizeWholesaleConfig(store.wholesale_config, store.store_type);
  if (!config.portal_enabled) return false;
  if (!Array.isArray(products) || products.length === 0) return false;

  return products.some((p) => isProductVisibleInCatalog(p, 'wholesale', config));
}
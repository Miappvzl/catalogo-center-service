// lib/fiscal/calculator.ts
// Motor Matemático Fiscal Determinístico para Preziso -> ABC Digital Printing v1.9.2
// Garantiza cuadre aritmético al céntimo en VES/USD, descuentos globales (II.2.1.6.1),
// IGTF (3%) en pagos en divisas para Contribuyentes Especiales y hora Caracas (UTC-4).

import { amountToSpanishWords } from './number-to-words'
import {
  ABC_PAYMENT_METHOD_CODES,
  type AbcDetalleItem,
  type AbcDocumentoElectronicoPayload,
  type AbcFormaPago,
  type AbcIdentificationType,
  type AbcImpuestoSubtotal,
  type AbcTaxCode,
  type FiscalBuyerInput,
  type FiscalCalculationSummary,
  type FiscalDocumentRow,
  type FiscalPrimaryCurrency,
  type StoreFiscalConfigRow,
} from './types'

const VALID_ID_TYPES = new Set<AbcIdentificationType>(['V', 'J', 'E', 'P', 'G', 'C'])

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0
  return Math.round((val + Number.EPSILON) * 100) / 100
}

export function fmt2(val: number): string {
  return round2(val).toFixed(2)
}

export function fmt4(val: number): string {
  const safe = Number.isFinite(val) ? val : 0
  return safe.toFixed(4)
}

/**
 * Obtiene fecha DD/MM/AAAA y hora hh:mm:ss am/pm estrictamente en America/Caracas.
 * Inmune al bug de medianoche UTC en Vercel (evita Error 115 "fecha futura").
 */
export function getCaracasDateTime(referenceDate: Date = new Date()): {
  fecha: string
  hora: string
} {
  const dateParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Caracas',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(referenceDate)

  const day = dateParts.find((p) => p.type === 'day')?.value || '01'
  const month = dateParts.find((p) => p.type === 'month')?.value || '01'
  const year = dateParts.find((p) => p.type === 'year')?.value || '2026'

  const timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Caracas',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(referenceDate)

  const hour = timeParts.find((p) => p.type === 'hour')?.value || '12'
  const minute = timeParts.find((p) => p.type === 'minute')?.value || '00'
  const second = timeParts.find((p) => p.type === 'second')?.value || '00'
  const dayPeriod = (timeParts.find((p) => p.type === 'dayPeriod')?.value || 'am')
    .toLowerCase()
    .replace(/[^ap]/g, '')
    .startsWith('p')
    ? 'pm'
    : 'am'

  return {
    fecha: `${day}/${month}/${year}`,
    hora: `${hour}:${minute}:${second} ${dayPeriod}`,
  }
}

/**
 * Normaliza cualquier CI/RIF venezolano ("V-12.345.678", "J-12345678-9", "12345678")
 * al formato separado del Catálogo 7 de ABC Digital.
 */
export function parseVenezuelanId(rawId?: string | null): {
  idType: AbcIdentificationType
  idNumber: string
} {
  const cleaned = String(rawId || '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '')

  const match = cleaned.match(/^([VJEPGC])[-.]?([0-9.-]+)$/)
  if (match) {
    const letter = match[1] as AbcIdentificationType
    const digits = match[2].replace(/\D/g, '').slice(0, 12)
    return {
      idType: VALID_ID_TYPES.has(letter) ? letter : 'V',
      idNumber: digits,
    }
  }

  const digitsOnly = cleaned.replace(/\D/g, '').slice(0, 12)
  return {
    idType: 'V',
    idNumber: digitsOnly,
  }
}

function sanitizeFiscalText(text: string | null | undefined, maxLen: number, fallback: string): string {
  const clean = String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (!clean) return fallback
  return clean.slice(0, maxLen)
}

function sanitizePhone(phone?: string | null): string | null {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 7) return null
  return digits.slice(0, 20)
}

/**
 * Mapea los nombres de métodos de pago de Preziso al Catálogo 10 de ABC Digital.
 * Nota: Si el comercio tiene override por entorno (ej. código efectivo confirmado por ABC),
 * se ajusta de forma centralizada aquí.
 */
export function mapPaymentMethodToAbc(
  rawMethod: string | null | undefined,
  rawCurrency: string | null | undefined
): {
  forma: string
  descripcion: string
  isForeignCurrency: boolean
} {
  const method = String(rawMethod || '').toLowerCase().trim()
  const curr = String(rawCurrency || '').toLowerCase().trim()

  const isForeign =
    curr === 'usd' ||
    curr === 'eur' ||
    method.includes('zelle') ||
    method.includes('binance') ||
    method.includes('paypal') ||
    method.includes('zinli') ||
    method.includes('wally') ||
    (method.includes('efectivo') && curr !== 'ves' && curr !== 'bs')

  if (method.includes('pago móvil') || method.includes('pago movil') || method.includes('pago flash') || method.includes('skylink')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.TRANSFERENCIA, descripcion: 'Pago Movil', isForeignCurrency: false }
  }
  if (method.includes('transferencia')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.TRANSFERENCIA, descripcion: 'Transf', isForeignCurrency: isForeign }
  }
  if (method.includes('débito') || method.includes('debito') || method.includes('punto')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.TARJETA_DEBITO, descripcion: 'T. Debito', isForeignCurrency: false }
  }
  if (method.includes('crédito') && !method.includes('tienda')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.TARJETA_CREDITO, descripcion: 'T. Credito', isForeignCurrency: isForeign }
  }
  if (method.includes('zelle')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.TRANSFERENCIA, descripcion: 'Zelle', isForeignCurrency: true }
  }
  if (method.includes('binance') || method.includes('usdt')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.OTROS, descripcion: 'Binance', isForeignCurrency: true }
  }
  if (method.includes('paypal')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.OTROS, descripcion: 'PayPal', isForeignCurrency: true }
  }
  if (method.includes('zinli') || method.includes('wally')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.OTROS, descripcion: 'Wallet', isForeignCurrency: true }
  }
  if (method.includes('efectivo') || method.includes('cash')) {
    return {
      forma: isForeign
        ? ABC_PAYMENT_METHOD_CODES.EFECTIVO_DIVISA
        : ABC_PAYMENT_METHOD_CODES.EFECTIVO_BS,
      descripcion: isForeign ? 'Efec USD' : 'Efectivo',
      isForeignCurrency: isForeign,
    }
  }
  if (method.includes('crédito de tienda') || method.includes('credito de tienda')) {
    return { forma: ABC_PAYMENT_METHOD_CODES.OTROS, descripcion: 'Credito', isForeignCurrency: false }
  }

  return {
    forma: ABC_PAYMENT_METHOD_CODES.OTROS,
    descripcion: sanitizeFiscalText(rawMethod, 10, 'Otros'),
    isForeignCurrency: isForeign,
  }
}

export interface PrezisoOrderItemForFiscal {
  id: string
  product_id?: number | null
  product_name: string
  variant_info?: string | null
  quantity: number
  price_at_purchase: number
  sku?: string | null
  is_tax_exempt?: boolean | null
  tax_rate?: number | null
  unit_list_price_usd?: number | null
  final_unit_price_usd?: number | null
  discount_usd?: number | null
  products?: {
    is_tax_exempt?: boolean | null
    sku?: string | null
  } | null
}

export interface PrezisoOrderForFiscal {
  id: string
  order_number: number
  customer_name: string
  customer_dni?: string | null
  customer_phone?: string | null
  customer_address?: string | null
  customer_email?: string | null
  total_usd: number
  total_bs?: number | null
  exchange_rate?: number | null
  currency_type?: string | null
  payment_method?: string | null
  split_payments?: Array<{
    method?: string
    amount_usd?: number
    amount_bs?: number
    currency?: string
  }> | null
  shipping_cost?: number | null
  discount_amount?: number | null
  subtotal_usd?: number | null
  tax_amount_usd?: number | null
  tax_percentage?: number | null
  is_tax_applied?: boolean | null
  promo_discount_usd?: number | null
  wholesale_discount_usd?: number | null
  affiliate_discount_usd?: number | null
  coupon_discount_usd?: number | null
  fx_savings_usd?: number | null
  tip_amount_usd?: number | null
  delivery_info?: string | null
  order_items: PrezisoOrderItemForFiscal[]
}

export interface BuildInvoiceParams {
  order: PrezisoOrderForFiscal
  store: {
    id: string
    name: string
    fiscal_profile?: string | null
    default_tax_percentage?: number | null
    fiscal_address?: string | null
  }
  config: StoreFiscalConfigRow
  exchangeRate: number
  transaccionId: string
  numeroDocumento?: string | null
  buyerOverride?: Partial<FiscalBuyerInput>
  referenceDate?: Date
}

function resolveTaxCode(isExempt: boolean, taxRate: number): { code: AbcTaxCode; rate: number } {
  if (isExempt || taxRate <= 0) {
    return { code: 'E', rate: 0 }
  }
  if (Math.abs(taxRate - 8) < 0.01) {
    return { code: 'R', rate: 8 }
  }
  if (Math.abs(taxRate - 31) < 0.01) {
    return { code: 'A', rate: 31 }
  }
  return { code: 'G', rate: 16 }
}

function buildDualCurrencyTotales(params: {
  primaryCurrency: FiscalPrimaryCurrency
  exchangeRate: number
  items: AbcDetalleItem[]
  globalDiscountPrimary: number
  globalDiscountLabel: string
  paymentBlocks: Array<{
    method: string
    amountPrimary: number
    isForeignCurrency: boolean
    forma: string
    descripcion: string
  }>
  igtfEnabled: boolean
  fechaEmision: string
}) {
  const {
    primaryCurrency,
    exchangeRate,
    items,
    globalDiscountPrimary,
    globalDiscountLabel,
    paymentBlocks,
    igtfEnabled,
    fechaEmision,
  } = params

  const otherCurrency: 'VES' | 'USD' = primaryCurrency === 'VES' ? 'USD' : 'VES'
  const convertToOther = (amountPrimary: number) =>
    primaryCurrency === 'VES'
      ? round2(amountPrimary / exchangeRate)
      : round2(amountPrimary * exchangeRate)

  const subtotalAntesDescuentos = round2(
    items.reduce((acc, item) => acc + Number(item.precio_item), 0)
  )

  // ABC Digital exige total_descuento < subtotal_antes_descuentos
  const totalDescuento =
    globalDiscountPrimary > 0 && globalDiscountPrimary < subtotalAntesDescuentos
      ? round2(globalDiscountPrimary)
      : 0

  const factor =
    subtotalAntesDescuentos > 0 && totalDescuento > 0
      ? 1 - totalDescuento / subtotalAntesDescuentos
      : 1

  // Agrupación por alícuota aplicando exactamente la fórmula II.2.1.6.1
  const taxGroups = new Map<string, { code: AbcTaxCode; rate: number; rawBase: number }>()
  for (const item of items) {
    const code = item.codigo_impuesto
    const rate = Number(item.tasa_iva)
    const key = `${code}:${rate.toFixed(2)}`
    const existing = taxGroups.get(key)
    if (existing) {
      existing.rawBase = round2(existing.rawBase + Number(item.precio_item))
    } else {
      taxGroups.set(key, { code, rate, rawBase: Number(item.precio_item) })
    }
  }

  const impuestosSubtotal: AbcImpuestoSubtotal[] = []
  let montoGravadoTotal = 0
  let montoExentoTotal = 0
  let totalIva = 0

  for (const group of taxGroups.values()) {
    const base = round2(group.rawBase * factor)
    const valorImp = group.rate > 0 ? round2((base * group.rate) / 100) : 0

    impuestosSubtotal.push({
      codigo_total_imp: group.code,
      alicuota_imp: fmt2(group.rate),
      base_imponible_imp: fmt2(base),
      valor_total_imp: fmt2(valorImp),
    })

    if (group.code === 'E' || group.code === 'P' || group.code === 'X') {
      montoExentoTotal = round2(montoExentoTotal + base)
    } else {
      montoGravadoTotal = round2(montoGravadoTotal + base)
    }
    totalIva = round2(totalIva + valorImp)
  }

  const subtotal = round2(montoGravadoTotal + montoExentoTotal)
  const montoTotalConIva = round2(subtotal + totalIva)

  // Reconciliar formas_pago para que sumen exactamente montoTotalConIva en moneda del documento
  const normalizedPayments =
    paymentBlocks.length > 0
      ? paymentBlocks.map((p) => ({ ...p }))
      : [
          {
            method: 'Otros',
            amountPrimary: montoTotalConIva,
            isForeignCurrency: false,
            forma: ABC_PAYMENT_METHOD_CODES.OTROS,
            descripcion: 'Contado',
          },
        ]

  const sumRawPayments = round2(
    normalizedPayments.reduce((acc, p) => acc + p.amountPrimary, 0)
  )

  if (sumRawPayments <= 0) {
    normalizedPayments[0].amountPrimary = montoTotalConIva
  } else if (Math.abs(sumRawPayments - montoTotalConIva) > 0.001) {
    // Re-escalar proporcionalmente y ajustar cualquier céntimo residual en el bloque mayor
    let runningSum = 0
    let largestIdx = 0
    for (let i = 0; i < normalizedPayments.length; i++) {
      if (normalizedPayments[i].amountPrimary > normalizedPayments[largestIdx].amountPrimary) {
        largestIdx = i
      }
      normalizedPayments[i].amountPrimary = round2(
        (normalizedPayments[i].amountPrimary / sumRawPayments) * montoTotalConIva
      )
      runningSum = round2(runningSum + normalizedPayments[i].amountPrimary)
    }
    const diff = round2(montoTotalConIva - runningSum)
    if (Math.abs(diff) > 0) {
      normalizedPayments[largestIdx].amountPrimary = round2(
        Math.max(0.01, normalizedPayments[largestIdx].amountPrimary + diff)
      )
    }
  }

  // Cálculo de IGTF (3%) exclusivamente si el comercio es Contribuyente Especial (igtfEnabled)
  let totalIgtfVes = 0
  let totalIgtfUsd = 0

  const formasPago: AbcFormaPago[] = normalizedPayments.map((p) => {
    const applyIgtfOnBlock = igtfEnabled && p.isForeignCurrency
    // Si NO es contribuyente especial, reportamos moneda local (VES) cuando el doc es VES
    // para que la imprenta no sume un 3% de IGTF que el comercio ordinario no puede percibir.
    const paymentCurrency: 'VES' | 'USD' = applyIgtfOnBlock
      ? 'USD'
      : primaryCurrency === 'USD'
        ? 'VES'
        : 'VES'

    let blockIgtfInDocCurrency = 0
    if (applyIgtfOnBlock) {
      blockIgtfInDocCurrency = round2(p.amountPrimary * 0.03)
      if (primaryCurrency === 'VES') {
        totalIgtfVes = round2(totalIgtfVes + blockIgtfInDocCurrency)
        totalIgtfUsd = round2(totalIgtfUsd + blockIgtfInDocCurrency / exchangeRate)
      } else {
        totalIgtfUsd = round2(totalIgtfUsd + blockIgtfInDocCurrency)
        totalIgtfVes = round2(totalIgtfVes + blockIgtfInDocCurrency * exchangeRate)
      }
    }

    const needsExchangeRate = primaryCurrency !== 'VES' || paymentCurrency !== 'VES'

    return {
      descripcion: sanitizeFiscalText(p.descripcion, 10, 'Pago'),
      fecha: fechaEmision,
      forma: p.forma,
      monto: fmt2(p.amountPrimary),
      moneda: paymentCurrency,
      tipo_cambio: needsExchangeRate ? fmt4(exchangeRate) : '',
      igtf: fmt2(blockIgtfInDocCurrency),
    }
  })

  const igtfInPrimary = primaryCurrency === 'VES' ? totalIgtfVes : totalIgtfUsd
  const totalAPagar = round2(montoTotalConIva + igtfInPrimary)

  // Construcción exacta de totales_otra_moneda (II.2.1.8)
  const otherImpuestosSubtotal: AbcImpuestoSubtotal[] = impuestosSubtotal.map((imp) => ({
    codigo_total_imp: imp.codigo_total_imp,
    alicuota_imp: imp.alicuota_imp,
    base_imponible_imp: fmt2(convertToOther(Number(imp.base_imponible_imp))),
    valor_total_imp: fmt2(convertToOther(Number(imp.valor_total_imp))),
  }))

  const otherMontoGravado = convertToOther(montoGravadoTotal)
  const otherMontoExento = convertToOther(montoExentoTotal)
  const otherSubtotalAntesDesc = convertToOther(subtotalAntesDescuentos)
  const otherTotalDesc = convertToOther(totalDescuento)
  const otherSubtotal = round2(otherMontoGravado + otherMontoExento)
  const otherTotalIva = convertToOther(totalIva)
  const otherTotalConIva = round2(otherSubtotal + otherTotalIva)
  const otherIgtf = otherCurrency === 'VES' ? totalIgtfVes : totalIgtfUsd
  const otherTotalAPagar = round2(otherTotalConIva + otherIgtf)

  const listaDesc =
    totalDescuento > 0
      ? [{ desc_descuento: sanitizeFiscalText(globalDiscountLabel, 255, 'DESCUENTO COMERCIAL'), monto_descuento: fmt2(totalDescuento) }]
      : null

  const otherListaDesc =
    otherTotalDesc > 0
      ? [{ desc_descuento: sanitizeFiscalText(globalDiscountLabel, 255, 'DESCUENTO COMERCIAL'), monto_descuento: fmt2(otherTotalDesc) }]
      : null

  return {
    totales: {
      nro_items: String(items.length).padStart(4, '0'),
      monto_gravado_total: fmt2(montoGravadoTotal),
      monto_exento_total: fmt2(montoExentoTotal),
      monto_percibido_total: '0.00',
      subtotal_antes_descuentos: fmt2(subtotalAntesDescuentos),
      total_descuento: fmt2(totalDescuento),
      total_recargos: '0.00',
      subtotal: fmt2(subtotal),
      total_iva: fmt2(totalIva),
      monto_total_con_iva: fmt2(montoTotalConIva),
      total_a_pagar: fmt2(totalAPagar),
      monto_en_letras: amountToSpanishWords(totalAPagar, primaryCurrency),
      igtf: fmt2(totalIgtfUsd),
      igtf_ves: fmt2(totalIgtfVes),
      lista_desc_bonificacion: listaDesc,
      impuestos_subtotal: impuestosSubtotal,
      formas_pago: formasPago,
    },
    totalesOtraMoneda: {
      moneda: otherCurrency,
      tipo_cambio: fmt4(exchangeRate),
      monto_gravado_total: fmt2(otherMontoGravado),
      monto_exento_total: fmt2(otherMontoExento),
      monto_percibido_total: '0.00',
      subtotal_antes_descuentos: fmt2(otherSubtotalAntesDesc),
      total_descuento: fmt2(otherTotalDesc),
      total_recargos: '0.00',
      subtotal: fmt2(otherSubtotal),
      total_iva: fmt2(otherTotalIva),
      monto_total_con_iva: fmt2(otherTotalConIva),
      total_a_pagar: fmt2(otherTotalAPagar),
      monto_en_letras: amountToSpanishWords(otherTotalAPagar, otherCurrency),
      lista_desc_bonificacion: otherListaDesc,
      impuestos_subtotal: otherImpuestosSubtotal,
    },
    summaryNumbers: {
      subtotalVes: primaryCurrency === 'VES' ? subtotal : otherSubtotal,
      exemptVes: primaryCurrency === 'VES' ? montoExentoTotal : otherMontoExento,
      taxableVes: primaryCurrency === 'VES' ? montoGravadoTotal : otherMontoGravado,
      discountVes: primaryCurrency === 'VES' ? totalDescuento : otherTotalDesc,
      ivaVes: primaryCurrency === 'VES' ? totalIva : otherTotalIva,
      igtfVes: totalIgtfVes,
      totalVes: primaryCurrency === 'VES' ? totalAPagar : otherTotalAPagar,
      subtotalUsd: primaryCurrency === 'USD' ? subtotal : otherSubtotal,
      ivaUsd: primaryCurrency === 'USD' ? totalIva : otherTotalIva,
      igtfUsd: totalIgtfUsd,
      totalUsd: primaryCurrency === 'USD' ? totalAPagar : otherTotalAPagar,
    },
  }
}

/**
 * Construye el JSON completo de Factura (tipo_documento: "01") a partir de una orden de Preziso.
 */
export function buildInvoicePayloadFromOrder(params: BuildInvoiceParams): FiscalCalculationSummary {
  const { order, store, config, exchangeRate, transaccionId, numeroDocumento, buyerOverride, referenceDate } = params
  const { fecha, hora } = getCaracasDateTime(referenceDate)
  const primaryCurrency: FiscalPrimaryCurrency = config.default_currency === 'USD' ? 'USD' : 'VES'
  const otherCurrency: 'VES' | 'USD' = primaryCurrency === 'VES' ? 'USD' : 'VES'
  const toPrimary = (usd: number) => (primaryCurrency === 'VES' ? usd * exchangeRate : usd)

  const storeAppliesTax =
    Boolean(order.is_tax_applied) ||
    store.fiscal_profile === 'ordinary' ||
    store.fiscal_profile === 'special'
  const storeDefaultTaxRate = storeAppliesTax
    ? Number(order.tax_percentage ?? store.default_tax_percentage ?? 16)
    : 0

  // 1. Resolver base pre-impuestos real de la orden (retrocompatible con órdenes sin snapshot)
  const shippingCostUsd = round2(Number(order.shipping_cost || 0))
  const tipAmountUsd = round2(Number(order.tip_amount_usd || 0))
  const rawItems = Array.isArray(order.order_items) ? order.order_items : []

  const hasNewSnapshot = rawItems.some(
    (it) => it.final_unit_price_usd !== null && it.final_unit_price_usd !== undefined
  )

  // Total pre-IVA que corresponde a productos (excluyendo envío y propina)
  const orderPreTaxTotalUsd =
    Number(order.subtotal_usd || 0) > 0
      ? round2(Number(order.subtotal_usd) - shippingCostUsd)
      : round2(
          Math.max(
            0,
            Number(order.total_usd || 0) -
              Number(order.tax_amount_usd || 0) -
              shippingCostUsd -
              tipAmountUsd
          )
        )

  const rawItemsSumUsd = round2(
    rawItems.reduce((acc, it) => {
      const unitUsd = Number(it.final_unit_price_usd ?? it.price_at_purchase ?? 0)
      return acc + unitUsd * Number(it.quantity || 1)
    }, 0)
  )

  // Si es una orden histórica con penalty en Bs no reflejado en price_at_purchase, escalamos proporcionalmente
  const historicalScale =
    !hasNewSnapshot && rawItemsSumUsd > 0 && orderPreTaxTotalUsd > rawItemsSumUsd + 0.02
      ? orderPreTaxTotalUsd / rawItemsSumUsd
      : 1

  const detallesItems: AbcDetalleItem[] = []
  let lineIndex = 1

  for (const item of rawItems) {
    const qty = Math.max(1, Number(item.quantity || 1))
    const baseUnitUsd = Number(item.final_unit_price_usd ?? item.price_at_purchase ?? 0) * historicalScale
    const unitPricePrimary = round2(toPrimary(baseUnitUsd))
    const lineSubtotalPrimary = round2(unitPricePrimary * qty)

    const isItemExempt =
      !storeAppliesTax ||
      Boolean(item.is_tax_exempt) ||
      Boolean(item.products?.is_tax_exempt)
    const effectiveRate = isItemExempt
      ? 0
      : Number(item.tax_rate ?? storeDefaultTaxRate ?? 16)
    const { code: taxCode, rate: taxRate } = resolveTaxCode(isItemExempt, effectiveRate)

    const valorIva = taxRate > 0 ? round2((lineSubtotalPrimary * taxRate) / 100) : 0
    const valorTotalItem = round2(lineSubtotalPrimary + valorIva)

    const cleanVariant =
      item.variant_info && item.variant_info.trim().toUpperCase() !== 'N/A'
        ? ` (${item.variant_info.trim()})`
        : ''
    const description = sanitizeFiscalText(
      `${item.product_name}${cleanVariant}`,
      255,
      `ARTICULO ${lineIndex}`
    )
    const skuCode = sanitizeFiscalText(
      item.sku || item.products?.sku || (item.product_id ? `PRD-${item.product_id}` : `ITEM-${lineIndex}`),
      30,
      `ITEM-${lineIndex}`
    )

    detallesItems.push({
      numero_linea: String(lineIndex).padStart(4, '0'),
      codigo: skuCode,
      codigo_plu: item.product_id ? String(item.product_id).slice(0, 20) : String(lineIndex),
      bien_o_servicio: '1',
      descripcion: description.length < 2 ? `${description}.` : description,
      cantidad: fmt2(qty),
      unidad_medida: 'UND',
      precio_unitario: fmt2(unitPricePrimary),
      descuento_monto: '0.00',
      precio_antes_descuento: fmt2(lineSubtotalPrimary),
      precio_item: fmt2(lineSubtotalPrimary),
      codigo_impuesto: taxCode,
      tasa_iva: fmt2(taxRate),
      valor_iva: fmt2(valorIva),
      valor_total_item: fmt2(valorTotalItem),
    })

    lineIndex++
  }

  // Línea de Servicio de Envío / Delivery si existe costo cobrado
  if (shippingCostUsd > 0) {
    const shipPrimary = round2(toPrimary(shippingCostUsd))
    detallesItems.push({
      numero_linea: String(lineIndex).padStart(4, '0'),
      codigo: 'ENVIO',
      codigo_plu: 'ENVIO',
      bien_o_servicio: '2',
      descripcion: 'SERVICIO DE DELIVERY / ENVIO',
      cantidad: '1.00',
      unidad_medida: 'UND',
      precio_unitario: fmt2(shipPrimary),
      descuento_monto: '0.00',
      precio_antes_descuento: fmt2(shipPrimary),
      precio_item: fmt2(shipPrimary),
      codigo_impuesto: 'E',
      tasa_iva: '0.00',
      valor_iva: '0.00',
      valor_total_item: fmt2(shipPrimary),
    })
    lineIndex++
  }

// 2. Descuento Global (Cupones / Afiliados / Beneficio en Divisas)
  // Fórmula inversa exacta (Sección II.2.1.6.1) para que el Total Fiscal con IVA
  // cuadre al céntimo con orders.total_usd (evitando doble descuento de IVA en fx_savings_usd).
  const itemsPrimarySum = round2(
    detallesItems.reduce((acc, it) => acc + Number(it.precio_item), 0)
  )
  const itemsGrossWithIvaPrimary = round2(
    detallesItems.reduce((acc, it) => acc + Number(it.valor_total_item), 0)
  )
  // Restamos propina e IGTF ya cobrado en Checkout/POS para no cobrar 3% dos veces
  const orderIgtfAlreadyIncludedUsd = round2(Number((order as any).igtf_amount_usd || 0))
  const orderNetBilledUsd = round2(
    Math.max(0, Number(order.total_usd || 0) - tipAmountUsd - orderIgtfAlreadyIncludedUsd)
  )
  const targetTotalWithIvaPrimary = round2(toPrimary(orderNetBilledUsd))

  let globalDiscountPrimary = 0
  const roundingNoiseTolerance = Math.max(0.02, round2(toPrimary(0.02)))
  if (
    itemsGrossWithIvaPrimary > 0 &&
    targetTotalWithIvaPrimary > 0 &&
    itemsGrossWithIvaPrimary > targetTotalWithIvaPrimary + roundingNoiseTolerance
  ) {
    const exactFactor = targetTotalWithIvaPrimary / itemsGrossWithIvaPrimary
    globalDiscountPrimary = round2(itemsPrimarySum * (1 - exactFactor))
  }
  // 3. Formas de pago desde split_payments o payment_method único
  const paymentBlocks: Array<{
    method: string
    amountPrimary: number
    isForeignCurrency: boolean
    forma: string
    descripcion: string
  }> = []

  if (Array.isArray(order.split_payments) && order.split_payments.length > 0) {
    for (const sp of order.split_payments) {
      const mapped = mapPaymentMethodToAbc(sp.method, sp.currency)
      const amtUsd = Number(sp.amount_usd || 0)
      const amtBs = Number(sp.amount_bs || 0)
      const amountPrimary =
        primaryCurrency === 'VES'
          ? round2(amtBs > 0 ? amtBs : amtUsd * exchangeRate)
          : round2(amtUsd > 0 ? amtUsd : amtBs / exchangeRate)

      if (amountPrimary > 0) {
        paymentBlocks.push({
          method: sp.method || 'Otros',
          amountPrimary,
          isForeignCurrency: mapped.isForeignCurrency,
          forma: mapped.forma,
          descripcion: mapped.descripcion,
        })
      }
    }
  } else {
    const mapped = mapPaymentMethodToAbc(order.payment_method, order.currency_type)
    const fallbackTotalPrimary =
      primaryCurrency === 'VES'
        ? round2(Number(order.total_bs || Number(order.total_usd || 0) * exchangeRate))
        : round2(Number(order.total_usd || 0))
    paymentBlocks.push({
      method: order.payment_method || 'Contado',
      amountPrimary: fallbackTotalPrimary,
      isForeignCurrency: mapped.isForeignCurrency,
      forma: mapped.forma,
      descripcion: mapped.descripcion,
    })
  }

  const igtfEnabled =
    Boolean(config.igtf_enabled) && store.fiscal_profile === 'special'

  const { totales, totalesOtraMoneda, summaryNumbers } = buildDualCurrencyTotales({
    primaryCurrency,
    exchangeRate,
    items: detallesItems,
    globalDiscountPrimary,
    globalDiscountLabel: 'DESCUENTO COMERCIAL',
    paymentBlocks,
    igtfEnabled,
    fechaEmision: fecha,
  })

  // 4. Datos del Comprador (con override opcional del Drawer de Pre-Emisión)
  const parsedId = parseVenezuelanId(order.customer_dni)
  const buyerIdType = buyerOverride?.idType || parsedId.idType
  const buyerIdNumber = (buyerOverride?.idNumber ?? parsedId.idNumber).replace(/\D/g, '').slice(0, 12)
  const buyerName = sanitizeFiscalText(
    buyerOverride?.name ?? order.customer_name,
    255,
    'CONSUMIDOR FINAL'
  )
  const buyerAddress = sanitizeFiscalText(
    buyerOverride?.address ?? order.customer_address ?? store.fiscal_address,
    255,
    'VENEZUELA'
  )
  const buyerPhone = sanitizePhone(buyerOverride?.phone ?? order.customer_phone)
  const buyerEmail = (buyerOverride?.email ?? order.customer_email ?? '').trim().toLowerCase()
  const shouldNotify =
    (buyerOverride?.notifyByEmail ?? config.notify_customer_email) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)

  const payload: AbcDocumentoElectronicoPayload = {
    documento_electronico: {
      encabezado: {
        identificacion_documento: {
          tipo_documento: '01',
          numero_documento: config.use_auto_numbering
            ? null
            : String(numeroDocumento || config.next_invoice_number || 1).padStart(8, '0'),
          fecha_emision: fecha,
          hora_emision: hora,
          tipo_de_pago: 'INMEDIATO',
          serie: config.serie || '',
          sucursal: config.sucursal || '',
          moneda: primaryCurrency,
          tipo_proveedor: null,
          tipo_transaccion: '01',
          tipo_de_venta: 'INT',
          regimen_esp_tributacion: config.regimen_esp_tributacion || null,
          transaccion_id: transaccionId.slice(0, 50),
          numero_planilla_importacion: null,
          numero_expediente_importacion: null,
          serie_factura_afectada: null,
          numero_factura_afectada: null,
          fecha_factura_afectada: null,
          monto_factura_afectada: null,
          comentario_factura_afectada: null,
          fecha_vencimiento: null,
        },
        vendedor: {
          codigo: sanitizeFiscalText(config.default_seller_code, 20, '01'),
          nombre: sanitizeFiscalText(config.default_seller_name, 20, 'CAJERO'),
          num_cajero: '001',
        },
        comprador: {
          tipo_identificacion: buyerIdType,
          numero_identificacion: buyerIdNumber,
          razon_social: buyerName,
          direccion: buyerAddress,
          ubigeo: null,
          pais: 'VE',
          notificar: shouldNotify ? 'SI' : 'NO',
          telefonos: buyerPhone ? [buyerPhone] : [],
          correos: buyerEmail ? [buyerEmail.slice(0, 50)] : [],
        },
        sujeto_retenido: null,
        tercero: null,
        totales_retencion: null,
        totales,
        totales_otra_moneda: totalesOtraMoneda,
      },
      detalles_items: detallesItems,
      detalles_retencion: null,
      viajes: null,
      guia_despacho: null,
      transporte: null,
      info_adicional: [
        { campo: 'PEDIDO_PREZISO', valor: `#${order.order_number}` },
      ],
    },
  }

  return {
    primaryCurrency,
    otherCurrency,
    exchangeRate,
    fechaEmision: fecha,
    horaEmision: hora,
    ...summaryNumbers,
    payload,
  }
}

export interface BuildCreditNoteParams {
  originalDoc: FiscalDocumentRow
  config: StoreFiscalConfigRow
  reason: string
  transaccionId: string
  numeroDocumento?: string | null
  /** Si se omite o viene vacío, genera Nota de Crédito TOTAL por el 100% de la factura original */
  partialItems?: Array<{
    numero_linea: string
    quantity: number
  }>
  referenceDate?: Date
}

/**
 * Construye el JSON de Nota de Crédito (tipo_documento: "02") vinculada a una Factura (01) emitida.
 */
export function buildCreditNotePayload(params: BuildCreditNoteParams): FiscalCalculationSummary {
  const { originalDoc, config, reason, transaccionId, numeroDocumento, partialItems, referenceDate } = params
  const { fecha, hora } = getCaracasDateTime(referenceDate)

  const origPayload = originalDoc.request_payload as AbcDocumentoElectronicoPayload | null
  const origDocNode = origPayload?.documento_electronico
  const origItems = origDocNode?.detalles_items || []
  const origComprador = origDocNode?.encabezado?.comprador
  const primaryCurrency: FiscalPrimaryCurrency = originalDoc.currency === 'USD' ? 'USD' : 'VES'
  const otherCurrency: 'VES' | 'USD' = primaryCurrency === 'VES' ? 'USD' : 'VES'
  const exchangeRate = Number(originalDoc.exchange_rate || 1)

  const partialMap = new Map<string, number>()
  if (Array.isArray(partialItems) && partialItems.length > 0) {
    for (const pi of partialItems) {
      if (pi.quantity > 0) partialMap.set(pi.numero_linea, pi.quantity)
    }
  }
  const isPartial = partialMap.size > 0

  const ncItems: AbcDetalleItem[] = []
  let lineIdx = 1

  for (const item of origItems) {
    if (isPartial && !partialMap.has(item.numero_linea)) continue

    const origQty = Number(item.cantidad || 1)
    const targetQty = isPartial ? Math.min(origQty, partialMap.get(item.numero_linea) || 0) : origQty
    if (targetQty <= 0) continue

    const unitPrice = Number(item.precio_unitario || 0)
    const lineSub = round2(unitPrice * targetQty)
    const taxRate = Number(item.tasa_iva || 0)
    const valorIva = taxRate > 0 ? round2((lineSub * taxRate) / 100) : 0
    const valorTotal = round2(lineSub + valorIva)

    ncItems.push({
      ...item,
      numero_linea: String(lineIdx).padStart(4, '0'),
      cantidad: fmt2(targetQty),
      descuento_monto: '0.00',
      precio_antes_descuento: fmt2(lineSub),
      precio_item: fmt2(lineSub),
      valor_iva: fmt2(valorIva),
      valor_total_item: fmt2(valorTotal),
    })
    lineIdx++
  }

  // Preservamos el descuento global (100% si es total, o proporción exacta si es NC parcial)
  const origTotalDiscount = Number(origDocNode?.encabezado?.totales?.total_descuento || 0)
  const origSubtotalBeforeDesc = Number(
    origDocNode?.encabezado?.totales?.subtotal_antes_descuentos || 0
  )
  const ncItemsSum = round2(ncItems.reduce((acc, it) => acc + Number(it.precio_item), 0))
  const origGlobalDiscount = !isPartial
    ? origTotalDiscount
    : origTotalDiscount > 0 && origSubtotalBeforeDesc > 0
      ? round2(ncItemsSum * (origTotalDiscount / origSubtotalBeforeDesc))
      : 0

  const affectedAmountPrimary =
    primaryCurrency === 'USD'
      ? Number(originalDoc.total_usd || 0)
      : Number(originalDoc.total_ves || 0)

 // Si la factura original percibió IGTF (3%), devolvemos la proporción exacta de divisas en la NC
  const origHadIgtf =
    Number(originalDoc.igtf_ves || 0) > 0 || Number(originalDoc.igtf_usd || 0) > 0
  const origFormasPago = origDocNode?.encabezado?.totales?.formas_pago || []
  let origForeignSum = 0
  let origTotalPaySum = 0
  for (const fp of origFormasPago) {
    const amt = Number(fp.monto || 0)
    if (amt <= 0) continue
    origTotalPaySum += amt
    if (fp.moneda && fp.moneda !== 'VES' && fp.moneda !== 'VEF') {
      origForeignSum += amt
    }
  }
  const foreignRatio =
    origHadIgtf && origTotalPaySum > 0
      ? Math.min(1, Math.max(0, origForeignSum / origTotalPaySum))
      : origHadIgtf
        ? 1
        : 0

  const ncPaymentBlocks =
    foreignRatio >= 0.999
      ? [
          {
            method: 'Nota de Credito',
            amountPrimary: 100,
            isForeignCurrency: true,
            forma: ABC_PAYMENT_METHOD_CODES.OTROS,
            descripcion: 'NC Divisa',
          },
        ]
      : foreignRatio > 0.001
        ? [
            {
              method: 'Nota Credito Divisa',
              amountPrimary: round2(foreignRatio * 100),
              isForeignCurrency: true,
              forma: ABC_PAYMENT_METHOD_CODES.OTROS,
              descripcion: 'NC Divisa',
            },
            {
              method: 'Nota Credito Bs',
              amountPrimary: round2((1 - foreignRatio) * 100),
              isForeignCurrency: false,
              forma: ABC_PAYMENT_METHOD_CODES.OTROS,
              descripcion: 'NC Bs',
            },
          ]
        : [
            {
              method: 'Nota de Credito',
              amountPrimary: 0,
              isForeignCurrency: false,
              forma: ABC_PAYMENT_METHOD_CODES.OTROS,
              descripcion: 'Nota Cred',
            },
          ]

  const { totales, totalesOtraMoneda, summaryNumbers } = buildDualCurrencyTotales({
    primaryCurrency,
    exchangeRate,
    items: ncItems,
    globalDiscountPrimary: origGlobalDiscount,
    globalDiscountLabel: 'DESCUENTO APLICADO EN FACTURA ORIGINAL',
    paymentBlocks: ncPaymentBlocks,
    igtfEnabled: origHadIgtf,
    fechaEmision: fecha,
  })

  const payload: AbcDocumentoElectronicoPayload = {
    documento_electronico: {
      encabezado: {
        identificacion_documento: {
          tipo_documento: '02',
          numero_documento: config.use_auto_numbering
            ? null
            : String(numeroDocumento || config.next_credit_note_number || 1).padStart(8, '0'),
          serie_factura_afectada: originalDoc.serie || '',
          numero_factura_afectada: originalDoc.numero_control_dig || '',
          fecha_factura_afectada: originalDoc.fecha_emision || fecha,
          monto_factura_afectada: fmt2(affectedAmountPrimary),
          comentario_factura_afectada: sanitizeFiscalText(reason, 255, 'DEVOLUCION / AJUSTE'),
          fecha_emision: fecha,
          hora_emision: hora,
          tipo_de_pago: 'INMEDIATO',
          serie: config.serie || '',
          sucursal: config.sucursal || '',
          moneda: primaryCurrency,
          tipo_transaccion: '03',
          regimen_esp_tributacion: config.regimen_esp_tributacion || null,
          transaccion_id: transaccionId.slice(0, 50),
        },
        vendedor: {
          codigo: sanitizeFiscalText(config.default_seller_code, 20, '01'),
          nombre: sanitizeFiscalText(config.default_seller_name, 20, 'CAJERO'),
          num_cajero: '001',
        },
        comprador: origComprador || {
          tipo_identificacion: 'V',
          numero_identificacion: '00000000',
          razon_social: 'CONSUMIDOR FINAL',
          direccion: 'VENEZUELA',
          pais: 'VE',
          notificar: 'NO',
          telefonos: [],
          correos: [],
        },
        sujeto_retenido: null,
        tercero: null,
        totales_retencion: null,
        totales,
        totales_otra_moneda: totalesOtraMoneda,
      },
      detalles_items: ncItems,
      detalles_retencion: null,
      viajes: null,
      guia_despacho: null,
      transporte: null,
    },
  }

  return {
    primaryCurrency,
    otherCurrency,
    exchangeRate,
    fechaEmision: fecha,
    horaEmision: hora,
    ...summaryNumbers,
    payload,
  }
}
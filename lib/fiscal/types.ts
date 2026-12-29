// lib/fiscal/types.ts
// Contratos estrictos de Dominio Fiscal Preziso + API ABC Digital Printing v1.9.2

export type FiscalProvider = 'abc_digital'
export type FiscalEnvironment = 'sandbox' | 'production'
export type FiscalAddonStatus = 'inactive' | 'trial' | 'active' | 'past_due' | 'suspended'
export type FiscalEmissionMode = 'manual' | 'on_paid' | 'on_pos'
export type FiscalPrimaryCurrency = 'VES' | 'USD'

/** Catálogo 1 SENIAT: Tipo de Documento Fiscal */
export type AbcDocumentType = '01' | '02' | '03' | '04' | '05' | '06'

/** Catálogo 7 SENIAT: Tipo de Número de Identificación */
export type AbcIdentificationType = 'V' | 'J' | 'E' | 'P' | 'G' | 'C'

/** Catálogo 9 SENIAT: Código de Alícuota IVA */
export type AbcTaxCode = 'G' | 'R' | 'A' | 'E' | 'P' | 'X'

/** Catálogo 4 SENIAT: Regímenes Especiales de Tributación */
export const ABC_SPECIAL_TAX_REGIMES = [
    'ZONAS ECONOMICAS ESPECIALES',
    'ZONA FRANCA DE PARAGUANA',
    'ZONA LIBRE DE PARAGUANÁ',
    'PUERTO LIBRE SANTA ELENA DE UAIREN',
    'ZONA LIBRE DE MERIDA',
    'PUERTO LIBRE ESTADO NUEVA ESPARTA',
    'DUTTY FREE',
] as const

export type AbcSpecialTaxRegime = (typeof ABC_SPECIAL_TAX_REGIMES)[number]

/** Catálogo 10 SENIAT: Formas de Pago */
export const ABC_PAYMENT_METHOD_CODES = {
    DEPOSITO: '01',
    GIRO: '02',
    TRANSFERENCIA: '03',
    ORDEN_PAGO: '04',
    TARJETA_DEBITO: '05',
    TARJETA_CREDITO: '06',
    CHEQUE_NO_NEGOCIABLE: '07',
    EFECTIVO_BS: '08',
    EFECTIVO_DIVISA: '09',
    COMERCIO_EXTERIOR: '10',
    OTROS: '99',
} as const

export interface AbcIdentificacionDocumento {
    tipo_documento: AbcDocumentType
    numero_documento?: string | null
    tipo_proveedor?: 'SR' | 'NR' | 'ND' | null
    tipo_transaccion?: '01' | '02' | '03' | '04' | null
    numero_planilla_importacion?: string | null
    numero_expediente_importacion?: string | null
    serie_factura_afectada?: string | null
    numero_factura_afectada?: string | null
    fecha_factura_afectada?: string | null
    monto_factura_afectada?: string | null
    comentario_factura_afectada?: string | null
    regimen_esp_tributacion?: string | null
    fecha_emision: string // DD/MM/AAAA (America/Caracas)
    fecha_vencimiento?: string | null
    hora_emision: string // hh:mm:ss am/pm (12h estricto)
    tipo_de_pago?: 'INMEDIATO' | 'CREDITO' | null
    serie: string // "" para Sin Serie (SS)
    sucursal?: string | null
    tipo_de_venta?: 'INT' | 'FOB' | 'CIF' | 'EXW' | null
    moneda: 'VES' | 'VEF' | 'USD' | 'EUR'
    transaccion_id?: string | null
}

export interface AbcVendedor {
    codigo: string
    nombre: string
    num_cajero: string
}

export interface AbcComprador {
    tipo_identificacion: AbcIdentificationType
    numero_identificacion: string
    razon_social: string
    direccion: string
    ubigeo?: string | null
    pais?: string
    notificar?: 'SI' | 'NO'
    telefonos?: string[]
    correos?: string[]
}

export interface AbcImpuestoSubtotal {
    codigo_total_imp: AbcTaxCode
    alicuota_imp: string // "16.00" | "0.00" | "8.00"
    base_imponible_imp: string // "100.00"
    valor_total_imp: string // "16.00"
}

export interface AbcFormaPago {
    descripcion?: string
    fecha: string // DD/MM/AAAA
    forma: string // 2 dígitos "01".."99"
    monto: string // en moneda del documento
    moneda: 'VES' | 'VEF' | 'USD' | 'EUR'
    tipo_cambio?: string // obligatorio si doc o pago no es VES/VEF
    igtf?: string
}

export interface AbcDescuentoGlobal {
    desc_descuento: string
    monto_descuento: string
}

export interface AbcRecargoGlobal {
    desc_recargo: string
    monto_recargo: string
}

export interface AbcTotales {
    nro_items: string
    monto_gravado_total: string
    monto_exento_total: string
    monto_percibido_total: string
    subtotal_antes_descuentos: string
    total_descuento: string
    total_recargos: string
    subtotal: string
    total_iva: string
    monto_total_con_iva: string
    total_a_pagar: string
    monto_en_letras: string
    igtf: string
    igtf_ves: string
    lista_desc_bonificacion?: AbcDescuentoGlobal[] | null
    lista_recargos?: AbcRecargoGlobal[] | null
    impuestos_subtotal: AbcImpuestoSubtotal[]
    formas_pago: AbcFormaPago[]
}

export interface AbcTotalesOtraMoneda {
    moneda: 'VES' | 'VEF' | 'USD' | 'EUR'
    tipo_cambio: string // hasta 4-8 decimales, ej "52.4500"
    monto_gravado_total: string
    monto_exento_total: string
    monto_percibido_total: string
    subtotal_antes_descuentos: string
    total_descuento: string
    total_recargos: string
    subtotal: string
    total_iva: string
    monto_total_con_iva: string
    total_a_pagar: string
    monto_en_letras: string
    lista_desc_bonificacion?: AbcDescuentoGlobal[] | null
    lista_recargos?: AbcRecargoGlobal[] | null
    impuestos_subtotal: AbcImpuestoSubtotal[]
}

export interface AbcDetalleItem {
    numero_linea: string // "0001"
    codigo: string // obligatorio máx 30 chars
    codigo_plu?: string | null
    codigo_ciiu?: string | null
    bien_o_servicio: '1' | '2' // 1=Bien, 2=Servicio
    descripcion: string // 2..255 chars
    cantidad: string // "1.00"
    unidad_medida: string // "UND"
    precio_unitario: string
    precio_unitario_descuento?: string | null
    monto_bonificacion?: string | null
    descrip_bonificacion?: string | null
    descuento_monto?: string | null
    recargo_monto?: string | null
    precio_antes_descuento?: string | null
    precio_item: string
    codigo_impuesto: AbcTaxCode
    tasa_iva: string // "16.00" | "0.00"
    valor_iva: string
    valor_total_item: string
    info_adicional_item?: Array<{ campo: string; valor: string }> | null
}

export interface AbcDocumentoElectronicoPayload {
    documento_electronico: {
        encabezado: {
            identificacion_documento: AbcIdentificacionDocumento
            vendedor?: AbcVendedor | null
            comprador: AbcComprador
            sujeto_retenido?: null
            tercero?: null
            totales_retencion?: null
            totales: AbcTotales
            totales_otra_moneda?: AbcTotalesOtraMoneda | null
        }
        detalles_items: AbcDetalleItem[]
        detalles_retencion?: null
        viajes?: null
        guia_despacho?: null
        transporte?: null
        info_adicional?: Array<{ campo: string; valor: string }> | null
    }
}

export interface AbcVoidPayload {
    serie: string
    numero_documento: string // numero_control_dig exacto, ej "00-00000001"
    tipo_documento: AbcDocumentType
    motivo_anulacion: string // máx 50 chars
    fecha_anulacion: string // DD/MM/AAAA
    hora_anulacion: string // hh:mm:ss am/pm
}

// ============================================================================
// RESPUESTAS DE ABC DIGITAL PRINTING
// ============================================================================

export interface AbcLoginResponse {
    codigo: number
    mensaje: string
    token: string
    expiracion: string
}

export interface AbcDocumentResult {
    imprenta: string
    serie: string
    tipo_documento: string
    numero_documento: string
    numero_documento_dig?: string
    numero_control_dig: string
    fecha_asignacion_dig: string
    hora_asignacion_dig: string
    url_documento?: string | null
}

export interface AbcEmissionResponse {
    httpStatus: number
    ok: boolean
    isDuplicate: boolean
    isValidationRejected: boolean
    codigo: number
    mensaje: string
    errorMessages: string[]
    documento?: AbcDocumentResult
    raw: unknown
}

export interface AbcSeriesLastDoc {
    tipo_documento: string
    numero_documento: string
    numero_documento_dig: string
    numero_control_dig: string
    fecha_emision: string
    hora_emision: string
    fecha_asignacion_dig: string
    hora_asignacion_dig: string
    transaccion_id?: string | null
    anulado: boolean
}

export interface AbcLastDocumentsResponse {
    codigo: number
    mensaje: string
    imprenta?: string
    series: Array<{
        serie: string
        activa: boolean
        documentos: AbcSeriesLastDoc[]
    }>
}

// ============================================================================
// MODELOS DE BASE DE DATOS Y DOMINIO PREZISO
// ============================================================================

export interface StoreFiscalConfigRow {
    store_id: string
    addon_status: FiscalAddonStatus
    addon_activated_at: string | null
    addon_expires_at: string | null
    addon_custom_price_usd: number | null
    provider: FiscalProvider
    environment: FiscalEnvironment
    is_enabled: boolean
    api_username_encrypted: string | null
    api_password_encrypted: string | null
    cached_token_encrypted: string | null
    token_expires_at: string | null
    serie: string
    sucursal: string
    use_auto_numbering: boolean
    next_invoice_number: number
    next_credit_note_number: number
    next_debit_note_number: number
    default_currency: FiscalPrimaryCurrency
    regimen_esp_tributacion: string | null
    notify_customer_email: boolean
    emission_mode: FiscalEmissionMode
    igtf_enabled: boolean
    default_seller_code: string
    default_seller_name: string
    last_connection_test_at: string | null
    last_connection_status: string | null
    detected_series: Array<{ serie: string; activa: boolean }>
    created_at: string
    updated_at: string
}

export interface FiscalDocumentRow {
    id: string
    store_id: string
    order_id: string | null
    related_document_id: string | null
    provider: FiscalProvider
    environment: FiscalEnvironment
    document_type: AbcDocumentType
    serie: string
    transaccion_id: string
    status: 'emitting' | 'issued' | 'voided' | 'failed'
    numero_documento: string | null
    numero_documento_dig: string | null
    numero_control_dig: string | null
    fecha_emision: string | null
    hora_emision: string | null
    fecha_asignacion_dig: string | null
    hora_asignacion_dig: string | null
    url_documento: string | null
    pdf_storage_path: string | null
    currency: string
    other_currency: string | null
    exchange_rate: number
    subtotal_ves: number
    exempt_ves: number
    taxable_ves: number
    discount_ves: number
    iva_ves: number
    igtf_ves: number
    total_ves: number
    subtotal_usd: number
    iva_usd: number
    igtf_usd: number
    total_usd: number
    buyer_snapshot: Record<string, unknown>
    items_snapshot: Array<Record<string, unknown>>
    payments_snapshot: Array<Record<string, unknown>>
    void_reason: string | null
    voided_at: string | null
    request_payload: Record<string, unknown> | null
    response_payload: Record<string, unknown> | null
    error_code: number | null
    error_messages: string[]
    created_at: string
    updated_at: string
}

export interface FiscalBuyerInput {
    idType: AbcIdentificationType
    idNumber: string
    name: string
    address: string
    phone?: string | null
    email?: string | null
    notifyByEmail?: boolean
}

export interface FiscalCalculationSummary {
    primaryCurrency: FiscalPrimaryCurrency
    otherCurrency: 'VES' | 'USD'
    exchangeRate: number
    fechaEmision: string
    horaEmision: string
    subtotalVes: number
    exemptVes: number
    taxableVes: number
    discountVes: number
    ivaVes: number
    igtfVes: number
    totalVes: number
    subtotalUsd: number
    ivaUsd: number
    igtfUsd: number
    totalUsd: number
    payload: AbcDocumentoElectronicoPayload
}
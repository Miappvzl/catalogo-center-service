// lib/fiscal/service.ts
// Orquestador Transaccional del Motor Fiscal Preziso (Server-Side Only)
// Gestiona emisión idempotente (01), Notas de Crédito (02), Anulaciones (/anular),
// reconciliación automática ante HTTP 201 / timeouts y descarga de PDF oficial.

import { decrypt } from '@/utils/crypto'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import { AbcDigitalApiError, AbcDigitalClient } from './abc-client'
import {
    buildCreditNotePayload,
    buildInvoicePayloadFromOrder,
    getCaracasDateTime,
    round2,
    type PrezisoOrderForFiscal,
} from './calculator'
import type {
    AbcDocumentResult,
    AbcLastDocumentsResponse,
    FiscalBuyerInput,
    FiscalCalculationSummary,
    FiscalDocumentRow,
    FiscalEnvironment,
    StoreFiscalConfigRow,
} from './types'
import { validateAbcDocumentPayload } from './validator'

export function isFiscalAddonOperational(config: Partial<StoreFiscalConfigRow> | null): boolean {
    if (!config) return false
    if (config.addon_status !== 'active' && config.addon_status !== 'trial') {
        return false
    }
    if (config.addon_expires_at) {
        const exp = new Date(config.addon_expires_at)
        if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
            return false
        }
    }
    return true
}

export async function getStoreFiscalConfig(storeId: string): Promise<StoreFiscalConfigRow | null> {
    const supabaseAdmin = getSupabaseAdmin()
    const { data, error } = await supabaseAdmin
        .from('store_fiscal_configs')
        .select('*')
        .eq('store_id', storeId)
        .maybeSingle()

    if (error) {
        console.error('[FISCAL SERVICE] Error cargando store_fiscal_configs:', error)
        throw new Error('No se pudo leer la configuración fiscal de la tienda.')
    }

    return (data as StoreFiscalConfigRow | null) ?? null
}

export async function getFiscalClientForStore(storeId: string): Promise<{
    config: StoreFiscalConfigRow
    client: AbcDigitalClient
}> {
    const config = await getStoreFiscalConfig(storeId)
    if (!config) {
        throw new Error('Esta tienda aún no tiene configurada la Facturación Digital.')
    }
    if (!isFiscalAddonOperational(config)) {
        throw new Error('El Add-on de Facturación Digital no está activo o ha vencido.')
    }
    if (!config.is_enabled) {
        throw new Error('La emisión de documentos fiscales está pausada en la configuración.')
    }
    if (!config.api_username_encrypted || !config.api_password_encrypted) {
        throw new Error('Faltan las credenciales de API de ABC Digital Printing.')
    }

    const username = decrypt(config.api_username_encrypted)
    const password = decrypt(config.api_password_encrypted)

    const client = new AbcDigitalClient({
        environment: config.environment,
        username,
        password,
        storeId: config.store_id,
        cachedTokenEncrypted: config.cached_token_encrypted,
        tokenExpiresAt: config.token_expires_at,
    })

    return { config, client }
}

/**
 * Prueba credenciales directamente contra ABC Digital (/login + /ultimos_documentos).
 * 100% solo lectura: consume 0 números de control.
 */
export async function testFiscalCredentials(params: {
    environment: FiscalEnvironment
    username: string
    password: string
    storeId?: string
}): Promise<{
    ok: boolean
    tokenExpiresAt: string
    imprenta: string
    series: Array<{
        serie: string
        activa: boolean
        documentos: AbcLastDocumentsResponse['series'][number]['documentos']
    }>
    message: string
}> {
    const client = new AbcDigitalClient({
        environment: params.environment,
        username: params.username.trim(),
        password: params.password.trim(),
        storeId: params.storeId,
    })

    const { expiresAt } = await client.login(true)
    const lastDocs = await client.getLastDocuments({ serie: '*' })

    const detectedSeriesSummary = lastDocs.series.map((s) => ({
        serie: s.serie,
        activa: s.activa,
    }))

    if (params.storeId) {
        const supabaseAdmin = getSupabaseAdmin()
        await supabaseAdmin
            .from('store_fiscal_configs')
            .update({
                last_connection_test_at: new Date().toISOString(),
                last_connection_status: 'ok',
                detected_series: detectedSeriesSummary,
                updated_at: new Date().toISOString(),
            })
            .eq('store_id', params.storeId)
    }

    return {
        ok: true,
        tokenExpiresAt: expiresAt.toISOString(),
        imprenta: lastDocs.imprenta || 'ABC DIGITAL PRINTING',
        series: lastDocs.series,
        message: lastDocs.mensaje || 'Conexión verificada exitosamente.',
    }
}

async function loadOrderWithItemsForFiscal(storeId: string, orderId: string): Promise<{
    order: PrezisoOrderForFiscal
    store: {
        id: string
        name: string
        fiscal_profile: string | null
        default_tax_percentage: number | null
        fiscal_address: string | null
    }
    exchangeRate: number
}> {
    const supabaseAdmin = getSupabaseAdmin()

    const [orderRes, storeRes, appConfigRes] = await Promise.all([
        supabaseAdmin
            .from('orders')
            .select('*, order_items(*, products(is_tax_exempt, sku))')
            .eq('id', orderId)
            .eq('store_id', storeId)
            .single(),
        supabaseAdmin
            .from('stores')
            .select('id, name, fiscal_profile, default_tax_percentage, fiscal_address')
            .eq('id', storeId)
            .single(),
        supabaseAdmin.from('app_config').select('usd_rate, eur_rate').eq('id', 1).maybeSingle(),
    ])

    if (orderRes.error || !orderRes.data) {
        throw new Error('Pedido no encontrado o no pertenece a esta tienda.')
    }
    if (storeRes.error || !storeRes.data) {
        throw new Error('No se encontraron los datos fiscales de la tienda.')
    }

    const order = orderRes.data as PrezisoOrderForFiscal
    const orderRate = Number(order.exchange_rate || 0)
    const fallbackRate =
        order.currency_type === 'eur'
            ? Number(appConfigRes.data?.eur_rate || appConfigRes.data?.usd_rate || 0)
            : Number(appConfigRes.data?.usd_rate || 0)
    const exchangeRate = orderRate > 0 ? orderRate : fallbackRate

    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
        throw new Error('No hay una tasa BCV válida registrada para calcular el documento en Bolívares.')
    }

    return {
        order,
        store: storeRes.data,
        exchangeRate,
    }
}

/**
 * Genera una previsualización fiscal completa y validada SIN contactar a ABC Digital.
 * Alimenta el Drawer de Pre-Emisión en /admin/orders.
 */
export async function previewInvoiceForOrder(params: {
    storeId: string
    orderId: string
    buyerOverride?: Partial<FiscalBuyerInput>
}): Promise<{
    summary: FiscalCalculationSummary
    validation: { valid: boolean; errors: string[] }
    existingActiveInvoice: FiscalDocumentRow | null
}> {
    const supabaseAdmin = getSupabaseAdmin()
    const config = await getStoreFiscalConfig(params.storeId)
    if (!config) {
        throw new Error('Configura primero la Facturación Digital en Ajustes.')
    }

    const [{ order, store, exchangeRate }, existingRes] = await Promise.all([
        loadOrderWithItemsForFiscal(params.storeId, params.orderId),
        supabaseAdmin
            .from('fiscal_documents')
            .select('*')
            .eq('store_id', params.storeId)
            .eq('order_id', params.orderId)
            .eq('document_type', '01')
            .in('status', ['emitting', 'issued'])
            .maybeSingle(),
    ])

    const previewTxId = `PREVIEW-01-${order.order_number}`
    const summary = buildInvoicePayloadFromOrder({
        order,
        store,
        config,
        exchangeRate,
        transaccionId: previewTxId,
        buyerOverride: params.buyerOverride,
    })

    const validation = validateAbcDocumentPayload(summary.payload, {
        useAutoNumbering: config.use_auto_numbering,
    })

    return {
        summary,
        validation,
        existingActiveInvoice: (existingRes.data as FiscalDocumentRow | null) ?? null,
    }
}

/**
 * Cuando la cuenta de ABC Digital opera sin numeración automática, sincroniza
 * el último correlativo real en la imprenta vía /ultimos_documentos y devuelve
 * el siguiente número consecutivo de 8 dígitos (ej. "00000001").
 */
async function resolveNextManualDocumentNumber(
    client: AbcDigitalClient,
    config: StoreFiscalConfigRow,
    documentType: '01' | '02'
): Promise<string> {
    const localNext =
        documentType === '01'
            ? Math.max(1, Number(config.next_invoice_number || 1))
            : Math.max(1, Number(config.next_credit_note_number || 1))

    let remoteLastNumeric = 0
    try {
        const targetSerie = config.serie || ''
        const lastDocs = await client.getLastDocuments({
            serie: targetSerie,
            tipo_documento: documentType,
        })

        const matchedSeries = lastDocs.series.find(
            (s) => (s.serie || '') === targetSerie
        )
        const matchedDoc = matchedSeries?.documentos?.find(
            (d) => d.tipo_documento === documentType
        )

        if (matchedDoc?.numero_documento) {
            const digitsOnly = String(matchedDoc.numero_documento).replace(/\D/g, '')
            const parsed = parseInt(digitsOnly, 10)
            if (Number.isFinite(parsed) && parsed > 0) {
                remoteLastNumeric = parsed
            }
        }
    } catch (syncErr) {
        console.warn('[FISCAL SERVICE] Fallback a correlativo local (no crítico):', syncErr)
    }

    const nextNumeric = Math.max(localNext, remoteLastNumeric + 1)
    return String(nextNumeric).padStart(8, '0')
}

async function finalizeIssuedDocument(params: {
    fiscalDocId: string
    orderId: string | null
    documentType: '01' | '02'
    isFullCreditNote?: boolean
    config: StoreFiscalConfigRow
    abcDoc: AbcDocumentResult
    rawResponse: unknown
    igtfBaseUsd?: number
    igtfAmountUsd?: number
}): Promise<FiscalDocumentRow> {
    const supabaseAdmin = getSupabaseAdmin()
    const nowIso = new Date().toISOString()

    const { data: updatedDoc, error: updateErr } = await supabaseAdmin
        .from('fiscal_documents')
        .update({
            status: 'issued',
            numero_documento: params.abcDoc.numero_documento || null,
            numero_documento_dig: params.abcDoc.numero_documento_dig || params.abcDoc.numero_documento || null,
            numero_control_dig: params.abcDoc.numero_control_dig || null,
            fecha_asignacion_dig: params.abcDoc.fecha_asignacion_dig || null,
            hora_asignacion_dig: params.abcDoc.hora_asignacion_dig || null,
            url_documento: params.abcDoc.url_documento || null,
            response_payload: params.rawResponse as Record<string, unknown>,
            error_code: null,
            error_messages: [],
            updated_at: nowIso,
        })
        .eq('id', params.fiscalDocId)
        .select('*')
        .single()

    if (updateErr || !updatedDoc) {
        console.error('[FISCAL SERVICE] Alerta crítica: emitido en ABC pero falló update local:', updateErr)
        throw new Error(
            `Factura timbrada en ABC Digital (Control: ${params.abcDoc.numero_control_dig}), pero hubo un error guardando el estado local.`
        )
    }

    // Actualizar estado fiscal de la orden vinculada
    if (params.orderId) {
        const orderUpdate: Record<string, unknown> = {
            fiscal_status:
                params.documentType === '01'
                    ? 'issued'
                    : params.isFullCreditNote
                        ? 'credit_note_full'
                        : 'credit_note_partial',
        }
        if (params.documentType === '01') {
            if (params.igtfBaseUsd !== undefined) orderUpdate.igtf_base_usd = round2(params.igtfBaseUsd)
            if (params.igtfAmountUsd !== undefined) orderUpdate.igtf_amount_usd = round2(params.igtfAmountUsd)
        }

        await supabaseAdmin.from('orders').update(orderUpdate).eq('id', params.orderId)
    }

    // Si opera sin numeración automática, sincronizamos el próximo correlativo con el número real emitido
    if (!params.config.use_auto_numbering) {
        const field =
            params.documentType === '01' ? 'next_invoice_number' : 'next_credit_note_number'
        const currentVal =
            params.documentType === '01'
                ? Number(params.config.next_invoice_number || 1)
                : Number(params.config.next_credit_note_number || 1)
        const issuedDigits = String(params.abcDoc.numero_documento || '').replace(/\D/g, '')
        const issuedNum = parseInt(issuedDigits, 10)
        const nextVal = Math.max(currentVal, Number.isFinite(issuedNum) ? issuedNum : currentVal) + 1

        await supabaseAdmin
            .from('store_fiscal_configs')
            .update({ [field]: nextVal, updated_at: nowIso })
            .eq('store_id', params.config.store_id)
    }

    return updatedDoc as FiscalDocumentRow
}

/**
 * Emite una Factura Fiscal Digital (tipo "01") para un pedido de Preziso.
 * Garantiza idempotencia física en PostgreSQL y reconciliación automática ante HTTP 201 / timeouts.
 */
export async function emitInvoiceForOrder(params: {
    storeId: string
    orderId: string
    buyerOverride?: Partial<FiscalBuyerInput>
}): Promise<{
    success: boolean
    document?: FiscalDocumentRow
    error?: string
    validationErrors?: string[]
    reconciled?: boolean
}> {
    const supabaseAdmin = getSupabaseAdmin()

    try {
        const { config, client } = await getFiscalClientForStore(params.storeId)
        const { order, store, exchangeRate } = await loadOrderWithItemsForFiscal(
            params.storeId,
            params.orderId
        )

        // 1. Verificar si ya existe una Factura 01 activa o en curso para esta orden
        const { data: existingDoc } = await supabaseAdmin
            .from('fiscal_documents')
            .select('*')
            .eq('store_id', params.storeId)
            .eq('order_id', params.orderId)
            .eq('document_type', '01')
            .in('status', ['emitting', 'issued'])
            .maybeSingle()

        if (existingDoc) {
            if (existingDoc.status === 'issued') {
                return {
                    success: true,
                    document: existingDoc as FiscalDocumentRow,
                    reconciled: true,
                }
            }
            // Si quedó atrapada en 'emitting' por un corte previo, intentamos reconciliar en ABC Digital
            const check = await client.getTransactionStatus({
                serie: existingDoc.serie || '',
                tipo_documento: '01',
                transaccion_id: existingDoc.transaccion_id,
            })
            if (check.found && check.documento) {
                const recovered = await finalizeIssuedDocument({
                    fiscalDocId: existingDoc.id,
                    orderId: order.id,
                    documentType: '01',
                    config,
                    abcDoc: check.documento,
                    rawResponse: check.raw,
                })
                return { success: true, document: recovered, reconciled: true }
            }
            return {
                success: false,
                error:
                    'Esta orden tiene una emisión en proceso pendiente de confirmación. Intenta nuevamente en unos segundos.',
            }
        }

        // 2. Contar intentos fallidos previos para sufijar el transaccion_id determinísticamente
        const { count: failedAttemptsCount } = await supabaseAdmin
            .from('fiscal_documents')
            .select('id', { count: 'exact', head: true })
            .eq('store_id', params.storeId)
            .eq('order_id', params.orderId)
            .eq('document_type', '01')

        const attemptNumber = (failedAttemptsCount || 0) + 1
        const shortOrderId = order.id.replace(/-/g, '').slice(0, 8).toUpperCase()
        const transaccionId = `PRZ-01-${order.order_number}-${shortOrderId}-R${attemptNumber}`


        // 3. Resolver correlativo consecutivo (si la cuenta opera sin numeración automática) y construir payload
        const manualDocNumber = !config.use_auto_numbering
            ? await resolveNextManualDocumentNumber(client, config, '01')
            : null

        const summary = buildInvoicePayloadFromOrder({
            order,
            store,
            config,
            exchangeRate,
            transaccionId,
            numeroDocumento: manualDocNumber,
            buyerOverride: params.buyerOverride,
        })
        const validation = validateAbcDocumentPayload(summary.payload, {
            useAutoNumbering: config.use_auto_numbering,
        })

        if (!validation.valid) {
            return {
                success: false,
                error: validation.errors[0] || 'Datos fiscales incompletos para emitir la factura.',
                validationErrors: validation.errors,
            }
        }

        // 4. Bloqueo transaccional previo en DB (status: 'emitting')
        // El índice único parcial idx_fiscal_docs_unique_active_invoice_per_order bloquea race conditions.
        const { data: insertedDoc, error: insertErr } = await supabaseAdmin
            .from('fiscal_documents')
            .insert({
                store_id: params.storeId,
                order_id: order.id,
                provider: config.provider,
                environment: config.environment,
                document_type: '01',
                serie: config.serie || '',
                transaccion_id: transaccionId,
                status: 'emitting',
                fecha_emision: summary.fechaEmision,
                hora_emision: summary.horaEmision,
                currency: summary.primaryCurrency,
                other_currency: summary.otherCurrency,
                exchange_rate: summary.exchangeRate,
                subtotal_ves: summary.subtotalVes,
                exempt_ves: summary.exemptVes,
                taxable_ves: summary.taxableVes,
                discount_ves: summary.discountVes,
                iva_ves: summary.ivaVes,
                igtf_ves: summary.igtfVes,
                total_ves: summary.totalVes,
                subtotal_usd: summary.subtotalUsd,
                iva_usd: summary.ivaUsd,
                igtf_usd: summary.igtfUsd,
                total_usd: summary.totalUsd,
                buyer_snapshot: summary.payload.documento_electronico.encabezado.comprador as unknown as Record<string, unknown>,
                items_snapshot: summary.payload.documento_electronico.detalles_items as unknown as Array<Record<string, unknown>>,
                payments_snapshot: summary.payload.documento_electronico.encabezado.totales.formas_pago as unknown as Array<Record<string, unknown>>,
                request_payload: summary.payload as unknown as Record<string, unknown>,
            })
            .select('*')
            .single()

        if (insertErr || !insertedDoc) {
            if (insertErr?.code === '23505') {
                return {
                    success: false,
                    error: 'Ya existe una emisión activa o en proceso para este pedido.',
                }
            }
            throw new Error(insertErr?.message || 'No se pudo inicializar el registro fiscal.')
        }

        // 5. Llamada HTTP a ABC Digital con protocolo de reconciliación ante 201 / timeouts
        try {
            const emissionRes = await client.emitDocument(summary.payload)

            if (emissionRes.ok && emissionRes.documento) {
                const igtfBaseUsd = summary.igtfUsd > 0 ? round2(summary.igtfUsd / 0.03) : 0
                const issued = await finalizeIssuedDocument({
                    fiscalDocId: insertedDoc.id,
                    orderId: order.id,
                    documentType: '01',
                    config,
                    abcDoc: emissionRes.documento,
                    rawResponse: emissionRes.raw,
                    igtfBaseUsd,
                    igtfAmountUsd: summary.igtfUsd,
                })
                return { success: true, document: issued }
            }

            // Si respondió 201 (duplicado), reconciliamos vía /estado_transaccion
            if (emissionRes.isDuplicate) {
                const recon = await client.getTransactionStatus({
                    serie: config.serie || '',
                    tipo_documento: '01',
                    transaccion_id: transaccionId,
                })
                if (recon.found && recon.documento) {
                    const issued = await finalizeIssuedDocument({
                        fiscalDocId: insertedDoc.id,
                        orderId: order.id,
                        documentType: '01',
                        config,
                        abcDoc: recon.documento,
                        rawResponse: recon.raw,
                    })
                    return { success: true, document: issued, reconciled: true }
                }
            }

            // Rechazo de validación (203 / 400) u otro error controlado
            await supabaseAdmin
                .from('fiscal_documents')
                .update({
                    status: 'failed',
                    error_code: emissionRes.codigo,
                    error_messages: emissionRes.errorMessages,
                    response_payload: emissionRes.raw as Record<string, unknown>,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', insertedDoc.id)

            await supabaseAdmin
                .from('orders')
                .update({ fiscal_status: 'failed' })
                .eq('id', order.id)
                .neq('fiscal_status', 'issued')

            return {
                success: false,
                error: emissionRes.mensaje || 'ABC Digital rechazó el documento por validación.',
                validationErrors: emissionRes.errorMessages,
            }
        } catch (networkOrApiErr: any) {
            // Ante timeout (504) o caída de red (503), consultamos /estado_transaccion antes de marcar fallo
            if (
                networkOrApiErr instanceof AbcDigitalApiError &&
                (networkOrApiErr.httpStatus === 504 || networkOrApiErr.httpStatus === 503)
            ) {
                try {
                    const recon = await client.getTransactionStatus({
                        serie: config.serie || '',
                        tipo_documento: '01',
                        transaccion_id: transaccionId,
                    })
                    if (recon.found && recon.documento) {
                        const issued = await finalizeIssuedDocument({
                            fiscalDocId: insertedDoc.id,
                            orderId: order.id,
                            documentType: '01',
                            config,
                            abcDoc: recon.documento,
                            rawResponse: recon.raw,
                        })
                        return { success: true, document: issued, reconciled: true }
                    }
                } catch {
                    // Si tampoco responde la reconciliación, dejamos trazado el error para reintento asistido
                }
            }

            const errCode =
                networkOrApiErr instanceof AbcDigitalApiError ? networkOrApiErr.apiCode : 500
            const errMsgs =
                networkOrApiErr instanceof AbcDigitalApiError
                    ? networkOrApiErr.details
                    : [networkOrApiErr?.message || 'Error inesperado de emisión']

            await supabaseAdmin
                .from('fiscal_documents')
                .update({
                    status: 'failed',
                    error_code: errCode,
                    error_messages: errMsgs,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', insertedDoc.id)

            return {
                success: false,
                error: networkOrApiErr?.message || 'Error de comunicación con ABC Digital.',
                validationErrors: errMsgs,
            }
        }
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'No se pudo emitir la factura fiscal.',
        }
    }
}

/**
 * Emite una Nota de Crédito (tipo "02") total o parcial vinculada a una Factura (01) emitida.
 */
export async function emitCreditNoteForDocument(params: {
    storeId: string
    originalDocumentId: string
    reason: string
    partialItems?: Array<{ numero_linea: string; quantity: number }>
}): Promise<{
    success: boolean
    document?: FiscalDocumentRow
    error?: string
    validationErrors?: string[]
}> {
    const supabaseAdmin = getSupabaseAdmin()

    try {
        const { config, client } = await getFiscalClientForStore(params.storeId)

        const { data: originalDoc, error: origErr } = await supabaseAdmin
            .from('fiscal_documents')
            .select('*')
            .eq('id', params.originalDocumentId)
            .eq('store_id', params.storeId)
            .single()

        if (origErr || !originalDoc) {
            return { success: false, error: 'Factura original no encontrada.' }
        }
        if (originalDoc.document_type !== '01' || originalDoc.status !== 'issued') {
            return {
                success: false,
                error: 'Solo se pueden emitir Notas de Crédito sobre Facturas (01) en estado Emitido.',
            }
        }
        if (!originalDoc.numero_control_dig) {
            return {
                success: false,
                error: 'La factura original no posee un número de control digital válido.',
            }
        }

        // Guard SENIAT: La suma de Notas de Crédito emitidas no puede superar el total de la Factura original
        const { data: existingNcs } = await supabaseAdmin
            .from('fiscal_documents')
            .select('total_ves')
            .eq('store_id', params.storeId)
            .eq('related_document_id', originalDoc.id)
            .eq('document_type', '02')
            .eq('status', 'issued')

        const alreadyCreditedVes = round2(
            (existingNcs || []).reduce((acc, row) => acc + Number(row.total_ves || 0), 0)
        )
        const originalTotalVes = round2(Number(originalDoc.total_ves || 0))
        const remainingCreditableVes = round2(Math.max(0, originalTotalVes - alreadyCreditedVes))

        if (remainingCreditableVes <= 0.01) {
            return {
                success: false,
                error:
                    'Esta factura ya fue acreditada al 100% con Notas de Crédito previas. No se pueden emitir más notas sobre ella.',
            }
        }

        const isFullCreditNote = !params.partialItems || params.partialItems.length === 0
        const shortId = originalDoc.id.replace(/-/g, '').slice(0, 8).toUpperCase()
        const transaccionId = `PRZ-02-${shortId}-${Date.now().toString(36).toUpperCase()}`

        const manualNcNumber = !config.use_auto_numbering
            ? await resolveNextManualDocumentNumber(client, config, '02')
            : null

        const summary = buildCreditNotePayload({
            originalDoc: originalDoc as FiscalDocumentRow,
            config,
            reason: params.reason || 'DEVOLUCION / AJUSTE COMERCIAL',
            transaccionId,
            numeroDocumento: manualNcNumber,
            partialItems: params.partialItems,
        })

        if (summary.totalVes > remainingCreditableVes + 0.05) {
            return {
                success: false,
                error: `El monto de la Nota de Crédito (Bs. ${summary.totalVes.toFixed(2)}) excede el saldo acreditable restante de la factura (Bs. ${remainingCreditableVes.toFixed(2)}).`,
            }
        }

        const validation = validateAbcDocumentPayload(summary.payload, {
            useAutoNumbering: config.use_auto_numbering,
        })

        if (!validation.valid) {
            return {
                success: false,
                error: validation.errors[0] || 'Datos inválidos para la Nota de Crédito.',
                validationErrors: validation.errors,
            }
        }

        const { data: insertedDoc, error: insertErr } = await supabaseAdmin
            .from('fiscal_documents')
            .insert({
                store_id: params.storeId,
                order_id: originalDoc.order_id,
                related_document_id: originalDoc.id,
                provider: config.provider,
                environment: config.environment,
                document_type: '02',
                serie: config.serie || '',
                transaccion_id: transaccionId,
                status: 'emitting',
                fecha_emision: summary.fechaEmision,
                hora_emision: summary.horaEmision,
                currency: summary.primaryCurrency,
                other_currency: summary.otherCurrency,
                exchange_rate: summary.exchangeRate,
                subtotal_ves: summary.subtotalVes,
                exempt_ves: summary.exemptVes,
                taxable_ves: summary.taxableVes,
                discount_ves: summary.discountVes,
             iva_ves: summary.ivaVes,
        igtf_ves: summary.igtfVes,
        total_ves: summary.totalVes,
        subtotal_usd: summary.subtotalUsd,
        iva_usd: summary.ivaUsd,
        igtf_usd: summary.igtfUsd,
                total_usd: summary.totalUsd,
                buyer_snapshot: summary.payload.documento_electronico.encabezado.comprador as unknown as Record<string, unknown>,
                items_snapshot: summary.payload.documento_electronico.detalles_items as unknown as Array<Record<string, unknown>>,
                payments_snapshot: summary.payload.documento_electronico.encabezado.totales.formas_pago as unknown as Array<Record<string, unknown>>,
                request_payload: summary.payload as unknown as Record<string, unknown>,
            })
            .select('*')
            .single()

        if (insertErr || !insertedDoc) {
            throw new Error(insertErr?.message || 'No se pudo crear el registro de Nota de Crédito.')
        }

        const emissionRes = await client.emitDocument(summary.payload)

        if (emissionRes.ok && emissionRes.documento) {
            const issued = await finalizeIssuedDocument({
                fiscalDocId: insertedDoc.id,
                orderId: originalDoc.order_id,
                documentType: '02',
                isFullCreditNote,
                config,
                abcDoc: emissionRes.documento,
                rawResponse: emissionRes.raw,
            })
            return { success: true, document: issued }
        }

        await supabaseAdmin
            .from('fiscal_documents')
            .update({
                status: 'failed',
                error_code: emissionRes.codigo,
                error_messages: emissionRes.errorMessages,
                response_payload: emissionRes.raw as Record<string, unknown>,
                updated_at: new Date().toISOString(),
            })
            .eq('id', insertedDoc.id)

        return {
            success: false,
            error: emissionRes.mensaje || 'ABC Digital rechazó la Nota de Crédito.',
            validationErrors: emissionRes.errorMessages,
        }
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Error inesperado al emitir Nota de Crédito.',
        }
    }
}

/**
 * Anulación técnica directa vía POST /anular (solo cuando aplica por ventana de imprenta).
 */
export async function voidFiscalDocument(params: {
    storeId: string
    fiscalDocumentId: string
    reason: string
}): Promise<{ success: boolean; error?: string }> {
    const supabaseAdmin = getSupabaseAdmin()

    try {
        const { client } = await getFiscalClientForStore(params.storeId)

        const { data: doc, error: fetchErr } = await supabaseAdmin
            .from('fiscal_documents')
            .select('*')
            .eq('id', params.fiscalDocumentId)
            .eq('store_id', params.storeId)
            .single()

        if (fetchErr || !doc) {
            return { success: false, error: 'Documento fiscal no encontrado.' }
        }
        if (doc.status !== 'issued' || !doc.numero_control_dig) {
            return { success: false, error: 'Solo se pueden anular documentos emitidos con número de control.' }
        }

        // Guard SENIAT: No se puede anular una factura que ya tiene Notas de Crédito emitidas
        const { count: linkedNcCount } = await supabaseAdmin
            .from('fiscal_documents')
            .select('id', { count: 'exact', head: true })
            .eq('store_id', params.storeId)
            .eq('related_document_id', doc.id)
            .eq('document_type', '02')
            .eq('status', 'issued')

        if ((linkedNcCount || 0) > 0) {
            return {
                success: false,
                error:
                    'Esta factura ya tiene Notas de Crédito emitidas y no puede anularse directamente.',
            }
        }

        const { fecha, hora } = getCaracasDateTime()
        const cleanReason = (params.reason || 'ANULACION SOLICITADA POR EMISOR').trim().slice(0, 50)

        const voidRes = await client.voidDocument({
            serie: (doc.serie || '').slice(0, 2),
            numero_documento: doc.numero_control_dig,
            tipo_documento: doc.document_type,
            motivo_anulacion: cleanReason,
            fecha_anulacion: fecha,
            hora_anulacion: hora,
        })

        if (!voidRes.ok) {
            return {
                success: false,
                error: voidRes.mensaje || 'ABC Digital no permitió anular este documento. Usa una Nota de Crédito.',
            }
        }

        const nowIso = new Date().toISOString()
        await supabaseAdmin
            .from('fiscal_documents')
            .update({
                status: 'voided',
                void_reason: cleanReason,
                voided_at: nowIso,
                updated_at: nowIso,
            })
            .eq('id', doc.id)

        if (doc.order_id && doc.document_type === '01') {
            await supabaseAdmin
                .from('orders')
                .update({ fiscal_status: 'voided' })
                .eq('id', doc.order_id)
        }

        return { success: true }
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Error al intentar anular el documento.',
        }
    }
}

/**
 * Obtiene el PDF oficial del documento desde ABC Digital (/obtener_documento) listo para descarga.
 */
export async function getFiscalDocumentPdfBuffer(params: {
    storeId: string
    fiscalDocumentId: string
}): Promise<{ buffer: Buffer; filename: string; controlNumber: string }> {
    const supabaseAdmin = getSupabaseAdmin()
    const { client } = await getFiscalClientForStore(params.storeId)

    const { data: doc, error } = await supabaseAdmin
        .from('fiscal_documents')
        .select('id, document_type, numero_control_dig, numero_documento_dig, status')
        .eq('id', params.fiscalDocumentId)
        .eq('store_id', params.storeId)
        .single()

    if (error || !doc || !doc.numero_control_dig) {
        throw new Error('Documento fiscal no encontrado o sin número de control asignado.')
    }

    const base64 = await client.getDocumentPdfBase64(doc.numero_control_dig)
    const cleanBase64 = base64.replace(/^data:application\/pdf;base64,/, '').trim()
    const buffer = Buffer.from(cleanBase64, 'base64')

    const docPrefix = doc.document_type === '02' ? 'NotaCredito' : 'Factura'
    const safeControl = doc.numero_control_dig.replace(/[^a-zA-Z0-9_-]/g, '')
    const filename = `${docPrefix}_${safeControl}.pdf`

    return {
        buffer,
        filename,
        controlNumber: doc.numero_control_dig,
    }
}
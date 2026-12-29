// lib/fiscal/abc-client.ts
// Cliente HTTP Resiliente para ABC Digital Printing API v1.9.2
// Soporta Sandbox/Producción, caché de token encriptado, auto-refresh ante HTTP 401
// y manejo exacto de códigos HTTP 200 / 201 (duplicado) / 203 (validación)

import { decrypt, encrypt } from '@/utils/crypto'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import type {
    AbcDocumentoElectronicoPayload,
    AbcDocumentResult,
    AbcDocumentType,
    AbcEmissionResponse,
    AbcLastDocumentsResponse,
    AbcLoginResponse,
    AbcVoidPayload,
    FiscalEnvironment,
} from './types'

const DEFAULT_SANDBOX_URL = 'https://demoemision.abcdigitalprinting.com'
const DEFAULT_PRODUCTION_URL = 'https://emision.abcdigitalprinting.com'
const REQUEST_TIMEOUT_MS = 18_000

export function getAbcBaseUrl(environment: FiscalEnvironment): string {
    const raw =
        environment === 'production'
            ? process.env.ABC_DIGITAL_PROD_URL || DEFAULT_PRODUCTION_URL
            : process.env.ABC_DIGITAL_SANDBOX_URL || DEFAULT_SANDBOX_URL

    return raw.trim().replace(/\/+$/, '')
}

export class AbcDigitalApiError extends Error {
    public readonly httpStatus: number
    public readonly apiCode: number
    public readonly details: string[]
    public readonly raw: unknown

    constructor(
        message: string,
        httpStatus: number,
        apiCode: number = httpStatus,
        details: string[] = [],
        raw: unknown = null
    ) {
        super(message)
        this.name = 'AbcDigitalApiError'
        this.httpStatus = httpStatus
        this.apiCode = apiCode
        this.details = details
        this.raw = raw
    }
}

/**
 * Parsea la expiración retornada por /login (ej: "2050-10-08 15:11:31").
 * Asume hora Venezuela (UTC-4) cuando no trae zona horaria explícita.
 */
function parseAbcExpiration(expStr?: string | null): Date {
    if (!expStr || typeof expStr !== 'string') {
        return new Date(Date.now() + 12 * 60 * 60 * 1000)
    }
    const trimmed = expStr.trim()
    const isoCandidate = trimmed.includes('T')
        ? trimmed
        : `${trimmed.replace(' ', 'T')}-04:00`

    const parsed = new Date(isoCandidate)
    if (Number.isNaN(parsed.getTime())) {
        return new Date(Date.now() + 12 * 60 * 60 * 1000)
    }
    return parsed
}

/**
 * Extrae código numérico y arreglo de mensajes de cualquier formato de error de ABC Digital.
 */
function extractAbcErrorInfo(body: any, fallbackStatus: number): {
    codigo: number
    mensaje: string
    messages: string[]
} {
    if (!body || typeof body !== 'object') {
        return {
            codigo: fallbackStatus,
            mensaje: `Error de comunicación con ABC Digital (HTTP ${fallbackStatus})`,
            messages: [`HTTP ${fallbackStatus}`],
        }
    }

    // Formato estándar III.3: { error: { codigo: 101, mensaje: ["..."] } }
    if (body.error && typeof body.error === 'object') {
        const code = Number(body.error.codigo ?? body.codigo ?? fallbackStatus)
        const rawMsg = body.error.mensaje
        const messages = Array.isArray(rawMsg)
            ? rawMsg.map((m) => String(m).trim()).filter(Boolean)
            : rawMsg
                ? [String(rawMsg).trim()]
                : [`Código de validación ${code}`]

        return {
            codigo: Number.isFinite(code) ? code : fallbackStatus,
            mensaje: messages[0] || `Error ABC Digital (${code})`,
            messages,
        }
    }

    // Formato simple: { error: "Token de autenticacion requerido" }
    if (typeof body.error === 'string' && body.error.trim()) {
        return {
            codigo: fallbackStatus,
            mensaje: body.error.trim(),
            messages: [body.error.trim()],
        }
    }
// Formato directo: { codigo: 203, mensaje: "..." | ["..."] } o { message / detail / rawText }
  const code = Number(body.codigo ?? fallbackStatus)
  const rawMsg =
    body.mensaje ??
    body.message ??
    body.detail ??
    (typeof body.rawText === 'string' && body.rawText.trim()
      ? body.rawText.trim().slice(0, 200)
      : null)
  const messages = Array.isArray(rawMsg)
    ? rawMsg.map((m) => String(m).trim()).filter(Boolean)
    : rawMsg
      ? [String(rawMsg).trim()]
      : [`Respuesta HTTP ${fallbackStatus}`]

  return {
    codigo: Number.isFinite(code) ? code : fallbackStatus,
    mensaje: messages[0] || `Error ABC Digital (${code})`,
    messages,
  }
}

async function rawAbcFetch(
    environment: FiscalEnvironment,
    path: string,
    payload: unknown,
    token?: string
): Promise<{ status: number; body: any; rawText: string }> {
    const baseUrl = getAbcBaseUrl(environment)
    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`

    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
    }

    // Confirmado en documentación live: el header es literalmente "token" (sin Bearer)
    if (token) {
        headers.token = token
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload ?? {}),
            signal: controller.signal,
            cache: 'no-store',
        })

        const rawText = await response.text()
        let body: any = null
        if (rawText) {
            try {
                body = JSON.parse(rawText)
            } catch {
                body = { rawText }
            }
        }

        return { status: response.status, body, rawText }
    } catch (err: any) {
        if (err?.name === 'AbortError') {
            throw new AbcDigitalApiError(
                'Tiempo de espera agotado al conectar con ABC Digital Printing (timeout 18s).',
                504,
                504,
                ['TIMEOUT_ABC_DIGITAL']
            )
        }
        throw new AbcDigitalApiError(
            `Error de red al conectar con ABC Digital: ${err?.message || 'Sin conexión'}`,
            503,
            503,
            [err?.message || 'NETWORK_ERROR']
        )
    } finally {
        clearTimeout(timeout)
    }
}

export interface AbcClientCredentials {
    environment: FiscalEnvironment
    username: string
    password: string
    storeId?: string // Si se pasa, cachea y rota el token encriptado en store_fiscal_configs
    cachedTokenEncrypted?: string | null
    tokenExpiresAt?: string | null
}

export class AbcDigitalClient {
    private readonly environment: FiscalEnvironment
    private readonly username: string
    private readonly password: string
    private readonly storeId?: string
    private token: string | null = null
    private tokenExpiresAt: Date | null = null

    constructor(creds: AbcClientCredentials) {
        this.environment = creds.environment
        this.username = creds.username
        this.password = creds.password
        this.storeId = creds.storeId

        if (creds.cachedTokenEncrypted && creds.tokenExpiresAt) {
            const exp = new Date(creds.tokenExpiresAt)
            // Solo reutilizar si le quedan al menos 5 minutos de vida
            if (!Number.isNaN(exp.getTime()) && exp.getTime() > Date.now() + 5 * 60 * 1000) {
                try {
                    this.token = decrypt(creds.cachedTokenEncrypted)
                    this.tokenExpiresAt = exp
                } catch {
                    this.token = null
                    this.tokenExpiresAt = null
                }
            }
        }
    }

    /**
     * POST /login — Obtiene y persiste un token vigente de ABC Digital.
     */
    async login(forceRefresh = false): Promise<{ token: string; expiresAt: Date }> {
        if (
            !forceRefresh &&
            this.token &&
            this.tokenExpiresAt &&
            this.tokenExpiresAt.getTime() > Date.now() + 5 * 60 * 1000
        ) {
            return { token: this.token, expiresAt: this.tokenExpiresAt }
        }

        const { status, body } = await rawAbcFetch(this.environment, '/login', {
            usuario: this.username,
            clave: this.password,
        })

        const loginData = body as Partial<AbcLoginResponse> | null
        if (status !== 200 || !loginData?.token) {
            const errInfo = extractAbcErrorInfo(body, status)
            throw new AbcDigitalApiError(
                `Autenticación rechazada por ABC Digital: ${errInfo.mensaje}`,
                status,
                errInfo.codigo,
                errInfo.messages,
                body
            )
        }

        const expiresAt = parseAbcExpiration(loginData.expiracion)
        this.token = loginData.token
        this.tokenExpiresAt = expiresAt

        // Cacheamos token encriptado en bóveda si el cliente está ligado a una tienda
        if (this.storeId) {
            try {
                const supabaseAdmin = getSupabaseAdmin()
                await supabaseAdmin
                    .from('store_fiscal_configs')
                    .update({
                        cached_token_encrypted: encrypt(loginData.token),
                        token_expires_at: expiresAt.toISOString(),
                        updated_at: new Date().toISOString(),
                    })
                    .eq('store_id', this.storeId)
            } catch (cacheErr) {
                console.error('[ABC CLIENT] Fallo no crítico guardando caché de token:', cacheErr)
            }
        }

        return { token: loginData.token, expiresAt }
    }

    /**
     * Ejecuta un endpoint autenticado con reintento automático único si recibe HTTP 401.
     */
    private async requestWithAuth(
        path: string,
        payload: unknown
    ): Promise<{ status: number; body: any }> {
        const { token } = await this.login(false)
        let res = await rawAbcFetch(this.environment, path, payload, token)

        if (res.status === 401) {
            const refreshed = await this.login(true)
            res = await rawAbcFetch(this.environment, path, payload, refreshed.token)
        }

        return { status: res.status, body: res.body }
    }

    /**
     * POST /ultimos_documentos — Solo lectura (0 consumo de números de control).
     * Ideal para probar conexión, detectar series activas y sincronizar correlativos.
     */
    async getLastDocuments(filters?: {
        serie?: string
        tipo_documento?: AbcDocumentType
    }): Promise<AbcLastDocumentsResponse> {
        const bodyPayload: Record<string, string> = {}
        if (filters?.serie !== undefined) bodyPayload.serie = filters.serie
        if (filters?.tipo_documento) bodyPayload.tipo_documento = filters.tipo_documento

        const { status, body } = await this.requestWithAuth('/ultimos_documentos', bodyPayload)

        if (status === 400 || status === 401 || status >= 500) {
            const errInfo = extractAbcErrorInfo(body, status)
            throw new AbcDigitalApiError(errInfo.mensaje, status, errInfo.codigo, errInfo.messages, body)
        }

        return {
            codigo: Number(body?.codigo ?? status),
            mensaje: String(body?.mensaje ?? ''),
            imprenta: body?.imprenta,
            series: Array.isArray(body?.series) ? body.series : [],
        }
    }

    /**
     * POST /emision — Emite Factura (01), Nota de Crédito (02), etc.
     * Maneja explícitamente HTTP 200 (éxito), HTTP 201 (duplicado), HTTP 203 (rechazo validación).
     */
    async emitDocument(payload: AbcDocumentoElectronicoPayload): Promise<AbcEmissionResponse> {
        const { status, body } = await this.requestWithAuth('/emision', payload)

        if (status === 200 && body?.documento) {
            return {
                httpStatus: 200,
                ok: true,
                isDuplicate: false,
                isValidationRejected: false,
                codigo: Number(body.codigo ?? 200),
                mensaje: String(body.mensaje ?? 'Emisión Exitosa'),
                errorMessages: [],
                documento: body.documento as AbcDocumentResult,
                raw: body,
            }
        }

        const errInfo = extractAbcErrorInfo(body, status)
        const isDuplicate = status === 201 || errInfo.codigo === 201
        const isValidationRejected = status === 203 || status === 400

        return {
            httpStatus: status,
            ok: false,
            isDuplicate,
            isValidationRejected,
            codigo: errInfo.codigo,
            mensaje: errInfo.mensaje,
            errorMessages: errInfo.messages,
            raw: body,
        }
    }

    /**
     * POST /estado_transaccion — Reconciliación ante timeouts o HTTP 201 duplicado.
     */
    async getTransactionStatus(params: {
        serie: string
        tipo_documento: AbcDocumentType
        transaccion_id: string
    }): Promise<{
        found: boolean
        documento?: AbcDocumentResult
        codigo: number
        mensaje: string
        raw: unknown
    }> {
        const { status, body } = await this.requestWithAuth('/estado_transaccion', {
            serie: params.serie ?? '',
            tipo_documento: params.tipo_documento,
            transaccion_id: params.transaccion_id,
        })

        if (status === 200) {
            const entry = Array.isArray(body) ? body[0] : body
            if (entry?.codigo === 200 && entry?.documento) {
                return {
                    found: true,
                    documento: entry.documento as AbcDocumentResult,
                    codigo: 200,
                    mensaje: String(entry.mensaje ?? 'Emision Exitosa'),
                    raw: body,
                }
            }
        }

        const errInfo = extractAbcErrorInfo(Array.isArray(body) ? body[0] : body, status)
        return {
            found: false,
            codigo: errInfo.codigo,
            mensaje: errInfo.mensaje,
            raw: body,
        }
    }

    /**
     * POST /estado_documento — Consulta un documento emitido por número interno.
     */
    async getDocumentStatus(params: {
        serie?: string
        tipo_documento: AbcDocumentType
        numero_documento: string
    }): Promise<{
        found: boolean
        documento?: AbcDocumentResult
        codigo: number
        mensaje: string
        raw: unknown
    }> {
        const { status, body } = await this.requestWithAuth('/estado_documento', {
            serie: params.serie ?? '',
            tipo_documento: params.tipo_documento,
            numero_documento: params.numero_documento,
        })

        if (status === 200) {
            const entry = Array.isArray(body) ? body[0] : body
            if (entry?.codigo === 200 && entry?.documento) {
                return {
                    found: true,
                    documento: entry.documento as AbcDocumentResult,
                    codigo: 200,
                    mensaje: String(entry.mensaje ?? 'Emision Exitosa'),
                    raw: body,
                }
            }
        }

        const errInfo = extractAbcErrorInfo(Array.isArray(body) ? body[0] : body, status)
        return {
            found: false,
            codigo: errInfo.codigo,
            mensaje: errInfo.mensaje,
            raw: body,
        }
    }

    /**
     * POST /anular — Anulación técnica del documento (serie máx 2 chars, motivo máx 50 chars).
     */
    async voidDocument(payload: AbcVoidPayload): Promise<{
        ok: boolean
        codigo: number
        mensaje: string
        errorMessages: string[]
        raw: unknown
    }> {
        const sanitizedPayload: AbcVoidPayload = {
            ...payload,
            serie: (payload.serie || '').slice(0, 2),
            motivo_anulacion: payload.motivo_anulacion.trim().slice(0, 50),
        }

        const { status, body } = await this.requestWithAuth('/anular', sanitizedPayload)

        if (status === 200 && (body?.codigo === 200 || !body?.error)) {
            return {
                ok: true,
                codigo: Number(body?.codigo ?? 200),
                mensaje: String(body?.mensaje ?? 'Documento anulado exitosamente'),
                errorMessages: [],
                raw: body,
            }
        }

        console.warn('[ABC VOID REJECTED]', { status, body, payload: sanitizedPayload })
        const errInfo = extractAbcErrorInfo(body, status)
        return {
            ok: false,
            codigo: errInfo.codigo,
            mensaje: errInfo.mensaje,
            errorMessages: errInfo.messages,
            raw: body,
        }
    }

    /**
     * POST /obtener_documento — Descarga el PDF oficial en Base64 usando numero_control_dig.
     */
    async getDocumentPdfBase64(numeroControlDigital: string): Promise<string> {
        const { status, body } = await this.requestWithAuth('/obtener_documento', {
            numero_control_digital: numeroControlDigital,
        })

        if (status === 200 && typeof body?.pdfbase64 === 'string' && body.pdfbase64.length > 0) {
            return body.pdfbase64
        }

        const errInfo = extractAbcErrorInfo(body, status)
        throw new AbcDigitalApiError(
            `No se pudo descargar el PDF del documento ${numeroControlDigital}: ${errInfo.mensaje}`,
            status,
            errInfo.codigo,
            errInfo.messages,
            body
        )
    }
}
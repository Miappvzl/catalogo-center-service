// app/api/admin/fiscal/config/route.ts
// API segura para leer (sin secretos) y actualizar la bóveda fiscal del comercio autenticado

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import { decrypt, encrypt } from '@/utils/crypto'
import { isFiscalAddonOperational } from '@/lib/fiscal/service'
import type {
  FiscalEmissionMode,
  FiscalEnvironment,
  FiscalPrimaryCurrency,
  StoreFiscalConfigRow,
} from '@/lib/fiscal/types'

function maskUsername(encryptedUsername?: string | null): string | null {
  if (!encryptedUsername) return null
  try {
    const plain = decrypt(encryptedUsername)
    if (plain.length <= 4) return '••••'
    return `${plain.slice(0, 2)}••••${plain.slice(-2)}`
  } catch {
    return '••••'
  }
}

function serializeSafeConfig(row: StoreFiscalConfigRow | null) {
  if (!row) {
    return {
      exists: false,
      addon_status: 'inactive' as const,
      addon_activated_at: null,
      addon_expires_at: null,
      addon_custom_price_usd: null,
      is_addon_operational: false,
      control_numbers_total: Number((row as any)?.control_numbers_total ?? 0),
      provider: 'abc_digital' as const,
      environment: 'sandbox' as FiscalEnvironment,
      is_enabled: false,
      has_credentials: false,
      masked_username: null,
      serie: '',
      sucursal: '',
      use_auto_numbering: false,
      next_invoice_number: 1,
      next_credit_note_number: 1,
      default_currency: 'VES' as FiscalPrimaryCurrency,
      regimen_esp_tributacion: '',
      notify_customer_email: true,
      emission_mode: 'manual' as FiscalEmissionMode,
      igtf_enabled: false,
      default_seller_code: '01',
      default_seller_name: 'CAJERO',
      last_connection_test_at: null,
      last_connection_status: null,
      detected_series: [] as Array<{ serie: string; activa: boolean }>,
    }
  }

  return {
    exists: true,
    addon_status: row.addon_status,
    addon_activated_at: row.addon_activated_at,
    addon_expires_at: row.addon_expires_at,
    addon_custom_price_usd: row.addon_custom_price_usd,
    control_numbers_total: Number((row as any)?.control_numbers_total ?? 0),
    is_addon_operational: isFiscalAddonOperational(row),
    provider: row.provider,
    environment: row.environment,
    is_enabled: row.is_enabled,
    has_credentials: Boolean(row.api_username_encrypted && row.api_password_encrypted),
    masked_username: maskUsername(row.api_username_encrypted),
    serie: row.serie || '',
    sucursal: row.sucursal || '',
    use_auto_numbering: row.use_auto_numbering,
    next_invoice_number: Number(row.next_invoice_number || 1),
    next_credit_note_number: Number(row.next_credit_note_number || 1),
    default_currency: row.default_currency,
    regimen_esp_tributacion: row.regimen_esp_tributacion || '',
    notify_customer_email: row.notify_customer_email,
    emission_mode: row.emission_mode,
    igtf_enabled: row.igtf_enabled,
    default_seller_code: row.default_seller_code || '01',
    default_seller_name: row.default_seller_name || 'CAJERO',
    last_connection_test_at: row.last_connection_test_at,
    last_connection_status: row.last_connection_status,
    detected_series: Array.isArray(row.detected_series) ? row.detected_series : [],
  }
}

async function resolveOwnedStore(storeId?: string | null) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'No autorizado', status: 401 as const }

  let query = supabase
    .from('stores')
    .select('id, name, slug, legal_name, legal_id, fiscal_address, fiscal_profile, default_tax_percentage, logo_url')
    .eq('user_id', user.id)

  if (storeId) {
    query = query.eq('id', storeId)
  }

  const { data: store } = await query.single()
  if (!store) return { error: 'Acceso denegado a esta tienda', status: 403 as const }

  return { user, store }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const storeId = searchParams.get('storeId')

    const auth = await resolveOwnedStore(storeId)
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data: configRow } = await supabaseAdmin
      .from('store_fiscal_configs')
      .select('*')
      .eq('store_id', auth.store.id)
      .maybeSingle()

      const { count: usedControlCount } = await supabaseAdmin
      .from('fiscal_documents')
      .select('id', { count: 'exact', head: true })
      .eq('store_id', auth.store.id)
      .eq('environment', (configRow as any)?.environment || 'sandbox')
      .in('status', ['issued', 'voided'])

    return NextResponse.json({
      store: auth.store,
      config: {
        ...serializeSafeConfig((configRow as StoreFiscalConfigRow | null) ?? null),
        control_numbers_used: Number(usedControlCount || 0),
      },
    })

    return NextResponse.json({
      store: auth.store,
      config: serializeSafeConfig((configRow as StoreFiscalConfigRow | null) ?? null),
    })
  } catch (err: any) {
    console.error('[FISCAL CONFIG GET ERROR]', err)
    return NextResponse.json({ error: 'Error cargando configuración fiscal.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const auth = await resolveOwnedStore(body.storeId)
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data: existingRow } = await supabaseAdmin
      .from('store_fiscal_configs')
      .select('*')
      .eq('store_id', auth.store.id)
      .maybeSingle()

    const existing = (existingRow as StoreFiscalConfigRow | null) ?? null
    const addonOperational = isFiscalAddonOperational(existing)

    if (!addonOperational) {
      return NextResponse.json(
        {
          error:
            'El Add-on de Facturación Digital no está activo en esta tienda. Solicita su activación primero.',
        },
        { status: 403 }
      )
    }

    const environment: FiscalEnvironment =
      body.environment === 'production' ? 'production' : 'sandbox'
    const defaultCurrency: FiscalPrimaryCurrency =
      body.default_currency === 'USD' ? 'USD' : 'VES'
    const emissionMode: FiscalEmissionMode =
      body.emission_mode === 'on_paid' || body.emission_mode === 'on_pos'
        ? body.emission_mode
        : 'manual'

    const serie = String(body.serie ?? existing?.serie ?? '').trim().slice(0, 10)
    const sucursal = String(body.sucursal ?? existing?.sucursal ?? '').trim().slice(0, 10)
    const regimen = String(body.regimen_esp_tributacion ?? '').trim().slice(0, 55) || null

    const newUsername = typeof body.apiUsername === 'string' ? body.apiUsername.trim() : ''
    const newPassword = typeof body.apiPassword === 'string' ? body.apiPassword.trim() : ''
    const credentialsChanged = Boolean(newUsername || newPassword || environment !== existing?.environment)

    const finalUsernameEncrypted = newUsername
      ? encrypt(newUsername)
      : existing?.api_username_encrypted || null
    const finalPasswordEncrypted = newPassword
      ? encrypt(newPassword)
      : existing?.api_password_encrypted || null

    const hasCredentials = Boolean(finalUsernameEncrypted && finalPasswordEncrypted)
    const requestedEnabled = Boolean(body.is_enabled)
    const effectiveEnabled = requestedEnabled && hasCredentials

    const updatePayload: Record<string, unknown> = {
      environment,
      is_enabled: effectiveEnabled,
      api_username_encrypted: finalUsernameEncrypted,
      api_password_encrypted: finalPasswordEncrypted,
      serie,
      sucursal,
      use_auto_numbering:
        typeof body.use_auto_numbering === 'boolean'
          ? body.use_auto_numbering
          : existing?.use_auto_numbering ?? false,
      next_invoice_number: Math.max(1, Number(body.next_invoice_number ?? existing?.next_invoice_number ?? 1)),
      control_numbers_total: Math.max(
        0,
        Number(body.control_numbers_total ?? (existing as any)?.control_numbers_total ?? 100)
      ),
      next_credit_note_number: Math.max(
        1,
        Number(body.next_credit_note_number ?? existing?.next_credit_note_number ?? 1)
      ),
      default_currency: defaultCurrency,
      regimen_esp_tributacion: regimen,
      notify_customer_email:
        typeof body.notify_customer_email === 'boolean'
          ? body.notify_customer_email
          : existing?.notify_customer_email ?? true,
      emission_mode: emissionMode,
      igtf_enabled:
        auth.store.fiscal_profile === 'special'
          ? Boolean(body.igtf_enabled ?? existing?.igtf_enabled ?? true)
          : false,
      default_seller_code: String(body.default_seller_code || existing?.default_seller_code || '01')
        .trim()
        .slice(0, 20),
      default_seller_name: String(body.default_seller_name || existing?.default_seller_name || 'CAJERO')
        .trim()
        .slice(0, 20),
      updated_at: new Date().toISOString(),
    }

    // Si cambiaron credenciales o entorno, invalidamos el token cacheado
    if (credentialsChanged) {
      updatePayload.cached_token_encrypted = null
      updatePayload.token_expires_at = null
    }

    const { data: savedRow, error: saveErr } = await supabaseAdmin
      .from('store_fiscal_configs')
      .update(updatePayload)
      .eq('store_id', auth.store.id)
      .select('*')
      .single()

    if (saveErr || !savedRow) {
      throw saveErr || new Error('No se pudo guardar la configuración fiscal.')
    }

    const effectiveIgtfActive =
      effectiveEnabled &&
      addonOperational &&
      auth.store.fiscal_profile === 'special' &&
      Boolean(updatePayload.igtf_enabled)

    // Sincronizar banderas livianas en stores para Checkout y POS a 120 FPS
    await supabaseAdmin
      .from('stores')
      .update({
        digital_invoicing_active: effectiveEnabled && addonOperational,
        igtf_active: effectiveIgtfActive,
      })
      .eq('id', auth.store.id)

    return NextResponse.json({
      success: true,
      config: serializeSafeConfig(savedRow as StoreFiscalConfigRow),
    })
  } catch (err: any) {
    console.error('[FISCAL CONFIG POST ERROR]', err)
    return NextResponse.json(
      { error: err?.message || 'Error guardando configuración fiscal.' },
      { status: 500 }
    )
  }
}
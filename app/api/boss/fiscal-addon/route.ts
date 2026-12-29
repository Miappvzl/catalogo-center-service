// app/api/boss/fiscal-addon/route.ts
// Control exclusivo SuperAdmin (/boss) para activar, otorgar prueba o suspender
// el Add-on de Facturación Digital SENIAT por tienda

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import type { FiscalAddonStatus } from '@/lib/fiscal/types'

const ADMIN_EMAIL = 'quanzosinc@gmail.com'

async function verifyBoss() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user || user.email !== ADMIN_EMAIL) {
    return null
  }
  return user
}

export async function GET() {
  const boss = await verifyBoss()
  if (!boss) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAdmin
    .from('store_fiscal_configs')
    .select(
      'store_id, addon_status, addon_activated_at, addon_expires_at, addon_custom_price_usd, environment, is_enabled, last_connection_status, api_username_encrypted'
    )

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const byStoreId: Record<
    string,
    {
      addon_status: FiscalAddonStatus
      addon_activated_at: string | null
      addon_expires_at: string | null
      addon_custom_price_usd: number | null
      environment: 'sandbox' | 'production'
      is_enabled: boolean
      has_credentials: boolean
      last_connection_status: string | null
    }
  > = {}

  for (const row of data || []) {
    byStoreId[row.store_id] = {
      addon_status: row.addon_status,
      addon_activated_at: row.addon_activated_at,
      addon_expires_at: row.addon_expires_at,
      addon_custom_price_usd: row.addon_custom_price_usd,
      environment: row.environment,
      is_enabled: row.is_enabled,
      has_credentials: Boolean(row.api_username_encrypted),
      last_connection_status: row.last_connection_status,
    }
  }

  return NextResponse.json({ configs: byStoreId })
}

export async function POST(req: Request) {
  try {
    const boss = await verifyBoss()
    if (!boss) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

    const body = await req.json()
    const storeId = String(body.storeId || '').trim()
    const action = body.action as 'activate' | 'trial' | 'suspend'
    const days = Math.max(1, Number(body.days || (action === 'trial' ? 7 : 30)))
    const customPriceUsd =
      body.customPriceUsd !== undefined && body.customPriceUsd !== '' && body.customPriceUsd !== null
        ? Number(body.customPriceUsd)
        : null

    if (!storeId || !['activate', 'trial', 'suspend'].includes(action)) {
      return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data: existing } = await supabaseAdmin
      .from('store_fiscal_configs')
      .select('*')
      .eq('store_id', storeId)
      .maybeSingle()

    const now = new Date()
    const nowIso = now.toISOString()

    let nextStatus: FiscalAddonStatus = 'inactive'
    let nextExpiresAt: string | null = null

    if (action === 'activate' || action === 'trial') {
      nextStatus = action === 'trial' ? 'trial' : 'active'
      const currentExp = existing?.addon_expires_at ? new Date(existing.addon_expires_at) : null
      const baseDate = currentExp && currentExp > now ? currentExp : now
      nextExpiresAt = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
    } else {
      nextStatus = 'suspended'
      nextExpiresAt = nowIso
    }

    const upsertPayload: Record<string, unknown> = {
      store_id: storeId,
      addon_status: nextStatus,
      addon_activated_at: existing?.addon_activated_at || (action !== 'suspend' ? nowIso : null),
      addon_expires_at: nextExpiresAt,
      addon_custom_price_usd: customPriceUsd,
      updated_at: nowIso,
    }

    if (action === 'suspend') {
      upsertPayload.is_enabled = false
    }

    const { data: saved, error: upsertErr } = await supabaseAdmin
      .from('store_fiscal_configs')
      .upsert(upsertPayload, { onConflict: 'store_id' })
      .select('*')
      .single()

    if (upsertErr || !saved) {
      throw upsertErr || new Error('No se pudo actualizar el Add-on fiscal.')
    }

    // Sincroniza la bandera pública en stores (solo activa si tiene Add-on + credenciales + enabled)
    const shouldBePubliclyActive =
      (nextStatus === 'active' || nextStatus === 'trial') &&
      Boolean(saved.is_enabled) &&
      Boolean(saved.api_username_encrypted && saved.api_password_encrypted)

  await supabaseAdmin
      .from('stores')
      .update({
        digital_invoicing_active: shouldBePubliclyActive,
        ...(shouldBePubliclyActive ? {} : { igtf_active: false }),
      })
      .eq('id', storeId)

    return NextResponse.json({
      success: true,
      config: {
        addon_status: saved.addon_status,
        addon_activated_at: saved.addon_activated_at,
        addon_expires_at: saved.addon_expires_at,
        addon_custom_price_usd: saved.addon_custom_price_usd,
        environment: saved.environment,
        is_enabled: saved.is_enabled,
        has_credentials: Boolean(saved.api_username_encrypted),
        last_connection_status: saved.last_connection_status,
      },
    })
  } catch (err: any) {
    console.error('[BOSS FISCAL ADDON ERROR]', err)
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status: 500 })
  }
}
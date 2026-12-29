// app/api/admin/fiscal/test-connection/route.ts
// Prueba en vivo de credenciales ABC Digital (/login + /ultimos_documentos)
// 100% solo lectura: consume 0 números de control y detecta series activas

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import { decrypt } from '@/utils/crypto'
import { isFiscalAddonOperational, testFiscalCredentials } from '@/lib/fiscal/service'
import { AbcDigitalApiError } from '@/lib/fiscal/abc-client'
import type { FiscalEnvironment, StoreFiscalConfigRow } from '@/lib/fiscal/types'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    let storeQuery = supabase.from('stores').select('id').eq('user_id', user.id)
    if (body.storeId) storeQuery = storeQuery.eq('id', body.storeId)
    const { data: store } = await storeQuery.single()

    if (!store) return NextResponse.json({ error: 'Acceso denegado a esta tienda' }, { status: 403 })

    const supabaseAdmin = getSupabaseAdmin()
    const { data: configRow } = await supabaseAdmin
      .from('store_fiscal_configs')
      .select('*')
      .eq('store_id', store.id)
      .maybeSingle()

    const config = (configRow as StoreFiscalConfigRow | null) ?? null
    if (!isFiscalAddonOperational(config)) {
      return NextResponse.json(
        { error: 'Activa primero el Add-on de Facturación Digital para probar la conexión.' },
        { status: 403 }
      )
    }

    const environment: FiscalEnvironment =
      body.environment === 'production' || body.environment === 'sandbox'
        ? body.environment
        : config?.environment || 'sandbox'

    let username = typeof body.apiUsername === 'string' ? body.apiUsername.trim() : ''
    let password = typeof body.apiPassword === 'string' ? body.apiPassword.trim() : ''

    // Si el usuario no re-escribió las claves en el formulario, probamos las guardadas en bóveda
    if (!username && config?.api_username_encrypted) {
      username = decrypt(config.api_username_encrypted)
    }
    if (!password && config?.api_password_encrypted) {
      password = decrypt(config.api_password_encrypted)
    }

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Ingresa el usuario y clave de emisión de ABC Digital para probar la conexión.' },
        { status: 400 }
      )
    }

    const result = await testFiscalCredentials({
      environment,
      username,
      password,
      storeId: store.id,
    })

    return NextResponse.json({
      ...result,
      environment,
      controlNumbersConsumed: 0,
    })
  } catch (err: any) {
    if (err instanceof AbcDigitalApiError) {
      return NextResponse.json(
        {
          ok: false,
          error: err.message,
          apiCode: err.apiCode,
          details: err.details,
        },
        { status: 422 }
      )
    }

    console.error('[FISCAL TEST CONNECTION ERROR]', err)
    return NextResponse.json(
      { ok: false, error: err?.message || 'Error probando conexión con ABC Digital.' },
      { status: 500 }
    )
  }
}
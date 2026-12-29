// app/api/admin/fiscal/void/route.ts
// Anulación técnica vía POST /anular (solo cuando aplica por ventana de imprenta)

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { voidFiscalDocument } from '@/lib/fiscal/service'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { storeId, fiscalDocumentId, reason } = body

    if (!storeId || !fiscalDocumentId || !reason || String(reason).trim().length < 3) {
      return NextResponse.json(
        { error: 'storeId, fiscalDocumentId y un motivo válido son obligatorios.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const { data: store } = await supabase
      .from('stores')
      .select('id')
      .eq('id', storeId)
      .eq('user_id', user.id)
      .single()

    if (!store) return NextResponse.json({ error: 'Acceso denegado a esta tienda' }, { status: 403 })

    const result = await voidFiscalDocument({
      storeId,
      fiscalDocumentId,
      reason: String(reason).trim(),
    })

    if (!result.success) {
      return NextResponse.json(result, { status: 422 })
    }

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[FISCAL VOID ERROR]', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Error al anular documento fiscal.' },
      { status: 500 }
    )
  }
}
// app/api/admin/fiscal/credit-note/route.ts
// Emite una Nota de Crédito (tipo "02") total o parcial vinculada a una Factura (01) emitida

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { emitCreditNoteForDocument } from '@/lib/fiscal/service'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { storeId, originalDocumentId, reason, partialItems } = body

    if (!storeId || !originalDocumentId) {
      return NextResponse.json(
        { error: 'storeId y originalDocumentId son obligatorios.' },
        { status: 400 }
      )
    }

    if (!reason || String(reason).trim().length < 3) {
      return NextResponse.json(
        { error: 'Debes indicar un motivo fiscal válido para la Nota de Crédito.' },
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

    const result = await emitCreditNoteForDocument({
      storeId,
      originalDocumentId,
      reason: String(reason).trim(),
      partialItems: Array.isArray(partialItems) ? partialItems : undefined,
    })

    if (!result.success) {
      return NextResponse.json(result, { status: 422 })
    }

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[FISCAL CREDIT NOTE ERROR]', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Error al emitir la Nota de Crédito.' },
      { status: 500 }
    )
  }
}
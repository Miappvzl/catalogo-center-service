// app/api/admin/fiscal/preview/route.ts
// Previsualización y validación local pre-vuelo de una Factura (01) antes de timbrar
// 0 llamadas a ABC Digital · 0 números de control consumidos

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { previewInvoiceForOrder } from '@/lib/fiscal/service'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { storeId, orderId, buyerOverride } = body

    if (!storeId || !orderId) {
      return NextResponse.json({ error: 'storeId y orderId son obligatorios.' }, { status: 400 })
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

    const preview = await previewInvoiceForOrder({
      storeId,
      orderId,
      buyerOverride,
    })

    return NextResponse.json({
      ok: true,
      ...preview,
    })
  } catch (err: any) {
    console.error('[FISCAL PREVIEW ERROR]', err)
    return NextResponse.json(
      { ok: false, error: err?.message || 'No se pudo previsualizar la factura.' },
      { status: 400 }
    )
  }
}
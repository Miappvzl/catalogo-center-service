// app/api/admin/fiscal/emit/route.ts
// Emite una Factura Fiscal Digital (tipo "01") vía ABC Digital Printing
// Protegido con idempotencia en DB, reconciliación HTTP 201 y sincronización de datos del comprador

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import { emitInvoiceForOrder } from '@/lib/fiscal/service'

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

    // Si el comercio corrigió RIF, dirección o correo en el Drawer de Pre-Emisión, lo persistimos en la orden
    if (buyerOverride && typeof buyerOverride === 'object') {
      const orderPatch: Record<string, unknown> = {}
      if (buyerOverride.idType && buyerOverride.idNumber) {
        const cleanDigits = String(buyerOverride.idNumber).replace(/\D/g, '')
        if (cleanDigits.length >= 5) {
          orderPatch.customer_dni = `${buyerOverride.idType}-${cleanDigits}`
        }
      }
      if (typeof buyerOverride.address === 'string' && buyerOverride.address.trim()) {
        orderPatch.customer_address = buyerOverride.address.trim()
      }
      if (typeof buyerOverride.email === 'string' && buyerOverride.email.trim()) {
        orderPatch.customer_email = buyerOverride.email.trim().toLowerCase()
      }

      if (Object.keys(orderPatch).length > 0) {
        const supabaseAdmin = getSupabaseAdmin()
        await supabaseAdmin
          .from('orders')
          .update(orderPatch)
          .eq('id', orderId)
          .eq('store_id', storeId)
      }
    }

    const result = await emitInvoiceForOrder({
      storeId,
      orderId,
      buyerOverride,
    })

    if (!result.success) {
      return NextResponse.json(result, { status: 422 })
    }

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[FISCAL EMIT ERROR]', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Error inesperado al emitir factura.' },
      { status: 500 }
    )
  }
}
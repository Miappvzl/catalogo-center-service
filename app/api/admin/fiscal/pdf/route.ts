// app/api/admin/fiscal/pdf/route.ts
// Descarga segura del PDF oficial desde ABC Digital (/obtener_documento)
// Accesible tanto por el comercio emisor (/admin) como por el comprador dueño del pedido (/passport)

import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabaseServer'
import { getSupabaseAdmin } from '@/utils/supabaseAdmin'
import { getFiscalDocumentPdfBuffer } from '@/lib/fiscal/service'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const fiscalDocumentId = searchParams.get('id')
    const download = searchParams.get('download') === '1'

    if (!fiscalDocumentId) {
      return NextResponse.json({ error: 'Falta parámetro id del documento fiscal.' }, { status: 400 })
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const supabaseAdmin = getSupabaseAdmin()
    const { data: doc, error: docErr } = await supabaseAdmin
      .from('fiscal_documents')
      .select('id, store_id, order_id, status')
      .eq('id', fiscalDocumentId)
      .single()

    if (docErr || !doc) {
      return NextResponse.json({ error: 'Documento fiscal no encontrado.' }, { status: 404 })
    }

    // Verificar si el usuario autenticado es dueño de la tienda O cliente propietario del pedido
    const [storeOwnerRes, customerOrderRes] = await Promise.all([
      supabaseAdmin
        .from('stores')
        .select('id')
        .eq('id', doc.store_id)
        .eq('user_id', user.id)
        .maybeSingle(),
      doc.order_id
        ? supabaseAdmin
            .from('orders')
            .select('id')
            .eq('id', doc.order_id)
            .eq('customer_id', user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    const isOwner = Boolean(storeOwnerRes.data)
    const isBuyer = Boolean(customerOrderRes.data)

    if (!isOwner && !isBuyer) {
      return NextResponse.json({ error: 'Sin permisos para descargar este documento.' }, { status: 403 })
    }

    const { buffer, filename } = await getFiscalDocumentPdfBuffer({
      storeId: doc.store_id,
      fiscalDocumentId: doc.id,
    })

    const disposition = download ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': disposition,
        'Cache-Control': 'private, max-age=300',
      },
    })
  } catch (err: any) {
    console.error('[FISCAL PDF ERROR]', err)
    return NextResponse.json(
      { error: err?.message || 'No se pudo descargar el PDF oficial.' },
      { status: 500 }
    )
  }
}
// lib/fiscal/validator.ts
// Validador Pre-Vuelo local para payloads de ABC Digital Printing v1.9.2
// Detecta errores de formato, catálogos o cuadre aritmético en <1ms antes de consumir red.

import type { AbcDocumentoElectronicoPayload } from './types'

const DATE_REGEX = /^\d{2}\/\d{2}\/\d{4}$/
const TIME_12H_REGEX = /^(0[0-9]|1[0-2]):[0-5]\d:[0-5]\d\s(am|pm)$/i
const VALID_ID_TYPES = new Set(['V', 'J', 'E', 'P', 'G', 'C'])
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface FiscalValidationResult {
  valid: boolean
  errors: string[]
}

export function validateAbcDocumentPayload(
  payload: AbcDocumentoElectronicoPayload,
  options: { useAutoNumbering: boolean }
): FiscalValidationResult {
  const errors: string[] = []
  const doc = payload?.documento_electronico

  if (!doc || !doc.encabezado) {
    return { valid: false, errors: ['Estructura documento_electronico o encabezado ausente.'] }
  }

  const { identificacion_documento: idDoc, comprador, totales, totales_otra_moneda: other } = doc.encabezado
  const items = doc.detalles_items || []

  // 1. Identificación del documento
  if (!idDoc?.tipo_documento || !['01', '02', '03'].includes(idDoc.tipo_documento)) {
    errors.push('Tipo de documento fiscal inválido (Catálogo 1).')
  }
  if (!DATE_REGEX.test(idDoc?.fecha_emision || '')) {
    errors.push('La fecha de emisión debe tener formato DD/MM/AAAA.')
  }
  if (!TIME_12H_REGEX.test(idDoc?.hora_emision || '')) {
    errors.push('La hora de emisión debe tener formato 12 horas (hh:mm:ss am/pm).')
  }
  if (options.useAutoNumbering) {
    if (!idDoc?.transaccion_id || idDoc.transaccion_id.length > 50) {
      errors.push('transaccion_id es obligatorio (máx. 50 caracteres) con numeración automática.')
    }
  } else if (!idDoc?.numero_documento) {
    errors.push('numero_documento es obligatorio cuando la numeración automática está desactivada.')
  }

  // Notas de Crédito / Débito obligan referencia de factura afectada
  if (idDoc?.tipo_documento === '02' || idDoc?.tipo_documento === '03') {
    if (!idDoc.numero_factura_afectada) {
      errors.push('Falta el número de control de la factura afectada para emitir la nota.')
    }
    if (!DATE_REGEX.test(idDoc.fecha_factura_afectada || '')) {
      errors.push('Falta la fecha válida (DD/MM/AAAA) de la factura afectada.')
    }
    if (!idDoc.monto_factura_afectada || Number(idDoc.monto_factura_afectada) <= 0) {
      errors.push('El monto de la factura afectada debe ser mayor a 0.00.')
    }
  }

  // 2. Comprador (Obligatorio por SENIAT)
  if (!comprador) {
    errors.push('Faltan los datos del comprador.')
  } else {
    if (!VALID_ID_TYPES.has(comprador.tipo_identificacion)) {
      errors.push('Tipo de identificación del comprador inválido (debe ser V, J, E, P, G o C).')
    }
    if (!/^\d{5,12}$/.test(comprador.numero_identificacion || '')) {
      errors.push('La Cédula o RIF del comprador debe tener entre 5 y 12 dígitos numéricos.')
    }
    if (!comprador.razon_social || comprador.razon_social.trim().length < 2) {
      errors.push('El nombre o razón social del comprador es obligatorio.')
    }
    if (!comprador.direccion || comprador.direccion.trim().length < 3) {
      errors.push('La dirección fiscal del comprador es obligatoria.')
    }
    if (comprador.notificar === 'SI') {
      const firstEmail = comprador.correos?.[0] || ''
      if (!EMAIL_REGEX.test(firstEmail)) {
        errors.push('Se activó notificación por correo, pero el correo del comprador es inválido.')
      }
    }
  }

  // 3. Ítems
  if (items.length === 0) {
    errors.push('El documento debe incluir al menos un artículo o servicio.')
  } else {
    let sumPrecioItems = 0
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      if (!it.codigo || it.codigo.length > 30) {
        errors.push(`Ítem #${i + 1}: código/SKU obligatorio (máx. 30 caracteres).`)
      }
      if (!it.descripcion || it.descripcion.length < 2) {
        errors.push(`Ítem #${i + 1}: descripción demasiado corta.`)
      }
      if (Number(it.cantidad) <= 0) {
        errors.push(`Ítem #${i + 1}: cantidad debe ser mayor a 0.`)
      }
      const pi = Number(it.precio_item)
      const desc = Number(it.descuento_monto || 0)
      if (pi < 0 || (pi === 0 && desc <= 0)) {
        errors.push(`Ítem #${i + 1}: precio_item inválido (solo puede ser 0.00 si tiene descuento).`)
      }
      sumPrecioItems += pi
    }

    if (sumPrecioItems <= 0) {
      errors.push('El documento no puede tener un monto total igual a 0.00.')
    }
  }

  // 4. Totales y Cuadre Aritmético
  if (!totales) {
    errors.push('Falta el bloque de totales del documento.')
  } else {
    const grav = Number(totales.monto_gravado_total || 0)
    const exen = Number(totales.monto_exento_total || 0)
    const sub = Number(totales.subtotal || 0)
    const iva = Number(totales.total_iva || 0)
    const conIva = Number(totales.monto_total_con_iva || 0)

    if (Math.abs(grav + exen - sub) > 0.01) {
      errors.push('Descuadre interno: subtotal no coincide con gravado + exento.')
    }
    if (Math.abs(sub + iva - conIva) > 0.01) {
      errors.push('Descuadre interno: monto_total_con_iva no coincide con subtotal + total_iva.')
    }
    if (!Array.isArray(totales.formas_pago) || totales.formas_pago.length === 0) {
      errors.push('Debe incluirse al menos una forma de pago.')
    }
  }

  // 5. Moneda extranjera exige totales_otra_moneda en VES/VEF
  if (idDoc?.moneda && idDoc.moneda !== 'VES' && idDoc.moneda !== 'VEF') {
    if (!other) {
      errors.push('Un documento emitido en divisas requiere obligatoriamente totales_otra_moneda en VES.')
    } else if (other.moneda !== 'VES' && other.moneda !== 'VEF') {
      errors.push('totales_otra_moneda.moneda debe ser VES o VEF para documentos en divisas.')
    } else if (Number(other.tipo_cambio) <= 0) {
      errors.push('La tasa de cambio BCV debe ser mayor a 0.')
    }
  }

  return { valid: errors.length === 0, errors }
}
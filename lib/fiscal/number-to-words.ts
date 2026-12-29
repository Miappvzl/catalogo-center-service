// lib/fiscal/number-to-words.ts
// Conversor determinístico sin dependencias para monto_en_letras (SENIAT / ABC Digital)
// Máximo 255 caracteres. Soporta de 0.00 hasta 999,999,999.99

const UNITS = [
  '',
  'UN',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
] as const

const TEENS = [
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
] as const

const TWENTIES = [
  'VEINTE',
  'VEINTIÚN',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
] as const

const TENS = [
  '',
  'DIEZ',
  'VEINTE',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
] as const

const HUNDREDS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
] as const

function convertThreeDigits(num: number): string {
  const n = Math.floor(num) % 1000
  if (n === 0) return ''
  if (n === 100) return 'CIEN'

  const hundreds = Math.floor(n / 100)
  const remainder = n % 100
  const parts: string[] = []

  if (hundreds > 0) {
    parts.push(HUNDREDS[hundreds])
  }

  if (remainder > 0) {
    if (remainder < 10) {
      parts.push(UNITS[remainder])
    } else if (remainder < 20) {
      parts.push(TEENS[remainder - 10])
    } else if (remainder < 30) {
      parts.push(TWENTIES[remainder - 20])
    } else {
      const ten = Math.floor(remainder / 10)
      const unit = remainder % 10
      if (unit === 0) {
        parts.push(TENS[ten])
      } else {
        parts.push(`${TENS[ten]} Y ${UNITS[unit]}`)
      }
    }
  }

  return parts.join(' ')
}

function integerToSpanishWords(value: number): string {
  const n = Math.floor(Math.abs(value))
  if (n === 0) return 'CERO'

  const millions = Math.floor(n / 1_000_000)
  const thousands = Math.floor((n % 1_000_000) / 1_000)
  const rest = n % 1_000

  const segments: string[] = []

  if (millions > 0) {
    if (millions === 1) {
      segments.push('UN MILLÓN')
    } else {
      segments.push(`${convertThreeDigits(millions)} MILLONES`)
    }
  }

  if (thousands > 0) {
    if (thousands === 1) {
      segments.push('MIL')
    } else {
      segments.push(`${convertThreeDigits(thousands)} MIL`)
    }
  }

  if (rest > 0) {
    segments.push(convertThreeDigits(rest))
  }

  return segments.join(' ').trim()
}

export function amountToSpanishWords(
  amount: number,
  currency: 'VES' | 'VEF' | 'USD' | 'EUR' = 'VES'
): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0
  const roundedCents = Math.round(safe * 100)
  const integerPart = Math.floor(roundedCents / 100)
  const centsPart = roundedCents % 100

  const words = integerToSpanishWords(integerPart)
  const centsStr = String(centsPart).padStart(2, '0')
  const isExactMillion = integerPart >= 1_000_000 && integerPart % 1_000_000 === 0
  const dePrefix = isExactMillion ? 'DE ' : ''

  let currencyLabel: string
  if (currency === 'USD') {
    currencyLabel = integerPart === 1 ? 'DÓLAR' : `${dePrefix}DÓLARES`
  } else if (currency === 'EUR') {
    currencyLabel = integerPart === 1 ? 'EURO' : `${dePrefix}EUROS`
  } else {
    currencyLabel = integerPart === 1 ? 'BOLÍVAR' : `${dePrefix}BOLÍVARES`
  }

  const fullText = `${words} ${currencyLabel} CON ${centsStr}/100`
  return fullText.slice(0, 255)
}
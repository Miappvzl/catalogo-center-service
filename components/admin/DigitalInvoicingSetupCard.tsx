'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  FileCheck2,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowUpRight,
  RefreshCw,
  Save,
  Lock,
  Radio,
  Clock,
  Check,
  Copy,
  ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import { ABC_SPECIAL_TAX_REGIMES } from '@/lib/fiscal/types'
import { PREZISO_FISCAL_ADDON } from '@/lib/config/billing'

interface SafeFiscalConfig {
  exists: boolean
  addon_status: 'inactive' | 'trial' | 'active' | 'past_due' | 'suspended'
  addon_expires_at: string | null
  is_addon_operational: boolean
  environment: 'sandbox' | 'production'
  is_enabled: boolean
  has_credentials: boolean
  masked_username: string | null
  serie: string
  sucursal: string
  use_auto_numbering: boolean
  next_invoice_number: number
  next_credit_note_number: number
  default_currency: 'VES' | 'USD'
  regimen_esp_tributacion: string
  notify_customer_email: boolean
  emission_mode: 'manual' | 'on_paid' | 'on_pos'
  igtf_enabled: boolean
  default_seller_code: string
  default_seller_name: string
  last_connection_test_at: string | null
  last_connection_status: string | null
  detected_series: Array<{ serie: string; activa: boolean }>
}

const FlatSwitch = ({
  active,
  disabled = false,
  onClick,
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-10 h-5.5 rounded-full border flex items-center px-0.5 shrink-0 transition-colors duration-200 ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      } ${active
        ? 'bg-neutral-950 border-transparent justify-end'
        : 'bg-neutral-100 border-neutral-200/80 justify-start'
      }`}
  >
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className="w-4 h-4 rounded-full bg-white border border-neutral-200/40"
    />
  </button>
)

export default function DigitalInvoicingSetupCard({
  store,
  embeddedInFiscalPage = false,
}: {
  store: any
  embeddedInFiscalPage?: boolean
}) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [config, setConfig] = useState<SafeFiscalConfig | null>(null)

  // Credenciales nuevas (opcional si ya existen cifradas en bóveda)
  const [apiUsername, setApiUsername] = useState('')
  const [apiPassword, setApiPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [copiedTag, setCopiedTag] = useState(false)

  // Parámetros editables
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox')
  const [isEnabled, setIsEnabled] = useState(false)
  const [serie, setSerie] = useState('')
  const [sucursal, setSucursal] = useState('')
  const [useAutoNumbering, setUseAutoNumbering] = useState(false)
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState(1)
  const [nextCreditNoteNumber, setNextCreditNoteNumber] = useState(1)
  const [defaultCurrency, setDefaultCurrency] = useState<'VES' | 'USD'>('VES')
  const [emissionMode, setEmissionMode] = useState<'manual' | 'on_paid' | 'on_pos'>('manual')
  const [igtfEnabled, setIgtfEnabled] = useState(false)
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [regimenEsp, setRegimenEsp] = useState('')
  const [detectedSeries, setDetectedSeries] = useState<Array<{ serie: string; activa: boolean }>>([])
  const [controlNumbersTotal, setControlNumbersTotal] = useState(500)
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean
    message: string
    seriesCount?: number
  } | null>(null)

  const hydrateFromConfig = useCallback((cfg: SafeFiscalConfig) => {
    setConfig(cfg)
    setEnvironment(cfg.environment)
    setIsEnabled(cfg.is_enabled)
    setSerie(cfg.serie || '')
    setSucursal(cfg.sucursal || '')
    setUseAutoNumbering(cfg.use_auto_numbering)
    setNextInvoiceNumber(cfg.next_invoice_number || 1)
    setNextCreditNoteNumber(cfg.next_credit_note_number || 1)
    setDefaultCurrency(cfg.default_currency)
    setEmissionMode(cfg.emission_mode)
    setIgtfEnabled(cfg.igtf_enabled)
    setNotifyEmail(cfg.notify_customer_email)
    setRegimenEsp(cfg.regimen_esp_tributacion || '')
    setControlNumbersTotal(Number((cfg as any).control_numbers_total ?? 500))
    setDetectedSeries(cfg.detected_series || [])
  }, [])

  const fetchConfig = useCallback(async () => {
    if (!store?.id) return
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/fiscal/config?storeId=${store.id}`, {
        cache: 'no-store',
      })
      const data = await res.json()
      if (res.ok && data.config) {
        hydrateFromConfig(data.config)
      }
    } catch {
      toast.error('No se pudo cargar la configuración de Facturación Digital.')
    } finally {
      setLoading(false)
    }
  }, [store?.id, hydrateFromConfig])

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  const handleTestConnection = async () => {
    setTesting(true)
    setTestFeedback(null)
    try {
      const res = await fetch('/api/admin/fiscal/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: store.id,
          environment,
          apiUsername: apiUsername.trim() || undefined,
          apiPassword: apiPassword.trim() || undefined,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data.ok) {
        setTestFeedback({
          ok: false,
          message: data.error || 'No se pudo autenticar con ABC Digital Printing.',
        })
        toast.error(data.error || 'Conexión rechazada por ABC Digital')
        return
      }

      const foundSeries = Array.isArray(data.series)
        ? data.series.map((s: any) => ({ serie: String(s.serie ?? ''), activa: Boolean(s.activa) }))
        : []
      setDetectedSeries(foundSeries)

      // Si solo hay una serie activa, la pre-seleccionamos automáticamente
      const activeOnly = foundSeries.filter((s: any) => s.activa)
      if (activeOnly.length === 1) {
        setSerie(activeOnly[0].serie)
      }

      setTestFeedback({
        ok: true,
        message: `Conectado a ${data.imprenta || 'ABC Digital Printing'} (${environment === 'production' ? 'Producción' : 'Sandbox'}). 0 números de control consumidos.`,
        seriesCount: foundSeries.length,
      })
      toast.success('Conexión verificada con ABC Digital Printing')
    } catch {
      setTestFeedback({
        ok: false,
        message: 'Error de red al probar conexión con la imprenta digital.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    if (!config?.has_credentials && (!apiUsername.trim() || !apiPassword.trim())) {
      toast.warning('Ingresa el usuario y clave de emisión de ABC Digital antes de guardar.')
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/admin/fiscal/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: store.id,
          environment,
          is_enabled: isEnabled,
          apiUsername: apiUsername.trim() || undefined,
          apiPassword: apiPassword.trim() || undefined,
          serie,
          sucursal,
          use_auto_numbering: useAutoNumbering,
          next_invoice_number: nextInvoiceNumber,
          next_credit_note_number: nextCreditNoteNumber,
          default_currency: defaultCurrency,
          emission_mode: emissionMode,
          igtf_enabled: store?.fiscal_profile === 'special' ? igtfEnabled : false,
          notify_customer_email: notifyEmail,
          regimen_esp_tributacion: regimenEsp,
          control_numbers_total: controlNumbersTotal,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error guardando configuración fiscal')

      hydrateFromConfig(data.config)
      setApiUsername('')
      setApiPassword('')
      toast.success('Configuración de Facturación Digital guardada en bóveda cifrada')
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo guardar la configuración fiscal.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <section className="bg-white p-6 md:p-8 rounded-xl border border-neutral-200/60 flex items-center justify-center min-h-[140px]">
        <Loader2 className="animate-spin text-neutral-300" size={20} />
      </section>
    )
  }


  // TARJETA EDITORIAL EN AJUSTES CUANDO EL ADD-ON NO ESTÁ ACTIVO
  if (!config?.is_addon_operational) {
    const isComingSoon = PREZISO_FISCAL_ADDON.isComingSoon
    return (
      <section className="bg-white p-6 md:p-8 rounded-xl border border-neutral-200/60 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2 flex-wrap">
              <FileCheck2 size={17} strokeWidth={1.75} className="text-neutral-900 shrink-0" />
              <h2 className="text-base font-semibold tracking-tight text-neutral-950">
                Facturación Digital SENIAT
              </h2>
              {isComingSoon ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/70 text-[9px] font-mono font-bold uppercase tracking-widest text-amber-800">
                  <Clock size={9} />
                  Próximamente
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-neutral-100 border border-neutral-200/80 text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-600">
                  Desde ${PREZISO_FISCAL_ADDON.priceUSD}/mes
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 leading-relaxed">
              {isComingSoon
                ? 'Muy pronto podrás emitir facturas digitales y notas de crédito válidas ante el SENIAT desde Preziso, sin comprar máquina fiscal ni papel térmico.'
                : 'Emite facturas digitales y notas de crédito válidas ante el SENIAT con respaldo de ABC Digital Printing, sin comprar impresora fiscal.'}
            </p>
          </div>

          {!embeddedInFiscalPage && (
            <Link
              href="/admin/fiscal"
              className="px-4 py-2.5 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-all active:scale-95"
            >
              <Sparkles size={13} />
              <span>{isComingSoon ? 'Ver avance y lista prioritaria' : 'Ver vista previa'}</span>
              <ArrowUpRight size={13} />
            </Link>
          )}
        </div>
      </section>
    )
  }

  const isSpecialTaxpayer = store?.fiscal_profile === 'special'
  const isInformalProfile = !store?.fiscal_profile || store?.fiscal_profile === 'informal'

  return (
    <section className="bg-white p-6 md:p-8 rounded-xl border border-neutral-200/60 space-y-6">
      {/* CABECERA Y SWITCH MAESTRO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <FileCheck2 size={18} strokeWidth={1.75} className="text-neutral-900" />
            <h2 className="text-base font-semibold tracking-tight text-neutral-950">
              Imprenta Digital (ABC Digital Printing)
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest border ${config.addon_status === 'trial'
                  ? 'bg-sky-50 text-sky-700 border-sky-200/60'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                }`}
            >
              <ShieldCheck size={10} />
              {config.addon_status === 'trial' ? 'Prueba Activa' : 'Add-on Activo'}
            </span>
          </div>
          <p className="text-xs text-neutral-500">
            Credenciales cifradas con AES-256-GCM. Emisión directa de Facturas (01) y Notas de Crédito (02).
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-500">
            {isEnabled ? 'Emisión Activa' : 'Pausado'}
          </span>
          <FlatSwitch active={isEnabled} onClick={() => setIsEnabled((prev) => !prev)} />
        </div>
      </div>

      {/* ALERTA SI LA TIENDA SIGUE EN PERFIL INFORMAL */}
      {isInformalProfile && (
        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/70 flex items-start gap-2.5">
          <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-900 leading-relaxed">
            Tu clasificación contributiva actual es <strong>Informal</strong>. Si tu empresa emite
            facturas con IVA (16%), cambia tu perfil a <strong>Contribuyente Ordinario</strong> o{' '}
            <strong>Especial</strong> en <em>Datos Fiscales</em>.
          </p>
        </div>
      )}

      {/* SELECTOR DE ENTORNO (SANDBOX / PRODUCCIÓN) */}
      <div className="space-y-2">
        <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-neutral-400 block">
          Entorno de Imprenta Digital
        </label>
        <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100/80 border border-neutral-200/60 rounded-xl max-w-md">
          <button
            type="button"
            onClick={() => setEnvironment('sandbox')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${environment === 'sandbox'
                ? 'bg-white text-neutral-950 shadow-2xs border border-neutral-200/60'
                : 'text-neutral-500 hover:text-neutral-900'
              }`}
          >
            Sandbox (Pruebas Demo)
          </button>
          <button
            type="button"
            onClick={() => setEnvironment('production')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${environment === 'production'
                ? 'bg-neutral-950 text-white shadow-2xs'
                : 'text-neutral-500 hover:text-neutral-900'
              }`}
          >
            Producción (SENIAT Real)
          </button>
        </div>
      </div>

      {/* BÓVEDA DE CREDENCIALES API ABC DIGITAL */}
      <div className="p-4.5 rounded-xl bg-neutral-50/70 border border-neutral-200/70 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Lock size={13} className="text-neutral-500" />
            <span className="text-[11px] font-semibold text-neutral-900">
              Credenciales de API de Emisión (ABC Digital)
            </span>
          </div>
          {config.has_credentials && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200/60 text-emerald-700 text-[10px] font-mono font-semibold">
              <CheckCircle2 size={10} />
              Guardadas ({config.masked_username || '••••'})
            </span>
          )}
        </div>

        <p className="text-[11px] text-neutral-500 leading-relaxed bg-white p-3 rounded-lg border border-neutral-200/70">
          <strong className="text-neutral-800 font-semibold">¿Dónde encuentro estos datos?</strong>{' '}
          Usa el <strong>Usuario y Clave de Emisión de Documentos (API)</strong> que ABC Digital Printing te envió por correo.{' '}
          <span className="text-neutral-400">(No es el correo con el que entras al portal web).</span>
        </p>

        {/* Tarjeta copiable para el registro en la web de ABC Digital */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg bg-white border border-neutral-200/70">
          <div className="min-w-0">
            <span className="text-[9px] font-mono uppercase tracking-widest text-neutral-400 block">
              Si aún te estás registrando en ABC Digital, coloca este sistema:
            </span>
            <span className="text-xs font-mono font-semibold text-neutral-900 truncate block mt-0.5">
              {PREZISO_FISCAL_ADDON.systemRegistrationTag}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(PREZISO_FISCAL_ADDON.systemRegistrationTag)
                setCopiedTag(true)
                setTimeout(() => setCopiedTag(false), 2000)
                toast.success('Texto copiado')
              }}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200/80 text-neutral-800 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {copiedTag ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
              <span>{copiedTag ? 'Copiado' : 'Copiar'}</span>
            </button>
            <a
              href={PREZISO_FISCAL_ADDON.abcPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 hover:border-neutral-400 text-neutral-700 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <span>Web ABC</span>
              <ExternalLink size={10} />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
              Usuario de Emisión API
            </label>
            <input
              type="text"
              autoComplete="off"
              value={apiUsername}
              onChange={(e) => setApiUsername(e.target.value)}
              placeholder={
                config.has_credentials
                  ? 'Dejar vacío para conservar el usuario actual'
                  : 'Usuario entregado por ABC Digital'
              }
              className="w-full bg-white border border-neutral-200/80 rounded-lg px-3.5 py-2.5 text-xs font-mono text-neutral-950 focus:border-neutral-950 outline-none transition-all"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
              Clave de Emisión API
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={apiPassword}
                onChange={(e) => setApiPassword(e.target.value)}
                placeholder={
                  config.has_credentials
                    ? 'Dejar vacío para conservar la clave actual'
                    : 'Clave secreta de emisión'
                }
                className="w-full bg-white border border-neutral-200/80 rounded-lg pl-3.5 pr-10 py-2.5 text-xs font-mono text-neutral-950 focus:border-neutral-950 outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="px-4 py-2 bg-white hover:bg-neutral-50 border border-neutral-200/90 text-neutral-900 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {testing ? <Loader2 size={13} className="animate-spin" /> : <Radio size={13} />}
            <span>Probar Conexión y Detectar Series</span>
          </button>

          <span className="text-[10px] font-mono text-neutral-400">
            Consulta solo lectura · 0 números de control consumidos
          </span>
        </div>

        {testFeedback && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${testFeedback.ok
                ? 'bg-emerald-50/70 border-emerald-200/70 text-emerald-900'
                : 'bg-rose-50/70 border-rose-200/70 text-rose-900'
              }`}
          >
            {testFeedback.ok ? (
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={14} className="text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{testFeedback.message}</span>
          </div>
        )}

        {detectedSeries.length > 0 && (
          <div className="pt-2 border-t border-neutral-200/60 space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
              Series Detectadas en ABC Digital (Haz clic para seleccionar)
            </span>
            <div className="flex flex-wrap gap-2">
              {detectedSeries.map((s, idx) => {
                const isSelected = serie === s.serie
                const label = s.serie ? `Serie ${s.serie}` : 'Serie SS (Sin Serie)'
                return (
                  <button
                    key={`${s.serie}-${idx}`}
                    type="button"
                    onClick={() => setSerie(s.serie)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${isSelected
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${s.activa ? 'bg-emerald-400' : 'bg-neutral-300'
                        }`}
                    />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* PARÁMETROS OPERATIVOS DE EMISIÓN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
            Serie Asignada (Vacío = SS / Sin Serie)
          </label>
          <input
            type="text"
            maxLength={10}
            value={serie}
            onChange={(e) => setSerie(e.target.value.trim())}
            placeholder='Dejar vacío para Serie "SS"'
            className="w-full bg-neutral-50/50 border border-neutral-200/75 rounded-lg px-3.5 py-2.5 text-xs font-mono font-semibold text-neutral-950 focus:bg-white focus:border-neutral-950 outline-none"
          />
        </div>

        <div>
          <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
            Moneda Principal del Documento
          </label>
          <select
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value as 'VES' | 'USD')}
            className="w-full bg-neutral-50/50 border border-neutral-200/75 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-neutral-950 focus:bg-white focus:border-neutral-950 outline-none"
          >
            <option value="VES">Bolívares (VES) + Referencia USD (Recomendado SENIAT)</option>
            <option value="USD">Dólares (USD) + Equivalente Obligatorio en VES</option>
          </select>
        </div>

        <div>
          <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
            Flujo de Emisión
          </label>
          <select
            value={emissionMode}
            onChange={(e) => setEmissionMode(e.target.value as any)}
            className="w-full bg-neutral-50/50 border border-neutral-200/75 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-neutral-950 focus:bg-white focus:border-neutral-950 outline-none"
          >
            <option value="manual">Manual en 1 Clic (Revisar antes de timbrar)</option>
            <option value="on_paid">Automática al confirmar pago del pedido</option>
          </select>
        </div>

       <div>
          <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
            Lote de Números de Control (Comprados a ABC)
          </label>
          <input
            type="number"
            min={0}
            value={controlNumbersTotal === 0 ? '' : controlNumbersTotal}
            onChange={(e) =>
              setControlNumbersTotal(Math.max(0, parseInt(e.target.value || '0', 10) || 0))
            }
            placeholder="Ej: 100 o 500"
            className="w-full bg-neutral-50/50 border border-neutral-200/75 rounded-lg px-3.5 py-2.5 text-xs font-mono font-semibold text-neutral-950 focus:bg-white focus:border-neutral-950 outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
            Régimen Especial (Opcional · Catálogo 4)
          </label>
          <select
            value={regimenEsp}
            onChange={(e) => setRegimenEsp(e.target.value)}
            className="w-full bg-neutral-50/50 border border-neutral-200/75 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-neutral-950 focus:bg-white focus:border-neutral-950 outline-none"
          >
            <option value="">Régimen General Nacional (Ninguno)</option>
            {ABC_SPECIAL_TAX_REGIMES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TOGGLES DE CONTROL TRIBUTARIO */}
      <div className="divide-y divide-neutral-100 border-t border-neutral-100 pt-2">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-neutral-950">Numeración Automática en Imprenta</p>
            <p className="text-[11px] text-neutral-500">
              ABC Digital asigna automáticamente el correlativo y número de control usando idempotencia por transacción.
            </p>
          </div>
          <FlatSwitch active={useAutoNumbering} onClick={() => setUseAutoNumbering((p) => !p)} />
        </div>

        {!useAutoNumbering && (
          <div className="py-3.5 grid grid-cols-2 gap-4 bg-neutral-50/60 px-4 rounded-xl my-2 border border-neutral-200/60">
            <div>
              <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1 block">
                Próximo N° Factura (01)
              </label>
              <input
                type="number"
                min={1}
                value={nextInvoiceNumber}
                onChange={(e) => setNextInvoiceNumber(Math.max(1, Number(e.target.value)))}
                className="w-full bg-white border border-neutral-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-neutral-950 outline-none focus:border-neutral-950"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono font-semibold text-neutral-500 uppercase tracking-widest mb-1 block">
                Próximo N° Nota Crédito (02)
              </label>
              <input
                type="number"
                min={1}
                value={nextCreditNoteNumber}
                onChange={(e) => setNextCreditNoteNumber(Math.max(1, Number(e.target.value)))}
                className="w-full bg-white border border-neutral-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-neutral-950 outline-none focus:border-neutral-950"
              />
            </div>
          </div>
        )}

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-neutral-950">Envío Automático por Correo</p>
            <p className="text-[11px] text-neutral-500">
              ABC Digital enviará el documento fiscal al correo del cliente cuando esté disponible.
            </p>
          </div>
          <FlatSwitch active={notifyEmail} onClick={() => setNotifyEmail((p) => !p)} />
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-neutral-950">Percibir IGTF (3%) en Divisas</p>
              <span className="text-[9px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-500">
                Solo Contribuyente Especial
              </span>
            </div>
            <p className="text-[11px] text-neutral-500">
              {isSpecialTaxpayer
                ? 'Aplica 3% sobre la porción de pagos recibidos en USD/EUR (Efectivo USD, Zelle, Binance).'
                : 'Deshabilitado automáticamente porque tu clasificación contributiva no es Contribuyente Especial.'}
            </p>
          </div>
          <FlatSwitch
            active={isSpecialTaxpayer && igtfEnabled}
            disabled={!isSpecialTaxpayer}
            onClick={() => isSpecialTaxpayer && setIgtfEnabled((p) => !p)}
          />
        </div>
      </div>

      {/* ACCIÓN DE GUARDADO */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-neutral-100">
        {!embeddedInFiscalPage ? (
          <Link
            href="/admin/fiscal"
            className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1"
          >
            <span>Ir al Centro Fiscal y Libro de Ventas</span>
            <ArrowUpRight size={13} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={fetchConfig}
            className="text-xs font-medium text-neutral-400 hover:text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw size={12} />
            <span>Recargar estado</span>
          </button>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-5 py-2.5 bg-neutral-950 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          <span>Guardar Configuración Fiscal</span>
        </button>
      </div>
    </section>
  )
}
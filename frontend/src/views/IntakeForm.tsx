import { useState, useEffect, useCallback } from 'react'
import {
  User, DeviceMobile, HardDrive, VideoCamera,
  MagnifyingGlass, CheckCircle, ArrowLeft, ArrowRight,
  Spinner, Warning
} from '@phosphor-icons/react'
import { api, ApiError } from '../api/client'
import type { Cliente } from '../types'
import { formatShortDate } from '../lib/format'

type Step = 'cliente' | 'equipo' | 'orden'
type TipoEquipo = 'Laptop' | 'PC Escritorio' | 'Kit CCTV Dahua' | 'Otro'
type ClienteMode = 'search' | 'new'

interface Props {
  onSuccess: (ordenId: number) => void
  onCancel: () => void
}

const TIPOS_EQUIPO: TipoEquipo[] = ['Laptop', 'PC Escritorio', 'Kit CCTV Dahua', 'Otro']

function StepIndicator({ current }: { current: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: 'cliente', label: 'Cliente' },
    { key: 'equipo', label: 'Equipo' },
    { key: 'orden', label: 'Orden' },
  ]
  const idx = steps.findIndex(s => s.key === current)
  return (
    <div className="flex items-center gap-0 mb-8">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
            i < idx ? 'bg-emerald-500/20 text-emerald-400' :
            i === idx ? 'bg-emerald-500 text-zinc-950' :
            'bg-zinc-800 text-zinc-500'
          }`}>
            <span className="font-mono tabular-nums">{i + 1}</span>
            <span>{s.label}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-8 h-px mx-1 transition-colors ${i < idx ? 'bg-emerald-500/40' : 'bg-zinc-800'}`} />
          )}
        </div>
      ))}
    </div>
  )
}

export default function IntakeForm({ onSuccess, onCancel }: Props) {
  const [step, setStep] = useState<Step>('cliente')
  const [clienteMode, setClienteMode] = useState<ClienteMode>('search')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // Cliente step
  const [clienteSearch, setClienteSearch] = useState('')
  const [clienteResults, setClienteResults] = useState<Cliente[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null)
  const [newClienteData, setNewClienteData] = useState({
    nombre: '', telefono: '', email: '', direccion: ''
  })

  // Equipo step
  const [tipoEquipo, setTipoEquipo] = useState<TipoEquipo>('Laptop')
  const [marcaModelo, setMarcaModelo] = useState('')
  const [numeroSerie, setNumeroSerie] = useState('')
  const [specsComputo, setSpecsComputo] = useState({ cpu: '', ram: '', almacenamiento: '', gpu: '' })
  const [specsCCTV, setSpecsCCTV] = useState({ canales_dvr: '', resolucion: '', camaras_instaladas: '' })

  // Orden step
  const [fallaReportada, setFallaReportada] = useState('')
  const [costoManoObra, setCostoManoObra] = useState('')

  const searchClientes = useCallback(async (q: string) => {
    if (!q.trim()) { setClienteResults([]); return }
    setSearchLoading(true)
    try {
      const res = await api.listClientes(q)
      setClienteResults(res)
    } catch { setClienteResults([]) }
    finally { setSearchLoading(false) }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => searchClientes(clienteSearch), 300)
    return () => clearTimeout(t)
  }, [clienteSearch, searchClientes])

  const isCCTV = tipoEquipo === 'Kit CCTV Dahua'

  const validateCliente = () => {
    if (clienteMode === 'search' && !selectedCliente) {
      setError('Selecciona un cliente de la lista o registra uno nuevo.')
      return false
    }
    if (clienteMode === 'new') {
      if (!newClienteData.nombre.trim()) { setError('El nombre del cliente es requerido.'); return false }
      if (!newClienteData.telefono.trim()) { setError('El teléfono es requerido.'); return false }
    }
    setError(null)
    return true
  }

  const validateEquipo = () => {
    if (!marcaModelo.trim()) { setError('La marca y modelo son requeridos.'); return false }
    setError(null)
    return true
  }

  const validateOrden = () => {
    if (!fallaReportada.trim()) { setError('Describe la falla reportada.'); return false }
    if (!costoManoObra || isNaN(Number(costoManoObra)) || Number(costoManoObra) < 0) {
      setError('Ingresa un costo de mano de obra válido.')
      return false
    }
    setError(null)
    return true
  }

  const handleNext = () => {
    if (step === 'cliente' && validateCliente()) setStep('equipo')
    else if (step === 'equipo' && validateEquipo()) setStep('orden')
  }

  const handleBack = () => {
    setError(null)
    if (step === 'equipo') setStep('cliente')
    else if (step === 'orden') setStep('equipo')
  }

  const handleSubmit = async () => {
    if (!validateOrden()) return
    setLoading(true)
    setError(null)
    try {
      let clienteId: number
      if (clienteMode === 'new') {
        const c = await api.createCliente(newClienteData)
        clienteId = c.id
      } else {
        clienteId = selectedCliente!.id
      }

      const especificaciones = isCCTV
        ? { canales_dvr: parseInt(specsCCTV.canales_dvr) || 0, resolucion: specsCCTV.resolucion, camaras_instaladas: parseInt(specsCCTV.camaras_instaladas) || 0 }
        : { cpu: specsComputo.cpu, ram: specsComputo.ram, almacenamiento: specsComputo.almacenamiento, gpu: specsComputo.gpu }

      const equipo = await api.createEquipo({
        cliente_id: clienteId,
        tipo: tipoEquipo,
        marca_modelo: marcaModelo,
        numero_serie: numeroSerie || undefined,
        especificaciones_json: especificaciones,
      })

      const orden = await api.createOrden({
        cliente_id: clienteId,
        equipo_id: equipo.id,
        falla_reportada: fallaReportada,
        costo_mano_obra: parseFloat(costoManoObra),
        total_estimado: parseFloat(costoManoObra),
      })

      setToast(`Orden ${orden.folio} creada exitosamente`)
      setTimeout(() => onSuccess(orden.id), 1200)
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('Error inesperado al crear la orden.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-zinc-100">Recepción de Equipo</h1>
        <p className="text-sm text-zinc-500 mt-1">Registra cliente, equipo y falla reportada en tres pasos.</p>
      </div>

      <StepIndicator current={step} />

      {/* Toast */}
      {toast && (
        <div className="mb-4 flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm">
          <CheckCircle size={16} weight="fill" />
          {toast}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-4 flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          <Warning size={16} weight="fill" />
          {error}
        </div>
      )}

      {/* Panel */}
      <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-6">
        {/* STEP 1 - Cliente */}
        {step === 'cliente' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 mb-4">
              <User size={18} className="text-emerald-500" />
              <h2 className="text-sm font-medium text-zinc-200">Datos del Cliente</h2>
            </div>

            <div className="flex gap-2 p-1 bg-zinc-800/60 rounded-lg w-fit">
              {(['search', 'new'] as ClienteMode[]).map(m => (
                <button key={m}
                  onClick={() => { setClienteMode(m); setError(null) }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${clienteMode === m ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  {m === 'search' ? 'Cliente existente' : 'Registrar nuevo'}
                </button>
              ))}
            </div>

            {clienteMode === 'search' ? (
              <div className="space-y-3">
                <div className="relative">
                  <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    className="w-full pl-9 pr-4 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
                    placeholder="Buscar por nombre o teléfono..."
                    value={clienteSearch}
                    onChange={e => setClienteSearch(e.target.value)}
                  />
                  {searchLoading && <Spinner size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 animate-spin" />}
                </div>
                {clienteResults.length > 0 && (
                  <div className="border border-white/10 rounded-lg overflow-hidden">
                    {clienteResults.map(c => (
                      <button key={c.id} onClick={() => { setSelectedCliente(c); setClienteSearch(c.nombre); setClienteResults([]) }}
                        className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-zinc-800/80 border-b border-white/5 last:border-0 ${selectedCliente?.id === c.id ? 'bg-emerald-500/8 text-emerald-400' : 'text-zinc-300'}`}
                      >
                        <span className="font-medium">{c.nombre}</span>
                        <span className="text-zinc-500 ml-3 font-mono tabular-nums text-xs">{c.telefono}</span>
                        {c.email && <span className="text-zinc-600 ml-2 text-xs">{c.email}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {selectedCliente && (
                  <div className="flex items-center gap-3 px-4 py-3 bg-emerald-500/8 border border-emerald-500/20 rounded-lg">
                    <CheckCircle size={16} className="text-emerald-500" weight="fill" />
                    <div>
                      <p className="text-sm font-medium text-zinc-200">{selectedCliente.nombre}</p>
                      <p className="text-xs text-zinc-500 font-mono tabular-nums">{selectedCliente.telefono} · Desde {formatShortDate(selectedCliente.fecha_registro)}</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'nombre', label: 'Nombre completo', required: true, col: 2 },
                  { key: 'telefono', label: 'Teléfono', required: true, col: 1 },
                  { key: 'email', label: 'Correo electrónico', required: false, col: 1 },
                  { key: 'direccion', label: 'Dirección', required: false, col: 2 },
                ].map(f => (
                  <div key={f.key} className={f.col === 2 ? 'col-span-2' : ''}>
                    <label className="block text-xs text-zinc-500 mb-1.5">
                      {f.label} {f.required && <span className="text-emerald-500">*</span>}
                    </label>
                    <input
                      className="w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
                      value={newClienteData[f.key as keyof typeof newClienteData]}
                      onChange={e => setNewClienteData(p => ({ ...p, [f.key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 2 - Equipo */}
        {step === 'equipo' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 mb-4">
              {isCCTV ? <VideoCamera size={18} className="text-emerald-500" /> : <DeviceMobile size={18} className="text-emerald-500" />}
              <h2 className="text-sm font-medium text-zinc-200">Datos del Equipo</h2>
            </div>

            <div>
              <label className="block text-xs text-zinc-500 mb-2">Tipo de equipo <span className="text-emerald-500">*</span></label>
              <div className="grid grid-cols-2 gap-2">
                {TIPOS_EQUIPO.map(t => (
                  <button key={t} onClick={() => setTipoEquipo(t)}
                    className={`px-3 py-2.5 rounded-lg border text-sm text-left transition-colors ${tipoEquipo === t ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400' : 'border-white/10 bg-zinc-800/40 text-zinc-400 hover:border-white/20'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs text-zinc-500 mb-1.5">Marca y modelo <span className="text-emerald-500">*</span></label>
                <input className="w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
                  placeholder="ej. HP Pavilion 15-eg2xxx" value={marcaModelo} onChange={e => setMarcaModelo(e.target.value)} />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-zinc-500 mb-1.5">Numero de serie <span className="text-zinc-700">(opcional)</span></label>
                <input className="w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                  placeholder="SN / S/N" value={numeroSerie} onChange={e => setNumeroSerie(e.target.value)} />
              </div>
            </div>

            {/* Specs dinamicas */}
            {!isCCTV ? (
              <div>
                <p className="text-xs text-zinc-500 mb-2">Especificaciones <span className="text-zinc-700">(opcionales)</span></p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: 'cpu', label: 'Procesador', placeholder: 'Intel Core i5-1235U' },
                    { key: 'ram', label: 'Memoria RAM', placeholder: '8 GB DDR4' },
                    { key: 'almacenamiento', label: 'Almacenamiento', placeholder: '512 GB SSD NVMe' },
                    { key: 'gpu', label: 'GPU', placeholder: 'Intel Iris Xe / RTX 3050' },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="block text-xs text-zinc-600 mb-1.5">{f.label}</label>
                      <input className="w-full px-3 py-2 bg-zinc-800/40 border border-white/8 rounded-lg text-sm text-zinc-300 placeholder-zinc-700 focus:outline-none focus:border-emerald-500/40 transition-colors"
                        placeholder={f.placeholder}
                        value={specsComputo[f.key as keyof typeof specsComputo]}
                        onChange={e => setSpecsComputo(p => ({ ...p, [f.key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs text-zinc-500 mb-2">Especificaciones CCTV <span className="text-zinc-700">(opcionales)</span></p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { key: 'canales_dvr', label: 'Canales DVR', placeholder: '8', type: 'number' },
                    { key: 'resolucion', label: 'Resolucion', placeholder: '1080p / 4K' },
                    { key: 'camaras_instaladas', label: 'Camaras instaladas', placeholder: '6', type: 'number' },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="block text-xs text-zinc-600 mb-1.5">{f.label}</label>
                      <input type={f.type || 'text'} className="w-full px-3 py-2 bg-zinc-800/40 border border-white/8 rounded-lg text-sm text-zinc-300 placeholder-zinc-700 focus:outline-none focus:border-emerald-500/40 font-mono tabular-nums transition-colors"
                        placeholder={f.placeholder}
                        value={specsCCTV[f.key as keyof typeof specsCCTV]}
                        onChange={e => setSpecsCCTV(p => ({ ...p, [f.key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3 - Orden */}
        {step === 'orden' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 mb-4">
              <HardDrive size={18} className="text-emerald-500" />
              <h2 className="text-sm font-medium text-zinc-200">Detalles de la Orden</h2>
            </div>

            <div>
              <label className="block text-xs text-zinc-500 mb-1.5">Falla reportada por el cliente <span className="text-emerald-500">*</span></label>
              <textarea rows={4}
                className="w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 resize-none transition-colors"
                placeholder="Describe el problema que reporta el cliente..."
                value={fallaReportada} onChange={e => setFallaReportada(e.target.value)} />
            </div>

            <div>
              <label className="block text-xs text-zinc-500 mb-1.5">Costo estimado de mano de obra <span className="text-emerald-500">*</span></label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-sm">$</span>
                <input type="number" min="0" step="50"
                  className="w-full pl-7 pr-4 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                  placeholder="0.00" value={costoManoObra} onChange={e => setCostoManoObra(e.target.value)} />
              </div>
            </div>

            {/* Resumen */}
            <div className="border border-white/8 rounded-lg p-4 bg-zinc-800/30 space-y-2">
              <p className="text-xs text-zinc-500 font-medium mb-3">Resumen de la orden</p>
              {[
                { label: 'Cliente', value: selectedCliente?.nombre || newClienteData.nombre },
                { label: 'Equipo', value: `${tipoEquipo} - ${marcaModelo}` },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-center">
                  <span className="text-xs text-zinc-500">{r.label}</span>
                  <span className="text-xs text-zinc-300 font-medium">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Nav buttons */}
      <div className="flex justify-between mt-5">
        <button onClick={step === 'cliente' ? onCancel : handleBack}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-zinc-200 border border-white/10 hover:border-white/20 transition-colors active:scale-95">
          <ArrowLeft size={15} />
          {step === 'cliente' ? 'Cancelar' : 'Atras'}
        </button>

        {step !== 'orden' ? (
          <button onClick={handleNext}
            className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium bg-emerald-500 text-zinc-950 hover:bg-emerald-400 transition-colors active:scale-95">
            Siguiente
            <ArrowRight size={15} />
          </button>
        ) : (
          <button onClick={handleSubmit} disabled={loading}
            className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-95">
            {loading ? <Spinner size={15} className="animate-spin" /> : <CheckCircle size={15} weight="fill" />}
            {loading ? 'Creando orden...' : 'Crear Orden'}
          </button>
        )}
      </div>
    </div>
  )
}

import { useState, useEffect, useCallback } from 'react'
import {
  FilePdf, Trash, Plus, ArrowLeft, Spinner, Warning,
  CheckCircle, XCircle, ThermometerSimple, HardDrive,
  Broom, Wrench, Lightning, Note, Package, User,
  ArrowsLeftRight, LockKey
} from '@phosphor-icons/react'
import { api, ApiError } from '../api/client'
import type { AuthUser } from '../api/client'
import type {
  OrdenServicio,
  ChecklistDiagnostico,
  DetalleInsumo,
  InventarioPieza,
  ChecklistUpdatePayload,
  Usuario,
} from '../types'
import { formatCurrency, formatShortDate } from '../lib/format'

interface Props {
  ordenId: number
  currentUser?: AuthUser | null
  onBack: () => void
  onOrderUpdated?: () => void
}

const ESTADO_COLORS: Record<string, string> = {
  'Recibido': 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30',
  'En Diagnóstico': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'Esperando Refacción': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'Listo': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'Entregado': 'bg-zinc-700/40 text-zinc-500 border-zinc-700/40',
}

function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
      <span className="text-sm text-zinc-300">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } ${checked ? 'bg-emerald-500' : 'bg-zinc-700'}`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}

function HealthBar({ value, label }: { value: number | null; label: string }) {
  const color = value === null ? 'bg-zinc-700' : value >= 70 ? 'bg-emerald-500' : value >= 40 ? 'bg-amber-500' : 'bg-red-500'
  const textColor = value === null ? 'text-zinc-500' : value >= 70 ? 'text-emerald-400' : value >= 40 ? 'text-amber-400' : 'text-red-400'
  return (
    <div>
      <div className="flex justify-between items-center mb-1.5">
        <span className="text-xs text-zinc-500">{label}</span>
        <span className={`text-sm font-mono tabular-nums font-medium ${textColor}`}>
          {value !== null ? `${value}%` : '--'}
        </span>
      </div>
      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  )
}

export default function TechDetail({ ordenId, currentUser, onBack, onOrderUpdated }: Props) {
  const [orden, setOrden] = useState<OrdenServicio | null>(null)
  const [checklist, setChecklist] = useState<ChecklistDiagnostico | null>(null)
  const [insumos, setInsumos] = useState<DetalleInsumo[]>([])
  const [inventario, setInventario] = useState<InventarioPieza[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Transferencia de trabajo
  const [targetTecnicoId, setTargetTecnicoId] = useState<number | ''>('')
  const [transferring, setTransferring] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const [transferOk, setTransferOk] = useState(false)

  // Checklist edit state
  const [checkDirty, setCheckDirty] = useState(false)
  const [checkSaving, setCheckSaving] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [checkOk, setCheckOk] = useState(false)
  const [checkForm, setCheckForm] = useState({
    salud_almacenamiento_pct: '' as string,
    temp_cpu_idle_c: '' as string,
    limpieza_interna_ok: false,
    cambio_pasta_termica: false,
    prueba_estres_ok: false,
    notas_tecnicas: '',
  })

  // Insumos
  const [addPiezaId, setAddPiezaId] = useState<number | ''>('')
  const [addCantidad, setAddCantidad] = useState('1')
  const [addLoading, setAddLoading] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [o, inv, users] = await Promise.all([
        api.getOrden(ordenId),
        api.listInventario(),
        api.listUsuarios().catch(() => [] as Usuario[]),
      ])
      setOrden(o)
      setInsumos(o.detalles_insumos || [])
      setInventario(inv)
      setUsuarios(users)
      setTargetTecnicoId(o.tecnico_id ?? '')
      const cl = o.checklist
      if (cl) {
        setChecklist(cl)
        setCheckForm({
          salud_almacenamiento_pct: cl.salud_almacenamiento_pct?.toString() ?? '',
          temp_cpu_idle_c: cl.temp_cpu_idle_c?.toString() ?? '',
          limpieza_interna_ok: cl.limpieza_interna_ok ?? false,
          cambio_pasta_termica: cl.cambio_pasta_termica ?? false,
          prueba_estres_ok: cl.prueba_estres_ok ?? false,
          notas_tecnicas: cl.notas_tecnicas ?? '',
        })
      }
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('Error al cargar la orden.')
    } finally {
      setLoading(false)
    }
  }, [ordenId])

  useEffect(() => { loadData() }, [loadData])

  const handleTransfer = async () => {
    if (!targetTecnicoId || targetTecnicoId === orden?.tecnico_id) return
    setTransferring(true)
    setTransferError(null)
    setTransferOk(false)
    try {
      await api.transferirOrden(ordenId, Number(targetTecnicoId))
      setTransferOk(true)
      await loadData()
      onOrderUpdated?.()
      setTimeout(() => setTransferOk(false), 2500)
    } catch (err) {
      if (err instanceof ApiError) setTransferError(err.message)
      else setTransferError('No se pudo transferir la orden.')
    } finally {
      setTransferring(false)
    }
  }

  const handleCheckChange = (key: string, val: string | boolean) => {
    setCheckForm(p => ({ ...p, [key]: val }))
    setCheckDirty(true)
    setCheckOk(false)
  }

  const saveChecklist = async () => {
    setCheckSaving(true)
    setCheckError(null)
    try {
      const payload: ChecklistUpdatePayload = {
        limpieza_interna_ok: checkForm.limpieza_interna_ok,
        cambio_pasta_termica: checkForm.cambio_pasta_termica,
        prueba_estres_ok: checkForm.prueba_estres_ok,
        notas_tecnicas: checkForm.notas_tecnicas || null,
        salud_almacenamiento_pct: checkForm.salud_almacenamiento_pct !== '' ? parseFloat(checkForm.salud_almacenamiento_pct) : null,
        temp_cpu_idle_c: checkForm.temp_cpu_idle_c !== '' ? parseFloat(checkForm.temp_cpu_idle_c) : null,
      }
      await api.updateChecklist(ordenId, payload)
      setCheckDirty(false)
      setCheckOk(true)
      await loadData()
      setTimeout(() => setCheckOk(false), 2500)
    } catch (err) {
      if (err instanceof ApiError) setCheckError(err.message)
      else setCheckError('Error al guardar el checklist.')
    } finally {
      setCheckSaving(false)
    }
  }

  const addInsumo = async () => {
    if (!addPiezaId) return
    setAddLoading(true)
    setAddError(null)
    try {
      await api.addInsumoToOrden(ordenId, { pieza_id: Number(addPiezaId), cantidad: parseInt(addCantidad) || 1 })
      setAddPiezaId('')
      setAddCantidad('1')
      await loadData()
      onOrderUpdated?.()
    } catch (err) {
      if (err instanceof ApiError) setAddError(err.message)
      else setAddError('Error al agregar insumo.')
    } finally {
      setAddLoading(false)
    }
  }

  const removeInsumo = async (detalleId: number) => {
    setDeletingId(detalleId)
    try {
      await api.removeInsumoFromOrden(ordenId, detalleId)
      await loadData()
      onOrderUpdated?.()
    } catch { /* silent */ }
    finally { setDeletingId(null) }
  }

  const tempColor = (v: string) => {
    const n = parseFloat(v)
    if (isNaN(n)) return 'text-zinc-400'
    return n <= 50 ? 'text-emerald-400' : n <= 65 ? 'text-amber-400' : 'text-red-400'
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-96">
      <Spinner size={28} className="animate-spin text-emerald-500" />
    </div>
  )

  if (error || !orden) return (
    <div className="flex flex-col items-center justify-center min-h-96 gap-4">
      <Warning size={40} className="text-red-500/60" />
      <p className="text-sm text-zinc-400">{error || 'Orden no encontrada.'}</p>
      <button onClick={onBack} className="text-sm text-emerald-500 hover:text-emerald-400">Volver al tablero</button>
    </div>
  )

  const isLocked =
    Boolean(orden.tecnico) &&
    Boolean(currentUser) &&
    orden.tecnico?.username !== currentUser?.username &&
    currentUser?.rol !== 'admin'

  const cl = checklist

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 rounded-lg border border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/20 transition-colors active:scale-95">
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="font-mono tabular-nums text-lg font-semibold text-emerald-400">{orden.folio}</span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${ESTADO_COLORS[orden.estado] ?? ''}`}>{orden.estado}</span>
            </div>
            <p className="text-sm text-zinc-400">
              {orden.cliente?.nombre} · <span className="text-zinc-500">{orden.equipo?.marca_modelo ?? orden.equipo?.tipo}</span>
              {orden.fecha_ingreso && <span className="text-zinc-600 ml-2">· {formatShortDate(orden.fecha_ingreso)}</span>}
            </p>
          </div>
        </div>
        <a href={api.getOrdenPdfUrl(ordenId)} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 text-zinc-950 text-sm font-medium hover:bg-emerald-400 transition-colors active:scale-95">
          <FilePdf size={16} weight="fill" />
          Descargar Nota PDF
        </a>
      </div>

      {/* Asignación Exclusiva y Transferencia de Trabajo */}
      <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
            <User size={16} weight="fill" className="text-emerald-400" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              Responsable asignado
            </p>
            <p className="text-sm font-medium text-zinc-100">
              {orden.tecnico ? orden.tecnico.nombre_completo : 'Sin técnico asignado'}
              {orden.tecnico && (
                <span className="ml-2 text-xs font-mono text-zinc-500">(@{orden.tecnico.username})</span>
              )}
            </p>
          </div>
        </div>

        {!isLocked && usuarios.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetTecnicoId}
              onChange={e => setTargetTecnicoId(e.target.value ? Number(e.target.value) : '')}
              className="px-3 py-1.5 bg-zinc-800/70 border border-white/10 rounded-lg text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
            >
              <option value="">Seleccionar trabajador...</option>
              {usuarios.map(u => (
                <option key={u.id} value={u.id}>
                  {u.nombre_completo} ({u.rol})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!targetTecnicoId || targetTecnicoId === orden.tecnico_id || transferring}
              onClick={handleTransfer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 border border-white/15 text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {transferring ? <Spinner size={13} className="animate-spin" /> : <ArrowsLeftRight size={13} />}
              {transferOk ? 'Transferida' : 'Transferir trabajo'}
            </button>
          </div>
        )}
      </div>

      {transferError && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
          <Warning size={14} weight="fill" /> {transferError}
        </div>
      )}

      {isLocked && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          <LockKey size={16} weight="fill" className="shrink-0" />
          <span>
            Esta orden está siendo atendida por <strong>{orden.tecnico?.nombre_completo}</strong>. Modo solo lectura para evitar duplicidad; solicita que te transfiera el trabajo para editarla.
          </span>
        </div>
      )}

      {/* Falla y Diagnostico */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-5">
          <p className="text-xs text-zinc-500 font-medium mb-2">Falla reportada</p>
          <p className="text-sm text-zinc-300 leading-relaxed">{orden.falla_reportada || '--'}</p>
        </div>
        <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-5">
          <p className="text-xs text-zinc-500 font-medium mb-2">Diagnostico tecnico</p>
          <p className="text-sm text-zinc-300 leading-relaxed">{orden.diagnostico_tecnico || <span className="text-zinc-600 italic">Sin diagnostico aun</span>}</p>
        </div>
      </div>

      {/* Checklist */}
      <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-5">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Wrench size={16} className="text-emerald-500" />
            <h2 className="text-sm font-medium text-zinc-200">Checklist de Mantenimiento</h2>
          </div>
          {!isLocked && (
            <button onClick={saveChecklist} disabled={!checkDirty || checkSaving}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors active:scale-95">
              {checkSaving ? <Spinner size={12} className="animate-spin" /> : checkOk ? <CheckCircle size={12} weight="fill" /> : null}
              {checkSaving ? 'Guardando...' : checkOk ? 'Guardado' : 'Guardar cambios'}
            </button>
          )}
        </div>

        {checkError && (
          <div className="mb-4 flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            <Warning size={14} weight="fill" /> {checkError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left — metricas numericas */}
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <HardDrive size={14} className="text-zinc-500" />
                <span className="text-xs text-zinc-500 font-medium">Salud de almacenamiento</span>
              </div>
              <HealthBar value={checkForm.salud_almacenamiento_pct !== '' ? parseFloat(checkForm.salud_almacenamiento_pct) : (cl?.salud_almacenamiento_pct ?? null)} label="" />
              <input type="number" min="0" max="100" disabled={isLocked}
                className="mt-2 w-full px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm font-mono tabular-nums text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 disabled:opacity-50 transition-colors"
                placeholder="% salud (0-100)" value={checkForm.salud_almacenamiento_pct}
                onChange={e => handleCheckChange('salud_almacenamiento_pct', e.target.value)} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-2">
                <ThermometerSimple size={14} className="text-zinc-500" />
                <span className="text-xs text-zinc-500 font-medium">Temperatura CPU en reposo</span>
              </div>
              <div className="relative">
                <input type="number" min="0" max="120" disabled={isLocked}
                  className={`w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm font-mono tabular-nums placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 disabled:opacity-50 transition-colors ${tempColor(checkForm.temp_cpu_idle_c)}`}
                  placeholder="Temperatura en C" value={checkForm.temp_cpu_idle_c}
                  onChange={e => handleCheckChange('temp_cpu_idle_c', e.target.value)} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-600">°C</span>
              </div>
            </div>
          </div>

          {/* Right — toggles */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Lightning size={14} className="text-zinc-500" />
              <span className="text-xs text-zinc-500 font-medium">Verificaciones</span>
            </div>
            <div className="space-y-0">
              <Toggle disabled={isLocked} checked={checkForm.limpieza_interna_ok} onChange={v => handleCheckChange('limpieza_interna_ok', v)}
                label="Limpieza interna" />
              <Toggle disabled={isLocked} checked={checkForm.cambio_pasta_termica} onChange={v => handleCheckChange('cambio_pasta_termica', v)}
                label="Cambio de pasta termica" />
              <Toggle disabled={isLocked} checked={checkForm.prueba_estres_ok} onChange={v => handleCheckChange('prueba_estres_ok', v)}
                label="Prueba de estres" />
            </div>

            <div className="mt-4">
              <div className="flex items-center gap-2 mb-2">
                <Note size={14} className="text-zinc-500" />
                <span className="text-xs text-zinc-500 font-medium">Notas tecnicas</span>
              </div>
              <textarea rows={3} disabled={isLocked}
                className="w-full px-3 py-2.5 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-300 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 disabled:opacity-50 resize-none transition-colors"
                placeholder="Observaciones adicionales..."
                value={checkForm.notas_tecnicas}
                onChange={e => handleCheckChange('notas_tecnicas', e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      {/* Insumos */}
      <div className="bg-zinc-900/80 border border-white/10 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-5">
          <Package size={16} className="text-emerald-500" />
          <h2 className="text-sm font-medium text-zinc-200">Refacciones e Insumos</h2>
        </div>

        {/* Agregar insumo */}
        {!isLocked && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 mb-4">
            <select
              value={addPiezaId}
              onChange={e => setAddPiezaId(e.target.value ? Number(e.target.value) : '')}
              className="flex-1 min-w-0 w-full truncate px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-emerald-500/50 transition-colors"
            >
              <option value="">Seleccionar pieza del inventario...</option>
              {inventario.map(p => (
                <option key={p.id} value={p.id} disabled={p.stock_actual === 0}>
                  [{p.sku}] {p.nombre} — Stock: {p.stock_actual} · ${p.precio_venta}
                  {p.stock_actual === 0 ? ' (Sin stock)' : ''}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={addCantidad}
              onChange={e => setAddCantidad(e.target.value)}
              className="w-20 shrink-0 px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 font-mono tabular-nums focus:outline-none focus:border-emerald-500/50 text-center transition-colors"
              placeholder="Cant."
            />
            <button
              onClick={addInsumo}
              disabled={!addPiezaId || addLoading}
              className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors active:scale-95"
            >
              {addLoading ? <Spinner size={14} className="animate-spin" /> : <Plus size={14} weight="bold" />}
              Agregar
            </button>
          </div>
        )}

        {addError && (
          <div className="mb-4 flex items-start gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            <Warning size={14} weight="fill" className="mt-0.5 shrink-0" />
            <span>{addError}</span>
          </div>
        )}

        {/* Tabla insumos */}
        {insumos.length > 0 ? (
          <div className="border border-white/8 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/8 bg-zinc-800/40">
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-medium">Pieza</th>
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-medium">Cant.</th>
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-medium">P. Unitario</th>
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-medium">Subtotal</th>
                  {!isLocked && <th className="px-3 py-2.5" />}
                </tr>
              </thead>
              <tbody>
                {insumos.map(d => (
                  <tr key={d.id} className="border-b border-white/5 last:border-0 hover:bg-zinc-800/30 transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-zinc-200">{d.pieza?.nombre ?? `Pieza #${d.pieza_id}`}</p>
                      <p className="text-xs text-zinc-600 font-mono tabular-nums">{d.pieza?.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{d.cantidad}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{formatCurrency(d.precio_unitario_aplicado)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-200 font-medium">{formatCurrency(Number(d.cantidad) * Number(d.precio_unitario_aplicado))}</td>
                    {!isLocked && (
                      <td className="px-3 py-3">
                        <button onClick={() => removeInsumo(d.id)} disabled={deletingId === d.id}
                          className="p-1.5 rounded-md text-zinc-600 hover:text-red-400 hover:bg-red-500/10 transition-colors active:scale-95">
                          {deletingId === d.id ? <Spinner size={14} className="animate-spin" /> : <Trash size={14} />}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="border border-dashed border-white/10 rounded-lg py-8 text-center">
            <Package size={28} className="text-zinc-700 mx-auto mb-2" />
            <p className="text-sm text-zinc-600">Sin insumos asignados</p>
          </div>
        )}

        {/* Total */}
        <div className="mt-4 flex justify-end">
          <div className="border border-white/10 rounded-lg px-5 py-3 bg-zinc-800/40 space-y-1.5 min-w-56">
            <div className="flex justify-between items-center text-xs">
              <span className="text-zinc-500">Mano de obra</span>
              <span className="font-mono tabular-nums text-zinc-300">{formatCurrency(orden.costo_mano_obra)}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-zinc-500">Refacciones</span>
              <span className="font-mono tabular-nums text-zinc-300">{formatCurrency(insumos.reduce((s, d) => s + d.cantidad * Number(d.precio_unitario_aplicado), 0))}</span>
            </div>
            <div className="pt-1.5 border-t border-white/10 flex justify-between items-center">
              <span className="text-sm text-zinc-300 font-medium">Total estimado</span>
              <span className="font-mono tabular-nums text-emerald-400 font-semibold text-base">{formatCurrency(orden.total_estimado)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Badges checklist resumen */}
      {cl && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Limpieza', ok: cl.limpieza_interna_ok, icon: Broom },
            { label: 'Pasta termica', ok: cl.cambio_pasta_termica, icon: Wrench },
            { label: 'Prueba estres', ok: cl.prueba_estres_ok, icon: Lightning },
            { label: 'Almacenamiento', ok: (cl.salud_almacenamiento_pct ?? 0) >= 70, icon: HardDrive },
            { label: 'Temperatura', ok: (cl.temp_cpu_idle_c ?? 999) <= 50, icon: ThermometerSimple },
          ].map(({ label, ok, icon: Icon }) => (
            <div key={label} className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-center ${ok ? 'border-emerald-500/20 bg-emerald-500/8' : 'border-white/8 bg-zinc-800/30'}`}>
              <div className={`p-2 rounded-lg ${ok ? 'bg-emerald-500/15' : 'bg-zinc-800/60'}`}>
                <Icon size={16} className={ok ? 'text-emerald-400' : 'text-zinc-600'} />
              </div>
              <span className="text-xs text-zinc-400">{label}</span>
              {ok ? <CheckCircle size={14} className="text-emerald-500" weight="fill" /> : <XCircle size={14} className="text-zinc-700" />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
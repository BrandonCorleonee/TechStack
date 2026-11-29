import { useState, useEffect, useCallback } from 'react'
import {
  Package, MagnifyingGlass, Spinner, Warning,
  ArrowClockwise, Plus
} from '@phosphor-icons/react'
import { api, ApiError } from '../api/client'
import type { InventarioPieza } from '../types'
import { formatCurrency } from '../lib/format'

const CATEGORIAS = ['Todas', 'Almacenamiento', 'RAM', 'Cables/Redes', 'CCTV', 'Consumibles']

const CATEGORIA_COLORS: Record<string, string> = {
  'Almacenamiento': 'bg-blue-500/15 text-blue-400 border-blue-500/25',
  'RAM': 'bg-purple-500/15 text-purple-400 border-purple-500/25',
  'Cables/Redes': 'bg-amber-500/15 text-amber-400 border-amber-500/25',
  'CCTV': 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25',
  'Consumibles': 'bg-zinc-600/30 text-zinc-400 border-zinc-600/30',
}

function StockBadge({ actual, minimo }: { actual: number; minimo: number }) {
  if (actual === 0) return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/25 font-medium">
      Sin stock
    </span>
  )
  if (actual <= minimo) return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/25 font-medium">
      Stock bajo
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 font-medium">
      OK
    </span>
  )
}

interface ReabastecerRowProps {
  pieza: InventarioPieza
  onDone: () => void
}

function ReabastecerRow({ pieza, onDone }: ReabastecerRowProps) {
  const [cantidad, setCantidad] = useState('10')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  const handleReabastecer = async () => {
    const n = parseInt(cantidad)
    if (!n || n < 1) { setError('Cantidad invalida'); return }
    setLoading(true)
    setError(null)
    try {
      await api.reabastecerPieza(pieza.id, n)
      setOk(true)
      setTimeout(() => { setOk(false); onDone() }, 1200)
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('Error al reabastecer')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-red-400">{error}</span>}
      {ok && <span className="text-xs text-emerald-400">Listo</span>}
      <input
        type="number" min="1" value={cantidad} onChange={e => setCantidad(e.target.value)}
        className="w-16 px-2 py-1.5 bg-zinc-800/80 border border-white/10 rounded-lg text-xs text-zinc-200 font-mono tabular-nums focus:outline-none focus:border-emerald-500/50 text-center transition-colors"
      />
      <button onClick={handleReabastecer} disabled={loading || ok}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/25 disabled:opacity-40 transition-colors active:scale-95">
        {loading ? <Spinner size={12} className="animate-spin" /> : <Plus size={12} weight="bold" />}
        Reabastecer
      </button>
    </div>
  )
}

export default function InventoryTable() {
  const [piezas, setPiezas] = useState<InventarioPieza[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [categoria, setCategoria] = useState('Todas')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadInventario = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.listInventario()
      setPiezas(data)
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('Error al cargar inventario.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadInventario() }, [loadInventario, refreshKey])

  const filtered = piezas.filter(p => {
    const matchCat = categoria === 'Todas' || p.categoria === categoria
    const q = search.toLowerCase()
    const matchQ = !q || p.nombre.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    return matchCat && matchQ
  })

  const alertas = piezas.filter(p => p.stock_actual <= p.stock_minimo).length

  const rowClass = (p: InventarioPieza) => {
    if (p.stock_actual === 0) return 'bg-red-500/4 border-l-2 border-l-red-500/40'
    if (p.stock_actual <= p.stock_minimo) return 'bg-amber-500/4 border-l-2 border-l-amber-500/40'
    return ''
  }

  return (
    <div className="px-6 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">Control de Inventario</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {piezas.length} piezas registradas
            {alertas > 0 && <span className="ml-2 text-amber-400 font-medium">&middot; {alertas} en alerta de stock</span>}
          </p>
        </div>
        <button onClick={() => setRefreshKey(k => k + 1)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/20 text-sm transition-colors active:scale-95">
          <ArrowClockwise size={15} />
          Actualizar
        </button>
      </div>

      {/* Filtros */}
      <div className="flex gap-3 mb-5">
        <div className="relative flex-1 max-w-xs">
          <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            className="w-full pl-9 pr-4 py-2 bg-zinc-900/80 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
            placeholder="Buscar por SKU o nombre..."
            value={search} onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 p-1 bg-zinc-800/60 rounded-lg">
          {CATEGORIAS.map(c => (
            <button key={c}
              onClick={() => setCategoria(c)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${categoria === c ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Estado */}
      {loading && (
        <div className="flex items-center justify-center min-h-64">
          <Spinner size={28} className="animate-spin text-emerald-500" />
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm mb-4">
          <Warning size={16} weight="fill" /> {error}
        </div>
      )}

      {/* Tabla */}
      {!loading && !error && (
        <div className="bg-zinc-900/80 border border-white/10 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Package size={36} className="text-zinc-700" />
              <p className="text-sm text-zinc-500">No hay piezas que coincidan con los filtros</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/8 bg-zinc-800/50">
                  <th className="text-left px-4 py-3 text-xs text-zinc-500 font-medium">SKU</th>
                  <th className="text-left px-4 py-3 text-xs text-zinc-500 font-medium">Nombre</th>
                  <th className="text-left px-4 py-3 text-xs text-zinc-500 font-medium">Categoria</th>
                  <th className="text-right px-4 py-3 text-xs text-zinc-500 font-medium">Stock</th>
                  <th className="text-right px-4 py-3 text-xs text-zinc-500 font-medium">Minimo</th>
                  <th className="text-left px-4 py-3 text-xs text-zinc-500 font-medium">Estado</th>
                  <th className="text-right px-4 py-3 text-xs text-zinc-500 font-medium">Costo / Precio</th>
                  <th className="text-right px-4 py-3 text-xs text-zinc-500 font-medium">Accion</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => (
                  <tr key={p.id} className={`border-b border-white/5 last:border-0 transition-colors hover:bg-zinc-800/30 ${rowClass(p)}`}>
                    <td className="px-4 py-3">
                      <span className="font-mono tabular-nums text-xs text-zinc-400 bg-zinc-800/60 px-2 py-0.5 rounded">{p.sku}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-zinc-200 font-medium">{p.nombre}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${CATEGORIA_COLORS[p.categoria] ?? 'bg-zinc-700/40 text-zinc-400 border-zinc-700/40'}`}>
                        {p.categoria}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={`font-mono tabular-nums font-semibold ${p.stock_actual === 0 ? 'text-red-400' : p.stock_actual <= p.stock_minimo ? 'text-amber-400' : 'text-zinc-200'}`}>
                        {p.stock_actual}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-mono tabular-nums text-zinc-500">{p.stock_minimo}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StockBadge actual={p.stock_actual} minimo={p.stock_minimo} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="text-xs font-mono tabular-nums space-y-0.5">
                        <p className="text-zinc-500">{formatCurrency(p.costo_compra)}</p>
                        <p className="text-zinc-200 font-medium">{formatCurrency(p.precio_venta)}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ReabastecerRow pieza={p} onDone={() => setRefreshKey(k => k + 1)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

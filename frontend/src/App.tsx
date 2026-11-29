import { useState, useEffect, useCallback } from 'react'
import { Sidebar } from './components/Sidebar'
import type { AppView } from './components/Sidebar'
import { KanbanBoard } from './views/KanbanBoard'
import IntakeForm from './views/IntakeForm'
import TechDetail from './views/TechDetail'
import InventoryTable from './views/InventoryTable'
import { api, ApiError } from './api/client'
import type { EstadoOrden, OrdenServicio } from './types'

export default function App() {
  const [view, setView] = useState<AppView>('kanban')
  const [selectedOrdenId, setSelectedOrdenId] = useState<number | null>(null)
  const [lowStockCount, setLowStockCount] = useState(0)
  const [apiOnline, setApiOnline] = useState<boolean | null>(null)

  // Ordenes state (owned here, passed to KanbanBoard)
  const [ordenes, setOrdenes] = useState<OrdenServicio[]>([])
  const [ordenesLoading, setOrdenesLoading] = useState(true)
  const [ordenesError, setOrdenesError] = useState<string | null>(null)

  const fetchAlertas = useCallback(async () => {
    try {
      const alertas = await api.getAlertasStock()
      setLowStockCount(alertas.length)
      setApiOnline(true)
    } catch {
      setApiOnline(false)
    }
  }, [])

  const fetchOrdenes = useCallback(async () => {
    setOrdenesLoading(true)
    setOrdenesError(null)
    try {
      const data = await api.listOrdenes()
      setOrdenes(data)
    } catch (err) {
      if (err instanceof ApiError) setOrdenesError(err.message)
      else setOrdenesError('Error al cargar las ordenes.')
    } finally {
      setOrdenesLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAlertas()
    fetchOrdenes()
    const id = setInterval(fetchAlertas, 30_000)
    return () => clearInterval(id)
  }, [fetchAlertas, fetchOrdenes])

  const handleSelectOrder = (ordenId: number) => {
    setSelectedOrdenId(ordenId)
    setView('detail')
  }

  const handleAdvanceEstado = async (ordenId: number, nextEstado: EstadoOrden) => {
    await api.updateOrdenEstado(ordenId, nextEstado)
    await fetchOrdenes()
  }

  const handleIntakeSuccess = (ordenId: number) => {
    setSelectedOrdenId(ordenId)
    setView('detail')
    fetchOrdenes()
  }

  // Find selected orden's folio for sidebar badge
  const selectedFolio = selectedOrdenId
    ? ordenes.find(o => o.id === selectedOrdenId)?.folio
    : undefined

  return (
    <div className="flex min-h-[100dvh] bg-zinc-950 text-zinc-100">
      <Sidebar
        activeView={view}
        onNavigate={setView}
        lowStockCount={lowStockCount}
        apiOnline={apiOnline}
        selectedFolio={selectedFolio}
      />

      <main className="flex-1 md:ml-64 overflow-y-auto min-h-[100dvh]">
        {view === 'kanban' && (
          <div className="p-6">
            <KanbanBoard
              ordenes={ordenes}
              loading={ordenesLoading}
              error={ordenesError}
              onRefresh={fetchOrdenes}
              onAdvanceEstado={handleAdvanceEstado}
              onSelectOrder={handleSelectOrder}
              onNewOrder={() => setView('intake')}
            />
          </div>
        )}

        {view === 'intake' && (
          <IntakeForm
            onSuccess={handleIntakeSuccess}
            onCancel={() => setView('kanban')}
          />
        )}

        {view === 'detail' && selectedOrdenId !== null && (
          <TechDetail
            ordenId={selectedOrdenId}
            onBack={() => setView('kanban')}
          />
        )}

        {view === 'detail' && selectedOrdenId === null && (
          <div className="flex flex-col items-center justify-center min-h-[100dvh] gap-4 text-zinc-500">
            <p className="text-sm">Selecciona una orden desde el tablero</p>
            <button onClick={() => setView('kanban')}
              className="text-sm text-emerald-500 hover:text-emerald-400 transition-colors">
              Ir al tablero
            </button>
          </div>
        )}

        {view === 'inventory' && (
          <InventoryTable />
        )}
      </main>
    </div>
  )
}

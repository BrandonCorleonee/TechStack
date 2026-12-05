import { useState, useEffect, useCallback } from 'react'
import { SignOut, UserCircle } from '@phosphor-icons/react'
import { Sidebar } from './components/Sidebar'
import type { AppView } from './components/Sidebar'
import { KanbanBoard } from './views/KanbanBoard'
import IntakeForm from './views/IntakeForm'
import TechDetail from './views/TechDetail'
import InventoryTable from './views/InventoryTable'
import TeamView from './views/TeamView'
import LoginView from './views/LoginView'
import { api, ApiError } from './api/client'
import type { AuthUser } from './api/client'
import type { EstadoOrden, OrdenServicio } from './types'

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('techstack_user')
    const token = localStorage.getItem('techstack_token')
    if (!saved || !token) return null
    try {
      return JSON.parse(saved) as AuthUser
    } catch {
      return null
    }
  })

  const [view, setView] = useState<AppView>('kanban')
  const [selectedOrdenId, setSelectedOrdenId] = useState<number | null>(null)
  const [lowStockCount, setLowStockCount] = useState(0)
  const [apiOnline, setApiOnline] = useState<boolean | null>(null)

  const [ordenes, setOrdenes] = useState<OrdenServicio[]>([])
  const [ordenesLoading, setOrdenesLoading] = useState(true)
  const [ordenesError, setOrdenesError] = useState<string | null>(null)

  const handleLogout = useCallback(() => {
    localStorage.removeItem('techstack_token')
    localStorage.removeItem('techstack_user')
    setUser(null)
    setOrdenes([])
    setSelectedOrdenId(null)
    setView('kanban')
  }, [])

  const fetchAlertas = useCallback(async () => {
    try {
      const alertas = await api.getAlertasStock()
      setLowStockCount(alertas.length)
      setApiOnline(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout()
        return
      }
      setApiOnline(false)
    }
  }, [handleLogout])

  const fetchOrdenes = useCallback(async () => {
    setOrdenesLoading(true)
    setOrdenesError(null)
    try {
      const data = await api.listOrdenes()
      setOrdenes(data)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout()
          return
        }
        setOrdenesError(err.message)
      } else {
        setOrdenesError('Error al cargar las ordenes.')
      }
    } finally {
      setOrdenesLoading(false)
    }
  }, [handleLogout])

  useEffect(() => {
    if (!user) return
    fetchAlertas()
    fetchOrdenes()
    const id = setInterval(fetchAlertas, 30_000)
    return () => clearInterval(id)
  }, [user, fetchAlertas, fetchOrdenes])

  if (!user) {
    return <LoginView onLoginSuccess={setUser} />
  }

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

  const selectedFolio = selectedOrdenId
    ? ordenes.find(o => o.id === selectedOrdenId)?.folio
    : undefined

  return (
    <div className="flex flex-col md:flex-row min-h-[100dvh] bg-zinc-950 text-zinc-100">
      <Sidebar
        activeView={view}
        onNavigate={setView}
        lowStockCount={lowStockCount}
        apiOnline={apiOnline}
        selectedFolio={selectedFolio}
        isAdmin={user.rol === 'admin'}
      />

      <main className="flex-1 md:ml-64 overflow-y-auto min-h-[100dvh]">
        <header className="sticky top-0 z-20 flex items-center justify-end gap-3 px-6 py-2.5 bg-zinc-950/85 backdrop-blur border-b border-white/8">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <UserCircle size={16} className="text-emerald-400" weight="fill" />
            <span className="text-zinc-200 font-medium">{user.nombre_completo}</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono text-[10px] uppercase">
              {user.rol}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 text-xs text-zinc-400 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/10 transition-colors"
            title="Cerrar sesión"
          >
            <SignOut size={14} />
            <span>Salir</span>
          </button>
        </header>

        {view === 'kanban' && (
          <div className="p-6">
            <KanbanBoard
              ordenes={ordenes}
              loading={ordenesLoading}
              error={ordenesError}
              currentUser={user}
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
            currentUser={user}
            onBack={() => setView('kanban')}
            onOrderUpdated={fetchOrdenes}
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

        {view === 'team' && user.rol === 'admin' && (
          <TeamView />
        )}
      </main>
    </div>
  )
}
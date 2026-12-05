import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowsClockwise,
  Desktop,
  Laptop,
  LockKey,
  MagnifyingGlass,
  Plus,
  SecurityCamera,
  User,
  Wrench,
} from "@phosphor-icons/react";
import { ESTADOS_ORDEN, type EstadoOrden, type OrdenServicio } from "../types";
import type { AuthUser } from "../api/client";
import { formatCurrency } from "../lib/format";

interface KanbanBoardProps {
  ordenes: OrdenServicio[];
  loading: boolean;
  error: string | null;
  currentUser?: AuthUser | null;
  onRefresh: () => void;
  onAdvanceEstado: (ordenId: number, nextEstado: EstadoOrden) => Promise<void>;
  onSelectOrder: (ordenId: number) => void;
  onNewOrder: () => void;
}

function getNextEstado(current: EstadoOrden): EstadoOrden | null {
  const index = ESTADOS_ORDEN.indexOf(current);
  if (index === -1 || index >= ESTADOS_ORDEN.length - 1) return null;
  return ESTADOS_ORDEN[index + 1];
}

function EquipmentIcon({ tipo }: { tipo: string }) {
  const normalized = tipo.toLowerCase();
  if (normalized.includes("cctv") || normalized.includes("dvr")) {
    return <SecurityCamera size={14} className="text-zinc-400 shrink-0" />;
  }
  if (normalized.includes("pc") || normalized.includes("escritorio")) {
    return <Desktop size={14} className="text-zinc-400 shrink-0" />;
  }
  return <Laptop size={14} className="text-zinc-400 shrink-0" />;
}

export function KanbanBoard({
  ordenes,
  loading,
  error,
  currentUser,
  onRefresh,
  onAdvanceEstado,
  onSelectOrder,
  onNewOrder,
}: KanbanBoardProps) {
  const [search, setSearch] = useState("");
  const [advancingId, setAdvancingId] = useState<number | null>(null);

  const filteredOrdenes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ordenes;
    return ordenes.filter(
      (o) =>
        o.folio.toLowerCase().includes(q) ||
        o.cliente.nombre.toLowerCase().includes(q) ||
        o.equipo.marca_modelo.toLowerCase().includes(q) ||
        o.falla_reportada.toLowerCase().includes(q) ||
        (o.tecnico?.nombre_completo.toLowerCase().includes(q) ?? false)
    );
  }, [ordenes, search]);

  const grouped = useMemo(() => {
    const map = new Map<EstadoOrden, OrdenServicio[]>();
    for (const estado of ESTADOS_ORDEN) {
      map.set(estado, []);
    }
    for (const orden of filteredOrdenes) {
      const list = map.get(orden.estado);
      if (list) list.push(orden);
    }
    return map;
  }, [filteredOrdenes]);

  const handleAdvance = async (orden: OrdenServicio) => {
    const next = getNextEstado(orden.estado);
    if (!next) return;
    setAdvancingId(orden.id);
    try {
      await onAdvanceEstado(orden.id, next);
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Tablero de Órdenes Activas
          </h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Seguimiento operativo y asignación exclusiva por técnico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <MagnifyingGlass
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar folio, cliente o técnico"
              aria-label="Buscar órdenes"
              className="w-60 pl-9 pr-3 py-2 text-sm rounded-md bg-zinc-900 border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium bg-zinc-900 border border-white/10 text-zinc-200 hover:bg-zinc-800 active:scale-[0.98] whitespace-nowrap transition-colors"
          >
            <ArrowsClockwise size={15} />
            Actualizar
          </button>

          <button
            type="button"
            onClick={onNewOrder}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm font-semibold bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-[0.98] whitespace-nowrap transition-colors"
          >
            <Plus size={15} weight="bold" />
            Nueva Orden
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {ESTADOS_ORDEN.map((estado) => (
            <div
              key={estado}
              className="rounded-lg bg-zinc-900/50 border border-white/10 p-3 space-y-3"
            >
              <div className="h-5 w-28 bg-zinc-800 rounded animate-pulse" />
              <div className="h-32 bg-zinc-800/70 rounded-lg animate-pulse" />
              <div className="h-32 bg-zinc-800/50 rounded-lg animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {ESTADOS_ORDEN.map((estado) => {
            const items = grouped.get(estado) ?? [];
            return (
              <section
                key={estado}
                aria-label={`Columna ${estado}`}
                className="rounded-lg bg-zinc-900/50 border border-white/10 flex flex-col min-h-[260px]"
              >
                <div className="px-3.5 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    {estado}
                  </h2>
                  <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded bg-zinc-950 border border-white/10 text-zinc-300">
                    {items.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <div className="h-28 rounded-md border border-dashed border-white/10 flex items-center justify-center px-3 text-center">
                      <p className="text-xs text-zinc-500">
                        Sin órdenes en esta etapa
                      </p>
                    </div>
                  ) : (
                    items.map((orden) => {
                      const nextEstado = getNextEstado(orden.estado);
                      const isAdvancing = advancingId === orden.id;
                      const isLockedForMe =
                        Boolean(orden.tecnico) &&
                        Boolean(currentUser) &&
                        orden.tecnico?.username !== currentUser?.username &&
                        currentUser?.rol !== "admin";

                      return (
                        <article
                          key={orden.id}
                          className="rounded-lg bg-zinc-900/80 border border-white/10 p-3.5 hover:border-white/20 transition-colors flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400">
                              {orden.folio}
                            </span>
                            <span className="font-mono tabular-nums text-xs font-semibold text-zinc-100">
                              {formatCurrency(orden.total_estimado)}
                            </span>
                          </div>

                          <div>
                            <p className="text-sm font-medium text-zinc-100 truncate">
                              {orden.cliente.nombre}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1 text-xs text-zinc-300">
                              <EquipmentIcon tipo={orden.equipo.tipo} />
                              <span className="truncate">
                                {orden.equipo.marca_modelo}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                            {orden.falla_reportada}
                          </p>

                          {/* Responsable actual de la orden */}
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-950/70 border border-white/5 text-[11px]">
                            <User
                              size={12}
                              weight="fill"
                              className={
                                orden.tecnico ? "text-emerald-400 shrink-0" : "text-zinc-500 shrink-0"
                              }
                            />
                            <span className="truncate text-zinc-300">
                              {orden.tecnico ? orden.tecnico.nombre_completo : "Sin asignar"}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectOrder(orden.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 hover:text-emerald-400 whitespace-nowrap transition-colors"
                            >
                              <Wrench size={13} />
                              Detalle
                            </button>

                            {nextEstado && (
                              isLockedForMe ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-800/80 border border-white/10 text-zinc-500 text-[11px] font-medium"
                                  title={`En trabajo por ${orden.tecnico?.nombre_completo}`}
                                >
                                  <LockKey size={11} />
                                  Bloqueada
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isAdvancing}
                                  onClick={() => handleAdvance(orden)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-[11px] font-medium min-w-0 active:scale-[0.98] disabled:opacity-50 transition-colors"
                                  title={`Avanzar a ${nextEstado}`}
                                >
                                  <span className="truncate">
                                    {isAdvancing ? "Guardando..." : nextEstado}
                                  </span>
                                  <ArrowRight size={11} className="shrink-0" />
                                </button>
                              )
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
import {
  Kanban,
  PlusCircle,
  Wrench,
  Package,
  WarningCircle,
  Cpu,
  Users,
} from "@phosphor-icons/react";

export type AppView = "kanban" | "intake" | "detail" | "inventory" | "team";

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  lowStockCount: number;
  selectedFolio?: string;
  apiOnline: boolean | null;
  isAdmin?: boolean;
}

export function Sidebar({
  activeView,
  onNavigate,
  lowStockCount,
  selectedFolio,
  apiOnline,
  isAdmin = false,
}: SidebarProps) {
  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Kanban;
    badge?: string | number;
    badgeTone?: "emerald" | "amber";
  }> = [
    {
      id: "kanban",
      label: "Tablero Kanban",
      icon: Kanban,
    },
    {
      id: "intake",
      label: "Recepción Rápida",
      icon: PlusCircle,
    },
    {
      id: "detail",
      label: "Detalle Técnico",
      icon: Wrench,
      badge: selectedFolio,
      badgeTone: "emerald",
    },
    {
      id: "inventory",
      label: "Inventario",
      icon: Package,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
      badgeTone: "amber",
    },
    ...(isAdmin
      ? [
          {
            id: "team" as AppView,
            label: "Equipo / Usuarios",
            icon: Users,
          },
        ]
      : []),
  ];

  return (
    <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-white/10 bg-zinc-950 flex flex-col justify-between md:fixed md:inset-y-0 md:left-0">
      <div>
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-3">
          <div className="h-8 w-8 rounded-md bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Cpu size={18} weight="duotone" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-zinc-100 truncate">
              TechStack
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              Soporte Técnico &amp; Sistemas
            </p>
          </div>
        </div>

        <nav className="p-3 grid grid-cols-2 md:grid-cols-1 gap-1.5" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap active:scale-[0.98] ${
                  isActive
                    ? "bg-zinc-900 text-zinc-100 border border-white/10"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={17}
                    weight={isActive ? "fill" : "regular"}
                    className={isActive ? "text-emerald-400 shrink-0" : "shrink-0"}
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {item.badge !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded border ${
                      item.badgeTone === "amber"
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {lowStockCount > 0 && (
          <div className="mx-3 mt-2 p-3 rounded-lg bg-zinc-900/80 border border-amber-500/25">
            <div className="flex items-start gap-2.5">
              <WarningCircle
                size={16}
                weight="fill"
                className="text-amber-400 shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-100">
                  Alertas de stock bajo
                </p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  <span className="font-mono tabular-nums text-amber-300 font-semibold">
                    {lowStockCount}
                  </span>{" "}
                  {lowStockCount === 1 ? "refacción requiere" : "refacciones requieren"} reabastecimiento.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="hidden md:flex items-center justify-between px-4 py-3 border-t border-white/10 text-xs text-zinc-400">
        <span>API Backend</span>
        <span className="flex items-center gap-1.5 font-mono text-[11px]">
          <span
            className={`h-2 w-2 rounded-full ${
              apiOnline === true
                ? "bg-emerald-500"
                : apiOnline === false
                  ? "bg-red-500"
                  : "bg-zinc-600"
            }`}
          />
          {apiOnline === true
            ? "127.0.0.1:8000"
            : apiOnline === false
              ? "Sin conexión"
              : "Verificando"}
        </span>
      </div>
    </aside>
  );
}
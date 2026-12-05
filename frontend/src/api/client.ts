import type {
  ChecklistDiagnostico,
  ChecklistUpdatePayload,
  Cliente,
  ClienteCreatePayload,
  DetalleInsumo,
  Equipo,
  EquipoCreatePayload,
  EstadoOrden,
  InventarioPieza,
  InsumoPayload,
  OrdenCreatePayload,
  OrdenServicio,
  PiezaCreatePayload,
  Usuario,
  UsuarioCreatePayload,
} from "../types";

export const API_BASE_URL = "http://127.0.0.1:8000";

export interface AuthUser {
  id?: number;
  username: string;
  nombre_completo: string;
  rol: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem("techstack_token");
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail)) {
        detail = body.detail
          .map((item) =>
            typeof item === "object" && item && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : JSON.stringify(item)
          )
          .join("; ");
      }
    } catch {
      // Ignore JSON parse errors on non-JSON error bodies
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const api = {
  health: () => request<{ status: string }>("/health"),

  // Autenticación y Equipo
  login: (username: string, password: string) =>
    request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  listUsuarios: () => request<Usuario[]>("/auth/usuarios"),
  createUsuario: (payload: UsuarioCreatePayload) =>
    request<Usuario>("/auth/usuarios", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Clientes
  listClientes: (q?: string) => {
    const params = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    return request<Cliente[]>(`/clientes${params}`);
  },
  createCliente: (payload: ClienteCreatePayload) =>
    request<Cliente>("/clientes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Equipos
  listEquipos: (clienteId?: number) => {
    const params = clienteId ? `?cliente_id=${clienteId}` : "";
    return request<Equipo[]>(`/equipos${params}`);
  },
  createEquipo: (payload: EquipoCreatePayload) =>
    request<Equipo>("/equipos", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Órdenes de servicio
  listOrdenes: () => request<OrdenServicio[]>("/ordenes"),
  getOrden: (id: number) => request<OrdenServicio>(`/ordenes/${id}`),
  createOrden: (payload: OrdenCreatePayload) =>
    request<OrdenServicio>("/ordenes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateOrdenDiagnostico: (id: number, diagnostico_tecnico: string) =>
    request<OrdenServicio>(`/ordenes/${id}`, {
      method: "PUT",
      body: JSON.stringify({ diagnostico_tecnico }),
    }),
  updateOrdenEstado: (id: number, estado: EstadoOrden) =>
    request<OrdenServicio>(`/ordenes/${id}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado }),
    }),
  transferirOrden: (id: number, nuevo_tecnico_id: number) =>
    request<OrdenServicio>(`/ordenes/${id}/transferir`, {
      method: "PATCH",
      body: JSON.stringify({ nuevo_tecnico_id }),
    }),
  updateChecklist: (id: number, payload: ChecklistUpdatePayload) =>
    request<ChecklistDiagnostico>(`/ordenes/${id}/checklist`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  addInsumoToOrden: (ordenId: number, payload: InsumoPayload) =>
    request<DetalleInsumo>(`/ordenes/${ordenId}/insumos`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  removeInsumoFromOrden: (ordenId: number, detalleId: number) =>
    request<OrdenServicio>(`/ordenes/${ordenId}/insumos/${detalleId}`, {
      method: "DELETE",
    }),
  getOrdenPdfUrl: (ordenId: number) => `${API_BASE_URL}/ordenes/${ordenId}/pdf`,

  // Inventario
  listInventario: () => request<InventarioPieza[]>("/inventario"),
  listAlertasStock: () =>
    request<InventarioPieza[]>("/inventario/alertas-stock"),
  getAlertasStock: () =>
    request<InventarioPieza[]>("/inventario/alertas-stock"),
  createPieza: (payload: PiezaCreatePayload) =>
    request<InventarioPieza>("/inventario", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reabastecerPieza: (piezaId: number, cantidad: number) =>
    request<InventarioPieza>(`/inventario/${piezaId}/reabastecer`, {
      method: "PATCH",
      body: JSON.stringify({ cantidad }),
    }),
};
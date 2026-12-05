export type EstadoOrden =
  | "Recibido"
  | "En Diagnóstico"
  | "Esperando Refacción"
  | "Listo"
  | "Entregado";

export const ESTADOS_ORDEN: EstadoOrden[] = [
  "Recibido",
  "En Diagnóstico",
  "Esperando Refacción",
  "Listo",
  "Entregado",
];

export type CategoriaPieza =
  | "Almacenamiento"
  | "RAM"
  | "Cables/Redes"
  | "CCTV"
  | "Consumibles";

export const CATEGORIAS_PIEZA: CategoriaPieza[] = [
  "Almacenamiento",
  "RAM",
  "Cables/Redes",
  "CCTV",
  "Consumibles",
];

export interface Usuario {
  id: number;
  username: string;
  nombre_completo: string;
  rol: string;
}

export interface UsuarioCreatePayload {
  username: string;
  nombre_completo: string;
  password: string;
  rol?: string;
}

export interface Equipo {
  id: number;
  cliente_id: number;
  tipo: string;
  marca_modelo: string;
  numero_serie: string | null;
  especificaciones_json: Record<string, string | number | boolean | null>;
}

export interface Cliente {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  direccion: string | null;
  fecha_registro: string;
  equipos?: Equipo[];
}

export interface ChecklistDiagnostico {
  id: number;
  orden_id: number;
  salud_almacenamiento_pct: number | null;
  temp_cpu_idle_c: number | null;
  limpieza_interna_ok: boolean;
  cambio_pasta_termica: boolean;
  prueba_estres_ok: boolean;
  notas_tecnicas: string | null;
}

export interface InventarioPieza {
  id: number;
  sku: string;
  nombre: string;
  categoria: CategoriaPieza;
  stock_actual: number;
  stock_minimo: number;
  costo_compra: string | number;
  precio_venta: string | number;
}

export interface DetalleInsumo {
  id: number;
  orden_id: number;
  pieza_id: number;
  cantidad: number;
  precio_unitario_aplicado: string | number;
  pieza: InventarioPieza | null;
}

export interface OrdenServicio {
  id: number;
  folio: string;
  cliente_id: number;
  equipo_id: number;
  tecnico_id: number | null;
  tecnico: Usuario | null;
  estado: EstadoOrden;
  falla_reportada: string;
  diagnostico_tecnico: string | null;
  costo_mano_obra: string | number;
  total_estimado: string | number;
  fecha_ingreso: string;
  fecha_entrega: string | null;
  cliente: Cliente;
  equipo: Equipo;
  checklist: ChecklistDiagnostico | null;
  checklist_diagnostico: ChecklistDiagnostico | null;
  detalles_insumos: DetalleInsumo[];
}

export interface ClienteCreatePayload {
  nombre: string;
  telefono: string;
  email?: string | null;
  direccion?: string | null;
}

export interface EquipoCreatePayload {
  cliente_id: number;
  tipo: string;
  marca_modelo: string;
  numero_serie?: string | null;
  especificaciones_json: Record<string, string | number | undefined>;
}

export interface OrdenCreatePayload {
  cliente_id: number;
  equipo_id: number;
  falla_reportada: string;
  costo_mano_obra: number;
  total_estimado?: number;
  estado?: EstadoOrden;
}

export interface ChecklistUpdatePayload {
  salud_almacenamiento_pct?: number | null;
  temp_cpu_idle_c?: number | null;
  limpieza_interna_ok?: boolean;
  cambio_pasta_termica?: boolean;
  prueba_estres_ok?: boolean;
  notas_tecnicas?: string | null;
}

export interface PiezaCreatePayload {
  sku: string;
  nombre: string;
  categoria: CategoriaPieza;
  stock_actual: number;
  stock_minimo: number;
  costo_compra: number;
  precio_venta: number;
}

export interface InsumoPayload {
  pieza_id: number;
  cantidad: number;
}
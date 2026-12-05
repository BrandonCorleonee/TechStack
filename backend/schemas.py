"""Pydantic v2 input/output schemas for TechStack backend entities."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

try:
    from .models import CategoriaPieza, EstadoOrden
except ImportError:
    from models import CategoriaPieza, EstadoOrden


# ---------------------------------------------------------------------------
# Usuario
# ---------------------------------------------------------------------------


class UsuarioRead(BaseModel):
    """Serialized technician or administrator profile (without password hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nombre_completo: str
    rol: str


class UsuarioCreate(BaseModel):
    """Payload for administrator to register a new technician."""

    username: str = Field(..., min_length=3, max_length=50)
    nombre_completo: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=4, max_length=100)
    rol: str = Field(default="tecnico", max_length=30)


class TransferirOrdenRequest(BaseModel):
    """Payload to transfer ownership of a service order to another technician."""

    nuevo_tecnico_id: int = Field(..., gt=0)


# ---------------------------------------------------------------------------
# Cliente
# ---------------------------------------------------------------------------


class ClienteBase(BaseModel):
    """Shared fields for customer payloads."""

    nombre: str = Field(..., min_length=1, max_length=150)
    telefono: str = Field(..., min_length=5, max_length=30)
    email: str | None = Field(default=None, max_length=150)
    direccion: str | None = Field(default=None, max_length=255)


class ClienteCreate(ClienteBase):
    """Payload to register a new customer."""


class ClienteUpdate(BaseModel):
    """Partial update payload for a customer."""

    nombre: str | None = Field(default=None, min_length=1, max_length=150)
    telefono: str | None = Field(default=None, min_length=5, max_length=30)
    email: str | None = Field(default=None, max_length=150)
    direccion: str | None = Field(default=None, max_length=255)


class ClienteRead(ClienteBase):
    """Serialized customer representation."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    fecha_registro: datetime


class ClienteWithEquiposRead(ClienteRead):
    """Customer representation including all registered equipment."""

    equipos: list[EquipoRead] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Equipo
# ---------------------------------------------------------------------------


class EquipoSpecsComputo(BaseModel):
    """Validated specifications structure for Laptop and PC Escritorio."""

    model_config = ConfigDict(extra="allow")

    cpu: str | None = None
    ram: str | None = None
    almacenamiento: str | None = None
    gpu: str | None = None
    pantalla: str | None = None
    fuente: str | None = None


class EquipoSpecsCCTV(BaseModel):
    """Validated specifications structure for Kit CCTV / DVR."""

    model_config = ConfigDict(extra="allow")

    canales_dvr: int | None = Field(default=None, gt=0)
    resolucion_maxima: str | None = None
    almacenamiento: str | None = None
    camaras_instaladas: int | None = Field(default=None, ge=0)
    tecnologia: str | None = None


def validate_especificaciones_por_tipo(
    tipo: str, especificaciones: dict[str, Any]
) -> dict[str, Any]:
    """Validate equipment specifications JSON according to equipment type."""
    tipo_norm = tipo.strip().lower()
    if "cctv" in tipo_norm or "dvr" in tipo_norm or "nvr" in tipo_norm:
        validated = EquipoSpecsCCTV.model_validate(especificaciones)
        return validated.model_dump(exclude_none=True)
    if any(kw in tipo_norm for kw in ("laptop", "pc", "escritorio", "workstation")):
        validated = EquipoSpecsComputo.model_validate(especificaciones)
        return validated.model_dump(exclude_none=True)
    return especificaciones


class EquipoBase(BaseModel):
    """Shared fields for equipment payloads."""

    cliente_id: int = Field(..., gt=0)
    tipo: str = Field(..., min_length=1, max_length=80)
    marca_modelo: str = Field(..., min_length=1, max_length=150)
    numero_serie: str | None = Field(default=None, max_length=100)
    especificaciones_json: dict[str, Any] = Field(default_factory=dict)


class EquipoCreate(EquipoBase):
    """Payload to create an equipment record."""

    @model_validator(mode="after")
    def _validate_specs(self) -> EquipoCreate:
        self.especificaciones_json = validate_especificaciones_por_tipo(
            self.tipo, self.especificaciones_json
        )
        return self


class EquipoUpdate(BaseModel):
    """Partial update payload for an equipment record."""

    cliente_id: int | None = Field(default=None, gt=0)
    tipo: str | None = Field(default=None, min_length=1, max_length=80)
    marca_modelo: str | None = Field(default=None, min_length=1, max_length=150)
    numero_serie: str | None = Field(default=None, max_length=100)
    especificaciones_json: dict[str, Any] | None = None


class EquipoRead(EquipoBase):
    """Serialized equipment representation."""

    model_config = ConfigDict(from_attributes=True)

    id: int


# ---------------------------------------------------------------------------
# ChecklistDiagnostico
# ---------------------------------------------------------------------------


class ChecklistDiagnosticoBase(BaseModel):
    """Shared fields for the 1-to-1 diagnostic checklist."""

    salud_almacenamiento_pct: int | None = Field(default=None, ge=0, le=100)
    temp_cpu_idle_c: float | None = Field(default=None, ge=-20.0, le=150.0)
    limpieza_interna_ok: bool = False
    cambio_pasta_termica: bool = False
    prueba_estres_ok: bool = False
    notas_tecnicas: str | None = None


class ChecklistDiagnosticoCreate(ChecklistDiagnosticoBase):
    """Payload to create a checklist attached to an order."""

    orden_id: int | None = Field(default=None, gt=0)


class ChecklistDiagnosticoUpdate(BaseModel):
    """Partial update payload for a diagnostic checklist."""

    salud_almacenamiento_pct: int | None = Field(default=None, ge=0, le=100)
    temp_cpu_idle_c: float | None = Field(default=None, ge=-20.0, le=150.0)
    limpieza_interna_ok: bool | None = None
    cambio_pasta_termica: bool | None = None
    prueba_estres_ok: bool | None = None
    notas_tecnicas: str | None = None


class ChecklistDiagnosticoRead(ChecklistDiagnosticoBase):
    """Serialized diagnostic checklist."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    orden_id: int


# ---------------------------------------------------------------------------
# InventarioPiezas
# ---------------------------------------------------------------------------


class InventarioPiezaBase(BaseModel):
    """Shared fields for inventory items."""

    sku: str = Field(..., min_length=1, max_length=60)
    nombre: str = Field(..., min_length=1, max_length=150)
    categoria: CategoriaPieza
    stock_actual: int = Field(default=0, ge=0)
    stock_minimo: int = Field(default=0, ge=0)
    costo_compra: Decimal = Field(..., ge=Decimal("0.00"))
    precio_venta: Decimal = Field(..., ge=Decimal("0.00"))


class InventarioPiezaCreate(InventarioPiezaBase):
    """Payload to register a new inventory item."""


class InventarioPiezaUpdate(BaseModel):
    """Partial update payload for an inventory item."""

    sku: str | None = Field(default=None, min_length=1, max_length=60)
    nombre: str | None = Field(default=None, min_length=1, max_length=150)
    categoria: CategoriaPieza | None = None
    stock_actual: int | None = Field(default=None, ge=0)
    stock_minimo: int | None = Field(default=None, ge=0)
    costo_compra: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    precio_venta: Decimal | None = Field(default=None, ge=Decimal("0.00"))


class InventarioPiezaRead(InventarioPiezaBase):
    """Serialized inventory item."""

    model_config = ConfigDict(from_attributes=True)

    id: int


class ReabastecerStockRequest(BaseModel):
    """Payload to restock an inventory item."""

    cantidad: int = Field(..., gt=0)
    costo_compra: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    precio_venta: Decimal | None = Field(default=None, ge=Decimal("0.00"))


# ---------------------------------------------------------------------------
# DetalleInsumos
# ---------------------------------------------------------------------------


class DetalleInsumoBase(BaseModel):
    """Shared fields for parts/consumables assigned to a service order."""

    pieza_id: int = Field(..., gt=0)
    cantidad: int = Field(default=1, gt=0)
    precio_unitario_aplicado: Decimal = Field(..., ge=Decimal("0.00"))


class DetalleInsumoCreate(BaseModel):
    """Payload to attach an inventory item to a service order."""

    pieza_id: int = Field(..., gt=0)
    cantidad: int = Field(default=1, gt=0)
    precio_unitario_aplicado: Decimal | None = Field(
        default=None, ge=Decimal("0.00")
    )
    orden_id: int | None = Field(default=None, gt=0)


class DetalleInsumoUpdate(BaseModel):
    """Partial update payload for an order line item."""

    cantidad: int | None = Field(default=None, gt=0)
    precio_unitario_aplicado: Decimal | None = Field(
        default=None, ge=Decimal("0.00")
    )


class DetalleInsumoRead(DetalleInsumoBase):
    """Serialized order line item with optional nested part info."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    orden_id: int
    pieza: InventarioPiezaRead | None = None


# ---------------------------------------------------------------------------
# OrdenServicio
# ---------------------------------------------------------------------------


class OrdenServicioBase(BaseModel):
    """Shared fields for service orders."""

    folio: str = Field(..., min_length=1, max_length=30)
    cliente_id: int = Field(..., gt=0)
    equipo_id: int = Field(..., gt=0)
    tecnico_id: int | None = None
    estado: EstadoOrden = EstadoOrden.RECIBIDO
    falla_reportada: str = Field(..., min_length=1)
    diagnostico_tecnico: str | None = None
    costo_mano_obra: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    total_estimado: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    fecha_entrega: datetime | None = None


class OrdenServicioCreate(BaseModel):
    """Payload to create a service order with auto-generated folio and checklist."""

    folio: str | None = Field(default=None, min_length=1, max_length=30)
    cliente_id: int = Field(..., gt=0)
    equipo_id: int = Field(..., gt=0)
    estado: EstadoOrden = EstadoOrden.RECIBIDO
    falla_reportada: str = Field(..., min_length=1)
    diagnostico_tecnico: str | None = None
    costo_mano_obra: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    total_estimado: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    fecha_entrega: datetime | None = None
    checklist: ChecklistDiagnosticoCreate | None = None
    detalles_insumos: list[DetalleInsumoCreate] = Field(default_factory=list)


class OrdenEstadoUpdate(BaseModel):
    """Payload to transition a service order status."""

    estado: EstadoOrden


class OrdenServicioUpdate(BaseModel):
    """Partial update payload for a service order."""

    estado: EstadoOrden | None = None
    falla_reportada: str | None = Field(default=None, min_length=1)
    diagnostico_tecnico: str | None = None
    costo_mano_obra: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    total_estimado: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    fecha_entrega: datetime | None = None


class OrdenServicioRead(OrdenServicioBase):
    """Serialized service order summary."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    fecha_ingreso: datetime
    tecnico: UsuarioRead | None = None


class OrdenServicioDetailRead(OrdenServicioRead):
    """Detailed service order including client, equipment, checklist, and parts."""

    cliente: ClienteRead
    equipo: EquipoRead
    checklist: ChecklistDiagnosticoRead | None = None
    detalles_insumos: list[DetalleInsumoRead] = Field(default_factory=list)
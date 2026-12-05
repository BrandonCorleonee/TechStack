"""SQLAlchemy ORM models for TechStack technical service and inventory."""

from __future__ import annotations

import enum
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from .database import Base
except ImportError:
    from database import Base


def utcnow() -> datetime:
    """Return a timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    """Persist enum string values rather than member names in SQLite."""
    return [str(member.value) for member in enum_cls]


class EstadoOrden(str, enum.Enum):
    """Lifecycle states for a service order."""

    RECIBIDO = "Recibido"
    EN_DIAGNOSTICO = "En Diagnóstico"
    ESPERANDO_REFACCION = "Esperando Refacción"
    LISTO = "Listo"
    ENTREGADO = "Entregado"


class CategoriaPieza(str, enum.Enum):
    """Inventory categories for replacement parts and consumables."""

    ALMACENAMIENTO = "Almacenamiento"
    RAM = "RAM"
    CABLES_REDES = "Cables/Redes"
    CCTV = "CCTV"
    CONSUMIBLES = "Consumibles"


class Usuario(Base):
    """Technician or administrator user account."""

    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    nombre_completo: Mapped[str] = mapped_column(String(100), nullable=False)
    rol: Mapped[str] = mapped_column(String(30), default="tecnico", nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)


class Cliente(Base):
    """Customer registered in the technical service workshop."""

    __tablename__ = "clientes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    telefono: Mapped[str] = mapped_column(String(30), nullable=False)
    email: Mapped[str | None] = mapped_column(String(150), nullable=True, index=True)
    direccion: Mapped[str | None] = mapped_column(String(255), nullable=True)
    fecha_registro: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    equipos: Mapped[list[Equipo]] = relationship(
        back_populates="cliente",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    ordenes: Mapped[list[OrdenServicio]] = relationship(
        back_populates="cliente",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Equipo(Base):
    """Customer equipment (laptop, desktop PC, CCTV kit, etc.)."""

    __tablename__ = "equipos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    cliente_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tipo: Mapped[str] = mapped_column(String(80), nullable=False)
    marca_modelo: Mapped[str] = mapped_column(String(150), nullable=False)
    numero_serie: Mapped[str | None] = mapped_column(
        String(100), unique=True, nullable=True, index=True
    )
    especificaciones_json: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict
    )

    cliente: Mapped[Cliente] = relationship(back_populates="equipos")
    ordenes: Mapped[list[OrdenServicio]] = relationship(
        back_populates="equipo",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class OrdenServicio(Base):
    """Service order linking a client, an equipment unit, assigned technician, diagnostics, and parts."""

    __tablename__ = "ordenes_servicio"
    __table_args__ = (
        CheckConstraint("costo_mano_obra >= 0", name="ck_orden_costo_mano_obra_nonneg"),
        CheckConstraint("total_estimado >= 0", name="ck_orden_total_estimado_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    folio: Mapped[str] = mapped_column(
        String(30), unique=True, nullable=False, index=True
    )
    cliente_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    equipo_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("equipos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tecnico_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("usuarios.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    estado: Mapped[EstadoOrden] = mapped_column(
        SAEnum(EstadoOrden, values_callable=_enum_values, native_enum=False),
        nullable=False,
        default=EstadoOrden.RECIBIDO,
        index=True,
    )
    falla_reportada: Mapped[str] = mapped_column(Text, nullable=False)
    diagnostico_tecnico: Mapped[str | None] = mapped_column(Text, nullable=True)
    costo_mano_obra: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00")
    )
    total_estimado: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00")
    )
    fecha_ingreso: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    fecha_entrega: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    cliente: Mapped[Cliente] = relationship(back_populates="ordenes")
    equipo: Mapped[Equipo] = relationship(back_populates="ordenes")
    tecnico: Mapped[Usuario | None] = relationship("Usuario")
    checklist: Mapped[ChecklistDiagnostico | None] = relationship(
        back_populates="orden",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    detalles_insumos: Mapped[list[DetalleInsumos]] = relationship(
        back_populates="orden",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ChecklistDiagnostico(Base):
    """1-to-1 technical diagnostic checklist for a service order."""

    __tablename__ = "checklists_diagnostico"
    __table_args__ = (
        CheckConstraint(
            "salud_almacenamiento_pct IS NULL OR (salud_almacenamiento_pct >= 0 AND salud_almacenamiento_pct <= 100)",
            name="ck_checklist_salud_pct_range",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    orden_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("ordenes_servicio.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    salud_almacenamiento_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)
    temp_cpu_idle_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    limpieza_interna_ok: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    cambio_pasta_termica: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    prueba_estres_ok: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    notas_tecnicas: Mapped[str | None] = mapped_column(Text, nullable=True)

    orden: Mapped[OrdenServicio] = relationship(back_populates="checklist")


class InventarioPiezas(Base):
    """Spare parts, networking materials, CCTV hardware, and consumables catalog."""

    __tablename__ = "inventario_piezas"
    __table_args__ = (
        CheckConstraint("stock_actual >= 0", name="ck_pieza_stock_actual_nonneg"),
        CheckConstraint("stock_minimo >= 0", name="ck_pieza_stock_minimo_nonneg"),
        CheckConstraint("costo_compra >= 0", name="ck_pieza_costo_compra_nonneg"),
        CheckConstraint("precio_venta >= 0", name="ck_pieza_precio_venta_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    sku: Mapped[str] = mapped_column(
        String(60), unique=True, nullable=False, index=True
    )
    nombre: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    categoria: Mapped[CategoriaPieza] = mapped_column(
        SAEnum(CategoriaPieza, values_callable=_enum_values, native_enum=False),
        nullable=False,
        index=True,
    )
    stock_actual: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    stock_minimo: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    costo_compra: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    precio_venta: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)

    detalles_insumos: Mapped[list[DetalleInsumos]] = relationship(
        back_populates="pieza",
        passive_deletes=True,
    )


class DetalleInsumos(Base):
    """Association table linking parts consumed by each service order."""

    __tablename__ = "detalle_insumos"
    __table_args__ = (
        CheckConstraint("cantidad > 0", name="ck_detalle_cantidad_positive"),
        CheckConstraint(
            "precio_unitario_aplicado >= 0",
            name="ck_detalle_precio_unitario_nonneg",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    orden_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("ordenes_servicio.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    pieza_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("inventario_piezas.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    precio_unitario_aplicado: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False
    )

    orden: Mapped[OrdenServicio] = relationship(back_populates="detalles_insumos")
    pieza: Mapped[InventarioPiezas] = relationship(back_populates="detalles_insumos")
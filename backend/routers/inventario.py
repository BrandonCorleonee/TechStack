"""Inventory CRUD, low-stock alerts, and restocking endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

try:
    from ..database import get_db
    from ..models import CategoriaPieza, InventarioPiezas
    from ..schemas import (
        InventarioPiezaCreate,
        InventarioPiezaRead,
        InventarioPiezaUpdate,
        ReabastecerStockRequest,
    )
except ImportError:
    from database import get_db
    from models import CategoriaPieza, InventarioPiezas
    from schemas import (
        InventarioPiezaCreate,
        InventarioPiezaRead,
        InventarioPiezaUpdate,
        ReabastecerStockRequest,
    )

router = APIRouter(prefix="/inventario", tags=["Inventario"])


def _get_pieza_or_404(db: Session, pieza_id: int) -> InventarioPiezas:
    pieza = (
        db.query(InventarioPiezas)
        .filter(InventarioPiezas.id == pieza_id)
        .first()
    )
    if not pieza:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pieza con id {pieza_id} no encontrada.",
        )
    return pieza


@router.get("", response_model=list[InventarioPiezaRead])
def listar_inventario(
    categoria: CategoriaPieza | None = Query(default=None),
    q: str | None = Query(
        default=None, description="Búsqueda por SKU o nombre de pieza."
    ),
    db: Session = Depends(get_db),
) -> list[InventarioPiezas]:
    """List inventory parts with optional category and text filters."""
    query = db.query(InventarioPiezas)
    if categoria is not None:
        query = query.filter(InventarioPiezas.categoria == categoria)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                InventarioPiezas.sku.ilike(term),
                InventarioPiezas.nombre.ilike(term),
            )
        )
    return query.order_by(InventarioPiezas.nombre.asc()).all()


@router.get("/alertas-stock", response_model=list[InventarioPiezaRead])
def obtener_alertas_stock(db: Session = Depends(get_db)) -> list[InventarioPiezas]:
    """Return all inventory parts where stock_actual <= stock_minimo."""
    return (
        db.query(InventarioPiezas)
        .filter(InventarioPiezas.stock_actual <= InventarioPiezas.stock_minimo)
        .order_by(InventarioPiezas.stock_actual.asc(), InventarioPiezas.nombre.asc())
        .all()
    )


@router.get("/{pieza_id}", response_model=InventarioPiezaRead)
def obtener_pieza(
    pieza_id: int, db: Session = Depends(get_db)
) -> InventarioPiezas:
    """Retrieve a single inventory part by ID."""
    return _get_pieza_or_404(db, pieza_id)


@router.post(
    "", response_model=InventarioPiezaRead, status_code=status.HTTP_201_CREATED
)
def crear_pieza(
    payload: InventarioPiezaCreate, db: Session = Depends(get_db)
) -> InventarioPiezas:
    """Register a new part in inventory."""
    pieza = InventarioPiezas(**payload.model_dump())
    db.add(pieza)
    db.commit()
    db.refresh(pieza)
    return pieza


@router.put("/{pieza_id}", response_model=InventarioPiezaRead)
@router.patch("/{pieza_id}", response_model=InventarioPiezaRead)
def actualizar_pieza(
    pieza_id: int,
    payload: InventarioPiezaUpdate,
    db: Session = Depends(get_db),
) -> InventarioPiezas:
    """Update inventory part metadata, pricing, or stock thresholds."""
    pieza = _get_pieza_or_404(db, pieza_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(pieza, field, value)
    db.commit()
    db.refresh(pieza)
    return pieza


@router.post("/{pieza_id}/reabastecer", response_model=InventarioPiezaRead)
@router.patch("/{pieza_id}/reabastecer", response_model=InventarioPiezaRead)
def reabastecer_stock(
    pieza_id: int,
    payload: ReabastecerStockRequest,
    db: Session = Depends(get_db),
) -> InventarioPiezas:
    """Increment stock_actual and optionally update purchase/sale prices."""
    pieza = _get_pieza_or_404(db, pieza_id)
    pieza.stock_actual += payload.cantidad
    if payload.costo_compra is not None:
        pieza.costo_compra = payload.costo_compra
    if payload.precio_venta is not None:
        pieza.precio_venta = payload.precio_venta
    db.commit()
    db.refresh(pieza)
    return pieza


@router.delete("/{pieza_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_pieza(
    pieza_id: int, db: Session = Depends(get_db)
) -> Response:
    """Delete an inventory item (blocked if referenced by a service order)."""
    pieza = _get_pieza_or_404(db, pieza_id)
    db.delete(pieza)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

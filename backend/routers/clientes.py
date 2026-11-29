"""Customer CRUD and search endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

try:
    from ..database import get_db
    from ..models import Cliente
    from ..schemas import (
        ClienteCreate,
        ClienteRead,
        ClienteUpdate,
        ClienteWithEquiposRead,
    )
except ImportError:
    from database import get_db
    from models import Cliente
    from schemas import (
        ClienteCreate,
        ClienteRead,
        ClienteUpdate,
        ClienteWithEquiposRead,
    )

router = APIRouter(prefix="/clientes", tags=["Clientes"])


def _get_cliente_or_404(db: Session, cliente_id: int) -> Cliente:
    cliente = (
        db.query(Cliente)
        .options(selectinload(Cliente.equipos))
        .filter(Cliente.id == cliente_id)
        .first()
    )
    if not cliente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cliente con id {cliente_id} no encontrado.",
        )
    return cliente


@router.get("", response_model=list[ClienteWithEquiposRead])
def listar_clientes(
    q: str | None = Query(
        default=None,
        description="Búsqueda parcial por nombre o teléfono del cliente.",
    ),
    db: Session = Depends(get_db),
) -> list[Cliente]:
    """List customers with their registered equipment, optionally filtered by name or phone."""
    query = db.query(Cliente).options(selectinload(Cliente.equipos))
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(Cliente.nombre.ilike(term), Cliente.telefono.ilike(term))
        )
    return query.order_by(Cliente.id.desc()).all()


@router.get("/{cliente_id}", response_model=ClienteWithEquiposRead)
def obtener_cliente(
    cliente_id: int, db: Session = Depends(get_db)
) -> Cliente:
    """Retrieve a single customer and their registered equipment."""
    return _get_cliente_or_404(db, cliente_id)


@router.post(
    "", response_model=ClienteRead, status_code=status.HTTP_201_CREATED
)
def crear_cliente(
    payload: ClienteCreate, db: Session = Depends(get_db)
) -> Cliente:
    """Register a new customer."""
    cliente = Cliente(**payload.model_dump())
    db.add(cliente)
    db.commit()
    db.refresh(cliente)
    return cliente


@router.put("/{cliente_id}", response_model=ClienteRead)
@router.patch("/{cliente_id}", response_model=ClienteRead)
def actualizar_cliente(
    cliente_id: int, payload: ClienteUpdate, db: Session = Depends(get_db)
) -> Cliente:
    """Update customer details."""
    cliente = _get_cliente_or_404(db, cliente_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cliente, field, value)
    db.commit()
    db.refresh(cliente)
    return cliente


@router.delete("/{cliente_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_cliente(
    cliente_id: int, db: Session = Depends(get_db)
) -> Response:
    """Delete a customer and cascade-remove associated equipment and orders."""
    cliente = _get_cliente_or_404(db, cliente_id)
    db.delete(cliente)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

"""Equipment registration and query endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

try:
    from ..database import get_db
    from ..models import Cliente, Equipo
    from ..schemas import (
        EquipoCreate,
        EquipoRead,
        EquipoUpdate,
        validate_especificaciones_por_tipo,
    )
except ImportError:
    from database import get_db
    from models import Cliente, Equipo
    from schemas import (
        EquipoCreate,
        EquipoRead,
        EquipoUpdate,
        validate_especificaciones_por_tipo,
    )

router = APIRouter(prefix="/equipos", tags=["Equipos"])


def _get_equipo_or_404(db: Session, equipo_id: int) -> Equipo:
    equipo = db.query(Equipo).filter(Equipo.id == equipo_id).first()
    if not equipo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Equipo con id {equipo_id} no encontrado.",
        )
    return equipo


@router.get("", response_model=list[EquipoRead])
def listar_equipos(
    cliente_id: int | None = Query(default=None, gt=0),
    tipo: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Equipo]:
    """List registered equipment, optionally filtered by client or equipment type."""
    query = db.query(Equipo)
    if cliente_id is not None:
        query = query.filter(Equipo.cliente_id == cliente_id)
    if tipo and tipo.strip():
        query = query.filter(Equipo.tipo.ilike(f"%{tipo.strip()}%"))
    return query.order_by(Equipo.id.desc()).all()


@router.get("/{equipo_id}", response_model=EquipoRead)
def obtener_equipo(equipo_id: int, db: Session = Depends(get_db)) -> Equipo:
    """Retrieve a single equipment record."""
    return _get_equipo_or_404(db, equipo_id)


@router.post("", response_model=EquipoRead, status_code=status.HTTP_201_CREATED)
def crear_equipo(
    payload: EquipoCreate, db: Session = Depends(get_db)
) -> Equipo:
    """Register a new equipment unit linked to an existing customer."""
    cliente = (
        db.query(Cliente).filter(Cliente.id == payload.cliente_id).first()
    )
    if not cliente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cliente con id {payload.cliente_id} no encontrado.",
        )

    equipo = Equipo(**payload.model_dump())
    db.add(equipo)
    db.commit()
    db.refresh(equipo)
    return equipo


@router.put("/{equipo_id}", response_model=EquipoRead)
@router.patch("/{equipo_id}", response_model=EquipoRead)
def actualizar_equipo(
    equipo_id: int, payload: EquipoUpdate, db: Session = Depends(get_db)
) -> Equipo:
    """Update equipment fields and re-validate specifications JSON by type."""
    equipo = _get_equipo_or_404(db, equipo_id)
    updates = payload.model_dump(exclude_unset=True)

    if "cliente_id" in updates:
        cliente = (
            db.query(Cliente)
            .filter(Cliente.id == updates["cliente_id"])
            .first()
        )
        if not cliente:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Cliente con id {updates['cliente_id']} no encontrado.",
            )

    target_tipo = updates.get("tipo", equipo.tipo)
    if "especificaciones_json" in updates or "tipo" in updates:
        specs = updates.get(
            "especificaciones_json", equipo.especificaciones_json
        )
        try:
            updates["especificaciones_json"] = validate_especificaciones_por_tipo(
                target_tipo, specs
            )
        except ValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=exc.errors(),
            ) from exc

    for field, value in updates.items():
        setattr(equipo, field, value)

    db.commit()
    db.refresh(equipo)
    return equipo


@router.delete("/{equipo_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_equipo(
    equipo_id: int, db: Session = Depends(get_db)
) -> Response:
    """Delete an equipment unit."""
    equipo = _get_equipo_or_404(db, equipo_id)
    db.delete(equipo)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

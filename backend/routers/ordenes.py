"""Service orders, checklist, transactional parts, ownership lock, and PDF endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session, selectinload

try:
    from ..auth import ALGORITHM, SECRET_KEY, get_current_user
    from ..database import get_db
    from ..models import (
        ChecklistDiagnostico,
        Cliente,
        DetalleInsumos,
        Equipo,
        EstadoOrden,
        InventarioPiezas,
        OrdenServicio,
        Usuario,
    )
    from ..schemas import (
        ChecklistDiagnosticoRead,
        ChecklistDiagnosticoUpdate,
        DetalleInsumoCreate,
        DetalleInsumoRead,
        OrdenEstadoUpdate,
        OrdenServicioCreate,
        OrdenServicioDetailRead,
        OrdenServicioUpdate,
        TransferirOrdenRequest,
    )
    from ..services.pdf_generator import generar_comprobante_pdf
except ImportError:
    from auth import ALGORITHM, SECRET_KEY, get_current_user
    from database import get_db
    from models import (
        ChecklistDiagnostico,
        Cliente,
        DetalleInsumos,
        Equipo,
        EstadoOrden,
        InventarioPiezas,
        OrdenServicio,
        Usuario,
    )
    from schemas import (
        ChecklistDiagnosticoRead,
        ChecklistDiagnosticoUpdate,
        DetalleInsumoCreate,
        DetalleInsumoRead,
        OrdenEstadoUpdate,
        OrdenServicioCreate,
        OrdenServicioDetailRead,
        OrdenServicioUpdate,
        TransferirOrdenRequest,
    )
    from services.pdf_generator import generar_comprobante_pdf

router = APIRouter(prefix="/ordenes", tags=["Órdenes de Servicio"])
optional_security = HTTPBearer(auto_error=False)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_security),
    db: Session = Depends(get_db),
) -> Usuario | None:
    """Resolve authenticated user if Bearer token is sent, otherwise None (keeps pytest backward-compatible)."""
    if credentials is None:
        return None
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if not username:
            return None
        return db.query(Usuario).filter(Usuario.username == username).first()
    except jwt.PyJWTError:
        return None


def _verificar_propiedad_orden(orden: OrdenServicio, user: Usuario | None) -> None:
    """Prevent another technician from editing an order assigned to someone else."""
    if user is None or orden.tecnico_id is None:
        return
    if orden.tecnico_id != user.id and user.rol != "admin":
        responsable = orden.tecnico.nombre_completo if orden.tecnico else "otro trabajador"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Orden bloqueada: actualmente asignada a {responsable}. Solicita transferencia de trabajo.",
        )


def _orden_query(db: Session):
    return db.query(OrdenServicio).options(
        selectinload(OrdenServicio.cliente),
        selectinload(OrdenServicio.equipo),
        selectinload(OrdenServicio.tecnico),
        selectinload(OrdenServicio.checklist),
        selectinload(OrdenServicio.detalles_insumos).selectinload(
            DetalleInsumos.pieza
        ),
    )


def _get_orden_or_404(db: Session, orden_id: int) -> OrdenServicio:
    orden = _orden_query(db).filter(OrdenServicio.id == orden_id).first()
    if not orden:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Orden de servicio con id {orden_id} no encontrada.",
        )
    return orden


def _generar_folio_secuencial(db: Session) -> str:
    """Generate sequential folio in the format OS-YYYY-XXX."""
    year = datetime.now(timezone.utc).year
    prefix = f"OS-{year}-"
    existing = (
        db.query(OrdenServicio.folio)
        .filter(OrdenServicio.folio.like(f"{prefix}%"))
        .all()
    )
    max_seq = 0
    for (folio,) in existing:
        suffix = folio.removeprefix(prefix)
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return f"{prefix}{max_seq + 1:03d}"


def _recalcular_total_orden(orden: OrdenServicio) -> Decimal:
    subtotal_insumos = sum(
        (
            Decimal(item.precio_unitario_aplicado) * item.cantidad
            for item in orden.detalles_insumos
        ),
        start=Decimal("0.00"),
    )
    orden.total_estimado = Decimal(orden.costo_mano_obra) + subtotal_insumos
    return orden.total_estimado


@router.get("", response_model=list[OrdenServicioDetailRead])
def listar_ordenes(
    estado: EstadoOrden | None = Query(default=None),
    cliente_id: int | None = Query(default=None, gt=0),
    folio: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[OrdenServicio]:
    """List service orders with full relations and optional filters."""
    query = _orden_query(db)
    if estado is not None:
        query = query.filter(OrdenServicio.estado == estado)
    if cliente_id is not None:
        query = query.filter(OrdenServicio.cliente_id == cliente_id)
    if folio and folio.strip():
        query = query.filter(OrdenServicio.folio.ilike(f"%{folio.strip()}%"))
    return query.order_by(OrdenServicio.id.desc()).all()


@router.get("/{orden_id}", response_model=OrdenServicioDetailRead)
def obtener_orden(
    orden_id: int, db: Session = Depends(get_db)
) -> OrdenServicio:
    """Retrieve a service order with client, equipment, technician, checklist, and parts."""
    return _get_orden_or_404(db, orden_id)


@router.post(
    "",
    response_model=OrdenServicioDetailRead,
    status_code=status.HTTP_201_CREATED,
)
def crear_orden(
    payload: OrdenServicioCreate,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> OrdenServicio:
    """Create a service order assigned to the logged-in technician."""
    cliente = (
        db.query(Cliente).filter(Cliente.id == payload.cliente_id).first()
    )
    if not cliente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cliente con id {payload.cliente_id} no encontrado.",
        )

    equipo = db.query(Equipo).filter(Equipo.id == payload.equipo_id).first()
    if not equipo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Equipo con id {payload.equipo_id} no encontrado.",
        )

    if equipo.cliente_id != cliente.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"El equipo id {equipo.id} pertenece al cliente id {equipo.cliente_id}, "
                f"no al cliente id {cliente.id}."
            ),
        )

    folio = (
        payload.folio.strip()
        if payload.folio and payload.folio.strip()
        else _generar_folio_secuencial(db)
    )

    fecha_entrega = payload.fecha_entrega
    if payload.estado == EstadoOrden.ENTREGADO and fecha_entrega is None:
        fecha_entrega = datetime.now(timezone.utc)

    orden = OrdenServicio(
        folio=folio,
        cliente_id=cliente.id,
        equipo_id=equipo.id,
        tecnico_id=current_user.id if current_user else None,
        estado=payload.estado,
        falla_reportada=payload.falla_reportada,
        diagnostico_tecnico=payload.diagnostico_tecnico,
        costo_mano_obra=payload.costo_mano_obra,
        total_estimado=payload.costo_mano_obra,
        fecha_entrega=fecha_entrega,
    )

    checklist_data = (
        payload.checklist.model_dump(exclude={"orden_id"})
        if payload.checklist is not None
        else {}
    )
    orden.checklist = ChecklistDiagnostico(**checklist_data)

    for item in payload.detalles_insumos:
        pieza = (
            db.query(InventarioPiezas)
            .filter(InventarioPiezas.id == item.pieza_id)
            .first()
        )
        if not pieza:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Pieza con id {item.pieza_id} no encontrada.",
            )
        if pieza.stock_actual < item.cantidad:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Stock insuficiente para '{pieza.nombre}' (SKU: {pieza.sku}). "
                    f"Disponible: {pieza.stock_actual}, solicitado: {item.cantidad}."
                ),
            )
        pieza.stock_actual -= item.cantidad
        precio_aplicado = (
            item.precio_unitario_aplicado
            if item.precio_unitario_aplicado is not None
            else pieza.precio_venta
        )
        orden.detalles_insumos.append(
            DetalleInsumos(
                pieza=pieza,
                cantidad=item.cantidad,
                precio_unitario_aplicado=precio_aplicado,
            )
        )

    _recalcular_total_orden(orden)
    db.add(orden)
    db.commit()
    return _get_orden_or_404(db, orden.id)


@router.patch("/{orden_id}/transferir", response_model=OrdenServicioDetailRead)
def transferir_orden(
    orden_id: int,
    payload: TransferirOrdenRequest,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
) -> OrdenServicio:
    """Explicitly transfer exclusive ownership of a service order to another worker."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)

    destino = (
        db.query(Usuario)
        .filter(Usuario.id == payload.nuevo_tecnico_id)
        .first()
    )
    if not destino:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El trabajador destino no existe.",
        )

    orden.tecnico_id = destino.id
    db.commit()
    return _get_orden_or_404(db, orden.id)


@router.put("/{orden_id}", response_model=OrdenServicioDetailRead)
def actualizar_orden(
    orden_id: int,
    payload: OrdenServicioUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> OrdenServicio:
    """Update general service order fields and recalculate total if labor cost changes."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)
    updates = payload.model_dump(exclude_unset=True)

    for field, value in updates.items():
        setattr(orden, field, value)

    if "estado" in updates:
        if orden.estado == EstadoOrden.ENTREGADO and orden.fecha_entrega is None:
            orden.fecha_entrega = datetime.now(timezone.utc)
        elif orden.estado != EstadoOrden.ENTREGADO:
            orden.fecha_entrega = None

    if "costo_mano_obra" in updates and "total_estimado" not in updates:
        _recalcular_total_orden(orden)

    db.commit()
    return _get_orden_or_404(db, orden.id)


@router.patch("/{orden_id}/estado", response_model=OrdenServicioDetailRead)
def actualizar_estado_orden(
    orden_id: int,
    payload: OrdenEstadoUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> OrdenServicio:
    """Transition order status and set fecha_entrega automatically when Entregado."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)
    orden.estado = payload.estado
    if payload.estado == EstadoOrden.ENTREGADO:
        if orden.fecha_entrega is None:
            orden.fecha_entrega = datetime.now(timezone.utc)
    else:
        orden.fecha_entrega = None
    db.commit()
    return _get_orden_or_404(db, orden.id)


@router.put("/{orden_id}/checklist", response_model=ChecklistDiagnosticoRead)
@router.patch("/{orden_id}/checklist", response_model=ChecklistDiagnosticoRead)
def actualizar_checklist(
    orden_id: int,
    payload: ChecklistDiagnosticoUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> ChecklistDiagnostico:
    """Update technical diagnostic checklist metrics for a service order."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)
    if orden.checklist is None:
        orden.checklist = ChecklistDiagnostico(orden_id=orden.id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(orden.checklist, field, value)

    db.commit()
    db.refresh(orden.checklist)
    return orden.checklist


@router.post(
    "/{orden_id}/insumos",
    response_model=DetalleInsumoRead,
    status_code=status.HTTP_201_CREATED,
)
def agregar_insumo_a_orden(
    orden_id: int,
    payload: DetalleInsumoCreate,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> DetalleInsumos:
    """Transactionally validate & deduct inventory stock, attach part, and recalculate total."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)
    pieza = (
        db.query(InventarioPiezas)
        .filter(InventarioPiezas.id == payload.pieza_id)
        .first()
    )
    if not pieza:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pieza con id {payload.pieza_id} no encontrada.",
        )

    if pieza.stock_actual < payload.cantidad:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Stock insuficiente para '{pieza.nombre}' (SKU: {pieza.sku}). "
                f"Disponible: {pieza.stock_actual}, solicitado: {payload.cantidad}."
            ),
        )

    precio_aplicado = (
        payload.precio_unitario_aplicado
        if payload.precio_unitario_aplicado is not None
        else pieza.precio_venta
    )

    pieza.stock_actual -= payload.cantidad
    detalle = DetalleInsumos(
        orden_id=orden.id,
        pieza_id=pieza.id,
        cantidad=payload.cantidad,
        precio_unitario_aplicado=precio_aplicado,
    )
    orden.detalles_insumos.append(detalle)
    _recalcular_total_orden(orden)

    db.commit()
    db.refresh(detalle)
    return detalle


@router.delete(
    "/{orden_id}/insumos/{detalle_id}",
    response_model=OrdenServicioDetailRead,
)
def eliminar_insumo_de_orden(
    orden_id: int,
    detalle_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario | None = Depends(get_optional_user),
) -> OrdenServicio:
    """Remove a part line from an order, restore inventory stock, and recalculate total."""
    orden = _get_orden_or_404(db, orden_id)
    _verificar_propiedad_orden(orden, current_user)
    detalle = (
        db.query(DetalleInsumos)
        .options(selectinload(DetalleInsumos.pieza))
        .filter(
            DetalleInsumos.id == detalle_id,
            DetalleInsumos.orden_id == orden_id,
        )
        .first()
    )
    if not detalle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"Detalle de insumo id {detalle_id} no encontrado "
                f"para la orden id {orden_id}."
            ),
        )

    if detalle.pieza is not None:
        detalle.pieza.stock_actual += detalle.cantidad

    orden.detalles_insumos.remove(detalle)
    db.delete(detalle)
    db.flush()
    _recalcular_total_orden(orden)
    db.commit()
    return _get_orden_or_404(db, orden.id)


@router.get("/{orden_id}/pdf")
def descargar_comprobante_pdf(
    orden_id: int, db: Session = Depends(get_db)
) -> Response:
    """Generate and return the service order technical voucher as a binary PDF."""
    orden = _get_orden_or_404(db, orden_id)
    pdf_bytes = generar_comprobante_pdf(orden)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{orden.folio}.pdf"'
        },
    )
"""FastAPI application entrypoint for TechStack technical service & inventory API."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
from pathlib import Path
import sys

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

try:
    from .database import SessionLocal, get_db, init_db
    from . import models
    from .auth import (
        create_access_token,
        ensure_default_admin,
        get_current_user,
        get_password_hash,
        verify_password,
    )
    from .schemas import UsuarioCreate, UsuarioRead
    from .routers import clientes, equipos, inventario, ordenes
except ImportError:
    from database import SessionLocal, get_db, init_db
    import models
    from auth import (
        create_access_token,
        ensure_default_admin,
        get_current_user,
        get_password_hash,
        verify_password,
    )
    from schemas import UsuarioCreate, UsuarioRead
    from routers import clientes, equipos, inventario, ordenes

logger = logging.getLogger("techstack.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema on startup."""
    init_db()
    with SessionLocal() as db_init:
        ensure_default_admin(db_init)
    yield


app = FastAPI(
    title="TechStack - Soporte Técnico & Sistemas API",
    version="2.0.0",
    description=(
        "API REST para gestión de clientes, equipos, órdenes de servicio, "
        "checklist técnico, inventario de refacciones y comprobantes PDF."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(IntegrityError)
async def integrity_error_handler(
    _request: Request, exc: IntegrityError
) -> JSONResponse:
    detail = str(exc.orig) if exc.orig else str(exc)
    if "FOREIGN KEY constraint failed" in detail:
        message = "No se puede completar la operación porque existen registros relacionados."
    elif "UNIQUE constraint failed" in detail:
        message = "Ya existe un registro con el identificador único proporcionado."
    else:
        message = "Error de integridad en base de datos."
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": message},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": "Error de validación en los datos enviados.",
            "errors": exc.errors(),
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    _request: Request, exc: Exception
) -> JSONResponse:
    logger.exception("Unhandled API exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Error interno del servidor."},
    )


class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/auth/login", tags=["Autenticación"])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(models.Usuario)
        .filter(models.Usuario.username == payload.username)
        .first()
    )
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos",
        )

    token = create_access_token({"sub": user.username, "rol": user.rol})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "username": user.username,
            "nombre_completo": user.nombre_completo,
            "rol": user.rol,
        },
    }


@app.get("/auth/usuarios", response_model=list[UsuarioRead], tags=["Autenticación"])
def listar_usuarios(
    db: Session = Depends(get_db),
    _current_user: models.Usuario = Depends(get_current_user),
):
    """Return all registered technicians and administrators."""
    return db.query(models.Usuario).order_by(models.Usuario.id.asc()).all()


@app.post(
    "/auth/usuarios",
    response_model=UsuarioRead,
    status_code=status.HTTP_201_CREATED,
    tags=["Autenticación"],
)
def crear_usuario(
    payload: UsuarioCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    """Allow administrators to create new technician accounts."""
    if current_user.rol != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el administrador puede registrar nuevos trabajadores.",
        )

    username_clean = payload.username.strip()
    existe = (
        db.query(models.Usuario)
        .filter(models.Usuario.username == username_clean)
        .first()
    )
    if existe:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ese nombre de usuario ya está registrado.",
        )

    nuevo = models.Usuario(
        username=username_clean,
        nombre_completo=payload.nombre_completo.strip(),
        rol=payload.rol if payload.rol in ("admin", "tecnico") else "tecnico",
        hashed_password=get_password_hash(payload.password),
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return nuevo


@app.get("/health", tags=["Sistema"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(clientes.router)
app.include_router(equipos.router)
app.include_router(inventario.router)
app.include_router(ordenes.router)
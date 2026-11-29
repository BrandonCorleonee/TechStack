"""FastAPI application entrypoint for TechStack technical service & inventory API."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
from pathlib import Path
import sys

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

# Allow running both `uvicorn main:app` from /backend and `uvicorn backend.main:app` from root
CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

try:
    from .database import init_db
    from .routers import clientes, equipos, inventario, ordenes
except ImportError:
    from database import init_db
    from routers import clientes, equipos, inventario, ordenes

logger = logging.getLogger("techstack.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema on startup."""
    init_db()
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
    """Translate database integrity violations into clean HTTP 409 responses."""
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
    """Return structured validation details for malformed request payloads."""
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
    """Catch unexpected server exceptions without leaking internal tracebacks."""
    logger.exception("Unhandled API exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Error interno del servidor."},
    )


@app.get("/health", tags=["Sistema"])
def health_check() -> dict[str, str]:
    """Basic liveness probe."""
    return {"status": "ok"}


app.include_router(clientes.router)
app.include_router(equipos.router)
app.include_router(inventario.router)
app.include_router(ordenes.router)

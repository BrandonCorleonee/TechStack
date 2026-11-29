"""Executable seed script to populate tech_service.db with realistic sample data."""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
import sys

# Allow execution via both `python backend/seed.py` and `python seed.py`
CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

from database import Base, SessionLocal, engine, init_db  # noqa: E402
from models import (  # noqa: E402
    CategoriaPieza,
    ChecklistDiagnostico,
    Cliente,
    DetalleInsumos,
    Equipo,
    EstadoOrden,
    InventarioPiezas,
    OrdenServicio,
)


def _build_insumo(
    pieza: InventarioPiezas, cantidad: int
) -> DetalleInsumos:
    """Create a DetalleInsumos line applying the part's current sale price."""
    return DetalleInsumos(
        pieza=pieza,
        cantidad=cantidad,
        precio_unitario_aplicado=pieza.precio_venta,
    )


def _calcular_total(
    costo_mano_obra: Decimal, insumos: list[DetalleInsumos]
) -> Decimal:
    """Compute estimated order total from labor cost plus parts subtotal."""
    subtotal_insumos = sum(
        (item.precio_unitario_aplicado * item.cantidad for item in insumos),
        start=Decimal("0.00"),
    )
    return costo_mano_obra + subtotal_insumos


def seed_database(reset: bool = False) -> None:
    """Initialize SQLite schema and populate sample workshop records."""
    if reset:
        Base.metadata.drop_all(bind=engine)
    init_db()

    now = datetime.now(timezone.utc)

    with SessionLocal() as session:
        if session.query(Cliente).count() > 0:
            print("La base de datos ya contiene registros. Usa --reset para regenerarla.")
            return

        # 1. Clientes (4)
        clientes = [
            Cliente(
                nombre="Carlos Mendoza Ríos",
                telefono="+52 33 1842 9031",
                email="cmendoza@estudio-r.mx",
                direccion="Av. Vallarta 2440, Col. Arcos Vallarta, Guadalajara",
                fecha_registro=now - timedelta(days=45),
            ),
            Cliente(
                nombre="Distribuidora Norteña del Pacífico S.A. de C.V.",
                telefono="+52 66 7714 2280",
                email="sistemas@dnpacifico.com.mx",
                direccion="Blvd. Pedro Infante 3110, Parque Industrial, Culiacán",
                fecha_registro=now - timedelta(days=30),
            ),
            Cliente(
                nombre="Sofía Navarro Castellanos",
                telefono="+52 55 4920 1174",
                email="sofia.navarro@trazo-visual.mx",
                direccion="Calle Colima 184, Roma Norte, CDMX",
                fecha_registro=now - timedelta(days=18),
            ),
            Cliente(
                nombre="Despacho Garza & Asociados",
                telefono="+52 81 8340 5519",
                email="soporte@garza-arq.mx",
                direccion="Calz. del Valle 405, San Pedro Garza García",
                fecha_registro=now - timedelta(days=7),
            ),
        ]
        session.add_all(clientes)
        session.flush()

        # 2. Equipos (5)
        equipos = [
            Equipo(
                cliente=clientes[0],
                tipo="PC Escritorio",
                marca_modelo="PC Gamer Custom Ryzen 7",
                numero_serie="PGC-2024-88412",
                especificaciones_json={
                    "cpu": "AMD Ryzen 7 5800X3D",
                    "ram": "32GB DDR4 3600MHz (2x16GB)",
                    "almacenamiento": "1TB NVMe Gen4 + 2TB HDD",
                    "gpu": "NVIDIA GeForce RTX 4070 12GB",
                    "fuente": "750W 80+ Gold",
                },
            ),
            Equipo(
                cliente=clientes[0],
                tipo="Laptop",
                marca_modelo="ASUS ROG Zephyrus G14",
                numero_serie="ASROG-G14-9031A",
                especificaciones_json={
                    "cpu": "AMD Ryzen 9 7940HS",
                    "ram": "16GB DDR5",
                    "almacenamiento": "1TB M.2 NVMe",
                    "gpu": "NVIDIA RTX 4060 Laptop",
                    "pantalla": "14 pulgadas QHD 165Hz",
                },
            ),
            Equipo(
                cliente=clientes[1],
                tipo="Kit CCTV Dahua",
                marca_modelo="Dahua XVR5108HS-4KL-I3 (DVR 8 Canales)",
                numero_serie="DH-XVR8CH-771029",
                especificaciones_json={
                    "canales_dvr": 8,
                    "resolucion_maxima": "4K-N / 5MP",
                    "almacenamiento": "2TB HDD WD Purple",
                    "camaras_instaladas": 6,
                    "tecnologia": "HDCVI / AHD / TVI / CVBS / IP",
                },
            ),
            Equipo(
                cliente=clientes[2],
                tipo="Laptop",
                marca_modelo="Lenovo ThinkPad T14 Gen 3",
                numero_serie="LNV-T14G3-55201",
                especificaciones_json={
                    "cpu": "AMD Ryzen 7 Pro 6850U",
                    "ram": "16GB DDR4 3200MHz",
                    "almacenamiento": "512GB M.2 NVMe",
                    "pantalla": "14 pulgadas FHD IPS",
                },
            ),
            Equipo(
                cliente=clientes[3],
                tipo="Laptop",
                marca_modelo="HP EliteBook 840 G8",
                numero_serie="HP-840G8-31940",
                especificaciones_json={
                    "cpu": "Intel Core i7-1165G7",
                    "ram": "8GB DDR4 3200MHz",
                    "almacenamiento": "256GB M.2 NVMe",
                    "pantalla": "14 pulgadas FHD antirreflejo",
                },
            ),
        ]
        session.add_all(equipos)
        session.flush()

        # 3. Inventario de Piezas (8)
        piezas = [
            InventarioPiezas(
                sku="SSD-NVME-1TB-KNG",
                nombre="SSD Kingston NV2 1TB M.2 NVMe PCIe 4.0",
                categoria=CategoriaPieza.ALMACENAMIENTO,
                stock_actual=9,
                stock_minimo=3,
                costo_compra=Decimal("980.00"),
                precio_venta=Decimal("1490.00"),
            ),
            InventarioPiezas(
                sku="SSD-NVME-500GB-WDB",
                nombre="SSD WD Blue SN580 500GB M.2 NVMe",
                categoria=CategoriaPieza.ALMACENAMIENTO,
                stock_actual=6,
                stock_minimo=3,
                costo_compra=Decimal("640.00"),
                precio_venta=Decimal("980.00"),
            ),
            InventarioPiezas(
                sku="RAM-DDR4-16G-3200",
                nombre="Memoria RAM Crucial 16GB DDR4 3200MHz SODIMM",
                categoria=CategoriaPieza.RAM,
                stock_actual=7,
                stock_minimo=2,
                costo_compra=Decimal("590.00"),
                precio_venta=Decimal("920.00"),
            ),
            InventarioPiezas(
                sku="RAM-DDR4-32G-KIT",
                nombre="Memoria RAM Corsair Vengeance LPX 32GB (2x16GB) DDR4 3600MHz",
                categoria=CategoriaPieza.RAM,
                stock_actual=2,
                stock_minimo=2,
                costo_compra=Decimal("1320.00"),
                precio_venta=Decimal("1950.00"),
            ),
            InventarioPiezas(
                sku="CONS-PASTA-MX6",
                nombre="Pasta Térmica Arctic MX-6 4g",
                categoria=CategoriaPieza.CONSUMIBLES,
                stock_actual=14,
                stock_minimo=4,
                costo_compra=Decimal("145.00"),
                precio_venta=Decimal("260.00"),
            ),
            InventarioPiezas(
                sku="RED-UTP-CAT6-305",
                nombre="Bobina Cable UTP Cat6 100% Cobre 305m",
                categoria=CategoriaPieza.CABLES_REDES,
                stock_actual=3,
                stock_minimo=1,
                costo_compra=Decimal("1850.00"),
                precio_venta=Decimal("2650.00"),
            ),
            InventarioPiezas(
                sku="CCTV-DAHUA-B2A21",
                nombre="Cámara Bala Dahua Cooper HAC-B2A21 2MP 1080p IR 20m",
                categoria=CategoriaPieza.CCTV,
                stock_actual=10,
                stock_minimo=4,
                costo_compra=Decimal("320.00"),
                precio_venta=Decimal("550.00"),
            ),
            InventarioPiezas(
                sku="CCTV-BALUN-HD4K",
                nombre="Par de Transceptores Video Balun Pasivos HD 4K",
                categoria=CategoriaPieza.CCTV,
                stock_actual=18,
                stock_minimo=6,
                costo_compra=Decimal("55.00"),
                precio_venta=Decimal("120.00"),
            ),
        ]
        session.add_all(piezas)
        session.flush()

        # 4. Órdenes de Servicio (4 en distintos estados con Checklist 1-a-1)
        insumos_o1 = [_build_insumo(piezas[4], 1)]
        mano_obra_o1 = Decimal("550.00")
        orden_1 = OrdenServicio(
            folio="OS-2026-001",
            cliente=clientes[2],
            equipo=equipos[3],  # Lenovo ThinkPad T14
            estado=EstadoOrden.ENTREGADO,
            falla_reportada="Ventilador ruidoso y temperaturas elevadas al compilar proyectos.",
            diagnostico_tecnico="Polvo acumulado en disipador y pasta térmica seca. Se realizó limpieza interna y reemplazo térmico.",
            costo_mano_obra=mano_obra_o1,
            total_estimado=_calcular_total(mano_obra_o1, insumos_o1),
            fecha_ingreso=now - timedelta(days=12),
            fecha_entrega=now - timedelta(days=10),
            checklist=ChecklistDiagnostico(
                salud_almacenamiento_pct=94,
                temp_cpu_idle_c=41.5,
                limpieza_interna_ok=True,
                cambio_pasta_termica=True,
                prueba_estres_ok=True,
                notas_tecnicas="Temp bajo carga estabilizada en 74°C durante prueba de 30 min.",
            ),
            detalles_insumos=insumos_o1,
        )

        insumos_o2 = [_build_insumo(piezas[0], 1), _build_insumo(piezas[4], 1)]
        mano_obra_o2 = Decimal("750.00")
        orden_2 = OrdenServicio(
            folio="OS-2026-002",
            cliente=clientes[0],
            equipo=equipos[0],  # PC Gamer Custom Ryzen 7
            estado=EstadoOrden.LISTO,
            falla_reportada="Apagados repentinos jugando y solicitud de ampliación de almacenamiento NVMe.",
            diagnostico_tecnico="Curva de ventilación desajustada y pasta degradada. Se instaló SSD NVMe secundario de 1TB y se renovó pasta térmica.",
            costo_mano_obra=mano_obra_o2,
            total_estimado=_calcular_total(mano_obra_o2, insumos_o2),
            fecha_ingreso=now - timedelta(days=5),
            fecha_entrega=None,
            checklist=ChecklistDiagnostico(
                salud_almacenamiento_pct=91,
                temp_cpu_idle_c=37.8,
                limpieza_interna_ok=True,
                cambio_pasta_termica=True,
                prueba_estres_ok=True,
                notas_tecnicas="OCCT estable 45 min. SSD Kingston NV2 particionado y verificado.",
            ),
            detalles_insumos=insumos_o2,
        )

        insumos_o3 = [
            _build_insumo(piezas[6], 2),
            _build_insumo(piezas[7], 2),
            _build_insumo(piezas[5], 1),
        ]
        mano_obra_o3 = Decimal("1400.00")
        orden_3 = OrdenServicio(
            folio="OS-2026-003",
            cliente=clientes[1],
            equipo=equipos[2],  # DVR Dahua 8 canales
            estado=EstadoOrden.EN_DIAGNOSTICO,
            falla_reportada="Pérdida intermitente de señal en canales 5 y 6 del patio de maniobras.",
            diagnostico_tecnico="Cableado coaxial sulfatado y dos cámaras bala dañadas por humedad. En cotización de recableado UTP Cat6.",
            costo_mano_obra=mano_obra_o3,
            total_estimado=_calcular_total(mano_obra_o3, insumos_o3),
            fecha_ingreso=now - timedelta(days=2),
            fecha_entrega=None,
            checklist=ChecklistDiagnostico(
                salud_almacenamiento_pct=98,
                temp_cpu_idle_c=43.0,
                limpieza_interna_ok=True,
                cambio_pasta_termica=False,
                prueba_estres_ok=False,
                notas_tecnicas="Disco WD Purple 2TB sin sectores reasignados. Pendiente prueba de video tras recableado.",
            ),
            detalles_insumos=insumos_o3,
        )

        insumos_o4 = [_build_insumo(piezas[1], 1), _build_insumo(piezas[2], 1)]
        mano_obra_o4 = Decimal("600.00")
        orden_4 = OrdenServicio(
            folio="OS-2026-004",
            cliente=clientes[3],
            equipo=equipos[4],  # HP EliteBook 840 G8
            estado=EstadoOrden.ESPERANDO_REFACCION,
            falla_reportada="Lentitud extrema al abrir planos en AutoCAD y errores SMART al arranque.",
            diagnostico_tecnico="Unidad NVMe original con desgaste severo (42% vida útil) y memoria saturada con 8GB. Requiere reemplazo SSD 500GB + upgrade 16GB DDR4.",
            costo_mano_obra=mano_obra_o4,
            total_estimado=_calcular_total(mano_obra_o4, insumos_o4),
            fecha_ingreso=now - timedelta(days=1),
            fecha_entrega=None,
            checklist=ChecklistDiagnostico(
                salud_almacenamiento_pct=42,
                temp_cpu_idle_c=51.4,
                limpieza_interna_ok=False,
                cambio_pasta_termica=False,
                prueba_estres_ok=False,
                notas_tecnicas="Respaldo preventivo realizado. Esperando aprobación del cliente para instalar refacciones.",
            ),
            detalles_insumos=insumos_o4,
        )

        session.add_all([orden_1, orden_2, orden_3, orden_4])
        session.commit()

        print(
            "Seed completado correctamente:\n"
            f"  - Clientes:   {session.query(Cliente).count()}\n"
            f"  - Equipos:    {session.query(Equipo).count()}\n"
            f"  - Inventario: {session.query(InventarioPiezas).count()}\n"
            f"  - Órdenes:    {session.query(OrdenServicio).count()}\n"
            f"  - Checklists: {session.query(ChecklistDiagnostico).count()}\n"
            f"  - Insumos:    {session.query(DetalleInsumos).count()}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Inicializa y puebla la base de datos SQLite tech_service.db."
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Elimina y vuelve a crear todas las tablas antes de poblar.",
    )
    args = parser.parse_args()
    seed_database(reset=args.reset)


if __name__ == "__main__":
    main()

"""Professional Letter-size PDF service voucher generator using ReportLab and qrcode."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
import io
from typing import Any
from xml.sax.saxutils import escape

import qrcode
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

try:
    from ..models import ChecklistDiagnostico, OrdenServicio
except ImportError:
    from models import ChecklistDiagnostico, OrdenServicio

# Palette (professional neutral slate + deep cobalt accent)
COLOR_INK = colors.HexColor("#0F172A")
COLOR_MUTED = colors.HexColor("#475569")
COLOR_BORDER = colors.HexColor("#CBD5E1")
COLOR_BG_SUBTLE = colors.HexColor("#F8FAFC")
COLOR_BG_HEADER = colors.HexColor("#1E293B")
COLOR_ACCENT = colors.HexColor("#1D4ED8")
COLOR_OK = colors.HexColor("#15803D")
COLOR_WARN = colors.HexColor("#B45309")


def _fmt_money(amount: Decimal | float | int | None) -> str:
    value = Decimal(amount or 0)
    return f"${value:,.2f} MXN"


def _fmt_dt(dt: datetime | None) -> str:
    if dt is None:
        return "Pendiente"
    return dt.strftime("%d/%m/%Y %H:%M")


def _build_qr_image(folio: str, estado: str) -> Image:
    """Generate an in-memory QR code PNG encoding folio and order status."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=1,
    )
    qr.add_data(f"FOLIO:{folio}|ESTADO:{estado}")
    qr.make(fit=True)
    pil_img = qr.make_image(fill_color="#0F172A", back_color="white")
    buffer = io.BytesIO()
    pil_img.save(buffer, format="PNG")
    buffer.seek(0)
    return Image(buffer, width=1.05 * inch, height=1.05 * inch)


def _format_specs(specs: dict[str, Any] | None) -> str:
    if not specs:
        return "Sin especificaciones registradas."
    parts: list[str] = []
    for key, val in specs.items():
        label = escape(str(key).replace("_", " ").capitalize())
        value = escape(str(val))
        parts.append(f"<b>{label}:</b> {value}")
    return " &nbsp;|&nbsp; ".join(parts)


def _build_checklist_rows(
    checklist: ChecklistDiagnostico | None,
    style_body: ParagraphStyle,
    style_badge_ok: ParagraphStyle,
    style_badge_pending: ParagraphStyle,
    style_badge_warn: ParagraphStyle,
) -> list[list[Any]]:
    if checklist is None:
        return [
            [
                Paragraph("Checklist no registrado", style_body),
                Paragraph("N/D", style_body),
                Paragraph("PENDIENTE", style_badge_pending),
            ]
        ]

    salud = checklist.salud_almacenamiento_pct
    if salud is None:
        salud_text = "N/D"
        salud_badge = Paragraph("PENDIENTE", style_badge_pending)
    elif salud >= 70:
        salud_text = f"{salud}%"
        salud_badge = Paragraph("APROBADO", style_badge_ok)
    else:
        salud_text = f"{salud}% (Desgaste)"
        salud_badge = Paragraph("ATENCIÓN", style_badge_warn)

    temp = checklist.temp_cpu_idle_c
    if temp is None:
        temp_text = "N/D"
        temp_badge = Paragraph("PENDIENTE", style_badge_pending)
    elif temp <= 50.0:
        temp_text = f"{temp:.1f} °C"
        temp_badge = Paragraph("NORMAL", style_badge_ok)
    else:
        temp_text = f"{temp:.1f} °C (Alta)"
        temp_badge = Paragraph("ATENCIÓN", style_badge_warn)

    def _bool_badge(flag: bool) -> tuple[Paragraph, Paragraph]:
        if flag:
            return (
                Paragraph("Realizado", style_body),
                Paragraph("APROBADO", style_badge_ok),
            )
        return (
            Paragraph("Sin realizar", style_body),
            Paragraph("PENDIENTE", style_badge_pending),
        )

    limpieza_val, limpieza_badge = _bool_badge(checklist.limpieza_interna_ok)
    pasta_val, pasta_badge = _bool_badge(checklist.cambio_pasta_termica)
    estres_val, estres_badge = _bool_badge(checklist.prueba_estres_ok)

    rows: list[list[Any]] = [
        [
            Paragraph("Salud de almacenamiento (SMART)", style_body),
            Paragraph(escape(salud_text), style_body),
            salud_badge,
        ],
        [
            Paragraph("Temperatura CPU en reposo (Idle)", style_body),
            Paragraph(escape(temp_text), style_body),
            temp_badge,
        ],
        [Paragraph("Limpieza interna preventiva", style_body), limpieza_val, limpieza_badge],
        [Paragraph("Cambio de pasta térmica", style_body), pasta_val, pasta_badge],
        [Paragraph("Prueba de estrés y estabilidad", style_body), estres_val, estres_badge],
    ]

    if checklist.notas_tecnicas:
        rows.append(
            [
                Paragraph("<b>Notas técnicas</b>", style_body),
                Paragraph(escape(checklist.notas_tecnicas), style_body),
                Paragraph("-", style_badge_pending),
            ]
        )
    return rows


def generar_comprobante_pdf(orden: OrdenServicio) -> bytes:
    """Build a Letter-size PDF voucher for a service order and return raw bytes."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=36,
        rightMargin=36,
        topMargin=30,
        bottomMargin=32,
        title=f"Comprobante {orden.folio}",
        author="Soporte Técnico & Sistemas",
    )

    base_styles = getSampleStyleSheet()
    style_brand = ParagraphStyle(
        "BrandTitle",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        textColor=COLOR_INK,
    )
    style_subtitle = ParagraphStyle(
        "BrandSubtitle",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=COLOR_MUTED,
    )
    style_folio = ParagraphStyle(
        "FolioBig",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=COLOR_ACCENT,
    )
    style_section = ParagraphStyle(
        "SectionHeading",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        textColor=colors.white,
    )
    style_body = ParagraphStyle(
        "BodyTextCustom",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12.5,
        textColor=COLOR_INK,
    )
    style_body_right = ParagraphStyle(
        "BodyRight",
        parent=style_body,
        alignment=TA_RIGHT,
    )
    style_table_hdr = ParagraphStyle(
        "TableHdr",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11,
        textColor=colors.white,
    )
    style_table_hdr_right = ParagraphStyle(
        "TableHdrRight",
        parent=style_table_hdr,
        alignment=TA_RIGHT,
    )
    style_badge_ok = ParagraphStyle(
        "BadgeOk",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=COLOR_OK,
    )
    style_badge_pending = ParagraphStyle(
        "BadgePending",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=COLOR_MUTED,
    )
    style_badge_warn = ParagraphStyle(
        "BadgeWarn",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=COLOR_WARN,
    )
    style_warranty = ParagraphStyle(
        "WarrantyText",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=7.8,
        leading=10.5,
        textColor=COLOR_MUTED,
    )

    page_width = letter[0] - 72  # 540 pt usable width
    story: list[Any] = []

    # 1. Header: Workshop title, large folio, status/dates, and QR top-right
    estado_str = orden.estado.value if hasattr(orden.estado, "value") else str(orden.estado)
    qr_flowable = _build_qr_image(orden.folio, estado_str)

    header_left = [
        Paragraph("Soporte Técnico &amp; Sistemas", style_brand),
        Paragraph(
            "Comprobante Técnico de Servicio, Diagnóstico y Refacciones",
            style_subtitle,
        ),
        Spacer(1, 6),
        Paragraph(f"FOLIO: {escape(orden.folio)}", style_folio),
        Spacer(1, 3),
        Paragraph(
            f"<b>Estado:</b> {escape(estado_str)} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Ingreso:</b> {escape(_fmt_dt(orden.fecha_ingreso))} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Entrega:</b> {escape(_fmt_dt(orden.fecha_entrega))}",
            style_body,
        ),
    ]
    header_table = Table(
        [[header_left, qr_flowable]],
        colWidths=[page_width - 90, 90],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(header_table)
    story.append(HRFlowable(width="100%", thickness=1.5, color=COLOR_ACCENT, spaceAfter=8))

    # 2. Datos del Cliente & Especificaciones del Equipo
    cliente = orden.cliente
    equipo = orden.equipo

    client_block = Table(
        [
            [Paragraph("DATOS DEL CLIENTE", style_section)],
            [
                Paragraph(
                    f"<b>Nombre:</b> {escape(cliente.nombre)}<br/>"
                    f"<b>Teléfono:</b> {escape(cliente.telefono)} &nbsp;&nbsp;|&nbsp;&nbsp; "
                    f"<b>Email:</b> {escape(cliente.email or 'No registrado')}<br/>"
                    f"<b>Dirección:</b> {escape(cliente.direccion or 'No registrada')}",
                    style_body,
                )
            ],
        ],
        colWidths=[page_width],
    )
    client_block.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COLOR_BG_HEADER),
                ("BACKGROUND", (0, 1), (-1, 1), COLOR_BG_SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.75, COLOR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(client_block)
    story.append(Spacer(1, 7))

    equip_block = Table(
        [
            [Paragraph("ESPECIFICACIONES TÉCNICAS DEL EQUIPO", style_section)],
            [
                Paragraph(
                    f"<b>Tipo:</b> {escape(equipo.tipo)} &nbsp;&nbsp;|&nbsp;&nbsp; "
                    f"<b>Marca / Modelo:</b> {escape(equipo.marca_modelo)} &nbsp;&nbsp;|&nbsp;&nbsp; "
                    f"<b>No. Serie:</b> {escape(equipo.numero_serie or 'N/D')}<br/>"
                    f"{_format_specs(equipo.especificaciones_json)}",
                    style_body,
                )
            ],
        ],
        colWidths=[page_width],
    )
    equip_block.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COLOR_BG_HEADER),
                ("BACKGROUND", (0, 1), (-1, 1), COLOR_BG_SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.75, COLOR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(equip_block)
    story.append(Spacer(1, 7))

    # 3. Falla Reportada y Diagnóstico Técnico
    diag_text = orden.diagnostico_tecnico or "En evaluación técnica."
    falla_diag_table = Table(
        [
            [
                Paragraph("FALLA REPORTADA", style_section),
                Paragraph("DIAGNÓSTICO TÉCNICO", style_section),
            ],
            [
                Paragraph(escape(orden.falla_reportada), style_body),
                Paragraph(escape(diag_text), style_body),
            ],
        ],
        colWidths=[page_width * 0.48, page_width * 0.52],
    )
    falla_diag_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COLOR_BG_HEADER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("GRID", (0, 0), (-1, -1), 0.75, COLOR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(falla_diag_table)
    story.append(Spacer(1, 8))

    # 4. Checklist Visual de Mantenimiento
    checklist_rows = _build_checklist_rows(
        orden.checklist,
        style_body,
        style_badge_ok,
        style_badge_pending,
        style_badge_warn,
    )
    checklist_data = [
        [
            Paragraph("CHECKLIST DE MANTENIMIENTO Y DIAGNÓSTICO", style_table_hdr),
            Paragraph("MÉTRICA / RESULTADO", style_table_hdr),
            Paragraph(
                "ESTADO",
                ParagraphStyle("ChkHdrC", parent=style_table_hdr, alignment=TA_CENTER),
            ),
        ],
        *checklist_rows,
    ]
    checklist_table = Table(
        checklist_data,
        colWidths=[page_width * 0.46, page_width * 0.36, page_width * 0.18],
    )
    checklist_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COLOR_BG_HEADER),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, COLOR_BG_SUBTLE]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, -1), 0.5, COLOR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(checklist_table)
    story.append(Spacer(1, 8))

    # 5. Desglose de Refacciones y Mano de Obra con Total
    cost_rows: list[list[Any]] = [
        [
            Paragraph("CONCEPTO / REFACCIÓN (SKU)", style_table_hdr),
            Paragraph("CANT.", ParagraphStyle("QtyHdr", parent=style_table_hdr, alignment=TA_CENTER)),
            Paragraph("P. UNITARIO", style_table_hdr_right),
            Paragraph("SUBTOTAL", style_table_hdr_right),
        ]
    ]

    for item in orden.detalles_insumos:
        nombre_pieza = item.pieza.nombre if item.pieza else f"Pieza #{item.pieza_id}"
        sku_pieza = item.pieza.sku if item.pieza else "-"
        subtotal = Decimal(item.precio_unitario_aplicado) * item.cantidad
        cost_rows.append(
            [
                Paragraph(
                    f"{escape(nombre_pieza)} <font color='#475569'>({escape(sku_pieza)})</font>",
                    style_body,
                ),
                Paragraph(
                    str(item.cantidad),
                    ParagraphStyle("QtyVal", parent=style_body, alignment=TA_CENTER),
                ),
                Paragraph(_fmt_money(item.precio_unitario_aplicado), style_body_right),
                Paragraph(_fmt_money(subtotal), style_body_right),
            ]
        )

    cost_rows.append(
        [
            Paragraph("Mano de obra técnica especializada", style_body),
            Paragraph("1", ParagraphStyle("QtyMo", parent=style_body, alignment=TA_CENTER)),
            Paragraph(_fmt_money(orden.costo_mano_obra), style_body_right),
            Paragraph(_fmt_money(orden.costo_mano_obra), style_body_right),
        ]
    )

    cost_rows.append(
        [
            Paragraph("<b>TOTAL ESTIMADO</b>", style_body),
            Paragraph("", style_body),
            Paragraph("", style_body),
            Paragraph(f"<b>{_fmt_money(orden.total_estimado)}</b>", style_body_right),
        ]
    )

    cost_table = Table(
        cost_rows,
        colWidths=[
            page_width * 0.54,
            page_width * 0.10,
            page_width * 0.18,
            page_width * 0.18,
        ],
    )
    total_row_idx = len(cost_rows) - 1
    cost_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COLOR_BG_HEADER),
                ("ROWBACKGROUNDS", (0, 1), (-1, total_row_idx - 1), [colors.white, COLOR_BG_SUBTLE]),
                ("BACKGROUND", (0, total_row_idx), (-1, total_row_idx), colors.HexColor("#EFF6FF")),
                ("SPAN", (0, total_row_idx), (2, total_row_idx)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, -1), 0.5, COLOR_BORDER),
                ("LINEABOVE", (0, total_row_idx), (-1, total_row_idx), 1.2, COLOR_ACCENT),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(cost_table)
    story.append(Spacer(1, 10))

    # 6. Cláusulas de Garantía
    warranty_table = Table(
        [
            [
                Paragraph(
                    "<b>CLÁUSULAS DE GARANTÍA Y POLÍTICAS DE SERVICIO</b><br/>"
                    "1. <b>Mano de obra:</b> 30 días naturales de garantía sobre la reparación y diagnóstico realizados, "
                    "presentando este comprobante.<br/>"
                    "2. <b>Refacciones:</b> Las piezas e insumos nuevos cuentan con garantía directa del fabricante "
                    "contra defectos de fábrica (no cubre daños físicos, humedad o descargas eléctricas).<br/>"
                    "3. <b>Resguardo:</b> El taller no se responsabiliza por pérdida de información no respaldada previamente. "
                    "Equipos sin recoger tras 30 días de aviso causarán cargo por almacenaje.",
                    style_warranty,
                )
            ]
        ],
        colWidths=[page_width],
    )
    warranty_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COLOR_BG_SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.6, COLOR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(warranty_table)

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()

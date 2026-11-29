# TechStack — Technical Support, Diagnostics & Inventory Manager

[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/) [![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/) [![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.x-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

> **Full-stack workshop management platform** for PC maintenance, hardware upgrades, and Dahua CCTV security installations with atomic inventory transactions, technical diagnostics, Kanban workflow tracking, and QR-coded PDF receipts.

## Architecture

```mermaid
flowchart LR
    UI[React + TypeScript + Tailwind] <-->|JSON / HTTP :8000| API[FastAPI + Pydantic]
    API <--> ORM[SQLAlchemy + SQLite]
    API --> PDF[ReportLab + QR Generator]
```

## Local Setup

### 1. Backend (FastAPI — Port 8000)
```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy pydantic reportlab qrcode[pil]
python -m backend.seed
python -m uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend (React + Vite — Port 5173)
```bash
cd frontend
npm install
npm run dev
```

## Español

Plataforma full-stack para gestión de soporte técnico, diagnóstico de hardware, inventario atómico de refacciones y generación de notas de servicio en PDF con código QR.

---
**Author:** Brandon Ordaz Sánchez ([@BrandonCorleonee](https://github.com/BrandonCorleonee))
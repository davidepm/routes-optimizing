# AGENTS.md

# Route Optimization Platform

## Project Overview

This project is a web application for planning and optimizing routes between Points of Sale (PDVs).

The application allows users to:

- Import PDVs from Excel.
- Display PDVs on an interactive map.
- Generate optimized visit routes.
- Calculate travel distance and duration using OSRM.
- Consider service time (Tiempo de Gestión) for every PDV.
- Export generated routes.

The application is intended to optimize field operations for sales representatives, merchandisers and supervisors.

---

# Tech Stack

Backend

- ASP.NET Core 8
- C#
- Entity Framework Core
- SQL Server

Frontend

- React
- TypeScript
- Vite
- Leaflet

Routing Engine

- OSRM

Data

- Excel Import
- SQL Server

---

# Project Goals

Always prioritize:

1. Correctness
2. Performance
3. Scalability
4. Maintainability

Never prioritize code brevity over readability.

---

# Architecture

Follow this separation:

Controllers

- HTTP only
- Validation
- Return responses

Services

- Business logic

Repositories

- Database access only

External Services

- OSRM
- Geocoding
- Future APIs

Frontend

Components

- UI only

Hooks

- State management

Services

- API communication

Types

- Interfaces

Utilities

- Shared helper methods

---

# Project Map

Use this first before searching the whole repo.

## Backend

- `routes.Server/Program.cs` - startup, DI, CORS, static files, SPA fallback.
- `routes.Server/Controllers/` - HTTP endpoints only.
- `routes.Server/Services/` - business logic.
- `routes.Server/DTOs/` - request and response models.
- `routes.Server/Properties/launchSettings.json` - local ports and dev profiles.
- `routes.Server/appsettings*.json` - configuration.

## Frontend

- `routes.client/src/App.tsx` - page composition and top-level state wiring.
- `routes.client/src/App.css` - layout and main UI styling.
- `routes.client/src/index.css` - global resets and base styles.
- `routes.client/src/main.tsx` - app bootstrap and global CSS imports.
- `routes.client/src/components/` - UI components.
- `routes.client/src/hooks/` - stateful UI logic.
- `routes.client/src/services/` - API calls.
- `routes.client/src/types/` - shared frontend types.

## Current Frontend Components

- `routes.client/src/components/MapView.tsx` - Leaflet map, clustering, draw selection, zoom controls.
- `routes.client/src/components/UploadPanel.tsx` - Excel upload panel.
- `routes.client/src/components/FileSummaryPanel.tsx` - compact file summary card.
- `routes.client/src/components/RoutesPanel.tsx` - routes list and route info/edit panel.
- `routes.client/src/hooks/useExcelUpload.ts` - upload state and result handling.
- `routes.client/src/services/excelService.ts` - Excel upload request to backend.

## Change Guide

- Excel upload request or payload shape -> `routes.client/src/services/excelService.ts`, `routes.Server/Controllers/ExcelController.cs`, `routes.Server/Services/ExcelService.cs`, `routes.Server/DTOs/`.
- Map rendering, clusters, selection, draw tools, zoom placement -> `routes.client/src/components/MapView.tsx`.
- Route list/search -> `routes.client/src/components/RoutesPanel.tsx`.
- Route info/edit and colors -> `routes.client/src/components/RoutesPanel.tsx` and `routes.client/src/App.css`.
- Upload UI -> `routes.client/src/components/UploadPanel.tsx`.
- File summary -> `routes.client/src/components/FileSummaryPanel.tsx`.
- Global layout or overlay positioning -> `routes.client/src/App.css`.
- Shared data contracts -> `routes.client/src/types/index.ts` and matching backend DTOs.

## Do Not Search Blindly

- If the change is small, go directly to the file above first.
- Avoid repo-wide searching unless the change crosses layers or the map is out of date.
- Update this section when new top-level features or folders are added.

---

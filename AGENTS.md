# AGENTS.md

# Route Optimization Platform

## Project Overview

This project is a web application for planning and optimizing routes between Points of Sale (PDVs).

The application allows users to:

- Import PDVs from Excel.
- Load multiple Excel files as independent map layers.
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

- `routes.client/src/components/MapView.tsx` - Leaflet map, clustering, draw selection, route creation/restart, layer-colored markers.
- `routes.client/src/components/UploadPanel.tsx` - Excel upload panel and layers table (visibility, active layer, color, delete).
- `routes.client/src/components/FileSummaryPanel.tsx` - compact file summary card.
- `routes.client/src/components/RoutesPanel.tsx` - routes list and route info/edit panel, including route show/hide.
- `routes.client/src/hooks/useExcelUpload.ts` - upload state and result handling.
- `routes.client/src/services/excelService.ts` - Excel upload request to backend.
- `routes.client/src/services/workspaceStorage.ts` - local workspace storage and V1 -> V2 migration; currently disabled by `ENABLE_WORKSPACE_PERSISTENCE` in `App.tsx`.

## Current Frontend Rules

- Each uploaded Excel becomes an `ExcelLayer` with `id`, `name`, `visible`, `color` and `pdvKeys`.
- Exact duplicate PDVs are stored once visually by key `pdv-latitude-longitude`, but can belong to several layers.
- The active layer controls where new routes are created. Showing a hidden layer makes it active; hiding the active layer selects another available layer.
- Visible layers control PDV markers. Route rendering and the routes panel show only routes associated with the active layer.
- Layer color controls free markers and numbered route markers. Route color controls only the route polyline/direction line.
- OSRM responses do not preserve frontend metadata; after `optimizeRoute`, rehydrate ordered PDVs from the original selected markers to keep `layerId`, `layerColor` and `layerNames`.
- `MapView` receives visible `routes` for rendering and `allRoutes` for internal draw/restart context. Do not use only visible routes for draw bookkeeping.
- Local workspace persistence is implemented but paused with `ENABLE_WORKSPACE_PERSISTENCE = false` in `routes.client/src/App.tsx`.

## Change Guide

- Excel upload request or payload shape -> `routes.client/src/services/excelService.ts`, `routes.Server/Controllers/ExcelController.cs`, `routes.Server/Services/ExcelService.cs`, `routes.Server/DTOs/`.
- Map rendering, clusters, selection, draw tools, zoom placement -> `routes.client/src/components/MapView.tsx`.
- Layer state, active layer, route visibility filtering, workspace flag -> `routes.client/src/App.tsx`.
- Route list/search/show-hide -> `routes.client/src/components/RoutesPanel.tsx`.
- Route info/edit and route line colors -> `routes.client/src/components/RoutesPanel.tsx`, `routes.client/src/components/MapView.tsx` and `routes.client/src/App.css`.
- Upload UI and layer table -> `routes.client/src/components/UploadPanel.tsx`.
- File summary -> `routes.client/src/components/FileSummaryPanel.tsx`.
- Global layout or overlay positioning -> `routes.client/src/App.css`.
- Frontend layer/route contracts -> `routes.client/src/types/index.ts`.
- Backend request/response contracts -> matching backend DTOs only when API payload changes.

## Do Not Search Blindly

- If the change is small, go directly to the file above first.
- Avoid repo-wide searching unless the change crosses layers or the map is out of date.
- Update this section when new top-level features or folders are added.

---

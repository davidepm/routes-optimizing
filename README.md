
# Optimización de Rutas

## Descripción del proyecto
Aplicación web para importar PDV desde uno o varios Excel, visualizarlos por capas en un mapa y crear rutas con herramientas de dibujo y edición.
Base de datos pendiente enlazar.

## Estado del proyecto
Proyecto en desarrollo. Actualmente permite cargar PDV desde Excel, manejar capas visibles/activas, crear rutas por capa y calcular distancia/duración usando OSRM, sin BD.

## Tecnologías utilizadas
- Backend: ASP.NET Core 8, C#, Entity Framework Core, SQL Server
- Frontend: React, TypeScript, Vite, Leaflet
- Integraciones: OSRM, Excel, SpaProxy

## Arquitectura del proyecto
La aplicación está organizada en capas para separar la interfaz, la lógica de negocio y el acceso a servicios externos.

```text
Usuario
  -> Frontend React
      -> Servicios API
          -> Backend ASP.NET Core
              -> Services / Controllers / DTOs
              -> Base de datos SQL Server
              -> Integraciones externas (OSRM, Excel)
```

- `routes.client/`: interfaz de usuario, mapa, paneles y consumo de API.
- `routes.Server/Controllers/`: expone endpoints HTTP.
- `routes.Server/Services/`: contiene la lógica de negocio.
- `routes.Server/DTOs/`: define contratos de entrada y salida.
- `routes.Server/` + SQL Server: persistencia e integración con datos.
- OSRM: cálculo de rutas, distancia y duración.
- IndexedDB: soporte de workspace local preparado, actualmente pausado por flag en `App.tsx`.

## Requisitos previos
- .NET 8 SDK
- Node.js 18+ (o compatible con Vite)
- SQL Server si se conecta a base de datos local

## Instalación y ejecución
```bash
dotnet restore routes.sln
dotnet run --project routes.Server
```
En otra terminal:
```bash
cd routes.client
npm install
npm run dev
```

## Estructura del proyecto
- `routes.Server/` backend API y servicios
- `routes.client/` frontend React + Leaflet
- `AGENTS.md` guía rápida de navegación para cambios

## Variables de entorno
- `ASPNETCORE_ENVIRONMENT`: entorno del backend
- `ASPNETCORE_HOSTINGSTARTUPASSEMBLIES`: activa SpaProxy en desarrollo
- Vite usa proxy a `http://localhost:5242` en `routes.client/vite.config.ts`
- OSRM se configura en `routes.Server/appsettings.json` con `BaseUrl`, `TimeoutSeconds`, `CacheMinutes` y `OptimizationCriterion`.

## Arquitectura general
- Controllers: reciben HTTP y validan
- Services: lógica de negocio
- DTOs: contratos de entrada/salida
- Components: UI
- Hooks: estado y flujo de usuario
- Services (frontend): llamadas a API

## Flujo principal de la aplicación
1. El usuario carga un Excel con columnas `PDV`, `Latitud`, `Longitud`.
2. El backend valida y devuelve los PDV.
3. El frontend agrega el Excel como una capa con color, visibilidad y capa activa.
4. Los PDV repetidos exactos se colapsan visualmente; la capa activa define dónde se crean rutas.
5. Se dibujan formas o se inicia una ruta desde un marcador para crear rutas de la capa activa.
6. El backend ordena los PDV con OSRM usando un inicio aleatorio y criterio configurable de vecino más cercano. Por defecto usa duración de conducción.
7. El frontend dibuja la polilínea optimizada y muestra distancia y tiempo total.
8. Las rutas se listan, filtran, editan, ocultan o eliminan desde el panel lateral.

## Reglas de capas y rutas
- Mostrar una capa la vuelve activa automaticamente; ocultar la activa selecciona otra capa disponible.
- Las capas visibles controlan qué PDV se ven; solo las rutas de la capa activa se muestran en mapa y panel de rutas.
- El color de capa afecta marcadores libres y numerados; el color de ruta afecta solo la línea de dirección.
- Las rutas conservan la capa donde fueron creadas aunque otra capa tenga los mismos PDV.
- `ENABLE_WORKSPACE_PERSISTENCE` en `routes.client/src/App.tsx` pausa/reactiva la restauración local del último workspace.

## Módulos principales
- `routes.client/src/components/MapView.tsx` - mapa, clusters, draw y selección
- `routes.client/src/components/UploadPanel.tsx` - carga de Excel y tabla de capas
- `routes.client/src/components/FileSummaryPanel.tsx` - resumen del archivo
- `routes.client/src/components/RoutesPanel.tsx` - rutas e información editable
- `routes.client/src/services/workspaceStorage.ts` - persistencia local del workspace, pausada por flag
- `routes.Server/Services/ExcelService.cs` - procesamiento de Excel
- `routes.Server/Services/OsrmService.cs` - optimización de rutas con OSRM

## Mapa de archivos
- Carga de Excel: `routes.client/src/services/excelService.ts`, `routes.Server/Controllers/ExcelController.cs`, `routes.Server/Services/ExcelService.cs`
- Mapa y draw: `routes.client/src/components/MapView.tsx`
- Panel de carga/capas: `routes.client/src/components/UploadPanel.tsx`
- Resumen: `routes.client/src/components/FileSummaryPanel.tsx`
- Rutas y edición: `routes.client/src/components/RoutesPanel.tsx`
- Estilos globales: `routes.client/src/App.css`
- Tipos compartidos: `routes.client/src/types/index.ts`
- Persistencia local: `routes.client/src/services/workspaceStorage.ts` y flag `ENABLE_WORKSPACE_PERSISTENCE` en `routes.client/src/App.tsx`

## Lógica clave del frontend
- `App.tsx`: estado de capas/rutas, capa activa, conteos, visibilidad y relación `route.layerIds`.
- `MapView.tsx`: creación/reinicio de rutas, draw, `allRoutes` interno y rehidratado de PDV tras OSRM.
- `UploadPanel.tsx`: acciones de capa visible/activa, color y eliminación.
- `RoutesPanel.tsx`: mostrar/ocultar rutas y edición de nombre/color de línea.

## Convenciones de desarrollo
- Mantener texto visible en español
- Cambios pequeños y localizados
- UI en componentes, estado en hooks, API en services
- No mover lógica de negocio a componentes

## Documentación (`docs/`)
La documentacion general vive en `docs/`, con archivos cortos por area para explicar arquitectura, flujo y ubicacion de las piezas principales.

## Instrucciones para la IA
- `AGENTS.md` contiene el mapa del proyecto y el criterio de edición
- Skills útiles: `diagnosing-bugs`, `frontend-design`, `accessibility`

## Checklist antes de realizar cambios
- Revisar `AGENTS.md`
- Abrir los archivos del módulo afectado
- No buscar en todo el repo si el cambio es puntual
- Validar build del frontend/backend si aplica

## Roadmap
- Exportación de rutas
- Edición avanzada de rutas
- Persistencia en base de datos
- Reactivar/estabilizar persistencia local del workspace
- Mejoras de rendimiento en mapas grandes

## Changelog
- Carga de Excel con resumen de filas
- Mapa con clustering de PDV
- Dibujo de rutas con Leaflet Draw
- Lista, filtrado y edición de rutas
- Paneles compactos y UI en español
- Capas por Excel con color editable, visibilidad y capa activa
- Rutas asociadas a capa activa y PDV duplicados colapsados visualmente
- Persistencia local preparada y pausada por flag

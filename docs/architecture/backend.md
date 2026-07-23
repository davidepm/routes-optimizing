# Backend

El backend es una API ASP.NET Core 8 que recibe archivos, valida datos y resuelve rutas con OSRM.

## Responsabilidades

- Exponer endpoints HTTP.
- Validar entradas basicas.
- Procesar Excel.
- Optimizar rutas.
- Configurar cache, CORS y servicios externos.

## Puntos clave

- `routes.Server/Program.cs` registra `ExcelService`, `OsrmService`, cache, CORS y Swagger.
- `routes.Server/Controllers/ExcelController.cs` gestiona `POST /api/excel/upload`.
- `routes.Server/Controllers/RoutesController.cs` gestiona `POST /api/routes/optimize`.
- `routes.Server/Services/ExcelService.cs` lee el archivo Excel y extrae PDV, latitud y longitud.
- `routes.Server/Services/OsrmService.cs` consulta OSRM, calcula orden y devuelve geometria y totales.

## Idea general

Controllers solo coordinan. La logica real vive en Services.

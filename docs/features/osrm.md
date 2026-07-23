# OSRM

OSRM es el motor externo que aporta matriz de distancias, duraciones y geometria de ruta.

## Uso en el proyecto

- `routes.Server/Services/OsrmService.cs` consulta `table` para construir la matriz.
- Luego consulta `route` para obtener la geometria completa si esta disponible.
- Se usa cache en memoria para evitar repetir llamadas iguales.

## Configuracion

- `routes.Server/appsettings.json` define `BaseUrl`, `TimeoutSeconds`, `CacheMinutes` y `OptimizationCriterion`.

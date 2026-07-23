# Route Generation

La generacion de rutas une los PDV seleccionados y devuelve un orden de visita.

## Flujo

1. El usuario dibuja una forma en el mapa.
2. El frontend selecciona los PDV dentro de esa forma.
3. `routes.client/src/services/routesService.ts` llama a la API de optimizacion.
4. `routes.Server/Services/OsrmService.cs` resuelve el orden con OSRM y un criterio configurado.
5. La UI muestra la ruta, el orden y los totales.

## Conceptos

- El punto inicial puede ser aleatorio o venir dado por el cliente.
- El criterio de optimizacion puede priorizar distancia o duracion.
- Si OSRM falla en la geometria final, se conserva un fallback basico.

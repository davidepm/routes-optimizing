# Excel Import

Flujo para cargar PDV desde un archivo Excel.

## Flujo

1. El usuario selecciona un archivo en el frontend.
2. `routes.client/src/services/excelService.ts` envia el archivo a la API.
3. `routes.Server/Controllers/ExcelController.cs` valida que exista un archivo.
4. `routes.Server/Services/ExcelService.cs` verifica extension, lee la primera hoja y busca las columnas `PDV`, `Latitud` y `Longitud`.
5. El backend devuelve los PDV validos para mostrarlos en el mapa.

## Resultado

- Se muestra el resumen del archivo.
- Se cargan los marcadores en el mapa.
- Los registros invalidos se reportan en la respuesta.

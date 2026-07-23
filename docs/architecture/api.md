# API

La API expone dos flujos principales.

## Excel

- `POST /api/excel/upload`
- Archivo esperado en `multipart/form-data` con la clave `file`.
- Devuelve PDV validos, conteo de filas y error si falla la lectura.

## Routes

- `POST /api/routes/optimize`
- Recibe una lista de PDV y opcionalmente un punto o indice de inicio.
- Devuelve el orden optimizado, la geometria de ruta y los totales.

## Soporte

- `routes.Server/Program.cs` habilita Swagger en desarrollo.
- `routes.client/vite.config.ts` usa proxy durante desarrollo.

# Folder Structure

Resumen de donde vive cada cosa.

- `routes.Server/` -> backend ASP.NET Core.
- `routes.client/` -> frontend React + TypeScript.
- `docs/` -> documentacion breve del proyecto.
- `AGENTS.md` -> mapa rapido para agentes y ediciones.

## Backend

- `routes.Server/Program.cs` -> arranque, DI, CORS, Swagger y SPA fallback.
- `routes.Server/Controllers/` -> endpoints HTTP.
- `routes.Server/Services/` -> logica de negocio.
- `routes.Server/DTOs/` -> contratos de entrada y salida.

## Frontend

- `routes.client/src/App.tsx` -> composicion principal de la UI.
- `routes.client/src/components/` -> componentes visuales.
- `routes.client/src/hooks/` -> estado y flujo de usuario.
- `routes.client/src/services/` -> llamadas a la API.
- `routes.client/src/types/` -> tipos compartidos.
- `routes.client/src/utils/` -> helpers reutilizables.

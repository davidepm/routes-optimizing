# Frontend

El frontend es una app React + TypeScript enfocada en mapa, carga de archivos y gestion de rutas.

## Responsabilidades

- Mostrar el mapa y los PDV.
- Cargar Excel.
- Pintar rutas y polilineas.
- Permitir seleccion, edicion y filtros.
- Mantener la experiencia de usuario separada de la logica de datos.

## Puntos clave

- `routes.client/src/main.tsx` monta la app e importa estilos globales.
- `routes.client/src/App.tsx` compone pantalla principal, paneles y estado compartido.
- `routes.client/src/components/MapView.tsx` contiene Leaflet, clustering, dibujo y rutas.
- `routes.client/src/components/UploadPanel.tsx` maneja la carga de Excel.
- `routes.client/src/components/RoutesPanel.tsx` muestra la lista y la informacion de rutas.
- `routes.client/src/hooks/useExcelUpload.ts` encapsula el flujo de subida.
- `routes.client/src/services/excelService.ts` llama a `POST /api/excel/upload`.

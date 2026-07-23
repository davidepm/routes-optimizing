# Map

El mapa es la vista central de la aplicacion.

## Que hace

- Muestra los PDV cargados.
- Hace zoom automatico a los puntos visibles.
- Agrupa marcadores cuando hay muchos puntos.
- Permite dibujar areas para crear rutas.
- Dibuja la ruta optimizada como polilinea.

## Donde esta

- `routes.client/src/components/MapView.tsx` contiene la mayor parte de la logica de mapa.
- `routes.client/src/App.css` define la distribucion visual de paneles y mapa.

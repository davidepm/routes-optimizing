# Clustering

Cuando hay muchos PDV, el mapa agrupa puntos cercanos para mantener la vista clara y rapida.

## Donde vive

- `routes.client/src/components/MapView.tsx` usa `supercluster` para agrupar marcadores.

## Para que sirve

- Reduce ruido visual.
- Hace mas facil explorar zonas con muchos puntos.
- Mejora el rendimiento percibido en mapas densos.

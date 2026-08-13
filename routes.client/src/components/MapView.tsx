import { memo, startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import Supercluster from 'supercluster'
import Swal from 'sweetalert2'
import 'leaflet-draw/dist/leaflet.draw-src.js'
import type { DrawnRoute, MapFocusRequest, PdvMarker } from '../types'
import { getDefaultRouteName, getRouteColor } from '../utils/routes'
import { optimizeRoute } from '../services/routesService'

interface MapViewProps {
  markers: PdvMarker[]
  cluster?: boolean
  routes: DrawnRoute[]
  allRoutes?: DrawnRoute[]
  activeLayerId?: string
  activeRouteId?: string
  fitBoundsKey?: number
  focusRequest?: MapFocusRequest | null
  onRoutesChange?: (routes: DrawnRoute[]) => void
}

interface RouteDraft {
  id: string
  name: string
  color: string
  layerIds?: string[]
  markers: PdvMarker[]
  excludedMarkers: PdvMarker[]
  existingRoute?: DrawnRoute
}

// Ajusta el mapa a los PDV visibles cuando cambia la llave de enfoque.
// Se usa dentro de `MapViewComponent`.
function FitBounds({ markers, fitBoundsKey }: { markers: PdvMarker[]; fitBoundsKey: number }) {
  const map = useMap()
  const fitted = useRef(false)
  const bounds = useMemo(
    () => markers.map((marker) => [marker.latitude, marker.longitude] as [number, number]),
    [markers],
  )

  useEffect(() => {
    fitted.current = false
  }, [fitBoundsKey])

  useEffect(() => {
    if (bounds.length > 0 && !fitted.current) {
      map.fitBounds(bounds, { padding: [50, 50] })
      fitted.current = true
    }

  }, [bounds, fitBoundsKey, map])

  return null
}

// Convierte una ruta en puntos para enfocar el mapa.
// Se usa desde `FocusMapTarget`.
function getRouteFocusPoints(route: DrawnRoute) {
  const markerPoints = [...route.markers, ...route.excludedMarkers].map(
    (marker) => [marker.latitude, marker.longitude] as [number, number],
  )

  if (route.path.length > 1) {
    return [...markerPoints, ...route.path.map((point) => [point.latitude, point.longitude] as [number, number])]
  }

  return markerPoints
}

// Lleva el mapa al marker o ruta solicitada desde la UI.
// Se llama desde `MapViewComponent` en este archivo.
function FocusMapTarget({ routes, focusRequest }: { routes: DrawnRoute[]; focusRequest?: MapFocusRequest | null }) {
  const map = useMap()

  useEffect(() => {
    if (!focusRequest) {
      return
    }

    if (focusRequest.kind === 'marker') {
      const { latitude, longitude } = focusRequest.marker
      map.flyTo([latitude, longitude], Math.max(map.getZoom(), 16), { animate: true })
      return
    }

    const route = routes.find((item) => item.id === focusRequest.routeId)
    if (!route) {
      return
    }

    const points = getRouteFocusPoints(route)
    if (points.length > 1) {
      map.fitBounds(points, { padding: [60, 60] })
      return
    }

    if (points.length === 1) {
      map.flyTo(points[0], Math.max(map.getZoom(), 15), { animate: true })
    }
  }, [focusRequest, map, routes])

  return null
}

interface MarkerLayerProps {
  markers: PdvMarker[]
  cluster: boolean
  routes: DrawnRoute[]
  onStartRoute: (startMarker: PdvMarker) => void
}

interface FreeMarkerPopupProps {
  marker: PdvMarker
  onStartRoute: (startMarker: PdvMarker) => void
}

// Crea un icono de cluster para PDV agrupados.
// Se usa dentro de `MarkerLayer`.
function createClusterIcon(count: string | number) {
  return L.divIcon({
    html: `<span class="map-cluster-icon__count">${count}</span>`,
    className: 'map-cluster-icon',
    iconSize: L.point(44, 44),
  })
}

// Crea el pin de una capa Excel sin número de ruta.
// Se usa en `MarkerLayer`.
function createLayerMarkerIcon(color: string) {
  return L.divIcon({
    html: `
      <svg width="30" height="42" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17 2C10.37 2 5 7.37 5 14c0 8.57 12 30 12 30s12-21.43 12-30C29 7.37 23.63 2 17 2Z" fill="${color}" stroke="white" stroke-width="2"/>
        <circle cx="17" cy="14" r="6.5" fill="white" fill-opacity="0.88"/>
      </svg>
    `,
    className: 'layer-marker-icon',
    iconSize: L.point(30, 42),
    iconAnchor: [15, 40],
  })
}

// Crea el pin numerado para marcar el orden de una ruta.
// Se usa en `RouteMarkerLayer`.
function createRouteMarkerIcon(color: string, label: number) {
  return L.divIcon({
    html: `
      <svg width="34" height="46" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17 2C10.37 2 5 7.37 5 14c0 8.57 12 30 12 30s12-21.43 12-30C29 7.37 23.63 2 17 2Z" fill="${color}" stroke="white" stroke-width="2"/>
        <circle cx="17" cy="14" r="8.5" fill="white"/>
        <text x="17" y="17" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="800" fill="${color}">${label}</text>
      </svg>
    `,
    className: 'route-marker-icon',
    iconSize: L.point(34, 46),
    iconAnchor: [17, 44],
  })
}

// Genera una llave estable para comparar PDV por ubicación y nombre.
// Se usa en varios flujos de mapa y rutas.
function getMarkerKey(marker: PdvMarker) {
  return `${marker.pdv}-${marker.latitude}-${marker.longitude}`
}

// Rehidrata los metadatos originales luego de ordenar PDV por OSRM.
// Se llama desde `optimizeRouteDraft`, `restartRouteOrder` y `createRouteFromMarker`.
function hydrateOptimizedMarkers(orderedMarkers: PdvMarker[], sourceMarkers: PdvMarker[]) {
  const sourceMarkersByKey = new Map(sourceMarkers.map((marker) => [getMarkerKey(marker), marker]))

  return orderedMarkers.map((marker) => ({
    ...sourceMarkersByKey.get(getMarkerKey(marker)),
    ...marker,
  }))
}

// Devuelve los IDs de capa presentes en una lista de markers.
// Se usa para asociar rutas con la capa activa.
function getMarkerLayerIds(markers: PdvMarker[]) {
  return [...new Set(markers.map((marker) => marker.layerId).filter((layerId): layerId is string => Boolean(layerId)))]
}

// Detecta abortos de peticiones para evitar mostrar errores falsos.
// Se usa en el flujo de creación y reinicio de rutas.
function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

// Muestra un alerta de carga mientras corre una operación de ruta.
// Se usa en `optimizeRouteDraft` y `createRouteFromMarker`.
async function withRouteLoadingAlert<T>(title: string, action: () => Promise<T>) {
  void Swal.fire({
    title,
    text: 'Espera un momento.',
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => {
      Swal.showLoading()
    },
  })

  try {
    return await action()
  } finally {
    Swal.close()
  }
}

// Crea el ID de una ruta manual nueva.
// Se usa en `createRouteFromMarker`.
function createManualRouteId() {
  return `manual-${crypto.randomUUID()}`
}

// Devuelve los markers que todavía no pertenecen a ninguna ruta.
// Se usa en los flujos de creación y reinicio de rutas.
function getUnassignedMarkers(markers: PdvMarker[], routes: DrawnRoute[]) {
  const assignedMarkerKeys = new Set(routes.flatMap((route) => route.markers.map(getMarkerKey)))
  return markers.filter((marker) => !assignedMarkerKeys.has(getMarkerKey(marker)))
}

// Obtiene las llaves internas de capas dibujadas en el mapa.
// Se usa para sincronizar rutas con las figuras dibujadas.
function getDrawnLayerIds(drawnItems: L.FeatureGroup) {
  return new Set(
    drawnItems
      .getLayers()
      .map((layer) => String(L.stamp(layer))),
  )
}

// Verifica si dos rutas tienen exactamente el mismo conjunto de markers.
// Se usa para reutilizar rutas ya optimizadas.
function hasSameMarkerSet(left: PdvMarker[], right: PdvMarker[]) {
  if (left.length !== right.length) {
    return false
  }

  const leftKeys = new Set(left.map(getMarkerKey))
  return right.every((marker) => leftKeys.has(getMarkerKey(marker)))
}

// Separa los PDV seleccionados entre activos y excluidos.
// Se usa al reconstruir rutas desde formas dibujadas.
function partitionSelectedMarkers(selected: PdvMarker[], excludedMarkers: PdvMarker[]) {
  const excludedKeys = new Set(excludedMarkers.map(getMarkerKey))

  return {
    markers: selected.filter((marker) => !excludedKeys.has(getMarkerKey(marker))),
    excludedMarkers: selected.filter((marker) => excludedKeys.has(getMarkerKey(marker))),
  }
}

// Muestra el popup de un PDV libre antes de crear ruta.
// Se renderiza desde `MarkerLayer`.
function FreeMarkerPopup({ marker, onStartRoute }: FreeMarkerPopupProps) {
  return (
    <div className="map-marker-popup">
      <strong>{marker.pdv}</strong>
      <span>Lat: {marker.latitude}</span>
      <span>Lng: {marker.longitude}</span>
      {marker.layerNames && marker.layerNames.length > 0 && (
        <span>Capas: {marker.layerNames.join(', ')}</span>
      )}
      <button
        type="button"
        className="map-marker-popup__button"
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onStartRoute(marker)
        }}
      >
        Iniciar
      </button>
    </div>
  )
}

// Muestra el popup de un PDV que ya pertenece a una ruta.
// Se renderiza desde `RouteMarkerLayer`.
function MarkerPopup({
  marker,
  routeName,
  order,
  onRestartRoute,
}: {
  marker: PdvMarker
  routeName: string
  order: number
  onRestartRoute: (startMarker: PdvMarker) => void
}) {
  return (
    <div className="map-marker-popup">
      <strong>{marker.pdv}</strong>
      <span>{routeName}</span>
      <span>Lat: {marker.latitude}</span>
      <span>Lng: {marker.longitude}</span>
      <span>Orden: {order}</span>
      {marker.layerNames && marker.layerNames.length > 0 && (
        <span>Capas: {marker.layerNames.join(', ')}</span>
      )}
      <button
        type="button"
        className="map-marker-popup__button"
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onRestartRoute(marker)
        }}
      >
        Reiniciar
      </button>
    </div>
  )
}

// Comprueba si un marker cae dentro de la capa dibujada por el usuario.
// Se usa en `collectSelectedMarkers`.
function isMarkerInsideLayer(marker: PdvMarker, layer: L.Layer) {
  const point = L.latLng(marker.latitude, marker.longitude)

  if (layer instanceof L.Circle) {
    return layer.getLatLng().distanceTo(point) <= layer.getRadius()
  }

  const candidateLayer = layer as L.Layer & {
    getBounds?: () => L.LatLngBounds
    getLatLngs?: () => L.LatLng[] | L.LatLng[][]
  }

  if (candidateLayer.getBounds) {
    const bounds = candidateLayer.getBounds()
    if (!bounds.contains(point)) {
      return false
    }
  }

  if (candidateLayer.getLatLngs) {
    const latLngs = candidateLayer.getLatLngs()
    const polygon = Array.isArray(latLngs[0]) ? (latLngs[0] as L.LatLng[]) : (latLngs as L.LatLng[])

    if (polygon.length > 0) {
      let inside = false

      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i].lng
        const yi = polygon[i].lat
        const xj = polygon[j].lng
        const yj = polygon[j].lat
        const intersects = (yi > point.lat) !== (yj > point.lat)
          && point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi

        if (intersects) {
          inside = !inside
        }
      }

      return inside
    }
  }

  return true
}

// Filtra los markers que sí quedaron dentro de una forma dibujada.
// Se usa en `buildRouteDrafts`.
function collectSelectedMarkers(markers: PdvMarker[], layer: L.Layer) {
  return markers.filter((marker) => isMarkerInsideLayer(marker, layer))
}

// Convierte cada capa dibujada en un borrador de ruta.
// Se llama desde `DrawSelectionControl`.
function buildRouteDrafts(markers: PdvMarker[], drawnItems: L.FeatureGroup, existingRoutes: DrawnRoute[]): RouteDraft[] {
  const routes: RouteDraft[] = []

  drawnItems.eachLayer((layer) => {
    const selected = collectSelectedMarkers(markers, layer)

    if (selected.length === 0) {
      return
    }

    const routeId = String(L.stamp(layer))
    const existingRoute = existingRoutes.find((route) => route.id === routeId)
    const partitionedSelection = existingRoute
      ? partitionSelectedMarkers(selected, existingRoute.excludedMarkers)
      : { markers: selected, excludedMarkers: [] as PdvMarker[] }

    routes.push({
      id: routeId,
      name: existingRoute?.name ?? getDefaultRouteName(routes.length),
      color: existingRoute?.color ?? partitionedSelection.markers[0]?.layerColor ?? getRouteColor(routes.length),
      layerIds: existingRoute?.layerIds ?? getMarkerLayerIds(partitionedSelection.markers),
      markers: partitionedSelection.markers,
      excludedMarkers: partitionedSelection.excludedMarkers,
      existingRoute,
    })
  })

  return routes
}

// Optimiza una ruta ya armada y conserva sus metadatos.
// Se usa desde el control de dibujo y desde el flujo de creación manual.
async function optimizeRouteDraft(route: RouteDraft, signal?: AbortSignal): Promise<DrawnRoute> {
  if (
    route.existingRoute
    && hasSameMarkerSet(route.existingRoute.markers, route.markers)
    && hasSameMarkerSet(route.existingRoute.excludedMarkers, route.excludedMarkers)
  ) {
    return route.existingRoute
  }

  if (route.markers.length === 0) {
    return {
      ...route,
      path: [],
      legs: [],
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
    }
  }

  const result = await optimizeRoute(route.markers, undefined, signal)

  if (!result.success) {
    return {
      ...route,
      excludedMarkers: route.excludedMarkers,
      path: route.markers.map((marker) => ({
        latitude: marker.latitude,
        longitude: marker.longitude,
      })),
      legs: [],
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
    }
  }

  return {
    ...route,
    markers: hydrateOptimizedMarkers(result.orderedPdvs, route.markers),
    excludedMarkers: route.excludedMarkers,
    path: result.path,
    legs: result.legs,
    totalDistanceMeters: result.totalDistanceMeters,
    totalDurationSeconds: result.totalDurationSeconds,
  }
}

// Pinta PDV libres o agrupados en el mapa.
// Se llama desde `MapViewComponent`.
function MarkerLayer({ markers, cluster, routes, onStartRoute }: MarkerLayerProps) {
  const map = useMap()
  // Guarda el zoom y bounds actuales para recalcular clusters visibles.
  const [viewState, setViewState] = useState(() => ({
    bounds: map.getBounds(),
    zoom: map.getZoom(),
  }))

  // Excluye del mapa los markers que ya están en una ruta.
  const routedKeys = useMemo(() => {
    const keys = new Set<string>()

    routes.forEach((route) => {
      route.markers.forEach((marker) => {
        keys.add(getMarkerKey(marker))
      })
    })

    return keys
  }, [routes])

  // Convierte los markers a features geojson para clustering.
  const points = useMemo(
    () =>
      markers.map((marker) => ({
        type: 'Feature' as const,
        properties: { marker },
        geometry: {
          type: 'Point' as const,
          coordinates: [marker.longitude, marker.latitude] as [number, number],
        },
      })),
    [markers],
  )

  // Construye el índice de clusters solo si está habilitado.
  const clusterIndex = useMemo(() => {
    if (!cluster || points.length === 0) {
      return null
    }

    return new Supercluster<{ marker: PdvMarker }>({
      radius: 60,
      maxZoom: 17,
    }).load(points)
  }, [cluster, points])

  // Mantiene el estado visible del mapa sincronizado con Leaflet.
  useEffect(() => {
    const updateViewState = () => {
      setViewState({
        bounds: map.getBounds(),
        zoom: map.getZoom(),
      })
    }

    updateViewState()
    map.on({ moveend: updateViewState, zoomend: updateViewState })

    return () => {
      map.off({ moveend: updateViewState, zoomend: updateViewState })
    }
  }, [map, markers])

  // Calcula qué clusters o markers entran en la vista actual.
  const visibleFeatures = useMemo(() => {
    if (!clusterIndex) {
      return null
    }

    const bounds = viewState.bounds
    return clusterIndex.getClusters(
      [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
      viewState.zoom,
    )
  }, [clusterIndex, viewState])

  if (!clusterIndex || !visibleFeatures) {
    return (
      <>
        {markers.map((marker, index) => {
          const markerKey = getMarkerKey(marker)

          if (routedKeys.has(markerKey)) {
            return null
          }

          return (
            <Marker
              key={`${marker.pdv}-${index}`}
              position={[marker.latitude, marker.longitude]}
              icon={createLayerMarkerIcon(marker.layerColor ?? '#2563eb')}
            >
              <Popup>
                <FreeMarkerPopup marker={marker} onStartRoute={onStartRoute} />
              </Popup>
            </Marker>
          )
        })}
      </>
    )
  }

  return (
    <>
      {visibleFeatures.map((feature) => {
        const [longitude, latitude] = feature.geometry.coordinates

        if ('cluster' in feature.properties && feature.properties.cluster) {
          const clusterId = feature.properties.cluster_id
          const pointCount = feature.properties.point_count_abbreviated

          return (
            <Marker
              key={`cluster-${clusterId}`}
              position={[latitude, longitude]}
              icon={createClusterIcon(pointCount)}
              eventHandlers={{
                click: () => {
                  const expansionZoom = Math.min(clusterIndex.getClusterExpansionZoom(clusterId), 18)
                  map.flyTo([latitude, longitude], expansionZoom, { animate: true })
                },
              }}
            />
          )
        }

        const marker = feature.properties.marker

        if (routedKeys.has(getMarkerKey(marker))) {
          return null
        }

        return (
          <Marker
            key={`${marker.pdv}-${marker.latitude}-${marker.longitude}`}
            position={[marker.latitude, marker.longitude]}
            icon={createLayerMarkerIcon(marker.layerColor ?? '#2563eb')}
          >
            <Popup>
              <FreeMarkerPopup marker={marker} onStartRoute={onStartRoute} />
            </Popup>
          </Marker>
        )
      })}
    </>
  )
}

// Dibuja las líneas de cada ruta optimizada.
// Se llama desde `MapViewComponent`.
function RouteLayer({ routes }: { routes: DrawnRoute[] }) {
  return (
    <>
      {routes.map((route) => {
        if (route.path.length < 2) {
          return null
        }

        return (
          <Polyline
            key={`route-line-${route.id}`}
            positions={route.path.map((point) => [point.latitude, point.longitude] as [number, number])}
            pathOptions={{
              color: route.color,
              weight: 5,
              opacity: 0.9,
            }}
          />
        )
      })}
    </>
  )
}

// Dibuja los markers numerados de cada ruta.
// Se llama desde `MapViewComponent`.
function RouteMarkerLayer({
  routes,
  activeLayerId,
  onRestartRoute,
}: {
  routes: DrawnRoute[]
  activeLayerId?: string
  onRestartRoute: (routeId: string, startMarker: PdvMarker) => void
}) {
  return (
    <>
      {routes.map((route) =>
        route.markers.map((marker, index) => (
          <Marker
            key={`route-${route.id}-${marker.pdv}-${marker.latitude}-${marker.longitude}-${index}`}
            position={[marker.latitude, marker.longitude]}
            icon={createRouteMarkerIcon(marker.layerColor ?? route.color, index + 1)}
            zIndexOffset={(route.layerIds?.includes(activeLayerId ?? '') ? 2000 : 1000) + index}
          >
            <Popup>
              <MarkerPopup
                marker={marker}
                routeName={route.name}
                order={index + 1}
                onRestartRoute={(startMarker) => onRestartRoute(route.id, startMarker)}
              />
            </Popup>
          </Marker>
        )),
      )}
    </>
  )
}

// Reordena una ruta usando el marker inicial elegido por el usuario.
// Se llama desde `MarkerPopup`.
async function restartRouteOrder(
  routeId: string,
  startMarker: PdvMarker,
  routes: DrawnRoute[],
  onRoutesChange?: (routes: DrawnRoute[]) => void,
  signal?: AbortSignal,
) {
  if (!onRoutesChange) {
    return
  }

  const route = routes.find((item) => item.id === routeId)
  if (!route) {
    return
  }

  const result = await optimizeRoute(route.markers, startMarker, signal)
  if (!result.success) {
    return
  }

  onRoutesChange(
    routes.map((item) =>
      item.id === routeId
        ? {
            ...item,
            markers: hydrateOptimizedMarkers(result.orderedPdvs, route.markers),
            path: result.path,
            legs: result.legs,
            totalDistanceMeters: result.totalDistanceMeters,
            totalDurationSeconds: result.totalDurationSeconds,
          }
        : item,
    ),
  )
}

// Pide cuántos PDV tendrá la ruta nueva.
// Se usa en `handleStartRoute`.
async function requestRouteSize(maxMarkers: number) {
  const result = await Swal.fire({
    title: 'Crear ruta',
    text: `Ingresa cuantos PDV tendra la ruta. Disponibles: ${maxMarkers}.`,
    input: 'number',
    inputValue: Math.min(maxMarkers, 10),
    inputAttributes: {
      min: '1',
      max: String(maxMarkers),
      step: '1',
    },
    showCancelButton: true,
    confirmButtonText: 'Aceptar',
    cancelButtonText: 'Cancelar',
    inputValidator: (value) => {
      const requestedCount = Number(value)

      if (!Number.isInteger(requestedCount) || requestedCount < 1) {
        return 'Ingresa un numero entero mayor a cero.'
      }

      if (requestedCount > maxMarkers) {
        return `Solo hay ${maxMarkers} PDV disponibles para esta ruta.`
      }

      return undefined
    },
  })

  if (!result.isConfirmed) {
    return null
  }

  return Number(result.value)
}

// Crea una ruta manual desde un marker inicial.
// Se usa en `MapViewComponent` cuando el usuario pulsa "Iniciar".
async function createRouteFromMarker(
  startMarker: PdvMarker,
  requestedCount: number,
  markers: PdvMarker[],
  routes: DrawnRoute[],
  signal?: AbortSignal,
) {
  const availableMarkers = getUnassignedMarkers(markers, routes)

  if (availableMarkers.length === 0) {
    return null
  }

  const orderedAvailableResult = await optimizeRoute(availableMarkers, startMarker, signal)
  if (!orderedAvailableResult.success) {
    throw new Error(orderedAvailableResult.error ?? 'No se pudo calcular una nueva ruta.')
  }

  const selectedMarkers = orderedAvailableResult.orderedPdvs.slice(0, requestedCount)
  const routeResult = await optimizeRoute(selectedMarkers, startMarker, signal)
  const hydratedSelectedMarkers = hydrateOptimizedMarkers(selectedMarkers, availableMarkers)
  const hydratedOrderedMarkers = routeResult.success
    ? hydrateOptimizedMarkers(routeResult.orderedPdvs, hydratedSelectedMarkers)
    : hydratedSelectedMarkers

  return {
    id: createManualRouteId(),
    name: getDefaultRouteName(routes.length),
    color: startMarker.layerColor ?? hydratedSelectedMarkers[0]?.layerColor ?? getRouteColor(routes.length),
    layerIds: getMarkerLayerIds(hydratedSelectedMarkers),
    markers: hydratedOrderedMarkers,
    excludedMarkers: [],
    path: routeResult.success
      ? routeResult.path
      : hydratedSelectedMarkers.map((marker) => ({ latitude: marker.latitude, longitude: marker.longitude })),
    legs: routeResult.success ? routeResult.legs : [],
    totalDistanceMeters: routeResult.success ? routeResult.totalDistanceMeters : 0,
    totalDurationSeconds: routeResult.success ? routeResult.totalDurationSeconds : 0,
  } satisfies DrawnRoute
}

interface DrawSelectionControlProps {
  markers: PdvMarker[]
  routes: DrawnRoute[]
  onRoutesChange?: (routes: DrawnRoute[]) => void
}

// Controla las herramientas de dibujo para crear o actualizar rutas.
// Se monta desde `MapViewComponent`.
function DrawSelectionControl({ markers, routes, onRoutesChange }: DrawSelectionControlProps) {
  const map = useMap()
  // Guarda la capa dibujada para volver a calcular rutas cuando cambie algo.
  const drawnItemsRef = useRef<L.FeatureGroup | null>(null)
  const markersRef = useRef(markers)
  const routesRef = useRef(routes)
  const onRoutesChangeRef = useRef(onRoutesChange)
  const requestGenerationRef = useRef(0)
  const optimizationAbortRef = useRef<AbortController | null>(null)

  // Mantiene referencias vivas para evitar cierres con datos viejos.
  useEffect(() => {
    markersRef.current = markers
  }, [markers])

  // Instala el control de dibujo y rehace rutas cuando el usuario dibuja.
  useEffect(() => {
    routesRef.current = routes
  }, [routes])

  useEffect(() => {
    onRoutesChangeRef.current = onRoutesChange
  }, [onRoutesChange])

  useEffect(() => {
    const drawnItems = L.featureGroup()
    drawnItemsRef.current = drawnItems
    map.addLayer(drawnItems)

    // Reconstruye rutas desde las formas dibujadas y notifica al padre.
    const notifyRoutes = async () => {
      if (!onRoutesChangeRef.current) {
        return
      }

      const routeDrafts = buildRouteDrafts(markersRef.current, drawnItems, routesRef.current)
      const drawnLayerIds = getDrawnLayerIds(drawnItems)
      const generation = requestGenerationRef.current + 1
      requestGenerationRef.current = generation
      optimizationAbortRef.current?.abort()
      const abortController = new AbortController()
      optimizationAbortRef.current = abortController

      const nextRoutes = await withRouteLoadingAlert('Creando rutas', async () =>
        Promise.all(routeDrafts.map((routeDraft) => optimizeRouteDraft(routeDraft, abortController.signal))).catch((error) => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return null
          }

          throw error
        }),
      )

      if (!nextRoutes) {
        return
      }

      if (generation !== requestGenerationRef.current) {
        return
      }

      const mergedRoutes = [
        ...routesRef.current.filter((route) => !drawnLayerIds.has(route.id)),
        ...nextRoutes,
      ]
      syncRouteStyles(mergedRoutes, drawnItems)
      startTransition(() => {
        onRoutesChangeRef.current?.(mergedRoutes)
      })
    }

    const drawControl = new L.Control.Draw({
      position: 'topleft',
      draw: {
        polygon: {
          allowIntersection: false,
          showArea: false,
        },
        rectangle: {},
        circle: {},
        marker: false,
        polyline: false,
        circlemarker: false,
      },
      edit: {
        featureGroup: drawnItems,
        remove: true,
      },
    })

    map.addControl(drawControl)

    // Agrega la nueva figura al grupo dibujado y recalcula rutas.
    const handleCreated = (event: L.LeafletEvent & { layer: L.Layer }) => {
      drawnItems.addLayer(event.layer)
      void notifyRoutes()
    }

    // Recalcula rutas cuando el usuario edita una figura existente.
    const handleEdited = () => {
      void notifyRoutes()
    }

    // Recalcula rutas cuando el usuario borra una figura.
    const handleDeleted = () => {
      void notifyRoutes()
    }

    map.on(L.Draw.Event.CREATED, handleCreated)
    map.on(L.Draw.Event.EDITED, handleEdited)
    map.on(L.Draw.Event.DELETED, handleDeleted)

    return () => {
      map.off(L.Draw.Event.CREATED, handleCreated)
      map.off(L.Draw.Event.EDITED, handleEdited)
      map.off(L.Draw.Event.DELETED, handleDeleted)
      optimizationAbortRef.current?.abort()
      map.removeControl(drawControl)
      map.removeLayer(drawnItems)
      drawnItemsRef.current = null
    }
  }, [map])

  useEffect(() => {
    const drawnItems = drawnItemsRef.current

    if (drawnItems && drawnItems.getLayers().length > 0) {
      const drawnLayerIds = getDrawnLayerIds(drawnItems)
      const generation = requestGenerationRef.current + 1
      requestGenerationRef.current = generation
      optimizationAbortRef.current?.abort()
      const abortController = new AbortController()
      optimizationAbortRef.current = abortController

      void (async () => {
        const nextRoutes = await withRouteLoadingAlert('Actualizando rutas', async () =>
          Promise.all(
            buildRouteDrafts(markersRef.current, drawnItems, routesRef.current).map((routeDraft) => optimizeRouteDraft(routeDraft, abortController.signal)),
          ).catch((error) => {
            if (error instanceof DOMException && error.name === 'AbortError') {
              return null
            }

            throw error
          }),
        )

        if (!nextRoutes) {
          return
        }

        if (generation !== requestGenerationRef.current) {
          return
        }

        const mergedRoutes = [
          ...routesRef.current.filter((route) => !drawnLayerIds.has(route.id)),
          ...nextRoutes,
        ]
        syncRouteStyles(mergedRoutes, drawnItems)
        onRoutesChangeRef.current?.(mergedRoutes)
      })()
    }
  }, [markers])

  useEffect(() => {
    if (drawnItemsRef.current) {
      syncRouteStyles(routes, drawnItemsRef.current)
    }
  }, [routes])

  return null
}

// Ensambla el mapa completo con capas, rutas y controles.
// Se llama desde `routes.client/src/App.tsx` en `<MapView />`.
function MapViewComponent({ markers, cluster = true, routes, allRoutes, activeLayerId, fitBoundsKey = 0, focusRequest, onRoutesChange }: MapViewProps) {
  // Usa todas las rutas cuando existen para no perder contexto de dibujo.
  const routeContext = allRoutes ?? routes
  // Evita que una ruta reiniciada sobrescriba una más reciente.
  const restartGenerationRef = useRef(0)
  const restartAbortRef = useRef<AbortController | null>(null)
  const createGenerationRef = useRef(0)
  const createAbortRef = useRef<AbortController | null>(null)

  // Reordena la ruta elegida desde un marker inicial distinto.
  // Se dispara desde `RouteMarkerLayer`.
  const handleRestartRoute = async (routeId: string, startMarker: PdvMarker) => {
    const generation = restartGenerationRef.current + 1
    restartGenerationRef.current = generation
    restartAbortRef.current?.abort()
    const abortController = new AbortController()
    restartAbortRef.current = abortController

    await restartRouteOrder(
      routeId,
      startMarker,
      routeContext,
      (updatedRoutes) => {
        if (generation === restartGenerationRef.current) {
          onRoutesChange?.(updatedRoutes)
        }
      },
      abortController.signal,
    ).catch((error) => {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }

      throw error
    })
  }

  // Crea una ruta nueva a partir de un PDV libre.
  // Se dispara desde `MarkerLayer`.
  const handleStartRoute = async (startMarker: PdvMarker) => {
    const availableMarkers = getUnassignedMarkers(markers, routes)

    if (availableMarkers.length === 0) {
      await Swal.fire({
        icon: 'info',
        title: 'Sin PDV disponibles',
        text: 'Todos los PDV ya pertenecen a una ruta.',
        confirmButtonText: 'Aceptar',
      })
      return
    }

    const requestedCount = await requestRouteSize(availableMarkers.length)
    if (!requestedCount) {
      return
    }

    const generation = createGenerationRef.current + 1
    createGenerationRef.current = generation
    createAbortRef.current?.abort()
    const abortController = new AbortController()
    createAbortRef.current = abortController

    await withRouteLoadingAlert('Creando ruta', () => createRouteFromMarker(startMarker, requestedCount, markers, routes, abortController.signal))
      .then(async (nextRoute) => {
        if (!nextRoute || generation !== createGenerationRef.current) {
          return
        }

        onRoutesChange?.([...routeContext, nextRoute])
      })
      .catch(async (error) => {
        if (isAbortError(error)) {
          return
        }

        const message = error instanceof Error ? error.message : 'No se pudo crear la ruta.'
        await Swal.fire({
          icon: 'error',
          title: 'Error al crear la ruta',
          text: message,
          confirmButtonText: 'Aceptar',
        })
      })
  }

  useEffect(() => {
    return () => {
      restartAbortRef.current?.abort()
      createAbortRef.current?.abort()
    }
  }, [])

  return (
    <MapContainer
      center={[20, 0]}
      zoom={2}
      className="map-container"
      zoomControl={false}
    >
      <ZoomControl />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <FitBounds markers={markers} fitBoundsKey={fitBoundsKey} />
      <FocusMapTarget routes={routes} focusRequest={focusRequest} />

      <MarkerLayer
        markers={markers}
        cluster={cluster}
        routes={routes}
        onStartRoute={handleStartRoute}
      />
      <RouteMarkerLayer routes={routes} activeLayerId={activeLayerId} onRestartRoute={handleRestartRoute} />
      <RouteLayer routes={routes} />
      <DrawSelectionControl markers={markers} routes={routeContext} onRoutesChange={onRoutesChange} />
    </MapContainer>
  )
}

// Agrega el control de zoom de Leaflet en la esquina inferior derecha.
// Se monta desde `MapViewComponent`.
function ZoomControl() {
  const map = useMap()

  useEffect(() => {
    const control = L.control.zoom({ position: 'bottomright' })
    map.addControl(control)

    return () => {
      map.removeControl(control)
    }
  }, [map])

  return null
}

// Sincroniza el color de las figuras dibujadas con la ruta activa.
// Se usa dentro del flujo de dibujo de `DrawSelectionControl`.
function syncRouteStyles(routes: DrawnRoute[], drawnItems: L.FeatureGroup) {
  drawnItems.eachLayer((layer) => {
    const routeId = String(L.stamp(layer))
    const route = routes.find((item) => item.id === routeId)

    if (!route || !('setStyle' in layer) || typeof layer.setStyle !== 'function') {
      return
    }

    layer.setStyle({
      color: route.color,
      fillColor: route.color,
      weight: 3,
      fillOpacity: 0.18,
    })
  })
}

// Exporta el mapa principal que consume `routes.client/src/App.tsx`.
export const MapView = memo(MapViewComponent)

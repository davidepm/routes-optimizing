import { useEffect, useMemo, useState } from 'react'
import { useExcelUpload } from './hooks/useExcelUpload'
import { UploadPanel } from './components/UploadPanel'
import { MapView } from './components/MapView'
import { FileSummaryPanel } from './components/FileSummaryPanel'
import { RoutesInfoPanel, RoutesListPanel } from './components/RoutesPanel'
import { optimizeRoute } from './services/routesService'
import { exportRoutesToExcel } from './services/routesExportService'
import { loadWorkspace, saveWorkspace } from './services/workspaceStorage'
import type { DrawnRoute, ExcelLayer, MapFocusRequest, PdvMarker } from './types'
import './App.css'

const WORKSPACE_SAVE_DEBOUNCE_MS = 500
const ENABLE_WORKSPACE_PERSISTENCE = false
const LAYER_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#f97316', '#0891b2', '#be123c', '#4f46e5']

function getMarkerKey(marker: PdvMarker) {
  return `${marker.pdv}-${marker.latitude}-${marker.longitude}`
}

function hydrateOptimizedMarkers(orderedMarkers: PdvMarker[], sourceMarkers: PdvMarker[]) {
  const sourceMarkersByKey = new Map(sourceMarkers.map((marker) => [getMarkerKey(marker), marker]))

  return orderedMarkers.map((marker) => ({
    ...sourceMarkersByKey.get(getMarkerKey(marker)),
    ...marker,
  }))
}

function createLayerId() {
  return `layer-${crypto.randomUUID()}`
}

function createLayerColor(layerCount: number) {
  return LAYER_COLORS[layerCount % LAYER_COLORS.length]
}

function uniqueMarkers(markers: PdvMarker[]) {
  const markersByKey = new Map<string, PdvMarker>()

  markers.forEach((marker) => {
    const markerKey = getMarkerKey(marker)

    if (!markersByKey.has(markerKey)) {
      markersByKey.set(markerKey, marker)
    }
  })

  return [...markersByKey.values()]
}

function getVisibleMarkerKeys(layers: ExcelLayer[]) {
  return new Set(layers.filter((layer) => layer.visible).flatMap((layer) => layer.pdvKeys))
}

function getLayerIdsForRoute(route: DrawnRoute, layers: ExcelLayer[]) {
  const routeKeys = new Set([...route.markers, ...route.excludedMarkers].map(getMarkerKey))

  if (route.layerIds && route.layerIds.length > 0) {
    return route.layerIds.filter((layerId) => {
      const layer = layers.find((item) => item.id === layerId)

      return layer?.pdvKeys.some((pdvKey) => routeKeys.has(pdvKey)) ?? false
    })
  }

  const markerLayerIds = new Set(
    [...route.markers, ...route.excludedMarkers]
      .map((marker) => marker.layerId)
      .filter((layerId): layerId is string => Boolean(layerId)),
  )

  if (markerLayerIds.size > 0) {
    return [...markerLayerIds].filter((layerId) => layers.some((layer) => layer.id === layerId))
  }

  return layers
    .filter((layer) => layer.pdvKeys.some((pdvKey) => routeKeys.has(pdvKey)))
    .map((layer) => layer.id)
}

function filterRouteByMarkerKeys(route: DrawnRoute, markerKeys: Set<string>) {
  const nextMarkers = route.markers.filter((marker) => markerKeys.has(getMarkerKey(marker)))
  const nextExcludedMarkers = route.excludedMarkers.filter((marker) => markerKeys.has(getMarkerKey(marker)))
  const hasSameActiveMarkers = nextMarkers.length === route.markers.length

  return {
    ...route,
    markers: nextMarkers,
    excludedMarkers: nextExcludedMarkers,
    path: hasSameActiveMarkers ? route.path : nextMarkers.map((marker) => ({ latitude: marker.latitude, longitude: marker.longitude })),
    legs: hasSameActiveMarkers ? route.legs : [],
    totalDistanceMeters: hasSameActiveMarkers ? route.totalDistanceMeters : 0,
    totalDurationSeconds: hasSameActiveMarkers ? route.totalDurationSeconds : 0,
  }
}

function getRouteVisibleMarkerKeys(route: DrawnRoute, layers: ExcelLayer[]) {
  const routeLayerIds = getLayerIdsForRoute(route, layers)
  const routeLayers = routeLayerIds.length > 0
    ? layers.filter((layer) => routeLayerIds.includes(layer.id))
    : layers

  return new Set(routeLayers.filter((layer) => layer.visible).flatMap((layer) => layer.pdvKeys))
}

function addVisibleLayerNames(marker: PdvMarker, layers: ExcelLayer[], activeLayerId: string) {
  const markerKey = getMarkerKey(marker)
  const markerLayers = layers.filter((layer) => layer.visible && layer.pdvKeys.includes(markerKey))
  const primaryLayer = markerLayers.find((layer) => layer.id === activeLayerId) ?? markerLayers[0]

  return {
    ...marker,
    layerId: primaryLayer?.id,
    layerNames: markerLayers.map((layer) => layer.name),
    layerColor: primaryLayer?.color,
  }
}

function addVisibleRouteLayerNames(route: DrawnRoute, layers: ExcelLayer[], activeLayerId: string) {
  return {
    ...route,
    markers: route.markers.map((marker) => addVisibleLayerNames(marker, layers, activeLayerId)),
    excludedMarkers: route.excludedMarkers.map((marker) => addVisibleLayerNames(marker, layers, activeLayerId)),
  }
}

function getRoutePdvCount(route: DrawnRoute) {
  return route.markers.length + route.excludedMarkers.length
}

function uniqueRoutesById(routes: DrawnRoute[]) {
  const routesById = new Map<string, DrawnRoute>()

  routes.forEach((route) => {
    if (!routesById.has(route.id)) {
      routesById.set(route.id, route)
    }
  })

  return [...routesById.values()]
}

async function recalculateRoute(route: DrawnRoute, nextMarkers: PdvMarker[], nextExcludedMarkers: PdvMarker[]) {
  if (nextMarkers.length === 0) {
    return {
      ...route,
      markers: [],
      excludedMarkers: nextExcludedMarkers,
      path: [],
      legs: [],
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
    }
  }

  const result = await optimizeRoute(nextMarkers)

  if (!result.success) {
    return {
      ...route,
      markers: nextMarkers,
      excludedMarkers: nextExcludedMarkers,
      path: nextMarkers.map((marker) => ({ latitude: marker.latitude, longitude: marker.longitude })),
      legs: [],
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
    }
  }

  return {
    ...route,
    markers: hydrateOptimizedMarkers(result.orderedPdvs, nextMarkers),
    excludedMarkers: nextExcludedMarkers,
    path: result.path,
    legs: result.legs,
    totalDistanceMeters: result.totalDistanceMeters,
    totalDurationSeconds: result.totalDurationSeconds,
  }
}

function App() {
  const [markers, setMarkers] = useState<PdvMarker[]>([])
  const [layers, setLayers] = useState<ExcelLayer[]>([])
  const [activeLayerId, setActiveLayerId] = useState('')
  const [routes, setRoutes] = useState<DrawnRoute[]>([])
  const [activeRouteId, setActiveRouteId] = useState('')
  const [routeSearch, setRouteSearch] = useState('')
  const [showUploadPanel, setShowUploadPanel] = useState(true)
  const [showInfoPanel, setShowInfoPanel] = useState(true)
  const [mapFocusRequest, setMapFocusRequest] = useState<MapFocusRequest | null>(null)
  const [mapFitBoundsKey, setMapFitBoundsKey] = useState(0)
  const [isWorkspaceReady, setIsWorkspaceReady] = useState(!ENABLE_WORKSPACE_PERSISTENCE)
  const {
    selectedFile,
    loading,
    uploadResult,
    error,
    setSelectedFile,
    handleUpload,
    reset,
  } = useExcelUpload()

  const visibleMarkerKeys = useMemo(() => getVisibleMarkerKeys(layers), [layers])
  const resolvedActiveLayerId = useMemo(() => {
    const activeLayer = layers.find((layer) => layer.id === activeLayerId && layer.visible)

    return activeLayer?.id ?? layers.find((layer) => layer.visible)?.id ?? layers[0]?.id ?? ''
  }, [activeLayerId, layers])
  const visibleMarkers = useMemo(
    () => markers
      .filter((marker) => visibleMarkerKeys.has(getMarkerKey(marker)))
      .map((marker) => addVisibleLayerNames(marker, layers, resolvedActiveLayerId)),
    [layers, markers, resolvedActiveLayerId, visibleMarkerKeys],
  )
  const layerVisibleRoutes = useMemo(
    () => routes
      .map((route) => filterRouteByMarkerKeys(route, getRouteVisibleMarkerKeys(route, layers)))
      .filter((route) => getRoutePdvCount(route) > 0)
      .map((route) => addVisibleRouteLayerNames(route, layers, resolvedActiveLayerId)),
    [layers, resolvedActiveLayerId, routes],
  )
  const activeLayerRoutes = useMemo(
    () => layerVisibleRoutes.filter((route) => getLayerIdsForRoute(route, layers).includes(resolvedActiveLayerId)),
    [layerVisibleRoutes, layers, resolvedActiveLayerId],
  )
  const visibleRoutes = useMemo(
    () => activeLayerRoutes
      .filter((route) => route.visible !== false)
      .sort((left, right) => {
        const leftIsActiveLayer = getLayerIdsForRoute(left, layers).includes(resolvedActiveLayerId)
        const rightIsActiveLayer = getLayerIdsForRoute(right, layers).includes(resolvedActiveLayerId)

        return Number(leftIsActiveLayer) - Number(rightIsActiveLayer)
      }),
    [activeLayerRoutes, layers, resolvedActiveLayerId],
  )
  const activeRoute = visibleRoutes.find((route) => route.id === activeRouteId) ?? visibleRoutes[0] ?? null
  const resolvedActiveRouteId = activeRoute?.id ?? ''

  useEffect(() => {
    if (!ENABLE_WORKSPACE_PERSISTENCE) {
      return undefined
    }

    let isCancelled = false

    void loadWorkspace().then((workspace) => {
      if (isCancelled) {
        return
      }

      if (workspace) {
        setMarkers(workspace.markers)
        setLayers(workspace.layers)
        setActiveLayerId(workspace.activeLayerId ?? workspace.layers.find((layer) => layer.visible)?.id ?? workspace.layers[0]?.id ?? '')
        setRoutes(uniqueRoutesById(workspace.routes))
        setActiveRouteId(workspace.activeRouteId)
        setRouteSearch(workspace.routeSearch)
        setShowUploadPanel(workspace.showUploadPanel)
        setShowInfoPanel(workspace.showInfoPanel)
      }

      setIsWorkspaceReady(true)
    })

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isWorkspaceReady || !ENABLE_WORKSPACE_PERSISTENCE) {
      return undefined
    }

    const timeoutId = window.setTimeout(() => {
      void saveWorkspace({
        version: 2,
        updatedAt: new Date().toISOString(),
        markers,
        layers,
        routes,
        activeLayerId: resolvedActiveLayerId,
        activeRouteId: resolvedActiveRouteId,
        routeSearch,
        showUploadPanel,
        showInfoPanel,
      })
    }, WORKSPACE_SAVE_DEBOUNCE_MS)

    return () => window.clearTimeout(timeoutId)
  }, [isWorkspaceReady, layers, markers, resolvedActiveLayerId, resolvedActiveRouteId, routeSearch, routes, showInfoPanel, showUploadPanel])

  const requestRouteFocus = (routeId: string) => {
    setActiveRouteId(routeId)
    setMapFocusRequest((current) => ({
      kind: 'route',
      routeId,
      requestId: (current?.requestId ?? 0) + 1,
    }))
  }

  const requestMarkerFocus = (marker: PdvMarker) => {
    setMapFocusRequest((current) => ({
      kind: 'marker',
      marker,
      requestId: (current?.requestId ?? 0) + 1,
    }))
  }

  const handleRoutesChange = (updatedRoutes: DrawnRoute[]) => {
    const updatedRouteIds = new Set(updatedRoutes.map((route) => route.id))

    setRoutes((currentRoutes) => [
      ...uniqueRoutesById(currentRoutes).filter((route) => !updatedRouteIds.has(route.id)),
      ...updatedRoutes.map((route) => ({
        ...route,
        layerIds: getLayerIdsForRoute(route, layers),
      })),
    ])
  }

  const handleExcelUpload = async () => {
    const result = await handleUpload()

    if (!result?.success) {
      return
    }

    const createdAt = new Date().toISOString()
    const layerMarkers = uniqueMarkers(result.data)
    const nextLayer: ExcelLayer = {
      id: createLayerId(),
      name: selectedFile?.name ?? `Excel ${layers.length + 1}`,
      createdAt,
      visible: true,
      color: createLayerColor(layers.length),
      pdvKeys: layerMarkers.map(getMarkerKey),
    }

    setMarkers((currentMarkers) => uniqueMarkers([...currentMarkers, ...layerMarkers]))
    setLayers((currentLayers) => [...currentLayers, nextLayer])
    setActiveLayerId(nextLayer.id)
    setMapFocusRequest(null)
    setMapFitBoundsKey((value) => value + 1)
    reset()
  }

  const handleLayerVisibilityChange = (layerId: string, visible: boolean) => {
    setLayers((currentLayers) => {
      const nextLayers = currentLayers.map((layer) => (layer.id === layerId ? { ...layer, visible } : layer))

      if (visible) {
        setActiveLayerId(layerId)
        return nextLayers
      }

      setActiveLayerId((currentActiveLayerId) => {
        if (currentActiveLayerId !== layerId) {
          return currentActiveLayerId
        }

        return nextLayers.find((layer) => layer.visible)?.id ?? nextLayers[0]?.id ?? ''
      })

      return nextLayers
    })
  }

  const handleActiveLayerChange = (layerId: string) => {
    setActiveLayerId(layerId)
  }

  const handleLayerColorChange = (layerId: string, color: string) => {
    setLayers((currentLayers) => currentLayers.map((layer) => (layer.id === layerId ? { ...layer, color } : layer)))
  }

  const handleLayerDelete = (layerId: string) => {
    setLayers((currentLayers) => {
      const nextLayers = currentLayers.filter((layer) => layer.id !== layerId)
      const remainingKeys = new Set(nextLayers.flatMap((layer) => layer.pdvKeys))

      setMarkers((currentMarkers) => currentMarkers.filter((marker) => remainingKeys.has(getMarkerKey(marker))))
      setRoutes((currentRoutes) =>
        currentRoutes
          .map((route) => filterRouteByMarkerKeys(route, remainingKeys))
          .filter((route) => getRoutePdvCount(route) > 0)
          .map((route) => ({ ...route, layerIds: getLayerIdsForRoute(route, nextLayers) })),
      )

      setActiveLayerId((currentActiveLayerId) => {
        if (nextLayers.some((layer) => layer.id === currentActiveLayerId)) {
          return currentActiveLayerId
        }

        return nextLayers.find((layer) => layer.visible)?.id ?? nextLayers[0]?.id ?? ''
      })

      return nextLayers
    })
  }

  const handleRouteUpdate = (routeId: string, updates: Partial<Pick<DrawnRoute, 'name' | 'color'>>) => {
    setRoutes((currentRoutes) =>
      currentRoutes.map((route) => (route.id === routeId ? { ...route, ...updates } : route)),
    )
  }

  const handleRouteVisibilityChange = (routeId: string, visible: boolean) => {
    setRoutes((currentRoutes) => currentRoutes.map((route) => (route.id === routeId ? { ...route, visible } : route)))
  }

  const handleRouteDelete = (routeId: string) => {
    setRoutes((currentRoutes) => currentRoutes.filter((route) => route.id !== routeId))
  }

  const handleRoutesExport = () => {
    exportRoutesToExcel(activeLayerRoutes)
  }

  const handleRouteMarkerToggle = async (routeId: string, marker: PdvMarker) => {
    const route = routes.find((item) => item.id === routeId)
    if (!route) {
      return
    }

    const markerKey = getMarkerKey(marker)
    const isActive = route.markers.some((item) => getMarkerKey(item) === markerKey)
    const nextMarkers = isActive
      ? route.markers.filter((item) => getMarkerKey(item) !== markerKey)
      : [...route.markers, marker]
    const nextExcludedMarkers = isActive
      ? [...route.excludedMarkers, marker]
      : route.excludedMarkers.filter((item) => getMarkerKey(item) !== markerKey)
    const updatedRoute = await recalculateRoute(route, nextMarkers, nextExcludedMarkers)

    setRoutes((currentRoutes) =>
      currentRoutes.map((item) => (item.id === routeId ? { ...updatedRoute, layerIds: getLayerIdsForRoute(updatedRoute, layers) } : item)),
    )
  }

  return (
    <div className="app">
      <div className="map-toolbar" aria-label="Controles superiores">
        <div className="map-toolbar__buttons" role="group" aria-label="Controles del mapa">
          <button
            type="button"
            className="map-control-button"
            title="Mostrar u ocultar carga de Excel"
            aria-label="Mostrar u ocultar carga de Excel"
            onClick={() => setShowUploadPanel((value) => !value)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="map-control-button__icon">
              <path d="M12 3v10m0 0 4-4m-4 4-4-4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="map-control-button"
            title="Mostrar u ocultar información de rutas"
            aria-label="Mostrar u ocultar información de rutas"
            onClick={() => setShowInfoPanel((value) => !value)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="map-control-button__icon">
              <path d="M12 17v-6m0-4h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className={`excel-sidebar ${showUploadPanel ? '' : 'is-hidden'}`}>
          <UploadPanel
            selectedFile={selectedFile}
            loading={loading}
            markersCount={visibleMarkers.length}
            layers={layers.map((layer) => ({
              ...layer,
              active: layer.id === resolvedActiveLayerId,
              pdvCount: layer.pdvKeys.length,
              routeCount: uniqueRoutesById(routes).filter((route) => getLayerIdsForRoute(route, layers).includes(layer.id)).length,
            }))}
            error={error}
            collapsed={false}
            onFileChange={setSelectedFile}
            onUpload={handleExcelUpload}
            onActiveLayerChange={handleActiveLayerChange}
            onLayerVisibilityChange={handleLayerVisibilityChange}
            onLayerColorChange={handleLayerColorChange}
            onLayerDelete={handleLayerDelete}
            onShowPpvs={() => {}}
          />
          <FileSummaryPanel
            totalRows={uploadResult?.totalRecords ?? visibleMarkers.length}
            collapsed={false}
          />
        </div>
      </div>

      <MapView
        markers={visibleMarkers}
        cluster
        routes={visibleRoutes}
        allRoutes={uniqueRoutesById(routes)}
        activeLayerId={resolvedActiveLayerId}
        activeRouteId={activeRoute?.id ?? ''}
        fitBoundsKey={mapFitBoundsKey}
        focusRequest={mapFocusRequest}
        onRoutesChange={handleRoutesChange}
      />
      <div className="routes-sidebar">
        <RoutesListPanel
          routes={visibleRoutes}
          activeRouteId={activeRoute?.id ?? ''}
          searchTerm={routeSearch}
          collapsed={!showInfoPanel}
          onRouteChange={requestRouteFocus}
          onSearchChange={setRouteSearch}
          onMarkerFocus={requestMarkerFocus}
          onRouteMarkerToggle={handleRouteMarkerToggle}
        />
        <RoutesInfoPanel
          routes={activeLayerRoutes}
          activeRouteId={activeRoute?.id ?? ''}
          collapsed={!showInfoPanel}
          onRouteChange={requestRouteFocus}
          onRouteUpdate={handleRouteUpdate}
          onRouteVisibilityChange={handleRouteVisibilityChange}
          onRouteDelete={handleRouteDelete}
          onRoutesExport={handleRoutesExport}
        />
      </div>
    </div>
  )
}

export default App

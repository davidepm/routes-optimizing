import { useEffect, useMemo, useState } from 'react'
import { useExcelUpload } from './hooks/useExcelUpload'
import { UploadPanel } from './components/UploadPanel'
import { MapView } from './components/MapView'
import { FileSummaryPanel } from './components/FileSummaryPanel'
import { RoutesInfoPanel, RoutesListPanel } from './components/RoutesPanel'
import { optimizeRoute } from './services/routesService'
import { loadWorkspace, saveWorkspace } from './services/workspaceStorage'
import type { DrawnRoute, MapFocusRequest, PdvMarker } from './types'
import './App.css'

const WORKSPACE_SAVE_DEBOUNCE_MS = 500

function getMarkerKey(marker: PdvMarker) {
  return `${marker.pdv}-${marker.latitude}-${marker.longitude}`
}

function getRoutePdvCount(route: DrawnRoute) {
  return route.markers.length + route.excludedMarkers.length
}

async function recalculateRoute(route: DrawnRoute, nextMarkers: PdvMarker[], nextExcludedMarkers: PdvMarker[]) {
  if (nextMarkers.length === 0) {
    return {
      ...route,
      markers: [],
      excludedMarkers: nextExcludedMarkers,
      path: [],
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
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
    }
  }

  return {
    ...route,
    markers: result.orderedPdvs,
    excludedMarkers: nextExcludedMarkers,
    path: result.path,
    totalDistanceMeters: result.totalDistanceMeters,
    totalDurationSeconds: result.totalDurationSeconds,
  }
}

function App() {
  const [markers, setMarkers] = useState<PdvMarker[]>([])
  const [routes, setRoutes] = useState<DrawnRoute[]>([])
  const [activeRouteId, setActiveRouteId] = useState('')
  const [routeSearch, setRouteSearch] = useState('')
  const [showUploadPanel, setShowUploadPanel] = useState(true)
  const [showInfoPanel, setShowInfoPanel] = useState(true)
  const [mapFocusRequest, setMapFocusRequest] = useState<MapFocusRequest | null>(null)
  const [isWorkspaceReady, setIsWorkspaceReady] = useState(false)
  const {
    selectedFile,
    loading,
    uploadResult,
    error,
    setSelectedFile,
    handleUpload,
  } = useExcelUpload()

  const visibleRoutes = useMemo(
    () => routes.filter((route) => getRoutePdvCount(route) > 0),
    [routes],
  )
  const activeRoute = visibleRoutes.find((route) => route.id === activeRouteId) ?? visibleRoutes[0] ?? null
  const resolvedActiveRouteId = activeRoute?.id ?? ''

  useEffect(() => {
    let isCancelled = false

    void loadWorkspace().then((workspace) => {
      if (isCancelled) {
        return
      }

      if (workspace) {
        setMarkers(workspace.markers)
        setRoutes(workspace.routes)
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
    if (!isWorkspaceReady) {
      return undefined
    }

    const timeoutId = window.setTimeout(() => {
      void saveWorkspace({
        version: 1,
        updatedAt: new Date().toISOString(),
        markers,
        routes,
        activeRouteId: resolvedActiveRouteId,
        routeSearch,
        showUploadPanel,
        showInfoPanel,
      })
    }, WORKSPACE_SAVE_DEBOUNCE_MS)

    return () => window.clearTimeout(timeoutId)
  }, [isWorkspaceReady, markers, resolvedActiveRouteId, routeSearch, routes, showInfoPanel, showUploadPanel])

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
    setRoutes(updatedRoutes)
  }

  const handleExcelUpload = async () => {
    const result = await handleUpload()

    if (!result?.success) {
      return
    }

    setMarkers(result.data)
    setRoutes([])
    setActiveRouteId('')
    setRouteSearch('')
    setMapFocusRequest(null)
  }

  const handleRouteUpdate = (routeId: string, updates: Partial<Pick<DrawnRoute, 'name' | 'color'>>) => {
    setRoutes((currentRoutes) =>
      currentRoutes.map((route) => (route.id === routeId ? { ...route, ...updates } : route)),
    )
  }

  const handleRouteDelete = (routeId: string) => {
    setRoutes((currentRoutes) => currentRoutes.filter((route) => route.id !== routeId))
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
      currentRoutes.map((item) => (item.id === routeId ? updatedRoute : item)),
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
            markersCount={markers.length}
            error={error}
            collapsed={false}
            onFileChange={setSelectedFile}
            onUpload={handleExcelUpload}
            onShowPpvs={() => {}}
          />
          <FileSummaryPanel
            totalRows={uploadResult?.totalRecords ?? markers.length}
            collapsed={false}
          />
        </div>
      </div>

      <MapView
        markers={markers}
        cluster
        routes={routes}
        activeRouteId={activeRoute?.id ?? ''}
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
          routes={visibleRoutes}
          activeRouteId={activeRoute?.id ?? ''}
          collapsed={!showInfoPanel}
          onRouteChange={requestRouteFocus}
          onRouteUpdate={handleRouteUpdate}
          onRouteDelete={handleRouteDelete}
        />
      </div>
    </div>
  )
}

export default App

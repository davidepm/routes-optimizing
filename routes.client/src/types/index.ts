export interface PdvMarker {
  pdv: string
  latitude: number
  longitude: number
  layerId?: string
  layerNames?: string[]
  layerColor?: string
}

export interface ExcelLayer {
  id: string
  name: string
  createdAt: string
  visible: boolean
  color: string
  pdvKeys: string[]
}

export interface ExcelUploadResponse {
  success: boolean
  totalRecords: number
  validRecords: number
  invalidRecords: number
  data: PdvMarker[]
  error?: string
}

export interface DrawnRoute {
  id: string
  name: string
  color: string
  visible?: boolean
  layerIds?: string[]
  markers: PdvMarker[]
  excludedMarkers: PdvMarker[]
  path: RoutePoint[]
  legs: RouteLeg[]
  totalDistanceMeters: number
  totalDurationSeconds: number
}

export interface RoutePoint {
  latitude: number
  longitude: number
}

export interface RouteLeg {
  fromOrder: number
  toOrder: number
  fromPdv: PdvMarker | null
  toPdv: PdvMarker | null
  distanceMeters: number
  durationSeconds: number
}

export type MapFocusRequest =
  | {
      kind: 'route'
      routeId: string
      requestId: number
    }
  | {
      kind: 'marker'
      marker: PdvMarker
      requestId: number
    }

export interface OptimizeRouteResponse {
  success: boolean
  orderedPdvs: PdvMarker[]
  path: RoutePoint[]
  legs: RouteLeg[]
  totalDistanceMeters: number
  totalDurationSeconds: number
  error?: string
}

export interface PersistedWorkspaceV1 {
  version: 1
  updatedAt: string
  markers: PdvMarker[]
  routes: DrawnRoute[]
  activeRouteId: string
  routeSearch: string
  showUploadPanel: boolean
  showInfoPanel: boolean
}

export interface PersistedWorkspaceV2 {
  version: 2
  updatedAt: string
  markers: PdvMarker[]
  layers: ExcelLayer[]
  routes: DrawnRoute[]
  activeLayerId?: string
  activeRouteId: string
  routeSearch: string
  showUploadPanel: boolean
  showInfoPanel: boolean
}

export type PersistedWorkspace = PersistedWorkspaceV1 | PersistedWorkspaceV2

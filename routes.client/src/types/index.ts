export interface PdvMarker {
  pdv: string
  latitude: number
  longitude: number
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
  markers: PdvMarker[]
  excludedMarkers: PdvMarker[]
  path: RoutePoint[]
  totalDistanceMeters: number
  totalDurationSeconds: number
}

export interface RoutePoint {
  latitude: number
  longitude: number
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

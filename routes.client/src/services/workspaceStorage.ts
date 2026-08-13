import type { DrawnRoute, ExcelLayer, PdvMarker, PersistedWorkspace, PersistedWorkspaceV1, PersistedWorkspaceV2, RouteLeg, RoutePoint } from '../types'

const DB_NAME = 'routes-workspace-db'
const DB_VERSION = 1
const STORE_NAME = 'workspace'
const WORKSPACE_KEY = 'current'
const SIZE_WARNING_BYTES = 10 * 1024 * 1024
const DEFAULT_LAYER_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#f97316', '#0891b2', '#be123c', '#4f46e5']

function openWorkspaceDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open workspace storage.'))
  })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPdvMarker(value: unknown): value is PdvMarker {
  return isObject(value)
    && typeof value.pdv === 'string'
    && typeof value.latitude === 'number'
    && typeof value.longitude === 'number'
}

function getMarkerKey(marker: PdvMarker) {
  return `${marker.pdv}-${marker.latitude}-${marker.longitude}`
}

function getDefaultLayerColor(index: number) {
  return DEFAULT_LAYER_COLORS[index % DEFAULT_LAYER_COLORS.length]
}

function isExcelLayer(value: unknown): value is ExcelLayer {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.createdAt === 'string'
    && typeof value.visible === 'boolean'
    && (value.color === undefined || typeof value.color === 'string')
    && Array.isArray(value.pdvKeys)
    && value.pdvKeys.every((key) => typeof key === 'string')
}

function isRoutePoint(value: unknown): value is RoutePoint {
  return isObject(value)
    && typeof value.latitude === 'number'
    && typeof value.longitude === 'number'
}

function isRouteLeg(value: unknown): value is RouteLeg {
  return isObject(value)
    && typeof value.fromOrder === 'number'
    && typeof value.toOrder === 'number'
    && (value.fromPdv === null || isPdvMarker(value.fromPdv))
    && (value.toPdv === null || isPdvMarker(value.toPdv))
    && typeof value.distanceMeters === 'number'
    && typeof value.durationSeconds === 'number'
}

function isDrawnRoute(value: unknown): value is DrawnRoute {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.color === 'string'
    && Array.isArray(value.markers)
    && value.markers.every(isPdvMarker)
    && Array.isArray(value.excludedMarkers)
    && value.excludedMarkers.every(isPdvMarker)
    && Array.isArray(value.path)
    && value.path.every(isRoutePoint)
    && (value.legs === undefined || (Array.isArray(value.legs) && value.legs.every(isRouteLeg)))
    && typeof value.totalDistanceMeters === 'number'
    && typeof value.totalDurationSeconds === 'number'
}

function isPersistedWorkspaceV1(value: unknown): value is PersistedWorkspaceV1 {
  return isObject(value)
    && value.version === 1
    && typeof value.updatedAt === 'string'
    && Array.isArray(value.markers)
    && value.markers.every(isPdvMarker)
    && Array.isArray(value.routes)
    && value.routes.every(isDrawnRoute)
    && typeof value.activeRouteId === 'string'
    && typeof value.routeSearch === 'string'
    && typeof value.showUploadPanel === 'boolean'
    && typeof value.showInfoPanel === 'boolean'
}

function isPersistedWorkspaceV2(value: unknown): value is PersistedWorkspaceV2 {
  return isObject(value)
    && value.version === 2
    && typeof value.updatedAt === 'string'
    && Array.isArray(value.markers)
    && value.markers.every(isPdvMarker)
    && Array.isArray(value.layers)
    && value.layers.every(isExcelLayer)
    && Array.isArray(value.routes)
    && value.routes.every(isDrawnRoute)
    && typeof value.activeRouteId === 'string'
    && typeof value.routeSearch === 'string'
    && typeof value.showUploadPanel === 'boolean'
    && typeof value.showInfoPanel === 'boolean'
}

function migrateWorkspaceV1(workspace: PersistedWorkspaceV1): PersistedWorkspaceV2 {
  const layerId = 'legacy-workspace'

  return {
    version: 2,
    updatedAt: workspace.updatedAt,
    markers: workspace.markers,
    layers: workspace.markers.length > 0
      ? [{
          id: layerId,
          name: 'Workspace restaurado',
          createdAt: workspace.updatedAt,
          visible: true,
          color: getDefaultLayerColor(0),
          pdvKeys: workspace.markers.map(getMarkerKey),
        }]
      : [],
    routes: workspace.routes.map((route) => ({
      ...route,
      legs: route.legs ?? [],
      layerIds: route.layerIds ?? (workspace.markers.length > 0 ? [layerId] : []),
    })),
    activeLayerId: workspace.markers.length > 0 ? layerId : undefined,
    activeRouteId: workspace.activeRouteId,
    routeSearch: workspace.routeSearch,
    showUploadPanel: workspace.showUploadPanel,
    showInfoPanel: workspace.showInfoPanel,
  }
}

function normalizeWorkspaceV2(workspace: PersistedWorkspaceV2): PersistedWorkspaceV2 {
  return {
    ...workspace,
    layers: workspace.layers.map((layer, index) => ({
      ...layer,
      color: layer.color || getDefaultLayerColor(index),
    })),
    routes: workspace.routes.map((route) => ({
      ...route,
      legs: route.legs ?? [],
      visible: route.visible ?? true,
    })),
    activeLayerId: typeof workspace.activeLayerId === 'string'
      ? workspace.activeLayerId
      : workspace.layers.find((layer) => layer.visible)?.id ?? workspace.layers[0]?.id,
  }
}

function normalizeWorkspace(value: unknown): PersistedWorkspaceV2 | null {
  if (isPersistedWorkspaceV2(value)) {
    return normalizeWorkspaceV2(value)
  }

  if (isPersistedWorkspaceV1(value)) {
    return migrateWorkspaceV1(value)
  }

  return null
}

function estimateWorkspaceBytes(workspace: PersistedWorkspace) {
  return new Blob([JSON.stringify(workspace)]).size
}

export async function loadWorkspace(): Promise<PersistedWorkspaceV2 | null> {
  try {
    const db = await openWorkspaceDb()

    return await new Promise<PersistedWorkspaceV2 | null>((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(WORKSPACE_KEY)
      let workspace: PersistedWorkspaceV2 | null = null
      let shouldDeleteInvalidWorkspace = false

      request.onsuccess = () => {
        if (request.result === undefined) {
          return
        }

        const normalizedWorkspace = normalizeWorkspace(request.result)

        if (normalizedWorkspace) {
          workspace = normalizedWorkspace
          return
        }

        shouldDeleteInvalidWorkspace = true
      }

      transaction.oncomplete = () => {
        db.close()

        if (shouldDeleteInvalidWorkspace) {
          void deleteWorkspace()
        }

        resolve(workspace)
      }

      transaction.onerror = () => {
        db.close()
        console.warn('No se pudo leer el workspace local.', transaction.error)
        resolve(null)
      }
    })
  } catch (error) {
    console.warn('No se pudo abrir el storage local del workspace.', error)
    return null
  }
}

export async function saveWorkspace(workspace: PersistedWorkspaceV2): Promise<void> {
  try {
    const estimatedBytes = estimateWorkspaceBytes(workspace)

    if (estimatedBytes > SIZE_WARNING_BYTES) {
      console.warn(`El workspace local pesa aproximadamente ${(estimatedBytes / 1024 / 1024).toFixed(1)} MB.`)
    }

    const db = await openWorkspaceDb()

    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)

      store.put(workspace, WORKSPACE_KEY)

      transaction.oncomplete = () => {
        db.close()
        resolve()
      }

      transaction.onerror = () => {
        db.close()
        console.warn('No se pudo guardar el workspace local.', transaction.error)
        resolve()
      }
    })
  } catch (error) {
    console.warn('No se pudo persistir el workspace local.', error)
  }
}

export async function deleteWorkspace(): Promise<void> {
  try {
    const db = await openWorkspaceDb()

    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)

      store.delete(WORKSPACE_KEY)

      transaction.oncomplete = () => {
        db.close()
        resolve()
      }

      transaction.onerror = () => {
        db.close()
        console.warn('No se pudo borrar el workspace local.', transaction.error)
        resolve()
      }
    })
  } catch (error) {
    console.warn('No se pudo abrir el storage local para borrar el workspace.', error)
  }
}

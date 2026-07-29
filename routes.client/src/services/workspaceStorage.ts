import type { DrawnRoute, PdvMarker, PersistedWorkspaceV1, RoutePoint } from '../types'

const DB_NAME = 'routes-workspace-db'
const DB_VERSION = 1
const STORE_NAME = 'workspace'
const WORKSPACE_KEY = 'current'
const SIZE_WARNING_BYTES = 10 * 1024 * 1024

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

function isRoutePoint(value: unknown): value is RoutePoint {
  return isObject(value)
    && typeof value.latitude === 'number'
    && typeof value.longitude === 'number'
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
    && typeof value.totalDistanceMeters === 'number'
    && typeof value.totalDurationSeconds === 'number'
}

function isPersistedWorkspace(value: unknown): value is PersistedWorkspaceV1 {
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

function estimateWorkspaceBytes(workspace: PersistedWorkspaceV1) {
  return new Blob([JSON.stringify(workspace)]).size
}

export async function loadWorkspace(): Promise<PersistedWorkspaceV1 | null> {
  try {
    const db = await openWorkspaceDb()

    return await new Promise<PersistedWorkspaceV1 | null>((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(WORKSPACE_KEY)
      let workspace: PersistedWorkspaceV1 | null = null
      let shouldDeleteInvalidWorkspace = false

      request.onsuccess = () => {
        if (request.result === undefined) {
          return
        }

        if (isPersistedWorkspace(request.result)) {
          workspace = request.result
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

export async function saveWorkspace(workspace: PersistedWorkspaceV1): Promise<void> {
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

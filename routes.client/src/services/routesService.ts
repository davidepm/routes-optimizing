import type { OptimizeRouteResponse, PdvMarker } from '../types'

const API_BASE = '/api/routes'
const MAX_OPTIMIZE_ATTEMPTS = 3

function buildEmptyResponse(error?: string): OptimizeRouteResponse {
  return {
    success: false,
    orderedPdvs: [],
    path: [],
    legs: [],
    totalDistanceMeters: 0,
    totalDurationSeconds: 0,
    error,
  }
}

export async function optimizeRoute(
  pdvs: PdvMarker[],
  startMarker?: PdvMarker,
  signal?: AbortSignal,
): Promise<OptimizeRouteResponse> {
  const startIndex = startMarker
    ? pdvs.findIndex((marker) => marker.pdv === startMarker.pdv
      && marker.latitude === startMarker.latitude
      && marker.longitude === startMarker.longitude)
    : undefined

  let lastErrorResponse: OptimizeRouteResponse | null = null

  for (let attempt = 1; attempt <= MAX_OPTIMIZE_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE}/optimize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal,
        body: JSON.stringify({
          pdvs,
          startMarker,
          startIndex: startIndex !== undefined && startIndex >= 0 ? startIndex : undefined,
        }),
      })

      const payload = (await response.json().catch(() => null)) as OptimizeRouteResponse | null

      if (response.ok) {
        return payload ?? buildEmptyResponse('Respuesta vacía del servidor.')
      }

      lastErrorResponse = payload ?? buildEmptyResponse(`Route optimization failed with status ${response.status}`)

      if (attempt === MAX_OPTIMIZE_ATTEMPTS) {
        return lastErrorResponse
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error
      }

      if (attempt === MAX_OPTIMIZE_ATTEMPTS) {
        throw error
      }
    }
  }

  return lastErrorResponse ?? buildEmptyResponse('No se pudo optimizar la ruta despues de varios intentos.')
}

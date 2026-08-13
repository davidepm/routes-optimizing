import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { DrawnRoute, PdvMarker } from '../types'

interface RoutesListPanelProps {
  routes: DrawnRoute[]
  activeRouteId: string
  searchTerm: string
  collapsed?: boolean
  onRouteChange: (routeId: string) => void
  onSearchChange: (term: string) => void
  onMarkerFocus: (marker: PdvMarker) => void
  onRouteMarkerToggle: (routeId: string, marker: PdvMarker) => Promise<void>
}

interface RoutesInfoPanelProps {
  routes: DrawnRoute[]
  activeRouteId: string
  collapsed?: boolean
  onRouteChange: (routeId: string) => void
  onRouteUpdate: (routeId: string, updates: Partial<Pick<DrawnRoute, 'name' | 'color'>>) => void
  onRouteVisibilityChange: (routeId: string, visible: boolean) => void
  onRouteDelete: (routeId: string) => void
  onRoutesExport: () => void
}

// Filtra rutas que realmente tienen puntos para mostrar.
// Se usa dentro de `RoutesListPanel` y `RoutesInfoPanel`.
function useAvailableRoutes(routes: DrawnRoute[]) {
  return useMemo(() => routes.filter((route) => route.markers.length + route.excludedMarkers.length > 0), [routes])
}

// Genera una llave estable para comparar PDV por nombre y coordenadas.
// Se usa en `RoutesListPanel`.
function getMarkerKey(marker: PdvMarker) {
  return `${marker.pdv}-${marker.latitude}-${marker.longitude}`
}

// Arma la tabla de puntos activos y excluidos de una ruta.
// Se llama desde `RoutesListPanel` en este mismo archivo.
function getRoutePdvRows(route: DrawnRoute) {
  return [
    ...route.markers.map((marker, index) => ({
      marker,
      order: index + 1,
      isActive: true,
    })),
    ...route.excludedMarkers.map((marker) => ({
      marker,
      order: null,
      isActive: false,
    })),
  ]
}

// Convierte metros a una etiqueta corta para la UI.
// Se usa en `RoutesInfoPanel`.
function formatDistance(meters: number) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`
  }

  return `${Math.round(meters)} m`
}

// Convierte segundos a una etiqueta breve de duración.
// Se usa en `RoutesInfoPanel`.
function formatDuration(seconds: number) {
  const totalMinutes = Math.round(seconds / 60)

  if (totalMinutes < 60) {
    return `${totalMinutes} min`
  }

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  return `${hours} h ${minutes} min`
}

// Lista y administra los PDV de la ruta activa.
// Se llama desde `routes.client/src/App.tsx` en `<RoutesListPanel />`.
export function RoutesListPanel({
  routes,
  activeRouteId,
  searchTerm,
  collapsed = false,
  onRouteChange,
  onSearchChange,
  onMarkerFocus,
  onRouteMarkerToggle,
}: RoutesListPanelProps) {
  // Solo muestra rutas con contenido para evitar entradas vacías.
  const availableRoutes = useAvailableRoutes(routes)
  // Ruta seleccionada para el listado; si no hay ID válido, toma la primera.
  const activeRoute = availableRoutes.find((route) => route.id === activeRouteId) ?? availableRoutes[0] ?? null
  const normalizedSearch = searchTerm.trim().toLowerCase()
  // Marca el PDV que está siendo agregado o quitado en este momento.
  const [pendingMarkerKey, setPendingMarkerKey] = useState<string | null>(null)

  // Filtra los puntos visibles según la ruta activa y el texto buscado.
  const visibleMarkers = useMemo(() => {
    if (!activeRoute) {
      return [] as ReturnType<typeof getRoutePdvRows>
    }

    const routeRows = getRoutePdvRows(activeRoute)

    if (!normalizedSearch) {
      return routeRows
    }

    return routeRows.filter(({ marker }) => marker.pdv.toLowerCase().includes(normalizedSearch))
  }, [activeRoute, normalizedSearch])

  return (
    <aside className={`routes-card routes-card--list ${collapsed ? 'is-hidden' : ''}`} aria-label="Rutas">
      <div className="routes-card__header">
        <h2 className="routes-card__title">Rutas</h2>
        <span className="routes-card__count">{availableRoutes.length}</span>
      </div>

      {activeRoute ? (
        <>
          <div className="routes-card__controls">
            <label className="routes-card__field">
              <span>Ruta</span>
              <select
                className="routes-card__select"
                value={activeRoute.id}
                onChange={(event) => onRouteChange(event.target.value)}
              >
                 {availableRoutes.map((route) => (
                   <option key={route.id} value={route.id}>
                     {route.name} ({route.markers.length + route.excludedMarkers.length})
                   </option>
                 ))}
               </select>
            </label>

            <label className="routes-card__field">
              <span>Buscar</span>
              <input
                className="routes-card__input"
                type="search"
                value={searchTerm}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Buscar PDV"
              />
            </label>
          </div>

          <div className="routes-card__table-wrap">
            <table className="routes-card__table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Nombre</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleMarkers.map(({ marker, order, isActive }) => {
                  const markerKey = getMarkerKey(marker)
                  const isPending = pendingMarkerKey === markerKey

                  return (
                    <tr key={markerKey} className={isActive ? '' : 'routes-card__row--inactive'}>
                      <td>{order ?? '-'}</td>
                      <td>{marker.pdv}</td>
                      <td>{isActive ? 'En ruta' : 'Fuera'}</td>
                      <td>
                        <div className="routes-card__table-actions">
                          <button
                            type="button"
                            className="routes-card__icon-action"
                            aria-label={`Ver ${marker.pdv} en el mapa`}
                            title={`Ver ${marker.pdv} en el mapa`}
                            onClick={() => onMarkerFocus(marker)}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M12 21s6-5.46 6-11a6 6 0 1 0-12 0c0 5.54 6 11 6 11Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              <circle cx="12" cy="10" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className={`routes-card__action ${isActive ? 'is-remove' : 'is-add'}`}
                            disabled={isPending || !activeRoute}
                            onClick={async () => {
                              if (!activeRoute) {
                                return
                              }

                              setPendingMarkerKey(markerKey)

                              try {
                                await onRouteMarkerToggle(activeRoute.id, marker)
                              } finally {
                                setPendingMarkerKey((current) => (current === markerKey ? null : current))
                              }
                            }}
                          >
                            {isPending ? 'Procesando...' : isActive ? 'Quitar' : 'Agregar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )})}
              </tbody>
            </table>

              {visibleMarkers.length === 0 && (
                <p className="routes-card__empty routes-card__empty--table">No hay PDV que coincidan.</p>
              )}
          </div>
        </>
      ) : (
        <p className="routes-card__empty">Dibuja una forma en el mapa para crear rutas.</p>
      )}
    </aside>
  )
}

// Muestra el panel de detalle de rutas y permite editar o borrar.
// Se llama desde `routes.client/src/App.tsx` en `<RoutesInfoPanel />`.
export function RoutesInfoPanel({
  routes,
  activeRouteId,
  collapsed = false,
  onRouteChange,
  onRouteUpdate,
  onRouteVisibilityChange,
  onRouteDelete,
  onRoutesExport,
}: RoutesInfoPanelProps) {
  const availableRoutes = useAvailableRoutes(routes)
  // Guarda la ruta que se está editando en el modal.
  const [editingRoute, setEditingRoute] = useState<DrawnRoute | null>(null)
  // Nombre temporal mientras se edita la ruta.
  const [draftName, setDraftName] = useState('')
  // Color temporal mientras se edita la ruta.
  const [draftColor, setDraftColor] = useState('#2563eb')

  // Abre el editor con los datos actuales de la ruta.
  // Se llama desde el botón `Editar` de `RoutesInfoPanel`.
  const openEditor = (route: DrawnRoute) => {
    setEditingRoute(route)
    setDraftName(route.name)
    setDraftColor(route.color)
  }

  // Cierra el modal de edición sin guardar cambios.
  const closeEditor = () => setEditingRoute(null)

  // Persiste nombre y color editados en la ruta activa.
  // Se llama desde el botón `Guardar` del modal.
  const saveEditor = () => {
    if (!editingRoute) {
      return
    }

    onRouteUpdate(editingRoute.id, {
      name: draftName.trim() || editingRoute.name,
      color: draftColor,
    })
    closeEditor()
  }

  return (
    <>
      <aside className={`routes-card routes-card--info ${collapsed ? 'is-hidden' : ''}`} aria-label="Información de rutas">
        <div className="routes-card__header">
          <h3 className="routes-card__title">Información de rutas</h3>
          <span className="routes-card__count">{availableRoutes.length}</span>
        </div>

        <button
          type="button"
          className="routes-card__export"
          disabled={availableRoutes.length === 0}
          onClick={onRoutesExport}
        >
          Exportar Excel
        </button>

        <div className="routes-card__info-scroll">
          {availableRoutes.length > 0 ? (
            availableRoutes.map((route) => (
              <div
                key={route.id}
                className={`route-item ${route.id === activeRouteId ? 'is-active' : ''} ${route.visible === false ? 'is-hidden-route' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => onRouteChange(route.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onRouteChange(route.id)
                  }
                }}
              >
                <span className="route-item__swatch" style={{ backgroundColor: route.color }} />
                <div className="route-item__body">
                  <span className="route-item__name">{route.name}</span>
                  <span className="route-item__meta">
                    {route.markers.length}/{route.markers.length + route.excludedMarkers.length} puntos activos · {formatDistance(route.totalDistanceMeters)} · {formatDuration(route.totalDurationSeconds)}
                  </span>
                </div>
                <div className="route-item__actions">
                  <span className="route-item__count">{route.markers.length + route.excludedMarkers.length}</span>
                  <button
                    type="button"
                    className="route-item__visibility"
                    onClick={(event) => {
                      event.stopPropagation()
                      onRouteVisibilityChange(route.id, route.visible === false)
                    }}
                  >
                    {route.visible === false ? 'Mostrar' : 'Ocultar'}
                  </button>
                  <button
                    type="button"
                    className="route-item__delete"
                    onClick={(event) => {
                      event.stopPropagation()
                      onRouteDelete(route.id)
                    }}
                  >
                    Eliminar
                  </button>
                  <button
                    type="button"
                    className="route-item__edit"
                    onClick={(event) => {
                      event.stopPropagation()
                      openEditor(route)
                    }}
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="routes-card__empty">Aún no hay rutas creadas.</p>
          )}
        </div>
      </aside>

      {editingRoute && createPortal(
        <div className="route-modal" role="dialog" aria-modal="true" aria-labelledby="route-modal-title">
          <div className="route-modal__backdrop" onClick={closeEditor} />
          <div className="route-modal__card">
            <h4 id="route-modal-title" className="route-modal__title">Editar ruta</h4>

            <label className="route-modal__field">
              <span>Nombre</span>
              <input type="text" value={draftName} onChange={(event) => setDraftName(event.target.value)} />
            </label>

            <label className="route-modal__field">
              <span>Color</span>
              <input type="color" value={draftColor} onChange={(event) => setDraftColor(event.target.value)} />
            </label>

            <div className="route-modal__actions">
              <button type="button" className="route-modal__button" onClick={closeEditor}>
                Cancelar
              </button>
              <button type="button" className="route-modal__button route-modal__button--primary" onClick={saveEditor}>
                Guardar
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

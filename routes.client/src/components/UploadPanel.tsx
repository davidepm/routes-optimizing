import { useEffect, useRef, type ChangeEvent } from 'react'

interface UploadPanelProps {
  selectedFile: File | null
  loading: boolean
  markersCount: number
  layers: Array<{
    id: string
    name: string
    createdAt: string
    visible: boolean
    active: boolean
    color: string
    pdvCount: number
    routeCount: number
  }>
  error: string | null
  collapsed?: boolean
  onFileChange: (file: File | null) => void
  onUpload: () => void
  onActiveLayerChange: (layerId: string) => void
  onLayerVisibilityChange: (layerId: string, visible: boolean) => void
  onLayerColorChange: (layerId: string, color: string) => void
  onLayerDelete: (layerId: string) => void
  onShowPpvs: () => void
}

export function UploadPanel({
  selectedFile,
  loading,
  markersCount,
  layers,
  error,
  collapsed = false,
  onFileChange,
  onUpload,
  onActiveLayerChange,
  onLayerVisibilityChange,
  onLayerColorChange,
  onLayerDelete,
  onShowPpvs,
}: UploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Lee el Excel seleccionado y lo pasa al padre.
  // Se usa desde `routes.client/src/App.tsx` en `<UploadPanel />`.
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    onFileChange(file)
  }

  // Limpia el input cuando el archivo ya no existe en el estado.
  // Se ejecuta dentro de `routes.client/src/components/UploadPanel.tsx`.
  useEffect(() => {
    if (!selectedFile && fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [selectedFile])

  // Indica si ya hay PDV cargados para habilitar acciones del panel.
  const hasMarkers = markersCount > 0

  // Formatea la fecha de la capa para la tabla de archivos.
  // Se usa solo en esta vista de `UploadPanel`.
  const formatLayerDate = (value: string) => new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))

  return (
    <div className={`upload-panel ${collapsed ? 'is-hidden' : ''}`}>
      <h1 className="upload-panel__title">Optimización de rutas</h1>

      <div className="upload-panel__section">
        <input
          type="file"
          ref={fileInputRef}
          accept=".xls,.xlsx"
          onChange={handleFileChange}
          disabled={loading}
          className="upload-panel__file-input"
          id="file-input"
        />
        <label htmlFor="file-input" className="upload-panel__file-label">
          {selectedFile ? selectedFile.name : 'Selecciona un archivo Excel'}
        </label>
      </div>

      <div className="upload-panel__actions">
        <button
          type="button"
          onClick={onUpload}
          disabled={loading || !selectedFile}
          className="upload-panel__button upload-panel__button--primary"
        >
          {loading ? 'Cargando...' : 'Cargar archivo'}
        </button>

        <button
          type="button"
          onClick={onShowPpvs}
          disabled={!hasMarkers}
          className="upload-panel__button"
        >
          Mostrar PDV
        </button>
      </div>

      {error && (
        <div className="upload-panel__error">{error}</div>
      )}

      {loading && (
        <div className="upload-panel__loading">Procesando archivo...</div>
      )}

      {layers.length > 0 ? (
        <div className="upload-panel__layers" aria-label="Capas cargadas">
          <div className="upload-panel__layers-header">
            <span>Capas</span>
            <strong>{layers.length}</strong>
          </div>

          <div className="upload-panel__table-wrap">
            <table className="upload-panel__table">
              <thead>
                <tr>
                  <th>Ver</th>
                  <th>Activa</th>
                  <th>Color</th>
                  <th>Excel</th>
                  <th>PDV</th>
                  <th>Rutas</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {layers.map((layer) => (
                  <tr key={layer.id} className={layer.visible ? '' : 'upload-panel__row--muted'}>
                    <td>
                      <input
                        type="checkbox"
                        checked={layer.visible}
                        aria-label={`Mostrar ${layer.name}`}
                        onChange={(event) => onLayerVisibilityChange(layer.id, event.target.checked)}
                      />
                    </td>
                    <td>
                      <input
                        type="radio"
                        name="active-layer"
                        checked={layer.active}
                        aria-label={`Usar ${layer.name} para crear rutas`}
                        onChange={() => onActiveLayerChange(layer.id)}
                      />
                    </td>
                    <td>
                      <input
                        type="color"
                        value={layer.color}
                        className="upload-panel__color"
                        aria-label={`Color de ${layer.name}`}
                        onChange={(event) => onLayerColorChange(layer.id, event.target.value)}
                      />
                    </td>
                    <td>
                      <span className="upload-panel__layer-name" title={layer.name}>{layer.name}</span>
                      <span className="upload-panel__layer-date">{formatLayerDate(layer.createdAt)}</span>
                    </td>
                    <td>{layer.pdvCount}</td>
                    <td>{layer.routeCount}</td>
                    <td>
                      <button
                        type="button"
                        className="upload-panel__delete"
                        onClick={() => onLayerDelete(layer.id)}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : !selectedFile && !loading && !error && (
        <div className="upload-panel__empty">
          Carga un archivo Excel para ver los PDV en el mapa.
        </div>
      )}
    </div>
  )
}

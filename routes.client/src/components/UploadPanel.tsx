import type { ChangeEvent } from 'react'

interface UploadPanelProps {
  selectedFile: File | null
  loading: boolean
  markersCount: number
  error: string | null
  collapsed?: boolean
  onFileChange: (file: File | null) => void
  onUpload: () => void
  onShowPpvs: () => void
}

export function UploadPanel({
  selectedFile,
  loading,
  markersCount,
  error,
  collapsed = false,
  onFileChange,
  onUpload,
  onShowPpvs,
}: UploadPanelProps) {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    onFileChange(file)
  }

  const hasMarkers = markersCount > 0

  return (
    <div className={`upload-panel ${collapsed ? 'is-hidden' : ''}`}>
      <h1 className="upload-panel__title">Optimización de rutas</h1>

      <div className="upload-panel__section">
        <input
          type="file"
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

      {!selectedFile && !loading && !error && (
        <div className="upload-panel__empty">
          Carga un archivo Excel para ver los PDV en el mapa.
        </div>
      )}
    </div>
  )
}

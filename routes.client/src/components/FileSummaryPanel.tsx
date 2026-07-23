interface FileSummaryPanelProps {
  totalRows: number
  collapsed?: boolean
}

export function FileSummaryPanel({ totalRows, collapsed = false }: FileSummaryPanelProps) {
  return (
    <aside className={`file-summary ${collapsed ? 'is-hidden' : ''}`} aria-label="Resumen del archivo">
      <div className="file-summary__header">
        <h2 className="file-summary__title">Resumen del archivo</h2>
      </div>

      <div className="file-summary__body">
        <div className="file-summary__value">{totalRows.toLocaleString('es-ES')}</div>
        <div className="file-summary__label">Filas cargadas</div>
      </div>
    </aside>
  )
}

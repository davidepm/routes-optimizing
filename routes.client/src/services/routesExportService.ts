import type { DrawnRoute, RouteLeg } from '../types'

const EXCEL_MIME_TYPE = 'application/vnd.ms-excel;charset=utf-8'

function escapeXml(value: string | number | null | undefined) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function getCellType(value: string | number | null | undefined) {
  return typeof value === 'number' ? 'Number' : 'String'
}

function formatDistanceKm(meters: number) {
  return Number.isFinite(meters) ? meters / 1000 : 0
}

function formatDurationMinutes(seconds: number) {
  return Number.isFinite(seconds) ? seconds / 60 : 0
}

function getLayerNames(route: DrawnRoute) {
  return [...new Set(route.markers.flatMap((marker) => marker.layerNames ?? []))].join(', ')
}

function getRouteLeg(route: DrawnRoute, markerIndex: number) {
  return route.legs.find((leg) => leg.toOrder === markerIndex + 1) ?? null
}

function createFallbackLeg(route: DrawnRoute, markerIndex: number): RouteLeg | null {
  const fromPdv = route.markers[markerIndex - 1]
  const toPdv = route.markers[markerIndex]

  if (!fromPdv || !toPdv) {
    return null
  }

  return {
    fromOrder: markerIndex,
    toOrder: markerIndex + 1,
    fromPdv,
    toPdv,
    distanceMeters: 0,
    durationSeconds: 0,
  }
}

function renderSheet(name: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const tableRows = [headers, ...rows]
    .map((row) => `
      <Row>${row.map((cell) => `
        <Cell><Data ss:Type="${getCellType(cell)}">${escapeXml(cell)}</Data></Cell>
      `).join('')}</Row>
    `)
    .join('')

  return `
    <Worksheet ss:Name="${escapeXml(name)}">
      <Table>${tableRows}</Table>
      <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><DisplayGridlines/></WorksheetOptions>
    </Worksheet>
  `
}

function buildWorkbook(routes: DrawnRoute[]) {
  const activeRoutes = routes.filter((route) => route.markers.length > 0)
  const summaryRows = activeRoutes.map((route) => [
    route.name,
    getLayerNames(route),
    route.markers.length,
    route.excludedMarkers.length,
    formatDistanceKm(route.totalDistanceMeters),
    formatDurationMinutes(route.totalDurationSeconds),
    route.visible === false ? 'Oculta' : 'Visible',
  ])

  const detailRows = activeRoutes.flatMap((route) => route.markers.map((marker, index) => {
    const leg = index === 0 ? null : getRouteLeg(route, index) ?? createFallbackLeg(route, index)

    return [
      route.name,
      marker.layerNames?.join(', ') ?? '',
      index + 1,
      marker.pdv,
      marker.latitude,
      marker.longitude,
      leg?.fromPdv?.pdv ?? '',
      leg ? formatDistanceKm(leg.distanceMeters) : 0,
      leg ? formatDurationMinutes(leg.durationSeconds) : 0,
      index === 0 ? 'Inicio de ruta' : '',
    ]
  }))

  const excludedRows = activeRoutes.flatMap((route) => route.excludedMarkers.map((marker) => [
    route.name,
    marker.layerNames?.join(', ') ?? '',
    marker.pdv,
    marker.latitude,
    marker.longitude,
    'Fuera de ruta',
  ]))

  const sheets = [
    renderSheet('Resumen', ['Ruta', 'Capas', 'PDV activos', 'PDV fuera', 'Distancia total km', 'Tiempo total min', 'Estado'], summaryRows),
    renderSheet('Detalle PDV', ['Ruta', 'Capas', 'Orden', 'PDV', 'Latitud', 'Longitud', 'Viene desde', 'Distancia tramo km', 'Tiempo tramo min', 'Nota'], detailRows),
    renderSheet('PDV fuera', ['Ruta', 'Capas', 'PDV', 'Latitud', 'Longitud', 'Estado'], excludedRows),
  ]

  return `<?xml version="1.0" encoding="UTF-8"?>
    <?mso-application progid="Excel.Sheet"?>
    <Workbook
      xmlns="urn:schemas-microsoft-com:office:spreadsheet"
      xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
      xmlns:html="http://www.w3.org/TR/REC-html40">
      <Styles>
        <Style ss:ID="Default" ss:Name="Normal">
          <Alignment ss:Vertical="Center"/>
          <Borders/>
          <Font ss:FontName="Calibri" ss:Size="11"/>
        </Style>
      </Styles>
      ${sheets.join('')}
    </Workbook>`
}

export function exportRoutesToExcel(routes: DrawnRoute[]) {
  const workbook = buildWorkbook(routes)
  const blob = new Blob([workbook], { type: EXCEL_MIME_TYPE })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = `rutas-${new Date().toISOString().slice(0, 10)}.xls`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

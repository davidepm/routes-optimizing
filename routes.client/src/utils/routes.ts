const ROUTE_COLORS = ['#2563eb', '#16a34a', '#dc2626', '#7c3aed', '#ea580c', '#0891b2', '#ca8a04', '#be185d']

export function getRouteColor(index: number) {
  return ROUTE_COLORS[index % ROUTE_COLORS.length]
}

export function getDefaultRouteName(index: number) {
  return `Ruta ${index + 1}`
}

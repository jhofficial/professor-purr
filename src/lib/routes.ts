export type AppRoute = '/' | '/app' | '/login'

export function normalizeRoute(pathname: string): AppRoute {
  const cleaned =
    pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname || '/'
  if (cleaned === '/app' || cleaned.startsWith('/app/')) {
    return '/app'
  }
  if (cleaned === '/login' || cleaned.startsWith('/login/')) {
    return '/login'
  }
  return '/'
}

export function resolveRouteForAuth(
  route: AppRoute,
  isAuthenticated: boolean,
): AppRoute {
  if (isAuthenticated) {
    return '/app'
  }
  return route === '/login' ? '/login' : '/'
}

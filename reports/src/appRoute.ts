export type AppView = 'home' | 'report' | 'competitions' | 'competition' | 'forecast' | 'super8-forecast' | 'season'

export type AppRoute = {
  view: AppView
  reportKey?: string
  competitionKey?: string
  club?: string
}

const safeKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function readAppRoute(search: string): AppRoute {
  const params = new URLSearchParams(search)
  const reportKey = params.get('report')
  if (reportKey && safeKey.test(reportKey)) return { view: 'report', reportKey }

  const view = params.get('view')
  const competitionKey = params.get('competition')
  if (view === 'competitions') return { view: 'competitions' }
  if (view === 'competition' && competitionKey && safeKey.test(competitionKey)) return { view: 'competition', competitionKey }
  if (view === 'forecast' && competitionKey && safeKey.test(competitionKey)) {
    return competitionKey === 'super-8-permanencia-2026'
      ? { view: 'super8-forecast', competitionKey }
      : { view: 'forecast', competitionKey }
  }
  if (view === 'season') {
    const club = params.get('club')?.trim().slice(0, 100)
    return { view: 'season', ...(club ? { club } : {}) }
  }
  return { view: 'home' }
}

export function appRouteSearch(route: AppRoute): string {
  const params = new URLSearchParams()
  if (route.view === 'report' && route.reportKey && safeKey.test(route.reportKey)) {
    params.set('report', route.reportKey)
  } else if (route.view === 'competitions') {
    params.set('view', 'competitions')
  } else if (route.view === 'competition' && route.competitionKey && safeKey.test(route.competitionKey)) {
    params.set('view', 'competition')
    params.set('competition', route.competitionKey)
  } else if ((route.view === 'forecast' || route.view === 'super8-forecast') && route.competitionKey && safeKey.test(route.competitionKey)) {
    params.set('view', 'forecast')
    params.set('competition', route.competitionKey)
  } else if (route.view === 'season') {
    params.set('view', 'season')
    if (route.club?.trim()) params.set('club', route.club.trim().slice(0, 100))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

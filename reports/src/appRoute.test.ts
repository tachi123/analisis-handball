import { describe, expect, it } from 'vitest'
import { appRouteSearch, readAppRoute } from './appRoute'

describe('shareable app routes', () => {
  it('opens a selected match report from a short query link', () => {
    const route = readAppRoute('?report=2026-11-23-lanus-c-s-a-p-a')
    expect(route).toEqual({ view: 'report', reportKey: '2026-11-23-lanus-c-s-a-p-a' })
    expect(appRouteSearch(route)).toBe('?report=2026-11-23-lanus-c-s-a-p-a')
  })

  it('round-trips tournament list and detail links', () => {
    expect(readAppRoute('?view=competitions')).toEqual({ view: 'competitions' })
    const route = { view: 'competition' as const, competitionKey: 'permanencia-2026' }
    expect(readAppRoute(appRouteSearch(route))).toEqual(route)
  })

  it('round-trips both forecast destinations and a club season view', () => {
    const season = { view: 'season' as const, club: 'S.A.P.A.' }
    expect(readAppRoute(appRouteSearch(season))).toEqual(season)
    const super8 = { view: 'super8-forecast' as const, competitionKey: 'super-8-permanencia-2026' }
    expect(readAppRoute(appRouteSearch(super8))).toEqual(super8)
  })

  it('falls back safely for malformed routes', () => {
    expect(readAppRoute('?report=..%2Fsecret')).toEqual({ view: 'home' })
    expect(readAppRoute('?view=competition&competition=..%2Fsecret')).toEqual({ view: 'home' })
  })
})

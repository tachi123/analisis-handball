import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodePublicCompetition, decodePublicForecast, decodePublicTournamentCatalog } from './publicCompetitions'
import { decodePublicTournament } from './tournamentProjection'
import { decodeKnockoutForecast } from './knockoutForecast'
import { decodePublicReport } from './projection'
import { decodePublicReportCatalog } from './catalog'

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf-8'))

describe('shipped public artifacts', () => {
  it('decode the catalog and every tournament artifact', () => {
    const catalog = decodePublicTournamentCatalog(read('tournaments.json'))
    expect(catalog.tournaments).toHaveLength(4)
    for (const entry of catalog.tournaments) {
      const competition = decodePublicCompetition(read(entry.file))
      expect(competition.public_key).toBe(entry.key)
      expect(competition.rounds.length).toBeGreaterThan(0)
      if (entry.key === 'super-8-permanencia-2026') {
        expect(competition.standings).toHaveLength(0)
        expect(competition.insights.clubs).toHaveLength(0)
      } else {
        expect(competition.insights.clubs.length).toBeGreaterThan(0)
      }
    }
  })

  it('decodes the pending Super 8 final forecast', () => {
    const forecast = decodeKnockoutForecast(read('forecast_super-8-permanencia-2026.json'))
    expect(forecast.coverage).toMatchObject({ matches_total: 8, matches_counted: 6, pending: 2 })
    expect(forecast.fixtures).toHaveLength(2)
    expect(forecast.fixtures.some((fixture) => fixture.home === 'Lanús C' && fixture.away === 'S.A.P.A.')).toBe(true)
    expect(forecast.journey).toHaveLength(3)
    expect(forecast.journey.map((match) => match.stage)).toEqual(['Cuartos de final', 'Semifinal', 'Final'])
    expect(forecast.journey[0]).toMatchObject({ opponent: 'Municipalidad de Pilar', home_goals: 33, away_goals: 24, forecast_status: 'reconstructed' })
    expect(forecast.journey[2]).toMatchObject({ opponent: 'Lanús C', forecast_status: 'upcoming' })
    expect(forecast.opening_champion_probability).toBeGreaterThan(0)
    expect(forecast.semifinalists).toHaveLength(4)
    expect(forecast.semifinalists.every((team) => team.matches_played === 2)).toBe(true)
    expect(forecast.semifinalists.find((team) => team.club === 'S.A.P.A.')).toMatchObject({ goals_for: 64, goals_against: 52, goal_difference: 12, players: 18, yellow: 2, two_min: 8 })
  })

  it('decodes the completed forecast and retains its pre-match archive', () => {
    const forecast = decodePublicForecast(read('forecast_permanencia-2026.json'))
    expect(forecast.teams).toHaveLength(0)
    expect(forecast.archives).toHaveLength(1)
    expect(forecast.archives[0].forecast.teams).toHaveLength(16)
    expect(forecast.archives[0].result).toEqual({ home_goals: 31, away_goals: 30 })
    const legacy = decodePublicTournament(read('tournament.json'))
    expect(legacy.forecast?.points_rule?.win).toBe(3)
  })

  it('keeps Lanús–SAPA official score separate from observed video goals', () => {
    const catalog = decodePublicReportCatalog(read('reports.json'))
    const entry = catalog.reports.find((report) => report.key === '2026-11-23-lanus-c-s-a-p-a')
    expect(entry?.summary).toMatchObject({ home_goals: 30, away_goals: 30, official_home_goals: 31, official_away_goals: 30 })

    const report = decodePublicReport(read('report_2026-11-23-lanus-c-s-a-p-a.json'))
    expect(report.reconciliation).toContainEqual({ side: 'home', official: 31, analytical: 30, discrepancy: -1 })
    expect(report.team_summary?.home?.goals).toBe(30)
    expect(report.team_summary?.away?.goals).toBe(30)
    expect(report.players).toHaveLength(32)
  })
})

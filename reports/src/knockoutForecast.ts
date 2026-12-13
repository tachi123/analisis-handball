import type { CompetitionCoverage } from './publicCompetitions'

export type KnockoutForecast = {
  schema_version: 'knockout-forecast-v1'
  public_key: string
  competition: string
  tournament: string
  season: number
  updated_at: string
  coverage: CompetitionCoverage
  sapa_champion_probability: number
  teams: Array<{ club: string; champion_probability: number }>
  fixtures: Array<{
    round: number; date: string | null; home: string; away: string
    home_win_probability: number; draw_probability: number; away_win_probability: number
    home_advance_probability: number; away_advance_probability: number
  }>
  disclosure: string
}

const forbidden = /^(?:private|raw|note|database|credential|api|token|url|id|event|analysis|operational)$/i
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown, label: string) => { if (typeof value !== 'string') throw new Error(`Pronóstico Super 8 inválido: ${label}.`); return value }
const number = (value: unknown, label: string) => { if (typeof value !== 'number' || Number.isNaN(value)) throw new Error(`Pronóstico Super 8 inválido: ${label}.`); return value }
const nullableText = (value: unknown, label: string) => value === null ? null : text(value, label)
const fields = (value: Record<string, unknown>, allowed: string[], label: string) => Object.keys(value).forEach((key) => { if (!allowed.includes(key) || forbidden.test(key)) throw new Error(`Pronóstico Super 8 inválido: ${label}.`) })

function coverage(value: unknown): CompetitionCoverage {
  if (!record(value)) throw new Error('Pronóstico Super 8 sin cobertura válida.')
  fields(value, ['matches_total', 'matches_counted', 'planillas_confirmed', 'reported_only', 'suspended', 'pending', 'rounds_played', 'rounds_total', 'status', 'label'], 'cobertura')
  return {
    matches_total: number(value.matches_total, 'total'), matches_counted: number(value.matches_counted, 'con resultado'), planillas_confirmed: number(value.planillas_confirmed, 'planillas'), reported_only: number(value.reported_only, 'informados'), suspended: number(value.suspended, 'suspendidos'), pending: number(value.pending, 'pendientes'), rounds_played: number(value.rounds_played, 'rondas jugadas'), rounds_total: number(value.rounds_total, 'rondas'), status: value.status === 'complete' ? 'complete' : 'partial', label: text(value.label, 'etiqueta'),
  }
}

export function decodeKnockoutForecast(value: unknown): KnockoutForecast {
  if (!record(value)) throw new Error('El pronóstico Super 8 no es un objeto.')
  fields(value, ['schema_version', 'public_key', 'competition', 'tournament', 'season', 'updated_at', 'coverage', 'sapa_champion_probability', 'teams', 'fixtures', 'disclosure'], 'documento')
  if (value.schema_version !== 'knockout-forecast-v1' || !Array.isArray(value.teams) || !Array.isArray(value.fixtures)) throw new Error('Formato Super 8 no compatible.')
  return {
    schema_version: 'knockout-forecast-v1', public_key: text(value.public_key, 'clave'), competition: text(value.competition, 'competencia'), tournament: text(value.tournament, 'torneo'), season: number(value.season, 'temporada'), updated_at: text(value.updated_at, 'fecha'), coverage: coverage(value.coverage), sapa_champion_probability: number(value.sapa_champion_probability, 'SAPA campeón'), disclosure: text(value.disclosure, 'aclaración'),
    teams: value.teams.map((item) => { if (!record(item)) throw new Error('Equipo inválido.'); fields(item, ['club', 'champion_probability'], 'equipo'); return { club: text(item.club, 'club'), champion_probability: number(item.champion_probability, 'probabilidad') } }),
    fixtures: value.fixtures.map((item) => { if (!record(item)) throw new Error('Cruce inválido.'); fields(item, ['key', 'round', 'date', 'home', 'away', 'home_win_probability', 'draw_probability', 'away_win_probability', 'home_advance_probability', 'away_advance_probability'], 'cruce'); return { round: number(item.round, 'ronda'), date: nullableText(item.date, 'fecha'), home: text(item.home, 'local'), away: text(item.away, 'visitante'), home_win_probability: number(item.home_win_probability, 'gana local'), draw_probability: number(item.draw_probability, 'empate'), away_win_probability: number(item.away_win_probability, 'gana visitante'), home_advance_probability: number(item.home_advance_probability, 'avanza local'), away_advance_probability: number(item.away_advance_probability, 'avanza visitante') } }),
  }
}

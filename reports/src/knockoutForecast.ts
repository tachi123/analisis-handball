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
  opening_champion_probability: number
  journey: Array<{
    round: number
    stage: string
    date: string | null
    opponent: string
    sapa_location: 'home' | 'away'
    home: string
    away: string
    home_goals: number | null
    away_goals: number | null
    sapa_advance_probability_before: number
    regulation_draw_probability_before: number
    sapa_champion_probability_before: number
    forecast_status: 'reconstructed' | 'upcoming'
  }>
  semifinalists: Array<{
    club: string
    matches_played: number
    goals_for: number
    goals_against: number
    goal_difference: number
    players: number
    yellow: number
    two_min: number
    red: number
    blue: number
  }>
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
  fields(value, ['schema_version', 'public_key', 'competition', 'tournament', 'season', 'updated_at', 'coverage', 'sapa_champion_probability', 'opening_champion_probability', 'journey', 'semifinalists', 'teams', 'fixtures', 'disclosure'], 'documento')
  if (value.schema_version !== 'knockout-forecast-v1' || !Array.isArray(value.teams) || !Array.isArray(value.fixtures) || !Array.isArray(value.journey) || !Array.isArray(value.semifinalists)) throw new Error('Formato Super 8 no compatible.')
  return {
    schema_version: 'knockout-forecast-v1', public_key: text(value.public_key, 'clave'), competition: text(value.competition, 'competencia'), tournament: text(value.tournament, 'torneo'), season: number(value.season, 'temporada'), updated_at: text(value.updated_at, 'fecha'), coverage: coverage(value.coverage), sapa_champion_probability: number(value.sapa_champion_probability, 'SAPA campeón'), opening_champion_probability: number(value.opening_champion_probability, 'SAPA campeón inicial'), disclosure: text(value.disclosure, 'aclaración'),
    journey: value.journey.map((item) => { if (!record(item)) throw new Error('Tramo del camino de SAPA inválido.'); fields(item, ['round', 'stage', 'date', 'opponent', 'sapa_location', 'home', 'away', 'home_goals', 'away_goals', 'sapa_advance_probability_before', 'regulation_draw_probability_before', 'sapa_champion_probability_before', 'forecast_status'], 'camino'); if (item.sapa_location !== 'home' && item.sapa_location !== 'away') throw new Error('Localía SAPA inválida.'); if (item.forecast_status !== 'reconstructed' && item.forecast_status !== 'upcoming') throw new Error('Estado del pronóstico SAPA inválido.'); return { round: number(item.round, 'ronda camino'), stage: text(item.stage, 'instancia'), date: nullableText(item.date, 'fecha camino'), opponent: text(item.opponent, 'rival camino'), sapa_location: item.sapa_location, home: text(item.home, 'local camino'), away: text(item.away, 'visitante camino'), home_goals: item.home_goals === null ? null : number(item.home_goals, 'goles local'), away_goals: item.away_goals === null ? null : number(item.away_goals, 'goles visitante'), sapa_advance_probability_before: number(item.sapa_advance_probability_before, 'avance SAPA'), regulation_draw_probability_before: number(item.regulation_draw_probability_before, 'empate reglamentario'), sapa_champion_probability_before: number(item.sapa_champion_probability_before, 'campeón antes del partido'), forecast_status: item.forecast_status } }),
    semifinalists: value.semifinalists.map((item) => { if (!record(item)) throw new Error('Estadística de semifinalista inválida.'); fields(item, ['club', 'matches_played', 'goals_for', 'goals_against', 'goal_difference', 'players', 'yellow', 'two_min', 'red', 'blue'], 'semifinalista'); return { club: text(item.club, 'club semifinalista'), matches_played: number(item.matches_played, 'partidos del semifinalista'), goals_for: number(item.goals_for, 'goles a favor'), goals_against: number(item.goals_against, 'goles recibidos'), goal_difference: number(item.goal_difference, 'diferencia de gol'), players: number(item.players, 'jugadores'), yellow: number(item.yellow, 'amarillas'), two_min: number(item.two_min, 'exclusiones'), red: number(item.red, 'rojas'), blue: number(item.blue, 'azules') } }),
    teams: value.teams.map((item) => { if (!record(item)) throw new Error('Equipo inválido.'); fields(item, ['club', 'champion_probability'], 'equipo'); return { club: text(item.club, 'club'), champion_probability: number(item.champion_probability, 'probabilidad') } }),
    fixtures: value.fixtures.map((item) => { if (!record(item)) throw new Error('Cruce inválido.'); fields(item, ['key', 'round', 'date', 'home', 'away', 'home_win_probability', 'draw_probability', 'away_win_probability', 'home_advance_probability', 'away_advance_probability'], 'cruce'); return { round: number(item.round, 'ronda'), date: nullableText(item.date, 'fecha'), home: text(item.home, 'local'), away: text(item.away, 'visitante'), home_win_probability: number(item.home_win_probability, 'gana local'), draw_probability: number(item.draw_probability, 'empate'), away_win_probability: number(item.away_win_probability, 'gana visitante'), home_advance_probability: number(item.home_advance_probability, 'avanza local'), away_advance_probability: number(item.away_advance_probability, 'avanza visitante') } }),
  }
}

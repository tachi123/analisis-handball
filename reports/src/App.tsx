import { Fragment, useEffect, useRef, useState, useMemo, startTransition } from 'react'
import { decodePublicReportCatalog, reportFileName, reportLabel, type PublicReportCatalog, type PublicReportCatalogEntry } from './catalog'
import { decodePublicReport, type PhaseStats, type PlayerPublic, type PossessionSummary, type PublicReport } from './projection'
import { Timeline } from './Timeline'
import { decodePublicTournament, type PublicTournament } from './tournamentProjection'
import { decodePublicCompetition, decodePublicForecast, decodePublicTournamentCatalog, type PublicCompetition, type PublicForecast, type PublicTournamentCatalog } from './publicCompetitions'
import { Competitions } from './Competitions'
import { CompetitionDetail } from './CompetitionDetail'
import { Forecast } from './Forecast'
import { SeasonProfile } from './SeasonProfile'
import { decodeKnockoutForecast, type KnockoutForecast } from './knockoutForecast'
import { Super8Forecast } from './Super8Forecast'
import { normalizedClub } from './competitionFormat'
import { appRouteSearch, readAppRoute, type AppRoute } from './appRoute'

const n = (value: unknown) => typeof value === 'number' ? value : 0
const pct = (numerator: number, denominator: number) => denominator ? `${Math.round((numerator / denominator) * 100)}%` : '—'
const VIDEO_PREROLL_SECONDS = 3
const playerLabel = (player: PlayerPublic) => `${player.name}${player.jersey_number ? ` · #${player.jersey_number}` : ''}`
function Comparison({ label, home, away, suffix = '' }: { label: string; home: number; away: number; suffix?: string }) {
  const max = Math.max(home, away, 1)
  return <article className="pyramid-row"><strong className="pyramid-value home-value">{home}{suffix}</strong><i className="pyramid-bar home-bar" style={{ width: `${home / max * 100}%` }} /><span>{label}</span><i className="pyramid-bar away-bar" style={{ width: `${away / max * 100}%` }} /><strong className="pyramid-value away-value">{away}{suffix}</strong></article>
}

function officialScore(report: PublicReport) {
  const goals = new Map<'home' | 'away', number>()
  for (const item of report.reconciliation) {
    if ((item.side === 'home' || item.side === 'away') && typeof item.official === 'number') goals.set(item.side, item.official)
  }
  return goals.has('home') && goals.has('away') ? { home: goals.get('home')!, away: goals.get('away')! } : null
}

const normalizedTeam = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f.\s]/g, '').toLowerCase()
const isSapa = (name: string) => normalizedTeam(name) === 'sapa'

function sapaSide(entry: PublicReportCatalogEntry) {
  return isSapa(entry.home_team) ? 'home' : isSapa(entry.away_team) ? 'away' : null
}

function SapaLanding({ catalog, tournament, tournamentCatalog, super8Forecast, onOpen, onCompetitions, onForecast }: { catalog: PublicReportCatalog; tournament: PublicTournament | null; tournamentCatalog: PublicTournamentCatalog | null; super8Forecast: KnockoutForecast | null; onOpen: (key: string) => void; onCompetitions: () => void; onForecast: (key: string) => void }) {
  const sapaReports = catalog.reports.filter((entry) => sapaSide(entry))
  const entries = sapaReports.length ? sapaReports : catalog.reports
  const complete = entries.filter((entry) => entry.summary.coverage_status === 'complete')
  const total = complete.reduce((acc, entry) => {
    const side = sapaSide(entry) ?? 'home'
    acc.goals += side === 'home' ? entry.summary.home_goals : entry.summary.away_goals
    acc.conceded += side === 'home' ? entry.summary.away_goals : entry.summary.home_goals
    acc.shots += side === 'home' ? entry.summary.home_shots : entry.summary.away_shots
    acc.turnovers += side === 'home' ? entry.summary.home_turnovers : entry.summary.away_turnovers
    return acc
  }, { goals: 0, conceded: 0, shots: 0, turnovers: 0 })
  const perMatch = (value: number) => complete.length ? (value / complete.length).toFixed(1).replace('.', ',') : '—'
  const result = (entry: PublicReportCatalogEntry) => {
    const side = sapaSide(entry) ?? 'home'
    const useOfficial = typeof entry.summary.official_home_goals === 'number' && typeof entry.summary.official_away_goals === 'number'
    const homeGoals = useOfficial ? entry.summary.official_home_goals! : entry.summary.home_goals
    const awayGoals = useOfficial ? entry.summary.official_away_goals! : entry.summary.away_goals
    const ours = side === 'home' ? homeGoals : awayGoals
    const theirs = side === 'home' ? awayGoals : homeGoals
    return `${ours}–${theirs}`
  }
  const scoreSource = (entry: PublicReportCatalogEntry) => typeof entry.summary.official_home_goals === 'number' && typeof entry.summary.official_away_goals === 'number' ? 'resultado oficial' : 'resultado observado'
  const rival = (entry: PublicReportCatalogEntry) => sapaSide(entry) === 'home' ? entry.away_team : entry.home_team
  const standing = tournament?.standings.find((row) => isSapa(row.club))
  const titleChance = super8Forecast?.sapa_champion_probability ?? tournament?.forecast?.teams.find((row) => isSapa(row.club))?.champion_probability
  const titleChanceLabel = super8Forecast ? 'probabilidad estimada de ganar el Super 8' : 'probabilidad estimada de campeón'
  const playerSummary = catalog.player_summary.filter((player) => isSapa(player.team))
  const playerCoverageLabel = (reportsInSquad: number) => `Plantel en ${reportsInSquad}/${complete.length} análisis`
  const totalWithAverage = (value: number, reportsInSquad: number) => `${value} (${reportsInSquad ? (value / reportsInSquad).toFixed(1).replace('.', ',') : '—'})`
  const blockLabels = ['1T 0–10', '1T 10–20', '1T 20–30', '2T 0–10', '2T 10–20', '2T 20–30']
  const activeForecast = tournamentCatalog?.tournaments.find((entry) => entry.key === 'super-8-permanencia-2026' && entry.forecast_file)
    ?? tournamentCatalog?.tournaments.find((entry) => entry.forecast_file)
  return <main className="report-shell home-shell" aria-labelledby="sapa-home-title">
    <header className="hero home-hero"><p className="eyebrow">SAPA · Centro de partidos</p><h1 id="sapa-home-title">Partidos <span>analizados</span></h1><p>El resultado usa la planilla oficial cuando está confirmada; las métricas salen de acciones observadas. No reemplazan la tabla oficial del torneo.</p><div className="hero-actions"><button className="home-link tournament-link" onClick={onCompetitions}>Torneos 2026 →</button>{activeForecast && <button className="home-link tournament-link" onClick={() => onForecast(activeForecast.key)}>{activeForecast.key === 'super-8-permanencia-2026' ? 'Pronóstico de la final →' : 'Pronóstico de cierre →'}</button>}</div></header>
    {standing && <section className="sapa-tournament-bridge" aria-label="SAPA en el torneo"><div><p className="eyebrow">SAPA en Permanencia</p><strong>#{standing.pos}</strong><span>fase regular · {standing.points} puntos</span></div>{titleChance !== undefined && <div><strong>{Math.round(titleChance * 100)}%</strong><span>{titleChanceLabel}</span></div>}<button onClick={onCompetitions}>Ver torneos →</button></section>}
    {tournamentCatalog && <section className="home-competitions" aria-label="Torneos 2026">
      <div className="section-heading"><div><p className="eyebrow">Temporada 2026</p><h2>Torneos</h2></div><button className="home-link" onClick={onCompetitions}>Ver todos →</button></div>
      <div className="home-competition-row">{tournamentCatalog.tournaments.map((entry) => <article className="home-competition-card" key={entry.key}>
        <span className={`status-pill ${entry.status}`}>{entry.status === 'in_progress' ? 'En curso' : 'Finalizado'}</span>
        <strong>{entry.label}</strong>
        {entry.key === 'super-8-permanencia-2026' && entry.next_match ? <span>SAPA finalista · vs {entry.next_match.opponent}</span> : entry.summary.sapa ? <span>SAPA #{entry.summary.sapa.position} · {entry.summary.sapa.points} pts</span> : <span>Sin SAPA en este torneo</span>}
        {entry.forecast_file && <button onClick={() => onForecast(entry.key)}>{entry.key === 'super-8-permanencia-2026' ? 'Pronóstico final →' : 'Pronóstico →'}</button>}
      </article>)}</div>
    </section>}
    <section className="home-summary" aria-label="Resumen de partidos completos analizados">
      <article><strong>{complete.length}</strong><span>partidos completos</span></article>
      <article><strong>{perMatch(total.goals)}</strong><span>goles SAPA por partido</span></article>
      <article><strong>{perMatch(total.conceded)}</strong><span>goles recibidos por partido</span></article>
      <article><strong>{complete.length && total.shots ? pct(total.goals, total.shots) : '—'}</strong><span>eficacia de tiro</span></article>
      <article><strong>{perMatch(total.turnovers)}</strong><span>pérdidas por partido</span></article>
    </section>
    {playerSummary.length > 0 && <section className="dashboard-section player-insights" aria-labelledby="player-insights-title">
      <div className="section-heading"><div><p className="eyebrow">Plantel</p><h2 id="player-insights-title">Rendimiento de jugadores</h2></div><small>{complete.length} partidos completos analizados · las tasas incluyen su volumen.</small></div>
      <p className="player-insights-note">Cada fila indica en cuántos análisis la persona figura en el plantel. No representa minutos jugados; las acciones son observadas. En los conteos: total (promedio por análisis de plantel).</p>
      <details className="player-insight-table" open><summary><span><strong>Rendimiento</strong><small>Lanzamiento, recuperaciones y pérdidas observadas</small></span><b>{playerSummary.length} jugadores</b></summary><div className="table-wrap"><table className="player-table"><thead><tr><th>Jugador</th><th>Cobertura</th><th>Goles (prom.)</th><th>Tiros (prom.)</th><th>Eficacia</th><th>Recuperaciones (prom.)</th><th>Pérdidas (prom.)</th></tr></thead><tbody>{[...playerSummary].sort((a, b) => b.goals - a.goals || b.shots - a.shots).map((player) => <tr key={player.slug}><td>#{player.jersey_number ?? '—'} · <strong>{player.name}</strong></td><td><small>{playerCoverageLabel(player.reports_in_squad)}</small></td><td>{totalWithAverage(player.goals, player.reports_in_squad)}</td><td>{totalWithAverage(player.shots, player.reports_in_squad)}</td><td><strong>{pct(player.goals, player.shots)}</strong> <small>{player.goals}/{player.shots || '—'}</small></td><td><strong>{totalWithAverage(player.recoveries, player.reports_in_squad)}</strong></td><td>{totalWithAverage(player.turnovers, player.reports_in_squad)}</td></tr>)}</tbody></table></div></details>
      <details className="player-insight-table"><summary><span><strong>Pérdidas por tramo</strong><small>Pérdidas observadas con reloj verificado</small></span><b>{playerSummary.reduce((total, player) => total + player.turnovers, 0)} pérdidas</b></summary><div className="table-wrap"><table className="player-table player-block-table"><thead><tr><th>Jugador</th><th>Cobertura</th>{blockLabels.map((label) => <th key={label}>{label}</th>)}<th>Total (prom.)</th></tr></thead><tbody>{[...playerSummary].sort((a, b) => b.turnovers - a.turnovers || a.name.localeCompare(b.name)).map((player) => <tr key={player.slug}><td>#{player.jersey_number ?? '—'} · <strong>{player.name}</strong></td><td><small>{playerCoverageLabel(player.reports_in_squad)}</small></td>{player.turnovers_by_block.map((count, index) => <td key={index}>{totalWithAverage(count, player.reports_in_squad)}</td>)}<td><strong>{totalWithAverage(player.turnovers, player.reports_in_squad)}</strong></td></tr>)}</tbody></table></div></details>
    </section>}
    <section className="dashboard-section match-list-section"><div className="section-heading"><div><p className="eyebrow">Archivo de análisis</p><h2>Partidos de SAPA</h2></div><small>La disponibilidad indica evidencia publicada, no la clasificación oficial.</small></div>
      <div className="match-list">{entries.map((entry) => <article className="match-card" key={entry.key}>
        <div><p>{entry.date ?? 'Fecha sin confirmar'}</p><h3>SAPA <span>vs</span> {rival(entry)}</h3><strong className="match-score">{result(entry)}</strong><small>{scoreSource(entry)} · {entry.summary.coverage_status === 'complete' ? 'partido completo' : 'cobertura parcial'}</small></div>
        <div className="match-evidence"><span>{entry.summary.video_available ? 'Video disponible' : 'Sin video publicado'}</span>{entry.summary.official_sheet_confirmed && <span>Planilla FEMEBAL confirmada</span>}<button onClick={() => onOpen(entry.key)}>Ver análisis</button></div>
      </article>)}</div>
    </section>
  </main>
}

function TeamDashboard({ report }: { report: PublicReport }) {
  const summary = report.team_summary
  if (!summary?.home || !summary.away) return null
  const { home, away } = summary
  const official = officialScore(report)
  return <section className="dashboard-section">
  <div className="section-heading">
    <div>
      <p className="eyebrow">Panorama</p>
      <h2>Comparativa de equipos</h2>
      <small>{home.name} ← comparación → {away.name}</small>
    </div>
  </div>
  <div className="pyramid-chart">
    {official && <Comparison label="Resultado oficial" home={official.home} away={official.away} />}
    <Comparison label={official ? "Goles observados en video" : "Goles"} home={home.goals} away={away.goals} />
    <Comparison label="Tiros" home={home.shots} away={away.shots} />
    <Comparison label="Eficacia" home={home.shots ? Math.round(home.goals / home.shots * 100) : 0} away={away.shots ? Math.round(away.goals / away.shots * 100) : 0} suffix="%" />
    <Comparison label="Al arco" home={home.shots_on_target} away={away.shots_on_target} />
    <Comparison label="Atajadas rivales" home={home.saves_against} away={away.saves_against} />
    <Comparison label="Afuera / palo" home={home.outside_or_woodwork} away={away.outside_or_woodwork} />
    <Comparison label="Pérdidas" home={home.turnovers} away={away.turnovers} />
    <Comparison label="Recuperaciones" home={home.recoveries} away={away.recoveries} />
    <Comparison label="Sanciones" home={home.sanctions} away={away.sanctions} />
  </div>
</section>
}

const blockKey = (period: number, startSeconds: number) => `${period}-${startSeconds}`
const blockLabel = (period: number, startSeconds: number, endSeconds: number) => `P${period} · ${Math.floor(startSeconds / 60)}–${Math.floor(endSeconds / 60)}’`
const emptyPhaseStats = (): PhaseStats => ({ shots: 0, goals: 0, turnovers: 0, recoveries: 0, sanctions: 0, shots_on_target: 0, saves_against: 0, outside_or_woodwork: 0, blocked: 0 })
const addPhaseStats = (total: PhaseStats, next: PhaseStats): PhaseStats => Object.fromEntries(Object.keys(total).map((key) => [key, total[key as keyof PhaseStats] + next[key as keyof PhaseStats]])) as PhaseStats
const terminalDescription = (kind: string, outcome: string) => {
  if (kind === 'turnover') return ({ bad_pass: 'una pérdida de pase', bad_reception: 'una recepción perdida', passive: 'un pasivo', steal: 'una pérdida por robo' } as Record<string, string>)[outcome] ?? 'una pérdida'
  return ({ goal: 'un gol propio', save: 'un tiro atajado por el rival', miss: 'un tiro afuera', woodwork: 'un tiro al palo', blocked: 'un tiro bloqueado' } as Record<string, string>)[outcome] ?? 'una finalización propia'
}
const possessionLabel = (summary: PossessionSummary) => {
  const coverage = `n=${summary.valid_possessions}/${summary.closed_possessions}`
  if (!summary.valid_possessions) return `sin posesiones válidas${summary.excluded_timeout ? ` · ${summary.excluded_timeout} con timeout` : ''}`
  if (summary.valid_possessions < 5) return `cobertura parcial · ${coverage}${summary.excluded_timeout ? ` · ${summary.excluded_timeout} con timeout` : ''}`
  return `${summary.average_seconds}s de posesión media · ${coverage}`
}

function PhaseDashboard({ report, selectedBlock, onSelectBlock, playerSlug }: { report: PublicReport; selectedBlock: string | null; onSelectBlock: (key: string | null) => void; playerSlug: string }) {
  const analysis = report.phase_analysis
  if (!analysis) return null
  const selected = analysis.blocks.find((block) => blockKey(block.period, block.start_seconds) === selectedBlock) ?? null
  const playerEvents = selected && playerSlug !== 'all' ? report.incidents.filter((incident) => incident.player_slug === playerSlug && incident.period === selected.period && incident.regulation_seconds !== null && !incident.clock_unverified && (incident.regulation_seconds % 1800) >= selected.start_seconds && (incident.regulation_seconds % 1800) < selected.end_seconds) : []
  const homeName = report.match.home_team ?? 'Local'
  const awayName = report.match.away_team ?? 'Visitante'
  const [momentTeam, setMomentTeam] = useState<'all' | 'home' | 'away'>('all')
  const [momentType, setMomentType] = useState<'all' | 'runs' | 'quick'>('all')
  const [momentPeriod, setMomentPeriod] = useState<'all' | 1 | 2>('all')
  const [minimumRun, setMinimumRun] = useState(2)
  const [quickSpeed, setQuickSpeed] = useState<'all' | 'fast' | 'standard'>('all')
  const clock = (period: number, seconds: number) => seconds > 1800 ? `P${period} · 30:00+ · reloj a revisar` : `P${period} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const visiblePeriods = momentPeriod === 'all' ? [1, 2] : [momentPeriod]
  const visibleRuns = analysis.scoring_runs.filter((run) => (momentTeam === 'all' || run.team_side === momentTeam) && run.goals >= minimumRun)
  const visibleQuick = analysis.quick_concessions.filter((item) => (momentTeam === 'all' || item.conceding_side === momentTeam) && (quickSpeed === 'all' || (quickSpeed === 'fast' ? item.seconds_after_terminal <= 5 : item.seconds_after_terminal > 5)))
  let homeRunning = emptyPhaseStats()
  let awayRunning = emptyPhaseStats()
  const blockRows = analysis.blocks.map((block) => {
    homeRunning = addPhaseStats(homeRunning, block.home)
    awayRunning = addPhaseStats(awayRunning, block.away)
    return { block, homeTotal: homeRunning, awayTotal: awayRunning }
  })
  return <>
    <section className="dashboard-section" aria-labelledby="phase-analysis-title">
      <div className="section-heading"><div><p className="eyebrow">Fase 1</p><h2 id="phase-analysis-title">Historia en seis mini-partidos</h2></div><small>La línea cuenta el partido; la tabla explica cada tramo.</small></div>
      <div className="phase-flow" aria-label="Evolución por bloques de diez minutos">{blockRows.map(({ block, homeTotal, awayTotal }) => { const winner = block.winner === 'draw' ? 'draw' : block.winner; return <article className={`phase-flow-card ${winner}`} key={`flow-${blockKey(block.period, block.start_seconds)}`}><small>{blockLabel(block.period, block.start_seconds, block.end_seconds)}</small><strong>{block.home.goals}–{block.away.goals}</strong><span>{winner === 'draw' ? 'Empate' : `${winner === 'home' ? homeName : awayName} +${Math.abs(block.home.goals - block.away.goals)}`}</span><b>{homeTotal.goals}–{awayTotal.goals}</b></article> })}</div>
      <div className="table-wrap"><table className="player-table phase-table"><thead><tr><th>Tramo</th><th>Qué pasó en estos 10 minutos</th><th>Cómo quedó el partido</th></tr></thead><tbody>{blockRows.map(({ block, homeTotal, awayTotal }) => {
        const key = blockKey(block.period, block.start_seconds); const winner = block.winner === 'draw' ? 'Empate' : block.winner === 'home' ? homeName : awayName
        return <tr key={key} className={selectedBlock === key ? 'selected' : ''} onClick={() => onSelectBlock(selectedBlock === key ? null : key)}><td><strong>{blockLabel(block.period, block.start_seconds, block.end_seconds)}</strong>{block.clock_overrun_seconds > 0 && <small>Incluye +{Math.ceil(block.clock_overrun_seconds / 60)} min de reloj</small>}</td><td><strong>{winner === 'Empate' ? `Empate ${block.home.goals}–${block.away.goals}` : `${winner} ganó ${block.home.goals}–${block.away.goals}`}</strong><small>{homeName}: {block.home.shots} tiros · {pct(block.home.goals, block.home.shots)} · {block.home.turnovers} pérdidas · {possessionLabel(block.possessions.home)}</small><small>{awayName}: {block.away.shots} tiros · {pct(block.away.goals, block.away.shots)} · {block.away.turnovers} pérdidas · {possessionLabel(block.possessions.away)}</small></td><td><strong>{homeTotal.goals}–{awayTotal.goals}</strong><small>{homeName}: {homeTotal.shots} tiros · {pct(homeTotal.goals, homeTotal.shots)} · {homeTotal.turnovers} pérdidas</small><small>{awayName}: {awayTotal.shots} tiros · {pct(awayTotal.goals, awayTotal.shots)} · {awayTotal.turnovers} pérdidas</small></td></tr>
      })}</tbody></table></div>
      {selected && <div className="selected-panel"><strong>{blockLabel(selected.period, selected.start_seconds, selected.end_seconds)} · ritmo ofensivo observado</strong><span>{homeName}: {possessionLabel(selected.possessions.home)} · {awayName}: {possessionLabel(selected.possessions.away)}</span><span>{homeName}: {selected.home.recoveries} recuperaciones · {awayName}: {selected.away.recoveries} recuperaciones</span>{playerSlug !== 'all' && <span>Jugador seleccionado: {playerEvents.filter((event) => event.outcome === 'Gol').length} goles, {playerEvents.filter((event) => event.event_kind === 'shot').length} tiros y {playerEvents.filter((event) => event.event_kind === 'turnover').length} pérdidas en este tramo.</span>}</div>}
    </section>
    <section className="dashboard-section"><div className="section-heading"><div><p className="eyebrow">Arqueros</p><h2>Qué enfrentó cada defensa</h2></div><small>El gol y la atajada se calculan sobre los tiros al arco.</small></div><div className="keeper-funnels">{(['home', 'away'] as const).map((side) => { const team = side === 'home' ? homeName : awayName; const context = analysis.goalkeeper_context[side]; const total = context.total; const outside = Math.max(0, total.opponent_attempts - total.opponent_on_target); return <article className={`keeper-funnel ${side}`} key={`funnel-${side}`}><h3>{team}</h3><div className="funnel-total"><strong>{total.opponent_attempts}</strong><span>intentos rivales</span></div><div className="funnel-step"><b>{total.opponent_on_target}</b><span>llegaron al arco</span></div><div className="funnel-results"><span><b>{total.saves}</b> atajadas<br /><small>{total.saves}/{total.opponent_on_target} · {pct(total.saves, total.opponent_on_target)}</small></span><span><b>{total.goals_conceded}</b> goles<br /><small>{total.goals_conceded}/{total.opponent_on_target} · {pct(total.goals_conceded, total.opponent_on_target)}</small></span></div><div className="funnel-step muted"><b>{outside}</b><span>afuera / palo / bloqueado</span></div><p className="funnel-seven"><strong>7 m</strong> · {total.seven_meters.attempts} intentos · {total.seven_meters.goals} goles · {total.seven_meters.saves} atajadas</p><div className="keeper-periods">{([['1T', context.first_half], ['2T', context.second_half]] as const).map(([label, row]) => <p key={`${side}-${label}`}><b>{label}</b><span>{row.opponent_attempts} intentos → {row.opponent_on_target} al arco → {row.saves} atajadas / {row.goals_conceded} goles</span></p>)}</div></article>})}</div></section>
    <section className="dashboard-section"><div className="section-heading"><div><p className="eyebrow">Momentos</p><h2>Rachas y concesiones rápidas</h2></div><small>Filtrá desde la perspectiva del equipo que querés analizar.</small></div>
      <div className="moment-filters" aria-label="Filtros de momentos">
        <div><span>Equipo</span>{([['all', 'Todos'], ['home', homeName], ['away', awayName]] as const).map(([value, label]) => <button key={value} className={momentTeam === value ? 'active' : ''} onClick={() => setMomentTeam(value)}>{label}</button>)}</div>
        <div><span>Ver</span>{([['all', 'Todo'], ['runs', 'Rachas'], ['quick', 'Concesiones']] as const).map(([value, label]) => <button key={value} className={momentType === value ? 'active' : ''} onClick={() => setMomentType(value)}>{label}</button>)}</div>
        <div><span>Tiempo</span>{([['all', 'Partido'], [1, '1T'], [2, '2T']] as const).map(([value, label]) => <button key={String(value)} className={momentPeriod === value ? 'active' : ''} onClick={() => setMomentPeriod(value)}>{label}</button>)}</div>
        {(momentType === 'all' || momentType === 'runs') && <div><span>Rachas</span>{([2, 3, 4] as const).map((value) => <button key={value} className={minimumRun === value ? 'active' : ''} onClick={() => setMinimumRun(value)}>{value}+ goles</button>)}</div>}
        {(momentType === 'all' || momentType === 'quick') && <div><span>Velocidad</span>{([['all', 'Todas'], ['fast', '≤5s'], ['standard', '6–10s']] as const).map(([value, label]) => <button key={value} className={quickSpeed === value ? 'active' : ''} onClick={() => setQuickSpeed(value)}>{label}</button>)}</div>}
      </div>
      <div className="moment-halves">{visiblePeriods.map((period) => { const runs = visibleRuns.filter((run) => run.start.period === period); const quick = visibleQuick.filter((item) => item.at.period === period); return <section className="moment-half" key={period}><h3>{period}T</h3><div className="phase-insights">{(momentType === 'all' || momentType === 'runs') && <article><h4>Rachas de gol</h4>{runs.length ? <ul>{runs.map((run) => <li key={`${run.start.period}-${run.start.seconds}-${run.end.seconds}`}><span className={`team-dot ${run.team_side}`} /> <strong>{clock(run.start.period, run.start.seconds)}–{clock(run.end.period, run.end.seconds)}</strong> · {run.team_side === 'home' ? homeName : awayName} ataca: {run.goals} goles seguidos</li>)}</ul> : <p>Sin rachas con este filtro.</p>}</article>}{(momentType === 'all' || momentType === 'quick') && <article><h4>Concesiones rápidas</h4>{quick.length ? <ul>{quick.map((item) => <li key={`${item.at.period}-${item.at.seconds}-${item.conceding_side}`}><span className={`team-dot ${item.conceding_side}`} /> <strong>{clock(item.at.period, item.at.seconds)}</strong> · {item.conceding_side === 'home' ? homeName : awayName} defiende: después de {terminalDescription(item.terminal_kind, item.terminal_outcome)}, recibió gol {item.seconds_after_terminal}s después.</li>)}</ul> : <p>Sin concesiones con este filtro.</p>}<small>Alerta para revisar el clip; no prueba por sí sola un error de repliegue o concentración.</small></article>}</div></section> })}</div>
    </section>
  </>
}

type IncidentCardProps = {
  incident: PublicReport['incidents'][number]
  videoSeconds: number | null
  onSeek: (seconds: number) => void
  onSelect: (reference: string) => void
  isSelected: boolean
  report: PublicReport
}

function clockDisplay(regulationSeconds: number | null, clockUnverified: boolean, videoSeconds: number | null): React.ReactNode {
  // If clock is verified and regulation seconds exist → show time
  if (!clockUnverified && regulationSeconds !== null) {
    const mins = Math.floor(regulationSeconds / 60)
    const secs = Math.round(regulationSeconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }
  // If clock is unverified and video seconds exist → show video time with subtle unverified indicator
  if (clockUnverified && videoSeconds !== null) {
    const mins = Math.floor(videoSeconds / 60)
    const secs = Math.round(videoSeconds % 60)
    return (
      <span>
        Video {mins}:{secs.toString().padStart(2, '0')} 
        <span className="unverified-clock-badge" title="Reloj no verificado">⚠</span>
      </span>
    )
  }
  // If clock is unverified but no video → show generic unverified label
  if (clockUnverified) {
    return 'Reloj sin verificar'
  }
  // Fallback: generic time display
  return regulationSeconds === null ? 'Tiempo sin verificar' : `${Math.floor(regulationSeconds / 60)}:${String(Math.round(regulationSeconds % 60)).padStart(2, '0')}`
}

function IncidentCard({ incident, videoSeconds, onSeek, onSelect, isSelected, report }: IncidentCardProps) {
  const displayTime = clockDisplay(incident.regulation_seconds, incident.clock_unverified, videoSeconds ?? incident.video_seconds)
  const isVideoAvailable = report.video && incident.video_seconds !== null

  return <article className={`timeline-item ${isSelected ? 'selected' : ''}`} key={incident.reference}>

    <time>{displayTime}</time>

    <div>
      <span className={`team-dot ${incident.team_side}`} />
      <strong>{incident.player_name ?? incident.incident_type}</strong>

      <p>{incident.player_name ? `${incident.incident_type} · ${incident.outcome || 'Sin resultado'}` : incident.outcome || incident.incident_type}</p>

      <small>Período {incident.period ?? 'sin verificar'} · {isVideoAvailable ? (
        <button
          className="jump-link"
          onClick={() => { onSeek(incident.video_seconds ?? 0); onSelect(incident.reference) }}
          aria-label={`Llevar video a ${incident.video_seconds} segundos`}
        >
          Ir al video
        </button>
      ) : ''}</small>
    </div>
  </article>
}

// Reproductor de video YouTube persistente - iframe único con enablejsapi=1
// Race-free: onLoad handler marca listo inmediatamente, luego buscSeconds change
// postea seekTo y playVideo a iframe.contentWindow
type VideoPlayerProps = {
  videoId: string | null
  videoSeconds: number | null
}

function VideoPlayer({ videoId, videoSeconds }: VideoPlayerProps) {
  const playerRef = useRef<HTMLIFrameElement>(null)
  const [isReady, setIsReady] = useState(false)

  // Al cambiar videoSeconds y player listo, hacer seek y play
  useEffect(() => {
    if (!isReady || !playerRef.current || videoSeconds === null) return
    const targetOrigin = 'https://www.youtube-nocookie.com'
    // Seek al segundo especificado y reproducir inmediatamente
    playerRef.current.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: 'seekTo', args: [videoSeconds, true] }),
      targetOrigin
    )
    // Reproducir video después de hacer seek
    playerRef.current.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: 'playVideo' }),
      targetOrigin
    )
  }, [isReady, videoSeconds])

  // Always render the persistent iframe visible;
  // expose a valid external timestamped YouTube link as fallback
  return (
    <div className="persistent-player" title="Video del Partido">
      <iframe
        title="Video del Partido"
        src={`https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&origin=${window.location.origin}&autoplay=0&rel=0`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        ref={playerRef}
        onLoad={() => setIsReady(true)}
      />
      <div className="fallback-video">
        <a
          className="video-link"
          href={videoId
            ? `https://www.youtube.com/watch?v=${videoId}&t=${videoSeconds ?? 0}`
            : `https://www.youtube.com/watch?v=${videoId}`}
          target="_blank"
          rel="noreferrer"
        >
          ▶ Ver video en YouTube (fallback)
        </a>
      </div>
    </div>
  )
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => readAppRoute(window.location.search))
  const [report, setReport] = useState<PublicReport | null>(null)
  const [message, setMessage] = useState('Cargando informe público…')
  const [catalog, setCatalog] = useState<PublicReportCatalog | null>(null)
  const [catalogLoaded, setCatalogLoaded] = useState(false)
  const [selectedReportKey, setSelectedReportKey] = useState<string | null>(() => readAppRoute(window.location.search).reportKey ?? null)
  const view = route.view
  const [tournament, setTournament] = useState<PublicTournament | null>(null)
  const [tournamentCatalog, setTournamentCatalog] = useState<PublicTournamentCatalog | null>(null)
  const [competitions, setCompetitions] = useState<Record<string, PublicCompetition>>({})
  const activeCompetitionKey = route.competitionKey ?? null
  const [forecast, setForecast] = useState<PublicForecast | null>(null)
  const [super8Forecast, setSuper8Forecast] = useState<KnockoutForecast | null>(null)
  const [super8ForecastStatus, setSuper8ForecastStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [super8ForecastRetry, setSuper8ForecastRetry] = useState(0)
  const seasonClub = route.club ?? 'Lanús C'
  const [seasonCompetitions, setSeasonCompetitions] = useState<PublicCompetition[]>([])
  const [publicMessage, setPublicMessage] = useState('')
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null)
  const [playerSlug, setPlayerSlug] = useState('all')
const [kind, setKind] = useState('all')
const [team, setTeam] = useState<'all' | 'home' | 'away'>('all')
const [videoSeconds, setVideoSeconds] = useState<number | null>(null)
  const [selectedIncidentRef, setSelectedIncidentRef] = useState<{ reference: string | null; videoSeconds: number } | null>(null)

  function navigate(nextRoute: AppRoute, historyMode: 'push' | 'replace' | 'pop' = 'push') {
    if (historyMode !== 'pop') {
      const url = new URL(window.location.href)
      url.search = appRouteSearch(nextRoute)
      window.history[historyMode === 'replace' ? 'replaceState' : 'pushState']({}, '', url)
    }
    setRoute(nextRoute)
    if (nextRoute.reportKey) setSelectedReportKey(nextRoute.reportKey)
  }

  useEffect(() => {
    const handlePopState = () => navigate(readAppRoute(window.location.search), 'pop')
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    let active = true
    fetch('reports.json', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => {
        const decoded = decodePublicReportCatalog(data)
        if (!active) return
        setCatalog(decoded)
        setSelectedReportKey((current) => current ?? decoded.reports[0]?.key ?? null)
      })
      .catch(() => { if (active) setCatalog(null) })
      .finally(() => { if (active) setCatalogLoaded(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    fetch('tournament.json')
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => { if (active) setTournament(decodePublicTournament(data)) })
      .catch(() => { if (active) setTournament(null) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    fetch('tournaments.json', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => { if (active) setTournamentCatalog(decodePublicTournamentCatalog(data)) })
      .catch(() => { if (active) { setTournamentCatalog(null); setPublicMessage('No se pudo cargar el catálogo de torneos.') } })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const entry = tournamentCatalog?.tournaments.find((item) => item.key === 'super-8-permanencia-2026')
    if (!tournamentCatalog) return
    if (!entry?.forecast_file) {
      setSuper8ForecastStatus('error')
      setPublicMessage('El catálogo no tiene un archivo de pronóstico para el Super 8.')
      return
    }
    let active = true
    setSuper8ForecastStatus('loading')
    const forecastUrl = new URL(entry.forecast_file, window.location.href)
    forecastUrl.searchParams.set('v', String(Date.now()))
    fetch(forecastUrl.toString(), { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`Forecast request failed (${response.status})`)))
      .then((data) => decodeKnockoutForecast(data))
      .then((data) => {
        if (!active) return
        setSuper8Forecast(data)
        setSuper8ForecastStatus('ready')
        setPublicMessage('')
      })
      .catch(() => {
        if (!active) return
        setSuper8Forecast(null)
        setSuper8ForecastStatus('error')
        setPublicMessage('No se pudo cargar el pronóstico del Super 8. Probá actualizar la página.')
      })
    return () => { active = false }
  }, [tournamentCatalog, super8ForecastRetry])

  useEffect(() => {
    if (!catalogLoaded || (catalog && catalog.reports.length > 0 && !selectedReportKey)) return
    let active = true
    const file = selectedReportKey ? reportFileName(selectedReportKey) : 'report.json'
    setReport(null)
    setMessage('Cargando informe público…')
    fetch(file, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => {
        if (!active) return
        setReport(decodePublicReport(data))
        setMessage('')
      })
      .catch(() => { if (active) setMessage('No se pudo abrir el informe. Actualizá la página o volvé a intentar.') })
    return () => { active = false }
  }, [catalog, catalogLoaded, selectedReportKey])

  function selectReport(key: string) {
    startTransition(() => {
      navigate({ view: 'report', reportKey: key })
      setPlayerSlug('all')
      setKind('all')
      setTeam('all')
      setVideoSeconds(null)
      setSelectedIncidentRef(null)
      setSelectedBlock(null)
    })
  }

  function entryFor(key: string) {
    return tournamentCatalog?.tournaments.find((entry) => entry.key === key) ?? null
  }

  async function loadCompetition(key: string): Promise<PublicCompetition> {
    const cached = competitions[key]
    if (cached) return cached
    const entry = entryFor(key)
    if (!entry) throw new Error('No tournament entry')
    const response = await fetch(entry.file)
    if (!response.ok) throw new Error('Tournament fetch failed')
    const decoded = decodePublicCompetition(await response.json())
    setCompetitions((current) => ({ ...current, [key]: decoded }))
    return decoded
  }

  function openCompetition(key: string) {
    navigate({ view: 'competition', competitionKey: key })
  }

  function openForecast(key = 'permanencia-2026') {
    if (key === 'super-8-permanencia-2026') {
      setPublicMessage(super8Forecast ? '' : super8ForecastStatus === 'error' ? 'No se pudo cargar el pronóstico del Super 8.' : 'Cargando pronóstico del Super 8…')
    }
    navigate({ view: key === 'super-8-permanencia-2026' ? 'super8-forecast' : 'forecast', competitionKey: key })
  }

  async function loadForecast(key = 'permanencia-2026'): Promise<PublicForecast | null> {
    if (forecast?.public_key === key) return forecast
    const entry = tournamentCatalog?.tournaments.find((item) => item.key === key && item.forecast_file)
    if (!entry?.forecast_file) return null
    const response = await fetch(entry.forecast_file)
    if (!response.ok) throw new Error('Forecast fetch failed')
    const decoded = decodePublicForecast(await response.json())
    setForecast(decoded)
    return decoded
  }

  function openSeason(club: string) {
    navigate({ view: 'season', club })
  }

  async function loadSeason(club: string) {
    setSeasonCompetitions([])
    setPublicMessage('Cargando la temporada…')
    const keys = ['permanencia-2026', 'apertura-zona-a-2026', 'apertura-zona-b-2026']
    try {
      const [loaded] = await Promise.all([
        Promise.all(keys.map(async (key) => {
          try { return await loadCompetition(key) } catch { return null }
        })),
        loadForecast().catch(() => null),
      ])
      const relevant = loaded.filter((item): item is PublicCompetition => item !== null && item.standings.some((row) => normalizedClub(row.club) === normalizedClub(club)))
      relevant.sort((left, right) => left.public_key === 'permanencia-2026' ? 1 : right.public_key === 'permanencia-2026' ? -1 : left.public_key.localeCompare(right.public_key))
      setSeasonCompetitions(relevant)
      setPublicMessage(relevant.length ? '' : 'No encontramos partidos de ese club en los torneos publicados.')
    } catch {
      setPublicMessage('No se pudo abrir la temporada.')
    }
  }

  useEffect(() => {
    if (!tournamentCatalog) return
    let active = true
    const restoreCurrentRoute = async () => {
      try {
        if (view === 'competition' && activeCompetitionKey) {
          setPublicMessage('Cargando torneo…')
          await loadCompetition(activeCompetitionKey)
          if (active) setPublicMessage('')
        } else if (view === 'forecast') {
          setPublicMessage('Cargando pronóstico…')
          const loaded = await loadForecast(activeCompetitionKey ?? 'permanencia-2026')
          if (!loaded) throw new Error('Forecast is not published')
          await loadCompetition(loaded.public_key)
          if (active) setPublicMessage('')
        } else if (view === 'season') {
          await loadSeason(seasonClub)
        }
      } catch {
        if (!active) return
        if (view === 'competition') setPublicMessage('No se pudo abrir el torneo. Actualizá la página o volvé a intentar.')
        else if (view === 'forecast') setPublicMessage('No se pudo abrir el pronóstico.')
      }
    }
    void restoreCurrentRoute()
    return () => { active = false }
  }, [view, activeCompetitionKey, seasonClub, tournamentCatalog])

  const statusMessage = (text: string) => <main className="report-status"><p role="status">{text}</p></main>

  const reportIncidents = report?.incidents ?? []
  const types = useMemo(() => [...new Set(reportIncidents.map((incident) => incident.incident_type))], [reportIncidents])
  const filteredIncidents = useMemo(() => reportIncidents.filter((incident) => (playerSlug === 'all' || incident.player_slug === playerSlug) && (kind === 'all' || incident.incident_type === kind)), [reportIncidents, playerSlug, kind])
  const defaultVideoSeconds = reportIncidents.find((incident) => incident.video_seconds !== null)?.video_seconds ?? 0
  if (view === 'competitions') {
    if (!tournamentCatalog) return statusMessage(publicMessage || 'Cargando torneos…')
    return <Competitions catalog={tournamentCatalog} onOpen={openCompetition} onForecast={openForecast} onHome={() => navigate({ view: 'home' })} />
  }
  if (view === 'competition') {
    const competition = activeCompetitionKey ? competitions[activeCompetitionKey] : null
    if (!competition) return statusMessage(publicMessage || 'Cargando torneo…')
    return <CompetitionDetail
      competition={competition}
      onBack={() => navigate({ view: 'competitions' })}
      onHome={() => navigate({ view: 'home' })}
      onForecast={competition.public_key === 'permanencia-2026' ? () => openForecast('permanencia-2026') : competition.public_key === 'super-8-permanencia-2026' ? () => openForecast('super-8-permanencia-2026') : undefined}
      onSeason={competition.public_key === 'permanencia-2026' ? () => openSeason(forecast?.rival_profile.club ?? 'Lanús C') : undefined}
    />
  }
  if (view === 'forecast') {
    if (!forecast) return statusMessage(publicMessage || 'Cargando pronóstico…')
    return <Forecast
      forecast={forecast}
      tournament={competitions['permanencia-2026'] ?? null}
      onBack={() => navigate({ view: 'competitions' })}
      onHome={() => navigate({ view: 'home' })}
      onTournament={() => openCompetition('permanencia-2026')}
      onSeason={() => openSeason(forecast.rival_profile.club ?? 'Lanús C')}
    />
  }
  if (view === 'super8-forecast') {
    if (!super8Forecast) return <main className="report-status"><p role="status">{super8ForecastStatus === 'error' ? publicMessage || 'No se pudo cargar el pronóstico del Super 8.' : publicMessage || 'Cargando pronóstico del Super 8…'}</p>{super8ForecastStatus === 'error' && <button className="home-link" onClick={() => { setPublicMessage('Cargando pronóstico del Super 8…'); setSuper8ForecastStatus('loading'); setSuper8ForecastRetry((retry) => retry + 1) }}>Reintentar</button>}</main>
    return <Super8Forecast forecast={super8Forecast} onBack={() => navigate({ view: 'competitions' })} onHome={() => navigate({ view: 'home' })} onTournament={() => openCompetition('super-8-permanencia-2026')} />
  }
  if (view === 'season') {
    if (!seasonCompetitions.length) return statusMessage(publicMessage || 'Cargando la temporada…')
    return <SeasonProfile
      club={seasonClub}
      competitions={seasonCompetitions}
      forecast={forecast}
      onBack={() => forecast ? openForecast(forecast.public_key) : navigate({ view: 'competitions' })}
      onHome={() => navigate({ view: 'home' })}
      onForecast={openForecast}
      onTournament={() => openCompetition('permanencia-2026')}
    />
  }
  if (!report) return <main className="report-status"><p role="status">{message}</p></main>
  if (catalog && catalog.reports.length > 0 && view === 'home') return <SapaLanding catalog={catalog} tournament={tournament} tournamentCatalog={tournamentCatalog} super8Forecast={super8Forecast} onOpen={selectReport} onCompetitions={() => navigate({ view: 'competitions' })} onForecast={openForecast} />

  const players = report.players ?? []
  const keepers = players.filter((player) => player.role === 'goalkeeper')
  const fields = players.filter((player) => player.role === 'field_player' && (team === 'all' || player.team_side === team))
  const selected = players.find((player) => player.slug === playerSlug) ?? null
  const keeperGroups = report.team_summary ? (['home', 'away'] as const).map((side) => {
    const team = side === 'home' ? report.match.home_team ?? 'Local' : report.match.away_team ?? 'Visitante'
    const opponent = side === 'home' ? report.team_summary?.away : report.team_summary?.home
    const rows = keepers.filter((player) => player.team_side === side)
    const assigned = rows.reduce((total, player) => total + n(player.metrics.shots_faced), 0)
    const assignedSaves = rows.reduce((total, player) => total + n(player.metrics.saves), 0)
    const assignedGoals = rows.reduce((total, player) => total + n(player.metrics.goals_conceded), 0)
    const faced = n(opponent?.shots_on_target)
    const saves = n(opponent?.saves_against)
    const goals = n(opponent?.goals)
    return { side, team, rows, faced, saves, goals, shots: n(opponent?.shots), outsideOrWoodwork: n(opponent?.outside_or_woodwork), blocked: n(opponent?.blocked), unassigned: Math.max(0, faced - assigned), unassignedSaves: Math.max(0, saves - assignedSaves), unassignedGoals: Math.max(0, goals - assignedGoals) }
  }).filter((group) => group.rows.length > 0 || group.faced > 0) : []
  

  // Determinar el video actual: si hay un incidente seleccionado, usar su segundos;
  // sino el default; sino null.
  const currentVideoSeconds = selectedIncidentRef?.videoSeconds ?? videoSeconds ?? defaultVideoSeconds
  const cueVideo = (seconds: number) => setVideoSeconds(Math.max(0, seconds - VIDEO_PREROLL_SECONDS))

  // Cuando se hace clic en un marcador del timeline, seek al video_seconds del evento
  function handleMarkerClick(reference: string, videoSeconds: number | null) {
    cueVideo(videoSeconds ?? 0)
    setSelectedIncidentRef({ reference, videoSeconds: videoSeconds ?? 0 })
  }

  const officialResult = officialScore(report)
  return <main className="report-shell" aria-labelledby="report-header">
    <header className="hero"><p className="eyebrow">Informe de partido</p><div className="match-line"><h1 id="report-header">{report.match.home_team} <span>vs</span> {report.match.away_team}</h1>{catalog && catalog.reports.length > 1 && <select aria-label="Seleccionar partido" value={selectedReportKey ?? ''} onChange={(event) => selectReport(event.target.value)}>{catalog.reports.map((entry) => <option key={entry.key} value={entry.key}>{reportLabel(entry)}</option>)}</select>}</div>{officialResult && <p><strong>Resultado oficial: {officialResult.home}–{officialResult.away}</strong> · Video observado: {report.team_summary?.home?.goals ?? 0}–{report.team_summary?.away?.goals ?? 0}</p>}<p>{report.coverage?.label ?? 'Cobertura del análisis no especificada'}</p>{report.coverage?.status === 'partial' && <strong className="coverage-badge">Análisis parcial · sólo períodos cargados</strong>}{report.official_sheet && <a className="official-sheet-link" href={report.official_sheet.href} target="_blank" rel="noreferrer">▣ {report.official_sheet.label}</a>}{report.official_sheet_confirmed && !report.official_sheet && <p className="official-sheet-note">Planilla FEMEBAL confirmada, no publicada.</p>}{report.video && <a className="video-link" href={`https://www.youtube.com/watch?v=${report.video.video_id}`} target="_blank" rel="noreferrer">▶ Abrir video del partido</a>}{catalog && <button className="home-link" onClick={() => navigate({ view: 'home' })}>← Todos los partidos</button>}</header>
    <TeamDashboard report={report} />
    {report.official_reconciliation.status === 'differences' && <section className="dashboard-section official-reconciliation"><div className="section-heading"><div><p className="eyebrow">Control de fuentes</p><h2>Video y planilla oficial</h2></div><small>El video sostiene la cronología; la planilla oficial confirma las incidencias sin minuto identificado.</small></div><div className="table-wrap"><table className="player-table"><thead><tr><th>Jugador</th><th>Dato</th><th>Video</th><th>Planilla oficial</th></tr></thead><tbody>{report.official_reconciliation.player_differences.map((item) => <tr key={`${item.side}-${item.jersey_number}-${item.metric}`}><td><span className={`team-dot ${item.side}`} /> #{item.jersey_number ?? '—'} {item.player_name}</td><td>{item.metric === 'goals' ? 'Goles' : 'Exclusiones de 2 min'}</td><td>{item.video}</td><td>{item.official}</td></tr>)}</tbody></table></div><p className="official-sheet-note">Las diferencias no se agregan como incidencias al final del partido: no tienen un instante confirmado en el video.</p></section>}
    <PhaseDashboard report={report} selectedBlock={selectedBlock} onSelectBlock={setSelectedBlock} playerSlug={playerSlug} />
    <Timeline report={report} onSeek={handleMarkerClick} />
    <section className="dashboard-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Plantel</p>
          <h2>Jugadores de campo</h2>
        </div>
        <div className="filter-row">
          <button className={team === 'all' ? 'active' : ''} onClick={() => setTeam('all')}>Todos</button>
          <button className={team === 'home' ? 'active' : ''} onClick={() => setTeam('home')}>{report.match.home_team}</button>
          <button className={team === 'away' ? 'active' : ''} onClick={() => setTeam('away')}>{report.match.away_team}</button>
        </div>
      </div>
      <div className="table-wrap">
      <table className="player-table">
        <thead>
          <tr>
            <th>Jugador</th>
            <th>Tot.</th>
            <th>Al arco</th>
            <th>Goles</th>
            <th>Efic.</th>
            <th>7 m</th>
            <th>Atajadas rival</th>
            <th>Afuera / palo</th>
            <th>Pérdidas</th>
            <th>Recup.</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((player) => (
            <tr className={playerSlug === player.slug ? 'selected' : ''} key={player.slug} onClick={() => setPlayerSlug(player.slug)}>
              <td>#{player.jersey_number ?? '—'} · <strong>{player.name}</strong></td>
              <td>{n(player.metrics.shots)}</td>
              <td>{n(player.metrics.shots_on_target)}</td>
              <td>{n(player.metrics.goals)}</td>
              <td>{pct(n(player.metrics.goals), n(player.metrics.shots))}</td>
              <td>{n(player.metrics.shots_7m) ? `${n(player.metrics.goals_7m)}/${n(player.metrics.shots_7m)} · ${pct(n(player.metrics.goals_7m), n(player.metrics.shots_7m))}` : '—'}</td>
              <td>{n(player.metrics.saves_against)}</td>
              <td>{n(player.metrics.outside_or_woodwork)}</td>
              <td>{n(player.metrics.turnovers)}</td>
              <td>{n(player.metrics.recoveries)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {selected?.role === 'field_player' && (
      <div className="selected-panel">
        <strong>{playerLabel(selected)}</strong>
        <span>{n(selected.metrics.goals)} goles / {n(selected.metrics.shots)} tiros · {pct(n(selected.metrics.goals), n(selected.metrics.shots))} eficacia</span>
        {n(selected.metrics.shots_7m) > 0 && <span>7 metros: {n(selected.metrics.goals_7m)}/{n(selected.metrics.shots_7m)} · {pct(n(selected.metrics.goals_7m), n(selected.metrics.shots_7m))}</span>}
      </div>
    )}
    </section>
    <section className="dashboard-section keeper-section"><div className="section-heading"><div><p className="eyebrow">Defensa</p><h2>Arqueros por equipo</h2></div><small>Primero, cómo finalizó el rival; después, qué se atribuye a cada arquero.</small></div><div className="defensive-context" aria-label="Contexto defensivo por equipo">{keeperGroups.map((group) => <article key={`${group.side}-context`} className={`defensive-context-row ${group.side}`}><strong>{group.team}</strong><span><b>{group.shots}</b> tiros rivales</span><span><b>{group.goals}</b> goles</span><span><b>{pct(group.goals, group.shots)}</b> eficacia rival</span><span><b>{group.faced}</b> al arco</span><span><b>{group.outsideOrWoodwork}</b> afuera / palo</span><span><b>{group.blocked}</b> bloqueados</span></article>)}</div><div className="table-wrap"><table className="player-table keeper-table"><thead><tr><th>Equipo · arquero</th><th>Tiros al arco</th><th>Atajadas</th><th>% atajadas</th><th>Goles recibidos</th><th>7 m</th><th>Contra</th></tr></thead><tbody>{keeperGroups.map((group) => <Fragment key={group.side}><tr className={`keeper-team-total ${group.side}`}><td><strong>{group.team} · Total</strong></td><td>{group.faced}</td><td>{group.saves}</td><td><strong>{pct(group.saves, group.faced)}</strong></td><td>{group.goals}</td><td>—</td><td>—</td></tr>{group.rows.map((player) => { const faced = n(player.metrics.shots_faced); const saves = n(player.metrics.saves); return <tr key={player.slug}><td><span className={`team-dot ${group.side}`} /> {group.team} · #{player.jersey_number ?? '—'} {player.name}</td><td>{faced}</td><td>{saves}</td><td><strong>{pct(saves, faced)}</strong> <small>{saves}/{faced}</small></td><td>{n(player.metrics.goals_conceded)}</td><td>{n(player.metrics.shots_faced_7m) ? `${n(player.metrics.saves_7m)}/${n(player.metrics.shots_faced_7m)}` : '—'}</td><td>{n(player.metrics.shots_faced_counterattack) ? `${n(player.metrics.saves_counterattack)}/${n(player.metrics.shots_faced_counterattack)}` : '—'}</td></tr> })}{group.unassigned > 0 && <tr className="keeper-unassigned" key={`${group.side}-unassigned`}><td><strong>{group.team} · Sin arquero asignado</strong></td><td>{group.unassigned}</td><td>{group.unassignedSaves}</td><td><strong>{pct(group.unassignedSaves, group.unassigned)}</strong> <small>{group.unassignedSaves}/{group.unassigned}</small></td><td>{group.unassignedGoals}</td><td>—</td><td>—</td></tr>}</Fragment>)}</tbody></table></div><p className="keeper-note">“Sin arquero asignado” indica tiros observados sin atribución individual. Sus estadísticas se calculan por diferencia contra el total del equipo y no se suman a porcentajes de jugadores. Afuera, palo y bloqueados describen la defensa del equipo; no se atribuyen a un arquero.</p></section>
    <section className="dashboard-section"><div className="section-heading"><div><p className="eyebrow">Video y análisis</p><h2>Incidencias del partido</h2></div><small>{filteredIncidents.length} incidencias</small></div>

      {/* Persistent video player - single iframe, not remounted on key change */}
      {report.video ? (
        <div className="persistent-video-wrapper">
          <VideoPlayer videoId={report.video.video_id} videoSeconds={videoSeconds} />
          {/* Controles de tiempo visibles solo cuando hay video con incidentes */}
          {currentVideoSeconds !== null && <div className="video-time-indicator">
            <span>Tiempo actual: {Math.floor(currentVideoSeconds / 60)}:${String(Math.round(currentVideoSeconds % 60)).padStart(2, '0')}</span>
          </div>}
        </div>
      ) : (
        <p className="video-note">El video no está disponible para esta publicación.</p>
      )}

<div className="timeline-filters">
        <select aria-label="Filtrar jugador" value={playerSlug} onChange={(event) => setPlayerSlug(event.target.value)}>
          <option value="all">Todos los jugadores</option>
          {players.map((player) => <option key={player.slug} value={player.slug}>{playerLabel(player)}</option>)}
        </select>
        <select aria-label="Filtrar tipo" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="all">Todos los tipos</option>
          {types.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
      </div>

      {/* Scrollable incident panel - all filtered events, fixed height */}
      <div className="incident-panel">
        <span className="panel-title">Incidencias</span>
        <div className="incidents-list" style={{ maxHeight: 400, overflowY: 'auto' }}>
          {filteredIncidents.map((incident) => (
            <IncidentCard
              key={incident.reference}
              incident={incident}
              videoSeconds={incident.video_seconds ?? 0}
              onSeek={cueVideo}
              onSelect={(ref) => setSelectedIncidentRef({ reference: ref, videoSeconds: incident.video_seconds ?? 0 })}
              isSelected={selectedIncidentRef?.reference === incident.reference}
              report={report}
            />
          ))}
        </div>
      </div>

      <footer>Fuente: {report.source.label}. {report.uncertainty_disclosure}</footer>
  </section>
</main>
}

import type { KnockoutForecast } from './knockoutForecast'
import { formatDate, isSapa, percent } from './competitionFormat'

function resultLabel(match: KnockoutForecast['journey'][number]) {
  if (match.home_goals === null || match.away_goals === null) return 'Próximo partido'
  const sapaGoals = match.sapa_location === 'home' ? match.home_goals : match.away_goals
  const rivalGoals = match.sapa_location === 'home' ? match.away_goals : match.home_goals
  return sapaGoals > rivalGoals ? 'SAPA ganó' : sapaGoals < rivalGoals ? 'SAPA perdió' : 'Empate al final del tiempo reglamentario'
}

function JourneyMatch({ match }: { match: KnockoutForecast['journey'][number] }) {
  const pending = match.forecast_status === 'upcoming'
  const sapaWon = match.home_goals !== null && match.away_goals !== null
    && (match.sapa_location === 'home' ? match.home_goals > match.away_goals : match.away_goals > match.home_goals)
  const tiedAtRegulation = match.home_goals !== null && match.home_goals === match.away_goals
  const sapaGoals = match.sapa_location === 'home' ? match.home_goals : match.away_goals
  const rivalGoals = match.sapa_location === 'home' ? match.away_goals : match.home_goals

  return <article className={`knockout-journey-card ${pending ? 'upcoming' : 'played'}`}>
    <div className="knockout-journey-marker" aria-hidden="true"><span>{match.round}</span></div>
    <div className="knockout-journey-match">
      <div className="knockout-journey-heading">
        <div><p className="eyebrow">{match.stage}</p><h3>{isSapa(match.home) ? 'S.A.P.A.' : match.home} <span>vs</span> {isSapa(match.away) ? 'S.A.P.A.' : match.away}</h3></div>
        <span className={`result-pill inline ${pending ? 'pending' : sapaWon ? 'win' : tiedAtRegulation ? 'draw' : 'loss'}`}>{pending ? 'Próximo' : resultLabel(match)}</span>
      </div>
      <div className="knockout-journey-meta">
        <span>{formatDate(match.date)}</span>
        {pending ? <strong>Final pendiente</strong> : <strong>Resultado: {sapaGoals}–{rivalGoals}</strong>}
      </div>
      <div className="knockout-probability-grid">
        <div className="knockout-probability">
          <div><span>{pending ? 'Probabilidad actual de avanzar' : 'Probabilidad de avanzar antes del partido'}</span><strong>{percent(match.sapa_advance_probability_before)}</strong></div>
          <progress aria-label={`SAPA tenía ${percent(match.sapa_advance_probability_before)} de probabilidad de avanzar antes de ${match.stage}`} max={1} value={match.sapa_advance_probability_before} />
        </div>
        <div className="knockout-probability title-probability">
          <div><span>{pending ? 'Probabilidad de título antes de la final' : 'Probabilidad de salir campeón en ese momento'}</span><strong>{percent(match.sapa_champion_probability_before)}</strong></div>
          <progress aria-label={`SAPA tenía ${percent(match.sapa_champion_probability_before)} de probabilidad de ser campeón antes de ${match.stage}`} max={1} value={match.sapa_champion_probability_before} />
        </div>
      </div>
      <p className="knockout-match-note">{pending ? 'Pronóstico de la final con la información disponible hasta las semifinales.' : 'Pronóstico histórico reconstruido con los resultados disponibles antes de esta ronda.'}</p>
    </div>
  </article>
}

export function Super8Forecast({ forecast, onBack, onHome, onTournament }: { forecast: KnockoutForecast; onBack: () => void; onHome: () => void; onTournament: () => void }) {
  const first = forecast.journey[0]
  const final = forecast.journey.find((match) => match.stage === 'Final') ?? forecast.journey[forecast.journey.length - 1]
  const finalFixture = forecast.fixtures.find((fixture) => isSapa(fixture.home) || isSapa(fixture.away))
  const openingProbability = first?.sapa_champion_probability_before ?? forecast.opening_champion_probability
  const initialOpponent = first?.opponent ?? 'rival de cuartos'
  const currentOpponent = final?.opponent ?? (finalFixture ? (isSapa(finalFixture.home) ? finalFixture.away : finalFixture.home) : 'rival')

  return <main className="report-shell tournament-shell forecast-shell" aria-labelledby="super8-title">
    <header className="hero">
      <p className="eyebrow">Super 8 · Permanencia · {forecast.season}</p>
      <h1 id="super8-title">El camino de <span>SAPA</span></h1>
      <p>{forecast.coverage.matches_counted} de {forecast.coverage.matches_total} partidos con resultado · pronóstico actualizado el {formatDate(forecast.updated_at)}.</p>
      <div className="hero-actions"><button className="home-link" onClick={onBack}>← Torneos</button><button className="home-link" onClick={onHome}>Inicio</button><button className="home-link" onClick={onTournament}>Ver llave completa →</button></div>
    </header>

    <section className="knockout-forecast-summary" aria-label="Resumen de las posibilidades de SAPA">
      <article><p className="eyebrow">Antes de arrancar</p><strong>{percent(openingProbability)}</strong><span>probabilidad de ganar el Super 8</span><small>Primer cruce: SAPA vs {initialOpponent}</small></article>
      <div className="knockout-summary-arrow" aria-hidden="true">→</div>
      <article className="current"><p className="eyebrow">Antes de la final</p><strong>{percent(final?.sapa_champion_probability_before ?? forecast.sapa_champion_probability)}</strong><span>probabilidad actual de ser campeón</span><small>SAPA vs {currentOpponent}</small></article>
    </section>

    <section className="dashboard-section knockout-journey" aria-labelledby="sapa-journey-title">
      <div className="section-heading"><div><p className="eyebrow">Partido a partido</p><h2 id="sapa-journey-title">Así llegó SAPA a la final</h2></div><small>Cada porcentaje previo se calcula sin usar el resultado de ese partido.</small></div>
      <div className="knockout-journey-list">{forecast.journey.map((match) => <JourneyMatch key={`${match.round}-${match.stage}`} match={match} />)}</div>
    </section>

    {finalFixture && <section className="dashboard-section knockout-final-context">
      <div className="section-heading"><div><p className="eyebrow">La final</p><h2>{finalFixture.home} vs {finalFixture.away}</h2></div><small>{formatDate(finalFixture.date)}</small></div>
      <div className="outcome-probabilities"><span><b>{percent(finalFixture.home_win_probability)}</b> gana {finalFixture.home}</span><span><b>{percent(finalFixture.draw_probability)}</b> empate al reglamentario</span><span><b>{percent(finalFixture.away_win_probability)}</b> gana {finalFixture.away}</span></div>
    </section>}

    <section className="dashboard-section knockout-semifinalist-stats" aria-labelledby="semifinalist-stats-title">
      <div className="section-heading"><div><p className="eyebrow">Cuartos + semifinales</p><h2 id="semifinalist-stats-title">Estadísticas de los cuatro semifinalistas</h2></div><small>Acumulado de planillas oficiales confirmadas.</small></div>
      <div className="table-wrap"><table className="player-table clubs-table knockout-stats-table">
        <thead><tr><th>Club</th><th>PJ</th><th>GF</th><th>GC</th><th>Dif.</th><th>Jug.</th><th>AM</th><th>2′</th><th>R</th><th>AZ</th></tr></thead>
        <tbody>{forecast.semifinalists.map((team) => <tr key={team.club} className={isSapa(team.club) ? 'sapa-row' : ''}>
          <td><strong>{team.club}</strong></td><td>{team.matches_played}</td><td>{team.goals_for}</td><td>{team.goals_against}</td><td>{team.goal_difference > 0 ? `+${team.goal_difference}` : team.goal_difference}</td><td>{team.players}</td><td>{team.yellow}</td><td>{team.two_min}</td><td>{team.red}</td><td>{team.blue}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="knockout-match-note">GF: goles a favor · GC: goles recibidos · AM: amarillas · 2′: exclusiones de dos minutos · R: rojas · AZ: azules. La muestra es de {forecast.semifinalists[0]?.matches_played ?? 0} partidos por equipo.</p>
    </section>

    <p className="forecast-disclosure">{forecast.disclosure}</p>
    <footer className="tournament-footnote">Son estimaciones estadísticas para entender el cruce, no cuotas ni garantías de resultado.</footer>
  </main>
}

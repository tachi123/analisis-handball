"""Privacy-safe probability primitives for a single-elimination bracket."""
from __future__ import annotations

from dataclasses import dataclass, replace
from random import Random
from typing import Any

from .tournament_forecast_service import (
    HistoricalResult,
    _expected_goals,
    _fit_goal_model,
    _outcome_probabilities,
    _poisson_cdf,
    _sample_score,
)


@dataclass(frozen=True)
class KnockoutMatch:
    key: str
    round_number: int
    date: str | None
    home: str
    away: str


@dataclass(frozen=True)
class BracketMatch:
    """One bracket node whose teams may come from an earlier match."""

    key: str
    round_number: int
    home: str | None = None
    away: str | None = None
    home_source: tuple[str, str] | None = None
    away_source: tuple[str, str] | None = None


def build_knockout_forecast(
    teams: list[str],
    history: list[HistoricalResult],
    matches: list[KnockoutMatch],
    *,
    simulations: int = 20_000,
    seed: int = 20261213,
) -> dict[str, Any]:
    """Project a known bracket without treating its administrative home side as home court.

    Tied regulation scores advance by an even draw. This is explicit uncertainty
    rather than an invented claim about the tournament's tie-break regulation.
    """
    if not teams or not matches:
        return {"simulations": simulations, "teams": [], "fixtures": []}
    model_teams = sorted(set(teams) | {match.home for match in history} | {match.away for match in history})
    model = replace(_fit_goal_model(model_teams, history), home_advantage=0.0)
    fixture_models = []
    for match in matches:
        home_mean, away_mean = _expected_goals(match.home, match.away, model)
        # The Super 8 is played in one venue; the tracker local/visitor labels
        # must not manufacture a home-court advantage.
        fixture_models.append((match, _poisson_cdf(home_mean), _poisson_cdf(away_mean), _outcome_probabilities(home_mean, away_mean)))

    champion = {team: 0 for team in teams}
    final_model = next((item for item in fixture_models if "final" in item[0].key.casefold()), fixture_models[-1])
    final_match, _, _, final_probabilities = final_model
    # For a known pending final the title probability is the exact advancement
    # probability. Do not introduce avoidable Monte Carlo variation in the
    # number shown to the analyst.
    if len(matches) <= 2 and "final" in final_match.key.casefold():
        champion[final_match.home] = round((final_probabilities["home_win"] + final_probabilities["draw"] / 2) * simulations)
        champion[final_match.away] = simulations - champion[final_match.home]
    else:
        rng = Random(seed)
        for _ in range(simulations):
            winners: dict[str, str] = {}
            for match, home_cdf, away_cdf, _ in fixture_models:
                home_goals, away_goals = _sample_score(home_cdf, rng), _sample_score(away_cdf, rng)
                winners[match.key] = match.home if home_goals > away_goals else match.away if away_goals > home_goals else (match.home if rng.random() < 0.5 else match.away)
            champion[winners[matches[-1].key]] += 1
    return {
        "simulations": simulations,
        "teams": [
            {"club": team, "champion_probability": round(champion[team] / simulations, 4)}
            for team in sorted(teams, key=lambda team: (-champion[team], team))
        ],
        "fixtures": [
            {
                "key": match.key,
                "round": match.round_number,
                "date": match.date,
                "home": match.home,
                "away": match.away,
                "home_win_probability": round(probabilities["home_win"], 4),
                "draw_probability": round(probabilities["draw"], 4),
                "away_win_probability": round(probabilities["away_win"], 4),
                "home_advance_probability": round(probabilities["home_win"] + probabilities["draw"] / 2, 4),
                "away_advance_probability": round(probabilities["away_win"] + probabilities["draw"] / 2, 4),
            }
            for match, _, _, probabilities in fixture_models
        ],
    }


def build_bracket_champion_forecast(
    teams: list[str],
    history: list[HistoricalResult],
    matches: list[BracketMatch],
    champion_match_key: str,
    *,
    simulations: int = 20_000,
    seed: int = 20261213,
) -> list[dict[str, Any]]:
    """Simulate a bracket with explicit winner/loser paths and neutral venues."""
    if not teams or not matches:
        return []
    model_teams = sorted(set(teams) | {match.home for match in history} | {match.away for match in history})
    model = replace(_fit_goal_model(model_teams, history), home_advantage=0.0)
    score_cdfs: dict[tuple[str, str], tuple[list[float], list[float]]] = {}
    champions = {team: 0 for team in teams}
    rng = Random(seed)

    def participant(match: BracketMatch, side: str, prior: dict[str, tuple[str, str]]) -> str:
        direct = getattr(match, side)
        source = getattr(match, f"{side}_source")
        if direct is not None:
            return direct
        if source is None or source[1] not in prior or source[0] not in {"winner", "loser"}:
            raise ValueError(f"Bracket match {match.key} has an unresolved {side} participant.")
        return prior[source[1]][0 if source[0] == "winner" else 1]

    for _ in range(simulations):
        resolved: dict[str, tuple[str, str]] = {}
        for match in sorted(matches, key=lambda item: (item.round_number, item.key)):
            home, away = participant(match, "home", resolved), participant(match, "away", resolved)
            cdfs = score_cdfs.get((home, away))
            if cdfs is None:
                home_mean, away_mean = _expected_goals(home, away, model)
                cdfs = (_poisson_cdf(home_mean), _poisson_cdf(away_mean))
                score_cdfs[(home, away)] = cdfs
            home_goals, away_goals = _sample_score(cdfs[0], rng), _sample_score(cdfs[1], rng)
            winner, loser = (home, away) if home_goals > away_goals else (away, home) if away_goals > home_goals else ((home, away) if rng.random() < 0.5 else (away, home))
            resolved[match.key] = (winner, loser)
        champions[resolved[champion_match_key][0]] += 1

    return [
        {"club": team, "champion_probability": round(champions[team] / simulations, 4)}
        for team in sorted(teams, key=lambda team: (-champions[team], team))
    ]

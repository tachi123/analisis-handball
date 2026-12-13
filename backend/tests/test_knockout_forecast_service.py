from app.services.knockout_forecast_service import BracketMatch, KnockoutMatch, build_bracket_champion_forecast, build_knockout_forecast
from app.services.tournament_forecast_service import HistoricalResult


def test_knockout_forecast_is_deterministic_and_advancement_is_complete():
    history = [
        HistoricalResult("SAPA", "Lanús C", 31, 30, 1),
        HistoricalResult("Lanús C", "SAPA", 30, 28, 2),
    ]
    matches = [KnockoutMatch("final", 3, "2026-12-13", "Lanús C", "SAPA")]

    first = build_knockout_forecast(["SAPA", "Lanús C"], history, matches, simulations=500, seed=7)
    second = build_knockout_forecast(["SAPA", "Lanús C"], history, matches, simulations=500, seed=7)

    assert first == second
    fixture = first["fixtures"][0]
    assert fixture["home_advance_probability"] + fixture["away_advance_probability"] == 1
    assert sum(row["champion_probability"] for row in first["teams"]) == 1


def test_bracket_simulation_propagates_winners_and_is_deterministic():
    matches = [
        BracketMatch("semi-1", 1, "A", "B"),
        BracketMatch("semi-2", 1, "C", "D"),
        BracketMatch("final", 2, home_source=("winner", "semi-1"), away_source=("winner", "semi-2")),
    ]

    first = build_bracket_champion_forecast(["A", "B", "C", "D"], [], matches, "final", simulations=500, seed=5)
    second = build_bracket_champion_forecast(["A", "B", "C", "D"], [], matches, "final", simulations=500, seed=5)

    assert first == second
    assert sum(row["champion_probability"] for row in first) == 1

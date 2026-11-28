from dataclasses import dataclass


@dataclass(frozen=True)
class RiskResult:
    wind: int
    rain: int
    snow: int
    base: int
    final: int
    override: str | None


def wind_level(value: float) -> int:
    if value < 25:
        return 0
    if value < 35:
        return 1
    if value < 45:
        return 2
    if value < 55:
        return 3
    return 4


def rain_level(value: float) -> int:
    if value < 0.10:
        return 0
    if value < 0.25:
        return 1
    if value < 0.50:
        return 2
    if value <= 1.00:
        return 3
    return 4


def snow_level(value: float) -> int:
    if value < 0.5:
        return 0
    if value < 1.0:
        return 1
    if value < 2.0:
        return 2
    if value <= 3.0:
        return 3
    return 4


def classify(gust: float, rain: float, snow: float, load_lb: float) -> RiskResult:
    wind = wind_level(gust)
    rain_risk = rain_level(rain)
    snow_risk = snow_level(snow)
    base = max(wind, rain_risk, snow_risk)
    final_level = base
    override = None
    if 45 <= gust < 55 and load_lb > 30_000:
        final_level = 4
        if base < 4:
            override = "no_travel_upgrade"
    elif 35 <= gust < 45 and load_lb > 40_000 and base < 3:
        final_level = 3
        override = "severe_upgrade"
    return RiskResult(wind, rain_risk, snow_risk, base, final_level, override)
